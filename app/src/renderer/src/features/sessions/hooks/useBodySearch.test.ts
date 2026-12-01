import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFakeDom, type FakeDom } from '../../../shared/ui/renderHarness.testfixture'
import { useBodySearch, type BodyHits } from './useBodySearch'

// 0335 ΔV2 D-018 (verify 5 D-23): "모든 대화" body search uses the header search's FTS channel,
// 150ms debounce and late-response discard.
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../shared/ui/renderHarness.testfixture')).fakeHooks
}))
const api = vi.hoisted(() => ({ messages: vi.fn() }))
vi.mock('../../../shared/api/ipc', () => ({ searchApi: { messages: api.messages } }))

type Hit = { sessionId: string; snippet: string }
let dom: FakeDom
// Written through an object: the hook rules forbid reassigning a module variable during render.
const probe: { seen: BodyHits | null } = { seen: null }
function Probe({ query }: { query: string }): null {
  Object.assign(probe, { seen: useBodySearch(query) })
  return null
}
const show = (query: string): void => dom.act(() => dom.render(createElement(Probe, { query })))
const deferred = (): { promise: Promise<Hit[]>; resolve: (hits: Hit[]) => void } => {
  let resolve: (hits: Hit[]) => void = () => undefined
  const promise = new Promise<Hit[]>((r) => (resolve = r))
  return { promise, resolve }
}

beforeEach(() => {
  vi.useFakeTimers()
  api.messages.mockReset()
  probe.seen = null
  dom = installFakeDom({ innerWidth: 800, innerHeight: 600 })
})
afterEach(() => {
  dom.unmount()
  vi.useRealTimers()
})

it('asks the FTS channel once the query has rested 150ms, with the query as typed', async () => {
  api.messages.mockResolvedValue([
    { sessionId: 'a', snippet: '<mark>needle</mark> one' },
    { sessionId: 'a', snippet: '<mark>needle</mark> two' },
    { sessionId: 'b', snippet: 'b <mark>needle</mark>' }
  ])
  show('needle')
  await vi.advanceTimersByTimeAsync(149)
  expect(api.messages).not.toHaveBeenCalled()
  expect(probe.seen).toBeNull()
  await vi.advanceTimersByTimeAsync(1)
  expect(api.messages).toHaveBeenCalledTimes(1)
  expect(api.messages).toHaveBeenCalledWith('needle', 100)
  show('needle')
  expect(probe.seen && [...probe.seen]).toEqual([
    ['a', '<mark>needle</mark> one'],
    ['b', 'b <mark>needle</mark>']
  ])
})

it('a reply for a query that has since changed is discarded; the stale result never shows', async () => {
  const first = deferred()
  const second = deferred()
  api.messages.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
  show('old')
  await vi.advanceTimersByTimeAsync(150)
  show('new')
  first.resolve([{ sessionId: 'a', snippet: 'old' }])
  await vi.advanceTimersByTimeAsync(0)
  show('new')
  expect(probe.seen).toBeNull()
  await vi.advanceTimersByTimeAsync(150)
  second.resolve([{ sessionId: 'b', snippet: 'new' }])
  await vi.advanceTimersByTimeAsync(0)
  show('new')
  expect(probe.seen && [...probe.seen]).toEqual([['b', 'new']])
  // Typing on: the earlier result is not reused for a different query.
  show('newer')
  expect(probe.seen).toBeNull()
})

it('an old reply that lands after the current one does not replace it', async () => {
  const first = deferred()
  const second = deferred()
  api.messages.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
  show('old')
  await vi.advanceTimersByTimeAsync(150)
  show('new')
  await vi.advanceTimersByTimeAsync(150)
  second.resolve([{ sessionId: 'b', snippet: 'new' }])
  await vi.advanceTimersByTimeAsync(0)
  first.resolve([{ sessionId: 'a', snippet: 'old' }])
  await vi.advanceTimersByTimeAsync(0)
  show('new')
  expect(probe.seen && [...probe.seen]).toEqual([['b', 'new']])
})
