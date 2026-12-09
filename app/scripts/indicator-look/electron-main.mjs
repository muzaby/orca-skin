// 0335 R-06 `look` Electron driver — `check-indicator-look.mjs` spawns this with
// `<out.json> <base origin> <current origin>`. Freezes every animation at fixed times and
// captures each indicator box as a BGRA bitmap (base64).
import { app, BrowserWindow } from 'electron'
import { writeFileSync, writeSync } from 'node:fs'
const log = (m) => writeSync(2, '[look-driver] ' + m + '\n')

const [out, baseOrigin, currentOrigin] = process.argv.slice(-3)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const PHASES = {
  shimmer: [200, 600, 1000, 1400],
  beacon: [0, 300, 600, 900, 1120, 1400],
  spark: [0, 960, 1920, 2880, 3840]
}

app.commandLine.appendSwitch('no-sandbox')
app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.whenReady().then(async () => {
  const result = {}
  try {
    log('ready')
    const win = new BrowserWindow({ width: 700, height: 300, show: true })
    const wc = win.webContents
    const dbg = wc.debugger
    dbg.attach('1.3')
    const grab = async (rect) => {
      const image = await wc.capturePage(rect)
      const size = image.getSize()
      return { data: image.toBitmap().toString('base64'), width: size.width, height: size.height }
    }
    for (const [variant, origin] of [
      ['base', baseOrigin],
      ['current', currentOrigin]
    ]) {
      await win.loadURL(origin + '/index.html')
      // Emulation needs a loaded page; clear the previous variant's reduced-motion first.
      await dbg.sendCommand('Emulation.setEmulatedMedia', { features: [] })
      await win.loadURL(origin + '/index.html')
      log(variant + ' loaded')
      log(
        variant +
          ' animations ' +
          JSON.stringify(await wc.executeJavaScript('window.__animations()'))
      )
      await sleep(600)
      const rects = await wc.executeJavaScript('window.__rects()')
      const shot = { shimmer: {}, beacon: {}, spark: {}, pulse: {}, width: {}, height: {} }
      for (const [what, phases] of Object.entries(PHASES))
        for (const t of phases) {
          await wc.executeJavaScript(`window.__freeze(${t})`)
          await sleep(80)
          const g = await grab(rects[what])
          shot[what][t] = g.data
          if (what === 'beacon') shot.pulse[t] = await wc.executeJavaScript('window.__pulse()')
          shot.width[what] = g.width
          shot.height[what] = g.height
        }
      shot.still = (await grab(rects['shimmer-static'])).data
      const bg = await grab({ x: rects.beacon.x, y: rects.beacon.y, width: 2, height: 2 })
      const px = Buffer.from(bg.data, 'base64')
      shot.background = [px[0], px[1], px[2]]
      await dbg.sendCommand('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: 'reduce' }]
      })
      await win.loadURL(origin + '/index.html')
      log(variant + ' reduced loaded')
      await sleep(600)
      shot.reduced = (await grab(rects.shimmer)).data
      shot.ink2 = (await grab(rects['shimmer-ink2'])).data
      result[variant] = shot
    }
    writeFileSync(out, JSON.stringify(result))
    console.log('OO_RESULT ok')
  } catch (error) {
    console.log('OO_RESULT ' + JSON.stringify({ error: String(error?.stack ?? error) }))
  }
  app.quit()
})
