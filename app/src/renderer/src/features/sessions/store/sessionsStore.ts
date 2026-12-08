// Zustand sessions store — 구 SessionsProvider(Context)의 전환(handoff 0013).
// renderer 의 세션 엔티티 단일 정본. main 의 sessions 테이블이 SSOT 이고, 여기서는
// 조회 결과를 엔티티 풀(byId)에 병합한 뒤 각 목록은 ID membership 만 따로 갖는다.
// 이름·고정·삭제는 전체 재조회 없이 엔티티를 제자리 패치해 모든 뷰에 동시에 반영된다.

import { create } from 'zustand'
import type { SessionListItem } from '../../../../../shared/ipc'
import { hostApi, projectApi, sessionApi } from '../../../shared/api/ipc'
import { reconcileProjectMembership } from '../lib/projectMembership'

export type SessionAttention = 'completed' | 'awaiting-response'

interface SessionsStoreState {
  // 세션 엔티티의 renderer 단일 정본. recent/project 조회는 ID membership 만 따로 가진다.
  byId: Record<string, SessionListItem>
  // 이번 앱 실행에서 아직 열어보지 않은 완료·응답 요청. DB 메타 재조회와 수명을 분리한다.
  unseenAttention: ReadonlyMap<string, SessionAttention>
  generatingSessionIds: ReadonlySet<string>
  viewedSessionId: string | null
  recentIds: string[]
  // 값이 없으면 "아직 조회 안 함" — 로딩 판정이 이 한 축에서 나온다(별도 플래그 없음).
  projectSessionIds: Record<string, string[]>
  // 0335 ΔV2 '모든 대화' membership — null 이면 아직 조회 안 함.
  allIds: string[] | null
  loading: boolean
}

export const useSessionsStore = create<SessionsStoreState>()(() => ({
  byId: {},
  unseenAttention: new Map<string, SessionAttention>(),
  generatingSessionIds: new Set<string>(),
  viewedSessionId: null,
  recentIds: [],
  projectSessionIds: {},
  allIds: null,
  loading: true
}))

const { setState } = useSessionsStore
// DB 삭제 완료 뒤 같은 renderer의 지각 조회가 소속을 재부착하지 못하게 한다.
const deletedProjectIds = new Set<string>()
let recentRevision = 0

function withoutDeletedProjects(items: SessionListItem[]): SessionListItem[] {
  return items.map((item) =>
    item.projectId != null && deletedProjectIds.has(item.projectId)
      ? { ...item, projectId: null }
      : item
  )
}

function sameItem(a: SessionListItem, b: SessionListItem): boolean {
  const keys = Object.keys(a) as (keyof SessionListItem)[]
  if (keys.length !== Object.keys(b).length) return false
  return keys.every((key) => a[key] === b[key])
}

// 재조회가 같은 내용을 돌려주면 byId 참조를 그대로 돌려준다 — 매번 새 객체를 만들면
// 프로젝트 하나를 펼칠 때마다 사이드바 전체가 리렌더된다.
function mergeItems(
  current: Record<string, SessionListItem>,
  items: SessionListItem[],
  retainedIds?: ReadonlySet<string>
): Record<string, SessionListItem> {
  let next = current
  for (const item of items) {
    const prev = next[item.id]
    if (prev && sameItem(prev, item)) continue
    if (next === current) next = { ...current }
    next[item.id] = item
  }
  if (retainedIds) {
    for (const id of Object.keys(next)) {
      if (retainedIds.has(id)) continue
      if (next === current) next = { ...current }
      delete next[id]
    }
    // 고정 시각이 같은 행은 Object.values의 순서를 따른다. 기존 GC의 프로젝트→최근
    // 구성 순서를 유지하고, 순서까지 같은 snapshot만 재사용한다.
    const orderedIds = [...retainedIds].filter((id) => next[id] != null)
    const currentIds = Object.keys(next)
    if (!sameIds(currentIds, orderedIds)) {
      const ordered = Object.fromEntries(orderedIds.map((id) => [id, next[id]]))
      // 숫자로만 된 키는 JS 객체가 자체 정렬한다.
      if (!sameIds(currentIds, Object.keys(ordered))) return ordered
    }
  }
  return next
}

function sameIds(a: string[] | undefined, b: string[]): boolean {
  return a != null && a.length === b.length && a.every((id, i) => id === b[i])
}

// 엔티티 한 건의 필드 패치 — 없는 id 는 no-op. rename/pin/제목 이벤트가 공유한다
// (chatStore 의 patchLive 와 같은 결). 비변경 행의 참조를 보존해 SessionRow memo 가 산다.
function patchSession(sessionId: string, patch: Partial<SessionListItem>): void {
  setState((state) => {
    const current = state.byId[sessionId]
    if (!current) return state
    const updated = { ...current, ...patch }
    if (sameItem(current, updated)) return state
    return { byId: { ...state.byId, [sessionId]: updated } }
  })
}

