// 0359 IT-02 · AR-02 — 세션 이벤트의 모양과 Orcinus orca 필드 표(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// `src/shared/session-events.ts` 의 `SessionEvent` 가 종류마다 `{ type, sessionId, acp?, oo? }` 이고 종류로 좁히면 ACP 값·
// Orcinus orca 필드가 함께 좁혀지는지, 1단계 저장이 쓰는 Orcinus orca 필드 표(`SessionEventOoValues`)가 plan §8-B 표와 같은지
// 컴파일러로 본다(T-02). 표의 칸은 ACP 값과 그 `_meta` 에 없는 값만 갖는다. 파일은 타입만 낸다(0345 IT-02 가 본다).
//
// 0360 S-12 정정(설계 턴): 창(2단계)이 같은 표에 화면 칸을 더하고 `session.state` 의 `responseBoundary` 를 지운다(0360 D-006 —
// 구간 id 는 ACP 확장 `_meta`). 표의 칸별 핀은 0360 IT-02(`session-events.screen.contract.test.ts`)가 갖고, 여기는 세션 이벤트의
// 모양과 표가 이름마다 칸을 가짐만 본다.

import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import { scaledBudget } from '../../scripts/test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000 }))

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SHARED = join(APP, 'src', 'shared')
const EVENTS = join(SHARED, 'session-events.ts')
const VIRTUAL = join(SHARED, 'session-events.storage.testfixture.ts')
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
import type { SessionEvent, SessionEventAcpValues, SessionEventOoValues, SessionEventType } from './session-events'

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Deep<T> = T extends object ? { [K in keyof T]: Deep<T[K]> } : T
export const same = <A, B>(proof: Same<Deep<A>, Deep<B>>): Same<Deep<A>, Deep<B>> => proof

// 세션 이벤트 — 종류마다 { type, sessionId, acp?, oo? }. 종류로 좁히면 acp · oo 가 그 종류의 칸으로 좁혀진다.
same<SessionEvent['type'], SessionEventType>(true)
same<SessionEvent<'session.tool'>, { type: 'session.tool'; sessionId: string; acp?: SessionEventAcpValues['session.tool']; oo?: SessionEventOoValues['session.tool'] }>(true)
same<SessionEvent<'session.state'>, { type: 'session.state'; sessionId: string; acp?: SessionEventAcpValues['session.state']; oo?: SessionEventOoValues['session.state'] }>(true)
same<Extract<SessionEvent, { type: 'session.message' }>, SessionEvent<'session.message'>>(true)
same<Extract<SessionEvent, { type: 'artifact.published' }>['acp'], undefined>(true)
same<SessionEvent<'session.message'>['acp'], Extract<Acp.AcpSessionUpdate, { sessionUpdate: 'user_message' | 'agent_message' | 'agent_message_chunk' | 'agent_thought' | 'agent_thought_chunk' }> | undefined>(true)

// Orcinus orca 필드 표는 이름마다 한 칸 — 칸별 모양은 0360 IT-02.
same<keyof SessionEventOoValues, SessionEventType>(true)
`

describe('0359 IT-02 세션 이벤트 모양과 Orcinus orca 필드 표', () => {
  it('SessionEvent 모양과 SessionEventOoValues 의 이름별 칸이 plan 과 같고 선언 자리의 검사가 통과한다', () => {
    expect(compile(FIXTURE, [EVENTS])).toEqual([])
  })
})
