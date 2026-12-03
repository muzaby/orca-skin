// 0332 AC16 · EP-13 ①: the artifact catalog renders its viewer through the shared right-pane
// host — the viewer sits inside `[data-side-pane-slot]` and closing leaves an empty slot.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from 'cheerio'
import { expect, it, vi } from 'vitest'

vi.mock('../store/artifactCatalogStore', async (original) => ({
  ...(await original<typeof import('../store/artifactCatalogStore')>()),
  useArtifactCatalogStore: () => ({ items: [], loading: false, busy: {}, error: null })
}))
import { ArtifactsView } from './ArtifactsView'

const render = (viewer: boolean): ReturnType<typeof load> =>
  load(
    renderToStaticMarkup(
      createElement(ArtifactsView, {
        onOpen: vi.fn(),
        onDeleted: vi.fn(),
        ...(viewer
          ? { viewer: createElement('p', { 'data-viewer': '' }, 'viewer'), viewerKey: 'a' }
          : {})
      })
    )
  )

it('places the viewer inside the shared side-pane slot of the catalog host', () => {
  const $ = render(true)
  expect($('[data-artifact-catalog][data-side-pane-host]')).toHaveLength(1)
  expect($('[data-side-pane-slot] [data-artifact-catalog-viewer] [data-viewer]')).toHaveLength(1)
})

it('keeps an empty, inert slot when no viewer is open', () => {
  const $ = render(false)
  expect($('[data-side-pane-slot]').attr('data-side-pane-slot')).toBe('closed')
  expect($('[data-artifact-catalog-viewer]')).toHaveLength(0)
})

// 0332 EP-31 ⓡ2 (D-040): a selection kept in the layout across page changes mounts the slot already
// open — entering the page shows the viewer at once, without the opening spinner.
it('EP-31 a kept selection shows the viewer on page entry', () => {
  const $ = render(true)
  expect($('[data-side-pane-slot]').attr('data-side-pane-slot')).not.toBe('closed')
  expect($('[data-viewer]')).toHaveLength(1)
  expect($('[data-side-pane-loading]')).toHaveLength(0)
})
