// 0335 D-023 pure judge for `check-scroll-surfaces.mjs` — sorts every finding into
// `compositor` · `expected-main` · `violation` (plan §25 K1~K5).
//
// Baselines come from the control surface (a plain opaque overflow box): what the browser
// itself does for any scroller — e.g. painting the scrollbar as it appears — is the floor.

/**
 * Plan §10 EP-3 allowed compositing reasons (CDP ids) + `StickyPosition` (composited sticky —
 * what keeps a sticky header from repainting) and `BackdropFilter` (modal overlay blur): both
 * compositor-side, neither a forcing token (ΔV6.5).
 */
export const ALLOWED_REASON =
  /^(Root|RootScroller|OverflowScrolling|Scrollbar|Viewport|Overlap|Squashing\w*|ActiveTransformAnimation|ActiveOpacityAnimation|StickyPosition|BackdropFilter)$/

/** K4: raster tasks per wheel step (outside row-mount frames) allowed relative to the control. */
export const rasterLimit = (controlPerStep) => controlPerStep * 3 + 5

// `surface` may end in `*` to cover a family (e.g. every `chatTile-*` panel surface).
const surfaceMatches = (pattern, surface) =>
  pattern.endsWith('*') ? surface.startsWith(pattern.slice(0, -1)) : pattern === surface
const entryMatches = (entry, finding) =>
  surfaceMatches(entry.surface, finding.surface) &&
  entry.kind === finding.kind &&
  `${finding.owner ?? ''} ${finding.detail ?? ''}`.includes(entry.match)

/** Frames with main-thread work that no automatic attribution explains. */
const unattributed = (list) => list.filter((f) => !f.rows && !f.hover)

/**
 * @param {Array<object>} records  per-surface measurements from the Electron driver
 * @param {Array<{surface:string,kind:string,match:string,reason:string}>} expected
 * @param {string} control  the control surface name (baselines for K3·K4)
 */
export function judgeSurfaces(input, expected, control = 'control') {
  // A surface that failed to mount has no measurement — coverage reports it.
  const records = input.filter((r) => r.wheel)
  const findings = []
  const base = records.find((r) => r.surface === control)
  // K4 uses raster that no row mount explains (`rasterOutsideRows`; plain `raster` if absent).
  const rasterOf = (w) => (w.rasterOutsideRows ?? w.raster) / w.steps
  const controlPerStep = base && base.wheel.steps ? rasterOf(base.wheel) : 0
  const floor = {
    paint: base ? unattributed(base.wheel.paint).length : 0,
    layout: base ? unattributed(base.wheel.layout).length : 0
  }
  for (const r of records) {
    const add = (kind, owner, detail, auto) =>
      findings.push({ surface: r.surface, kind, owner, detail, auto })
    for (const s of r.scrollRects ?? []) add('K1', s.at || s.owner, s.type)
    for (const f of r.forced ?? []) {
      // Plan §10 EP-3: allowed set; anything else (forbidden or unknown) is red (fail-closed).
      const bad = f.reasons.filter((id) => !ALLOWED_REASON.test(id))
      if (bad.length) add('K2', f.owner, bad.join(','))
    }
    for (const what of ['paint', 'layout']) {
      const list = r.wheel?.[what] ?? []
      const rows = list.filter((f) => f.rows).length
      const hover = list.filter((f) => !f.rows && f.hover).length
      if (rows) add('K3', r.scroller ?? '', `${what} frames ${rows}`, 'row mount')
      if (hover) add('K3', r.scroller ?? '', `${what} frames ${hover}`, 'hover change')
      const left = unattributed(list)
      if (r.surface !== control && left.length > floor[what]) {
        const nodes = [...new Set(left.flatMap((f) => f.nodes ?? []))].join(' | ')
        add(
          'K3',
          nodes || r.scroller || '',
          `${what} frames ${left.length} > control ${floor[what]}`
        )
      }
    }
    if (r.scroller && r.wheel?.steps && !r.wheel.frames)
      add('K3', r.scroller, 'empty trace (no frames recorded)')
    if (r.wheel?.steps && r.surface !== control) {
      const perStep = rasterOf(r.wheel)
      if (perStep > rasterLimit(controlPerStep))
        add(
          'K4',
          r.scroller ?? '',
          `raster ${perStep.toFixed(1)}/step > ${rasterLimit(controlPerStep).toFixed(1)}`
        )
    }
    if (r.idlePaint > 0)
      add('K5', (r.idleNodes ?? []).join(' | ') || r.surface, `idle paint ${r.idlePaint}`)
  }
  const used = new Set()
  for (const f of findings) {
    if (f.auto) {
      f.verdict = 'expected-main'
      f.reason = f.auto
      continue
    }
    const entry = expected.find((e) => entryMatches(e, f))
    if (entry) {
      used.add(entry)
      f.verdict = 'expected-main'
      f.reason = entry.reason
    } else f.verdict = 'violation'
  }
  const stale = expected
    .filter((e) => !used.has(e))
    .map((e) => ({ ...e, verdict: 'violation', detail: 'stale expected-main entry' }))
  const surfaces = records.map((r) => {
    const mine = findings.filter((f) => f.surface === r.surface)
    return {
      surface: r.surface,
      scroller: r.scroller,
      scrolled: r.wheel?.scrolled ?? 0,
      verdict: mine.some((f) => f.verdict === 'violation')
        ? 'violation'
        : mine.length
          ? 'expected-main'
          : 'compositor',
      counts: {
        violation: mine.filter((f) => f.verdict === 'violation').length,
        expected: mine.filter((f) => f.verdict === 'expected-main').length
      },
      expected: mine
        .filter((f) => f.verdict === 'expected-main')
        .map((f) => `${f.kind} ${f.reason}`),
      // Informational (D-022 keeps hover on): paint frames in the hover-on pass.
      hoverPaintFrames: r.hover?.paintFrames ?? null
    }
  })
  const violations = [...findings.filter((f) => f.verdict === 'violation'), ...stale]
  return { surfaces, findings, stale, violations, pass: violations.length === 0 }
}
