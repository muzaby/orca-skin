#!/usr/bin/env node
// mutate.mjs — 고장 내 보기(mutation) 하네스. gate.mjs가 같은 모듈을 쓰고, 사람이 손으로 고장을 탐색할 때도 쓴다.
//
// spec 파일(JSONL, 한 줄에 고장 하나)을 순서대로 적용한다: 파일을 고친다 → oracle 명령을 돌린다 → 원문으로 되돌린다.
// 결과는 TSV(`id · 결과 · exit · 요약`)로 stdout에 낸다. 고장은 한 번에 하나만 심는다 — 같은 작업 트리에서 둘을
// 동시에 심으면 한 oracle이 두 고장을 함께 보게 되어 red가 어느 고장 때문인지 가를 수 없다(병렬은 oracle 안의 테스트 병렬로만).
//
// spec 한 줄의 키:
//   id      고장 ID
//   file    --cwd 기준 경로
//   old     바꿀 원문. 정확히 일치해야 한다(공백·줄바꿈 포함)
//   new     바꿀 문자열("" = 제거)
//   oracle  실행할 셸 명령(--cwd에서 실행). 예: "node node_modules/vitest/vitest.mjs run src/a.test.ts"
//   occ     (선택) old가 여러 번 나오면 몇 번째(0부터)를 바꿀지. 없고 여러 번 나오면 SKIP
//   mode    (선택) replace(기본) · append(파일 끝에 new 추가, old 무시) · replace_last(마지막 출현을 바꿈)
//   expect  (선택) "red" 또는 "green". 적으면 결과 열에 기대 일치 여부를 붙인다
//   line    (선택) 원문 줄 번호 — term_mutants.mjs가 채운다. 하네스는 읽지 않는다
//
// 사용(저장소 루트): node .agents/skills/handoff-verify/scripts/mutate.mjs <spec.jsonl> --cwd app [--timeout 900] [--dry-run]
// 종료 코드: 0 모든 파일 원복 확인 · 1 원문과 다른 파일이 남음(git status로 확인) · 2 입력 오류
// oracle은 exit 0 = green, 그 밖 = red로 읽는다. 시간 초과는 프로세스 트리째 끊는다(Windows는 taskkill /T) —
// 무한 루프를 만드는 고장이 하위 프로세스를 남겨 다음 고장의 oracle을 막지 않게 하기 위해서다.
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export function applyMutation(orig, spec) {
  const mode = spec.mode ?? 'replace'
  if (mode === 'append') return { text: `${orig}\n${spec.new}\n` }
  const old = spec.old
  let count = 0
  for (let at = orig.indexOf(old); at >= 0; at = orig.indexOf(old, at + 1)) count++
  if (!old || count === 0) return { problem: 'old 원문 없음' }
  let idx
  if (mode === 'replace_last') idx = orig.lastIndexOf(old)
  else {
    if (count > 1 && spec.occ === undefined) return { problem: `old가 ${count}회 나옴 — occ 지정 필요` }
    idx = -1
    for (let i = 0; i <= (spec.occ ?? 0); i++) {
      idx = orig.indexOf(old, idx + 1)
      if (idx < 0) return { problem: `occ ${spec.occ}번째 출현 없음` }
    }
  }
  return { text: orig.slice(0, idx) + spec.new + orig.slice(idx + old.length) }
}

export function summarize(out) {
  const fails = [...out.matchAll(/^# fail (\d+)/gm)]
  if (fails.length) {
    const names = [...out.matchAll(/^\s*not ok \d+ - (.*)$/gm)].map((m) => m[1])
    return `node --test fail ${fails.at(-1)[1]}${names.length ? ` · ${names.slice(0, 3).join('; ').slice(0, 160)}` : ''}`
  }
  const tests = [...out.matchAll(/Tests\s+([^\n]*?(?:failed|passed)[^\n]*)/g)]
  if (tests.length) return `vitest ${tests.at(-1)[1].trim()}`
  const lines = out.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  return lines.length ? lines.at(-1).slice(0, 200) : '(출력 없음)'
}

function killTree(child) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  else {
    try {
      process.kill(-child.pid, 'SIGKILL')
    } catch {
      child.kill('SIGKILL')
    }
  }
}

// 셸 명령 하나를 돌려 { code, out, ms, timedOut }을 낸다. code는 시간 초과면 'timeout'.
export function runCommand(command, { cwd = '.', timeoutMs = 900_000, env } = {}) {
  return new Promise((resolveRun) => {
    const started = Date.now()
    const child = spawn(command, {
      cwd,
      shell: true,
      windowsHide: true,
      detached: process.platform !== 'win32',
      env: { ...process.env, ...env }
    })
    let out = ''
    child.stdout.setEncoding('utf8').on('data', (d) => (out += d))
    child.stderr.setEncoding('utf8').on('data', (d) => (out += d))
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      killTree(child)
    }, timeoutMs)
    child.on('close', (code) => {
      clearTimeout(timer)
      resolveRun({ code: timedOut ? 'timeout' : code, out, ms: Date.now() - started, timedOut })
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      resolveRun({ code: 'error', out: `${out}${error.message}`, ms: Date.now() - started, timedOut })
    })
  })
}

