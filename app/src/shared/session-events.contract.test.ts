// 0345 IT-02 · AR-02 — 호스트 간 세션 이벤트의 이름·ACP 동봉 규칙·퇴역 대응표(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// `src/shared/session-events.ts` 의 이름 목록과 이벤트별 ACP 값 표, `src/shared/ipc.ts` 의 퇴역 대응표가 plan §5 표와
// 같은지 컴파일러로 본다. 두 선언 자리가 스스로 거는 검사(빠짐·남음 · 모든 갱신 종류가 실림 · 이름이 ACP 와 겹치지
// 않음)는 그 파일의 진단으로 드러난다. 새 어휘 파일은 타입만 내고, ipc.ts 의 런타임 출력은 새 파일을 부르지 않는다.

import { readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import { scaledBudget } from '../../scripts/test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000 }))

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SHARED = join(APP, 'src', 'shared')
const EVENTS = join(SHARED, 'session-events.ts')
const IPC = join(SHARED, 'ipc.ts')
const VIRTUAL = join(SHARED, 'session-events.testfixture.ts')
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

const FIXTURE = `import type * as Acp from './acp/v2'
import type { BackgroundEvent, ProviderMessageEvent } from './background-task'
import type { NormalizedEvent, RetiredEventSuccessors } from './ipc'
import type { SessionEventAcpValues, SessionEventType } from './session-events'

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
export const same = <A, B>(proof: Same<A, B>): Same<A, B> => proof
type U<K extends Acp.AcpSessionUpdateKind> = Extract<Acp.AcpSessionUpdate, { sessionUpdate: K }>

// 이름 — plan §5 의 열다섯.
same<SessionEventType, 'session.message' | 'session.tool' | 'session.state' | 'session.permission' | 'session.task' | 'session.info' | 'session.compaction' | 'session.notice' | 'session.schedules' | 'session.activity' | 'prompt.queued' | 'prompt.accepted' | 'prompt.cancelled' | 'artifact.published' | 'worktree.progress'>(true)
// 이름은 ACP 갱신 종류·메서드와 겹치지 않는다 — ACP 값은 주 종류가 아니라 필드다.
same<Extract<SessionEventType, Acp.AcpSessionUpdateKind | Acp.AcpMethod>, never>(true)

// 이벤트별 ACP 값 — 에이전트 포트가 낸 모양 그대로.
same<keyof SessionEventAcpValues, SessionEventType>(true)
same<SessionEventAcpValues['session.message'], U<'user_message' | 'agent_message' | 'agent_message_chunk' | 'agent_thought' | 'agent_thought_chunk'>>(true)
same<SessionEventAcpValues['session.tool'], U<'tool_call_update' | 'tool_call_content_chunk'>>(true)
same<SessionEventAcpValues['session.state'], U<'state_update' | 'usage_update'>>(true)
// 0355(S-12): session.permission 은 elicitation 요청·응답도 싣는다 — 그 핀은 0355 시험이 갖는다.
same<Extract<SessionEventAcpValues['session.permission'], Acp.AcpRequestPermissionRequest | Acp.AcpRequestPermissionResponse>, Acp.AcpRequestPermissionRequest | Acp.AcpRequestPermissionResponse>(true)
same<SessionEventAcpValues['session.task'], U<'subagent_update' | 'terminal_update' | 'terminal_output_chunk' | 'tool_call_update' | 'tool_call_content_chunk'>>(true)
same<SessionEventAcpValues['session.info'], U<'session_info_update' | 'config_option_update'>>(true)
same<SessionEventAcpValues['session.compaction'], U<'compaction_update' | 'compaction_summary_chunk'>>(true)
same<SessionEventAcpValues['session.notice'], U<'notice'>>(true)
same<SessionEventAcpValues['session.schedules'], never>(true)
same<SessionEventAcpValues['session.activity'], never>(true)
same<SessionEventAcpValues['prompt.queued'], Acp.AcpPromptRequest['prompt']>(true)
same<SessionEventAcpValues['prompt.accepted'], Acp.AcpPromptResponse>(true)
same<SessionEventAcpValues['prompt.cancelled'], never>(true)
same<SessionEventAcpValues['artifact.published'], never>(true)
same<SessionEventAcpValues['worktree.progress'], never>(true)
// 포트의 모든 갱신 종류가 어느 이벤트엔가 실린다.
same<Exclude<Acp.AcpSessionUpdateKind, Extract<SessionEventAcpValues[SessionEventType], { sessionUpdate: string }>['sessionUpdate']>, never>(true)

// 퇴역 대응표 — 지금 에이전트 호스트가 내는 이벤트 종류 전부가 칸을 갖고, 칸은 plan §5 표와 같다.
same<keyof RetiredEventSuccessors, NormalizedEvent['type'] | BackgroundEvent['type'] | ProviderMessageEvent['type']>(true)
same<RetiredEventSuccessors, {
  'response.boundary': []
  'session.updated': ['session.info']
  'worktree.preparing': ['worktree.progress']
  'message.delta': ['session.message']
  'message.queued': ['prompt.queued']
  'input.echo': []
  'input.received': ['session.message']
  'session.schedules': ['session.schedules']
  'message.committed': ['session.message', 'prompt.accepted']
  'message.cancelled': ['prompt.cancelled']
  'message.submitted': []
  'chat.activity': ['session.activity']
  'session.compacted': ['session.compaction']
  'message.completed': ['session.message']
  'message.reasoning': ['session.message']
  'message.reasoning.delta': ['session.message']
  'tool.call.started': ['session.tool']
  'tool.call.completed': ['session.tool']
  'tool.call.retracted': ['session.tool']
  'artifact.published': ['artifact.published']
  'output.captured': ['artifact.published']
  'subagent.task': ['session.task']
  telemetry: ['session.state']
  error: ['session.state']
  'turn.retrying': ['session.notice']
  'turn.aborted': ['session.state']
  'turn.ended': []
  'permission.requested': ['session.permission']
  'permission.resolved': ['session.permission']
  'background.task': ['session.task']
  'background.snapshot': ['session.state']
  'background.call': ['session.task']
  'background.connection': ['session.state']
  'background.control': ['session.task']
  'provider.message': []
}>(true)
`

const emitted = (path: string): string =>
  ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }
  }).outputText

describe('0345 IT-02 호스트 간 세션 이벤트 어휘와 퇴역 대응표', () => {
  it('이름·ACP 값 표·퇴역 대응표가 plan 과 같고 선언 자리의 검사가 통과한다', () => {
    expect(compile(FIXTURE, [EVENTS, IPC])).toEqual([])
  })

  it('새 어휘 파일은 타입만 내고, ipc.ts 의 런타임 출력은 새 파일을 부르지 않는다', () => {
    expect(
      emitted(EVENTS)
        .replace(/\/\/.*$/gm, '')
        .trim()
    ).toBe('export {};')
    const ipc = emitted(IPC)
    expect(ipc).not.toContain('session-events')
    expect(ipc).not.toContain('background-task')
    expect(ipc).not.toContain('RetiredEventSuccessors')
  })
})
