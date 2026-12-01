#!/usr/bin/env node
// 스크롤·합성 규칙 검사기 (handoff 0335 EP-11 · R1~R7).
//
// 스크롤이 메인 스레드를 거치거나 다시 그리게 만드는 소스 형태가 renderer 에 다시 들어오는 것을
// 막는다. 실제 런타임 판정은 Electron 표면 검사가 하고, 이 검사기는 그 원인 형태만 본다.
//
// R1 휠·터치 리스너는 passive 리터럴 true · JSX onWheel/onTouchStart/onTouchMove 금지
// R2 레이어 강제 토큰(will-change · translateZ · translate3d · transform-gpu · backface · preserve-3d · perspective)
// R3 @keyframes 는 transform · opacity 계열만
// R4 directDomUpdates: true 는 directDomUpdatesMode: 'position' 과 함께
// R5 background-attachment: fixed 금지
// R6 범위 안 모르는 파일 형식
// R7 overflow auto/scroll 클래스 문자열은 불투명 배경(scroll-surface · 불투명 표면 토큰)과 함께
// R8 html·body 에 overflow 를 두지 않는다(뷰포트 스크롤 상자 방지 — #root 가 clip 한다)
// R10 overflow …-scroll 금지 — 늘 있는 스크롤바 트랙이 둥근 클립 안에서 메인 스레드 스크롤 영역이
//    된다(0335 r1.2 실측: 계획 패널 타일). `auto` 를 쓴다.
// R9 scrollbar-gutter 금지 — 불투명 스크롤 상자도 휠 한 칸마다 보이는 영역을 다시 래스터한다
//    (0335 r1.2 실측: 32.6/step vs 0.5). 자리를 비워 두려면 overflow-y: scroll(투명 트랙).
//
// 판정할 수 없는 형태는 막는다(fail-closed). 예외는 `ALLOWED` 에 {file, rule, count, reason} 으로
// 두고 개수가 늘어도 줄어도 실패한다.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const HERE = dirname(fileURLToPath(import.meta.url))
const APP = join(HERE, '..')
const require = createRequire(join(APP, 'package.json'))
const ts = require('typescript')

export const ROOT = 'src/renderer'
const TEST = /\.(test|testfixture|testlib)\.[cm]?[jt]sx?$|\.test\.ts\.snap$/
const PASSTHROUGH = /\.(md|json|snap|svg|png|woff2?)$/

export const WHEEL_EVENTS = new Set(['wheel', 'mousewheel', 'touchstart', 'touchmove'])
export const LAYER_TOKENS = [
  'will-change',
  'willChange',
  'translateZ(',
  'translate3d(',
  'transform-gpu',
  'backface-',
  'preserve-3d',
  'perspective'
]
export const KEYFRAME_PROPS = new Set([
  'transform',
  'opacity',
  'translate',
  'scale',
  'rotate',
  'animation-timing-function'
])
const OVERFLOW = /(?<![\w-])(?:\[&_pre\]:)?overflow(?:-[xy])?-(?:auto|scroll)(?![\w-])/
// R7 per class token: `<variants>overflow…` needs `<the same variants><opaque background>` —
// `[&_pre]:overflow-auto` is satisfied by `[&_pre]:scroll-surface`, not by `bg-panel`, and a bare
// `overflow-auto` is not satisfied by `hover:bg-bg` (0335 EP-11′ R7 · verify 4 D-14).
const OVERFLOW_TOKEN = /^((?:[^\s:]+:)*)overflow(?:-[xy])?-(?:auto|scroll)$/
// 두 테마에서 alpha 1 인 표면 토큰(0335 §20 EP-15) + scroll-surface 유틸 — R7 의 단일 목록.
export const OPAQUE_TOKEN = new RegExp(
  '^(?:scroll-surface(?:-tint)?|bg-(?:bg|bg2|panel|sidebar|oc-surface|oc-layer-1|oc-layer-2|oc-composer|t1|t2|t3|surface-primary-elevated|toast-bg))$'
)

/**
 * True when some overflow auto/scroll class lacks an opaque background with the same variants.
 * A token that carries an overflow utility in a form this parser cannot read (`overflow-auto!`,
 * `!overflow-auto`) is red — EP-11 fail-closed (0335 verify 5 D-21).
 */
