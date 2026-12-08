// 에이전트 호스트 시험이 데이터 호스트의 제품(SettingsStore·DB·핸들러)을 열지 않고 데이터 피어를
// 흉내 내는 자리(0341). 에이전트가 실제로 읽는 것은 데이터 호스트가 보낸 **사본**(`SettingsMirror`)과
// 피어 요청의 **응답**(`DataPort`)뿐이다 — 이 파일은 그 둘을 에이전트 쪽 제품(`createSettingsMirror`)과
// 계약 표본으로만 채운다.

import type { Settings } from '../../node/shared/protocol'
import { DATA_PORT_SAMPLE } from '../../node/shared/contract-data-port.testfixture'
import { harnessConfigPort, type DataPort, type HarnessConfigPort } from './context'
import { toAgentEnvironments } from '../../node/features/harnesses/common/models'
import { expandEnvRecord } from '../../node/features/harnesses/common/env'
import { appEnv } from '../../node/infra/config/oo-config'
import { createSettingsMirror, type SettingsMirror } from './agent-host/settings-mirror'

export interface SeededSettings extends SettingsMirror {
  // 데이터 호스트가 쓰기를 반영해 보낸 `settings.patch` 통지 — 바뀐 뒤의 **전체**를 준다.
  publish(next: Partial<Settings>): void
}

// 데이터 호스트가 첫 연결에 보낸 `settings.snapshot` 을 받은 뒤의 사본.
export function seededSettings(initial: Partial<Settings> = {}): SeededSettings {
  const mirror = createSettingsMirror({ requestWrite: async () => undefined })
  mirror.applySnapshot(initial)
  return Object.assign(mirror, {
    publish(next: Partial<Settings>): void {
      mirror.applyPatch({ settings: next, changedKeys: Object.keys(next) })
    }
  })
}

export interface FakeNativeChoices {
  getAll(): Settings
  // 데이터 호스트가 선택을 저장하고 낸 통지까지 반영한 revision 을 돌려준다.
  setNativeExtensionChoice(backend: 'claude' | 'opencode', key: string, enabled: boolean): number
}

// 확장 선택의 저장·통지 왕복 — 저장은 데이터 호스트 몫이고 에이전트는 통지로 바뀐 사본을 읽는다.
export function fakeNativeChoices(initial: Partial<Settings> = {}): FakeNativeChoices {
  const settings = seededSettings(initial)
  return {
    getAll: () => settings.getAll(),
    setNativeExtensionChoice(backend, key, enabled) {
      const current = settings.getAll()
      const choices = current.nativeExtensionChoices ?? {}
      const revision = (current.nativeExtensionRevision ?? 0) + 1
      settings.publish({
        ...current,
        nativeExtensionChoices: { ...choices, [backend]: { ...choices[backend], [key]: enabled } },
        nativeExtensionRevision: revision
      })
      return revision
    }
  }
}

// ── 데이터 피어 연산의 가짜 ──
// 에이전트 호스트 시험이 데이터 호스트의 연산 표(`data-ops`)를 열지 않고 `ctx.data` 를 채우는 자리(0341).
// 응답은 시험이 주거나 계약 표본(`contract-data-port`)이 준다 — 연산 표의 구현을 복제하지 않는다. 프로세스
// 경계와 같게 인자·결과를 구조화 복제하고 다음 마이크로태스크에 답한다.

type QueryOps = import('../../data/app/data-host/data-ops').DataQueryOps
type WriteOps = import('../../data/app/data-host/data-ops').DataWriteOps

export type DataQueryAnswers = {
  [K in keyof QueryOps]?: (...args: Parameters<QueryOps[K]>) => Awaited<ReturnType<QueryOps[K]>>
}
export type DataWriteAnswers = {
  [K in keyof WriteOps]?: (...args: Parameters<WriteOps[K]>) => Awaited<ReturnType<WriteOps[K]>>
}

export interface FakeDataCall {
  kind: 'query' | 'write'
  op: string
  args: unknown[]
}

export interface FakeDataPort extends DataPort {
  // 부른 순서대로 — 인자는 경계를 건넌 사본이다.
  readonly calls: FakeDataCall[]
}

