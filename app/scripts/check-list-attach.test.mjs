import { test } from 'node:test'
import assert from 'node:assert/strict'
import { judgeList, LIMIT, LIST_SURFACES, PAGE } from './check-list-attach.mjs'

const rec = (over = {}) => ({
  surface: 'list-projects-1200',
  rows: 1200,
  attached: { firstRows: 30, progressive: 500, longTasks: [], longTaskAt: [] },
  rowMutations: 0,
  pages: [1000, 1200],
  edgeLoads: 2,
  final: { progressive: 1200, edge: 'end', longTasks: [], longTaskAt: [] },
  themeLongTasks: [],
  ...over
})

test('limit and page size come from their SSOTs; every kind at 300 · 1,200 · limit+1', () => {
  assert.equal(LIMIT, 2000)
  assert.equal(PAGE, 500)
  assert.equal(LIST_SURFACES.length, 18)
  assert.ok(LIST_SURFACES.includes(`list-pinned-${LIMIT + 1}`))
})

test('a paged list that loads page by page to the end passes; each AC17′ clause can fail it', () => {
  assert.equal(judgeList(rec()).ok, true)
  const failing = {
    mounted: rec({ error: 'boom' }),
    firstFrameRows: rec({ attached: { ...rec().attached, firstRows: 0 } }),
    noLongTask: rec({ final: { ...rec().final, longTasks: [51] } }),
    firstPage: rec({ attached: { ...rec().attached, progressive: 1200 } }),
    noRowMountOnWheel: rec({ rowMutations: 1 }),
    edgeLoadsPerPage: rec({ edgeLoads: 0 }),
    allAttached: rec({ final: { ...rec().final, edge: 'ready' } })
  }
  for (const [check, r] of Object.entries(failing)) {
    const v = judgeList(r)
    assert.equal(v.ok, false, check)
    assert.equal(v.checks[check], false, check)
  }
  // Long tasks of the first page count too.
  assert.equal(judgeList(rec({ attached: { ...rec().attached, longTasks: [60] } })).ok, false)
})

test('a list paged by another size fails — 500 is the decided page, not read from the code (0335 ΔV9 AC17″ ⑧)', () => {
  const drift = rec({ attached: { ...rec().attached, progressive: 400 }, pages: [800, 1200] })
  assert.equal(judgeList(drift).checks.firstPage, false)
  assert.equal(judgeList(drift).ok, false)
})

test('one page: no edge load, all rows at once', () => {
  const one = rec({
    surface: 'list-projects-300',
    rows: 300,
    attached: { ...rec().attached, progressive: 300 },
    pages: [],
    edgeLoads: 0,
    final: { ...rec().final, progressive: 300 }
  })
  assert.equal(judgeList(one).ok, true)
})

test('theme-switch long tasks are information only (D-028)', () => {
  assert.equal(judgeList(rec({ themeLongTasks: [900] })).ok, true)
})

test('past the limit the list must be the virtual window; row mounts on wheel are allowed', () => {
  const virtual = rec({
    surface: 'list-projects-2001',
    rows: LIMIT + 1,
    attached: { firstRows: 28, progressive: null, longTasks: [], longTaskAt: [] },
    rowMutations: 20,
    final: { progressive: null, edge: 'end', longTasks: [], longTaskAt: [] }
  })
  assert.equal(judgeList(virtual).ok, true)
  assert.equal(
    judgeList({ ...virtual, attached: { ...virtual.attached, progressive: 2001 } }).ok,
    false
  )
})
