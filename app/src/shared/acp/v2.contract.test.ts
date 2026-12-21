// 0345 IT-01 · AR-01 — 에이전트 포트의 ACP v2 값 계약(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// `src/shared/acp/v2.ts` 가 ACP v2 스키마(2026-12-11 읽음)에서 쓰는 부분을 스키마 모양 그대로 옮겼는지 컴파일러로
// 본다. 스키마를 따르는 값은 통과하고, 어긋나는 값은 `@ts-expect-error` 줄에서 막혀야 한다(막히지 않으면 TS2578).
// 파일이 원문 주소·읽은 날짜·프로토콜 버전을 머리에 적고, 타입만 내는지(런타임 코드 0)도 본다.

import { readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import { scaledBudget } from '../../../scripts/test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000 }))

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const ACP = join(APP, 'src', 'shared', 'acp', 'v2.ts')
const VIRTUAL = join(APP, 'src', 'shared', 'acp', 'contract.testfixture.ts')
const canonical = (path: string): string => resolve(path).replaceAll('\\', '/').toLowerCase()

// 저장소 기본 설정(@electron-toolkit/tsconfig)과 같은 검사 옵션이다. tsconfig 파일을 펼치면 include 가 다른 실행
// 주체의 디렉터리를 읽어 시험 경계 가드에 걸리므로 옵션을 직접 적는다. 공용 코드라 @types 를 싣지 않는다.
const OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  strict: true,
  noImplicitAny: false,
  noImplicitReturns: true,
  noUnusedLocals: true,
  noUnusedParameters: true,
  isolatedModules: true,
  esModuleInterop: true,
  resolveJsonModule: true,
  forceConsistentCasingInFileNames: true,
  skipLibCheck: true,
  types: [],
  noEmit: true
}

/** 가상 파일 하나를 루트로 컴파일해 그 파일과 `checked` 파일의 진단을 `경로:줄 TS코드 메시지` 로 낸다. */
function compile(content: string, checked: string[]): string[] {
  const host = ts.createCompilerHost(OPTIONS)
  const read = host.getSourceFile.bind(host)
  const exists = host.fileExists.bind(host)
  host.fileExists = (path) => canonical(path) === canonical(VIRTUAL) || exists(path)
  host.getSourceFile = (path, version, onError, createNew) =>
    canonical(path) === canonical(VIRTUAL)
      ? ts.createSourceFile(path, content, version, true)
      : read(path, version, onError, createNew)
  const program = ts.createProgram([VIRTUAL], OPTIONS, host)
  const wanted = [VIRTUAL, ...checked].map(canonical)
  const files = program.getSourceFiles().filter((file) => wanted.includes(canonical(file.fileName)))
  expect(files.map((file) => canonical(file.fileName)).sort()).toEqual([...wanted].sort())
  return files
    .flatMap((file) => [
      ...program.getSyntacticDiagnostics(file),
      ...program.getSemanticDiagnostics(file)
    ])
    .map((d) => {
      const where = d.file
        ? `${relative(APP, d.file.fileName)}:${d.file.getLineAndCharacterOfPosition(d.start ?? 0).line + 1}`
        : '?'
      return `${where} TS${d.code} ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`
    })
}

