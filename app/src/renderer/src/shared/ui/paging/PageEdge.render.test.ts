// 0335 ΔV9 MD-34 E1: the paged list's edge row for each edge state (D-032) — nothing at the end,
// a bare marker while ready, a spinner status while loading (AC17″ ④), a retry button on error.
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeDom } from '../renderHarness.testfixture'
import type { PageEdgeState } from './pagedRows'
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../renderHarness.testfixture')).fakeHooks
}))
vi.mock('../../i18n', async (original) => {
  const actual = await original<typeof import('../../i18n')>()
  return { ...actual, useI18n: () => ({ tr: actual.i18n.getFixedT('ko').bind(actual.i18n) }) }
})
import { ko } from '../../i18n/resources/ko'
import { PageEdge } from './PageEdge'

let dom: ReturnType<typeof installFakeDom>
beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  dom?.unmount()
  vi.useRealTimers()
})

function renderEdge(state: PageEdgeState, onRetry = vi.fn()): typeof onRetry {
  dom = installFakeDom({ innerWidth: 1000, innerHeight: 800 })
  dom.render(createElement(PageEdge, { state, onRetry }))
  return onRetry
}

describe('PageEdge (0335 ΔV9 E1)', () => {
  it('end draws nothing', () => {
    renderEdge('end')
    expect(dom.query('[data-page-edge]')).toBeNull()
    expect(dom.body.textContent).toBe('')
  })

  it('ready is a bare marker without a spinner or status', () => {
    renderEdge('ready')
    const edge = dom.query('[data-page-edge="ready"]')!
    expect(edge).not.toBeNull()
    expect(edge.getAttribute('role')).toBeNull()
    expect(dom.query('[data-icon]')).toBeNull()
  })

  it('loading is a spinner inside a status named "loading"', () => {
    renderEdge('loading')
    const edge = dom.query('[data-page-edge="loading"]')!
    expect(edge.getAttribute('role')).toBe('status')
    expect(edge.getAttribute('aria-label')).toBe(ko.common.loading)
    expect(edge.querySelector('[data-icon="spinner"]')).not.toBeNull()
  })

  it('error is a retry button that calls onRetry', () => {
    const onRetry = renderEdge('error')
    expect(dom.query('[data-page-edge="error"]')).not.toBeNull()
    const button = dom.query('[type="button"]')!
    expect(button.textContent).toBe(ko.common.retry)
    dom.click(button)
    expect(onRetry).toHaveBeenCalledOnce()
  })
})
