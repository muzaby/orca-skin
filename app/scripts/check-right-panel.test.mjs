import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  pairedBounds,
  layerOffset,
  firstVisibleParagraph,
  readingDelta,
  observeLongFrames,
  frameRecords,
  budgetFrames,
  canaryAttributed
} from './right-panel/observations.mts'
import {
  passesRightPanel,
  passesFrameCanary,
  judgeFor,
  main,
  requiredMeasurements
} from './check-right-panel.mjs'

// 0335 EP-14′: the two forced canary tasks attributed to probe.js.
const canaryScript = (invoker) => ({
  invoker,
  duration: 120,
  forcedLayout: 0,
  sourceURL: 'http://127.0.0.1:1/probe.js',
  sourceFunctionName: ''
})
const canaryOk = [
  {
    start: 1,
    duration: 130,
    styleAndLayoutStart: 2,
    scripts: [canaryScript('FrameRequestCallback')]
  },
  {
    start: 9,
    duration: 125,
    styleAndLayoutStart: 10,
    scripts: [canaryScript('TimerHandler:setTimeout')]
  }
]
const complete = [false, true].flatMap((reduced) =>
  requiredMeasurements.map((name) => ({
    name,
    reduced,
    ok: true,
    ...(name === 'long-task-observation' ? { longAnimationFrame: [] } : {}),
    ...(name === 'frame-canary' ? { longAnimationFrame: canaryOk } : {})
  }))
)

test('requires every measurement in both motion modes', () => {
  assert.equal(new Set(requiredMeasurements).size, requiredMeasurements.length)
  assert.equal(passesRightPanel({ records: complete }), true)
  for (const reduced of [false, true]) {
    for (const name of requiredMeasurements) {
      const missing = complete.filter((row) => row.reduced !== reduced || row.name !== name)
      assert.equal(passesRightPanel({ records: missing }), false, name)
    }
  }
})

test('propagates budget, measurement and browser failures', () => {
  const failedBudget = complete.map((row) => ({ ...row, ok: row.name !== 'long-task-observation' }))
  assert.equal(passesRightPanel({ records: failedBudget }), false)
  assert.equal(
    passesRightPanel({ records: [...complete, { ok: false, error: 'Detached frame' }] }),
    false
  )
  assert.equal(passesRightPanel({ records: complete, error: 'Timed out' }), false)
  assert.equal(passesRightPanel({ records: [] }), false)
})

// 0335 EP-14 (ΔV10): the long-task row must carry the frame attribution the probe records.
test('the long-task row names the scripts of each long animation frame', () => {
  const withFrames = (frames) =>
    complete.map((row) =>
      row.name === 'long-task-observation' ? { ...row, longAnimationFrame: frames } : row
    )
  const script = {
    sourceURL: 'app.js',
    sourceFunctionName: 'render',
    invoker: 'FrameRequestCallback'
  }
  assert.equal(passesRightPanel({ records: withFrames([{ scripts: [script] }]) }), true)
  assert.equal(passesRightPanel({ records: withFrames([{ scripts: [] }]) }), true)
  assert.equal(passesRightPanel({ records: withFrames(undefined) }), false)
  assert.equal(passesRightPanel({ records: withFrames([{}]) }), false)
  // Observed long tasks need attributed frames: none, or frames that name no script, fail.
  const withTasks = (frames) =>
    withFrames(frames).map((row) =>
      row.name === 'long-task-observation' ? { ...row, durations: [62] } : row
    )
  assert.equal(passesRightPanel({ records: withTasks([{ scripts: [script] }]) }), true)
  assert.equal(passesRightPanel({ records: withTasks([]) }), false)
  assert.equal(passesRightPanel({ records: withTasks([{ scripts: [] }]) }), false)
  for (const key of ['sourceURL', 'sourceFunctionName', 'invoker']) {
    const rest = Object.fromEntries(Object.entries(script).filter(([name]) => name !== key))
    assert.equal(passesRightPanel({ records: withFrames([{ scripts: [rest] }]) }), false, key)
  }
})

test('width and depth samplers preserve the same-frame bounds and detect independent panel movement', () => {
  const box = (left, width) => ({
    getBoundingClientRect: () => ({ left, x: left, width, right: left + width })
  })
  const host = box(15, 1200)
  const pane = box(15, 800)
  const panel = box(815, 400)
  assert.deepEqual(pairedBounds(pane, panel, host), { width: 400, seam: 0, hostError: 0 })
  assert.equal(pairedBounds(pane, box(818, 397), host).seam, 3)
  // Moving both outer edges together preserves the seam and must still fail the host check.
  assert.deepEqual(pairedBounds(box(30, 800), box(830, 400), host), {
    width: 400,
    seam: 0,
    hostError: 15
  })
  for (const x of [-32, 0, 260]) {
    assert.equal(layerOffset({ ...box(815 + x, 400), parentElement: panel }), x)
  }
  assert.equal(layerOffset(null), 0)
})