export async function initSessions(): Promise<void> {
  try {
    const items = withoutDeletedProjects(await sessionApi.list())
    recentRevision += 1
    setState((state) => {
      // GC 루트 = 새 recents ∪ 모든 projectSessionIds 버킷. listSessions 에는 LIMIT 이
      // 걸려 있어 최근 창 밖으로 밀려난 엔티티가 byId 에 남는다 — 어떤 membership 도
      // 참조하지 않는 것만 버린다. **새 membership 목록을 추가하면 여기 루트에도
      // 넣어야 한다** (안 넣으면 턴 종료마다 도는 이 refresh 에 조용히 쓸려나간다).
      const ids = items.map((item) => item.id)
      const merged = mergeItems(state.byId, items)
      const projectSessionIds = reconcileProjectMembership(state.projectSessionIds, merged, ids)
      const retainedIds = new Set<string>()
      for (const projectIds of Object.values(projectSessionIds)) {
        for (const id of projectIds) {
          if (merged[id]) retainedIds.add(id)
        }
      }
      for (const id of ids) retainedIds.add(id)
      for (const id of state.allIds ?? []) if (merged[id]) retainedIds.add(id)
      const byId = mergeItems(merged, [], retainedIds)
      const recentIds = sameIds(state.recentIds, ids) ? state.recentIds : ids
      if (
        byId === state.byId &&
        recentIds === state.recentIds &&
        projectSessionIds === state.projectSessionIds &&
        !state.loading
      )
        return state
      return {
        byId,
        recentIds,
        projectSessionIds,
        loading: false
      }
    })
  } catch (error) {
    setState({ loading: false })
    throw error
  }
}

async function remove(sessionId: string): Promise<boolean> {
  const result = await sessionApi.delete(sessionId)
  if (!result.ok) {
    window.alert(result.message)
    return false
  }
  setState((state) => {
    const byId = { ...state.byId }
    delete byId[sessionId]
    // 담고 있던 버킷만 새 배열로 — 전부 갈아치우면 무관한 프로젝트 뷰의 memo 까지 깨진다.
    const projectSessionIds = { ...state.projectSessionIds }
    let touchedProject = false
    for (const [projectId, ids] of Object.entries(projectSessionIds)) {
      if (!ids.includes(sessionId)) continue
      projectSessionIds[projectId] = ids.filter((candidate) => candidate !== sessionId)
      touchedProject = true
    }
    return {
      byId,
      unseenAttention: new Map([...state.unseenAttention].filter(([id]) => id !== sessionId)),
      viewedSessionId: state.viewedSessionId === sessionId ? null : state.viewedSessionId,
      recentIds: state.recentIds.filter((candidate) => candidate !== sessionId),
      allIds: state.allIds?.includes(sessionId)
        ? state.allIds.filter((candidate) => candidate !== sessionId)
        : state.allIds,
      projectSessionIds: touchedProject ? projectSessionIds : state.projectSessionIds
    }
  })
  return true
}

async function rename(sessionId: string, title: string): Promise<void> {
  await sessionApi.rename(sessionId, title)
  patchSession(sessionId, { title })
}

// 0129 고정 토글 — main 이 pinned_at 을 시각/null 로 기록하고 공용 엔티티를 패치한다.
async function setPinned(sessionId: string, pinned: boolean): Promise<void> {
  await sessionApi.setPinned(sessionId, pinned)
  patchSession(sessionId, { pinnedAt: pinned ? Date.now() : null })
}

// 프로젝트 소속 조회 — 엔티티는 공용 풀에 병합하고 membership(ID 순서)만 따로 기록한다.
// 이미 조회한 프로젝트를 다시 부르면 재검증만 하고(목록은 계속 보임) 내용이 같으면
// 참조를 보존해 아무도 리렌더되지 않는다.
async function loadProject(projectId: string): Promise<void> {
  if (deletedProjectIds.has(projectId)) return
  const requestedRecentRevision = recentRevision
  try {
    const items = withoutDeletedProjects(await projectApi.listSessions(projectId))
    if (deletedProjectIds.has(projectId)) return
    setState((state) => {
      const ids = items.map((item) => item.id)
      const prev = state.projectSessionIds[projectId]
      // 요청 뒤 도착한 recent는 이 응답보다 최신이다. 같은 ID의 제목·소속도 함께 보존한다.
      const protectedIds =
        requestedRecentRevision === recentRevision ? new Set<string>() : new Set(state.recentIds)
      const byId = mergeItems(
        state.byId,
        items.filter((item) => !protectedIds.has(item.id))
      )
      const queriedMembership = sameIds(prev, ids)
        ? state.projectSessionIds
        : { ...state.projectSessionIds, [projectId]: ids }
      const reconciled = reconcileProjectMembership(queriedMembership, byId, state.recentIds)
      // 응답 자체는 달라도 합류 결과가 같으면 기존 배열/record를 재사용한다.
      const projectSessionIds = sameIds(prev, reconciled[projectId])
        ? reconcileProjectMembership(state.projectSessionIds, byId, state.recentIds)
        : reconciled
      if (byId === state.byId && projectSessionIds === state.projectSessionIds) return state
      return {
        byId,
        projectSessionIds
      }
    })
  } catch (error) {
    // 첫 조회가 실패하면 빈 membership 으로 확정한다 — 안 그러면 "아직 조회 안 함" 상태가
    // 남아 로딩 표시가 영원히 걸린다. 이미 받아둔 목록이 있으면 그대로 둔다(재검증 실패).
    setState((state) =>
      !deletedProjectIds.has(projectId) && state.projectSessionIds[projectId] == null
        ? { projectSessionIds: { ...state.projectSessionIds, [projectId]: [] } }
        : state
    )
    throw error
  }
}

