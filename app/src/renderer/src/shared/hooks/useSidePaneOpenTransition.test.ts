// 0332 MD-05 · UT-05 · VP-29′ (ΔV11 D-037 · EP-29 ① · EP-14 ②′):
// 공통 열림 전환 훅 useSidePaneOpenTransition(open, reduced) → { displayed, phase, attached }
// 의 여섯 분기 (a)~(f)와 타이머·rAF 취소를 잠근다.
import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { installFakeDom, type FakeDom } from '../ui/renderHarness.testfixture'
import { PANEL_TRANSITION_MS } from './sidePaneTransition'
import { useSidePaneOpenTransition } from './useSidePaneOpenTransition'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../ui/renderHarness.testfixture')).fakeHooks
}))

let dom: FakeDom

function Probe({ open, reduced }: { open: boolean; reduced: boolean }): React.JSX.Element {
  const state = useSidePaneOpenTransition(open, reduced)
  return createElement('div', {
    'data-probe': '',
    'data-displayed': String(state.displayed),
    'data-phase': state.phase,
    'data-attached': String(state.attached)
  })
}

const read = (): ReturnType<typeof useSidePaneOpenTransition> => {
  const node = dom.query('[data-probe]')!
  return {
    displayed: node.props['data-displayed'] === 'true',
    phase: node.props['data-phase'] as ReturnType<typeof useSidePaneOpenTransition>['phase'],
    attached: node.props['data-attached'] === 'true'
  }
}

const render = (open: boolean, reduced = false): ReturnType<typeof useSidePaneOpenTransition> => {
  dom.render(createElement(Probe, { open, reduced }))
  return read()
}

beforeEach(() => {
  vi.useFakeTimers()
  dom = installFakeDom({ innerWidth: 1200, innerHeight: 800 })
})

afterEach(() => {
  dom.unmount()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('EP-29 (a) closed → open waits one frame for displayed and attaches after 200ms', () => {
  expect(render(false)).toEqual({ displayed: false, phase: 'closed', attached: false })
  expect(render(true)).toEqual({ displayed: false, phase: 'opening', attached: false })
  dom.frame()
  expect(read()).toEqual({ displayed: true, phase: 'opening', attached: false })
  dom.advance(PANEL_TRANSITION_MS - 1)
  expect(read()).toEqual({ displayed: true, phase: 'opening', attached: false })
  dom.advance(1)
  expect(read()).toEqual({ displayed: true, phase: 'open', attached: true })
})

it('EP-29 (b) open → closed drops displayed immediately and detaches when closed settles', () => {
  expect(render(true)).toEqual({ displayed: true, phase: 'open', attached: true })
  expect(render(false)).toEqual({ displayed: false, phase: 'closing', attached: true })
  dom.advance(PANEL_TRANSITION_MS - 1)
  expect(read()).toEqual({ displayed: false, phase: 'closing', attached: true })
  dom.advance(1)
  expect(read()).toEqual({ displayed: false, phase: 'closed', attached: false })
})

it('EP-29 (c) reopening while closing reverses immediately without a zero frame and stays attached', () => {
  render(true)
  render(false)
  dom.advance(50)
  expect(render(true)).toEqual({ displayed: true, phase: 'opening', attached: true })
  dom.advance(PANEL_TRANSITION_MS)
  expect(read()).toEqual({ displayed: true, phase: 'open', attached: true })
})

it('EP-29 (d) closing while opening before attach cancels open motion and stays unattached', () => {
  render(false)
  render(true)
  dom.frame()
  dom.advance(50)
  expect(render(false)).toEqual({ displayed: false, phase: 'closing', attached: false })
  dom.advance(PANEL_TRANSITION_MS)
  expect(read()).toEqual({ displayed: false, phase: 'closed', attached: false })
})

it('EP-29 (d) closing on the zero-width frame cancels the pending rAF before it fires', () => {
  render(false)
  render(true)
  expect(read()).toEqual({ displayed: false, phase: 'opening', attached: false })
  expect(render(false)).toEqual({ displayed: false, phase: 'closing', attached: false })
  dom.frame()
  expect(read()).toEqual({ displayed: false, phase: 'closing', attached: false })
  dom.advance(PANEL_TRANSITION_MS)
  expect(read()).toEqual({ displayed: false, phase: 'closed', attached: false })
})

it('EP-29 (e) reduced motion settles displayed, phase and attached immediately on open and close', () => {
  expect(render(false, true)).toEqual({ displayed: false, phase: 'closed', attached: false })
  expect(render(true, true)).toEqual({ displayed: true, phase: 'open', attached: true })
  // Turning reduced off while already open via reduced motion keeps displayed and attached true.
  expect(render(true, false)).toEqual({ displayed: true, phase: 'open', attached: true })
  expect(render(false, true)).toEqual({ displayed: false, phase: 'closed', attached: false })
  // Turning reduced off after a reduced close starts a normal unattached open.
  expect(render(true, false)).toEqual({ displayed: false, phase: 'opening', attached: false })
  // Turning reduced on mid-open immediately displays and attaches without waiting for timers.
  expect(render(true, true)).toEqual({ displayed: true, phase: 'open', attached: true })
})

it('EP-29 (f) first render already open starts displayed, open and attached at once', () => {
  expect(render(true, false)).toEqual({ displayed: true, phase: 'open', attached: true })
})
