import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import os from 'node:os'
import { checkCss, checkSource, collect, judge } from './check-compositor-rules.mjs'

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
  // 0335 verify 4 D-13: every listed event, every JSX prop and the `passive` key itself.
  for (const type of ['wheel', 'mousewheel', 'touchstart', 'touchmove']) {
    assert.deepEqual(
      rules(checkSource('a.ts', `el.addEventListener('${type}', f, { passive: false })`)),
      ['R1'],
      type
    )
    assert.deepEqual(
      rules(checkSource('a.ts', `el.addEventListener('${type}', f, { passive: true })`)),
      [],
      type
    )
  }
  for (const prop of ['onWheel', 'onTouchStart', 'onTouchMove'])
    assert.deepEqual(rules(checkSource('a.tsx', `const x = <div ${prop}={f} />`)), ['R1'], prop)
  assert.deepEqual(
    rules(checkSource('a.ts', "el.addEventListener('wheel', f, { capture: true })")),
    ['R1']
  )
})

test('R2 layer-forcing tokens in strings and CSS are red', () => {
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "will-change-transform"')), ['R2'])
  assert.deepEqual(rules(checkSource('a.ts', 'const t = `translate3d(${x}px, 0, 0)`')), ['R2'])
  assert.deepEqual(rules(checkCss('a.css', '.x { transform: translateZ(0) }')), ['R2'])
  assert.deepEqual(rules(checkCss('a.css', '/* will-change is banned */ .x { color: red }')), [])
  assert.deepEqual(rules(checkSource('a.ts', 'const c = "translate-x-1"')), [])
  // 0335 verify 4 D-13: each listed token is its own branch.
  for (const token of [
    'will-change-transform',
    'willChange',
    'translateZ(0)',
    'translate3d(0,0,0)',
    'transform-gpu',
    'backface-hidden',
    'transform-style:preserve-3d',
    'perspective-near'
  ]) {
    assert.deepEqual(rules(checkSource('a.tsx', `const c = "${token}"`)), ['R2'], token)
    assert.deepEqual(rules(checkCss('a.css', `.x { --t: ${token} }`)), ['R2'], token)
  }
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
  // 0335 verify 4 D-14: the background must carry the same variant prefix as the overflow class.
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "[&_pre]:overflow-auto bg-panel"')), [
    'R7'
  ])
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "overflow-auto hover:bg-bg"')), ['R7'])
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "md:overflow-y-auto md:bg-bg"')), [])
  // 0335 verify 5 D-20: a different prefix of the same length is not the same prefix.
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "md:overflow-auto lg:bg-bg"')), ['R7'])
  // D-20: template literals are read too — `${…}` and backticks are token boundaries.
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = `overflow-auto ${x}`')), ['R7'])
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = `${x}overflow-auto`')), ['R7'])
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = `${x} overflow-auto bg-bg`')), [])
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = `overflow-auto ${x}bg-bg`')), [])
  // D-21 fail-closed: an overflow utility the token parser cannot read is red, not a pass.
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "overflow-auto!"')), ['R7'])
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "!overflow-auto"')), ['R7'])
  assert.deepEqual(rules(checkSource('a.tsx', 'const c = "!overflow-y-auto bg-bg"')), ['R7'])
})

test('R6 an unknown file type inside the renderer is red', () => {
  const root = mkdtempSync(join(os.tmpdir(), 'oo-compositor-'))
  try {
    writeFileSync(join(root, 'a.ts'), 'export const a = 1\n')
    assert.deepEqual(rules(collect(root)), [])
    writeFileSync(join(root, 'b.weird'), 'x')
    assert.deepEqual(rules(collect(root)), ['R6'])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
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
