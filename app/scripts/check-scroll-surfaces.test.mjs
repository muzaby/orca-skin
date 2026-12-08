import { test } from 'node:test'
import assert from 'node:assert/strict'
import { judgeSurfaces, rasterLimit } from './scroll-surfaces/judge.mjs'
import { coverageErrors } from './check-scroll-surfaces.mjs'

const frame = (over = {}) => ({ rows: false, hover: false, nodes: [], ...over })
const record = (surface, { wheel = {}, ...over } = {}) => ({
  surface,
  scroller: 'div.box',
  scrollRects: [],
  forced: [],
  idlePaint: 0,
  ...over,
  wheel: {
    paint: [],
    layout: [],
    raster: 0,
    rasterOutsideRows: 0,
    steps: 24,
    scrolled: 100,
    frames: 56,
    ...wheel
  }
})
const control = (wheel = {}) =>
  record('control', { wheel: { paint: [frame(), frame()], ...wheel } })
const kinds = (verdict, surface) =>
  verdict.findings.filter((f) => f.surface === surface).map((f) => `${f.kind}:${f.verdict}`)

test('clean surface is compositor', () => {
  const v = judgeSurfaces([control(), record('a')], [])
  assert.equal(v.pass, true)
  assert.equal(v.surfaces.find((s) => s.surface === 'a').verdict, 'compositor')
})

test('K1 scroll rect and K2 forced layer are violations unless registered', () => {
  const r = record('a', {
    scrollRects: [{ type: 'RepaintsOnScroll', owner: 'div.box' }],
    forced: [{ reasons: ['WillChangeTransform'], owner: 'div.x' }]
  })
  const v = judgeSurfaces([control(), r], [])
  assert.deepEqual(kinds(v, 'a'), ['K1:violation', 'K2:violation'])
  const ok = judgeSurfaces(
    [control(), r],
    [
      { surface: 'a', kind: 'K1', match: 'RepaintsOnScroll', reason: 'r1' },
      { surface: 'a', kind: 'K2', match: 'div.x', reason: 'r2' }
    ]
  )
  assert.equal(ok.pass, true)
  assert.equal(ok.surfaces[1].verdict, 'expected-main')
})

test('K3 row mount and hover frames are attributed automatically', () => {
  const r = record('a', { wheel: { paint: [frame({ rows: true }), frame({ hover: true })] } })
  const v = judgeSurfaces([control(), r], [])
  assert.equal(v.pass, true)
  assert.deepEqual(
    v.findings.filter((f) => f.surface === 'a').map((f) => f.reason),
    ['row mount', 'hover change']
  )
  // 0335 verify 4 D-15: hover frames are not counted against the control floor (2), even when
  // there are more of them than the floor.
  const hovers = record('a', {
    wheel: { paint: [frame({ hover: true }), frame({ hover: true }), frame({ hover: true })] }
  })
  assert.equal(judgeSurfaces([control(), hovers], []).pass, true)
})

test('K3 unattributed frames up to the control floor pass; above it is a violation naming nodes', () => {
  const at = record('a', { wheel: { paint: [frame(), frame()] } })
  assert.equal(judgeSurfaces([control(), at], []).pass, true)
  const above = record('a', { wheel: { paint: [frame(), frame(), frame({ nodes: ['div.row'] })] } })
  const v = judgeSurfaces([control(), above], [])
  assert.equal(v.pass, false)
  assert.match(v.violations[0].owner, /div\.row/)
  assert.match(v.violations[0].detail, /paint frames 3 > control 2/)
})

test('K3 layout frames use their own floor', () => {
  const r = record('a', { wheel: { layout: [frame()] } })
  assert.equal(judgeSurfaces([control(), r], []).pass, false)
})

test('K4 raster outside row mounts above control × 3 + 5 is a violation', () => {
  const base = control({ rasterOutsideRows: 24 }) // 1/step → limit 8
  assert.equal(rasterLimit(1), 8)
  const at = record('a', { wheel: { rasterOutsideRows: 8 * 24, raster: 999 * 24 } })
  assert.equal(judgeSurfaces([base, at], []).pass, true)
  const above = record('a', { wheel: { rasterOutsideRows: 9 * 24 } })
  assert.deepEqual(kinds(judgeSurfaces([base, above], []), 'a'), ['K4:violation'])
})

