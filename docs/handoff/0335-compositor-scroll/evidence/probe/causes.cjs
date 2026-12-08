// Electron 39 probe: compositing reasons, main-thread scroll rects, idle paints and
// paints during real wheel scrolling under a stationary pointer.
const { app, BrowserWindow } = require('electron')

const css = `
body{margin:0;font:14px sans-serif;background:#fff}
.box{position:absolute;left:10px;top:10px;height:300px;width:300px;overflow-y:auto;border:1px solid #ccc}
.row{height:24px;line-height:24px;padding:0 8px}
.hover .row:hover{background:#eef}
.shine{background-image:linear-gradient(100deg,#999 35%,#000 50%,#999 65%);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:sh 1.6s linear infinite}
@keyframes sh{0%{background-position:200% 0}100%{background-position:-200% 0}}
@keyframes op{0%{opacity:.2}50%{opacity:1}100%{opacity:.2}}
@keyframes sp{to{transform:rotate(360deg)}}
@keyframes beacon{0%{box-shadow:0 0 0 0 rgba(0,0,0,.4)}70%{box-shadow:0 0 0 8px rgba(0,0,0,0)}100%{box-shadow:0 0 0 0 rgba(0,0,0,0)}}
.svgchild rect{animation:op 1s infinite}
.spark path{transform-box:view-box;transform-origin:50px 50px;animation:sc 1s infinite}
@keyframes sc{0%{transform:scale(.26);opacity:0}50%{transform:scale(1);opacity:1}100%{transform:scale(.26);opacity:0}}
.beacon{display:inline-block;width:8px;height:8px;border-radius:50%;background:#c00;animation:beacon 1.6s ease-out infinite}

.win{position:relative;display:inline-block;color:#999}
.win .band{position:absolute;inset:0;overflow:hidden;animation:bandmove 1.6s linear infinite}
.win .band>span{position:absolute;left:0;top:0;white-space:nowrap;color:#000;animation:bandback 1.6s linear infinite}
@keyframes bandmove{0%{transform:translateX(-100%)}100%{transform:translateX(100%)}}
@keyframes bandback{0%{transform:translateX(100%)}100%{transform:translateX(-100%)}}
.mask{-webkit-mask-image:linear-gradient(100deg,#0004 35%,#000 50%,#0004 65%);-webkit-mask-size:200% 100%;animation:mk 1.6s linear infinite}
@keyframes mk{0%{-webkit-mask-position:200% 0}100%{-webkit-mask-position:-200% 0}}
.pulse{animation:op 1.6s infinite}
.spindiv{display:inline-block;width:10px;height:10px;border-top:2px solid #000;border-radius:50%;animation:sp 1s linear infinite}
.svgroot{animation:sp 1s linear infinite}
.ring{position:relative;display:inline-block;width:8px;height:8px;border-radius:50%;background:#c00}
.ring::after{content:'';position:absolute;inset:0;border-radius:50%;background:#c00;animation:ringx 1.6s ease-out infinite}
@keyframes ringx{0%{transform:scale(1);opacity:.45}70%{transform:scale(3);opacity:0}100%{transform:scale(3);opacity:0}}
`
const rows = (n, cls = '') => Array.from({ length: n }, (_, i) => `<div class="row ${cls}">row ${i}</div>`).join('')
const scenarios = {
  transparent: `<div id="s" class="box">${rows(200)}</div>`,
  opaque: `<div id="s" class="box" style="background:#fff">${rows(200)}</div>`,
  hover: `<div id="s" class="box hover">${rows(200)}</div>`,
  wheelNonPassive: `<div id="s" class="box">${rows(200)}</div><script>document.getElementById('s').addEventListener('wheel',()=>{},{passive:false})</script>`,
  wheelPassive: `<div id="s" class="box">${rows(200)}</div><script>document.getElementById('s').addEventListener('wheel',()=>{},{passive:true})</script>`,
  willChange: `<div id="s" class="box">${rows(200)}</div><div style="will-change:transform;position:absolute;top:400px">wc</div>`,
  translate3dRows: `<div id="s" class="box"><div style="position:relative;height:4800px">${Array.from({ length: 30 }, (_, i) => `<div class="row" style="position:absolute;top:0;left:0;right:0;transform:translate3d(0,${i * 24}px,0)">row ${i}</div>`).join('')}</div></div>`,
  topRows: `<div id="s" class="box"><div style="position:relative;height:4800px">${Array.from({ length: 30 }, (_, i) => `<div class="row" style="position:absolute;top:${i * 24}px;left:0;right:0">row ${i}</div>`).join('')}</div></div>`,
  shine30: `<div id="s" class="box">${rows(200, 'shine')}</div>`,
  shineBeside: `<div id="s" class="box">${rows(200)}</div><div style="position:absolute;left:400px;top:10px">${rows(30, 'shine')}</div>`,
  svgchild: `<div id="s" class="box">${rows(200)}</div><svg class="svgchild" style="position:absolute;left:400px;top:10px" width="18" height="18"><rect width="9" height="9"/></svg>`,
  spark: `<div id="s" class="box">${rows(200)}</div><svg class="spark" viewBox="0 0 100 100" style="position:absolute;left:400px;top:10px" width="14" height="14"><path d="M10 10 L90 90"/></svg>`,

  hoverNoMove: `<div id="s" class="box hover">${rows(200)}</div>`,
  shineWindow: `<div id="s" class="box">${rows(200)}</div><div style="position:absolute;left:400px;top:10px">${Array.from({length:30},(_,i)=>`<div class="row"><span class="win">running tool ${i}<span class="band" aria-hidden="true"><span>running tool ${i}</span></span></span></div>`).join('')}</div>`,
  shineMask: `<div id="s" class="box">${rows(200)}</div><div style="position:absolute;left:400px;top:10px">${rows(30,'mask')}</div>`,
  pulse: `<div id="s" class="box">${rows(200)}</div><div style="position:absolute;left:400px;top:10px">${rows(30,'pulse')}</div>`,
  spinDiv: `<div id="s" class="box">${rows(200)}</div><span class="spindiv" style="position:absolute;left:400px;top:10px"></span>`,
  svgRootSpin: `<div id="s" class="box">${rows(200)}</div><svg class="svgroot" viewBox="0 0 100 100" style="position:absolute;left:400px;top:10px" width="14" height="14"><path d="M10 10 L90 90" stroke="#000"/></svg>`,
  ring: `<div id="s" class="box">${rows(200)}</div><span class="ring" style="position:absolute;left:400px;top:10px"></span>`,
  scrollReads: `<div id="s" class="box">${Array.from({length:200},(_,i)=>`<p data-part-key="p${i}" class="row">part text ${i} lorem ipsum</p>`).join('')}</div><script>const s=document.getElementById('s');s.addEventListener('scroll',()=>{const r=s.getBoundingClientRect();for(const el of s.querySelectorAll('[data-part-key]')){if(el.getBoundingClientRect().bottom>r.top)break}for(let y=r.top+2;y<r.top+160;y+=10)document.caretPositionFromPoint(r.left+30,y)},{passive:true})</script>`,
  beacon: `<div id="s" class="box">${rows(200)}</div><span class="beacon" style="position:absolute;left:400px;top:10px"></span>`
}

