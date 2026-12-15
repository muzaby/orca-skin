// 0355 IT-03 · AR-03 — 사용자 응답 요청의 ACP v2 값 계약(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// `src/shared/acp/v2.ts` 가 `elicitation/create`(form · 세션 범위)를 ACP v2 스키마(schema/v2/schema.json, 2026-12-15 읽음)
// 모양 그대로 옮겼는지 컴파일러로 본다 — 스키마를 따르는 값은 통과하고, 어긋나는 값은 `@ts-expect-error` 줄에서 막혀야
// 한다. 쓰는 메서드 목록에 `elicitation/create` 가 들고, 세션 이벤트 `session.permission` 이 elicitation 요청·응답도
// 싣는다(design §4 · S-12 로 0345 핀에서 옮긴 것).

import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import { scaledBudget } from '../../../scripts/test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000 }))

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const ACP = join(APP, 'src', 'shared', 'acp', 'v2.ts')
const EVENTS = join(APP, 'src', 'shared', 'session-events.ts')
const VIRTUAL = join(APP, 'src', 'shared', 'acp', 'elicitation.testfixture.ts')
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
import type { SessionEventAcpValues } from '../session-events'

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
export const same = <A, B>(proof: Same<A, B>): Same<A, B> => proof

// 쓰는 메서드 — 사용자 응답 요청은 권한(session/request_permission)과 질문(elicitation/create)이다.
// 0357(S-12): 뒤 handoff 가 더한 메서드(terminal/cancel · tool_call/cancel)는 그 시험이 핀으로 갖는다.
same<Extract<Acp.AcpMethod, 'session/prompt' | 'session/cancel' | 'session/request_permission' | 'session/set_config_option' | 'session/update' | 'elicitation/create'>, 'session/prompt' | 'session/cancel' | 'session/request_permission' | 'session/set_config_option' | 'session/update' | 'elicitation/create'>(true)
same<SessionEventAcpValues['session.permission'], Acp.AcpRequestPermissionRequest | Acp.AcpRequestPermissionResponse | Acp.AcpCreateElicitationRequest | Acp.AcpCreateElicitationResponse>(true)
same<Acp.AcpCreateElicitationResponse['action'], 'accept' | 'decline' | 'cancel'>(true)
same<Acp.AcpElicitationPropertySchema['type'], 'string' | 'number' | 'integer' | 'boolean' | 'array'>(true)
same<Acp.AcpElicitationContentValue, string | number | boolean | string[]>(true)

// 스키마 모양의 값.
export const form: Acp.AcpCreateElicitationRequest = {
  sessionId: 's',
  mode: 'form',
  message: '어느 쪽?',
  toolCallId: 'c1',
  requestedSchema: {
    type: 'object',
    title: '선택',
    description: null,
    required: ['q0'],
    properties: {
      q0: { type: 'string', title: '방향', description: '어느 쪽?', oneOf: [{ const: 'l', title: '왼쪽', description: '왼쪽으로' }, { const: 'r', title: '오른쪽' }], default: 'l' },
      q1: { type: 'string', enum: ['a', 'b'] },
      q2: { type: 'string', format: 'date', minLength: 1, maxLength: 10 },
      q3: { type: 'array', title: '기능', items: { anyOf: [{ const: 'x', title: '검색' }] }, minItems: 1, maxItems: 2, default: ['x'] },
      q4: { type: 'array', items: { type: 'string', enum: ['x', 'y'] } },
      q5: { type: 'number', minimum: 0, maximum: 1.5, default: null },
      q6: { type: 'integer', minimum: 1 },
      q7: { type: 'boolean', default: true, _meta: { 'com.orcinus-orca/x': 1 } }
    }
  },
  _meta: { 'com.orcinus-orca/providerRequest': { requestId: 'r', toolUseId: 'c1' } }
}
export const noToolCall: Acp.AcpCreateElicitationRequest = { sessionId: 's', mode: 'form', message: 'm', toolCallId: null, requestedSchema: { type: 'object', properties: {} } }
export const accepted: Acp.AcpCreateElicitationResponse = { action: 'accept', content: { q0: 'r', q3: ['x'], q5: 1, q7: false } }
export const acceptedEmpty: Acp.AcpCreateElicitationResponse = { action: 'accept', content: null }
export const declined: Acp.AcpCreateElicitationResponse = { action: 'decline', _meta: { 'com.orcinus-orca/resolution': { message: '아니' } } }
export const cancelled: Acp.AcpCreateElicitationResponse = { action: 'cancel' }

// 어긋나는 값 — 줄마다 막혀야 한다.
// @ts-expect-error url 모드는 옮기지 않는다(쓰지 않는다 — design §9).
export const url: Acp.AcpCreateElicitationRequest = { sessionId: 's', mode: 'url', message: 'm', elicitationId: 'e', url: 'https://x' }
// @ts-expect-error 요청 범위(requestId)는 옮기지 않는다 — 세션 범위만 쓴다.
export const requestScoped: Acp.AcpCreateElicitationRequest = { requestId: 1, mode: 'form', message: 'm', requestedSchema: { type: 'object', properties: {} } }
// @ts-expect-error message 는 필수다.
export const noMessage: Acp.AcpCreateElicitationRequest = { sessionId: 's', mode: 'form', requestedSchema: { type: 'object', properties: {} } }
// @ts-expect-error form 모드는 requestedSchema 가 필수다.
export const noSchema: Acp.AcpCreateElicitationRequest = { sessionId: 's', mode: 'form', message: 'm' }
// @ts-expect-error 선택지 목록은 하나 이상이다.
export const emptyOneOf: Acp.AcpElicitationPropertySchema = { type: 'string', oneOf: [] }
// @ts-expect-error 선택지는 const·title 이 필수다.
export const untitled: Acp.AcpEnumOption = { const: 'a' }
// @ts-expect-error 제목 붙은 여러 개 고르기 항목은 type 을 갖지 않는다.
export const typedAnyOf: Acp.AcpMultiSelectItems = { type: 'string', anyOf: [{ const: 'a', title: 'A' }] }
// @ts-expect-error 여러 개 고르기는 items 가 필수다.
export const noItems: Acp.AcpElicitationPropertySchema = { type: 'array' }
// @ts-expect-error 스키마 최상위는 object 다.
export const notObject: Acp.AcpElicitationSchema = { type: 'array', properties: {} }
// @ts-expect-error 받은 값은 글 · 수 · 참거짓 · 글 목록이다.
export const nested: Acp.AcpCreateElicitationResponse = { action: 'accept', content: { q0: { a: 1 } } }
// @ts-expect-error 열린 action(other)은 옮기지 않는다.
export const other: Acp.AcpCreateElicitationResponse = { action: 'dismiss' }
// @ts-expect-error 받음이 아닌 응답은 content 를 싣지 않는다.
export const declineWithContent: Acp.AcpCreateElicitationResponse = { action: 'decline', content: { q0: 'a' } }
`

describe('0355 IT-03 사용자 응답 요청의 ACP v2 값', () => {
  it('elicitation/create(form · 세션 범위)와 session.permission 이 스키마 모양 그대로다', () => {
    expect(compile(FIXTURE, [ACP, EVENTS])).toEqual([])
  })
})
