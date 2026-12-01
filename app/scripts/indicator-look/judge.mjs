// 0335 R-06 `look` pure comparison. Bitmaps are Electron `nativeImage.toBitmap()` BGRA buffers.

const at = (bmp, w, x, y) => (y * w + x) * 4
const diff = (a, b, i) =>
  Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]))

/** Band pixels differ from the static glyphs by more than glyph antialiasing does (≤32 measured). */
export const BAND_THRESHOLD = 40

/** Horizontal centroid of the band (pixels brighter/darker than the static glyphs), or null. */
export function bandCenter(frame, still, w, h) {
  let sum = 0
  let weighted = 0
  for (let x = 0; x < w; x++)
    for (let y = 0; y < h; y++) {
      const v = diff(frame, still, at(frame, w, x, y))
      if (v <= BAND_THRESHOLD) continue
      sum += v
      weighted += v * x
    }
  return sum ? weighted / sum : null
}

/**
 * Spinner match line after the blur. Measured (0335 r1.2): antialiasing-only frames ≥98.69%,
 * the same frames shifted 1px ≤96.25% — 97.5% separates them.
 */
export const SPARK_SAME = 0.975

/** Luminance after a 3×3 box blur — absorbs edge antialiasing, keeps shape and position. */
export function blurredLuma(bmp, w, h) {
  const luma = new Float32Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const o = i * 4
    luma[i] = 0.114 * bmp[o] + 0.587 * bmp[o + 1] + 0.299 * bmp[o + 2]
  }
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0
      let n = 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx
          const yy = y + dy
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
          sum += luma[yy * w + xx]
          n++
        }
      out[y * w + x] = sum / n
    }
  return out
}

/** Share of blurred-luminance pixels within `tolerance`. */
export function sameShareBlurred(a, b, w, h, tolerance = 8) {
  const x = blurredLuma(a, w, h)
  const y = blurredLuma(b, w, h)
  let same = 0
  for (let i = 0; i < w * h; i++) if (Math.abs(x[i] - y[i]) <= tolerance) same++
  return same / (w * h)
}

/** Outer radius of whatever is drawn around the box centre, scanning right along the middle row. */
export function outerRadius(frame, w, h, background, threshold = 6) {
  const cy = Math.floor(h / 2)
  const cx = Math.floor(w / 2)
  let r = 0
  for (let x = cx; x < w; x++) {
    const i = at(frame, w, x, cy)
    const d = Math.max(
      Math.abs(frame[i] - background[0]),
      Math.abs(frame[i + 1] - background[1]),
      Math.abs(frame[i + 2] - background[2])
    )
    if (d > threshold) r = x - cx
  }
  return r
}

/**
 * 0335 D-035: mean colour distance from the background over the ring r0..r1 px from the centre —
 * how strongly the pulse shows just outside the halo (radius 8px).
 */
export function ringStrength(frame, w, h, background, r0 = 9, r1 = 11) {
  const cy = Math.floor(h / 2)
  const cx = Math.floor(w / 2)
  let sum = 0
  let n = 0
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const r = Math.hypot(x - cx, y - cy)
      if (r < r0 || r > r1) continue
      const i = at(frame, w, x, y)
      sum += Math.max(
        Math.abs(frame[i] - background[0]),
        Math.abs(frame[i + 1] - background[1]),
        Math.abs(frame[i + 2] - background[2])
      )
      n++
    }
  return n ? sum / n : 0
}

/** The pulse's largest radius: the 4px dot scaled ×3 (`status-beacon`). */
export const BEACON_MAX_RADIUS = 12

/** AC6′: the pulse ring (summed over phases) is at least this much stronger than the base tree. */
export const RING_GAIN = 1.2

/** CSS `ease-out` = cubic-bezier(0, 0, 0.58, 1): progress at time fraction `x` (bisection). */
export function easeOut(x) {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const bx = (t) => 3 * (1 - t) * t * t * 0.58 + t * t * t
  const by = (t) => 3 * (1 - t) * t * t + t * t * t
  let lo = 0
  let hi = 1
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (bx(mid) < x) lo = mid
    else hi = mid
  }
  return by((lo + hi) / 2)
}

/** The pulse period and the D-035 curves (`app.css` `status-beacon` · `status-beacon-fade`). */
export const BEACON_PERIOD_MS = 1600
/**
 * D-035 at time `t` (ms): scale 1→3 by 70% with ease-out, then 3; opacity 0.70→0.55 by 40% and
 * →0 by 70% (linear), then 0.
 */
export function pulseCurve(t) {
  const x = (((t % BEACON_PERIOD_MS) + BEACON_PERIOD_MS) % BEACON_PERIOD_MS) / BEACON_PERIOD_MS
  const scale = x <= 0.7 ? 1 + 2 * easeOut(x / 0.7) : 3
  const opacity = x <= 0.4 ? 0.7 - 0.15 * (x / 0.4) : x <= 0.7 ? 0.55 * (1 - (x - 0.4) / 0.3) : 0
  return { scale, opacity }
}
export const PULSE_SCALE_TOLERANCE = 0.03
export const PULSE_OPACITY_TOLERANCE = 0.02
/**
 * AC6″ (0335 D-035): the pulse is judged at these times (ms) — the decided list, not the driver's
 * own (`electron-main.mjs` `PHASES.beacon`), so a phase dropped from the capture fails (ΔV9 D-10).
 */
