// 0335 AC16 Electron driver — `check-scroll-surface-colors.mjs` spawns this with
// `<out.json> <origin> <surface,...>`. For every scroll box whose opaque background 0335 added,
// in light and dark, captures it as-is and with the background forced transparent (the
// pre-0335 look) and counts pixels that differ by more than 1 level.
import { app, BrowserWindow } from 'electron'
import { writeFileSync, writeSync } from 'node:fs'

const [out, origin, list] = process.argv.slice(-3)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const log = (m) => writeSync(2, '[colors-driver] ' + m + '\n')
const frames = (wc) =>
  wc.executeJavaScript(
    'new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))))'
  )

function compare(a, b) {
  const x = a.toBitmap()
  const y = b.toBitmap()
  const { width } = a.getSize()
  let differ = 0
  let maxDiff = 0
  let sample = null
  const where = []
  for (let i = 0; i < Math.min(x.length, y.length); i += 4) {
    const d = Math.max(
      Math.abs(x[i] - y[i]),
      Math.abs(x[i + 1] - y[i + 1]),
      Math.abs(x[i + 2] - y[i + 2])
    )
    if (d > 1) {
      differ++
      maxDiff = Math.max(maxDiff, d)
      const p = i / 4
      if (where.length < 12) where.push([p % width, Math.floor(p / width)])
      if (!sample) sample = { now: [x[i + 2], x[i + 1], x[i]], before: [y[i + 2], y[i + 1], y[i]] }
    }
  }
  return { differ, maxDiff, total: x.length / 4, size: a.getSize(), sample, where }
}

app.commandLine.appendSwitch('no-sandbox')
app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.whenReady().then(async () => {
  const records = []
  try {
    const win = new BrowserWindow({ width: 1100, height: 720, show: true })
    const wc = win.webContents
    for (const surface of list.split(',')) {
      for (const theme of ['light', 'dark']) {
        await win.loadURL(origin + '/index.html')
        await sleep(200)
        await wc.executeJavaScript(`window.__mount(${JSON.stringify(surface)})`)
        // Triage / sensitivity hook, same as the scroll-surface driver.
        if (process.env.OO_PROBE_EVAL) await wc.executeJavaScript(process.env.OO_PROBE_EVAL)
        await wc.executeJavaScript(
          `document.documentElement.setAttribute('data-theme', ${JSON.stringify(theme)})`
        )
        await frames(wc)
        await sleep(150)
        const boxes = await wc.executeJavaScript('window.__surfaceBoxes()')
        for (const box of boxes) {
          const rect = { x: box.x, y: box.y, width: box.width, height: box.height }
          const now = await wc.capturePage(rect)
          await wc.executeJavaScript(`window.__transparent(${box.id}, true)`)
          await frames(wc)
          const before = await wc.capturePage(rect)
          await wc.executeJavaScript(`window.__transparent(${box.id}, false)`)
          await frames(wc)
          records.push({ surface, theme, selector: box.selector, ...compare(now, before) })
        }
        log(`${surface} ${theme} boxes ${boxes.length}`)
      }
    }
    writeFileSync(out, JSON.stringify(records))
    console.log('OO_RESULT ok')
  } catch (error) {
    console.log('OO_RESULT ' + JSON.stringify({ error: String(error?.stack ?? error) }))
  }
  app.quit()
})
