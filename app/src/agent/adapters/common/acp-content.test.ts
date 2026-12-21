import { describe, expect, it } from 'vitest'
import { OO_OUTPUT_CAPTURED_UPDATE, OO_SCHEDULES_UPDATE } from './acp-extensions'
import type { NormalizedEvent } from '../../../shared/ipc'
import { acpChildSession, acpToolKind, createAcpContent } from './acp-content'
import { ACP_INTERNAL_ERROR } from './acp-port'

function seqIds(): () => string {
  let n = 0
  return () => `id-${++n}`
}

describe('acpChildSession · acpToolKind', () => {
  it('부모 도구 호출 id 로 하위 세션 id 를 만든다', () => {
    expect(acpChildSession('call-42')).toBe('subagent:call-42')
  })

  it('도구 이름을 대소문자 구분 없이 ACP 도구 종류로 대응하고 미등록은 other 다', () => {
    expect(acpToolKind('Read')).toBe('read')
    expect(acpToolKind('notebookread')).toBe('read')
    expect(acpToolKind('Edit')).toBe('edit')
    expect(acpToolKind('MultiEdit')).toBe('edit')
    expect(acpToolKind('Write')).toBe('edit')
    expect(acpToolKind('NotebookEdit')).toBe('edit')
    expect(acpToolKind('patch')).toBe('edit')
    expect(acpToolKind('Grep')).toBe('search')
    expect(acpToolKind('Glob')).toBe('search')
    expect(acpToolKind('LS')).toBe('search')
    expect(acpToolKind('list')).toBe('search')
    expect(acpToolKind('Bash')).toBe('execute')
    expect(acpToolKind('bashoutput')).toBe('execute')
    expect(acpToolKind('WebFetch')).toBe('fetch')
    expect(acpToolKind('websearch')).toBe('fetch')
    expect(acpToolKind('ExitPlanMode')).toBe('switch_mode')
    expect(acpToolKind('enterplanmode')).toBe('switch_mode')
    expect(acpToolKind('UnknownCustomTool')).toBe('other')
  })
})

