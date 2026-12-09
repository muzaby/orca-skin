import json, sys
CR = "scripts/check-compositor-rules.mjs"
CRT = "node --test scripts/check-compositor-rules.test.mjs && node scripts/check-compositor-rules.mjs"
J = "scripts/scroll-surfaces/judge.mjs"
SST = "node --test scripts/check-scroll-surfaces.test.mjs"
COLF = "scripts/check-scroll-surface-colors.mjs"
COL = "node --test scripts/check-scroll-surface-colors.test.mjs"
LK = "scripts/indicator-look/judge.mjs"
LOOK = "node --test scripts/check-indicator-look.test.mjs"
rows = []
def m(i, f, old, new, o, occ=None):
    d = {"id": i, "file": f, "old": old, "new": new, "oracle": o, "expect": "red"}
    if occ is not None: d["occ"] = occ
    rows.append(d)

# EP-11 R2 tokens (each token a branch of the rule cell)
for k, tok in enumerate(["'will-change',", "'willChange',", "'translateZ(',", "'translate3d(',", "'transform-gpu',", "'backface-',", "'preserve-3d',", "'perspective'\n"]):
    m(f"R2-tok{k}", CR, "  " + tok, "" if not tok.endswith("\n") else "  'zzz'\n", CRT)
# R3 pass set — adding a non-compositor prop must be caught
m("R3-set", CR, "  'animation-timing-function'\n])", "  'animation-timing-function',\n  'background-position'\n])", CRT)
m("R3-push", CR, "      if (!KEYFRAME_PROPS.has(d[2]))\n        found.push", "      if (false)\n        found.push", CRT)
m("R8-css", CR, "      found.push({ file, line: lineOf(body, m.index), rule: 'R8', detail: `${m[2]} overflow` })", "      void 0", CRT)
m("R8-visible", CR, "overflow(-[xy])?\\s*:\\s*(?!visible)/", "overflow(-[xy])?\\s*:\\s*(?!visible|hidden)/", CRT)
m("R10-css", CR, "    found.push({ file, line: lineOf(body, m.index), rule: 'R10', detail: m[0] })", "    void 0", CRT)
m("R9-css", CR, "    found.push({ file, line: lineOf(body, m.index), rule: 'R9', detail: m[0] })", "    void 0", CRT)
m("R5-css", CR, "    found.push({ file, line: lineOf(body, m.index), rule: 'R5', detail: m[0] })", "    void 0", CRT)
m("R2-css", CR, "      found.push({ file, line: lineOf(body, at), rule: 'R2', detail: token })", "      void 0", CRT)
m("R2-cssComment", CR, "  const body = text.replace(/\\/\\*[\\s\\S]*?\\*\\//g, (m) => m.replace(/[^\\n]/g, ' '))", "  const body = text", CRT)
# R1
m("R1-ident", CR, "  if (ts.isIdentifier(node)) return isPassiveObject(consts.get(node.text), new Map())\n", "", CRT)
m("R1-true", CR, "      p.initializer.kind === ts.SyntaxKind.TrueKeyword", "      true", CRT)
m("R1-name", CR, "      p.name.getText() === 'passive' &&", "", CRT)
m("R1-nonlit", CR, "          found.push({ file, line: at(node), rule: 'R1', detail: 'event type is not a literal' })", "          void 0", CRT)
for k, ev in enumerate(["'wheel', ", "'mousewheel', ", "'touchstart', ", "'touchmove'"]):
    m(f"R1-ev{k}", CR, "new Set(['wheel', 'mousewheel', 'touchstart', 'touchmove'])", "new Set(['wheel', 'mousewheel', 'touchstart', 'touchmove'])".replace(ev, "'x', " if k < 3 else "'x'"), CRT)
m("R1-jsx", CR, "      found.push({ file, line: at(node), rule: 'R1', detail: node.name.getText() })", "      void 0", CRT)
m("R1-jsxTouch", CR, "/^on(Wheel|TouchStart|TouchMove)/", "/^on(Wheel)/", CRT)
m("R9-key", CR, "      found.push({ file, line: at(node), rule: 'R9', detail: 'scrollbarGutter style' })", "      void 0", CRT)
m("R4-mode", CR, "        if (!mode || !ts.isStringLiteralLike(mode) || mode.text !== 'position')", "        if (!mode)", CRT)
m("R4-false", CR, "      if (direct && direct.kind !== ts.SyntaxKind.FalseKeyword) {", "      if (direct && direct.kind === ts.SyntaxKind.TrueKeyword) {", CRT)
m("R2-src", CR, "        if (raw.includes(token)) found.push({ file, line: at(node), rule: 'R2', detail: token })", "        void 0", CRT)
m("R10-src", CR, "        found.push({ file, line: at(node), rule: 'R10', detail: 'overflow scroll class' })", "        void 0", CRT)
m("R9-src", CR, "        found.push({ file, line: at(node), rule: 'R9', detail: 'scrollbar-gutter' })", "        void 0", CRT)
m("R7-src", CR, "      if (OVERFLOW.test(raw) && !OPAQUE_BACKGROUNDS.test(raw))", "      if (false)", CRT)
m("R7-translucent", CR, "|t1|t2|t3|", "|t1|t2|t3|fill-1|fill-2|", CRT)
m("R7-prefix", CR, "'(?<![\\\\w/-])(?:\\\\[&_pre\\\\]:)?(?:scroll-surface", "'(?:\\\\[&_pre\\\\]:)?(?:scroll-surface", CRT)
m("R7-variant", CR, "const OVERFLOW = /(?<![\\w-])(?:\\[&_pre\\]:)?overflow", "const OVERFLOW = /(?<![\\w-]):?overflow", CRT)
m("R6-unknown", CR, "      found.push({ file, line: 0, rule: 'R6', detail: 'unknown file type' })", "      void 0", CRT)
m("R6-html", CR, "    else if (file.endsWith('.html')) found.push(...checkCss(file, text))\n", "", CRT)
m("ALW-count", CR, "    if (hits.length !== entry.count)", "    if (hits.length > entry.count)", CRT)
m("ALW-unused", CR, "      for (const h of hits) errors.push(`${h.file}:${h.line} ${h.rule} ${h.detail}`)", "      void hits", CRT)

