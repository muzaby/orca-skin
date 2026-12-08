import {
  childMessageForParentToolRunId,
  subagentTaskDescription,
  subagentTasksFromMessages
} from './transcriptIndex.legacy.testfixture'
import { describe, it, expect } from 'vitest'
import {
  partsText,
  partsToolCalls,
  partsAttachments,
  partsArtifacts,
  isAbortedResult,
  isAsyncLaunchedResult,
  deriveSubagentTaskStatus,
  modelDisplayLabel,
  hasSegmentReasoning,
  hasSegmentText,
  type MessageSegment
} from './parts'
import { createSegmentCache } from './segmentCache'
import type { ToolCall } from '../reducer/chatReducer'
import type { AppMessagePart } from '../../../../../shared/ipc'
import type { ArtifactRef } from '../../../../../shared/artifacts'

const segmentsForParts = (parts: AppMessagePart[]): MessageSegment[] =>
  createSegmentCache().segmentsFor({ id: 'm', role: 'assistant', createdAt: 0, parts })

const outputFile = (patch: Partial<ArtifactRef> = {}): ArtifactRef => ({
  publicationId: 'first',
  artifactFileId: 'first-file',
  title: 'Report',
  filename: 'report.md',
  kind: 'markdown',
  category: 'file',
  sizeBytes: 10,
  publishedAt: 1,
  ...patch
})
const artifactPart = (artifact: ArtifactRef): AppMessagePart => ({ type: 'artifact', artifact })

describe('turn output artifacts (0249 AC15·AC16)', () => {
  it('keeps the latest publication at the first filename position without mutating parts', () => {
    const first = outputFile()
    const other = outputFile({ publicationId: 'other', filename: 'other.md' })
    const latest = outputFile({ publicationId: 'latest', publishedAt: 3 })
    const lateOlder = outputFile({ publicationId: 'late-older', publishedAt: 2 })
    const parts = [first, other, latest, lateOlder].map(artifactPart)
    expect(partsArtifacts(parts)).toEqual([latest, other])
    expect(parts.map((part) => (part.type === 'artifact' ? part.artifact : null))).toEqual([
      first,
      other,
      latest,
      lateOlder
    ])
  })

  it('uses the later encountered file publication when publishedAt is equal', () => {
    const first = outputFile()
    const next = outputFile({ publicationId: 'next', artifactFileId: 'next-file' })
    expect(partsArtifacts([artifactPart(first), artifactPart(next)])).toEqual([next])
  })

  it('preserves published and legacy artifacts with the same filename and deduplicates publication ids', () => {
    const file = outputFile()
    const published = outputFile({
      publicationId: 'published',
      category: 'artifact',
      publishedAt: 2
    })
    const legacy = outputFile({ publicationId: 'legacy', category: undefined, publishedAt: 3 })
    const latest = outputFile({ publicationId: 'latest', publishedAt: 4 })
    expect(
      partsArtifacts([file, published, legacy, latest, published, latest].map(artifactPart))
    ).toEqual([latest, published, legacy])
  })

  it('does not merge filenames or independent turns', () => {
    const first = outputFile()
    const other = outputFile({ publicationId: 'other', filename: 'other.md' })
    const nextTurn = outputFile({ publicationId: 'next-turn', publishedAt: 2 })
    expect(
      partsArtifacts([artifactPart(first), { type: 'text', text: 'answer' }, artifactPart(other)])
    ).toEqual([first, other])
    expect(partsArtifacts([artifactPart(nextTurn)])).toEqual([nextTurn])
    expect(partsArtifacts([{ type: 'text', text: 'no output' }])).toEqual([])
  })
})

