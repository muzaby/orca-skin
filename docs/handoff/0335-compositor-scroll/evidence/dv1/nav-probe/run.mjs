// Temporary design-turn driver (0335): node scripts/nav-scroll-probe/run.mjs <electron-binary>
import { spawn } from 'node:child_process'
import { writeFileSync, mkdtempSync } from 'node:fs'
import { join } from 'node:path'
import os from 'node:os'
import { serveProbe } from '../check-transcript-selection.mjs'

const binary = process.argv[2]
const served = await serveProbe('nav-scroll-probe')
const dir = mkdtempSync(join(os.tmpdir(), 'oo-nav-'))
const main = join(dir, 'main.cjs')
writeFileSync(
  main,
  `
const { app, BrowserWindow } = require('electron')
app.commandLine.appendSwitch('no-sandbox')
const ORIGIN = ${JSON.stringify(served.origin)}
const STEPS = (process.env.BISECT || '').split(',').filter(Boolean)
const SURF = process.env.SURF || 'navStatic'
const CASES = STEPS.length ? STEPS.flatMap((s) => [0,1].map(() => [SURF, process.env.POINTER === '1', process.env.PAUSE === '1', s])) : [
  ['navVirtual', true, false], ['navVirtual', false, false], ['navVirtual', true, true],
  ['navStatic', true, false], ['navStatic', true, true],
  ['projects', true, false], ['projects', true, true],
  ['artifacts', true, false], ['artifacts', true, true]
]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function trace(dbg, ms, action) {
  const chunks = []
  const onMsg = (_e, m, p) => { if (m === 'Tracing.dataCollected') chunks.push(...p.value) }
  dbg.on('message', onMsg)
  await dbg.sendCommand('Tracing.start', { traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink.user_timing', 'cc', 'disabled-by-default-devtools.timeline.frame'] } })
  await action()
  await sleep(ms)
  const done = new Promise((r) => { const f = (_e, m) => { if (m === 'Tracing.tracingComplete') { dbg.removeListener('message', f); r() } }; dbg.on('message', f) })
  await dbg.sendCommand('Tracing.end'); await done
  dbg.removeListener('message', onMsg)
  return chunks
}
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1100, height: 700, show: true, webPreferences: { sandbox: true, contextIsolation: false } })
  await win.loadURL(ORIGIN + '/index.html')
  const wc = win.webContents
  const dbg = wc.debugger; dbg.attach('1.3')
  for (const [name, pointer, pause, step] of CASES) {
    await win.loadURL(ORIGIN + '/index.html')
    await sleep(300)
    if (pause) await wc.executeJavaScript('window.__hoverPause()')
    const info = await wc.executeJavaScript(\`window.__mount(\${JSON.stringify(name)})\`)
    if (!info) { console.log(JSON.stringify({ name, error: 'no scroller' })); continue }
    const bisectInfo = step ? await wc.executeJavaScript('window.__bisect(' + JSON.stringify(step) + ')') : undefined
    await sleep(100)
    let layers = []
    const onL = (_e, m, p) => { if (m === 'LayerTree.layerTreeDidChange' && p.layers) layers = p.layers }
    dbg.on('message', onL)
    await dbg.sendCommand('LayerTree.enable')
    await wc.executeJavaScript('document.body.offsetHeight; new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    await sleep(200)
    const reasons = new Set()
    for (const l of layers) { try { const r = await dbg.sendCommand('LayerTree.compositingReasons', { layerId: l.layerId }); for (const id of r.compositingReasonIds || []) reasons.add(id) } catch {} }
    const scrollRects = [...new Set(layers.flatMap((l) => (l.scrollRects || []).map((r) => r.type)))]
    dbg.removeListener('message', onL)
    await dbg.sendCommand('LayerTree.disable')
    const ev = await trace(dbg, 900, async () => {
      for (let i = 0; i < 24; i++) {
        if (pointer) wc.sendInputEvent({ type: 'mouseMove', x: info.x, y: info.y })
        wc.sendInputEvent({ type: 'mouseWheel', x: info.x, y: info.y, deltaX: 0, deltaY: -(Number(process.env.DELTA) || 60), canScroll: true })
        await sleep(30)
      }
    })
    const count = (n) => ev.filter((e) => e.name === n && e.ph !== 'E').length
    const frames = ev.filter((e) => e.name === 'BeginMainFrame' || e.name === 'BeginFrame').map((e) => e.ts).sort((a, b) => a - b)
    const marks = ev.filter((e) => e.cat && e.cat.includes('blink.user_timing') && /^oo:/.test(e.name)).map((e) => ({ n: e.name, ts: e.ts }))
    const paintTs = ev.filter((e) => e.name === 'Paint').map((e) => e.ts)
    const bucket = (ts) => { let k = -1; for (let i = 0; i < frames.length; i++) { if (frames[i] <= ts) k = i; else break } return k }
    const paintFrames = new Set(paintTs.map(bucket))
    const markFrames = new Map()
    for (const m of marks) { const b = bucket(m.ts); markFrames.set(b, (markFrames.get(b) || new Set()).add(m.n)) }
    let unattributed = 0, rowsFrames = 0, hoverFrames = 0
    for (const f of paintFrames) { const s = markFrames.get(f); if (!s) unattributed++; else { if (s.has('oo:rows')) rowsFrames++; if (s.has('oo:hover')) hoverFrames++ } }
    const top = await wc.executeJavaScript('window.__scrollTop()')
    console.log(JSON.stringify({ name, step, bisectInfo, pointer, hoverPause: pause, scroller: info.selector, scrollHeight: info.scrollHeight, scrolledTo: top, scrollRects, forced: [...reasons].filter((r) => /WillChange|3D|Backface|Perspective/.test(r)), reasons: [...reasons].sort(), paint: count('Paint'), layout: count('Layout'), style: count('UpdateLayoutTree'), js: count('FunctionCall') + count('EventDispatch'), raster: count('RasterTask'), mainScrollUpdate: ev.filter((e) => e.name === 'ScrollLayer' || e.name === 'UpdateScrollOffset').length, commits: count('Commit'), prepaint: count('PrePaint'), paintFrames: paintFrames.size, rowMountMarks: marks.filter((m) => m.n === 'oo:rows').length, paintFramesWithRowMount: rowsFrames, paintFramesWithHoverToggle: hoverFrames, paintFramesOther: unattributed }))
  }
  app.quit()
})
`
)
const child = spawn('xvfb-run', ['-a', binary, '--no-sandbox', main], { stdio: ['ignore', 'pipe', 'ignore'], env: process.env })
let out = ''
child.stdout.on('data', (d) => (out += d))
await new Promise((r) => child.on('exit', r))
await served.close()
process.stdout.write(out.split('\n').filter((l) => l.startsWith('{')).join('\n') + '\n')
