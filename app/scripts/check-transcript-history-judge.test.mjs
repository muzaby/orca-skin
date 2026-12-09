import assert from 'node:assert/strict'
import test from 'node:test'
import { passes } from './transcript-history/judge.mjs'

// 0335 ΔV6 (verify 5 D-25): the history judgement terms take failing inputs here.
// - `prevented`: every wheel is passive (D-001) — one prevented wheel fails.
// - `inertia`·`followup` read the line (R-02′): the join frame holds it (≤1px), consecutive frame
//   samples move it at most one wheel step + 1px, and its total movement equals the wheel input
//   after the join within one step + 1px.
// - `expired`·`reverse`: the pre-wheel position is the last frame sample before the wheel, not the
//   wheel event's own `scrollTop` (a passive wheel may already be applied).

const wheel = (over) => ({
  trusted: true,
  prevented: false,
  delta: -100,
  timestamp: 0,
  at: 0,
  ...over
})
const sample = (top, over = {}) => ({ part: 'p', text: 'line', top, ...over })

function followup(over = {}) {
  const before = sample(50, { scrollTop: 0, headerHeight: 20, hit: { text: 'line' } })
  return {
    screen: 'claude-code',
    scenario: 'followup',
    requests: 1,
    start: { headerHeight: 20, scrollTop: 0 },
    before,
    after: sample(150, { headerHeight: 20, state: 'end', scrollTop: 0 }),
    commitAt: 100,
    wheels: [wheel({ timestamp: 0, at: 0 }), wheel({ timestamp: 100, at: 140 })],
    layouts: [sample(50), sample(100), sample(150)],
    writes: [{ event: 'open' }, { event: 'write', correcting: true, owner: 'anchor' }],
    ...over
  }
}

test('a followup record that scrolls with the joined page passes', () => {
  assert.equal(passes(followup()), true)
})

test('prevented: one cancelled wheel fails', () => {
  const r = followup()
  r.wheels[0] = wheel({ prevented: true })
  assert.equal(passes(r), false)
})

test('join frame: ≤1px passes, more fails', () => {
  const at = (top) => followup({ layouts: [sample(top), sample(100), sample(150)] })
  assert.equal(passes(at(51)), true)
  assert.equal(passes(at(51.5)), false)
})

test('frame-to-frame movement: one step + 1px passes, more fails', () => {
  // Later wheels: one of |100| → step 100. The total stays within its own bound in both inputs.
  const at = (last) =>
    followup({
      layouts: [sample(50), sample(50), sample(last)],
      after: sample(last, { headerHeight: 20, state: 'end', scrollTop: 0 })
    })
  assert.equal(passes(at(151)), true)
  assert.equal(passes(at(152)), false)
})

test('total movement: wheel input ± (step + 1px) passes, more fails', () => {
  const at = (top) =>
    followup({ after: sample(top, { headerHeight: 20, state: 'end', scrollTop: 0 }) })
  // expected = 100 (one later wheel of −100); bound = step 100 + 1.
  assert.equal(passes(at(50 + 100 + 101)), true)
  assert.equal(passes(at(50 + 100 + 102)), false)
})

test('inertia and followup are judged by the line, not by the still-line rule', () => {
  // The line moves 100px with the scroll — the generic "every sample within 1px" rule would fail.
  const r = followup({ scenario: 'inertia' })
  r.wheels = [
    ...Array.from({ length: 29 }, (_, i) => wheel({ timestamp: i, at: i })),
    wheel({ timestamp: 29, at: 140 })
  ]
  assert.equal(passes(r), true)
})

function settled(scenario, delta, afterTop) {
  // The wheel event reports a scrollTop the passive scroll already applied (prior + delta).
  return followup({
    scenario,
    commitAt: 0,
    wheels: [
      wheel({ timestamp: 0, at: 0 }),
      wheel({ timestamp: 400, at: 500, delta, scrollTop: 300 + delta })
    ],
    layouts: [sample(50, { time: 100, scrollTop: 120 }), sample(50, { time: 450, scrollTop: 300 })],
    after: sample(50, { headerHeight: 20, state: 'end', scrollTop: afterTop })
  })
}

test('expired: the pre-wheel position is the last frame sample, not the event scrollTop', () => {
  assert.equal(passes(settled('expired', -40, 260)), true)
  assert.equal(passes(settled('expired', -40, 262)), false)
  // An expired wheel comes ≥200ms after the first one; a quicker one is a followup.
  const quick = settled('expired', -40, 260)
  quick.wheels[1].timestamp = 199
  assert.equal(passes(quick), false)
})

test('reverse: needs a downward second wheel and the same pre-wheel sample rule', () => {
  assert.equal(passes(settled('reverse', 40, 340)), true)
  assert.equal(passes(settled('reverse', 40, 342)), false)
  assert.equal(passes(settled('reverse', -40, 260)), false)
})
