import type { LoadedSession } from '../../../shared/ipc'
import { forkNativeSuffix } from './fork-native'
import { isRecord } from '../../../shared/obj'
import type {
  NativeHistoryCursor,
  NativeHistoryRequest,
  NativeHistoryResult,
  NativeHistorySnapshot
} from '../../../node/adapters/common/native-history'
import type { DbQueries } from '../../infra/db'

export type NativeSyncResult = NonNullable<LoadedSession['nativeSync']> & {
  snapshot?: NativeHistorySnapshot
}

export function readNativeHistoryPrevious(
  db: DbQueries,
  sessionId: string
): NativeHistoryRequest['previous'] {
  const row = db.nativeHistory?.get(sessionId)
  if (!row) return undefined
  const snapshot = JSON.parse(row.payload_json) as NativeHistorySnapshot
  const candidate = row.cursor_json
    ? (JSON.parse(row.cursor_json) as NativeHistoryCursor)
    : undefined
  const cursor =
    candidate?.version === 1 &&
    candidate.sourceKey === snapshot.sourceKey &&
    candidate.revision === snapshot.revision
      ? candidate
      : undefined
  return {
    snapshot,
    cursor,
    raw: () => {
      if ('raw' in snapshot) return snapshot.raw
      const raw = db.nativeHistory.raw(sessionId)
      return raw ? JSON.parse(raw) : undefined
    }
  }
}

export interface NativeSyncDependencies {
  db: DbQueries
  read: (previous?: NativeHistoryRequest['previous']) => Promise<NativeHistoryResult>
  // 실행 상태는 다른 프로세스에 있을 수 있다(0324 F4) — 물어서 안다.
  isBusy: () => boolean | Promise<boolean>
}

export function validNativeSnapshot(snapshot: NativeHistorySnapshot, sessionId: string): boolean {
  if (
    snapshot.sessionId !== sessionId ||
    !snapshot.sourceKey ||
    !snapshot.revision ||
    !Array.isArray(snapshot.messages)
  )
    return false
  const ids = new Set<string>()
  for (const message of snapshot.messages) {
    if (
      !message.id ||
      (message.role !== 'user' && message.role !== 'assistant') ||
      !Array.isArray(message.parts) ||
      !Number.isFinite(message.createdAt)
    )
      return false
    for (const id of new Set([message.id, ...(message.sourceIds ?? [])])) {
      if (typeof id !== 'string' || !id || ids.has(id)) return false
      ids.add(id)
    }
  }
  return true
}

/** Reads a consistent native view; never replays history into the execution bus. */
export async function refreshNativeHistory(
  sessionId: string,
  deps: NativeSyncDependencies
): Promise<NativeSyncResult> {
  const busy: NativeSyncResult = { status: 'busy' }
  if (await deps.isBusy()) return busy
  if (!deps.db.getSessionById(sessionId))
    return { status: 'missing', message: '목록에서 제거된 대화입니다.' }
  deps.db.nativeHistory.compactLegacyRaw(sessionId)
  const before = deps.db.nativeHistory.observe(sessionId)
  let previous: NativeHistoryRequest['previous']
  let result: NativeHistoryResult
  try {
    previous = readNativeHistoryPrevious(deps.db, sessionId)
    result = await deps.read(previous)
  } catch {
    return {
      status: 'unavailable',
      message:
        '하네스 원본에 연결할 수 없어 보관된 대화를 표시합니다. 다시 열어 재시도할 수 있습니다.'
    }
  }
  if (
    (await deps.isBusy()) ||
    !deps.db.getSessionById(sessionId) ||
    deps.db.nativeHistory.observe(sessionId).version !== before.version
  )
    return busy
  if (result.status !== 'ready') return result
  if (
    !validNativeSnapshot(result.snapshot, sessionId) ||
    (result.cursor &&
      (result.cursor.version !== 1 ||
        result.cursor.sourceKey !== result.snapshot.sourceKey ||
        result.cursor.revision !== result.snapshot.revision ||
        !isRecord(result.cursor.checkpoint)))
  ) {
    return {
      status: 'unavailable',
      message: '하네스 원본의 메시지 식별자를 확인할 수 없어 보관된 대화를 표시합니다.'
    }
  }
  try {
    if (previous && previous.snapshot.sourceKey !== result.snapshot.sourceKey) {
      return {
        status: 'migration-required',
        message: '이 대화의 하네스 저장 경로가 변경되었습니다. 기존 원본을 확인해 주세요.'
      }
    }
    const { raw, ...lean } = result.snapshot
    const marker = deps.db.nativeHistory.recovery?.(sessionId)
      ? undefined
      : deps.db.forkPrefix?.(sessionId)
    const searchable =
      marker === undefined
        ? result.snapshot.messages
        : forkNativeSuffix(
            result.snapshot.messages,
            deps.db.nativeHistory.bindings(sessionId),
            marker
          )
    const saved = deps.db.nativeHistory.replace({
      sessionId,
      payloadJson: JSON.stringify(lean),
      rawJson: JSON.stringify(raw ?? null),
      cursorJson: result.cursor ? JSON.stringify(result.cursor) : undefined,
      frontier: before.frontier,
      expectedVersion: before.version,
      now: Date.now(),
      messages: searchable.map((message) => ({
        id: message.id,
        role: message.role,
        createdAt: message.createdAt,
        content: message.parts
          .filter((part) => part.type === 'text' && !part.parentToolRunId)
          .map((part) => (part.type === 'text' ? part.text : ''))
          .join('\n')
      }))
    })
    return saved ? { status: 'ready', snapshot: result.snapshot } : busy
  } catch {
    return {
      status: 'unavailable',
      message: '원본 이력을 보관하지 못해 이전 대화를 유지했습니다. 다시 열어 재시도해 주세요.'
    }
  }
}
