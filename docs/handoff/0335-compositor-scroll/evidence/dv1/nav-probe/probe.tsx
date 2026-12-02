// Temporary design-turn probe (0335): which main-thread work runs while the Nav and
// routed catalog pages scroll. Mounts production components; the Electron side drives input.
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { MemoryRouter } from 'react-router-dom'
import { Sidebar } from '@renderer/app/Sidebar'
import { TweakProvider } from '@renderer/shared/theme/TweakProvider'
import { SessionListView } from '@renderer/features/sessions/components/SessionList'
import { SessionRow } from '@renderer/features/sessions/components/SessionRow'
import { ProjectsScreen } from '@renderer/features/projects/components/ProjectsScreen'
import { ArtifactsView } from '@renderer/features/artifacts/components/ArtifactsView'
import type { ArtifactCatalogItem } from '../../src/shared/artifacts'
import type { Project, SessionListItem } from '../../src/shared/ipc'
import appCss from '@renderer/styles/app.css?inline'

const style = document.createElement('style')
style.textContent = appCss
document.head.append(style)

const sessions: SessionListItem[] = Array.from({ length: 300 }, (_, i) => ({
  id: 'session-' + i,
  backend: 'claude',
  agentKind: 'claude-code',
  title: 'Session title number ' + i + ' with some longer words',
  updatedAt: 1_700_000_000_000 - i * 60_000,
  preview: null,
  projectId: null,
  cwd: null,
  pinnedAt: null
})) as SessionListItem[]
const projects: Project[] = Array.from({ length: 300 }, (_, i) => ({
  id: 'project-' + i,
  name: 'Project ' + i,
  cwd: null,
  createdAt: i,
  updatedAt: i,
  instructions: '',
  pinnedAt: null
}))
const artifacts: ArtifactCatalogItem[] = Array.from({ length: 2000 }, (_, i) => ({
  publicationId: 'publication-' + i,
  artifactFileId: 'artifact-' + i,
  title: 'Plan ' + i,
  filename: 'plan-' + i + '.md',
  kind: 'markdown',
  sizeBytes: i,
  publishedAt: 1_700_000_000_000 + i,
  sessionId: 'session-' + i,
  sessionTitle: 'Review ' + i,
  pinned: false
}))
Object.assign(window, { oo: { artifacts: { catalog: () => Promise.resolve(artifacts) } } })
const noop = (): void => {}
const appearance = () => ({ navIcon: 'terminal2' as const, label: 'sessions.status.completed' as never })

function nav(rows: 'virtual' | 'static' | 'recent50'): React.JSX.Element {
  const list =
    rows !== 'static' ? (
      <SessionListView
        agentAppearance={appearance}
        sessions={(rows === 'recent50' ? sessions.slice(0, 50) : sessions) as never}
        currentSessionId={null}
        onSelect={noop}
        onDelete={noop}
        onRename={noop}
        onTogglePin={noop}
      />
    ) : (
      <>
        {sessions.map((s) => (
          <SessionRow key={s.id} session={s} appearance={appearance('claude-code' as never)} isActive={false} onSelect={noop} />
        ))}
      </>
    )
  return (
    <TweakProvider>
      <MemoryRouter>
        <div style={{ position: 'fixed', inset: 0, display: 'flex' }}>
          <Sidebar projectsSlot={null} pinnedSlot={null} sessionsSlot={list} footerSlot={<div>footer</div>} />
        </div>
      </MemoryRouter>
    </TweakProvider>
  )
}

const surfaces: Record<string, () => React.JSX.Element> = {
  navVirtual: () => nav('virtual'),
  navStatic: () => nav('static'),
  nav50: () => nav('recent50'),
  projects: () => (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', overflow: 'auto' }}>
      <ProjectsScreen projects={projects} loading={false} onCreate={async () => {}} onOpenProject={noop} onTogglePin={noop} />
    </div>
  ),
  artifacts: () => (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', overflow: 'auto' }}>
      <ArtifactsView onOpen={noop} onDeleted={noop} />
    </div>
  )
}

