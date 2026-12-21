// 0360 IT-02 · AR-02 — 창까지 가는 세션 이벤트의 Orcinus orca 필드 표(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// `src/shared/session-events.ts` 의 `SessionEventOoValues` 가 plan §10-A·§10-B 의 표와 같은지 컴파일러로 본다. 저장(0359)과 창이
// 같은 표를 쓰고, 화면 칸(메시지 묶음 키의 출처 · 확인한 산출물 참조 · 승인 · 알림 · 활동 · prompt 수명 · worktree 준비)이 더해지며,
// `session.state` 의 `responseBoundary` 는 없다(구간은 ACP 확장 `_meta` 의 구간 id — D-006). 칸은 ACP 값과 그 `_meta` 에 없는
// 값만 갖는다. `SessionEvent` 의 모양은 0359 IT-02 가 본다.

import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it, vi } from 'vitest'
import { scaledBudget } from '../../scripts/test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000 }))

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SHARED = join(APP, 'src', 'shared')
const EVENTS = join(SHARED, 'session-events.ts')
const VIRTUAL = join(SHARED, 'session-events.screen.testfixture.ts')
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

const FIXTURE = `import type { ArtifactRef } from './artifacts'
import type { BackgroundFact } from './background-task'
import type { AttachmentView, ApprovalResolution, ChatActivitySnapshot, ClassifiedError, DiffRequirementAnchor, NormalizedEvent, PermissionAction, PermissionOrigin, SubagentTaskMeta, TurnFailureReceipt, WorktreePrepareStep } from './ipc'
import type { ReceivedMessageOrigin } from './session-schedules'
import type { NonExecution } from './tool-outcome'
import type { SessionEventOoValues, SessionEventType } from './session-events'

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Deep<T> = T extends object ? { [K in keyof T]: Deep<T[K]> } : T
export const same = <A, B>(proof: Same<Deep<A>, Deep<B>>): Same<Deep<A>, Deep<B>> => proof
type Group = { messageKey?: string; messageKeySource?: 'owner' }

same<keyof SessionEventOoValues, SessionEventType>(true)
same<SessionEventOoValues['session.message'], Group>(true)
same<SessionEventOoValues['session.tool'], Group & {
  isError?: boolean
  askAnswer?: { answers: Record<string, string | string[]>; response?: string }
  settled?: { toolCallId: string; result: unknown; isError: boolean; durationMs?: number; parentToolRunId?: string; subagentMeta?: SubagentTaskMeta; structuredOutput?: unknown; nonExecution?: NonExecution }
  artifact?: ArtifactRef
}>(true)
// 0363(S-12): 백그라운드 사실 칸 — 목록 · 연결은 session.state, 작업 · 도구 호출 · 제어는 session.task(그 핀은 0363 IT-04).
same<SessionEventOoValues['session.state'], Group & { error?: ClassifiedError; failure?: TurnFailureReceipt; nativeMessageId?: string; backgroundFact?: Extract<BackgroundFact, { type: 'background.snapshot' | 'background.connection' }> }>(true)
same<SessionEventOoValues['session.permission'], {
  planReview?: { toolCallId: string; input: unknown }
  approvalId?: string
  origin?: PermissionOrigin
  action?: PermissionAction
  resolution?: ApprovalResolution
}>(true)
same<SessionEventOoValues['session.task'], Group & { notice?: { toolCallId: string; status?: 'completed' | 'failed' | 'stopped'; durationMs?: number; summary?: string }; background?: true; backgroundFact?: Extract<BackgroundFact, { type: 'background.task' | 'background.call' | 'background.control' }> }>(true)
same<SessionEventOoValues['session.info'], { patch?: Extract<NormalizedEvent, { type: 'session.updated' }>['patch'] }>(true)
same<SessionEventOoValues['session.compaction'], Group>(true)
same<SessionEventOoValues['session.notice'], { retry?: { attempt: number; maxRetries: number; error: ClassifiedError } }>(true)
same<SessionEventOoValues['session.schedules'], never>(true)
same<SessionEventOoValues['session.activity'], { activity: Omit<ChatActivitySnapshot, 'type'> }>(true)
same<SessionEventOoValues['prompt.queued'], { id: string; createdAt: number; requirements?: DiffRequirementAnchor[]; attachmentViews?: AttachmentView[] }>(true)
same<SessionEventOoValues['prompt.accepted'], { ids: string[]; messageKey: string; rowId: number; createdAt: number; text: string; requirements?: DiffRequirementAnchor[]; attachmentViews?: AttachmentView[]; origin?: ReceivedMessageOrigin }>(true)
same<SessionEventOoValues['prompt.cancelled'], { ids: string[]; error?: ClassifiedError }>(true)
same<SessionEventOoValues['artifact.published'], Group & { toolCallId?: string; publicationId?: string; artifact?: ArtifactRef; responseId?: string }>(true)
same<SessionEventOoValues['worktree.progress'], { step: WorktreePrepareStep }>(true)
`

describe('0360 IT-02 창 세션 이벤트의 Orcinus orca 필드 표', () => {
  it('SessionEventOoValues 가 plan 표와 같고 선언 자리의 검사가 통과한다', () => {
    expect(compile(FIXTURE, [EVENTS])).toEqual([])
  })
})
