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
  pulseCurve,
  BEACON_PHASES,
  PULSE_SCALE_TOLERANCE,
  PULSE_OPACITY_TOLERANCE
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

// 0335 ΔV9 verify 2 D-10: the capture must hold every decided phase — one dropped phase fails.
test('AC6″: the pulse is judged at every decided phase (0·300·600·900·1120·1400ms)', () => {
  assert.deepEqual(BEACON_PHASES, [0, 300, 600, 900, 1120, 1400])
  const S = 40
  const frame = Buffer.alloc(S * S * 4, 255)
  const look = (phases) => ({
    shimmer: {},
    beacon: Object.fromEntries(phases.map((t) => [t, frame])),
    pulse: Object.fromEntries(
      phases.map((t) => {
        const { scale, opacity } = pulseCurve(t)
        return [
          t,
          { transform: `matrix(${scale}, 0, 0, ${scale}, 0, 0)`, opacity: String(opacity) }
        ]
      })
    ),
    spark: {},
    still: frame,
    reduced: frame,
    ink2: frame,
    background: [255, 255, 255],
    width: { shimmer: S, beacon: S, spark: S },
    height: { shimmer: S, beacon: S, spark: S }
  })
  const row = (phases) =>
    judgeLook(look(phases), look(phases), { beaconPhases: BEACON_PHASES }).rows.find(
      (r) => r.what === 'beacon-phases'
    )
  assert.equal(row(BEACON_PHASES).ok, true)
  for (const dropped of BEACON_PHASES)
    assert.equal(row(BEACON_PHASES.filter((t) => t !== dropped)).ok, false, `without ${dropped}`)
  // 0335 verify 3 D-12: the same count of phases but one moved (1120 → 1000) is not the decided set.
  for (const moved of BEACON_PHASES)
    assert.equal(
      row(BEACON_PHASES.map((t) => (t === moved ? t + 50 : t))).ok,
      false,
      `${moved} moved by 50ms`
    )
  // Without the option (the pure tests above) no phase row is added.
  assert.equal(
    judgeLook(look([1120]), look([1120])).rows.some((r) => r.what === 'beacon-phases'),
    false
  )
})

// 0335 ΔV9 verify 2 D-11: the tolerances are the boundary — inside passes, just outside fails.
test('AC6″: scale ±0.03 and opacity ±0.02 are the pass boundary on both sides', () => {
  assert.equal(PULSE_SCALE_TOLERANCE, 0.03)
  assert.equal(PULSE_OPACITY_TOLERANCE, 0.02)
  const S = 40
  const frame = Buffer.alloc(S * S * 4, 255)
  const T = 300
  const want = pulseCurve(T)
  const judge = (scale, opacity) =>
    judgeLook(
      {
        shimmer: {},
        beacon: { [T]: frame },
        pulse: {},
        spark: {},
        still: frame,
        reduced: frame,
        ink2: frame,
        background: [255, 255, 255],
        width: { shimmer: S, beacon: S, spark: S },
        height: { shimmer: S, beacon: S, spark: S }
      },
      {
        shimmer: {},
        beacon: { [T]: frame },
        pulse: {
          [T]: { transform: `matrix(${scale}, 0, 0, ${scale}, 0, 0)`, opacity: String(opacity) }
        },
        spark: {},
        still: frame,
        reduced: frame,
        ink2: frame,
        background: [255, 255, 255],
        width: { shimmer: S, beacon: S, spark: S },
        height: { shimmer: S, beacon: S, spark: S }
      }
    ).rows
  const ok = (what, scale, opacity) => judge(scale, opacity).find((r) => r.what === what).ok
  for (const sign of [1, -1]) {
    assert.equal(ok('beacon-scale', want.scale + sign * 0.025, want.opacity), true)
    assert.equal(ok('beacon-scale', want.scale + sign * 0.04, want.opacity), false)
    assert.equal(ok('beacon-opacity', want.scale, want.opacity + sign * 0.015), true)
    assert.equal(ok('beacon-opacity', want.scale, want.opacity + sign * 0.03), false)
  }
})

// The Electron driver hands the decided phase list to the judge — without it a dropped phase
// would not be judged (D-10). The driver itself needs Electron, so its call is read from source.
test('AC6″: check-indicator-look judges the capture against BEACON_PHASES', async () => {
  const { readFileSync } = await import('node:fs')
  const source = readFileSync(new URL('./check-indicator-look.mjs', import.meta.url), 'utf8')
  assert.match(
    source,
    /judgeLook\(decode\(shots\.base\), decode\(shots\.current\), \{\s*beaconPhases: BEACON_PHASES\s*\}\)/
  )
})