export function lacksOpaqueBackground(raw) {
  const tokens = raw.split(/[\s'"`{}]+/).filter(Boolean)
  return tokens.some((token) => {
    const m = OVERFLOW_TOKEN.exec(token)
    if (!m) return OVERFLOW.test(token)
    const variants = m[1]
    return !tokens.some(
      (other) => other.startsWith(variants) && OPAQUE_TOKEN.test(other.slice(variants.length))
    )
  })
}

/** 예외 — 장식층·미러가 아래에 있어 배경이 투명해야 하는 입력란(0335 D-013 예외). */
export const ALLOWED = [
  {
    file: 'src/renderer/src/features/chat/harnesses/claude/composer/appearance.ts',
    rule: 'R9',
    count: 1,
    reason: '컴포저 textarea — 실측 3.7/step, 한도(대조군×3+5) 안'
  },
  {
    file: 'src/renderer/src/features/chat/harnesses/opencode/composer/appearance.ts',
    rule: 'R9',
    count: 1,
    reason: '컴포저 textarea — Claude 와 같은 입력란 구조'
  },
  {
    file: 'src/renderer/src/features/chat/harnesses/common/composer/ComposerInputSurface.tsx',
    rule: 'R7',
    count: 1,
    reason: '컴포저 textarea — 아래 장식층이 보여야 한다(0335 B10)'
  },
  {
    file: 'src/renderer/src/features/chat/components/ApprovalCard.tsx',
    rule: 'R7',
    count: 1,
    reason: '계획 수정 textarea — 아래 미러가 보여야 한다'
  }
]

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length
}

/** CSS 검사 — R2 · R3 · R5 (주석 제외). */
export function checkCss(file, text) {
  const found = []
  const body = text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
  for (const token of LAYER_TOKENS) {
    let at = body.indexOf(token)
    while (at >= 0) {
      found.push({ file, line: lineOf(body, at), rule: 'R2', detail: token })
      at = body.indexOf(token, at + token.length)
    }
  }
  // R8 the document root never scrolls: no overflow on html/body (it propagates to the viewport
  // and makes it a scroll container — 0335 사용자 실측). #root clips instead.
  for (const m of body.matchAll(/(^|[},\s])(html|body)\s*(,[^{]*)?\{([^}]*)\}/g))
    if (/(^|[;\s])overflow(-[xy])?\s*:\s*(?!visible)/.test(m[4]))
      found.push({ file, line: lineOf(body, m.index), rule: 'R8', detail: `${m[2]} overflow` })
  for (const m of body.matchAll(/overflow(?:-[xy])?\s*:\s*scroll\b/g))
    found.push({ file, line: lineOf(body, m.index), rule: 'R10', detail: m[0] })
  for (const m of body.matchAll(/scrollbar-gutter/g))
    found.push({ file, line: lineOf(body, m.index), rule: 'R9', detail: m[0] })
  for (const m of body.matchAll(/background-attachment\s*:\s*fixed/g))
    found.push({ file, line: lineOf(body, m.index), rule: 'R5', detail: m[0] })
  for (const m of body.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)) {
    let depth = 1
    let i = m.index + m[0].length
    const start = i
    while (i < body.length && depth) {
      if (body[i] === '{') depth++
      else if (body[i] === '}') depth--
      i++
    }
    const block = body.slice(start, i - 1)
    for (const d of block.matchAll(/(^|[;{\s])([a-z-]+)\s*:/g)) {
      if (!KEYFRAME_PROPS.has(d[2]))
        found.push({
          file,
          line: lineOf(body, start + d.index),
          rule: 'R3',
          detail: `${m[1]}: ${d[2]}`
        })
    }
  }
  return found
}

function isPassiveObject(node, consts) {
  if (!node) return false
  if (ts.isIdentifier(node)) return isPassiveObject(consts.get(node.text), new Map())
  if (!ts.isObjectLiteralExpression(node)) return false
  return node.properties.some(
    (p) =>
      ts.isPropertyAssignment(p) &&
      p.name.getText() === 'passive' &&
      p.initializer.kind === ts.SyntaxKind.TrueKeyword
  )
}