function answering(
  kind: FakeDataCall['kind'],
  table: Record<string, ((...args: never[]) => unknown) | undefined>,
  calls: FakeDataCall[]
): never {
  return new Proxy(
    {},
    {
      get: (_target, op) => {
        if (typeof op !== 'string' || op === 'then') return undefined
        return async (...args: unknown[]) => {
          const copied = structuredClone(args)
          calls.push({ kind, op, args: copied })
          const answer = table[op]
          if (!answer) throw new Error(`가짜 데이터 포트에 답이 없는 연산: ${kind}.${op}`)
          const result: unknown = await (answer as (...a: unknown[]) => unknown)(...copied)
          return structuredClone(result)
        }
      }
    }
  ) as never
}

export function fakeDataPort(
  answers: { query?: DataQueryAnswers; write?: DataWriteAnswers } = {}
): FakeDataPort {
  const calls: FakeDataCall[] = []
  return {
    calls,
    query: answering('query', (answers.query ?? {}) as never, calls),
    write: answering('write', (answers.write ?? {}) as never, calls)
  }
}

// 계약 표본이 말하는 데이터 호스트 응답 — 하네스 이력이 저장돼 있고 복구 중이 아닌 세션.
export function sampleDataAnswers(): DataQueryAnswers {
  return {
    nativeRecovery: () => undefined,
    nativeHistoryPrevious: () => DATA_PORT_SAMPLE.answers.nativeHistoryPrevious,
    nativeHistoryRaw: () => DATA_PORT_SAMPLE.answers.nativeHistoryRaw
  }
}

// ── 시험이 `ctx.data` 를 채우는 한 줄 ──
// 시험이 이미 들고 있는 저장소·작업 폴더 가짜(`db`·`getCwd`)가 행 조회 연산에 답한다. 연산 표의 구현은
// 열리지 않는다 — 이름 그대로 시험의 가짜에 넘길 뿐이고, 답이 없는 연산은 부를 때 던진다. 하네스 실행
// 구성은 `ctx.harness` 를 시험이 `fakeHarnessPort` 로 직접 준다.

export const FAKE_DEFAULT_CWD = '/fixture/default-cwd'

interface StandInDb {
  getSessionById?: (id: string) => unknown
  getProject?: (id: string) => unknown
  ensurePathProject?: (row: never) => unknown
  updateSessionProviderKey?: (...args: never[]) => unknown
  nativeHistory?: {
    recovery?: (id: string) => unknown
    recoveryPrompt?: (...args: never[]) => unknown
  }
}

// 데이터 호스트의 하네스 서비스 자리에 시험이 두는 가짜(설정 트리·실행 구성·카탈로그·MCP 해석기).
interface StandInHarness {
  harnessSettings?: {
    adapters?: () => string[]
    list?: (adapterId: string) => unknown[]
    invalidateAll?: () => void
  }
  harnessRuntime?: {
    resolve?: (target: never) => Promise<unknown>
    cached?: (key: string) => unknown
    invalidate?: (key?: string, reason?: string) => void
  }
  runtimeModelCatalog?: {
    merge?: (rows: unknown[], ...adapterIds: string[]) => unknown
    isReadOnly?: (key: string) => boolean
    invalidate?: (key?: string) => Promise<void> | void
  }
  mcp?: { resolver?: () => (name: string) => string | undefined }
}

