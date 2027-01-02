// 0358 IT-01 · AR-01 — ACP 값 타입은 SDK 타입에서 온다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// `src/shared/acp/v2.ts` 는 프록시 `./sdk` 로만 SDK 를 읽고(ADR-026), SDK 와 같은 타입은 별칭이다 — 다시 선언하지 않는다.
// 좁힌 타입(닫힌 값 목록 · 비지 않은 배열 · 쓰는 종류만)은 SDK 타입에 대입된다 — H5 가 SDK 연결로 그대로 보낼 수 있다.
// 쓰는 메서드는 SDK 메서드 상수의 값이다. 컴파일러로 본다.

import { readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import { scaledBudget } from '../../../scripts/test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000 }))

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const ACP = join(APP, 'src', 'shared', 'acp', 'v2.ts')
const VIRTUAL = join(APP, 'src', 'shared', 'acp', 'sdk.testfixture.ts')
const canonical = (path: string): string => resolve(path).replaceAll('\\', '/').toLowerCase()

// 저장소 기본 설정(@electron-toolkit/tsconfig)과 같은 검사 옵션이다. 공용 코드라 @types 를 싣지 않는다.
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
  skipLibCheck: true,
  types: []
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
import type * as Sdk from './sdk'

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Sub<A, B> = [A] extends [B] ? true : false
export const same = <A, B>(proof: Same<A, B>): Same<A, B> => proof
export const sub = <A, B>(proof: Sub<A, B>): Sub<A, B> => proof

// SDK 와 같은 타입은 별칭이다 — 다시 선언하지 않는다.
same<Acp.AcpSessionId, Sdk.SessionId>(true)
same<Acp.AcpMessageId, Sdk.MessageId>(true)
same<Acp.AcpToolCallId, Sdk.ToolCallId>(true)
same<Acp.AcpTerminalId, Sdk.TerminalId>(true)
same<Acp.AcpAbsolutePath, Sdk.AbsolutePath>(true)
same<Acp.AcpError, Sdk.Error>(true)
same<Acp.AcpTextResourceContents, Sdk.TextResourceContents>(true)
same<Acp.AcpToolCallLocation, Sdk.ToolCallLocation>(true)
same<Acp.AcpPromptResponse, Sdk.PromptResponse>(true)
same<Acp.AcpCancelSessionNotification, Sdk.CancelSessionNotification>(true)
same<Acp.AcpCancelTerminalRequest, Sdk.CancelTerminalRequest>(true)
same<Acp.AcpCancelTerminalResponse, Sdk.CancelTerminalResponse>(true)
same<Acp.AcpCancelToolCallRequest, Sdk.CancelToolCallRequest>(true)
same<Acp.AcpCancelToolCallResponse, Sdk.CancelToolCallResponse>(true)
same<Acp.AcpEnumOption, Sdk.EnumOption>(true)

// 좁힌 타입은 SDK 타입에 대입된다.
sub<Acp.AcpContentBlock, Sdk.ContentBlock>(true)
sub<Acp.AcpToolCallUpdate, Sdk.ToolCallUpdate>(true)
sub<Acp.AcpToolCallContent, Sdk.ToolCallContent>(true)
sub<Acp.AcpStateUpdate, Sdk.StateUpdate>(true)
sub<Acp.AcpSessionUpdate, Sdk.SessionUpdate>(true)
sub<Acp.AcpUpdateSessionNotification, Sdk.UpdateSessionNotification>(true)
sub<Acp.AcpPromptRequest, Sdk.PromptRequest>(true)
sub<Acp.AcpRequestPermissionRequest, Sdk.RequestPermissionRequest>(true)
sub<Acp.AcpRequestPermissionResponse, Sdk.RequestPermissionResponse>(true)
sub<Acp.AcpCreateElicitationRequest, Sdk.CreateElicitationRequest>(true)
sub<Acp.AcpCreateElicitationResponse, Sdk.CreateElicitationResponse>(true)
sub<Acp.AcpSetSessionConfigOptionRequest, Sdk.SetSessionConfigOptionRequest>(true)
sub<Acp.AcpSetSessionConfigOptionResponse, Sdk.SetSessionConfigOptionResponse>(true)

// 쓰는 메서드는 SDK 메서드 상수의 값이다.
same<Acp.AcpMethod, typeof Sdk.methods.agent.session.prompt | typeof Sdk.methods.agent.session.cancel | typeof Sdk.methods.agent.session.setConfigOption | typeof Sdk.methods.agent.terminal.cancel | typeof Sdk.methods.agent.toolCall.cancel | typeof Sdk.methods.client.session.requestPermission | typeof Sdk.methods.client.session.update | typeof Sdk.methods.client.elicitation.create>(true)
`

describe('0358 IT-01 ACP 값 타입의 출처', () => {
  it('같은 타입은 SDK 별칭이고, 좁힌 타입은 SDK 타입에 대입되며, 메서드는 SDK 상수다', () => {
    expect(compile(FIXTURE, [ACP])).toEqual([])
  })

  it('v2.ts 는 프록시 ./sdk 만 읽는다', () => {
    const file = ts.createSourceFile(ACP, readFileSync(ACP, 'utf8'), ts.ScriptTarget.Latest)
    const specifiers = file.statements.flatMap((statement) =>
      (ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) &&
      statement.moduleSpecifier &&
      ts.isStringLiteral(statement.moduleSpecifier)
        ? [statement.moduleSpecifier.text]
        : []
    )
    expect(specifiers).toEqual(['./sdk'])
  })
})
