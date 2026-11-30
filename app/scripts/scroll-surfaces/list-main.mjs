// 0335 AC17 Electron driver — `check-list-attach.mjs` spawns this with `<out.json> <origin> <surface,...>`.
// Per list surface: rows on the first frame, rows attached over idle time with the long tasks
// seen meanwhile, then row mutations during 24 wheel steps.
import { app, BrowserWindow } from 'electron'
import { writeFileSync } from 'node:fs'

const [out, origin, list] = process.argv.slice(-3)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

app.commandLine.appendSwitch('no-sandbox')
app.whenReady().then(async () => {
  const records = []
  try {
    const win = new BrowserWindow({ width: 1100, height: 720, show: true })
    const wc = win.webContents
    for (const surface of list.split(',')) {
      const rows = Number(surface.split('-').at(-1))
      await win.loadURL(origin + '/index.html')
      await sleep(200)
      const info = await wc.executeJavaScript(`window.__mount(${JSON.stringify(surface)})`)
      const t0 = Date.now()
      let state = await wc.executeJavaScript('window.__listState()')
      for (let i = 0; i < 600 && state.progressive !== null && state.progressive < rows; i++) {
        await sleep(100)
        state = await wc.executeJavaScript('window.__listState()')
      }
      const attachMs = Date.now() - t0
      await sleep(300)
      const attached = await wc.executeJavaScript('window.__listState()')
      await wc.executeJavaScript('window.__resetRowMutations()')
      for (let i = 0; i < 24; i++) {
        wc.sendInputEvent({
          type: 'mouseWheel',
          x: info.x,
          y: info.y,
          deltaX: 0,
          deltaY: -60,
          canScroll: true
        })
        await sleep(30)
      }
      await sleep(400)
      const wheeled = await wc.executeJavaScript('window.__listState()')
      await wc.executeJavaScript('window.__themeFlip()')
      await sleep(300)
      const theme = (await wc.executeJavaScript('window.__listState()')).longTasks
      records.push({
        attachMs,
        surface,
        rows,
        error: info.error,
        attached,
        rowMutations: wheeled.rowMutations,
        themeLongTasks: theme,
        scrolled: (await wc.executeJavaScript('window.__scrollTop()')) - info.scrollTop
      })
    }
    writeFileSync(out, JSON.stringify(records))
    console.log('OO_RESULT ok')
  } catch (error) {
    console.log('OO_RESULT ' + JSON.stringify({ error: String(error?.stack ?? error) }))
  }
  app.quit()
})