// 0335 ΔV2 '모든 대화' 조회 — 엔티티는 공용 풀에 병합하고 전체 순서만 따로 기록한다.
// 요청 뒤 도착한 recent 는 이 응답보다 최신이라 그 ID 의 엔티티를 덮지 않는다.
async function loadAll(): Promise<void> {
  const requestedRecentRevision = recentRevision
  try {
    const items = withoutDeletedProjects(await sessionApi.listAll())
    setState((state) => {
      const ids = items.map((item) => item.id)
      const protectedIds =
        requestedRecentRevision === recentRevision ? new Set<string>() : new Set(state.recentIds)
      const byId = mergeItems(
        state.byId,
        items.filter((item) => !protectedIds.has(item.id))
      )
      const allIds = sameIds(state.allIds ?? undefined, ids) ? state.allIds : ids
      if (byId === state.byId && allIds === state.allIds) return state
      return { byId, allIds }
    })
  } catch (error) {
    setState((state) => (state.allIds == null ? { allIds: [] } : state))
    throw error
  }
}

function detachProject(projectId: string): void {
  deletedProjectIds.add(projectId)
  setState((state) => {
    const byId = mergeItems(state.byId, withoutDeletedProjects(Object.values(state.byId)))
    let projectSessionIds = state.projectSessionIds
    if (Object.hasOwn(projectSessionIds, projectId)) {
      projectSessionIds = { ...projectSessionIds }
      delete projectSessionIds[projectId]
    }
    return byId === state.byId && projectSessionIds === state.projectSessionIds
      ? state
      : { byId, projectSessionIds }
  })
}

function markAttention(sessionId: string, reason: SessionAttention): void {
  setState((state) => {
    if (state.viewedSessionId === sessionId || state.unseenAttention.get(sessionId) === reason)
      return state
    return { unseenAttention: new Map(state.unseenAttention).set(sessionId, reason) }
  })
}

function markCompleted(sessionId: string): void {
  markAttention(sessionId, 'completed')
}

function markAwaitingResponse(sessionId: string): void {
  markAttention(sessionId, 'awaiting-response')
}

function setViewedSession(sessionId: string | null): void {
  setState((state) => {
    if (
      state.viewedSessionId === sessionId &&
      (sessionId === null || !state.unseenAttention.has(sessionId))
    )
      return state
    const unseenAttention =
      sessionId !== null && state.unseenAttention.has(sessionId)
        ? new Map([...state.unseenAttention].filter(([id]) => id !== sessionId))
        : state.unseenAttention
    return { viewedSessionId: sessionId, unseenAttention }
  })
}

function setGeneratingSessions(ids: ReadonlySet<string>): void {
  setState((state) => {
    if (
      state.generatingSessionIds.size === ids.size &&
      [...ids].every((id) => state.generatingSessionIds.has(id))
    )
      return state
    return { generatingSessionIds: new Set(ids) }
  })
}

export const sessionsActions = {
  refresh: initSessions,
  loadProject,
  loadAll,
  detachProject,
  remove,
  rename,
  setPinned,
  markCompleted,
  markAwaitingResponse,
  setGeneratingSessions,
  setViewedSession
}

// 자동 제목 이벤트 구독(행 in-place 패치 — 전체 refresh 없이).
// 부팅 1회 조회는 initSessions(부트 오케스트레이터가 await), Provider 는 subscribeSessions 만 붙인다.
// 죽었던 호스트가 다시 붙으면 목록을 다시 읽는다(0324 AC33′) — 그 사이의 변경을 놓치지 않는다.
export function subscribeSessions(): () => void {
  const offTitle = sessionApi.onTitle((ev) => patchSession(ev.sessionId, { title: ev.title }))
  const offHosts = hostApi.onLifecycle((event) => {
    if (event.kind === 'reconnected') void initSessions()
  })
  return () => {
    offTitle()
    offHosts()
  }
}

export function useSessionsState<T>(selector: (s: SessionsStoreState) => T): T {
  return useSessionsStore(selector)
}
