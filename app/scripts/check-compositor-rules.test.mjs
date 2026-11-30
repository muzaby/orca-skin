import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkCss, checkSource, judge } from './check-compositor-rules.mjs'

const rules = (found) => found.map((f) => f.rule)

test('R1 passive wheel/touch listeners pass; non-passive, variable options and JSX props are red', () => {
  assert.deepEqual(
    rules(checkSource('a.ts', "el.addEventListener('wheel', f, { passive: true })")),
    []
  )
  assert.deepEqual(
    rules(
      checkSource(
        'a.ts',
        "const o = { capture: true, passive: true }\nel.addEventListener('wheel', f, o)"
      )
    ),
    []
  )
  assert.deepEqual(rules(checkSource('a.ts', "el.addEventListener('wheel', f, { passive: !x })")), [
    'R1'
  ])
  assert.deepEqual(rules(checkSource('a.ts', "el.addEventListener('touchmove', f)")), ['R1'])
  assert.deepEqual(
    rules(checkSource('a.ts', 'for (const t of T) el.addEventListener(t, f, true)')),
    ['R1']
  )
  assert.deepEqual(
    rules(checkSource('a.ts', 'for (const t of T) el.addEventListener(t, f, { passive: true })')),
    []
  )
  assert.deepEqual(rules(checkSource('a.tsx', 'const x = <div onWheel={f} />')), ['R1'])
  assert.deepEqual(rules(checkSource('a.ts', "el.addEventListener('click', f)")), [])
})

test('R2 layer-forcing tokens in strings and CSS are red', () => {
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "will-change-transform"')), ['R2'])
  assert.deepEqual(rules(checkSource('a.ts', 'const t = `translate3d(${x}px, 0, 0)`')), ['R2'])
  assert.deepEqual(rules(checkCss('a.css', '.x { transform: translateZ(0) }')), ['R2'])
  assert.deepEqual(rules(checkCss('a.css', '/* will-change is banned */ .x { color: red }')), [])
  assert.deepEqual(rules(checkSource('a.ts', 'const c = "translate-x-1"')), [])
})

test('R3 keyframes may animate only compositor properties', () => {
  assert.deepEqual(
    rules(checkCss('a.css', '@keyframes a { 0% { opacity: 0; transform: scale(1) } }')),
    []
  )
  assert.deepEqual(rules(checkCss('a.css', '@keyframes b { 0% { background-position: 0 0 } }')), [
    'R3'
  ])
  assert.deepEqual(rules(checkCss('a.css', '@keyframes c { to { box-shadow: 0 0 1px red } }')), [
    'R3'
  ])
})

test('R4 directDomUpdates needs the position mode', () => {
  assert.deepEqual(
    rules(checkSource('a.ts', "f({ directDomUpdates: true, directDomUpdatesMode: 'position' })")),
    []
  )
  assert.deepEqual(rules(checkSource('a.ts', 'f({ directDomUpdates: true })')), ['R4'])
  assert.deepEqual(
    rules(checkSource('a.ts', "f({ directDomUpdates: true, directDomUpdatesMode: 'transform' })")),
    ['R4']
  )
})

test('R5 fixed backgrounds are red', () => {
  assert.deepEqual(rules(checkCss('a.css', '.x { background-attachment: fixed }')), ['R5'])
})

test('R7 scroll boxes need an opaque background in the same class string', () => {
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "overflow-y-auto scroll-surface"')), [])
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "overflow-auto bg-panel"')), [])
  assert.deepEqual(
    rules(checkSource('a.tsx', 'const c = "[&_pre]:overflow-auto [&_pre]:scroll-surface"')),
    []
  )
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "overflow-y-auto"')), ['R7'])
  assert.deepEqual(
    rules(checkSource('a.tsx', 'const c = "overflow-auto bg-fill-uncontained-hover"')),
    ['R7']
  )
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "overflow-auto bg-panel/40"')), ['R7'])
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "overflow-hidden"')), [])
})

test('ALLOWED entries must match their count exactly', () => {
  const found = [{ file: 'x.tsx', line: 1, rule: 'R7', detail: '' }]
  assert.deepEqual(judge(found, [{ file: 'x.tsx', rule: 'R7', count: 1, reason: '' }]), [])
  assert.equal(judge(found, [{ file: 'x.tsx', rule: 'R7', count: 2, reason: '' }]).length, 1)
  assert.equal(judge([], [{ file: 'x.tsx', rule: 'R7', count: 1, reason: '' }]).length, 1)
  assert.equal(judge(found, []).length, 1)
})

test('R8 the document root may not set overflow', () => {
  assert.deepEqual(rules(checkCss('a.css', 'body { overflow: hidden; color: red }')), ['R8'])
  assert.deepEqual(rules(checkCss('a.css', 'html, body { overflow-y: auto }')), ['R8'])
  assert.deepEqual(rules(checkCss('a.css', 'body { color: red }')), [])
  assert.deepEqual(rules(checkCss('a.css', '#root { overflow: clip }')), [])
})

test('R9 scrollbar-gutter is red in classes, styles and CSS', () => {
  assert.deepEqual(
    rules(checkSource('a.tsx', 'const c = "overflow-y-auto [scrollbar-gutter:stable] bg-bg"')),
    ['R9']
  )
  assert.deepEqual(rules(checkSource('a.tsx', "const s = { scrollbarGutter: 'stable' }")), ['R9'])
  assert.deepEqual(rules(checkSource('a.tsx', "const s = 'scrollbarGutter'")), ['R9'])
  assert.deepEqual(rules(checkCss('a.css', '.x { scrollbar-gutter: stable }')), ['R9'])
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "overflow-y-auto scroll-surface"')), [])
})

test('R10 overflow scroll is red in classes and CSS', () => {
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "overflow-y-scroll scroll-surface"')), [
    'R10'
  ])
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "overflow-y-auto scroll-surface"')), [])
  assert.deepEqual(rules(checkCss('a.css', '.x { overflow-y: scroll }')), ['R10'])
  assert.deepEqual(rules(checkCss('a.css', '.x { overflow: auto }')), [])
})