let root: Root | null = null
let host: HTMLElement | null = null
declare global {
  interface Window {
    __mount(name: string): Promise<{ x: number; y: number; scrollHeight: number; clientHeight: number; selector: string } | null>
    __scrollTop(): number
    __hoverPause(): void
  }
}
let scroller: HTMLElement | null = null
window.__mount = async (name) => {
  root?.unmount()
  host?.remove()
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  flushSync(() => root!.render(surfaces[name]()))
  for (let i = 0; i < 20; i++) await new Promise((r) => requestAnimationFrame(r))
  const candidates = [...host.querySelectorAll<HTMLElement>('*')].filter((el) => {
    const s = getComputedStyle(el)
    return /auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 50
  })
  scroller = candidates.sort((a, b) => b.scrollHeight - a.scrollHeight)[0] ?? null
  if (!scroller) return null
  new MutationObserver((records) => {
    if (records.some((r) => r.addedNodes.length || r.removedNodes.length)) performance.mark('oo:rows')
  }).observe(scroller, { childList: true, subtree: true })
  const rect = scroller.getBoundingClientRect()
  return {
    x: Math.round(rect.left + Math.min(rect.width / 2, 120)),
    y: Math.round(rect.top + rect.height / 2),
    scrollHeight: scroller.scrollHeight,
    clientHeight: scroller.clientHeight,
    selector: scroller.className.slice(0, 80)
  }
}
window.__scrollTop = () => scroller?.scrollTop ?? -1
// Same rule the plan's EP-8 specifies, inlined for the design measurement.
window.__hoverPause = () => {
  const css = document.createElement('style')
  css.textContent = '[data-scroll-active] > * { pointer-events: none }'
  document.head.append(css)
  const timers = new WeakMap<Element, number>()
  let buttons = 0
  document.addEventListener('pointerdown', (e) => (buttons = e.buttons), true)
  document.addEventListener('pointerup', (e) => (buttons = e.buttons), true)
  document.addEventListener('scroll', (e) => {
    const t = e.target
    if (!(t instanceof Element)) return
    clearTimeout(timers.get(t))
    if (buttons || t.hasAttribute('data-scroll-active')) return
    t.setAttribute('data-scroll-active', '')
    performance.mark('oo:hover')
  }, { capture: true, passive: true })
  document.addEventListener('scrollend', (e) => {
    const t = e.target
    if (t instanceof Element) timers.set(t, window.setTimeout(() => { t.removeAttribute('data-scroll-active'); performance.mark('oo:hover') }, 200))
  }, { capture: true, passive: true })
}

declare global {
  interface Window {
    __bisect(step: string): string
  }
}
window.__bisect = (step) => {
  const aside = document.querySelector<HTMLElement>('.app-frame-sidebar')!
  const sc = document.querySelector<HTMLElement>('.app-frame-sidebar-scroll')!
  const sticky = [...sc.querySelectorAll<HTMLElement>('*')].filter((el) => getComputedStyle(el).position === 'sticky')
  const s = getComputedStyle(aside)
  const info = `aside radius=${s.borderRadius} overflow=${s.overflow} shadow=${s.boxShadow.slice(0, 30)} bg=${s.backgroundColor} transition=${s.transitionProperty}; scroller bg=${getComputedStyle(sc).backgroundColor}; sticky=${sticky.length}`
  if (step === 'radius') aside.style.borderRadius = '0'
  if (step === 'overflowVisible') aside.style.overflow = 'visible'
  if (step === 'shadow') aside.style.boxShadow = 'none'
  if (step === 'transition') aside.style.transition = 'none'
  if (step === 'scrollerBg') sc.style.backgroundColor = getComputedStyle(aside).backgroundColor
  if (step === 'sticky') for (const el of sticky) el.style.position = 'static'
  if (step === 'asideBgTransparent') aside.style.background = 'transparent'
  if (step === 'radiusAndOverflow') { aside.style.borderRadius = '0'; aside.style.overflow = 'visible' }
  return info
}
