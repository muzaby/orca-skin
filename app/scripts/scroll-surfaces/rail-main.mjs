// 0335 AC10 Electron driver — `check-settings-rail.mjs` spawns this with `<out.json> <origin>`.
// Settings modal with 32 providers: wheel the Rail to its end, then Tab from the first item to
// the last, recording whether the last item is visible each time.
import { app, BrowserWindow } from 'electron'
import { writeFileSync } from 'node:fs'

const [out, origin] = process.argv.slice(-2)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

app.commandLine.appendSwitch('no-sandbox')
app.whenReady().then(async () => {
  try {
    const win = new BrowserWindow({ width: 1100, height: 720, show: true })
    const wc = win.webContents
    await win.loadURL(origin + '/index.html')
    await sleep(200)
    await wc.executeJavaScript(`window.__mount('settingsRail')`)
    const start = await wc.executeJavaScript('window.__railState()')
    for (let i = 0; i < 40; i++) {
      wc.sendInputEvent({
        type: 'mouseWheel',
        x: start.firstAt.x,
        y: start.firstAt.y,
        deltaX: 0,
        deltaY: -60,
        canScroll: true
      })
      await sleep(30)
    }
    await sleep(300)
    const wheeled = await wc.executeJavaScript('window.__railState()')
    await wc.executeJavaScript('window.__focusRailFirst()')
    await sleep(100)
    for (let i = 1; i < start.items; i++) {
      wc.sendInputEvent({ type: 'keyDown', keyCode: 'Tab' })
      wc.sendInputEvent({ type: 'keyUp', keyCode: 'Tab' })
      await sleep(30)
    }
    await sleep(300)
    const tabbed = await wc.executeJavaScript('window.__railState()')
    writeFileSync(out, JSON.stringify({ start, wheeled, tabbed }))
    console.log('OO_RESULT ok')
  } catch (error) {
    console.log('OO_RESULT ' + JSON.stringify({ error: String(error?.stack ?? error) }))
  }
  app.quit()
})