# EP-12/ΔV6 judge K1~K5
m("K1", J, "    for (const s of r.scrollRects ?? []) add('K1', s.at || s.owner, s.type)", "    void 0", SST)
m("K2-allow", J, "|StickyPosition|BackdropFilter)$/", "|StickyPosition|BackdropFilter|WillChangeTransform)$/", SST)
m("K2-push", J, "      if (bad.length) add('K2', f.owner, bad.join(','))", "      void bad", SST)
m("K2-sticky", J, "|StickyPosition|BackdropFilter)$/", "|BackdropFilter)$/", SST)
m("K2-backdrop", J, "|StickyPosition|BackdropFilter)$/", "|StickyPosition)$/", SST)
m("K3-rows", J, "      if (rows) add('K3', r.scroller ?? '', `${what} frames ${rows}`, 'row mount')", "      void rows", SST)
m("K3-hover", J, "      if (hover) add('K3', r.scroller ?? '', `${what} frames ${hover}`, 'hover change')", "      void hover", SST)
m("K3-unattr", J, "const unattributed = (list) => list.filter((f) => !f.rows && !f.hover)", "const unattributed = (list) => list.filter((f) => !f.rows)", SST)
m("K3-floor", J, "      if (r.surface !== control && left.length > floor[what]) {", "      if (r.surface !== control && left.length > floor[what] + 1) {", SST)
m("K3-ctrl", J, "      if (r.surface !== control && left.length > floor[what]) {", "      if (left.length > floor[what] + 999) {", SST)
m("K3-empty", J, "      add('K3', r.scroller, 'empty trace (no frames recorded)')", "      void 0", SST)
m("K4-limit", J, "export const rasterLimit = (controlPerStep) => controlPerStep * 3 + 5", "export const rasterLimit = (controlPerStep) => controlPerStep * 3 + 6", SST)
m("K4-mult", J, "export const rasterLimit = (controlPerStep) => controlPerStep * 3 + 5", "export const rasterLimit = (controlPerStep) => controlPerStep * 4 + 5", SST)
m("K4-outside", J, "  const rasterOf = (w) => (w.rasterOutsideRows ?? w.raster) / w.steps", "  const rasterOf = (w) => w.raster / w.steps", SST)
m("K4-push", J, "      if (perStep > rasterLimit(controlPerStep))", "      if (false)", SST)
m("K5", J, "    if (r.idlePaint > 0)", "    if (r.idlePaint > 1)", SST)
m("REG-match", J, "  `${finding.owner ?? ''} ${finding.detail ?? ''}`.includes(entry.match)", "  true", SST)
m("REG-kind", J, "  entry.kind === finding.kind &&\n", "", SST)
m("REG-star", J, "  pattern.endsWith('*') ? surface.startsWith(pattern.slice(0, -1)) : pattern === surface", "  pattern === surface", SST)
m("REG-stale", J, "  const violations = [...findings.filter((f) => f.verdict === 'violation'), ...stale]", "  const violations = [...findings.filter((f) => f.verdict === 'violation')]", SST)
m("REG-auto", J, "    if (f.auto) {", "    if (f.auto && false) {", SST)
m("MOUNT", J, "  const records = input.filter((r) => r.wheel)", "  const records = input", SST)

# ΔV6.4 colors judge
m("COL-share", COLF, "export const EDGE_SHARE = 0.001", "export const EDGE_SHARE = 0.002", COL)
m("COL-levels", COLF, "export const EDGE_LEVELS = 8", "export const EDGE_LEVELS = 9", COL)
m("COL-max", COLF, " || (r.maxDiff ?? 0) > EDGE_LEVELS", "", COL)
m("COL-empty", COLF, "pass: records.length > 0 && failures.length === 0", "pass: failures.length === 0", COL)

# ΔV6.3 look judge (shimmer · spinner · reduced motion)
m("LK-band", LK, "export const BAND_THRESHOLD = 40", "export const BAND_THRESHOLD = 32", LOOK)
m("LK-band8", LK, "Math.abs(a - b) <= 0.08 * w)", "Math.abs(a - b) <= 0.09 * w)", LOOK)
m("LK-bandNull", LK, "      (a === null && b === null) || (a !== null && b !== null && Math.abs(a - b) <= 0.08 * w)", "      a === null || b === null || Math.abs(a - b) <= 0.08 * w", LOOK)
m("LK-spark", LK, "export const SPARK_SAME = 0.975", "export const SPARK_SAME = 0.96", LOOK)
m("LK-blur", LK, "      for (let dy = -1; dy <= 1; dy++)", "      for (let dy = 0; dy <= 0; dy++)", LOOK)
m("LK-reduced", LK, "ok: reduced >= 0.99 }", "ok: reduced >= 0.9 }", LOOK)
m("LK-radius", LK, "      ok: b <= BEACON_MAX_RADIUS + 1\n", "      ok: b <= BEACON_MAX_RADIUS + 2\n", LOOK)

for r in rows: print(json.dumps(r, ensure_ascii=False))
