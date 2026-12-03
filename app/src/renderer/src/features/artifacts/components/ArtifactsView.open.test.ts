// 0332 ΔV11 · EP-29 ⑤ (D-038): opening the artifact viewer moves the shared slot first and shows the
// shared spinner in the viewer pane until the viewer mounts two frames after the motion starts.
import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFakeDom, type FakeDom } from '../../../shared/ui/renderHarness.testfixture'
import { ArtifactsView } from './ArtifactsView'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../../shared/ui/renderHarness.testfixture')).fakeHooks,
  useId: () => 'artifact-open',
  useEffectEvent: (callback: (...args: unknown[]) => unknown) => callback
}))
vi.mock('../store/artifactCatalogStore', async (original) => ({
  ...(await original<typeof import('../store/artifactCatalogStore')>()),
  useArtifactCatalogStore: () => ({ items: [], loading: false, busy: {}, error: null })
}))

let dom: FakeDom
beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {
        // 측정은 이 좌표의 관측이 아니다.
      }
      disconnect(): void {
        // 위와 같다.
      }
    }
  )
  dom = installFakeDom({ innerWidth: 1400, innerHeight: 900 })
})
afterEach(() => {
  dom.unmount()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const render = (viewer: boolean): void =>
  dom.render(
    createElement(ArtifactsView, {
      onOpen: vi.fn(),
      onDeleted: vi.fn(),
      ...(viewer
        ? { viewer: createElement('p', { 'data-viewer': '' }, 'viewer'), viewerKey: 'a' }
        : {})
    })
  )

it('EP-29 shows the spinner before the viewer', () => {
  render(false)
  render(true)
  const slot = (): NonNullable<ReturnType<FakeDom['query']>> => dom.query('[data-side-pane-slot]')!
  expect(slot().querySelector('[data-side-pane-loading]')).not.toBeNull()
  expect(dom.query('[data-viewer]')).toBeNull()
  for (let i = 0; i < 3; i++) dom.frame()
  expect(dom.query('[data-side-pane-loading]')).toBeNull()
  const viewer = slot().querySelector('[data-artifact-catalog-viewer]')
  expect(viewer?.querySelector('[data-viewer]')).toBeTruthy()
})