test('reading keeps the original first visible paragraph, block and exact text after reflow', () => {
  const scanned = []
  const top = 30
  const height = 180
  const p = (key, textContent, y) => ({
    textContent,
    closest: () => ({ getAttribute: () => key }),
    getBoundingClientRect: () => {
      scanned.push(key)
      return { top: y }
    }
  })
  let paragraphs = [
    p('above', 'earlier', top - 1),
    p('empty', '  ', top),
    p('first', 'word and punctuation.', top + 12),
    p('later', 'word and punctuation.', top + 24)
  ]
  const scroller = {
    clientHeight: height,
    getBoundingClientRect: () => ({ top }),
    querySelectorAll: () => paragraphs
  }
  const original = paragraphs.filter((item) => {
    const y = item.getBoundingClientRect().top - top
    return y >= 0 && y < height - 20 && !!item.textContent.trim()
  })[0]
  scanned.length = 0
  const anchor = firstVisibleParagraph(scroller)
  assert.deepEqual(anchor, { key: 'first', text: original.textContent, top: top + 12 })
  assert.deepEqual(scanned, ['above', 'empty', 'first'])
  // Replacement nodes can share either the text or the block key. Both must match.
  paragraphs = [
    p('later', original.textContent, top),
    p('first', 'different', top),
    p('first', original.textContent, top + 13)
  ]
  assert.equal(readingDelta(scroller, anchor), 1)
  paragraphs[2] = p('first', original.textContent, top + 18)
  assert.equal(readingDelta(scroller, anchor), 6)
  paragraphs.pop()
  assert.equal(readingDelta(scroller, anchor), null)
  paragraphs = [p('edge', 'outside the margin', top + height - 20)]
  assert.equal(firstVisibleParagraph(scroller), null)
})

// 0335 EP-14′ (ΔV11) P1: one long-animation-frame observer when supported; take() = callback
// entries, then takeRecords(), converted.
const entry = (startTime, scripts = []) => ({
  startTime,
  duration: startTime + 1,
  styleAndLayoutStart: startTime + 2,
  scripts
})
function fakeObserver(supported, pending = []) {
  const calls = { created: 0, observe: [], disconnect: 0 }
  class Fake {
    static supportedEntryTypes = supported
    constructor(callback) {
      calls.created++
      calls.callback = callback
    }
    observe(options) {
      calls.observe.push(options)
    }
    takeRecords() {
      return pending.splice(0)
    }
    disconnect() {
      calls.disconnect++
    }
  }
  return { Fake, calls }
}
test('P1 observeLongFrames registers once when supported and merges callback then queued entries', () => {
  const { Fake, calls } = fakeObserver(['longtask', 'long-animation-frame'], [entry(20)])
  const frames = observeLongFrames(Fake)
  assert.equal(calls.created, 1)
  assert.deepEqual(calls.observe, [{ type: 'long-animation-frame', buffered: false }])
  calls.callback({ getEntries: () => [entry(10)] })
  assert.deepEqual(
    frames.take().map((f) => f.start),
    [10, 20]
  )
  frames.disconnect()
  assert.equal(calls.disconnect, 1)
})
// 0335 EP-14″ P1′: take() keeps what takeRecords() drained — a later take() still returns it, in
// arrival order (callback, then drained), with later callback entries after it.
test('P1′ take keeps drained entries across calls', () => {
  const { Fake, calls } = fakeObserver(['long-animation-frame'], [entry(20)])
  const frames = observeLongFrames(Fake)
  calls.callback({ getEntries: () => [entry(10)] })
  const starts = () => frames.take().map((f) => f.start)
  assert.deepEqual(starts(), [10, 20])
  assert.deepEqual(starts(), [10, 20])
  calls.callback({ getEntries: () => [entry(30)] })
  assert.deepEqual(starts(), [10, 20, 30])
})
test('P1 observeLongFrames creates nothing when the entry type is unsupported', () => {
  const { Fake, calls } = fakeObserver(['longtask'], [entry(20)])
  const frames = observeLongFrames(Fake)
  assert.equal(calls.created, 0)
  assert.deepEqual(frames.take(), [])
})

// P2: every field comes from its own source (distinct values, so a swap or a drop shows).
test('P2 frameRecords maps the eight fields from their sources', () => {
  const scripts = [
    {
      invoker: 'inv-a',
      duration: 31,
      forcedStyleAndLayoutDuration: 32,
      sourceURL: 'url-a',
      sourceFunctionName: 'fn-a'
    },
    {
      invoker: 'inv-b',
      duration: 41,
      forcedStyleAndLayoutDuration: 42,
      sourceURL: 'url-b',
      sourceFunctionName: 'fn-b'
    }
  ]
  assert.deepEqual(frameRecords([entry(5, scripts), entry(7)]), [
    {
      start: 5,
      duration: 6,
      styleAndLayoutStart: 7,
      scripts: [
        {
          invoker: 'inv-a',
          duration: 31,
          forcedLayout: 32,
          sourceURL: 'url-a',
          sourceFunctionName: 'fn-a'
        },
        {
          invoker: 'inv-b',
          duration: 41,
          forcedLayout: 42,
          sourceURL: 'url-b',
          sourceFunctionName: 'fn-b'
        }
      ]
    },
    { start: 7, duration: 8, styleAndLayoutStart: 9, scripts: [] }
  ])
})

