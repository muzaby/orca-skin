import { expect, it } from 'vitest'
import { framePhase, targetWidth } from './rightPanelFrameState'
// 0332 AC4″ · EP-30 ⑪ (D-039): one width for every session kind, clamped to the host.
it('AC4″ targetWidth clamps the one width', () => {
  expect(targetWidth(360, 1200)).toBe(360)
  expect(targetWidth(600, 1200)).toBe(600)
  expect(targetWidth(600, 700)).toBe(460)
  expect(targetWidth(360, 500)).toBe(260)
})
it('AC5 distinguishes both transitions and settles reduced motion immediately', () => {
  expect(framePhase(true, false, false)).toBe('opening')
  expect(framePhase(false, false, false)).toBe('closing')
  expect(framePhase(true, true, false)).toBe('open')
  expect(framePhase(false, true, false)).toBe('closed')
  expect(framePhase(true, false, true)).toBe('open')
  expect(framePhase(false, false, true)).toBe('closed')
})
