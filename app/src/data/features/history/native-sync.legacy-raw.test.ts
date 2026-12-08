// 0334 ΔV3 보호 시험 ST-S5 — 구 DB 행(원본 레코드가 payload 안에 있는 행)은 원본 갱신이 관측 창을 열기 전에 한 번
// 분리된다(AC11 · §9-3). 분리는 DB 트리거가 원본 시계를 올리므로 창 안에서 하면 첫 갱신이 `busy`로 끝난다 — 이 가짜는
// `history_snapshot_observed`(0037)처럼 행이 바뀐 UPDATE마다 시계를 올리고, `replace`는 관측한 버전으로 CAS 한다.
import { describe, expect, it } from 'vitest'
import type {
  NativeHistoryResult,
  NativeHistorySnapshot
} from '../../../node/adapters/common/native-history'
import { refreshNativeHistory } from './native-sync'

const RAW = { records: [{ type: 'assistant', id: 'n1' }], tail: 'x'.repeat(64) }
const MESSAGES = [
  { id: 'n1', role: 'user', createdAt: 1, parts: [{ type: 'text', text: '질문' }] },
  { id: 'n2', role: 'assistant', createdAt: 2, parts: [{ type: 'text', text: '답' }] }
]
const LEAN = { sessionId: 'A', sourceKey: 'src', revision: 'r1', messages: MESSAGES }
const CURSOR = { version: 1, sourceKey: 'src', revision: 'r1', checkpoint: { offset: 2 } }

type LegacyState = { clock: number; compacted: boolean; calls: string[] }
type Previous = { snapshot: NativeHistorySnapshot; raw?: () => unknown }

function legacyDb(options: { compacted?: boolean } = {}): { db: never; state: LegacyState } {
  const state: LegacyState = { clock: 10, compacted: options.compacted ?? false, calls: [] }
  const db = {
    getSessionById: (id: string) => (id === 'A' ? { id } : undefined),
    forkPrefix: () => undefined,
    nativeHistory: {
      observe: () => {
        state.calls.push('observe')
        return { version: state.clock, frontier: 4 }
      },
      get: () => {
        state.calls.push('get')
        return {
          payload_json: JSON.stringify(state.compacted ? LEAN : { ...LEAN, raw: RAW }),
          cursor_json: JSON.stringify(CURSOR),
          local_frontier: 4,
          synced_at: 1
        }
      },
      raw: () => {
        state.calls.push('raw')
        return state.compacted ? JSON.stringify(RAW) : null
      },
      compactLegacyRaw: (id: string) => {
        state.calls.push(`compact:${id}`)
        if (state.compacted) return 0
        state.compacted = true
        state.clock += 1
        return 1
      },
      recovery: () => undefined,
      bindings: () => [],
      replace: (input: { expectedVersion: number }) => {
        state.calls.push('replace')
        if (input.expectedVersion !== state.clock) return false
        state.clock += 1
        return true
      }
    }
  }
  return { db: db as never, state }
}

function reader(result: NativeHistoryResult): {
  seen: Array<{ snapshot: NativeHistorySnapshot; raw: unknown } | undefined>
  read: (previous?: Previous) => Promise<NativeHistoryResult>
} {
  const seen: Array<{ snapshot: NativeHistorySnapshot; raw: unknown } | undefined> = []
  return {
    seen,
    read: async (previous?: Previous) => {
      seen.push(previous && { snapshot: previous.snapshot, raw: previous.raw?.() })
      return result
    }
  }
}

describe('구 DB 행의 원본 레코드 분리 — 원본 갱신의 관측 창 앞', () => {
  it('첫 갱신은 창을 열기 전에 한 번 분리하고 busy 없이 끝난다', async () => {
    const { db, state } = legacyDb()
    const { read, seen } = reader({ status: 'unchanged' })
    expect(await refreshNativeHistory('A', { db, read, isBusy: () => false })).toEqual({
      status: 'unchanged'
    })
    expect(state.calls.filter((call) => call.startsWith('compact'))).toEqual(['compact:A'])
    expect(state.calls.indexOf('compact:A')).toBeLessThan(state.calls.indexOf('observe'))
    expect(seen).toHaveLength(1)
    expect('raw' in (seen[0]?.snapshot ?? {})).toBe(false)
    expect(seen[0]?.raw).toEqual(RAW)
  })

  it('분리 직후 원본이 바뀌었으면 분리 뒤 버전으로 저장해 ready로 끝난다', async () => {
    const { db, state } = legacyDb()
    const snapshot = {
      ...LEAN,
      revision: 'r2',
      raw: { records: [] }
    } as unknown as NativeHistorySnapshot
    const { read } = reader({
      status: 'ready',
      snapshot,
      cursor: { ...CURSOR, revision: 'r2' }
    } as never)
    const result = await refreshNativeHistory('A', { db, read, isBusy: () => false })
    expect(result.status).toBe('ready')
    expect(state.calls).toContain('replace')
    expect(state.clock).toBe(12)
  })

  it('이미 분리된 행은 변경 0 — 시계를 올리지 않고 같은 원본 레코드를 넘긴다', async () => {
    const { db, state } = legacyDb({ compacted: true })
    const { read, seen } = reader({ status: 'unchanged' })
    expect(await refreshNativeHistory('A', { db, read, isBusy: () => false })).toEqual({
      status: 'unchanged'
    })
    expect(state.calls.filter((call) => call.startsWith('compact'))).toEqual(['compact:A'])
    expect(state.clock).toBe(10)
    expect(seen[0]?.raw).toEqual(RAW)
  })

  it('실행 중이거나 목록에 없는 세션은 분리하지 않는다', async () => {
    const busy = legacyDb()
    expect(
      await refreshNativeHistory('A', {
        db: busy.db,
        read: reader({ status: 'unchanged' }).read,
        isBusy: () => true
      })
    ).toEqual({ status: 'busy' })
    expect(busy.state.calls.some((call) => call.startsWith('compact'))).toBe(false)
    const missing = legacyDb()
    expect(
      (
        await refreshNativeHistory('Z', {
          db: missing.db,
          read: reader({ status: 'unchanged' }).read,
          isBusy: () => false
        })
      ).status
    ).toBe('missing')
    expect(missing.state.calls.some((call) => call.startsWith('compact'))).toBe(false)
    expect(missing.state.compacted).toBe(false)
  })
})
