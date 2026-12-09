// 0335 AC4 Electron driver — `check-composer-align.mjs` spawns this with `<out.json> <origin>`.
// Mounts the real chat tile composer with a 60-line draft and samples, every frame, the
// decoration projection offset against the textarea scrollTop during wheel, PageDown, caret
// movement, typing at the end and a Korean IME composition (CDP Input.imeSetComposition).
import { app, BrowserWindow } from 'electron'
import { writeFileSync } from 'node:fs'

const [out, origin] = process.argv.slice(-2)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

app.commandLine.appendSwitch('no-sandbox')
app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.whenReady().then(async () => {
  const phases = []
  try {
    const win = new BrowserWindow({ width: 1100, height: 720, show: true })
    const wc = win.webContents
    const dbg = wc.debugger
    dbg.attach('1.3')
    await win.loadURL(origin + '/index.html')
    await sleep(200)
    await wc.executeJavaScript(`window.__mount('composer')`)
    if (process.env.OO_PROBE_EVAL) await wc.executeJavaScript(process.env.OO_PROBE_EVAL)
    const at = await wc.executeJavaScript('window.__focusComposerEnd()')
    await sleep(200)
    const phase = async (name, action) => {
      await wc.executeJavaScript('window.__alignStart()')
      await action()
      await sleep(250)
      const samples = await wc.executeJavaScript('window.__alignStop()')
      phases.push({ name, samples })
    }
    const key = async (keyCode, n) => {
      for (let i = 0; i < n; i++) {
        wc.sendInputEvent({ type: 'keyDown', keyCode })
        wc.sendInputEvent({ type: 'keyUp', keyCode })
        await sleep(40)
      }
    }
    await phase('wheel', async () => {
      for (let i = 0; i < 10; i++) {
        wc.sendInputEvent({
          type: 'mouseWheel',
          x: at.x,
          y: at.y,
          deltaX: 0,
          deltaY: 60,
          canScroll: true
        })
        await sleep(30)
      }
    })
    await phase('pageDown', () => key('PageDown', 3))
    await phase('caretUp', () => key('Up', 25))
    await phase('typeAtEnd', async () => {
      await key('End', 1)
      await wc.executeJavaScript('window.__focusComposerEnd()')
      for (const ch of 'typed at the end') {
        wc.sendInputEvent({ type: 'char', keyCode: ch })
        await sleep(25)
      }
      await key('Enter', 2)
    })
    await phase('ime', async () => {
      await wc.executeJavaScript('window.__focusComposerEnd()')
      for (const text of ['ㅎ', '하', '한', '한ㄱ', '한그', '한글']) {
        await dbg.sendCommand('Input.imeSetComposition', {
          text,
          selectionStart: text.length,
          selectionEnd: text.length
        })
        await sleep(60)
      }
      await dbg.sendCommand('Input.insertText', { text: '한글' })
    })
    writeFileSync(out, JSON.stringify(phases))
    console.log('OO_RESULT ok')
  } catch (error) {
    console.log('OO_RESULT ' + JSON.stringify({ error: String(error?.stack ?? error) }))
  }
  app.quit()
})