const digest = (text) => createHash('sha256').update(text).digest('hex')

// specs를 하나씩 심고 되돌린다. 결과마다 onResult를 부르고, 끝에 { results, restored }를 낸다.
export async function runMutants(specs, { cwd = '.', timeoutMs = 900_000, dryRun = false, onResult } = {}) {
  const touched = new Map()
  const results = []
  for (const spec of specs) {
    const path = join(cwd, spec.file)
    let orig
    try {
      orig = readFileSync(path, 'utf8')
    } catch (error) {
      const result = { id: spec.id, result: 'SKIP', code: '-', ms: 0, summary: `파일 없음 (${error.code})` }
      results.push(result)
      onResult?.(result, spec)
      continue
    }
    if (!touched.has(path)) touched.set(path, digest(orig))
    const { text, problem } = applyMutation(orig, spec)
    let result
    if (problem) result = { id: spec.id, result: 'SKIP', code: '-', ms: 0, summary: problem }
    else if (dryRun) result = { id: spec.id, result: 'OK(dry-run)', code: '-', ms: 0, summary: '적용 가능' }
    else {
      let run
      try {
        writeFileSync(path, text, 'utf8')
        run = await runCommand(spec.oracle, { cwd, timeoutMs })
      } finally {
        writeFileSync(path, orig, 'utf8')
      }
      const verdict = run.code === 0 ? 'green' : 'red'
      result = { id: spec.id, result: verdict, code: run.code, ms: run.ms, summary: summarize(run.out) }
      if (spec.expect) result.expectation = verdict === spec.expect ? 'match' : `expected ${spec.expect}`
    }
    results.push(result)
    onResult?.(result, spec)
  }
  const restored = [...touched].every(([path, hash]) => digest(readFileSync(path, 'utf8')) === hash)
  return { results, restored }
}

export function readSpecs(path) {
  const specs = []
  readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (!line.trim() || line.trimStart().startsWith('//')) return
      try {
        specs.push(JSON.parse(line))
      } catch (error) {
        throw new Error(`spec ${i + 1}행 JSON 오류: ${error.message}`)
      }
    })
  return specs
}

async function main() {
  const argv = process.argv.slice(2)
  const value = (name, fallback) => {
    const i = argv.indexOf(name)
    return i >= 0 ? argv[i + 1] : fallback
  }
  const specPath = argv.find((a, i) => !a.startsWith('--') && !['--cwd', '--timeout'].includes(argv[i - 1]))
  if (!specPath) {
    console.error('사용: mutate.mjs <spec.jsonl> --cwd <dir> [--timeout 초] [--dry-run]')
    process.exit(2)
  }
  let specs
  try {
    specs = readSpecs(specPath)
  } catch (error) {
    console.error(error.message)
    process.exit(2)
  }
  console.log('id\t결과\texit\t요약')
  const { restored } = await runMutants(specs, {
    cwd: value('--cwd', '.'),
    timeoutMs: Number(value('--timeout', '900')) * 1000,
    dryRun: argv.includes('--dry-run'),
    onResult: (r) => {
      const verdict = r.expectation ? `${r.result} (${r.expectation === 'match' ? '기대 일치' : r.expectation})` : r.result
      console.log(`${r.id}\t${verdict}\t${r.code}\t${r.summary}`)
    }
  })
  console.error(`# 원복 확인: ${restored ? '모든 파일 원문 그대로' : '원문과 다른 파일 있음 — git status 확인'}`)
  process.exit(restored ? 0 : 1)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
