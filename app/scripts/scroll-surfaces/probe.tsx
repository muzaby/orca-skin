// 0335 ΔV6 EP-12′ probe page — mounts production scroll surfaces one at a time for
// `check-scroll-surfaces.mjs`. The Electron side drives real wheel input and reads CDP/trace.
//
// Markers the judge uses to attribute main-thread frames (D-023 K3):
//   oo:rows  — a childList change inside the measured scroller (row mount/unmount)
//   oo:hover — the element under the pointer changed (`mouseover`, D-022 keeps hover on)
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { MemoryRouter } from 'react-router-dom'
import type { AppMessagePart, LoadedMessage, Project, SessionListItem } from '../../src/shared/ipc'
import type { ArtifactCatalogItem } from '../../src/shared/artifacts'
import { Sidebar } from '@renderer/app/Sidebar'
import { TweakProvider } from '@renderer/shared/theme/TweakProvider'
import { SessionListView } from '@renderer/features/sessions/components/SessionList'
import { AllSessionsScreen } from '@renderer/features/sessions/components/AllSessionsView'
import { ProjectsScreen } from '@renderer/features/projects/components/ProjectsScreen'
import { ArtifactsView } from '@renderer/features/artifacts/components/ArtifactsView'
import { InstallLog } from '@renderer/features/backend/harnesses/claude/components/InstallLog'
import { InstallLogArchive } from '@renderer/features/backend/harnesses/claude/components/installLogArchive'
import { TranscriptView } from '@renderer/features/chat/components/transcript/TranscriptView'
import { chatReducer, initialChatState } from '@renderer/features/chat/reducer/chatReducer'
import { useChatStore } from '@renderer/features/chat/store/chatStore'
import { ShimmerText } from '@renderer/shared/ui/ShimmerText'
import { SparkSpinner } from '@renderer/shared/ui/SparkSpinner'
import { ArcSpinner } from '@renderer/shared/ui/ArcSpinner'
import appCss from '@renderer/styles/app.css?inline'

const style = document.createElement('style')
style.textContent = appCss + '\nhtml, body { margin: 0; }'
document.head.append(style)