/** TS/TSX 검사 — R1 · R2 · R4 · R7. */
export function checkSource(file, text) {
  const found = []
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )
  const consts = new Map()
  const at = (node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1
  const visit = (node) => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      ts.isObjectLiteralExpression(node.initializer)
    )
      consts.set(node.name.text, node.initializer)
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'addEventListener'
    ) {
      const [type, , options] = node.arguments
      if (!type || !ts.isStringLiteralLike(type)) {
        // Unknown event type: safe only when the listener is passive anyway.
        if (type && !isPassiveObject(options, consts))
          found.push({ file, line: at(node), rule: 'R1', detail: 'event type is not a literal' })
      } else if (WHEEL_EVENTS.has(type.text) && !isPassiveObject(options, consts)) {
        found.push({
          file,
          line: at(node),
          rule: 'R1',
          detail: `${type.text} listener not passive`
        })
      }
    }
    if (
      (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) &&
      /^['"]?(scrollbarGutter|scrollbar-gutter)['"]?$/.test(node.name.getText())
    )
      found.push({ file, line: at(node), rule: 'R9', detail: 'scrollbarGutter style' })
    if (ts.isJsxAttribute(node) && /^on(Wheel|TouchStart|TouchMove)/.test(node.name.getText()))
      found.push({ file, line: at(node), rule: 'R1', detail: node.name.getText() })
    if (ts.isObjectLiteralExpression(node)) {
      const props = new Map(
        node.properties
          .filter((p) => ts.isPropertyAssignment(p))
          .map((p) => [p.name.getText(), p.initializer])
      )
      const direct = props.get('directDomUpdates')
      if (direct && direct.kind !== ts.SyntaxKind.FalseKeyword) {
        const mode = props.get('directDomUpdatesMode')
        if (!mode || !ts.isStringLiteralLike(mode) || mode.text !== 'position')
          found.push({
            file,
            line: at(node),
            rule: 'R4',
            detail: 'directDomUpdatesMode is not position'
          })
      }
    }
    if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node) || ts.isJsxText(node)) {
      const raw = node.getText()
      for (const token of LAYER_TOKENS)
        if (raw.includes(token)) found.push({ file, line: at(node), rule: 'R2', detail: token })
      if (/(?<![\w-])(?:\[&_pre\]:)?overflow(?:-[xy])?-scroll(?![\w-])/.test(raw))
        found.push({ file, line: at(node), rule: 'R10', detail: 'overflow scroll class' })
      if (/scrollbar-gutter|scrollbarGutter/.test(raw))
        found.push({ file, line: at(node), rule: 'R9', detail: 'scrollbar-gutter' })
      if (OVERFLOW.test(raw) && lacksOpaqueBackground(raw))
        found.push({
          file,
          line: at(node),
          rule: 'R7',
          detail: 'scroll box without an opaque background'
        })
      if (ts.isTemplateExpression(node)) {
        // Spans are visited separately as template parts; do not descend twice.
        return
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

export function collect(root = join(APP, ROOT)) {
  const found = []
  for (const full of walk(root)) {
    const file = relative(APP, full).split('\\').join('/')
    if (TEST.test(file)) continue
    const text = readFileSync(full, 'utf8')
    if (/\.[cm]?[jt]sx?$/.test(file)) found.push(...checkSource(file, text))
    else if (file.endsWith('.css')) found.push(...checkCss(file, text))
    else if (file.endsWith('.html')) found.push(...checkCss(file, text))
    else if (!PASSTHROUGH.test(file))
      found.push({ file, line: 0, rule: 'R6', detail: 'unknown file type' })
  }
  return found
}

/** ALLOWED 대조 — 등록된 (file, rule) 묶음은 개수가 정확히 같아야 통과한다. */
export function judge(found, allowed = ALLOWED) {
  const errors = []
  const groups = new Map()
  for (const f of found) {
    const key = f.file + '\u0000' + f.rule
    groups.set(key, [...(groups.get(key) ?? []), f])
  }
  const used = new Set()
  for (const entry of allowed) {
    const key = entry.file + '\u0000' + entry.rule
    const hits = groups.get(key) ?? []
    used.add(key)
    if (hits.length !== entry.count)
      errors.push(
        `ALLOWED ${entry.file} ${entry.rule}: expected ${entry.count}, found ${hits.length}`
      )
  }
  for (const [key, hits] of groups)
    if (!used.has(key))
      for (const h of hits) errors.push(`${h.file}:${h.line} ${h.rule} ${h.detail}`)
  return errors
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const found = collect()
  if (process.argv.includes('--list'))
    for (const f of found) console.log(`${f.file}:${f.line} ${f.rule} ${f.detail}`)
  const errors = judge(found)
  if (errors.length) {
    console.error(`[compositor-rules] ${errors.length} 위반`)
    for (const e of errors) console.error('  ' + e)
    process.exitCode = 1
  } else console.log(`[compositor-rules] OK — 발견 ${found.length} · 허용 ${ALLOWED.length}항목`)
}