export function withFakeData<T extends object>(
  ctx: T,
  extra: { query?: DataQueryAnswers; write?: DataWriteAnswers } = {}
): T & { data: FakeDataPort; defaultCwd(): string; harness: HarnessConfigPort } {
  const source = ctx as StandInHarness & {
    db?: StandInDb
    getCwd?: (projectId?: string | null) => string
    recoverSessionHistory?: (sessionId: string) => void
  }
  // 가짜는 부를 때 읽는다 — 시험이 나중에 바꿔 끼운 가짜도 그대로 보인다.
  const db = (): StandInDb => source.db ?? {}
  const cwd = (projectId?: string | null): string =>
    source.getCwd ? source.getCwd(projectId) : FAKE_DEFAULT_CWD
  const catalog = (): NonNullable<StandInHarness['runtimeModelCatalog']> =>
    source.runtimeModelCatalog ?? {}
  const runtime = (): NonNullable<StandInHarness['harnessRuntime']> => source.harnessRuntime ?? {}
  const settings = (): NonNullable<StandInHarness['harnessSettings']> =>
    source.harnessSettings ?? {}
  const query = {
    getSessionById: (id: string) => db().getSessionById?.(id),
    getProject: (id: string) => db().getProject?.(id),
    workspacePaths: (ids: Array<string | null>) => ids.map((id) => [id, cwd(id)]),
    nativeRecovery: (id: string) => db().nativeHistory?.recovery?.(id),
    harnessEnvironments: (supported: string[], adapterId: string | null) => {
      const rows = (adapterId ? [adapterId] : (settings().adapters?.() ?? [])).flatMap(
        (adapter) => settings().list?.(adapter) ?? []
      )
      return catalog().merge?.(
        toAgentEnvironments(rows as never, supported),
        ...(adapterId ? [adapterId] : [])
      )
    },
    harnessRuntimeConfig: async (target: { key: string }) =>
      catalog().isReadOnly?.(target.key)
        ? runtime().cached?.(target.key)
        : runtime().resolve?.(target as never),
    harnessIsReadOnly: (key: string) => catalog().isReadOnly?.(key) ?? false,
    harnessAppEnv: () =>
      expandEnvRecord(appEnv(), source.mcp?.resolver?.() ?? (() => undefined)).env,
    ...extra.query
  } as unknown as DataQueryAnswers
  const write = {
    ensurePathProject: (row: never) => db().ensurePathProject?.(row),
    updateSessionProviderKey: (...args: never[]) => db().updateSessionProviderKey?.(...args),
    nativeRecoveryPrompt: (...args: never[]) => db().nativeHistory?.recoveryPrompt?.(...args),
    recoverSessionHistory: (id: string) => source.recoverSessionHistory?.(id),
    harnessSettingsChanged: async (key: string | null) => {
      settings().invalidateAll?.()
      runtime().invalidate?.(key ?? undefined, 'harness-settings-crud')
      await catalog().invalidate?.(key ?? undefined)
    },
    ...extra.write
  } as unknown as DataWriteAnswers
  const data = fakeDataPort({ query, write })
  return Object.assign(ctx, { data, defaultCwd: () => cwd(null), harness: harnessConfigPort(data) })
}

// 엔진 핸들러 컨텍스트 — 하네스 서비스 가짜를 `harness` 포트로 묶는다.
export function fakeEngineContext(
  ctx: {
    deployExtensions: (options?: { throwOnFailure?: boolean }) => Promise<void>
  } & StandInHarness
): {
  deployExtensions: (options?: { throwOnFailure?: boolean }) => Promise<void>
  harness: HarnessConfigPort
} {
  const { harness } = withFakeData({
    harnessSettings: ctx.harnessSettings,
    harnessRuntime: ctx.harnessRuntime,
    runtimeModelCatalog: ctx.runtimeModelCatalog,
    mcp: ctx.mcp
  })
  return { deployExtensions: ctx.deployExtensions, harness }
}

// 데이터 호스트가 준 하네스 실행 구성의 응답 — 시험이 정한 값을 그대로 돌려준다.
export function fakeHarnessPort(answers: Partial<HarnessConfigPort> = {}): HarnessConfigPort {
  return {
    environments: async () => [],
    runtimeConfig: async () => undefined,
    isReadOnly: async () => false,
    invalidate: async () => undefined,
    appEnv: async () => ({}),
    ...answers
  }
}

// ── 하네스 이력 복구의 데이터 쪽 가짜 ──
// 복구 준비(`prepareNativeSession`)가 데이터 호스트에 묻고 쓰는 것을 메모리에 둔 가짜다. 보관 대화(표시되는
// 메시지)·이전 스냅샷·복구 행·낙관적 버전만 모델링한다 — 저장소(SQLite)·검색·표시 병합은 데이터 쪽 시험이 본다.
// 상태는 `state` 로 열려 있어 시험이 "다른 쪽이 먼저 썼다"(`appendArchive`)·"다시 시작했다"(`restart`)를 만든다.

