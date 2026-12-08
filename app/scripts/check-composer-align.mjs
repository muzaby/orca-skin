#!/usr/bin/env node
// 0335 AC4 — 컴포저 장식(칩 배경)이 textarea 와 함께 움직이는지 Electron 에서 매 프레임 잰다.
// 장식 투영 상자의 위치 − 장식 viewport 위치 + textarea.scrollTop 이 0 이어야 칩이 글자 위에
// 있다. 휠 · PageDown · caret 이동 · 끝에서 타이핑 · 한국어 IME 조합 단계마다 모든 프레임
// |편차| ≤ 1px 이면 통과. Linux: `xvfb-run -a node scripts/check-composer-align.mjs`.
// 종료 코드: 0 통과 · 1 실패/실행 실패 · 3 Electron 바이너리 없음.
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { resolveElectron, serveProbe } from './check-transcript-selection.mjs'

/** Every phase must have samples and at least one phase must have scrolled; |dev| ≤ 1 everywhere. */
export function judgeAlign(phases, limit = 1) {
  const rows = phases.map((p) => {
    const devs = p.samples.map((s) => Math.abs(s.dev))
    const moved = new Set(p.samples.map((s) => Math.round(s.scrollTop))).size > 1
    return {
      name: p.name,
      frames: p.samples.length,
      moved,
      maxDev: devs.length ? Math.max(...devs) : null,
      ok: devs.length > 0 && Math.max(...devs) <= limit
    }
  })
  return { rows, pass: rows.length > 0 && rows.every((r) => r.ok) && rows.some((r) => r.moved) }
}

async function main() {
  let binary
  try {
    binary = resolveElectron()
  } catch (error) {
    console.error('[composer-align] 환경 없음 — ' + error)
    return 3
  }
  const served = await serveProbe('scroll-surfaces')
  const work = mkdtempSync(join(os.tmpdir(), 'oo-align-'))
  try {
    const out = join(work, 'phases.json')
    const main = fileURLToPath(new URL('./scroll-surfaces/composer-main.mjs', import.meta.url))
    const args = [main, out, served.origin]
    if (process.platform === 'linux' && process.getuid?.() === 0) args.unshift('--no-sandbox')
    const line = await new Promise((resolve, reject) => {
      const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'ignore'] })
      let text = ''
      child.stdout.setEncoding('utf8').on('data', (d) => (text += d))
      child.on('error', reject)
      child.on('close', () =>
        resolve(text.split('\n').find((l) => l.startsWith('OO_RESULT ')) ?? '')
      )
    })
    if (line !== 'OO_RESULT ok') throw new Error('driver failed: ' + line)
    const verdict = judgeAlign(JSON.parse(readFileSync(out, 'utf8')))
    for (const r of verdict.rows)
      console.log(
        `${r.ok ? 'ok  ' : 'FAIL'} ${r.name.padEnd(10)} frames ${r.frames} · moved ${r.moved} · max |dev| ${r.maxDev?.toFixed(2)}px (≤ 1)`
      )
    return verdict.pass ? 0 : 1
  } catch (error) {
    console.error('[composer-align] 실행 실패 — ' + (error.stack ?? error))
    return 1
  } finally {
    await served.close()
    rmSync(work, { recursive: true, force: true })
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  main().then((code) => (process.exitCode = code))
