import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EDGE_LEVELS, EDGE_SHARE, judgeColors } from './check-scroll-surface-colors.mjs'

const box = (differ, maxDiff, total = 100000) => ({
  surface: 's',
  theme: 'light',
  differ,
  maxDiff,
  total
})

test('identical and edge-antialiasing-only boxes pass', () => {
  assert.equal(judgeColors([box(0, 0), box(55, 6)]).pass, true)
})

test('a wrong surface colour (large area) fails even when the level difference is small', () => {
  assert.equal(judgeColors([box(40000, 5)]).pass, false)
  assert.equal(judgeColors([box(100000 * EDGE_SHARE + 1, 2)]).pass, false)
})

test('any pixel beyond the level limit fails', () => {
  assert.equal(judgeColors([box(3, EDGE_LEVELS + 1)]).pass, false)
})

test('no boxes at all is not a pass', () => {
  assert.equal(judgeColors([]).pass, false)
})

test('AC16′ boundaries are the decided values: 0.1% of the box and 8 levels (verify 4 D-16)', () => {
  // Literal values on purpose — the exported constants must not move the boundary with them.
  assert.equal(judgeColors([box(100, 8, 100000)]).pass, true)
  assert.equal(judgeColors([box(101, 2, 100000)]).pass, false)
  assert.equal(judgeColors([box(3, 9, 100000)]).pass, false)
})
