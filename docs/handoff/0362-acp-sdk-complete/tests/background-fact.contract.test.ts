// 0362 IT-03 · AR-03 — 백그라운드 사실의 세션 이벤트 자리(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 백그라운드 사실(작업 · 목록 · 호출 · 연결 · 멈춤 요청)은 ACP 에 자리가 없어 세션 이벤트의 Orcinus orca 칸에 산다(ΔV5 D-019 ·
// ADR-027 결정 1). task · call · control 은 `session.task`, snapshot · connection 은 `session.state` 의 `oo.backgroundFact` 다
// (ADR-015 표). 사실의 모양은 기록 행(`background_task_events.payload_json`) 그대로라 지금 행을 그대로 읽는다(D-007 · ADR-030).
// `src/shared/session-events.ts` · `src/shared/background-task.ts` 의 선언을 컴파일러로 본다.

import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import { scaledBudget } from '../../scripts/test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000 }))

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SHARED = join(APP, 'src', 'shared')
const EVENTS = join(SHARED, 'session-events.ts')
const FACTS = join(SHARED, 'background-task.ts')
const VIRTUAL = join(SHARED, 'background-fact.testfixture.ts')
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

const FIXTURE = `import type { BackgroundFact } from './background-task'
import type { SessionEvent, SessionEventOoValues } from './session-events'

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Deep<T> = T extends object ? { [K in keyof T]: Deep<T[K]> } : T
export const same = <A, B>(proof: Same<Deep<A>, Deep<B>>): Same<Deep<A>, Deep<B>> => proof

type TaskFact = NonNullable<SessionEventOoValues['session.task']['backgroundFact']>
type StateFact = NonNullable<SessionEventOoValues['session.state']['backgroundFact']>

// 자리 — task · call · control 은 session.task, snapshot · connection 은 session.state(ADR-015 표). 두 칸이 사실 전부를 나눠 갖는다.
same<TaskFact['type'], 'background.task' | 'background.call' | 'background.control'>(true)
same<StateFact['type'], 'background.snapshot' | 'background.connection'>(true)
same<TaskFact | StateFact, BackgroundFact>(true)

// 사실 세션 이벤트는 ACP 값 없이 Orcinus orca 칸만으로 실린다.
export const task: SessionEvent<'session.task'> = { type: 'session.task', sessionId: 's', oo: { backgroundFact: { type: 'background.control', sessionId: 's', source: { generation: 'g', sequence: 1, receivedAt: 0, replay: false }, taskId: 't', state: 'requested' } } }
export const state: SessionEvent<'session.state'> = { type: 'session.state', sessionId: 's', oo: { backgroundFact: { type: 'background.connection', sessionId: 's', source: { generation: 'g', sequence: 2, receivedAt: 0, replay: false }, state: 'connected' } } }

// 사실은 기록 행 그대로다 — 봉투(세션 · 수신 원천)와 다섯 종류의 필드가 지금 행과 같다(D-007 · ADR-030 같은 DB 행).
type Source = { generation: string; sequence: number; receivedAt: number; replay: boolean; uuid?: string }
type OutputRef = { id: string; field: string; value: string; kind: 'file' | 'uri' | 'directory'; canRead?: boolean }
type Envelope = { sessionId: string; source: Source }
same<Extract<BackgroundFact, { type: 'background.task' }>, Envelope & { type: 'background.task'; taskId: string; toolUseId?: string; phase: 'started' | 'progress' | 'updated' | 'notification'; patch: { taskType?: string; description?: string; status?: string; isBackgrounded?: boolean; ambient?: boolean; spawnDepth?: number; subagentType?: string; endTime?: number; totalPausedMs?: number; error?: string; summary?: string; lastToolName?: string; totalTokens?: number; toolUses?: number; durationMs?: number; usage?: unknown; outputFile?: string; resourceLinks?: unknown; outputRefs?: OutputRef[]; agentId?: string; parentToolUseId?: string; parentAgentId?: string } }>(true)
same<Extract<BackgroundFact, { type: 'background.snapshot' }>, Envelope & { type: 'background.snapshot'; tasks: { taskId: string; taskType?: string; description?: string; ambient?: boolean }[] }>(true)
same<Extract<BackgroundFact, { type: 'background.call' }>, Envelope & { type: 'background.call'; toolUseId: string; toolName?: string; parentToolUseId?: string; phase: 'started' | 'progress' | 'returned'; input?: unknown; result?: unknown; structuredOutput?: unknown; meta?: unknown; patch?: { model?: string; agentId?: string; taskId?: string; runId?: string; mode?: 'foreground' | 'background' | 'remote'; status?: string; outputRefs?: OutputRef[]; outputFile?: string; canReadOutputFile?: boolean; retry?: unknown; heartbeat?: boolean; elapsedTimeSeconds?: number; summary?: string; usage?: unknown } }>(true)
same<Extract<BackgroundFact, { type: 'background.connection' }>, Envelope & { type: 'background.connection'; state: 'connected' | 'resynchronizing' | 'disconnected' | 'terminated'; sdkVersion?: string; cliVersion?: string; cliPath?: string; reason?: string }>(true)
same<Extract<BackgroundFact, { type: 'background.control' }>, Envelope & { type: 'background.control'; taskId: string; state: 'requested' | 'acknowledged' | 'failed' | 'unconfirmed'; error?: string }>(true)
`

describe('0362 IT-03 백그라운드 사실의 세션 이벤트 자리', () => {
  it('task · call · control 은 session.task, snapshot · connection 은 session.state 의 oo.backgroundFact 이고 사실은 기록 행 모양이다', () => {
    expect(compile(FIXTURE, [EVENTS, FACTS])).toEqual([])
  })
})
