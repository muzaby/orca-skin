// 0357 IT-03 · AR-03 — 작업 중지의 ACP v2 값 계약(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// `src/shared/acp/v2.ts` 가 `terminal/cancel` · `tool_call/cancel`(client → agent)을 ACP v2 스키마(schema/v2/schema.json,
// 2026-12-15 읽음) 모양 그대로 옮겼는지 컴파일러로 본다. 쓰는 메서드 목록에 둘이 들고(0345·0355 핀에서 옮긴 것), cancel
// 능력은 터미널 · 도구 호출 · 하위 세션 갱신에 실린다.

import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import { scaledBudget } from '../../../scripts/test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000 }))

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const ACP = join(APP, 'src', 'shared', 'acp', 'v2.ts')
const VIRTUAL = join(APP, 'src', 'shared', 'acp', 'cancel.testfixture.ts')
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

const FIXTURE = `import type * as Acp from './v2'

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
export const same = <A, B>(proof: Same<A, B>): Same<A, B> => proof

same<Acp.AcpMethod, 'session/prompt' | 'session/cancel' | 'session/request_permission' | 'session/set_config_option' | 'session/update' | 'elicitation/create' | 'terminal/cancel' | 'tool_call/cancel'>(true)

export const terminal: Acp.AcpCancelTerminalRequest = { sessionId: 's', terminalId: 't1', _meta: null }
export const tool: Acp.AcpCancelToolCallRequest = { sessionId: 's', toolCallId: 'c1' }
export const accepted: Acp.AcpCancelTerminalResponse = {}
export const acceptedTool: Acp.AcpCancelToolCallResponse = { _meta: { 'com.orcinus-orca/x': 1 } }
export const cancellable: Acp.AcpSessionUpdate[] = [
  { sessionUpdate: 'terminal_update', terminalId: 't1', capabilities: { cancel: {} } },
  { sessionUpdate: 'terminal_update', terminalId: 't1', exitStatus: {}, capabilities: null },
  { sessionUpdate: 'tool_call_update', toolCallId: 'task:w', status: 'in_progress', capabilities: { cancel: {} } },
  { sessionUpdate: 'subagent_update', sessionId: 'child', capabilities: { cancel: null } }
]

// @ts-expect-error terminal/cancel 은 terminalId 가 필수다.
export const noTerminal: Acp.AcpCancelTerminalRequest = { sessionId: 's' }
// @ts-expect-error tool_call/cancel 은 sessionId 가 필수다.
export const noSession: Acp.AcpCancelToolCallRequest = { toolCallId: 'c1' }
// @ts-expect-error 쓰지 않는 메서드(terminal/kill)는 없다.
export const kill: Acp.AcpMethod = 'terminal/kill'
`

describe('0357 IT-03 작업 중지의 ACP v2 값', () => {
  it('terminal/cancel · tool_call/cancel 과 cancel 능력이 스키마 모양 그대로다', () => {
    expect(compile(FIXTURE, [ACP])).toEqual([])
  })
})