export const BEACON_PHASES = [0, 300, 600, 900, 1120, 1400]

/** `matrix(a, b, c, d, e, f)` / `none` → the x scale (`a`). */
export function matrixScale(transform) {
  if (!transform || transform === 'none') return 1
  const m = /^matrix\(([^,]+),/.exec(transform)
  return m ? Number(m[1]) : NaN
}

/** Share of pixels whose largest channel difference is at most `tolerance`. */
export function sameShare(a, b, w, h, tolerance = 8) {
  let same = 0
  for (let i = 0; i < w * h * 4; i += 4) if (diff(a, b, i) <= tolerance) same++
  return same / (w * h)
}

/**
 * R-06: shimmer band centre within ±8% of the text box width at each phase (or no band in both);
 * beacon visible radius ≤ the pulse's largest radius + 1 and its pulse ring ≥`RING_GAIN`× the base (D-035); spinner ≥`SPARK_SAME` of pixels within 8 after a 3×3 blur
 * (edge antialiasing differs between vector and composited raster); reduced-motion shimmer
 * ≥99% within 8 of plain ink2 text after the blur.
 */
export function judgeLook(base, current, { beaconPhases } = {}) {
  const rows = []
  if (beaconPhases) {
    const got = Object.keys(current.beacon)
      .map(Number)
      .sort((a, b) => a - b)
    rows.push({
      what: 'beacon-phases',
      phase: 'all',
      base: beaconPhases.length,
      current: got.length,
      limit: 0,
      ok: got.length === beaconPhases.length && got.every((t, i) => t === beaconPhases[i])
    })
  }
  for (const phase of Object.keys(current.shimmer)) {
    const w = current.width.shimmer
    const h = current.height.shimmer
    const a = bandCenter(base.shimmer[phase], base.still, w, h)
    const b = bandCenter(current.shimmer[phase], current.still, w, h)
    // Band off-screen in both (phase between crossings) is a match.
    const ok =
      (a === null && b === null) || (a !== null && b !== null && Math.abs(a - b) <= 0.08 * w)
    rows.push({ what: 'shimmer', phase, base: a, current: b, limit: 0.08 * w, ok })
  }
  for (const phase of Object.keys(current.beacon)) {
    const w = current.width.beacon
    const h = current.height.beacon
    const a = outerRadius(base.beacon[phase], w, h, base.background)
    const b = outerRadius(current.beacon[phase], w, h, current.background)
    // D-035: the size is unchanged — the visible ring never passes the pulse's largest radius.
    rows.push({
      what: 'beacon',
      phase,
      base: a,
      current: b,
      limit: BEACON_MAX_RADIUS + 1,
      ok: b <= BEACON_MAX_RADIUS + 1
    })
  }
  {
    const w = current.width.beacon
    const h = current.height.beacon
    const sum = (shots, bg) =>
      Object.values(shots).reduce((t, f) => t + ringStrength(f, w, h, bg), 0)
    const a = sum(base.beacon, base.background)
    const b = sum(current.beacon, current.background)
    rows.push({
      what: 'beacon-ring',
      phase: 'all',
      base: Math.round(a * 10) / 10,
      current: Math.round(b * 10) / 10,
      limit: RING_GAIN,
      ok: b >= a * RING_GAIN
    })
  }
  // AC6″ (0335 ΔV9): the pulse's computed style follows the D-035 curves at every phase — the
  // size (scale) and the fade (opacity) are read directly, so a stronger or bigger pulse fails.
  for (const phase of Object.keys(current.beacon)) {
    const want = pulseCurve(Number(phase))
    const got = current.pulse?.[phase]
    const scale = got ? matrixScale(got.transform) : NaN
    const opacity = got ? Number(got.opacity) : NaN
    rows.push({
      what: 'beacon-scale',
      phase,
      base: Math.round(want.scale * 1000) / 1000,
      current: scale,
      limit: PULSE_SCALE_TOLERANCE,
      ok: Math.abs(scale - want.scale) <= PULSE_SCALE_TOLERANCE
    })
    rows.push({
      what: 'beacon-opacity',
      phase,
      base: Math.round(want.opacity * 1000) / 1000,
      current: opacity,
      limit: PULSE_OPACITY_TOLERANCE,
      ok: Math.abs(opacity - want.opacity) <= PULSE_OPACITY_TOLERANCE
    })
  }
  for (const phase of Object.keys(current.spark)) {
    const share = sameShareBlurred(
      base.spark[phase],
      current.spark[phase],
      current.width.spark,
      current.height.spark
    )
    rows.push({ what: 'spark', phase, share, limit: SPARK_SAME, ok: share >= SPARK_SAME })
  }
  // Reduced motion is static ink2 (R-06): compare with plain ink2 text in the same tree.
  const reduced = sameShareBlurred(
    current.ink2,
    current.reduced,
    current.width.shimmer,
    current.height.shimmer
  )
  rows.push({ what: 'shimmer reduced-motion', share: reduced, limit: 0.99, ok: reduced >= 0.99 })
  return { rows, pass: rows.every((r) => r.ok) }
}
