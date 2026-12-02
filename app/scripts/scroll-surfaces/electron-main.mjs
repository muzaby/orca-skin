// 0335 ΔV6 EP-12′ Electron driver — `check-scroll-surfaces.mjs` spawns this with
// `<origin> <surface,...> <steps>`. Prints one `OO_RESULT <json>` line.
//
// Per surface: K1 scroll rects and K2 compositing reasons (CDP LayerTree), K3/K4 a wheel trace
// with frames bucketed by BeginMainFrame and the probe's oo:rows/oo:hover marks, K5 an idle trace.
import { app, BrowserWindow } from 'electron'

const [origin, list, stepArg] = process.argv.slice(-3)
const STEPS = Number(stepArg) || 24
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const CATEGORIES = [
  'devtools.timeline',
  'disabled-by-default-devtools.timeline',
  'disabled-by-default-devtools.timeline.frame',
  'blink.user_timing',
  'cc'
]

async function trace(dbg, settleMs, action) {
  const chunks = []
  const onMessage = (_e, method, params) => {
    if (method === 'Tracing.dataCollected') chunks.push(...params.value)
  }
  dbg.on('message', onMessage)
  await dbg.sendCommand('Tracing.start', { traceConfig: { includedCategories: CATEGORIES } })
  await action()
  await sleep(settleMs)
  const done = new Promise((resolve) => {
    const finish = (_e, method) => {
      if (method !== 'Tracing.tracingComplete') return
      dbg.removeListener('message', finish)
      resolve()
    }
    dbg.on('message', finish)
  })
  await dbg.sendCommand('Tracing.end')
  await done
  dbg.removeListener('message', onMessage)
  return chunks
}

/** Frames (BeginMainFrame) that ran Paint / Layout, each with the marks seen in it. */
function frames(events) {
  // DevTools names the main-thread frame `BeginMainThreadFrame`; cc names it `BeginMainFrame`.
  // With neither, every event is its own frame (fail-closed — never one shared bucket).
  let starts = events
    .filter(
      (e) => (e.name === 'BeginMainThreadFrame' || e.name === 'BeginMainFrame') && e.ph !== 'E'
    )
    .map((e) => e.ts)
    .sort((a, b) => a - b)
  if (!starts.length) starts = events.map((e) => e.ts).sort((a, b) => a - b)
  const bucket = (ts) => {
    let k = -1
    for (let i = 0; i < starts.length; i++) {
      if (starts[i] <= ts) k = i
      else break
    }
    return k
  }
  const marks = new Map()
  for (const e of events) {
    if (!e.cat || !e.cat.includes('blink.user_timing') || !/^oo:/.test(e.name)) continue
    const b = bucket(e.ts)
    marks.set(b, (marks.get(b) || new Set()).add(e.name))
  }
  const collect = (name) => {
    const seen = new Map()
    for (const e of events) {
      if (e.name !== name || e.ph === 'E') continue
      const b = bucket(e.ts)
      if (seen.has(b)) continue
      // Markers up to two frames back: a mounted row is measured (ResizeObserver) and repainted
      // a frame or two after the mutation that mounted it — same window as K4's raster.
      const m = new Set([
        ...(marks.get(b) || []),
        ...(marks.get(b - 1) || []),
        ...(marks.get(b - 2) || [])
      ])
      seen.set(b, { rows: m.has('oo:rows'), hover: m.has('oo:hover'), nodes: [] })
    }
    for (const e of events) {
      if (e.name !== name || e.ph === 'E') continue
      const id = e.args && e.args.data && e.args.data.nodeId
      const frame = seen.get(bucket(e.ts))
      if (id && frame && !frame.nodes.includes(id)) frame.nodes.push(id)
    }
    return [...seen.values()]
  }
  const raw = (name) => events.filter((e) => e.name === name && e.ph !== 'E').length
  // K4 counts raster that no row mount explains (a row mount must raster its new rows).
  const rowFrame = (b) =>
    (marks.get(b) || new Set()).has('oo:rows') ||
    (marks.get(b - 1) || new Set()).has('oo:rows') ||
    (marks.get(b - 2) || new Set()).has('oo:rows')
  const rasterOutsideRows = events.filter(
    (e) => e.name === 'RasterTask' && e.ph !== 'E' && !rowFrame(bucket(e.ts))
  ).length
  return {
    rasterOutsideRows,
    paint: collect('Paint'),
    layout: collect('Layout'),
    frames: starts.length,
    paintEvents: raw('Paint'),
    layoutEvents: raw('Layout')
  }
}