describe('parts selectors', () => {
  it('partsAttachments 는 attachment 파트의 첨부 뷰를 순서대로 평탄화한다', () => {
    const parts: AppMessagePart[] = [
      { type: 'text', text: 'hi' },
      {
        type: 'attachment',
        attachments: [
          { id: 'a1', name: 'pic.png', mimeType: 'image/png', kind: 'image', previewDataUrl: 'd' },
          { id: 'a2', name: 'spec.md', mimeType: 'text/markdown', kind: 'file' }
        ]
      }
    ]
    expect(partsAttachments(parts).map((a) => a.id)).toEqual(['a1', 'a2'])
    expect(partsAttachments([{ type: 'text', text: 'x' }])).toEqual([])
  })

  it('partsText 는 text 파트만 순서대로 잇는다', () => {
    const parts: AppMessagePart[] = [
      { type: 'text', text: 'a' },
      { type: 'reasoning', text: 'r' },
      { type: 'tool_call', toolRunId: 't1', toolName: 'Bash', args: {} },
      { type: 'text', text: 'b' }
    ]
    expect(partsText(parts)).toBe('ab')
  })

  it('partsToolCalls 는 tool_call 을 같은 toolRunId 의 tool_result 와 페어링한다', () => {
    const parts: AppMessagePart[] = [
      { type: 'tool_call', toolRunId: 't1', toolName: 'Bash', args: { cmd: 'ls' } },
      { type: 'tool_call', toolRunId: 't2', toolName: 'Read', args: { path: 'a' } },
      { type: 'tool_result', toolRunId: 't1', result: 'ok', isError: false, durationMs: 5 }
    ]
    expect(partsToolCalls(parts)).toEqual([
      {
        toolUseId: 't1',
        name: 'Bash',
        input: { cmd: 'ls' },
        result: { output: 'ok', isError: false, durationMs: 5 }
      },
      // t2 는 결과 미도착 → result 없음(실행 중)
      { toolUseId: 't2', name: 'Read', input: { path: 'a' } }
    ])
  })

  it('parentToolRunId 가 있는 child 도구는 메인 도구 목록에서 제외하고 child message 로 조회한다', () => {
    const messages = [
      {
        id: 'm-116',
        role: 'assistant' as const,
        createdAt: 1,
        parts: [
          {
            type: 'tool_call' as const,
            toolRunId: 'parent-task',
            toolName: 'Task',
            args: { description: 'child 분석' }
          },
          {
            type: 'tool_call' as const,
            toolRunId: 'child-read',
            toolName: 'Read',
            args: { file_path: 'README.md' },
            parentToolRunId: 'parent-task'
          },
          {
            type: 'tool_result' as const,
            toolRunId: 'child-read',
            result: 'ok',
            isError: false,
            parentToolRunId: 'parent-task'
          },
          {
            type: 'tool_result' as const,
            toolRunId: 'parent-task',
            result: { summary: 'done', agentLabel: 'Haiku 4.5', tokenCount: 20600 },
            isError: false,
            durationMs: 92_000
          }
        ]
      }
    ]

    expect(segmentsForParts(messages[0].parts)).toEqual([
      {
        kind: 'tools',
        calls: [
          {
            toolUseId: 'parent-task',
            name: 'Task',
            input: { description: 'child 분석' },
            result: {
              output: { summary: 'done', agentLabel: 'Haiku 4.5', tokenCount: 20600 },
              isError: false,
              durationMs: 92_000
            }
          }
        ]
      }
    ])
    // child message 의 파트는 parentToolRunId 가 벗겨져(undefined) 반환된다 — 그래야
    // segmentsForParts/partsToolCalls 가 우측 패널 child 트랜스크립트에서 최상위 도구로 렌더한다.
    expect(childMessageForParentToolRunId(messages, 'parent-task')?.parts).toEqual([
      {
        type: 'tool_call',
        toolRunId: 'child-read',
        toolName: 'Read',
        args: { file_path: 'README.md' },
        parentToolRunId: undefined
      },
      {
        type: 'tool_result',
        toolRunId: 'child-read',
        result: 'ok',
        isError: false,
        parentToolRunId: undefined
      }
    ])
    // 0149 — 통지 행 전용 타깃 조회는 전체 요약 경로와 같은 description 을 돌려줘야 한다
    // (전자는 조기 종료, 후자는 세션 전 파트 스캔 — 결과 동치가 치환의 전제).
    expect(subagentTaskDescription(messages, 'parent-task')).toBe('child 분석')
    expect(subagentTaskDescription(messages, 'no-such-run')).toBeUndefined()
    expect(subagentTasksFromMessages(messages)).toMatchObject([
      {
        toolUseId: 'parent-task',
        description: 'child 분석',
        status: 'completed',
        childToolCount: 1,
        // 라벨이 아닌 원시값 — 포맷(단위·언어)은 렌더가 tr 로 수행한다(0097).
        durationMs: 92_000,
        tokenCount: 20_600,
        agentLabel: 'Haiku 4.5'
      }
    ])
  })

  it('child text/reasoning 은 child message 에 포함하고 메인 트랜스크립트에서는 제외한다', () => {
    const messages = [
      {
        id: 'm-206',
        role: 'assistant' as const,
        createdAt: 1,
        parts: [
          { type: 'text' as const, text: '서브에이전트를 호출합니다.' },
          {
            type: 'tool_call' as const,
            toolRunId: 'parent-task',
            toolName: 'Task',
            args: { description: 'child 분석' }
          },
          {
            type: 'tool_call' as const,
            toolRunId: 'child-read',
            toolName: 'Read',
            args: { file_path: 'README.md' },
            parentToolRunId: 'parent-task'
          },
          {
            type: 'text' as const,
            text: '서브에이전트 답변입니다.',
            parentToolRunId: 'parent-task'
          },
          {
            type: 'tool_result' as const,
            toolRunId: 'parent-task',
            result: { summary: 'done' },
            isError: false
          }
        ]
      }
    ]
    // 메인: child 텍스트 제외 — 최상위 텍스트만.
    expect(partsText(messages[0].parts)).toBe('서브에이전트를 호출합니다.')
    expect(segmentsForParts(messages[0].parts)).toEqual([
      { kind: 'text', text: '서브에이전트를 호출합니다.' },
      {
        kind: 'tools',
        calls: [
          {
            toolUseId: 'parent-task',
            name: 'Task',
            input: { description: 'child 분석' },
            result: { output: { summary: 'done' }, isError: false }
          }
        ]
      }
    ])
    // child: 도구 + 답변 텍스트가 순서대로 포함되고 parentToolRunId 는 벗겨진다.
    const child = childMessageForParentToolRunId(messages, 'parent-task')
    expect(child?.parts).toEqual([
      {
        type: 'tool_call',
        toolRunId: 'child-read',
        toolName: 'Read',
        args: { file_path: 'README.md' }
      },
      { type: 'text', text: '서브에이전트 답변입니다.' }
    ])
  })

  it('subagentTasksFromMessages 는 tool_result.subagentMeta 의 모델/시간/도구수를 쓴다', () => {
    const messages = [
      {
        id: 'm-269',
        role: 'assistant' as const,
        createdAt: 1,
        parts: [
          {
            type: 'tool_call' as const,
            toolRunId: 'parent-task',
            toolName: 'Task',
            args: { description: '구조 탐색', subagent_type: 'Explore' }
          },
          {
            type: 'tool_result' as const,
            toolRunId: 'parent-task',
            result: { summary: 'done' },
            isError: false,
            durationMs: 1000,
            subagentMeta: { model: 'claude-haiku-4-5', durationMs: 92_000, toolUses: 7 }
          }
        ]
      }
    ]
    expect(subagentTasksFromMessages(messages)).toMatchObject([
      {
        toolUseId: 'parent-task',
        description: '구조 탐색',
        status: 'completed',
        // 모델 = subagentMeta.model 매핑('Explore' subagent_type 이 아님).
        agentLabel: 'Haiku 4.5',
        subagentType: 'Explore',
        // 도구수·소요시간은 subagentMeta 우선(childCounts/result.durationMs 무시).
        childToolCount: 7,
        durationMs: 92_000
      }
    ])
  })

  it('subagentTasksFromMessages 는 aborted 결과를 중단 상태로 분류한다', () => {
    const messages = [
      {
        id: 'm-307',
        role: 'assistant' as const,
        createdAt: 1,
        parts: [
          {
            type: 'tool_call' as const,
            toolRunId: 'parent-task',
            toolName: 'Task',
            args: { description: '중단 작업' }
          },
          {
            type: 'tool_result' as const,
            toolRunId: 'parent-task',
            result: { reason: 'aborted', message: '작업이 중단되었습니다.' },
            isError: true
          }
        ]
      }
    ]
    expect(subagentTasksFromMessages(messages)).toMatchObject([
      { toolUseId: 'parent-task', description: '중단 작업', status: 'aborted' }
    ])
  })

  it('subagentTasksFromMessages 는 부모 Task 메시지의 createdAt 을 createdAtMs 로 투영한다', () => {
    const messages = [
      {
        id: 'm-333',
        role: 'assistant' as const,
        createdAt: 1_700_000_000_000,
        parts: [
          {
            type: 'tool_call' as const,
            toolRunId: 'parent-task',
            toolName: 'Task',
            args: { description: '시간 표시' }
          }
        ]
      }
    ]
    expect(subagentTasksFromMessages(messages)).toMatchObject([
      { toolUseId: 'parent-task', createdAtMs: 1_700_000_000_000, status: 'running' }
    ])
  })

  // 0313 AC1 — 요약은 메시지 배열당(그리고 includeNested 값당) 한 번만 계산한다. 계산은 매번
  // 새 배열을 만들므로 반환 동일성(`toBe`)이 "다시 계산하지 않았다"의 직접 관측이다.
  const agentCall = (toolRunId: string, parentToolRunId?: string): AppMessagePart => ({
    type: 'tool_call',
    toolRunId,
    toolName: 'Agent',
    args: { description: toolRunId },
    ...(parentToolRunId ? { parentToolRunId } : {})
  })
  const assistant = (
    parts: AppMessagePart[]
  ): { id: string; role: 'assistant'; createdAt: number; parts: AppMessagePart[] } => ({
    id: 'm-362',
    role: 'assistant',
    createdAt: 1,
    parts
  })

  it('같은 메시지 배열의 요약은 한 번만 만든다', async () => {
    const { transcriptIndexFor } = await import('./transcriptIndex')
    const { newTranscriptChanges, recordChange } = await import('./transcript/changeLog')
    const m = [assistant([agentCall('top-agent')])]
    const s = {
      messages: m,
      transcriptChanges: recordChange(newTranscriptChanges(), { kind: 'reset', complete: true })
    } as never
    const first = transcriptIndexFor(s).subagentTasks()
    expect(first).toMatchObject([{ toolUseId: 'top-agent', status: 'running' }])
    expect(transcriptIndexFor(s).subagentTasks()).toBe(first)
  })

  it('중첩 포함 여부마다 따로 든다', async () => {
    const { transcriptIndexFor } = await import('./transcriptIndex')
    const { newTranscriptChanges, recordChange } = await import('./transcript/changeLog')
    const m = [assistant([agentCall('top-agent'), agentCall('child-agent', 'top-agent')])]
    const s = {
      messages: m,
      transcriptChanges: recordChange(newTranscriptChanges(), { kind: 'reset', complete: true })
    } as never
    const top = transcriptIndexFor(s).subagentTasks(false)
    const nested = transcriptIndexFor(s).subagentTasks(true)
    expect(top.map((task) => task.toolUseId)).toEqual(['top-agent'])
    expect(nested.map((task) => task.toolUseId)).toEqual(['top-agent', 'child-agent'])
    expect(transcriptIndexFor(s).subagentTasks(false)).toBe(top)
    expect(transcriptIndexFor(s).subagentTasks(true)).toBe(nested)
  })

  it('메시지 배열이 바뀌면 새로 계산한다', async () => {
    const { transcriptIndexFor } = await import('./transcriptIndex')
    const { newTranscriptChanges, recordChange } = await import('./transcript/changeLog')
    const m = [assistant([agentCall('top-agent')])]
    const c1 = recordChange(newTranscriptChanges(), { kind: 'reset', complete: true })
    const before = transcriptIndexFor({
      messages: m,
      transcriptChanges: c1
    } as never).subagentTasks()
    const m2 = [
      ...m,
      {
        ...assistant([
          { type: 'tool_result', toolRunId: 'top-agent', result: 'done', isError: false }
        ]),
        id: 'm-390'
      }
    ]
    const c2 = recordChange(c1, { kind: 'append', ids: ['m-390'] })
    const after = transcriptIndexFor({
      messages: m2,
      transcriptChanges: c2
    } as never).subagentTasks()
    expect(after).not.toBe(before)
    expect(before).toMatchObject([{ status: 'running' }])
    expect(after).toMatchObject([{ toolUseId: 'top-agent', status: 'completed' }])
  })

  // 0316 T-07 — child 메시지도 같은 캐시 규칙이다.
  const childText = (text: string, parentToolRunId: string): AppMessagePart => ({
    type: 'text',
    text,
    parentToolRunId
  })

  it('같은 메시지 배열·같은 부모의 child 메시지는 한 번만 만든다', async () => {
    const { transcriptIndexFor } = await import('./transcriptIndex')
    const { newTranscriptChanges, recordChange } = await import('./transcript/changeLog')
    const m = [assistant([agentCall('top-agent'), childText('답', 'top-agent')])]
    const s = {
      messages: m,
      transcriptChanges: recordChange(newTranscriptChanges(), { kind: 'reset', complete: true })
    } as never
    const first = transcriptIndexFor(s).childMessage('top-agent')
    expect(first?.parts).toEqual([{ type: 'text', text: '답' }])
    expect(transcriptIndexFor(s).childMessage('top-agent')).toBe(first)
  })

  it('child 메시지는 부모마다 따로 든다', async () => {
    const { transcriptIndexFor } = await import('./transcriptIndex')
    const { newTranscriptChanges, recordChange } = await import('./transcript/changeLog')
    const m = [
      assistant([agentCall('a'), agentCall('b'), childText('a 답', 'a'), childText('b 답', 'b')])
    ]
    const s = {
      messages: m,
      transcriptChanges: recordChange(newTranscriptChanges(), { kind: 'reset', complete: true })
    } as never
    const a = transcriptIndexFor(s).childMessage('a')
    const b = transcriptIndexFor(s).childMessage('b')
    expect(a?.parts).toEqual([{ type: 'text', text: 'a 답' }])
    expect(b?.parts).toEqual([{ type: 'text', text: 'b 답' }])
    expect(transcriptIndexFor(s).childMessage('a')).toBe(a)
    expect(transcriptIndexFor(s).childMessage('b')).toBe(b)
  })

  it('메시지 배열이 바뀌면 child 메시지를 새로 만든다', async () => {
    const { transcriptIndexFor } = await import('./transcriptIndex')
    const { newTranscriptChanges, recordChange } = await import('./transcript/changeLog')
    const m = [assistant([agentCall('top-agent'), childText('첫 답', 'top-agent')])]
    const c1 = recordChange(newTranscriptChanges(), { kind: 'reset', complete: true })
    const before = transcriptIndexFor({ messages: m, transcriptChanges: c1 } as never).childMessage(
      'top-agent'
    )
    const m2 = [...m, { ...assistant([childText('둘째 답', 'top-agent')]), id: 'm-430' }]
    const c2 = recordChange(c1, { kind: 'append', ids: ['m-430'] })
    const after = transcriptIndexFor({ messages: m2, transcriptChanges: c2 } as never).childMessage(
      'top-agent'
    )
    expect(after).not.toBe(before)
    expect(after?.parts).toEqual([
      { type: 'text', text: '첫 답' },
      { type: 'text', text: '둘째 답' }
    ])
  })

  // `null` 은 `toBe` 로 다시 계산했는지 가를 수 없다 — 파트를 읽은 횟수로 본다.
  it('child 가 없는 부모(null)도 칸에 들어 다시 전 파트를 돌지 않는다', async () => {
    const { transcriptIndexFor } = await import('./transcriptIndex')
    const { newTranscriptChanges, recordChange } = await import('./transcript/changeLog')
    let reads = 0
    const parts = [agentCall('top-agent')]
    const m = [
      {
        id: 'm-444',
        role: 'assistant' as const,
        createdAt: 1,
        get parts() {
          reads++
          return parts
        }
      }
    ]
    const s = {
      messages: m,
      transcriptChanges: recordChange(newTranscriptChanges(), { kind: 'reset', complete: true })
    } as never
    expect(transcriptIndexFor(s).childMessage('top-agent')).toBeNull()
    const afterFirst = reads
    expect(afterFirst).toBeGreaterThan(0)
    expect(transcriptIndexFor(s).childMessage('top-agent')).toBeNull()
    expect(reads).toBe(afterFirst)
  })

  it('isAsyncLaunchedResult 는 백그라운드 launched 결과만 true, deriveSubagentTaskStatus 는 running 으로 본다', () => {
    const launched = {
      output: { status: 'async_launched', agentId: 'agent-1', description: 'x', prompt: 'y' },
      isError: false
    }
    expect(isAsyncLaunchedResult(launched)).toBe(true)
    expect(isAsyncLaunchedResult({ output: { status: 'completed' }, isError: false })).toBe(false)
    expect(isAsyncLaunchedResult(undefined)).toBe(false)
    // 백그라운드로 막 시작된 부모 Task 는 '완료'가 아니라 '실행 중'.
    const call: ToolCall = { toolUseId: 't', name: 'Task', input: {}, result: launched }
    expect(deriveSubagentTaskStatus(call)).toBe('running')
  })

  const emptyCall: ToolCall = { toolUseId: 't', name: 'Task', input: {} }

  // 0204 D-023 / §10 EP-15 — 권위 필드 `reason` 이 메시지 부분문자열을 이긴다.
  //
  // 회귀의 실체: 채널 종료 정착은 `{ reason:'failed', message:'채널이 종료되어 서브에이전트가
  // 중단되었습니다.' }` 다. 메시지를 먼저 보면 '중단' 이 걸려 실패가 "사용자가 중단함" 으로
  // 읽힌다(verify r1 D1 · AC21 위반). 프로덕션 생산 지점 전수 2곳을 그대로 옮겨 단언한다.
  it('AT-21 — reason 이 failed 면 메시지에 중단이 들어 있어도 aborted 로 읽지 않는다', () => {
    // ① chat-turn/index.ts:68 → subagent-settlement.ts:28 (채널 종료)
    const channelDeath = {
      output: { reason: 'failed', message: '채널이 종료되어 서브에이전트가 중단되었습니다.' },
      isError: true
    }
    expect(isAbortedResult(channelDeath)).toBe(false)
    expect(deriveSubagentTaskStatus({ ...emptyCall, result: channelDeath })).toBe('failed')

    // ② settle.ts:26 (턴 실패 정착)
    const turnFailure = {
      output: { reason: 'failed', message: '오류로 중단되었습니다' },
      isError: true
    }
    expect(isAbortedResult(turnFailure)).toBe(false)
    expect(deriveSubagentTaskStatus({ ...emptyCall, result: turnFailure })).toBe('failed')
  })

  it('AT-21 회귀 짝 — reason 이 aborted 면 그대로 중단으로 읽는다', () => {
    const userStop = {
      output: { reason: 'aborted', message: '서브에이전트가 중단되었습니다.' },
      isError: true
    }
    expect(isAbortedResult(userStop)).toBe(true)
    expect(deriveSubagentTaskStatus({ ...emptyCall, result: userStop })).toBe('aborted')
  })

  it('AT-31 — 종단 정착의 사유 문구가 요약에 실린다(진행 중·성공은 null)', () => {
    const failed = subagentTasksFromMessages([
      {
        id: 'm-509',
        role: 'assistant',
        createdAt: 1,
        parts: [
          { type: 'tool_call', toolRunId: 'bgF', toolName: 'Task', args: { description: '실패' } },
          {
            type: 'tool_result',
            toolRunId: 'bgF',
            result: { reason: 'failed', message: '채널이 종료되어 서브에이전트가 중단되었습니다.' },
            isError: true
          }
        ]
      }
    ])
    expect(failed[0].settlementMessage).toBe('채널이 종료되어 서브에이전트가 중단되었습니다.')

    // 양성 짝 — 성공/진행 중은 사유가 없다(답변 요약을 사유 자리에 쓰지 않는다).
    const ok = subagentTasksFromMessages([
      {
        id: 'm-527',
        role: 'assistant',
        createdAt: 1,
        parts: [
          { type: 'tool_call', toolRunId: 'bgOk', toolName: 'Task', args: { description: '성공' } },
          { type: 'tool_result', toolRunId: 'bgOk', result: { summary: '다 했다' }, isError: false }
        ]
      }
    ])
    expect(ok[0].settlementMessage).toBeNull()
  })

  it('isAbortedResult 는 abort 마커 결과만 true(일반 에러는 false)', () => {
    expect(isAbortedResult({ output: { reason: 'aborted' }, isError: true })).toBe(true)
    expect(isAbortedResult({ output: { reason: 'user_cancelled' }, isError: true })).toBe(true)
    expect(isAbortedResult({ output: { message: '작업이 중단되었습니다.' }, isError: true })).toBe(
      true
    )
    // 일반 도구 에러(abort 마커 없음) → false.
    expect(isAbortedResult({ output: { message: 'command failed' }, isError: true })).toBe(false)
    // 성공 결과·미도착(undefined) → false.
    expect(isAbortedResult({ output: 'ok', isError: false })).toBe(false)
    expect(isAbortedResult(undefined)).toBe(false)
  })

  it('modelDisplayLabel 은 모델 id 를 친근한 라벨로 매핑한다', () => {
    expect(modelDisplayLabel('claude-haiku-4-5-20251001')).toBe('Haiku 4.5')
    expect(modelDisplayLabel('claude-3-5-haiku-20241022')).toBe('Haiku 3.5')
    expect(modelDisplayLabel('claude-sonnet-4-5')).toBe('Sonnet 4.5')
    expect(modelDisplayLabel('claude-opus-4-1')).toBe('Opus 4.1')
    expect(modelDisplayLabel('claude-fable-5')).toBe('Fable 5')
    expect(modelDisplayLabel('haiku')).toBe('Haiku')
    // 미인식 패밀리는 원형 보존.
    expect(modelDisplayLabel('gpt-4o')).toBe('gpt-4o')
  })
})