const noop = (): void => {}
const appearance = (): { navIcon: 'terminal2'; label: never } => ({
  navIcon: 'terminal2',
  label: 'sessions.status.completed' as never
})
const sessions: SessionListItem[] = Array.from({ length: 300 }, (_, i) => ({
  id: 'session-' + i,
  backend: 'claude',
  agentKind: 'code',
  title: 'Session title number ' + i + ' with some longer words',
  updatedAt: 1_700_000_000_000 - i * 3_600_000,
  preview: null,
  projectId: null,
  cwd: 'C:/work/repo-' + (i % 7),
  pinnedAt: i % 9 === 0 ? 1 : null
}))
const projects: Project[] = Array.from({ length: 300 }, (_, i) => ({
  id: 'project-' + i,
  name: 'Project ' + i,
  cwd: 'C:/work/project-' + i,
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

function transcriptMessages(turns: number): LoadedMessage[] {
  const out: LoadedMessage[] = []
  for (let i = 0; i < turns; i++) {
    out.push({
      id: `u:${i}`,
      role: 'user',
      createdAt: i * 2 + 1,
      parts: [{ type: 'text', text: `Question ${i} about the module layout and its tests` }]
    } as LoadedMessage)
    const parts: AppMessagePart[] = [
      {
        type: 'text',
        text: `Answer ${i}. Paragraph with **bold** words and \`code\` so the line wraps across the reading column.\n\n- item one\n- item two`
      },
      {
        type: 'tool_call',
        toolRunId: `t-${i}`,
        toolName: 'Read',
        args: { file_path: `src/f${i}.ts` }
      },
      { type: 'tool_result', toolRunId: `t-${i}`, result: `RESULT-${i}`, isError: false },
      { type: 'text', text: '```ts\nconst value = ' + i + '\nexport default value\n```' }
    ]
    out.push({ id: `a:${i}`, role: 'assistant', createdAt: i * 2 + 2, parts } as LoadedMessage)
  }
  return out
}

function Transcript({ screen }: { screen: string }): React.JSX.Element {
  const [backend, agentKind] = screen.split('-') as ['claude' | 'opencode', 'code' | 'work']
  const key = 'surface-' + screen
  const messages = useChatStore((s) => s.sessions[key]?.session.messages ?? [])
  return (
    <div style={{ position: 'fixed', inset: 0, display: 'flex' }}>
      <TranscriptView
        backend={backend}
        agentKind={agentKind}
        messages={messages}
        inflight={false}
        loadingSession={false}
        anchored={false}
        pendingSteer={[]}
        scrollRef={{ current: null }}
        contentRef={{ current: null }}
        onScroll={noop}
      />
    </div>
  )
}

function loadTranscript(screen: string): void {
  const [backend, agentKind] = screen.split('-') as ['claude' | 'opencode', 'code' | 'work']
  const key = 'surface-' + screen
  const loaded = chatReducer({ ...initialChatState, sessionId: key, backend, agentKind }, {
    type: 'LOAD_SESSION',
    session: {
      id: key,
      title: 'Surface probe',
      agentKind,
      backend,
      messages: transcriptMessages(60)
    },
    complete: true
  } as never)
  useChatStore.setState({
    activeKey: key,
    sessions: {
      [key]: {
        session: loaded,
        live: { text: '', reasoning: '', reasoningVisible: false },
        subagentMeta: {}
      }
    }
  } as never)
}

const installArchive = new InstallLogArchive()
for (let i = 0; i < 2000; i++) installArchive.append(`[${i}] installing package component ${i}\n`)

const fill = (node: React.JSX.Element): React.JSX.Element => (
  <div style={{ position: 'fixed', inset: 0, display: 'flex' }}>{node}</div>
)

/** Production surfaces by name (plan §25 · S-numbers in the plan's EP-12 table). */
const SURFACES: Record<string, () => React.JSX.Element> = {
  'claude-code': () => <Transcript screen="claude-code" />,
  'claude-work': () => <Transcript screen="claude-work" />,
  'opencode-code': () => <Transcript screen="opencode-code" />,
  nav: () => (
    <TweakProvider>
      <MemoryRouter>
        <div style={{ position: 'fixed', inset: 0, display: 'flex' }}>
          <Sidebar
            projectsSlot={null}
            pinnedSlot={null}
            sessionsSlot={
              <SessionListView
                agentAppearance={appearance}
                sessions={sessions}
                currentSessionId={null}
                onSelect={noop}
                onDelete={noop}
                onRename={noop}
                onTogglePin={noop}
                onShowAll={noop}
              />
            }
            footerSlot={<div>footer</div>}
          />
        </div>
      </MemoryRouter>
    </TweakProvider>
  ),
  allSessions: () =>
    fill(
      <AllSessionsScreen
        sessions={sessions}
        loading={false}
        bodyHits={null}
        agentAppearance={appearance}
        currentSessionId={null}
        onSelect={noop}
        onDelete={noop}
        onRename={noop}
        onTogglePin={noop}
      />
    ),
  projects: () =>
    fill(
      <ProjectsScreen
        projects={projects}
        loading={false}
        onCreate={async () => {}}
        onOpenProject={noop}
        onTogglePin={noop}
      />
    ),
  artifacts: () =>
    fill(
      <div className="flex min-h-0 min-w-0 flex-1">
        <ArtifactsView onOpen={noop} onDeleted={noop} />
      </div>
    ),
  installLog: () => (
    <div style={{ position: 'fixed', inset: 0, padding: 24 }} className="bg-panel">
      <InstallLog generation={1} archive={installArchive} revision={installArchive.rows.length} />
    </div>
  ),
  // S13 control — a plain opaque overflow box with hover rows: the floor the others compare to.
  control: () => (
    <div style={{ position: 'fixed', inset: 0, display: 'flex' }}>
      <div className="min-h-0 flex-1 overflow-y-auto scroll-surface bg-bg">
        {Array.from({ length: 200 }, (_, i) => (
          <div key={i} className="px-4 py-2 text-ink hover:bg-fill-uncontained-hover">
            Control row {i}
          </div>
        ))}
      </div>
    </div>
  ),
  // Canary — deliberately breaks K1~K4 so a run can prove the checker sees them
  // (`--surfaces canary`; not in the default list).
  canary: () => (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', padding: 24 }}>
      <div style={{ borderRadius: 24, overflow: 'hidden', display: 'flex', flex: 1 }}>
        <div
          ref={(el) => el?.addEventListener('wheel', () => {}, { passive: false })}
          style={{ overflowY: 'auto', flex: 1, background: 'transparent' }}
        >
          <style>{'@keyframes oo-canary-bg { to { background-position: 40px 0 } }'}</style>
          <div
            style={{
              height: 12,
              background: 'repeating-linear-gradient(90deg, #ccc 0 10px, #eee 10px 20px)',
              animation: 'oo-canary-bg 1s linear infinite'
            }}
          />
          {Array.from({ length: 200 }, (_, i) => (
            <div key={i} style={{ padding: 8, willChange: i === 3 ? 'transform' : undefined }}>
              Canary row {i}
            </div>
          ))}
        </div>
      </div>
    </div>
  ),
  // S14 idle indicators — K5 only (no scroller), one per surface so a finding names it.
  shimmer: () => (
    <div style={{ padding: 24 }} className="bg-bg text-ink">
      <ShimmerText active>Reading src/renderer/src/app.tsx</ShimmerText>
    </div>
  ),
  spark: () => (
    <div style={{ padding: 24 }} className="bg-bg text-ink">
      <SparkSpinner />
    </div>
  ),
  arc: () => (
    <div style={{ padding: 24 }} className="bg-bg text-ink">
      <ArcSpinner />
    </div>
  ),
  beacon: () => (
    <div style={{ padding: 24 }} className="bg-bg text-warn">
      <span className="flex h-2 w-2 rounded-full bg-current ring-4 ring-current/15 animate-status-beacon" />
    </div>
  )
}

let root: Root | null = null
let host: HTMLElement | null = null
let scroller: HTMLElement | null = null

/** A short, stable description: tag, data-* attribute names, first classes. */
function describe(el: Element | null): string {
  if (!el) return '(none)'
  const data = [...el.attributes]
    .filter((a) => a.name.startsWith('data-'))
    .map((a) => `[${a.name}${a.value && a.value.length < 24 ? '=' + a.value : ''}]`)
    .join('')
  const classes = [...el.classList]
    .slice(0, 4)
    .map((c) => '.' + c)
    .join('')
  return el.tagName.toLowerCase() + data + classes
}

declare global {
  interface Window {
    __surfaces: string[]
    __mount(name: string): Promise<{
      x: number
      y: number
      scroller: string | null
      scrollHeight: number
      clientHeight: number
      scrollTop: number
    }>
    __scrollTop(): number
    __isolateHover(on: boolean): void
    __describeAt(x: number, y: number): string
    __describeNode(this: Element): string
  }
}

window.__surfaces = Object.keys(SURFACES)
window.__describeAt = (x, y) => {
  // The scroll container that owns the point.
  let el = document.elementFromPoint(x, y)
  while (el && el !== document.body) {
    const s = getComputedStyle(el)
    if (/auto|scroll/.test(s.overflowY + s.overflowX)) return describe(el)
    el = el.parentElement
  }
  return describe(document.elementFromPoint(x, y))
}
window.__describeNode = function (this: Element) {
  return describe(this)
}
window.__scrollTop = () => scroller?.scrollTop ?? -1
const isolateStyle = document.createElement('style')
isolateStyle.textContent = '[data-oo-isolate-hover] > * { pointer-events: none !important; }'
document.head.append(isolateStyle)
window.__isolateHover = (on) => {
  if (!scroller) return
  if (on) scroller.setAttribute('data-oo-isolate-hover', '')
  else scroller.removeAttribute('data-oo-isolate-hover')
}

let hoverListener = false
window.__mount = async (name) => {
  root?.unmount()
  host?.remove()
  if (name.includes('-')) loadTranscript(name)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  flushSync(() => root!.render(SURFACES[name]()))
  for (let i = 0; i < 30; i++) await new Promise((r) => requestAnimationFrame(r))
  const candidates = [...host.querySelectorAll<HTMLElement>('*')].filter((el) => {
    const s = getComputedStyle(el)
    return /auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 50
  })
  scroller = candidates.sort((a, b) => b.scrollHeight - a.scrollHeight)[0] ?? null
  if (scroller) {
    new MutationObserver((records) => {
      if (records.some((r) => r.addedNodes.length || r.removedNodes.length))
        performance.mark('oo:rows')
    }).observe(scroller, { childList: true, subtree: true })
  }
  if (!hoverListener) {
    hoverListener = true
    document.addEventListener('mouseover', () => performance.mark('oo:hover'), {
      capture: true,
      passive: true
    })
  }
  const rect = (scroller ?? host).getBoundingClientRect()
  return {
    x: Math.round(rect.left + Math.min(rect.width / 2, 160)),
    y: Math.round(rect.top + Math.min(rect.height / 2, 300)),
    scroller: scroller ? describe(scroller) : null,
    scrollHeight: scroller?.scrollHeight ?? 0,
    clientHeight: scroller?.clientHeight ?? 0,
    scrollTop: scroller?.scrollTop ?? 0
  }
}