test('K5 idle paint is a violation naming the nodes', () => {
  const v = judgeSurfaces([control(), record('a', { idlePaint: 3, idleNodes: ['span.dot'] })], [])
  assert.equal(v.pass, false)
  assert.equal(v.violations[0].owner, 'span.dot')
  // 0335 verify 4 D-15: the compositor condition is 0 — a single idle paint is already a violation.
  assert.equal(judgeSurfaces([control(), record('a', { idlePaint: 1 })], []).pass, false)
  assert.equal(judgeSurfaces([control(), record('a', { idlePaint: 0 })], []).pass, true)
})

test('registry: match must hit surface, kind and text; unused entries are stale violations', () => {
  const r = record('a', { scrollRects: [{ type: 'WheelEventHandler', owner: 'textarea' }] })
  const wrongKind = judgeSurfaces(
    [control(), r],
    [{ surface: 'a', kind: 'K2', match: 'textarea', reason: 'x' }]
  )
  assert.equal(wrongKind.pass, false)
  assert.equal(wrongKind.stale.length, 1)
  const wrongSurface = judgeSurfaces(
    [control(), r],
    [{ surface: 'b', kind: 'K1', match: 'textarea', reason: 'x' }]
  )
  assert.equal(wrongSurface.violations.length, 2)
  // 0335 verify 4 D-15: same surface and kind, but the text does not contain `match`.
  const wrongText = judgeSurfaces(
    [control(), r],
    [{ surface: 'a', kind: 'K1', match: 'not-in-finding', reason: 'x' }]
  )
  assert.equal(wrongText.pass, false)
  assert.deepEqual(kinds(wrongText, 'a'), ['K1:violation'])
  assert.equal(wrongText.stale.length, 1)
  const stale = judgeSurfaces(
    [control(), record('a')],
    [{ surface: 'a', kind: 'K1', match: 'x', reason: 'y' }]
  )
  assert.equal(stale.pass, false)
  assert.equal(stale.violations[0].detail, 'stale expected-main entry')
})

test('coverage: missing record, scroller or movement is a run failure; idle-only surfaces need no scroller', () => {
  const records = [
    record('a'),
    record('b', { scroller: null }),
    record('c', { wheel: { scrolled: 0 } }),
    { surface: 'beacon', scroller: null, wheel: { scrolled: 0 }, idlePaint: 0 }
  ]
  assert.deepEqual(coverageErrors(records, ['a', 'b', 'c', 'd', 'beacon']), [
    'b: no scroller found',
    'c: wheel did not scroll',
    'd: no record'
  ])
})

test('K2 allows only the EP-3 set: unknown or forcing reasons are red (VP-30)', () => {
  const ok = record('a', {
    forced: [{ reasons: ['OverflowScrolling', 'StickyPosition', 'Squashing'], owner: 'x' }]
  })
  assert.equal(judgeSurfaces([control(), ok], []).pass, true)
  const unknown = record('a', { forced: [{ reasons: ['SomethingNew'], owner: 'x' }] })
  assert.deepEqual(kinds(judgeSurfaces([control(), unknown], []), 'a'), ['K2:violation'])
  const forcing = record('a', { forced: [{ reasons: ['WillChangeTransform'], owner: 'x' }] })
  assert.deepEqual(kinds(judgeSurfaces([control(), forcing], []), 'a'), ['K2:violation'])
})

test('an empty wheel trace is red, not a silent pass (VP-30)', () => {
  const empty = record('a', { wheel: { frames: 0 } })
  assert.equal(judgeSurfaces([control(), empty], []).pass, false)
})

test('registry surface patterns ending in * cover a family', () => {
  const r = (s) =>
    record(s, {
      scrollRects: [{ type: 'TouchEventHandler', owner: 'div', at: 'handle {touch-action:none}' }]
    })
  const v = judgeSurfaces(
    [control(), r('chatTile-plan'), r('chatTile-diff')],
    [{ surface: 'chatTile-*', kind: 'K1', match: 'handle', reason: 'drag handle' }]
  )
  assert.equal(v.pass, true)
  const other = judgeSurfaces(
    [control(), r('nav')],
    [{ surface: 'chatTile-*', kind: 'K1', match: 'handle', reason: 'x' }]
  )
  assert.equal(other.pass, false)
})