// 0325 EP-2 ① — segment 유무 판정은 한 정본이다(`segmentsForParts` 건너뛰기 · store live 유무).
describe('segment presence predicates', () => {
  it('segment text/reasoning visibility is the single rule', () => {
    expect(['', ' ', 'x'].map(hasSegmentText)).toEqual([false, false, true])
    expect(['', ' ', '\n\t', 'x', ' x '].map(hasSegmentReasoning)).toEqual([
      false,
      false,
      false,
      true,
      true
    ])
    // segmentsForParts 는 같은 판정으로 건너뛴다 — 보이는 내용이 없는 text와 reasoning을 건너뛴다.
    expect(
      segmentsForParts([
        { type: 'text', text: ' ' },
        { type: 'reasoning', text: '  ' },
        { type: 'text', text: '' }
      ])
    ).toEqual([])
  })
})

describe('segmentsForParts', () => {
  it('"텍스트 → 도구 → 텍스트" 순서를 분절 보존한다', () => {
    const parts: AppMessagePart[] = [
      { type: 'text', text: '확인할게요' },
      { type: 'tool_call', toolRunId: 't1', toolName: 'Read', args: { path: 'a' } },
      { type: 'tool_result', toolRunId: 't1', result: 'ok', isError: false },
      { type: 'text', text: '완료' }
    ]
    expect(segmentsForParts(parts)).toEqual([
      { kind: 'text', text: '확인할게요' },
      {
        kind: 'tools',
        calls: [
          {
            toolUseId: 't1',
            name: 'Read',
            input: { path: 'a' },
            result: { output: 'ok', isError: false }
          }
        ]
      },
      { kind: 'text', text: '완료' }
    ])
  })

  it('연속 도구는 한 tools 세그먼트로 묶는다', () => {
    const parts: AppMessagePart[] = [
      { type: 'tool_call', toolRunId: 't1', toolName: 'Read', args: {} },
      { type: 'tool_result', toolRunId: 't1', result: 'a', isError: false },
      { type: 'tool_call', toolRunId: 't2', toolName: 'Read', args: {} },
      { type: 'tool_result', toolRunId: 't2', result: 'b', isError: false }
    ]
    const segs = segmentsForParts(parts)
    expect(segs).toHaveLength(1)
    expect(segs[0]).toMatchObject({ kind: 'tools' })
    expect((segs[0] as { calls: unknown[] }).calls).toHaveLength(2)
  })

  it('AskUserQuestion 은 개별 ask 세그먼트로 분리한다', () => {
    const parts: AppMessagePart[] = [
      { type: 'tool_call', toolRunId: 't1', toolName: 'Bash', args: {} },
      { type: 'tool_call', toolRunId: 't2', toolName: 'AskUserQuestion', args: { q: '?' } }
    ]
    const segs = segmentsForParts(parts)
    expect(segs.map((s) => s.kind)).toEqual(['tools', 'ask'])
  })

  it('연속 reasoning 은 한 reasoning 세그먼트로 병합한다', () => {
    const parts: AppMessagePart[] = [
      { type: 'reasoning', text: 'r1', signature: 's1' },
      { type: 'reasoning', text: 'r2' },
      { type: 'text', text: 'x' }
    ]
    expect(segmentsForParts(parts)).toEqual([
      { kind: 'reasoning', items: [{ text: 'r1', signature: 's1' }, { text: 'r2' }] },
      { kind: 'text', text: 'x' }
    ])
  })

  it('error 는 개별 세그먼트, 빈 text 는 스킵', () => {
    const parts: AppMessagePart[] = [
      { type: 'text', text: '' },
      { type: 'error', error: { message: 'boom' } }
    ]
    expect(segmentsForParts(parts)).toEqual([{ kind: 'error', error: { message: 'boom' } }])
  })

  it('빈/공백 reasoning 파트는 스킵한다(빈 사고 카드 방지)', () => {
    const parts: AppMessagePart[] = [
      { type: 'reasoning', text: '' },
      { type: 'reasoning', text: '  \n  ' },
      { type: 'text', text: 'hello' }
    ]
    expect(segmentsForParts(parts)).toEqual([{ kind: 'text', text: 'hello' }])
  })

  it('compact_boundary / fork_boundary 는 구분선 세그먼트로 투영한다 (0064)', () => {
    const parts: AppMessagePart[] = [
      { type: 'compact_boundary', trigger: 'manual', preTokens: 155_000 },
      { type: 'fork_boundary' },
      { type: 'text', text: '이후 대화' }
    ]
    expect(segmentsForParts(parts)).toEqual([
      { kind: 'compact', trigger: 'manual', preTokens: 155_000 },
      { kind: 'fork' },
      { kind: 'text', text: '이후 대화' }
    ])
  })
})

