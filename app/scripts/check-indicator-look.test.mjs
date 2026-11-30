import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BAND_THRESHOLD,
  SPARK_SAME,
  bandCenter,
  outerRadius,
  sameShareBlurred,
  judgeLook,
  ringStrength,
  BEACON_MAX_RADIUS,
  RING_GAIN,
  easeOut,
  matrixScale,
  pulseCurve
} from './indicator-look/judge.mjs'

const W = 20
const H = 10
const blank = (w = W, h = H, v = 255) => Buffer.alloc(w * h * 4, v)
const paint = (buf, w, x, y, v) => {
  const i = (y * w + x) * 4
  buf[i] = buf[i + 1] = buf[i + 2] = v
}

test('bandCenter ignores antialiasing-level differences and finds the band column', () => {
  const still = blank()
  const noise = blank()
  for (let x = 0; x < W; x++) paint(noise, W, x, 5, 255 - BAND_THRESHOLD)
  assert.equal(bandCenter(noise, still, W, H), null)
  const band = blank()
  for (let y = 0; y < H; y++) paint(band, W, 14, y, 0)
  assert.equal(bandCenter(band, still, W, H), 14)
})

test('outerRadius measures drawn pixels right of centre', () => {
  const f = blank()
  for (let x = 10; x <= 16; x++) paint(f, W, x, 5, 100)
  assert.equal(outerRadius(f, W, H, [255, 255, 255]), 6)
})

test('blurred comparison passes edge antialiasing but fails a 1px shift of a mark', () => {
  const w = 40
  const h = 40
  const mark = (dx, edge) => {
    const b = blank(w, h)
    for (let y = 15; y < 25; y++) for (let x = 15 + dx; x < 25 + dx; x++) paint(b, w, x, y, 20)
    if (edge) for (let y = 15; y < 25; y++) paint(b, w, 25 + dx, y, 235)
    return b
  }
  assert.ok(sameShareBlurred(mark(0, false), mark(0, true), w, h) >= SPARK_SAME)
  assert.ok(sameShareBlurred(mark(0, false), mark(1, false), w, h) < SPARK_SAME)
})

test('judgeLook: band absent in both is a match; a band in only one fails', () => {
  const frame = blank()
  const shot = (band) => ({
    shimmer: { 200: band ?? frame },
    beacon: {},
    spark: {},
    still: frame,
    reduced: frame,
    ink2: frame,
    background: [255, 255, 255],
    width: { shimmer: W, beacon: W, spark: W },
    height: { shimmer: H, beacon: H, spark: H }
  })
  assert.equal(judgeLook(shot(), shot()).pass, true)
  const band = blank()
  for (let y = 0; y < H; y++) paint(band, W, 3, y, 0)
  assert.equal(judgeLook(shot(), shot(band)).pass, false)
})

test('beacon (D-035): visible radius capped at the pulse size; the ring must be stronger than base', () => {
  const S = 40
  const white = [255, 255, 255]
  const disk = (radius, v) => {
    const b = blank(S, S)
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) if (Math.hypot(x - 20, y - 20) <= radius) paint(b, S, x, y, v)
    return b
  }
  const shot = (frame) => ({
    shimmer: {},
    beacon: { 900: frame },
    // The D-035 curve at 900ms, as the computed style reports it.
    pulse: { 900: { transform: 'matrix(2.8795, 0, 0, 2.8795, 0, 0)', opacity: '0.2521' } },
    spark: {},
    still: frame,
    reduced: frame,
    ink2: frame,
    background: white,
    width: { shimmer: S, beacon: S, spark: S },
    height: { shimmer: S, beacon: S, spark: S }
  })
  const faint = disk(7, 120)
  const visible = disk(11, 120)
  assert.ok(ringStrength(visible, S, S, white) > ringStrength(faint, S, S, white) * RING_GAIN)
  assert.equal(judgeLook(shot(faint), shot(visible)).pass, true)
  // Same strength as the base → not more noticeable.
  assert.equal(judgeLook(shot(visible), shot(visible)).pass, false)
  // Larger than the pulse can be → the size changed.
  assert.equal(judgeLook(shot(faint), shot(disk(BEACON_MAX_RADIUS + 3, 120))).pass, false)
})

test('pulseCurve follows D-035: ease-out size to ×3 by 70%, fade 0.70→0.55@40%→0@70%', () => {
  assert.equal(easeOut(0), 0)
  assert.equal(easeOut(1), 1)
  // cubic-bezier(0, 0, 0.58, 1) is above the diagonal (fast start).
  assert.ok(easeOut(0.5) > 0.5)
  assert.deepEqual(pulseCurve(0), { scale: 1, opacity: 0.7 })
  assert.ok(Math.abs(pulseCurve(640).opacity - 0.55) < 1e-9)
  assert.equal(pulseCurve(1120).scale, 3)
  assert.ok(Math.abs(pulseCurve(1120).opacity) < 1e-9)
  assert.deepEqual(pulseCurve(1400), { scale: 3, opacity: 0 })
  assert.equal(matrixScale('matrix(3, 0, 0, 3, 0, 0)'), 3)
  assert.equal(matrixScale('none'), 1)
})

test('AC6″: a pulse off the D-035 curve fails — bigger, unfaded, weaker or missing', () => {
  const S = 40
  const frame = Buffer.alloc(S * S * 4, 255)
  const look = (pulse) => ({
    shimmer: {},
    beacon: { 1120: frame },
    pulse,
    spark: {},
    still: frame,
    reduced: frame,
    ink2: frame,
    background: [255, 255, 255],
    width: { shimmer: S, beacon: S, spark: S },
    height: { shimmer: S, beacon: S, spark: S }
  })
  const rows = (pulse) =>
    judgeLook(look({}), look(pulse)).rows.filter((r) => r.what.startsWith('beacon-'))
  const ok = (pulse) =>
    rows(pulse)
      .filter((r) => r.what !== 'beacon-ring')
      .every((r) => r.ok)
  assert.equal(ok({ 1120: { transform: 'matrix(3, 0, 0, 3, 0, 0)', opacity: '0' } }), true)
  // scale(4) — the pulse grew.
  assert.equal(ok({ 1120: { transform: 'matrix(4, 0, 0, 4, 0, 0)', opacity: '0' } }), false)
  // The fade removed — still opaque at 70%.
  assert.equal(ok({ 1120: { transform: 'matrix(3, 0, 0, 3, 0, 0)', opacity: '1' } }), false)
  // Weaker at the start.
  const start = (opacity) =>
    judgeLook(
      { ...look({}), beacon: { 0: frame } },
      { ...look({ 0: { transform: 'none', opacity } }), beacon: { 0: frame } }
    ).rows.find((r) => r.what === 'beacon-opacity').ok
  assert.equal(start('0.7'), true)
  assert.equal(start('0.1'), false)
  // No computed style recorded → fail closed.
  assert.equal(ok(undefined), false)
})
