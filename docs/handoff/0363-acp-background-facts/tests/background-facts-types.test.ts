// 0363 IT-04 · AR-01 — 백그라운드 사실 · 원본 기록의 끝 상태 타입 계약(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 컴파일러로 본다(plan §3-1 · §10-A).
// - 에이전트 포트의 확장 갱신에 `_com.orcinus-orca/background_fact`(몸통 `fact`)와 `_com.orcinus-orca/provider_message`(몸통
//   `record`)가 더해진다. 값은 기록 행 모양 그대로다 — 사실 다섯 종류, 원본 한 종류(0362 D-019).
// - 채널(`LiveTurn`)에는 출력 묶음이 없다 — 어댑터의 출력은 ACP 갱신이고 `run()` 은 묶이지 못한 실패만 돌려준다(0362
//   D-003 · 0365 S-12).
// - 세션 이벤트의 Orcinus orca 칸 `backgroundFact` 는 종류대로 좁혀진다 — 작업 · 호출 · 제어는 `session.task`, 목록 ·
//   연결은 `session.state`(0362 D-007).
// - 옛 이름 `BackgroundEvent` · `ProviderMessageEvent` 는 공용 모듈이 내보내지 않는다(0362 D-009).

import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import { scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000 }))

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const COMMON = join(APP, 'src', 'agent', 'adapters', 'common')
const VIRTUAL = join(COMMON, 'background-facts.contract.testfixture.ts')
const CHECKED = [
  join(COMMON, 'acp-extensions.ts'),
  join(APP, 'src', 'node', 'adapters', 'common', 'types.ts'),
  join(APP, 'src', 'shared', 'background-task.ts'),
  join(APP, 'src', 'shared', 'session-events.ts')
]
const canonical = (path: string): string => resolve(path).replaceAll('\\', '/').toLowerCase()

// 0360 IT-02 와 같은 검사 옵션이다(저장소 기본 설정을 직접 적는다). 채널 타입(`node/adapters/common/types.ts`)이 데이터
// 호스트 타입을 따라 읽으므로 실행 주체를 넘는 시험 자리(`scripts/policy/`)에 둔다. 가상 파일은 디스크에 없다.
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

const FIXTURE = `import type { AcpMeta } from '../../../shared/acp/v2'
import type { ClassifiedError, TurnFailureReceipt } from '../../../shared/ipc'
import type { LiveTurn } from '../../../node/adapters/common/types'
import type { SessionEventOoValues } from '../../../shared/session-events'
import type { BackgroundFact, ProviderMessageRecord, BackgroundEventSource, BackgroundTaskIdentity, BackgroundTaskPatch, BackgroundCallPatch } from '../../../shared/background-task'
import { OO_BACKGROUND_FACT_UPDATE, OO_PROVIDER_MESSAGE_UPDATE } from './acp-extensions'
import type { OoAcpExtensionUpdate } from './acp-extensions'

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Deep<T> = T extends object ? { [K in keyof T]: Deep<T[K]> } : T
export const same = <A, B>(proof: Same<Deep<A>, Deep<B>>): Same<Deep<A>, Deep<B>> => proof
type Meta = { _meta?: AcpMeta | null }
type Group = { messageKey?: string; messageKeySource?: 'owner' }
type Envelope = { sessionId: string; source: BackgroundEventSource }

export const factName: '_com.orcinus-orca/background_fact' = OO_BACKGROUND_FACT_UPDATE
export const recordName: '_com.orcinus-orca/provider_message' = OO_PROVIDER_MESSAGE_UPDATE
same<typeof OO_BACKGROUND_FACT_UPDATE, '_com.orcinus-orca/background_fact'>(true)
same<typeof OO_PROVIDER_MESSAGE_UPDATE, '_com.orcinus-orca/provider_message'>(true)

same<Extract<OoAcpExtensionUpdate, { sessionUpdate: '_com.orcinus-orca/background_fact' }>, Meta & { sessionUpdate: '_com.orcinus-orca/background_fact'; fact: BackgroundFact }>(true)
same<Extract<OoAcpExtensionUpdate, { sessionUpdate: '_com.orcinus-orca/provider_message' }>, Meta & { sessionUpdate: '_com.orcinus-orca/provider_message'; record: ProviderMessageRecord }>(true)

same<BackgroundFact, Envelope & (
  | { type: 'background.task'; taskId: string; toolUseId?: string; phase: 'started' | 'progress' | 'updated' | 'notification'; patch: BackgroundTaskPatch }
  | { type: 'background.snapshot'; tasks: BackgroundTaskIdentity[] }
  | { type: 'background.call'; toolUseId: string; toolName?: string; parentToolUseId?: string; phase: 'started' | 'progress' | 'returned'; input?: unknown; result?: unknown; structuredOutput?: unknown; meta?: unknown; patch?: BackgroundCallPatch }
  | { type: 'background.connection'; state: 'connected' | 'resynchronizing' | 'disconnected' | 'terminated'; sdkVersion?: string; cliVersion?: string; cliPath?: string; reason?: string }
  | { type: 'background.control'; taskId: string; state: 'requested' | 'acknowledged' | 'failed' | 'unconfirmed'; error?: string }
)>(true)
same<ProviderMessageRecord, Envelope & { type: 'provider.message'; raw: unknown; interpretationErrors?: string[] }>(true)

same<Extract<keyof LiveTurn, 'eventBatches'>, never>(true)
same<LiveTurn['run'], () => Promise<{ readonly unbound: readonly ClassifiedError[] }>>(true)

same<SessionEventOoValues['session.task'], Group & {
  notice?: { toolCallId: string; status?: 'completed' | 'failed' | 'stopped'; durationMs?: number; summary?: string }
  background?: true
  backgroundFact?: Extract<BackgroundFact, { type: 'background.task' | 'background.call' | 'background.control' }>
}>(true)
same<SessionEventOoValues['session.state'], Group & {
  error?: ClassifiedError
  failure?: TurnFailureReceipt
  nativeMessageId?: string
  backgroundFact?: Extract<BackgroundFact, { type: 'background.snapshot' | 'background.connection' }>
}>(true)
`

describe('0363 IT-04 백그라운드 사실 · 원본 기록의 끝 상태 타입', () => {
  it('확장 갱신 두 종류 · 채널의 출력 · 세션 이벤트 칸이 plan 표와 같고 선언 자리의 검사가 통과한다', () => {
    expect(compile(FIXTURE, CHECKED)).toEqual([])
  })

  it('옛 이름은 공용 모듈이 내보내지 않는다', () => {
    const probe = `import type { BackgroundEvent } from '../../../shared/background-task'
import type { ProviderMessageEvent } from '../../../shared/background-task'
export type Probe = [BackgroundEvent, ProviderMessageEvent]
`
    const diagnostics = compile(probe, [CHECKED[2]!])
    // 내보내지 않는 이름(TS2305) — 비슷한 이름이 있으면 그 이름을 권하는 TS2724 로 온다.
    expect(diagnostics.map((line) => line.replace(/^\S+ /, ''))).toEqual([
      expect.stringMatching(/^TS(?:2305|2724) .*'BackgroundEvent'/),
      expect.stringMatching(/^TS(?:2305|2724) .*'ProviderMessageEvent'/)
    ])
  })
})