// P5: both forced tasks, attributed to probe.js, at least 100ms each.
const script = (invoker, sourceURL = 'http://127.0.0.1:1/probe.js', duration = 120) => ({
  invoker,
  duration,
  forcedLayout: 0,
  sourceURL,
  sourceFunctionName: ''
})
const canaryFrames = (timer, raf) => [
  { start: 1, duration: 130, styleAndLayoutStart: 2, scripts: [raf] },
  { start: 9, duration: 125, styleAndLayoutStart: 10, scripts: [timer] }
]
test('P5 canaryAttributed needs a setTimeout and a rAF script from probe.js, each at least 100ms', () => {
  const timer = script('TimerHandler:setTimeout')
  const raf = script('FrameRequestCallback')
  assert.equal(canaryAttributed(canaryFrames(timer, raf)), true)
  assert.equal(canaryAttributed(canaryFrames(script('FrameRequestCallback'), raf)), false)
  assert.equal(canaryAttributed(canaryFrames(timer, script('TimerHandler:setTimeout'))), false)
  assert.equal(canaryAttributed(canaryFrames(script('TimerHandler:setTimeout', ''), raf)), false)
  assert.equal(
    canaryAttributed(
      canaryFrames(timer, script('FrameRequestCallback', 'http://127.0.0.1:1/other.js'))
    ),
    false
  )
  assert.equal(
    canaryAttributed(canaryFrames(script('TimerHandler:setTimeout', undefined, 99), raf)),
    false
  )
  assert.equal(
    canaryAttributed(canaryFrames(script('TimerHandler:setTimeout', undefined, 100), raf)),
    true
  )
})

// P6: both modes, recomputed attribution, the budget row's frames, and canary after the budget row.
// P3: the budget row carries the budget observer's frames and the time it was made.
test('P3 budgetFrames takes the observer frames and the capture time', () => {
  const frames = [{ start: 3, duration: 61, styleAndLayoutStart: 4, scripts: [] }]
  assert.deepEqual(
    budgetFrames({ take: () => frames }, () => 42),
    {
      longAnimationFrame: frames,
      capturedAt: 42
    }
  )
})

test('P6 passesFrameCanary and judgeFor', () => {
  assert.ok(requiredMeasurements.includes('frame-canary'))
  const good = canaryFrames(script('TimerHandler:setTimeout'), script('FrameRequestCallback'))
  const rows = (reduced, over = {}) => [
    {
      name: 'long-task-observation',
      reduced,
      ok: false,
      longAnimationFrame: [],
      capturedAt: 100,
      ...over.budget
    },
    {
      name: 'frame-canary',
      reduced,
      ok: true,
      startedAt: 200,
      longAnimationFrame: good,
      ...over.canary
    }
  ]
  const result = (a, b = rows(true)) => ({ records: [...a, ...b] })
  assert.equal(passesFrameCanary(result(rows(false))), true)
  assert.equal(passesFrameCanary(result(rows(false).slice(0, 1))), false)
  assert.equal(passesFrameCanary(result(rows(false), rows(true).slice(0, 1))), false)
  assert.equal(
    passesFrameCanary(result(rows(false, { canary: { ok: true, longAnimationFrame: [] } }))),
    false
  )
  assert.equal(
    passesFrameCanary(result(rows(false, { budget: { longAnimationFrame: undefined } }))),
    false
  )
  assert.equal(passesFrameCanary(result(rows(false, { canary: { startedAt: 50 } }))), false)
  // The full verdict also judges the canary by its frames: the probe's `ok: true` does not pass it.
  const withCanary = (frames) =>
    complete.map((row) =>
      row.name === 'frame-canary' ? { ...row, ok: true, longAnimationFrame: frames } : row
    )
  assert.equal(passesRightPanel({ records: withCanary(canaryOk) }), true)
  assert.equal(passesRightPanel({ records: withCanary([]) }), false)
  assert.equal(passesRightPanel({ records: withCanary(undefined) }), false)
  assert.equal(judgeFor(['--frame-canary']), passesFrameCanary)
  assert.equal(judgeFor([]), passesRightPanel)
})

// P6: main's exit follows the judge the arguments pick — a passing canary with a failing budget.
test('P6 main exits by the judge its arguments select', async (t) => {
  t.mock.method(console, 'log', () => {})
  const good = canaryFrames(script('TimerHandler:setTimeout'), script('FrameRequestCallback'))
  const records = [false, true].flatMap((reduced) => [
    { name: 'long-task-observation', reduced, ok: false, longAnimationFrame: [], capturedAt: 1 },
    { name: 'frame-canary', reduced, ok: true, startedAt: 2, longAnimationFrame: good }
  ])
  const run = async () => ({ records })
  assert.equal(await main(['--frame-canary'], run), 0)
  assert.equal(await main([], run), 1)
})