async function layerFacts(dbg, wc) {
  let layers = []
  const onLayers = (_e, method, params) => {
    if (method === 'LayerTree.layerTreeDidChange' && params.layers) layers = params.layers
  }
  dbg.on('message', onLayers)
  await dbg.sendCommand('DOM.getDocument', { depth: 0 })
  await dbg.sendCommand('LayerTree.enable')
  await wc.executeJavaScript(
    'document.body.offsetHeight; new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))'
  )
  await sleep(200)
  dbg.removeListener('message', onLayers)
  const owner = async (layer, rect) => {
    if (layer.backendNodeId) {
      try {
        const { object } = await dbg.sendCommand('DOM.resolveNode', {
          backendNodeId: layer.backendNodeId
        })
        const { result } = await dbg.sendCommand('Runtime.callFunctionOn', {
          objectId: object.objectId,
          functionDeclaration: 'function () { return window.__describeNode.call(this) }',
          returnByValue: true
        })
        if (result && typeof result.value === 'string') return result.value
      } catch {
        // fall through to the rect
      }
    }
    const x = Math.round(layer.offsetX + rect.x + rect.width / 2)
    const y = Math.round(layer.offsetY + rect.y + Math.min(rect.height / 2, 40))
    return wc.executeJavaScript(`window.__describeAt(${x}, ${y})`)
  }
  const scrollRects = []
  const reasons = []
  for (const layer of layers) {
    for (const r of layer.scrollRects || []) {
      const x = Math.round(layer.offsetX + r.rect.x + r.rect.width / 2)
      const y = Math.round(layer.offsetY + r.rect.y + r.rect.height / 2)
      scrollRects.push({
        type: r.type,
        owner: await owner(layer, r.rect),
        rect: {
          x: Math.round(layer.offsetX + r.rect.x),
          y: Math.round(layer.offsetY + r.rect.y),
          width: Math.round(r.rect.width),
          height: Math.round(r.rect.height)
        },
        at: await wc.executeJavaScript(`window.__describePoint(${x}, ${y})`)
      })
    }
    try {
      const { compositingReasonIds = [] } = await dbg.sendCommand('LayerTree.compositingReasons', {
        layerId: layer.layerId
      })
      // Every reason is recorded; the judge allows only the plan's EP-3 set (fail-closed).
      if (compositingReasonIds.length)
        reasons.push({
          reasons: compositingReasonIds,
          owner: await owner(layer, { x: 0, y: 0, width: layer.width, height: layer.height })
        })
    } catch {
      // layer gone between snapshots
    }
  }
  await dbg.sendCommand('LayerTree.disable')
  const drawing = layers.filter((l) => l.drawsContent)
  return {
    scrollRects,
    forced: reasons,
    layers: drawing.length,
    layerArea: Math.round(drawing.reduce((sum, l) => sum + l.width * l.height, 0))
  }
}

async function describeNodes(dbg, ids) {
  const out = {}
  for (const id of ids) {
    try {
      const { object } = await dbg.sendCommand('DOM.resolveNode', { backendNodeId: id })
      const { result } = await dbg.sendCommand('Runtime.callFunctionOn', {
        objectId: object.objectId,
        functionDeclaration:
          'function () { const el = this.nodeType === 1 ? this : this.parentElement; return el ? window.__describeNode.call(el) : "#" + this.nodeName }',
        returnByValue: true
      })
      out[id] = result.value
    } catch {
      out[id] = '(gone)'
    }
  }
  return out
}

/** Replace node ids with descriptions in place. */
async function nameFrames(dbg, measured) {
  const ids = [...new Set([...measured.paint, ...measured.layout].flatMap((f) => f.nodes || []))]
  const names = await describeNodes(dbg, ids)
  for (const f of [...measured.paint, ...measured.layout])
    f.nodes = (f.nodes || []).map((id) => names[id])
  return measured
}