export interface FakeRecoveryRow {
  native_id: string
  archive_json: string
  local_frontier: number
  fresh_start: number
  prompt_id: string | null
  prompt_text: string | null
  accepted: number
}

export interface FakeArchiveMessage {
  id: string
  role: 'user' | 'assistant'
  createdAt: number
  parts: Array<{ type: 'text'; text: string }>
}

export interface FakeNativeHistoryState {
  backend: 'claude' | 'opencode'
  cwd: string
  archive: FakeArchiveMessage[]
  snapshot?: {
    snapshot: import('../../node/adapters/common/native-history').NativeHistorySnapshot
    cursor?: import('../../node/adapters/common/native-history').NativeHistoryCursor
    raw?: unknown
  }
  recovery?: FakeRecoveryRow
  version: number
  frontier: number
}

export interface FakeNativeHistoryData {
  sessionId: string
  state: FakeNativeHistoryState
  answers: { query: DataQueryAnswers; write: DataWriteAnswers }
  // 다른 쓰기가 끼어든 것 — 낙관적 버전이 올라가 준비가 거부된다.
  appendArchive(text: string, role?: 'user' | 'assistant'): void
  // 보관 대화에 보이는 글.
  texts(): string[]
  // 프로세스를 다시 띄웠다 — 저장된 상태만 이어받은 새 가짜.
  restart(): FakeNativeHistoryData
}

export function fakeNativeHistoryData(
  sessionId: string,
  init: Partial<FakeNativeHistoryState> = {}
): FakeNativeHistoryData {
  const state: FakeNativeHistoryState = {
    backend: 'opencode',
    cwd: 'C:/work',
    archive: [],
    version: 1,
    frontier: 2,
    ...init
  }
  let nextId = state.archive.length
  const api: FakeNativeHistoryData = {
    sessionId,
    state,
    answers: {
      query: {
        getSessionById: (id: string) =>
          id === sessionId
            ? ({
                id,
                backend: state.backend,
                agent_kind: 'code',
                cwd: state.cwd,
                project_id: null,
                provider_key: null,
                title: 'Archive'
              } as never)
            : undefined,
        workspacePaths: (ids: Array<string | null>) => ids.map((id) => [id, state.cwd]),
        nativeRecovery: () => state.recovery as never,
        nativeObserve: () => ({ version: state.version, frontier: state.frontier }),
        nativeHistoryPrevious: () => state.snapshot as never,
        nativeHistoryRaw: () => state.snapshot?.raw,
        loadSessionArchive: () =>
          ({
            id: sessionId,
            backend: state.backend,
            messages: structuredClone(state.archive)
          }) as never
      },
      write: {
        nativePrepareRecovery: (input) => {
          if (input.expectedVersion !== state.version)
            throw new Error('Conversation changed during native recovery')
          state.recovery = {
            native_id: input.nativeId,
            archive_json: input.archiveJson,
            local_frontier: input.frontier,
            fresh_start: Number(input.freshStart),
            prompt_id: null,
            prompt_text: null,
            accepted: 0
          }
          state.snapshot = undefined
        },
        nativeRecoveryPrompt: (_id: string, nativeMessageId: string, visibleText: string) => {
          if (state.recovery)
            state.recovery = {
              ...state.recovery,
              prompt_id: nativeMessageId,
              prompt_text: visibleText
            }
        },
        nativeAcceptRecovery: (_id: string, nativeMessageId: string) => {
          if (state.recovery?.prompt_id === nativeMessageId)
            state.recovery = { ...state.recovery, accepted: 1 }
        }
      }
    },
    appendArchive(text, role = 'user') {
      state.archive.push({
        id: `m${nextId++}`,
        role,
        createdAt: Date.now(),
        parts: [{ type: 'text', text }]
      })
      state.version++
    },
    texts: () => state.archive.flatMap((message) => message.parts.map((part) => part.text)),
    restart: () => fakeNativeHistoryData(sessionId, structuredClone(state))
  }
  return api
}