it('D-003 whitespace text is transparent except after a visible text contribution', () => {
  const text = (text: string): AppMessagePart => ({ type: 'text', text })
  const tool: AppMessagePart = { type: 'tool_call', toolRunId: 't', toolName: 'Bash', args: {} }
  expect(segmentsForParts([text('  '), text('Hello'), text('\n\n'), text('World')])).toEqual([
    { kind: 'text', text: 'Hello\n\nWorld' }
  ])
  expect(segmentsForParts([tool, text(' '), tool]).map((s) => s.kind)).toEqual(['tools'])
})

it('D-034 invisible text is transparent like whitespace', () => {
  const text = (text: string): AppMessagePart => ({ type: 'text', text })
  const tool: AppMessagePart = { type: 'tool_call', toolRunId: 't', toolName: 'Bash', args: {} }
  for (const invisible of ['\u200b', '&nbsp;', '[ref]: https://example.com']) {
    // 앞 세그먼트가 text면 원문에 이어 붙는다(D-003 규칙 유지).
    expect(segmentsForParts([text('Hello'), text(invisible)])).toEqual([
      { kind: 'text', text: 'Hello' + invisible }
    ])
    // 앞이 도구면 세그먼트를 만들지 않는다.
    expect(segmentsForParts([tool, text(invisible), tool]).map((s) => s.kind)).toEqual(['tools'])
  }
  expect(segmentsForParts([tool, text('visible'), tool]).map((s) => s.kind)).toEqual([
    'tools',
    'text',
    'tools'
  ])
})