app.commandLine.appendSwitch('no-sandbox')
app.whenReady().then(async () => {
  const records = []
  try {
    const win = new BrowserWindow({
      width: 1100,
      height: 720,
      show: true,
      webPreferences: { sandbox: true, contextIsolation: false }
    })
    const wc = win.webContents
    const dbg = wc.debugger
    dbg.attach('1.3')
    // Page errors explain a surface that did not render (e.g. a worker that failed).
    let consoleErrors = []
    wc.on('console-message', (event) => {
      const level = event.level ?? ''
      const message = event.message ?? ''
      if (level === 'error' || level === 3) consoleErrors.push(String(message).slice(0, 300))
    })
    for (const surface of list.split(',')) {
      consoleErrors = []
      await win.loadURL(origin + '/index.html')
      await sleep(200)
      let info
      try {
        info = await wc.executeJavaScript(`window.__mount(${JSON.stringify(surface)})`)
      } catch (error) {
        // A surface that throws while mounting is a coverage failure, not the end of the run.
        records.push({
          surface,
          error: String(error),
          consoleErrors,
          scroller: null,
          scrollRects: [],
          forced: [],
          wheel: null,
          idlePaint: 0
        })
        continue
      }
      // Triage hook: `OO_PROBE_EVAL=<js>` runs after mount to bisect a finding's cause.
      const evalResult = process.env.OO_PROBE_EVAL
        ? await wc.executeJavaScript(process.env.OO_PROBE_EVAL)
        : undefined
      await sleep(150)
      const layer = await layerFacts(dbg, wc)
      let wheel = { paint: [], layout: [], raster: 0, steps: 0, scrolled: 0 }
      let hover = null
      if (info.scroller) {
        // Pass 1 (judged): hover isolated — content under the still pointer cannot change
        // hover, so what paints is scroll-caused or a row mount. Pass 2 (informational):
        // hover on (D-022), the extra paint is reported as hover cost.
        for (const isolate of [true, false]) {
          await wc.executeJavaScript(`window.__isolateHover(${isolate})`)
          const start = await wc.executeJavaScript('window.__scrollTop()')
          wc.sendInputEvent({ type: 'mouseMove', x: info.x, y: info.y })
          // Let hover transitions from the pointer move / isolation toggle finish first.
          await sleep(500)
          // Which layers repaint during the pass (names K4 findings).
          const painted = new Map()
          const layerNode = new Map()
          const onLayer = (_e, method, params) => {
            if (method === 'LayerTree.layerTreeDidChange' && params.layers)
              for (const l of params.layers)
                if (l.backendNodeId) layerNode.set(l.layerId, l.backendNodeId)
            if (method === 'LayerTree.layerPainted')
              painted.set(params.layerId, (painted.get(params.layerId) || 0) + 1)
          }
          if (isolate) {
            dbg.on('message', onLayer)
            await dbg.sendCommand('LayerTree.enable')
          }
          const events = await trace(dbg, 600, async () => {
            for (let i = 0; i < STEPS; i++) {
              wc.sendInputEvent({
                type: 'mouseWheel',
                x: info.x,
                y: info.y,
                deltaX: 0,
                // Away from wherever it starts: down from the top, back up otherwise.
                deltaY: start <= 0 ? -60 : 60,
                canScroll: true
              })
              await sleep(30)
            }
          })
          const after = await wc.executeJavaScript('window.__scrollTop()')
          const measured = {
            ...frames(events),
            raster: events.filter((e) => e.name === 'RasterTask' && e.ph !== 'E').length,
            steps: STEPS,
            scrolled: Math.abs(after - start)
          }
          if (isolate) {
            dbg.removeListener('message', onLayer)
            await dbg.sendCommand('LayerTree.disable')
            const top = [...painted.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
            const names = await describeNodes(
              dbg,
              top.map(([id]) => layerNode.get(id)).filter(Boolean)
            )
            measured.paintedLayers = top.map(([id, n]) => ({
              owner: names[layerNode.get(id)] ?? `layer ${id}`,
              count: n
            }))
            wheel = await nameFrames(dbg, measured)
          } else
            hover = {
              paintFrames: measured.paint.length,
              paintEvents: measured.paintEvents,
              // Back over the content pass 1 already rastered: new-tile raster is absent here.
              rasterOutsideRows: measured.rasterOutsideRows
            }
        }
        await wc.executeJavaScript('window.__isolateHover(false)')
      }
      await sleep(400)
      const idle = await trace(dbg, 700, async () => {})
      const idleFrames = await nameFrames(dbg, frames(idle))
      records.push({
        surface,
        scroller: info.scroller,
        scrollHeight: info.scrollHeight,
        clientHeight: info.clientHeight,
        ...layer,
        wheel,
        hover,
        ...(consoleErrors.length ? { consoleErrors: consoleErrors.slice(0, 5) } : {}),
        ...(evalResult !== undefined ? { evalResult } : {}),
        idlePaint: idle.filter((e) => e.name === 'Paint' && e.ph !== 'E').length,
        idleRaster: idle.filter((e) => e.name === 'RasterTask' && e.ph !== 'E').length,
        idleNodes: [...new Set(idleFrames.paint.flatMap((f) => f.nodes))]
      })
    }
    console.log('OO_RESULT ' + JSON.stringify({ electron: process.versions.electron, records }))
  } catch (error) {
    console.log(
      'OO_RESULT ' +
        JSON.stringify({ error: String(error && error.stack ? error.stack : error), records })
    )
  }
  app.quit()
})
