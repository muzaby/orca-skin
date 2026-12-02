#!/usr/bin/env node
// 0335 AC10 — 공급자 32개 설정 모달의 Rail 이 휠로 마지막 항목까지 가고, Tab 으로 마지막
// 항목에 초점이 가면 보이는지 Electron 에서 확인한다. (Rail 의 합성 판정은
// `check-scroll-surfaces.mjs` 의 `settingsRail` 표면.) Linux: `xvfb-run -a node scripts/check-settings-rail.mjs`.
// 종료 코드: 0 통과 · 1 실패/실행 실패 · 3 Electron 바이너리 없음.
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { resolveElectron, serveProbe } from './check-transcript-selection.mjs'

/** The Rail overflows, the wheel reaches its end with the last item visible, Tab lands on it visibly. */
export function judgeRail({ start, wheeled, tabbed }) {
  const checks = {
    overflows: start.max > 0 && start.items >= 32,
    wheelReachesEnd: Math.abs(wheeled.scrollTop - wheeled.max) <= 1 && wheeled.lastVisible,
    tabShowsLast: tabbed.lastFocused && tabbed.lastVisible
  }
  return { checks, pass: Object.values(checks).every(Boolean) }
}

async function main() {
  let binary
  try {
    binary = resolveElectron()
  } catch (error) {
    console.error('[settings-rail] 환경 없음 — ' + error)
    return 3
  }
  const served = await serveProbe('scroll-surfaces')
  const work = mkdtempSync(join(os.tmpdir(), 'oo-rail-'))
  try {
    const out = join(work, 'rail.json')
    const main = fileURLToPath(new URL('./scroll-surfaces/rail-main.mjs', import.meta.url))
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
    const state = JSON.parse(readFileSync(out, 'utf8'))
    const verdict = judgeRail(state)
    console.log(`[settings-rail] items ${state.start.items} · max scroll ${state.start.max}px`)
    for (const [k, v] of Object.entries(verdict.checks)) console.log(`${v ? 'ok  ' : 'FAIL'} ${k}`)
    return verdict.pass ? 0 : 1
  } catch (error) {
    console.error('[settings-rail] 실행 실패 — ' + (error.stack ?? error))
    return 1
  } finally {
    await served.close()
    rmSync(work, { recursive: true, force: true })
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  main().then((code) => (process.exitCode = code))
