// 0335 AC17′ Electron driver — `check-list-attach.mjs` spawns this with `<out.json> <origin> <surface,...>`.
// Per list surface: rows of the first commit, the first page attaching in idle time, row mutations
// during 24 wheel steps inside it, then paging — jump to the end, see the edge row load and the
// next page attach — until the edge closes. Long tasks are collected over all of it.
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
    const listState = () => wc.executeJavaScript('window.__listState()')
    const settle = async () => {
      let state = await listState()
      for (let i = 0; i < 600 && state.edge === 'loading'; i++) {
        await sleep(50)
        state = await listState()
      }
      await sleep(200)
      return listState()
    }
    for (const surface of list.split(',')) {
      const rows = Number(surface.split('-').at(-1))
      await win.loadURL(origin + '/index.html')
      await sleep(200)
      const info = await wc.executeJavaScript(`window.__mount(${JSON.stringify(surface)})`)
      const t0 = Date.now()
      const firstPage = await settle()
      const attachMs = Date.now() - t0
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
      const wheeled = await listState()
      // Paging: reach the end until the edge row closes (or 10 tries).
      const loadsBefore = wheeled.edgeLoads
      const pages = []
      let state = wheeled
      for (let i = 0; i < 10 && state.edge !== 'end' && state.progressive !== null; i++) {
        await wc.executeJavaScript('window.__toEnd()')
        for (let k = 0; k < 40; k++) {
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
        state = await settle()
        pages.push(state.progressive)
      }
      const paged = await listState()
      await wc.executeJavaScript('window.__themeFlip()')
      await sleep(300)
      const theme = (await listState()).longTasks
      records.push({
        surface,
        rows,
        error: info.error,
        attachMs,
        attached: firstPage,
        rowMutations: wheeled.rowMutations,
        pages,
        edgeLoads: paged.edgeLoads - loadsBefore,
        final: {
          progressive: paged.progressive,
          edge: paged.edge,
          longTasks: paged.longTasks,
          longTaskAt: paged.longTaskAt
        },
        themeLongTasks: theme
      })
    }
    writeFileSync(out, JSON.stringify(records))
    console.log('OO_RESULT ok')
  } catch (error) {
    console.log('OO_RESULT ' + JSON.stringify({ error: String(error?.stack ?? error) }))
  }
  app.quit()
})
