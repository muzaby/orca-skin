// EP-26 oracle (verify 4): 26-C (b)(c)를 기록된 --perf 로그(r2-body-abb3b364)에 적용한다.
// (c) 원본 판정은 장기 작업 행을 실패시키고 도구는 그 행을 빼야 한다(E0 > E1).
// (b) 장기 작업 기록이 형식에 어긋나면(start:-1) 도구가 실패해야 한다.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const root = process.cwd()
const log = join(root, 'docs/handoff/0331-transcript-feedback-followup/evidence/r2-body-abb3b364.ndjson')
const tool = join(root, 'docs/handoff/0331-transcript-feedback-followup/evidence/dv9/judge-without-budget.mjs')
const { judgeBodyMatrix } = await import(join(root, 'app/scripts/transcript-body/perf.mjs') + '?' + Date.now())
const rows = readFileSync(log, 'utf8').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l))
const cal = rows.find((r) => Object.hasOwn(r, 'calibration') && !r.input).calibration
const recs = rows.filter((r) => !Object.hasOwn(r, 'verdict') && r.input && r.screen)
const e0 = judgeBodyMatrix(recs, cal).errors.length
const runTool = (file) => { try { return JSON.parse(execFileSync('node', [tool, file], { encoding: 'utf8' })) } catch (e) { return JSON.parse(e.stdout) } }
const e1 = runTool(log).errors.length
const dir = mkdtempSync(join(tmpdir(), 'ep26-'))
const bad = rows.map((r, i) => (r === recs[1] ? { ...r, longtask: [{ start: -1, duration: 60 }] } : r))
writeFileSync(join(dir, 'b.ndjson'), bad.map((r) => JSON.stringify(r)).join('\n') + '\n')
const malformed = runTool(join(dir, 'b.ndjson')).errors.some((e) => /malformed/.test(e))
console.log(JSON.stringify({ e0, e1, malformed }))
process.exitCode = e0 > e1 && malformed ? 0 : 1
