import { describe, expect, it, vi } from 'vitest'
import { mountViewport } from './viewportMount.testfixture'
import * as anchorModule from '../../lib/transcript/viewport/anchor'
import * as searchVisit from '../../lib/transcript/viewport/searchVisit'
import * as searchReveal from '../../lib/transcript/viewport/searchReveal'
import * as geometry from '../../lib/transcript/viewport/scrollGeometry'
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

  it('EP-5 ② a search visit records its position once at scrollend, never per scroll frame', () => {
    const anchor = { partKey: 'a:3:text:0' } as unknown as anchorModule.AnchorTarget
    vi.spyOn(anchorModule, 'captureAnchor').mockReturnValue(anchor)
    const save = vi.spyOn(searchVisit, 'saveSearchPosition')
    const view = mountViewport(40, {
      props: {
        search: {
          visit: 7,
          sessionId: 's',
          generation: 'g',
          seq: 1,
          target: 'a:3',
          keyboard: false,
          restore: true
        }
      }
    })
    save.mockClear()
    for (const top of [40, 80, 120, 160]) view.scrollTo(top)
    expect(save).not.toHaveBeenCalled()
    view.scrollEnd()
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith(7, 's', 'g', anchor)
  })

  it('ΔV4: entering a search target takes the precise anchor (verify 4 D-18)', () => {
    let announce: (() => void) | undefined
    vi.spyOn(searchReveal, 'revealSearchRow').mockImplementation(
      (_root, _selection, _locate, _scroll, positioned) => {
        announce = positioned
        return () => undefined
      }
    )
    const capture = vi.spyOn(anchorModule, 'captureAnchor')
    mountViewport(40, {
      props: {
        search: { seq: 1, target: 'a:3', keyboard: false, restore: false }
      }
    })
    capture.mockClear()
    expect(announce).toBeDefined()
    announce?.()
    expect(capture.mock.calls.map((call) => call[1])).toEqual([undefined])
  })

  it('EP-6 ①② the nested-scroll ancestor walk runs only at the history edge, not for body wheels', () => {
    const walk = vi.spyOn(geometry, 'nestedScrollConsumes').mockReturnValue(false)
    const view = mountViewport(40, {
      props: { history: { before: 'ready', after: 'ready', request: vi.fn(() => false) } }
    })
    view.scrollTo(800)
    walk.mockClear()
    for (let i = 0; i < 15; i++) {
      view.wheel(-40)
      view.wheel(40)
    }
    expect(walk).not.toHaveBeenCalled()
    view.scrollTo(0)
    walk.mockClear()
    view.wheel(-40)
    expect(walk).toHaveBeenCalled()
  })
})