describe('createAcpContent — 표 C1 (VP-01)', () => {
  it('메시지와 생각 조각은 열린 id 를 공유하고 완성에서 같은 id 로 닫으며 다음 조각은 새 id 를 얻는다', () => {
    const content = createAcpContent(seqIds())
    const out = content.map([
      { type: 'message.delta', delta: { text: '안' } },
      { type: 'message.reasoning.delta', delta: { text: '생각1' } },
      { type: 'message.delta', delta: { text: '녕' } },
      {
        type: 'message.completed',
        message: { text: '안녕' },
        nativeMessageId: 'native-msg-1'
      },
      {
        type: 'message.reasoning',
        text: '생각1끝',
        nativeMessageId: 'native-th-1',
        signature: 'sig-1'
      },
      { type: 'message.delta', delta: { text: '새글' } },
      { type: 'message.completed', message: { text: '새글' } },
      { type: 'message.reasoning', text: '즉시생각' }
    ] as NormalizedEvent[])

    expect(out).toStrictEqual([
      {
        kind: 'update',
        update: {
          sessionUpdate: 'agent_message_chunk',
          messageId: 'id-1',
          content: { type: 'text', text: '안' }
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'agent_thought_chunk',
          messageId: 'id-2',
          content: { type: 'text', text: '생각1' }
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'agent_message_chunk',
          messageId: 'id-1',
          content: { type: 'text', text: '녕' }
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'agent_message',
          messageId: 'id-1',
          content: [{ type: 'text', text: '안녕' }],
          _meta: { 'com.orcinus-orca/nativeMessageId': 'native-msg-1' }
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'agent_thought',
          messageId: 'id-2',
          content: [{ type: 'text', text: '생각1끝' }],
          _meta: {
            'com.orcinus-orca/nativeMessageId': 'native-th-1',
            'com.orcinus-orca/signature': 'sig-1'
          }
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'agent_message_chunk',
          messageId: 'id-3',
          content: { type: 'text', text: '새글' }
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'agent_message',
          messageId: 'id-3',
          content: [{ type: 'text', text: '새글' }]
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'agent_thought',
          messageId: 'id-4',
          content: [{ type: 'text', text: '즉시생각' }]
        }
      }
    ])
  })

  it('도구 호출 시작·성공·오류·비실행·철회와 정의된 _meta 만 남기는 규칙을 따른다', () => {
    const content = createAcpContent(seqIds())
    const started = content.map([
      {
        type: 'tool.call.started',
        toolRunId: 'tr-1',
        toolName: 'Read',
        args: { path: 'a.ts' },
        nativeMessageId: 'nm-1',
        providerTool: 'claude:Read',
        editPreview: { filePath: 'a.ts', oldText: 'a', newText: 'b' }
      },
      {
        type: 'tool.call.started',
        toolRunId: 'tr-2',
        toolName: 'Bash',
        args: null
      },
      {
        type: 'tool.call.started',
        toolRunId: 'tr-3',
        toolName: 'Grep',
        args: {}
      }
    ] as NormalizedEvent[])

    expect(started).toStrictEqual([
      {
        kind: 'update',
        update: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'tr-1',
          title: 'Read',
          name: 'Read',
          kind: 'read',
          status: 'in_progress',
          rawInput: { path: 'a.ts' },
          _meta: {
            'com.orcinus-orca/nativeMessageId': 'nm-1',
            'com.orcinus-orca/providerTool': 'claude:Read',
            'com.orcinus-orca/editPreview': { filePath: 'a.ts', oldText: 'a', newText: 'b' }
          }
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'tr-2',
          title: 'Bash',
          name: 'Bash',
          kind: 'execute',
          status: 'in_progress',
          rawInput: null
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'tr-3',
          title: 'Grep',
          name: 'Grep',
          kind: 'search',
          status: 'in_progress',
          rawInput: {}
        }
      }
    ])

    const completed = content.map([
      {
        type: 'tool.call.completed',
        toolRunId: 'tr-1',
        toolName: 'Read',
        result: { ok: true },
        isError: false,
        durationMs: 15,
        nativeMessageId: 'nm-c1',
        subagentMeta: { sessionId: 's' },
        structuredOutput: { lines: 3 }
      },
      {
        type: 'tool.call.completed',
        toolRunId: 'tr-2',
        toolName: 'Bash',
        result: 'boom',
        isError: true
      },
      {
        type: 'tool.call.completed',
        toolRunId: 'tr-3',
        toolName: 'Grep',
        result: null,
        isError: false,
        nonExecution: { reason: 'denied' }
      },
      {
        type: 'tool.call.retracted',
        toolRunIds: ['tr-4', 'tr-5']
      }
    ] as NormalizedEvent[])

    expect(completed).toStrictEqual([
      {
        kind: 'update',
        update: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'tr-1',
          status: 'completed',
          rawOutput: { ok: true },
          _meta: {
            'com.orcinus-orca/nativeMessageId': 'nm-c1',
            'com.orcinus-orca/durationMs': 15,
            'com.orcinus-orca/subagentMeta': { sessionId: 's' },
            'com.orcinus-orca/structuredOutput': { lines: 3 }
          }
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'tr-2',
          status: 'failed',
          rawOutput: 'boom'
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'tr-3',
          status: 'cancelled',
          rawOutput: null,
          _meta: {
            'com.orcinus-orca/isError': false,
            'com.orcinus-orca/nonExecution': { reason: 'denied' }
          }
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'tr-4',
          status: 'cancelled',
          _meta: { 'com.orcinus-orca/retracted': true }
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'tr-5',
          status: 'cancelled',
          _meta: { 'com.orcinus-orca/retracted': true }
        }
      }
    ])
  })

  it('하위 에이전트 첫 일 앞에는 subagent_update 와 session 조각을 한 번만 내고 중첩·제목 폴백·상태 거울을 지킨다', () => {
    const content = createAcpContent(seqIds())
    const out = content.map([
      // 부모 도구 시작 args.description 을 기억한다 (빈 공백은 무시).
      {
        type: 'tool.call.started',
        toolRunId: 'parent-1',
        toolName: 'Agent',
        args: { description: '파일 탐색' }
      },
      {
        type: 'tool.call.started',
        toolRunId: 'parent-blank',
        toolName: 'Agent',
        args: { description: '   ' }
      },
      // description 없는 subagent.task 는 기억한 도구 description 을 쓰고, 그마저 없으면 subagentType 을 쓴다.
      {
        type: 'subagent.task',
        phase: 'started',
        taskId: 't-1',
        toolUseId: 'parent-1',
        subagentType: 'Explore',
        model: 'sonnet',
        runState: 'running',
        isBackgrounded: false,
        background: false
      },
      // 같은 부모로 온 중첩 메시지 조각은 다시 소개하지 않는다.
      {
        type: 'message.delta',
        delta: { text: '하위응답' },
        parentToolRunId: 'parent-1'
      },
      // 하위 세션 안의 도구 호출과 손자 하위 세션(2단계 중첩)
      {
        type: 'tool.call.started',
        toolRunId: 'child-tool',
        toolName: 'Read',
        args: {},
        parentToolRunId: 'parent-1'
      },
      {
        type: 'message.delta',
        delta: { text: '손자' },
        parentToolRunId: 'child-tool'
      },
      // child-tool 완료·철회는 parentToolRunId 없이도 기억한 하위 세션으로 간다.
      {
        type: 'tool.call.completed',
        toolRunId: 'child-tool',
        toolName: 'Read',
        result: 'ok',
        isError: false
      },
      {
        type: 'tool.call.retracted',
        toolRunIds: ['child-tool']
      },
      // progress 는 state 없이 _meta.task 만 낸다.
      {
        type: 'subagent.task',
        phase: 'progress',
        taskId: 't-1',
        toolUseId: 'parent-1',
        durationMs: 120,
        toolUses: 2,
        lastToolName: 'Read'
      },
      // 정착(completed · failed · stopped)
      {
        type: 'subagent.task',
        phase: 'settled',
        taskId: 't-1',
        toolUseId: 'parent-1',
        status: 'completed',
        summary: '다 찾음'
      },
      {
        type: 'subagent.task',
        phase: 'settled',
        taskId: 't-2',
        toolUseId: 'parent-blank',
        subagentType: 'Plan',
        status: 'failed'
      },
      {
        type: 'subagent.task',
        phase: 'started',
        taskId: 't-3',
        toolUseId: 'parent-3',
        description: '명시 제목',
        status: 'stopped'
      },
      {
        type: 'subagent.task',
        phase: 'settled',
        taskId: 't-3',
        toolUseId: 'parent-3',
        status: 'stopped'
      },
      {
        type: 'subagent.task',
        phase: 'settled',
        taskId: 't-4',
        toolUseId: 'parent-3'
      }
    ] as NormalizedEvent[])

    // parent-1 소개가 한 번만 난다.
    const parentAnnouncements = out.filter(
      (s) =>
        s.kind === 'update' &&
        s.update.sessionUpdate === 'subagent_update' &&
        s.update.sessionId === 'subagent:parent-1' &&
        'title' in s.update
    )
    expect(parentAnnouncements).toStrictEqual([
      {
        kind: 'update',
        update: {
          sessionUpdate: 'subagent_update',
          sessionId: 'subagent:parent-1',
          title: '파일 탐색'
        }
      }
    ])

    // tool_call_content_chunk type:'session' 이 부모 세션에 붙는다.
    expect(out).toContainEqual({
      kind: 'update',
      update: {
        sessionUpdate: 'tool_call_content_chunk',
        toolCallId: 'parent-1',
        content: { type: 'session', sessionId: 'subagent:parent-1' }
      }
    })

    // 손자 소개는 부모 도구 세션('subagent:parent-1') 으로 나가고 제목이 없으면 title 키를 두지 않는다.
    const grandChildAnnounce = out.find(
      (s) =>
        s.kind === 'update' &&
        s.update.sessionUpdate === 'subagent_update' &&
        s.update.sessionId === 'subagent:child-tool'
    )
    expect(grandChildAnnounce).toStrictEqual({
      kind: 'update',
      session: 'subagent:parent-1',
      update: {
        sessionUpdate: 'subagent_update',
        sessionId: 'subagent:child-tool'
      }
    })
    expect(out).toContainEqual({
      kind: 'update',
      session: 'subagent:child-tool',
      update: {
        sessionUpdate: 'agent_message_chunk',
        messageId: 'id-2',
        content: { type: 'text', text: '손자' }
      }
    })

    // child-tool 완료/철회가 하위 세션으로 라우팅되고, parentToolRunId 가 있는 완료도 scope 를 탄다.
    expect(out).toContainEqual({
      kind: 'update',
      session: 'subagent:parent-1',
      update: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 'child-tool',
        status: 'completed',
        rawOutput: 'ok'
      }
    })
    expect(out).toContainEqual({
      kind: 'update',
      session: 'subagent:parent-1',
      update: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 'child-tool',
        status: 'cancelled',
        _meta: { 'com.orcinus-orca/retracted': true }
      }
    })

    // parent-blank 는 공백 description 을 무시하고 subagentType ('Plan') 을 title 로 쓴다.
    expect(out).toContainEqual({
      kind: 'update',
      update: {
        sessionUpdate: 'subagent_update',
        sessionId: 'subagent:parent-blank',
        title: 'Plan'
      }
    })
    // failed summary 없음 → 기본 메시지 'subagent failed'
    expect(out).toContainEqual({
      kind: 'update',
      session: 'subagent:parent-blank',
      update: {
        sessionUpdate: 'state_update',
        state: 'idle',
        stopReason: 'error',
        error: { code: ACP_INTERNAL_ERROR, message: 'subagent failed' }
      }
    })

    // progress 는 _meta.task 만 내고 state 는 없다.
    expect(out).toContainEqual({
      kind: 'update',
      update: {
        sessionUpdate: 'subagent_update',
        sessionId: 'subagent:parent-1',
        _meta: {
          'com.orcinus-orca/task': {
            phase: 'progress',
            taskId: 't-1',
            durationMs: 120,
            toolUses: 2,
            lastToolName: 'Read'
          }
        }
      }
    })

    // completed, stopped 상태 거울 검증
    expect(out).toContainEqual({
      kind: 'update',
      session: 'subagent:parent-1',
      update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' }
    })
    expect(out).toContainEqual({
      kind: 'update',
      session: 'subagent:parent-3',
      update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'cancelled' }
    })

    // settled 에 status 가 없으면 state_update 를 내지 않고 subagent_update 에 state 도 없다.
    const t4Updates = out.filter(
      (s) =>
        s.kind === 'update' &&
        s.update.sessionUpdate === 'subagent_update' &&
        s.update._meta?.['com.orcinus-orca/task'] &&
        (s.update._meta['com.orcinus-orca/task'] as { taskId?: string }).taskId === 't-4'
    )
    expect(t4Updates).toHaveLength(1)
    expect(t4Updates[0]!.kind === 'update' && 'state' in t4Updates[0]!.update).toBe(false)
  })

  it('progress 단계는 status 가 있어도 state 를 내지 않고, task description 이 도구 설명보다 우선하며, 하위 세션 메시지도 닫힌 뒤 새 id 를 받는다', () => {
    const content = createAcpContent(seqIds())
    const out = content.map([
      {
        type: 'tool.call.started',
        toolRunId: 'p-prio',
        toolName: 'Agent',
        args: { description: '도구 설명' }
      },
      {
        type: 'subagent.task',
        phase: 'progress',
        taskId: 't-prog',
        toolUseId: 'p-prio',
        description: '작업 설명',
        status: 'completed'
      },
      { type: 'message.delta', delta: { text: '하위1' }, parentToolRunId: 'p-prio' },
      { type: 'message.completed', message: { text: '하위1' }, parentToolRunId: 'p-prio' },
      { type: 'message.delta', delta: { text: '하위2' }, parentToolRunId: 'p-prio' }
    ] as NormalizedEvent[])

    // subagent.task.description ('작업 설명') 이 args.description ('도구 설명') 보다 우선한다.
    const announce = out.find(
      (s) =>
        s.kind === 'update' && s.update.sessionUpdate === 'subagent_update' && 'title' in s.update
    )
    expect(announce).toStrictEqual({
      kind: 'update',
      update: {
        sessionUpdate: 'subagent_update',
        sessionId: 'subagent:p-prio',
        title: '작업 설명'
      }
    })

    // progress + status:'completed' 에서는 state_update 를 내지 않고 subagent_update 에 state 를 싣지 않는다.
    expect(out.some((s) => s.kind === 'update' && s.update.sessionUpdate === 'state_update')).toBe(
      false
    )
    const taskUpdate = out.find(
      (s) =>
        s.kind === 'update' &&
        s.update.sessionUpdate === 'subagent_update' &&
        s.update._meta?.['com.orcinus-orca/task']
    )
    expect(taskUpdate?.kind === 'update' && 'state' in taskUpdate.update).toBe(false)

    // 하위 세션 메시지가 닫힌 뒤 다음 조각은 새 messageId ('id-2') 를 받는다.
    const msgs = out.filter(
      (s) =>
        s.kind === 'update' &&
        (s.update.sessionUpdate === 'agent_message_chunk' ||
          s.update.sessionUpdate === 'agent_message')
    )
    expect(msgs).toStrictEqual([
      {
        kind: 'update',
        session: 'subagent:p-prio',
        update: {
          sessionUpdate: 'agent_message_chunk',
          messageId: 'id-1',
          content: { type: 'text', text: '하위1' }
        }
      },
      {
        kind: 'update',
        session: 'subagent:p-prio',
        update: {
          sessionUpdate: 'agent_message',
          messageId: 'id-1',
          content: [{ type: 'text', text: '하위1' }]
        }
      },
      {
        kind: 'update',
        session: 'subagent:p-prio',
        update: {
          sessionUpdate: 'agent_message_chunk',
          messageId: 'id-2',
          content: { type: 'text', text: '하위2' }
        }
      }
    ])
  })

  it('tool.call.completed 에 parentToolRunId 가 있으면 그 하위 세션으로 나간다', () => {
    const content = createAcpContent(seqIds())
    const out = content.map([
      {
        type: 'tool.call.completed',
        sessionId: 's',
        toolRunId: 'x-1',
        result: 'done',
        isError: false,
        parentToolRunId: 'p-1'
      }
    ] as NormalizedEvent[])
    expect(out.at(-1)).toStrictEqual({
      kind: 'update',
      session: 'subagent:p-1',
      update: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 'x-1',
        status: 'completed',
        rawOutput: 'done'
      }
    })
  })

  it('telemetry·error·turn.aborted 는 열린 메시지 id 를 닫고, usage·compaction·확장 알림을 낸다', () => {
    const content = createAcpContent(seqIds())

    // 1. delta -> error 는 id-1 을 비우고 failed 신호를 낸다.
    content.map([{ type: 'message.delta', delta: { text: 'a' } }] as NormalizedEvent[])
    expect(
      content.map([
        {
          type: 'error',
          error: { message: 'fail', category: 'stream_error', retryable: false }
        }
      ] as NormalizedEvent[])
    ).toStrictEqual([
      {
        kind: 'failed',
        error: { message: 'fail', category: 'stream_error', retryable: false }
      }
    ])
    const afterError = content.map([
      { type: 'message.delta', delta: { text: 'b' } }
    ] as NormalizedEvent[])
    expect(afterError[0]).toMatchObject({ update: { messageId: 'id-2' } })

    // 2. turn.aborted 역시 열린 id 를 비운다.
    expect(
      content.map([{ type: 'turn.aborted', reason: 'user_cancelled' }] as NormalizedEvent[])
    ).toStrictEqual([])
    const afterAbort = content.map([
      { type: 'message.delta', delta: { text: 'c' } }
    ] as NormalizedEvent[])
    expect(afterAbort[0]).toMatchObject({ update: { messageId: 'id-3' } })

    // 3. telemetry (usage 있음 / 없음)
    const withUsage = content.map([
      {
        type: 'telemetry',
        usage: { contextTokens: 1200, contextWindow: 200000, costUsd: 0.05 }
      },
      { type: 'telemetry' }
    ] as NormalizedEvent[])
    expect(withUsage).toStrictEqual([
      {
        kind: 'update',
        update: {
          sessionUpdate: 'usage_update',
          used: 1200,
          size: 200000,
          cost: { amount: 0.05, currency: 'USD' },
          _meta: {
            'com.orcinus-orca/usage': { contextTokens: 1200, contextWindow: 200000, costUsd: 0.05 }
          }
        }
      }
    ])
    const afterTelemetry = content.map([
      { type: 'message.delta', delta: { text: 'd' } }
    ] as NormalizedEvent[])
    expect(afterTelemetry[0]).toMatchObject({ update: { messageId: 'id-4' } })

    // partial usage (필드가 하나도 없는 빈 usage)
    expect(content.map([{ type: 'telemetry', usage: {} }] as NormalizedEvent[])).toStrictEqual([
      {
        kind: 'update',
        update: {
          sessionUpdate: 'usage_update',
          _meta: { 'com.orcinus-orca/usage': {} }
        }
      }
    ])

    // 4. session.compacted
    expect(
      content.map([
        {
          type: 'session.compacted',
          nativeMessageId: 'cmp-native',
          trigger: 'auto',
          preTokens: 100,
          postTokens: 20
        },
        { type: 'session.compacted' }
      ] as NormalizedEvent[])
    ).toStrictEqual([
      {
        kind: 'update',
        update: {
          sessionUpdate: 'compaction_update',
          compactionId: 'id-5',
          status: 'completed',
          _meta: {
            'com.orcinus-orca/nativeMessageId': 'cmp-native',
            'com.orcinus-orca/trigger': 'auto',
            'com.orcinus-orca/preTokens': 100,
            'com.orcinus-orca/postTokens': 20
          }
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'compaction_update',
          compactionId: 'id-6',
          status: 'completed'
        }
      }
    ])

    // 5. 확장 이벤트 (session.schedules, output.captured) 및 미대응 이벤트
    const artifact = {
      id: 'art-1',
      kind: 'file',
      title: 'report',
      path: '/tmp/report.txt',
      mimeType: 'text/plain',
      sizeBytes: 10
    }
    expect(
      content.map([
        {
          type: 'session.schedules',
          schedules: [{ id: 'sch-1', schedule: '* * * * *', prompt: 'ping', recurring: true }],
          pendingWakeup: false
        },
        { type: 'session.schedules', schedules: [] },
        { type: 'output.captured', toolRunId: 'tr-9', artifact },
        { type: 'output.captured' },
        { type: 'response.boundary', boundary: { kind: 'turn', parts: [] } },
        { type: 'turn.ended', reason: 'completed' }
      ] as NormalizedEvent[])
    ).toStrictEqual([
      {
        kind: 'update',
        update: {
          sessionUpdate: OO_SCHEDULES_UPDATE,
          schedules: [{ id: 'sch-1', schedule: '* * * * *', prompt: 'ping', recurring: true }],
          pendingWakeup: false
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: OO_SCHEDULES_UPDATE,
          schedules: []
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: OO_OUTPUT_CAPTURED_UPDATE,
          toolCallId: 'tr-9',
          artifact
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: OO_OUTPUT_CAPTURED_UPDATE
        }
      }
    ])
  })

  it('0362 §10 C2·C3 — 실행 안 됨 오류 여부, 실패 소유 키 조건, 세션 확정 패치', () => {
    const content = createAcpContent(seqIds())
    const out = content.map([
      {
        type: 'tool.call.completed',
        toolRunId: 'c-true',
        result: null,
        isError: true,
        nonExecution: { source: 'host', kind: 'no_result' }
      },
      {
        type: 'tool.call.completed',
        toolRunId: 'c-false',
        result: null,
        isError: false,
        nonExecution: { source: 'host', kind: 'no_result' }
      },
      { type: 'tool.call.completed', toolRunId: 'f-1', result: 'err', isError: true },
      { type: 'tool.call.completed', toolRunId: 'ok-1', result: 'ok', isError: false },
      {
        type: 'error',
        error: { message: 'none', category: 'stream_error', retryable: false }
      },
      {
        type: 'error',
        error: { message: 'empty', category: 'stream_error', retryable: false },
        responseInputIds: []
      },
      {
        type: 'error',
        error: { message: 'owned', category: 'stream_error', retryable: true },
        responseInputIds: ['u1'],
        nativeMessageId: 'n1'
      },
      {
        type: 'error',
        error: { message: 'native-only', category: 'stream_error', retryable: false },
        nativeMessageId: 'n2'
      },
      { type: 'session.updated', sessionId: 's1', patch: { model: 'm1' } },
      { type: 'session.updated', sessionId: 's1', patch: {} }
    ] as NormalizedEvent[])

    expect(out).toStrictEqual([
      {
        kind: 'update',
        update: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'c-true',
          status: 'cancelled',
          rawOutput: null,
          _meta: {
            'com.orcinus-orca/isError': true,
            'com.orcinus-orca/nonExecution': { source: 'host', kind: 'no_result' }
          }
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'c-false',
          status: 'cancelled',
          rawOutput: null,
          _meta: {
            'com.orcinus-orca/isError': false,
            'com.orcinus-orca/nonExecution': { source: 'host', kind: 'no_result' }
          }
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'f-1',
          status: 'failed',
          rawOutput: 'err'
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'ok-1',
          status: 'completed',
          rawOutput: 'ok'
        }
      },
      {
        kind: 'failed',
        error: { message: 'none', category: 'stream_error', retryable: false }
      },
      {
        kind: 'failed',
        error: { message: 'empty', category: 'stream_error', retryable: false }
      },
      {
        kind: 'failed',
        error: { message: 'owned', category: 'stream_error', retryable: true },
        responseInputIds: ['u1'],
        nativeMessageId: 'n1'
      },
      {
        kind: 'failed',
        error: { message: 'native-only', category: 'stream_error', retryable: false },
        nativeMessageId: 'n2'
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'session_info_update',
          _meta: { 'com.orcinus-orca/session': { model: 'm1' } }
        }
      },
      {
        kind: 'update',
        update: {
          sessionUpdate: 'session_info_update',
          _meta: { 'com.orcinus-orca/session': {} }
        }
      }
    ])
  })
})