function page(body) {
  return 'data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html><html><head><style>${css}</style></head><body>${body}</body></html>`)
}

async function traceDuring(dbg, ms, action) {
  const chunks = []
  const onMsg = (_e, method, params) => {
    if (method === 'Tracing.dataCollected') chunks.push(...params.value)
  }
  dbg.on('message', onMsg)
  await dbg.sendCommand('Tracing.start', {
    traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'input', 'cc'] }
  })
  if (action) await action()
  await new Promise((r) => setTimeout(r, ms))
  const done = new Promise((r) => {
    const f = (_e, method) => { if (method === 'Tracing.tracingComplete') { dbg.removeListener('message', f); r() } }
    dbg.on('message', f)
  })
  await dbg.sendCommand('Tracing.end')
  await done
  dbg.removeListener('message', onMsg)
  return chunks
}

async function probe(win, name) {
  await win.loadURL(page(scenarios[name]))
  const wc = win.webContents
  const dbg = wc.debugger
  if (!dbg.isAttached()) dbg.attach('1.3')
  await dbg.sendCommand('DOM.enable')
  let layers = []
  const onLayers = (_e, method, params) => { if (method === 'LayerTree.layerTreeDidChange' && params.layers) layers = params.layers }
  dbg.on('message', onLayers)
  await dbg.sendCommand('LayerTree.enable')
  // force a layer tree change so the event carries layers
  await wc.executeJavaScript(`document.getElementById('s').scrollTop=1; new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`)
  await new Promise((r) => setTimeout(r, 300))
  const reasons = []
  for (const l of layers) {
    try {
      const r = await dbg.sendCommand('LayerTree.compositingReasons', { layerId: l.layerId })
      if (r.compositingReasonIds?.length) reasons.push(r.compositingReasonIds.join('+'))
    } catch {}
  }
  const scrollRects = layers.flatMap((l) => (l.scrollRects ?? []).map((r) => r.type))
  dbg.removeListener('message', onLayers)
  await dbg.sendCommand('LayerTree.disable')
  const idle = await traceDuring(dbg, 700)
  // real wheel under a stationary pointer inside the scroller
  const wheel = await traceDuring(dbg, 900, async () => {
    for (let i = 0; i < 8; i++) {
      if (name !== 'hoverNoMove') wc.sendInputEvent({ type: 'mouseMove', x: 100, y: 150 })
      wc.sendInputEvent({ type: 'mouseWheel', x: 100, y: 150, deltaX: 0, deltaY: -40, canScroll: true })
      await new Promise((r) => setTimeout(r, 30))
    }
  })
  const count = (ev, n) => ev.filter((e) => e.name === n).length
  const top = await wc.executeJavaScript(`document.getElementById('s').scrollTop`)
  dbg.detach()
  return {
    name,
    scrollRects: [...new Set(scrollRects)],
    reasons: [...new Set(reasons)].sort(),
    idlePaint700ms: count(idle, 'Paint'),
    wheel: { hitTest: count(wheel, 'HitTest'), paint: count(wheel, 'Paint'), layout: count(wheel, 'Layout'), style: count(wheel, 'UpdateLayoutTree'), eventDispatch: wheel.filter((e) => e.name === 'EventDispatch' && e.args?.data?.type === 'wheel').length, scrollTop: top }
  }
}

app.commandLine.appendSwitch('no-sandbox')
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 800, height: 600, show: true, webPreferences: { sandbox: true, contextIsolation: true } })
  console.log('chrome', process.versions.chrome, 'electron', process.versions.electron, 'dpr', require('electron').screen.getPrimaryDisplay().scaleFactor)
  for (const name of Object.keys(scenarios)) {
    try { console.log(JSON.stringify(await probe(win, name))) } catch (e) { console.log(name, 'ERR', e.message) }
  }
  app.quit()
})
