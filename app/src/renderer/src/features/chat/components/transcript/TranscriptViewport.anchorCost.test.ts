import { describe, expect, it, vi } from 'vitest'
import { mountViewport } from './viewportMount.testfixture'
import * as anchorModule from '../../lib/transcript/viewport/anchor'
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../../shared/ui/renderHarness.testfixture')).fakeHooks
}))
vi.mock('@tanstack/react-virtual', async () => {
  const { useRealVirtualizerWithFakeHooks } = await import('./viewportTestBridge.testfixture')
  return { useVirtualizer: useRealVirtualizerWithFakeHooks }
})

// 0335 D-021 · R-07′: scroll frames take the light anchor (`caretPoint = null` — no hit test);
// the precise glyph anchor (`caretPoint` omitted — hit test) is taken once the scroll settles.
// `anchor.test.ts` ‘0335 D-021’ locks that null skips the hit test and omission runs it.
describe('TranscriptViewport reading-anchor mode (0335 D-021)', () => {
  it('scroll frames capture light; scrollend captures precise; the next scroll is light again', () => {
    const view = mountViewport(40)
    const capture = vi.spyOn(anchorModule, 'captureAnchor')
    for (const top of [40, 80, 120]) view.scrollTo(top)
    expect(capture.mock.calls.length).toBeGreaterThan(0)
    expect(capture.mock.calls.every((call) => call[1] === null)).toBe(true)
    capture.mockClear()
    view.scrollEnd()
    expect(capture.mock.calls.map((call) => call[1])).toEqual([undefined])
    capture.mockClear()
    view.scrollTo(160)
    expect(capture.mock.calls.every((call) => call[1] === null)).toBe(true)
  })
})
