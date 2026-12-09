import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  COLOR_SURFACES,
  EDGE_LEVELS,
  EDGE_SHARE,
  MIN_BOXES,
  judgeColors
} from './check-scroll-surface-colors.mjs'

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

// 0335 ΔV10 AC18′ ② (verify 5 D-27): a surface that mounts fewer opaque scroll boxes than its floor
// fails, per theme; a measured surface with no record at all fails too.
const at = (surface, theme, n) =>
  Array.from({ length: n }, () => ({ surface, theme, differ: 0, maxDiff: 0, total: 100000 }))
test('AC18′ floor: the floor passes, one box short fails, in either theme', () => {
  const floor = { a: 2, b: 1 }
  const full = [
    ...at('a', 'light', 2),
    ...at('a', 'dark', 2),
    ...at('b', 'light', 1),
    ...at('b', 'dark', 1)
  ]
  assert.equal(judgeColors(full, floor).pass, true)
  const shortDark = [
    ...at('a', 'light', 2),
    ...at('a', 'dark', 1),
    ...at('b', 'light', 1),
    ...at('b', 'dark', 1)
  ]
  const verdict = judgeColors(shortDark, floor)
  assert.equal(verdict.pass, false)
  assert.deepEqual(verdict.short, [{ surface: 'a', theme: 'dark', boxes: 1, min: 2 }])
  const missing = [...at('a', 'light', 2), ...at('a', 'dark', 2)]
  assert.deepEqual(
    judgeColors(missing, floor).short.map((f) => f.surface + '/' + f.theme),
    ['b/light', 'b/dark']
  )
})

test('AC18′ floor table: the decided values, one entry per measured surface, no duplicates', () => {
  // Literal values on purpose — measured at 0335 ΔV10 (2026-12-01), sum 31 per theme.
  assert.deepEqual(MIN_BOXES, {
    'claude-code': 3,
    'claude-work': 2,
    'opencode-code': 2,
    nav: 1,
    allSessions: 1,
    projects: 1,
    artifacts: 1,
    installLog: 0,
    gitInline: 2,
    gitSplit: 2,
    artifactCode: 1,
    artifactMarkdown: 1,
    plan: 1,
    composer: 1,
    settings: 1,
    settingsRail: 1,
    chatTile: 1,
    'chatTile-plan': 2,
    'chatTile-subagent': 1,
    'chatTile-task': 2,
    'chatTile-diff': 2,
    'chatTile-process': 1,
    'chatTile-source': 1
  })
  assert.equal(new Set(COLOR_SURFACES).size, COLOR_SURFACES.length)
  assert.deepEqual([...COLOR_SURFACES].sort(), Object.keys(MIN_BOXES).sort())
})
