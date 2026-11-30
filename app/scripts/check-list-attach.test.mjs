import { test } from 'node:test'
import assert from 'node:assert/strict'
import { judgeList, LIMIT, LIST_SURFACES } from './check-list-attach.mjs'

const rec = (over = {}) => ({
  surface: 'list-projects-300',
  rows: 300,
  attached: { firstRows: 30, progressive: 300, longTasks: [], longTaskAt: [] },
  rowMutations: 0,
  themeLongTasks: [],
  ...over
})

test('limit comes from limits.ts and every list kind is measured at 300 · limit · limit+1', () => {
  assert.equal(LIMIT, 2000)
  assert.equal(LIST_SURFACES.length, 18)
  assert.ok(LIST_SURFACES.includes(`list-pinned-${LIMIT + 1}`))
})

test('a finished progressive list passes; each AC17 clause can fail it', () => {
  assert.equal(judgeList(rec()).ok, true)
  const failing = {
    firstFrameRows: rec({ attached: { ...rec().attached, firstRows: 0 } }),
    noLongTask: rec({ attached: { ...rec().attached, longTasks: [51] } }),
    allAttached: rec({ attached: { ...rec().attached, progressive: 299 } }),
    noRowMountOnWheel: rec({ rowMutations: 1 }),
    mounted: rec({ error: 'boom' })
  }
  for (const [check, r] of Object.entries(failing)) {
    const v = judgeList(r)
    assert.equal(v.ok, false, check)
    assert.equal(v.checks[check], false, check)
  }
})

test('theme-switch long tasks are information only (D-024)', () => {
  assert.equal(judgeList(rec({ themeLongTasks: [900] })).ok, true)
})

test('past the limit the list must be the virtual window, and row mounts on wheel are allowed', () => {
  const virtual = rec({
    surface: 'list-projects-2001',
    rows: LIMIT + 1,
    attached: { firstRows: 28, progressive: null, longTasks: [], longTaskAt: [] },
    rowMutations: 20
  })
  assert.equal(judgeList(virtual).ok, true)
  assert.equal(
    judgeList({ ...virtual, attached: { ...virtual.attached, progressive: 2001 } }).ok,
    false
  )
})
