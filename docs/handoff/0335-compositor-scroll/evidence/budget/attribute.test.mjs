// Run: node --test docs/handoff/0335-compositor-scroll/evidence/budget/attribute.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { attribute, attributionRate, ownerOf } from './attribute.mjs'

const frame = (over) => ({ start: 0, duration: 80, styleAndLayoutStart: 70, scripts: [], ...over })
const task = { source: 's', start: 10, duration: 60 }

test('owner is the longest script of the overlapping frame (file · function)', () => {
  const f = frame({
    scripts: [
      { duration: 5, sourceURL: 'x/a.js', sourceFunctionName: 'tiny', invoker: 'i' },
      { duration: 40, sourceURL: 'http://h/assets/index.js?v=1', sourceFunctionName: 'commitRoot', invoker: 'i' }
    ]
  })
  assert.equal(ownerOf(task, [f]).owner, 'index.js · commitRoot')
})

test('no script → rendering when style/layout dominates, otherwise 미분해 with a reason', () => {
  assert.equal(ownerOf(task, [frame({ styleAndLayoutStart: 10 })]).owner, '렌더링 · 스타일·레이아웃')
  assert.match(ownerOf(task, [frame({ styleAndLayoutStart: 75 })]).reason, /^미분해/)
  assert.match(ownerOf(task, [frame({ start: 500 })]).reason, /겹치는 long animation frame 없음/)
})

test('VP-13: deleting one attribution row makes the rate < 1', () => {
  const tasks = [
    { ...task, frames: [frame({ styleAndLayoutStart: 10 })] },
    { ...task, start: 200, frames: [] }
  ]
  const { rows, rate } = attribute(tasks)
  assert.equal(rate, 1)
  assert.equal(attributionRate(tasks, rows.slice(1)), 0.5)
  // A row without an owner and without a reason is not an attribution.
  const blank = rows.map((r, i) => (i ? r : { ...r, owner: null, reason: null }))
  assert.equal(attributionRate(tasks, blank), 0.5)
})