// 스키마 모양을 따르는 값(통과)과 어긋나는 값(@ts-expect-error)을 한 파일에 둔다. 줄마다 한 사례다.
const FIXTURE = `import type * as Acp from './v2'

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
export const same = <A, B>(proof: Same<A, B>): Same<A, B> => proof

// 쓰는 메서드와 갱신 종류 — 이 목록 밖은 옮기지 않는다. 0355·0357(S-12): 뒤 handoff 가 더한 메서드는 그 시험이 핀으로 갖는다.
same<Extract<Acp.AcpMethod, 'session/prompt' | 'session/cancel' | 'session/request_permission' | 'session/set_config_option' | 'session/update'>, 'session/prompt' | 'session/cancel' | 'session/request_permission' | 'session/set_config_option' | 'session/update'>(true)
same<Acp.AcpSessionUpdateKind, 'user_message' | 'agent_message' | 'agent_message_chunk' | 'agent_thought' | 'agent_thought_chunk' | 'tool_call_update' | 'tool_call_content_chunk' | 'state_update' | 'usage_update' | 'subagent_update' | 'terminal_update' | 'terminal_output_chunk' | 'session_info_update' | 'config_option_update' | 'compaction_update' | 'compaction_summary_chunk' | 'notice'>(true)

// 닫힌 값 목록 — 스키마의 열린 가지(other·unknown)는 옮기지 않는다. ToolKind 의 'other' 는 스키마의 기본 종류다.
same<Acp.AcpStopReason, 'end_turn' | 'max_tokens' | 'max_turn_requests' | 'refusal' | 'cancelled' | 'error'>(true)
same<Acp.AcpStateUpdate['state'], 'running' | 'requires_action' | 'idle' | 'unknown'>(true)
same<Acp.AcpToolCallStatus, 'pending' | 'in_progress' | 'paused' | 'completed' | 'failed' | 'cancelled'>(true)
same<Acp.AcpToolKind, 'read' | 'edit' | 'delete' | 'move' | 'search' | 'execute' | 'think' | 'fetch' | 'switch_mode' | 'other'>(true)
same<Acp.AcpPermissionOptionKind, 'allow_once' | 'allow_always' | 'reject_once' | 'reject_always'>(true)
same<Acp.AcpContentBlock['type'], 'text' | 'image' | 'resource_link' | 'resource'>(true)
same<Acp.AcpToolCallContent['type'], 'content' | 'diff' | 'terminal' | 'session'>(true)
same<Acp.AcpBackgroundWork['type'], 'terminal' | 'tool_call' | 'subagent'>(true)
same<Acp.AcpSessionConfigOptionCategory, 'mode' | 'model' | 'model_config' | 'speed' | 'thought_level'>(true)
same<Acp.AcpRequestCancelledCode, -32800>(true)

// 메서드 값 — 스키마 모양 그대로.
export const prompt: Acp.AcpPromptRequest = { sessionId: 's', prompt: [{ type: 'text', text: '빌드가 왜 깨졌지?' }, { type: 'resource_link', uri: 'file:///repo/build.log', name: 'build.log' }], idempotencyKey: 'req-42' }
export const promptWithImage: Acp.AcpPromptRequest = { sessionId: 's', prompt: [{ type: 'image', data: 'iVBORw0=', mimeType: 'image/png' }, { type: 'resource', resource: { uri: 'file:///repo/a.ts', text: 'x' } }] }
export const accepted: Acp.AcpPromptResponse = { messageId: 'm1' }
export const cancel: Acp.AcpCancelSessionNotification = { sessionId: 's' }
export const permission: Acp.AcpRequestPermissionRequest = { sessionId: 's', title: 'Bash 실행', options: [{ optionId: 'a', name: '허용', kind: 'allow_once' }, { optionId: 'r', name: '거부', kind: 'reject_once' }], subject: { type: 'tool_call', toolCall: { toolCallId: 'c1', title: 'npm test', kind: 'execute', status: 'pending' } } }
export const commandPermission: Acp.AcpRequestPermissionRequest = { sessionId: 's', title: '명령 실행', options: [{ optionId: 'a', name: '허용', kind: 'allow_always' }], subject: { type: 'command', command: 'rm -rf out', cwd: '/repo' } }
export const chosen: Acp.AcpRequestPermissionResponse = { outcome: { outcome: 'selected', optionId: 'a' } }
export const dismissed: Acp.AcpRequestPermissionResponse = { outcome: { outcome: 'cancelled' } }
export const setMode: Acp.AcpSetSessionConfigOptionRequest = { sessionId: 's', configId: 'mode', type: 'id', value: 'plan' }
export const setFlag: Acp.AcpSetSessionConfigOptionRequest = { sessionId: 's', configId: 'fast', type: 'boolean', value: true }
export const configured: Acp.AcpSetSessionConfigOptionResponse = { configOptions: [{ configId: 'fast', name: '빠르게', type: 'boolean', currentValue: true }] }

// 세션 갱신 — 갱신 종류마다 하나 이상.
export const updates: Acp.AcpUpdateSessionNotification[] = [
  { sessionId: 's', update: { sessionUpdate: 'user_message', messageId: 'm1', content: [{ type: 'text', text: '안녕' }], _meta: { 'com.orcinus-orca/origin': 'harness' } } },
  { sessionId: 's', update: { sessionUpdate: 'agent_message', messageId: 'm2' } },
  { sessionId: 's', update: { sessionUpdate: 'agent_message_chunk', messageId: 'm2', content: { type: 'text', text: '부분' } } },
  { sessionId: 's', update: { sessionUpdate: 'agent_thought', messageId: 'm3', content: null } },
  { sessionId: 's', update: { sessionUpdate: 'agent_thought_chunk', messageId: 'm3', content: { type: 'text', text: '생각' } } },
  { sessionId: 's', update: { sessionUpdate: 'tool_call_update', toolCallId: 'c1', status: 'completed', content: [{ type: 'diff', changes: [{ operation: 'modify', path: '/repo/a.ts' }], patch: { format: 'git_patch', text: '@@' } }], locations: [{ path: '/repo/a.ts', line: 3 }], rawInput: { file: 'a.ts' } } },
  { sessionId: 's', update: { sessionUpdate: 'tool_call_update', toolCallId: 'c2', kind: 'other', content: [{ type: 'session', sessionId: 'child' }, { type: 'content', content: { type: 'text', text: '결과' } }], capabilities: { cancel: {} } } },
  { sessionId: 's', update: { sessionUpdate: 'tool_call_content_chunk', toolCallId: 'c1', content: { type: 'terminal', terminalId: 't1' } } },
  { sessionId: 's', update: { sessionUpdate: 'state_update', state: 'running', background: [] } },
  { sessionId: 's', update: { sessionUpdate: 'state_update', state: 'requires_action' } },
  { sessionId: 's', update: { sessionUpdate: 'state_update', state: 'unknown', background: null } },
  { sessionId: 's', update: { sessionUpdate: 'state_update', state: 'idle' } },
  { sessionId: 's', update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'cancelled', background: [{ type: 'subagent', sessionId: 'child' }, { type: 'terminal', terminalId: 't1' }, { type: 'tool_call', toolCallId: 'c9' }] } },
  { sessionId: 's', update: { sessionUpdate: 'state_update', state: 'idle', stopReason: 'error', error: { code: -32603, message: '하네스가 끝났다' } } },
  { sessionId: 's', update: { sessionUpdate: 'usage_update', used: 1200, size: 200000, cost: { amount: 0.12, currency: 'USD' } } },
  { sessionId: 's', update: { sessionUpdate: 'subagent_update', sessionId: 'child', title: 'Explore', state: { state: 'idle', stopReason: 'end_turn' } } },
  { sessionId: 's', update: { sessionUpdate: 'terminal_update', terminalId: 't1', command: 'npm test', exitStatus: { exitCode: 1, signal: null }, size: { cols: 80, rows: 24 } } },
  { sessionId: 's', update: { sessionUpdate: 'terminal_output_chunk', terminalId: 't1', data: 'b2s=' } },
  { sessionId: 's', update: { sessionUpdate: 'session_info_update', title: '빌드 조사', updatedAt: '2026-12-11T00:00:00Z' } },
  { sessionId: 's', update: { sessionUpdate: 'config_option_update', configOptions: [{ configId: 'mode', name: '권한 모드', category: 'mode', type: 'select', currentValue: 'default', options: [{ value: 'default', name: '기본' }, { value: 'plan', name: '계획' }] }] } },
  { sessionId: 's', update: { sessionUpdate: 'compaction_update', compactionId: 'k1', status: 'completed', summary: [{ type: 'text', text: '요약' }] } },
  { sessionId: 's', update: { sessionUpdate: 'compaction_summary_chunk', compactionId: 'k1', content: { type: 'text', text: '요약' } } },
  { sessionId: 's', update: { sessionUpdate: 'notice', severity: 'warning', title: '재시도 1/3', description: '과부하' } }
]

// 어긋나는 값 — 줄마다 막혀야 한다.
// @ts-expect-error v2 prompt 응답은 messageId 만 갖는다(끝남은 state_update 가 싣는다).
export const v1Response: Acp.AcpPromptResponse = { messageId: 'm', stopReason: 'end_turn' }
// @ts-expect-error 빈 prompt 는 보내지 않는다.
export const emptyPrompt: Acp.AcpPromptRequest = { sessionId: 's', prompt: [] }
// @ts-expect-error v2 권한 요청은 title 을 갖고 도구 호출은 subject 에 싣는다(v1 의 최상위 toolCall 이 아니다).
export const v1Permission: Acp.AcpRequestPermissionRequest = { sessionId: 's', options: [{ optionId: 'a', name: '허용', kind: 'allow_once' }], toolCall: { toolCallId: 'c' } }
// @ts-expect-error 권한 요청은 title 이 필수다.
export const noTitle: Acp.AcpRequestPermissionRequest = { sessionId: 's', options: [{ optionId: 'a', name: '허용', kind: 'allow_once' }] }
// @ts-expect-error 선택지가 없는 권한 요청은 없다.
export const noOptions: Acp.AcpRequestPermissionRequest = { sessionId: 's', title: 't', options: [] }
// @ts-expect-error error 는 stopReason 이 'error' 일 때만 싣는다.
export const errorOnEndTurn: Acp.AcpSessionUpdate = { sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn', error: { code: 1, message: 'x' } }
// @ts-expect-error stopReason 은 idle 에만 있다.
export const stopWhileRunning: Acp.AcpSessionUpdate = { sessionUpdate: 'state_update', state: 'running', stopReason: 'end_turn' }
// @ts-expect-error 열린 값(other)은 옮기지 않는다.
export const otherStatus: Acp.AcpToolCallStatus = 'other'
// @ts-expect-error v2 에는 tool_call 갱신이 없다(만들기도 tool_call_update 로 한다).
export const v1ToolCall: Acp.AcpSessionUpdate = { sessionUpdate: 'tool_call', toolCallId: 'c', title: 't' }
// @ts-expect-error 설정 값은 type·value 를 요청 객체에 펼쳐 싣는다.
export const nestedValue: Acp.AcpSetSessionConfigOptionRequest = { sessionId: 's', configId: 'mode', value: { type: 'id', value: 'plan' } }
// @ts-expect-error diff 는 바뀐 파일을 하나 이상 갖는다.
export const emptyDiff: Acp.AcpToolCallContent = { type: 'diff', changes: [] }
// @ts-expect-error v1 의 diff 모양(path·oldText·newText)이 아니다.
export const v1Diff: Acp.AcpToolCallContent = { type: 'diff', path: '/a.ts', oldText: 'a', newText: 'b' }
// @ts-expect-error 쓰지 않는 갱신 종류(plan_update)는 옮기지 않는다.
export const planUpdate: Acp.AcpSessionUpdate = { sessionUpdate: 'plan_update', entries: [] }
// @ts-expect-error 쓰지 않는 내용 종류(audio)는 옮기지 않는다.
export const audio: Acp.AcpContentBlock = { type: 'audio', data: 'AAAA', mimeType: 'audio/wav' }
// @ts-expect-error 메시지 조각은 messageId 를 갖는다.
export const chunkWithoutId: Acp.AcpSessionUpdate = { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'x' } }
// @ts-expect-error 알림 제목은 필수다.
export const noticeWithoutTitle: Acp.AcpSessionUpdate = { sessionUpdate: 'notice', severity: 'info' }
`

describe('0345 IT-01 ACP v2 에이전트 포트 값', () => {
  it('스키마 모양의 값은 통과하고 어긋나는 값은 막힌다', () => {
    expect(compile(FIXTURE, [ACP])).toEqual([])
  })

  it('머리 주석이 원문 주소·읽은 날짜·프로토콜 버전을 적는다', () => {
    const head = readFileSync(ACP, 'utf8').split('\n').slice(0, 12).join('\n')
    expect(head).toContain('https://agentclientprotocol.com/protocol/v2/schema.md')
    expect(head).toContain('2026-12-11')
    expect(head).toContain('protocolVersion 2')
  })

  it('타입만 내고 런타임 코드가 없다', () => {
    const out = ts.transpileModule(readFileSync(ACP, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }
    }).outputText
    expect(out.replace(/\/\/.*$/gm, '').trim()).toBe('export {};')
  })
})