it('EP-1′ ② invisible reasoning forms no segment', () => {
  const reasoning = (text: string): AppMessagePart => ({ type: 'reasoning', text })
  expect(segmentsForParts([reasoning('\u200b')])).toEqual([])
  expect(segmentsForParts([reasoning('think')]).map((s) => s.kind)).toEqual(['reasoning'])
})

it('EP-1′ ③ invisible text between tools keeps one tool segment', () => {
  const tool = (id: string): AppMessagePart => ({
    type: 'tool_call',
    toolRunId: id,
    toolName: 'Bash',
    args: {}
  })
  const segments = segmentsForParts([
    { type: 'text', text: 'a' },
    tool('t1'),
    { type: 'text', text: '\u200b' },
    tool('t2')
  ])
  expect(segments.map((s) => s.kind)).toEqual(['text', 'tools'])
  expect(segments[1]?.kind === 'tools' && segments[1].calls.map((c) => c.toolUseId)).toEqual([
    't1',
    't2'
  ])
})

it('AC2⁗ block-context text forms a segment only when it renders (D-039)', () => {
  const text = (text: string): AppMessagePart => ({ type: 'text', text })
  const tool: AppMessagePart = { type: 'tool_call', toolRunId: 't', toolName: 'Bash', args: {} }
  for (const visible of [
    '[\r]: x',
    '[a]: <x\ry>',
    '\t&nbsp;',
    '    &nbsp;',
    '\ufeff\t&nbsp;',
    '\u200b\n[a]: x'
  ]) {
    expect(segmentsForParts([text(visible)])).toEqual([{ kind: 'text', text: visible }])
    expect(segmentsForParts([tool, text(visible), tool]).map((s) => s.kind)).toEqual([
      'tools',
      'text',
      'tools'
    ])
  }
  for (const hidden of [
    '[a]: x\r\n[b]: y',
    '\u200b\n    &nbsp;',
    '[a]: x\n    &nbsp;',
    '\ufeff[a]: x'
  ]) {
    expect(segmentsForParts([text(hidden)])).toEqual([])
    expect(segmentsForParts([tool, text(hidden), tool]).map((s) => s.kind)).toEqual(['tools'])
  }
})

it('AC2‴ a non-definition `[…]:` line forms a text segment', () => {
  const text = (text: string): AppMessagePart => ({ type: 'text', text })
  const tool: AppMessagePart = { type: 'tool_call', toolRunId: 't', toolName: 'Bash', args: {} }
  for (const visible of [
    '[ ]: x',
    '[a[b]: x',
    '[a\\]: x',
    '[\t]: https://x',
    `[${'a'.repeat(1000)}]: x`
  ]) {
    expect(segmentsForParts([text(visible)])).toEqual([{ kind: 'text', text: visible }])
    expect(segmentsForParts([tool, text(visible), tool]).map((s) => s.kind)).toEqual([
      'tools',
      'text',
      'tools'
    ])
  }
})
