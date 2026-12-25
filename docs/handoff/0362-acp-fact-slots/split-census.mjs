// H5 4단계 다섯 분할(0362 D-022 · D-023) — 앞 handoff 보호 원본마다 옛 진입점 묶음이 몇 번 나오는지 센다.
// 사용(저장소 루트): node docs/handoff/0362-acp-fact-slots/split-census.mjs [0363|0364|0365|0366]
//   인자 없음 — 묶음별 원본 수와 원본마다의 출현 수(탭 구분).
//   인자 있음 — 그 handoff 의 영향 후보 표 행(markdown). 같은 원본이 여러 gate 에 있으면 handoff 번호를 잇는다.
// 셈은 주석 줄(`//` · `*` 로 시작)을 뺀 보호 원본 소스다. 후보일 뿐이다 — 그 handoff 의 READY 설계 턴이
// 끝 상태의 옛 어휘로 다시 세고(0362 D-020), 시제품에서 앞 보호 사본을 돌려 깨지는 것을 확정한다.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()
const GROUPS = {
  // 백그라운드 사실 · 원본 기록의 옛 이름(0363)
  BG: /\b(BackgroundEvent|ProviderMessageEvent|providerEvents|onProviderEvent|persistProviderEvent|backgroundEventKey)\b|['"`]provider\.(event|message)['"`]/g,
  // 어댑터 옛 출력(0365)
  BATCH: /\b(eventBatches|ProviderMessageBatch)\b/g,
  NE: /\bNormalizedEvent\b/g,
  // 손으로 만든 ACP 포트(0366)
  PORT: /\b(AcpAgentPort|AcpClientPort|acpClient|createAcpShadow)\b|\blive\.acp\b|\.acp\??\.(prompt|cancel|setConfigOption|cancelTerminal|cancelToolCall|extension)\b|LiveTurn\[['"]acp['"]\]/g,
  // 송신기 짝 장치(0364)
  PAIR: /\b(takeAcp|acpSourceOf|AcpTaken|createAcpReceived|AcpReceived)\b/g,
  RETIRED: /\bRetiredEventSuccessors\b/g,
}
// 옛 이벤트 종류 문자열(KIND) — 처리기 · 조정자 · 송신기 출력 어휘(0364) · 어댑터 출력 어휘(0365)
const OLD = ['message.delta', 'message.completed', 'message.reasoning', 'message.reasoning.delta', 'tool.call.started', 'tool.call.completed', 'tool.call.retracted', 'telemetry', 'turn.retrying', 'turn.aborted', 'turn.ended', 'permission.requested', 'permission.resolved', 'session.updated', 'worktree.preparing', 'message.queued', 'input.echo', 'input.received', 'message.committed', 'message.cancelled', 'message.submitted', 'chat.activity', 'session.compacted', 'output.captured', 'subagent.task', 'response.boundary']
// 처리기 출력을 직접 읽는 호출(SEND — 0364)
const SEND = /\b(runtime|rt|session)\.(send|listen)\(/g

function gates(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) gates(p, out)
    else if (name === 'gate.json') out.push(p)
  }
  return out
}

const rows = []
for (const gate of [...gates(join(ROOT, 'docs/handoff')), ...gates(join(ROOT, 'docs/archive'))]) {
  const handoff = gate.split('/').slice(-2)[0]
  let g
  try { g = JSON.parse(readFileSync(gate, 'utf8')) } catch { continue }
  for (const t of g.protectedTests ?? []) {
    const src = join(ROOT, t.source)
    if (!existsSync(src)) { rows.push({ handoff, target: t.target, hits: {} }); continue }
    const code = readFileSync(src, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n')
    const hits = {}
    for (const [k, re] of Object.entries(GROUPS)) { const n = (code.match(re) ?? []).length; if (n) hits[k] = n }
    let kinds = 0
    for (const name of OLD) kinds += (code.match(new RegExp(`['"\`]${name.replace(/\./g, '\\.')}['"\`]`, 'g')) ?? []).length
    if (kinds) hits.KIND = kinds
    const send = (code.match(SEND) ?? []).length
    if (send) hits.SEND = send
    rows.push({ handoff, target: t.target, hits })
  }
}

const which = process.argv[2]
if (!which) {
  const any = rows.filter((r) => Object.keys(r.hits).length)
  console.log(`보호 원본 ${rows.length} · 묶음 출현 ${any.length} · 사본 없음 ${rows.filter((r) => !existsSync(join(ROOT, r.target))).length}`)
  const by = {}
  for (const r of any) for (const k of Object.keys(r.hits)) by[k] = (by[k] ?? 0) + 1
  console.log('묶음별 원본 수', JSON.stringify(by))
  for (const r of any) console.log(`${r.handoff}\t${r.target}\t${Object.entries(r.hits).map(([k, v]) => `${k}×${v}`).join(' ')}`)
  process.exit(0)
}

// 같은 사본(target)을 여러 gate 가 들면 한 행으로 잇는다.
const merged = new Map()
for (const r of rows.filter((x) => Object.keys(x.hits).length)) {
  const prev = merged.get(r.target)
  if (prev) prev.handoff += ` · ${r.handoff.slice(0, 4)}`
  else merged.set(r.target, { ...r, handoff: r.handoff.slice(0, 4) })
}
const list = [...merged.values()]
const adapterSide = (t) => /\/adapters\//.test(t) || /scripts\/e2e\/.*-acp-.*\.cli\.integration/.test(t) || /managed-mcp\.cli/.test(t)
const pick = {
  '0363': (r) => r.hits.BG,
  '0364': (r) => !adapterSide(r.target) && (r.hits.PAIR || r.hits.KIND || r.hits.SEND || r.hits.NE || r.hits.BATCH),
  '0365': (r) => (adapterSide(r.target) && (r.hits.BATCH || r.hits.NE || r.hits.KIND)) || r.hits.RETIRED,
  '0366': (r) => r.hits.PORT,
}[which]
if (!pick) { console.error(`알 수 없는 handoff: ${which} — 0363 · 0364 · 0365 · 0366`); process.exit(2) }
const chosen = list.filter(pick)
for (const r of chosen) {
  const missing = existsSync(join(ROOT, r.target)) ? '' : ' (사본 없음)'
  console.log(`| ${r.handoff} | \`${r.target.replace(/^app\//, '')}\`${missing} | ${Object.entries(r.hits).map(([k, v]) => `${k} ${v}`).join(' · ')} |`)
}
console.error(`${which}: 후보 ${chosen.length} · 사본 없음 ${chosen.filter((r) => !existsSync(join(ROOT, r.target))).length}`)
