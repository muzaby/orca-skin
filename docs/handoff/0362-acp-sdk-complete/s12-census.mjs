// 0362 ΔV6 셈 1 — 옛 이벤트 종류 문자열을 쓰는 보호 원본 중 §19-S 목록(§19-S · §26 표)에 없는 것을 낸다.
// 사용(저장소 루트): node docs/handoff/0362-acp-sdk-complete/s12-census.mjs
// 출력의 각 줄은 사람이 가른다 — ACP 값(`stopReason: 'error'`) · 지운 이름의 부정 목록 · 가짜 서버 응답 같은 줄은 깨지지 않는다.
// 셈 2(지금 트리의 시험 typecheck)는 `cd app && npx tsc -p tsconfig.test.json --noEmit` 의 오류 파일과 보호 사본을 맞댄다.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()
const PLAN = join(ROOT, 'docs/handoff/0362-acp-sdk-complete/plan.md')
// 새 어휘(세션 이벤트 · 백그라운드 사실 · 원본 기록)에 없는 옛 종류 이름. `error` 는 따로 센다.
const OLD = [
  'message.delta', 'message.completed', 'message.reasoning', 'message.reasoning.delta',
  'tool.call.started', 'tool.call.completed', 'tool.call.retracted', 'telemetry',
  'turn.retrying', 'turn.aborted', 'turn.ended', 'permission.requested', 'permission.resolved',
  'session.updated', 'worktree.preparing', 'message.queued', 'input.echo', 'input.received',
  'message.committed', 'message.cancelled', 'message.submitted', 'chat.activity',
  'session.compacted', 'output.captured', 'subagent.task', 'response.boundary'
]

function gates(dir, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) gates(path, out)
    else if (name === 'gate.json') out.push(path)
  }
  return out
}

const listed = new Set(
  [...readFileSync(PLAN, 'utf8').matchAll(/^\| \d{4} \| `([^`]+)` \|/gm)].map((m) => m[1])
)
const rows = []
for (const gate of [...gates(join(ROOT, 'docs/handoff')), ...gates(join(ROOT, 'docs/archive'))]) {
  const handoff = gate.replace(/\\/g, '/').split('/').slice(-2)[0]
  for (const t of JSON.parse(readFileSync(gate, 'utf8')).protectedTests ?? []) {
    const source = join(ROOT, t.source)
    if (!existsSync(source)) continue
    const code = readFileSync(source, 'utf8')
      .split('\n')
      .filter((line) => !/^\s*\/\//.test(line))
      .join('\n')
    const hits = []
    for (const name of OLD) {
      const n = (code.match(new RegExp(`['"\`]${name.replace(/\./g, '\\.')}['"\`:]`, 'g')) ?? []).length
      if (n) hits.push(`${name}×${n}`)
    }
    const errors = (code.match(/type:\s*'error'|=== 'error'|'error'\s*[,\]]/g) ?? []).length
    if (errors) hits.push(`'error'×${errors}`)
    if (hits.length) rows.push({ handoff, target: t.target, listed: listed.has(t.target), hits })
  }
}
const missing = rows.filter((r) => !r.listed)
console.log(`보호 원본(옛 종류 문자열) ${rows.length} · §19-S 안 ${rows.length - missing.length} · 밖 ${missing.length}`)
for (const r of missing) console.log(`${r.handoff}\t${r.target}\t${r.hits.join(' ')}`)
