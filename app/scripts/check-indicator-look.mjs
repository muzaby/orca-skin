#!/usr/bin/env node
// 0335 R-06 `look` — 진행 표시(광택 글자 · 경고등 · 스파크 스피너)가 0335 이전과 같아 보이는지
// Electron 화소로 비교한다. 기준 트리는 git worktree 로 꺼낸다(기본 `ed0dc39`, `--base <ref>`).
// 판정: 광택 띠 중심 ±8%(상자 폭) · 경고등 바깥 반지름 ±1px · 스파크 99% 화소가 8 이내 ·
// 감속 모션 광택 99% 화소가 8 이내. Linux: `xvfb-run -a node scripts/check-indicator-look.mjs`.
// 종료 코드: 0 통과 · 1 실패/실행 실패 · 3 Electron 바이너리 없음.
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { resolveElectron } from './check-transcript-selection.mjs'
import { probeSource } from './indicator-look/fixture.mjs'
import { BEACON_PHASES, judgeLook } from './indicator-look/judge.mjs'

const APP = fileURLToPath(new URL('../', import.meta.url))

async function serveTree(appDir, variant) {
  const { build, preview } = await import('vite')
  const { default: tailwindcss } = await import('@tailwindcss/vite')
  const entry = join(appDir, 'scripts', `.look-probe-${variant}.tsx`)
  writeFileSync(entry, probeSource(variant))
  const dist = mkdtempSync(join(os.tmpdir(), 'oo-look-'))
  const config = { root: appDir, configFile: false, logLevel: 'silent' }
  try {
    await build({
      ...config,
      build: {
        outDir: dist,
        target: 'esnext',
        rollupOptions: { input: entry, output: { entryFileNames: 'probe.js' } }
      },
      esbuild: { jsx: 'automatic' },
      resolve: { alias: { '@renderer': join(appDir, 'src/renderer/src') } },
      plugins: [tailwindcss()]
    })
  } finally {
    rmSync(entry, { force: true })
  }
  writeFileSync(
    join(dist, 'index.html'),
    '<!doctype html><meta charset="utf-8"><div id="root"></div><script type="module" src="/probe.js"></script>'
  )
  const server = await preview({
    ...config,
    build: { outDir: dist },
    preview: { host: '127.0.0.1', port: 0 }
  })
  return {
    origin: server.resolvedUrls.local[0].replace(/\/$/, ''),
    close: async () => {
      await server.close()
      rmSync(dist, { recursive: true, force: true })
    }
  }
}

function decode(shot) {
  const map = (o) =>
    Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Buffer.from(v, 'base64')]))
  return {
    ...shot,
    shimmer: map(shot.shimmer),
    beacon: map(shot.beacon),
    spark: map(shot.spark),
    still: Buffer.from(shot.still, 'base64'),
    reduced: Buffer.from(shot.reduced, 'base64'),
    ink2: Buffer.from(shot.ink2, 'base64')
  }
}

async function main(argv) {
  const at = argv.indexOf('--base')
  const ref = at >= 0 ? argv[at + 1] : 'ed0dc39'
  let binary
  try {
    binary = resolveElectron()
  } catch (error) {
    console.error('[indicator-look] 환경 없음 — ' + error)
    return 3
  }
  const work = mkdtempSync(join(os.tmpdir(), 'oo-look-base-'))
  const tree = join(work, 'tree')
  const servers = []
  try {
    execFileSync('git', ['worktree', 'add', '-q', '--detach', tree, ref], { cwd: APP })
    symlinkSync(join(APP, 'node_modules'), join(tree, 'app', 'node_modules'))
    writeSync(2, '[indicator-look] base tree ready\n')
    servers.push(await serveTree(join(tree, 'app'), 'base'))
    writeSync(2, '[indicator-look] base served\n')
    servers.push(await serveTree(APP, 'current'))
    writeSync(2, '[indicator-look] current served\n')
    const out = join(work, 'shots.json')
    const main = fileURLToPath(new URL('./indicator-look/electron-main.mjs', import.meta.url))
    const args = [main, out, servers[0].origin, servers[1].origin]
    if (process.platform === 'linux' && process.getuid?.() === 0) args.unshift('--no-sandbox')
    const line = await new Promise((resolve, reject) => {
      const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'] })
      let text = ''
      child.stdout.setEncoding('utf8').on('data', (d) => (text += d))
      child.stderr.setEncoding('utf8').on('data', (d) => {
        for (const l of d.split('\n')) if (l.startsWith('[look-driver]')) writeSync(2, l + '\n')
      })
      child.on('error', reject)
      child.on('close', () =>
        resolve(text.split('\n').find((l) => l.startsWith('OO_RESULT ')) ?? '')
      )
    })
    if (line !== 'OO_RESULT ok') throw new Error('driver failed: ' + line)
    const shots = JSON.parse(readFileSync(out, 'utf8'))
    const keep = argv.indexOf('--keep')
    if (keep >= 0) writeFileSync(argv[keep + 1], JSON.stringify(shots))
    const verdict = judgeLook(decode(shots.base), decode(shots.current), {
      beaconPhases: BEACON_PHASES
    })
    for (const r of verdict.rows)
      console.log(
        `${r.ok ? 'ok  ' : 'FAIL'} ${r.what.padEnd(23)} ${String(r.phase ?? '').padEnd(5)} ` +
          ('share' in r
            ? `same ${(r.share * 100).toFixed(2)}% (≥ ${r.limit * 100}%)`
            : `base ${r.base?.toFixed?.(1) ?? r.base} · current ${r.current?.toFixed?.(1) ?? r.current} (±${r.limit.toFixed(1)})`)
      )
    return verdict.pass ? 0 : 1
  } catch (error) {
    console.error('[indicator-look] 실행 실패 — ' + (error.stack ?? error))
    return 1
  } finally {
    for (const s of servers) await s.close()
    try {
      execFileSync('git', ['worktree', 'remove', '--force', tree], { cwd: APP })
    } catch {
      // already gone
    }
    rmSync(work, { recursive: true, force: true })
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
  main(process.argv.slice(2)).then((code) => (process.exitCode = code))