// 0335 verify 4 D-16: R-06′ (ΔV6.3) and AC6′ decided numbers, each at its boundary. Literal values
// on purpose — an exported constant must not move the boundary together with the judge.
test('R-06′: band pixels differ by more than 40 from the still glyphs', () => {
  assert.equal(BAND_THRESHOLD, 40)
  const still = blank()
  const at40 = blank()
  for (let y = 0; y < H; y++) paint(at40, W, 6, y, 255 - 40)
  assert.equal(bandCenter(at40, still, W, H), null)
  const at41 = blank()
  for (let y = 0; y < H; y++) paint(at41, W, 6, y, 255 - 41)
  assert.equal(bandCenter(at41, still, W, H), 6)
})

test('R-06′: band centres within ±8% of the box width match; beyond that they fail', () => {
  const w = 100
  const h = 4
  const empty = Buffer.alloc(w * h * 4, 255)
  const band = (...cols) => {
    const b = Buffer.alloc(w * h * 4, 255)
    for (const x of cols) for (let y = 0; y < h; y++) paint(b, w, x, y, 0)
    return b
  }
  const shot = (frame) => ({
    shimmer: { 200: frame },
    beacon: {},
    spark: {},
    still: empty,
    reduced: empty,
    ink2: empty,
    background: [255, 255, 255],
    width: { shimmer: w, beacon: w, spark: w },
    height: { shimmer: h, beacon: h, spark: h }
  })
  const shimmerOk = (a, b) => judgeLook(shot(a), shot(b)).rows.find((r) => r.what === 'shimmer').ok
  assert.equal(shimmerOk(band(10), band(18)), true) // 8 px = 8%
  assert.equal(shimmerOk(band(10), band(18, 19)), false) // 8.5 px
})

test('R-06′: spinner match line is 97.5% after a 3×3 blur that absorbs a 1px edge column', () => {
  assert.equal(SPARK_SAME, 0.975)
  const w = 12
  const h = 12
  const mark = (edge) => {
    const b = blank(w, h)
    for (let y = 1; y < 11; y++) for (let x = 1; x < 6; x++) paint(b, w, x, y, 20)
    if (edge) for (let y = 1; y < 11; y++) paint(b, w, 6, y, 235)
    return b
  }
  // A 3×3 box blur spreads the 20-level edge over three columns (≤ 8 each); a narrower blur does not.
  assert.equal(sameShareBlurred(mark(false), mark(true), w, h), 1)
  // The same edge as a row needs the vertical half of the 3×3 box.
  const row = (edge) => {
    const b = blank(w, h)
    for (let y = 1; y < 6; y++) for (let x = 1; x < 11; x++) paint(b, w, x, y, 20)
    if (edge) for (let x = 1; x < 11; x++) paint(b, w, x, 6, 235)
    return b
  }
  assert.equal(sameShareBlurred(row(false), row(true), w, h), 1)
})

test('R-06′: reduced-motion shimmer needs 99% of plain ink2 after the blur', () => {
  const ink2 = blank()
  const reduced = blank()
  paint(reduced, W, 10, 5, 0) // one dark pixel spreads over 9 → 95.5% the same
  const share = sameShareBlurred(ink2, reduced, W, H)
  assert.ok(share > 0.9 && share < 0.99)
  const shot = {
    shimmer: {},
    beacon: {},
    spark: {},
    still: ink2,
    reduced,
    ink2,
    background: [255, 255, 255],
    width: { shimmer: W, beacon: W, spark: W },
    height: { shimmer: H, beacon: H, spark: H }
  }
  assert.equal(
    judgeLook(shot, shot).rows.find((r) => r.what === 'shimmer reduced-motion').ok,
    false
  )
})

test('AC6′: the visible beacon radius may reach the pulse size + 1 (13px) and no further', () => {
  assert.equal(BEACON_MAX_RADIUS, 12)
  const w = 40
  const h = 10
  const ring = (r) => {
    const b = blank(w, h)
    paint(b, w, 20 + r, 5, 0)
    return b
  }
  const shot = (frame) => ({
    shimmer: {},
    beacon: { 0: frame },
    spark: {},
    still: blank(),
    reduced: blank(),
    ink2: blank(),
    background: [255, 255, 255],
    width: { shimmer: W, beacon: w, spark: w },
    height: { shimmer: H, beacon: h, spark: h }
  })
  const beaconOk = (r) =>
    judgeLook(shot(ring(r)), shot(ring(r))).rows.find((x) => x.what === 'beacon').ok
  assert.equal(beaconOk(13), true)
  assert.equal(beaconOk(14), false)
})
