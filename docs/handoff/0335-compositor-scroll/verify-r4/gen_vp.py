import json
rows = []
def m(i, f, old, new, o):
    rows.append({"id": i, "file": f, "old": old, "new": new, "oracle": o, "expect": "red"})
CR = "scripts/check-compositor-rules.mjs"
CRT = "node --test scripts/check-compositor-rules.test.mjs && node scripts/check-compositor-rules.mjs"
J = "scripts/scroll-surfaces/judge.mjs"
SS = "scripts/check-scroll-surfaces.mjs"
SST = "node --test scripts/check-scroll-surfaces.test.mjs"
AT = "../docs/handoff/0335-compositor-scroll/evidence/budget/attribute.mjs"
ATT = "node --test ../docs/handoff/0335-compositor-scroll/evidence/budget/attribute.test.mjs"
ALLN = "node --test scripts/*.test.mjs"
# VP-36 registered: translucent token bg-fill-* accepted
m("VP36", CR, "|t1|t2|t3|", "|t1|t2|t3|fill-uncontained-hover|", CRT)
# VP-30 fail-closed: unknown reason must stay red
m("VP30-unknown", J, "      const bad = f.reasons.filter((id) => !ALLOWED_REASON.test(id))", "      const bad = f.reasons.filter((id) => /^(WillChange|3D|Backface|Perspective)/.test(id))", SST)
# VP-34 / R-12 coverage: missing surface · mount failure · no scroller · no scroll
m("VP34-record", SS, "    if (!r) errors.push(`${name}: no record`)\n    else if", "    if (!r) void 0\n    else if", SST)
m("VP34-mount", SS, "    else if (r.error) errors.push(`${name}: mount failed — ${r.error}`)\n", "", SST)
m("VP34-scroller", SS, "    else if (!IDLE_ONLY.has(name) && !r.scroller) errors.push(`${name}: no scroller found`)\n", "", SST)
m("VP34-scrolled", SS, "    else if (!IDLE_ONLY.has(name) && !(r.wheel?.scrolled > 0))\n      errors.push(`${name}: wheel did not scroll`)\n", "", SST)
m("VP34-idle", SS, "const IDLE_ONLY = new Set(['shimmer', 'spark', 'arc', 'beacon'])", "const IDLE_ONLY = new Set(['shimmer', 'spark', 'arc', 'beacon', 'nav'])", SST)
# VP-13 attribution rate
m("VP13-cond", AT, "rows.some((r) => r.source === t.source && r.start === t.start && (r.owner || r.reason))", "rows.some((r) => r.source === t.source && r.start === t.start)", ATT)
m("VP13-start", AT, "rows.some((r) => r.source === t.source && r.start === t.start && (r.owner || r.reason))", "rows.some((r) => r.source === t.source && (r.owner || r.reason))", ATT)
m("VP13-empty", AT, "  if (!tasks.length) return 1\n", "  if (!tasks.length) return 0\n", ATT)
m("VP13-top", AT, "  if (top && top.duration >= 10) {", "  if (top) {", ATT)
# EP-14 LoAF script attribution fields
m("EP14-perf", "scripts/transcript-body/perf.mjs", "              typeof s?.invoker === 'string' &&\n", "", ALLN)
for r in rows: print(json.dumps(r, ensure_ascii=False))
