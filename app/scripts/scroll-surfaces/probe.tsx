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
import { DiffReview } from '@renderer/features/chat/harnesses/common/rightpanel/DiffReview'
import { ArtifactViewer } from '@renderer/features/chat/harnesses/common/rightpanel/ArtifactViewer'
import { PlanTileContent } from '@renderer/features/chat/harnesses/common/rightpanel/PlanTileContent'
import { ChatTile } from '@renderer/features/chat/components/ChatTile'
import { panelActions } from '@renderer/features/chat/store/rightPanelStore'
import { SettingsModal } from '@renderer/features/settings/components/SettingsModal'
import { useSettingsModalStore } from '@renderer/features/settings/store/settingsModalStore'
import { useAgentStore } from '@renderer/shared/stores/agentStore'
import { SchedulesScreen } from '@renderer/features/schedules/components/SchedulesScreen'
import { SkillCatalogList } from '@renderer/features/skills/components/customize/SkillCatalogList'
import { PinnedSectionView } from '@renderer/features/sessions/components/PinnedSection'
import { useRef } from 'react'
import { hunksToDiffLines } from '@renderer/shared/compute/diffModel'
import { installNativeFixture } from '../fixtures/opencode-ui/native'
import { resetScenario } from '../fixtures/opencode-ui/scenarios'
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

// S6~S8 fixtures (same shapes as `visible-views/probe.tsx`).
const codeRows = Array.from({ length: 5001 }, (_, i) => 'const row' + i + ' = ' + i)
const codeText = codeRows.join('\n')
// The 5,001-line worker-virtualized diff body does not render in a probe page — the same
// failure `check-visible-views.mjs` shows before and after 0335 (candidate row). The surface
// uses a diff that still scrolls but takes the synchronous body path.
const diffRows = codeRows.slice(0, 600)
const diffFile = {
  path: 'sample.ts',
  status: 'modified' as const,
  kind: 'text' as const,
  added: diffRows.length,
  removed: 0,
  lines: hunksToDiffLines([{ value: diffRows.join('\n'), added: true }])
}
function GitDiff({ layout }: { layout: 'inline' | 'side-by-side' }): React.JSX.Element {
  return (
    <DiffReview
      summary={null}
      hasRequest
      patch={{
        files: [diffFile],
        base: { kind: 'none' },
        isRepo: true,
        filesTruncated: false,
        contextLimited: false,
        unavailable: false
      }}
      comparison={{ kind: 'all' }}
      expandedFiles={new Set([diffFile.path])}
      sidebarVisible={false}
      view={{ layout, wrapLines: false, highlightWords: true, ignoreWhitespace: false }}
      draft={null}
      onDraftChange={noop}
      activeRequirementId={null}
      requirements={[]}
      onToggleExpanded={noop}
      onExpandFile={noop}
      onOpenFile={noop}
      onPickComparison={noop}
    />
  )
}
function Artifact({ markdown }: { markdown: boolean }): React.JSX.Element {
  const content = markdown
    ? codeRows.map((_, i) => '## Heading ' + i + '\n\nParagraph ' + i + ' text.').join('\n\n')
    : codeText
  return (
    <ArtifactViewer
      selection={{
        sessionKey: 'probe',
        sessionId: 'probe',
        request: 1,
        expanded: true,
        loading: false,
        mode: markdown ? 'preview' : 'code',
        artifact: {
          publicationId: 'probe',
          artifactFileId: 'probe',
          title: 'sample',
          filename: markdown ? 'sample.md' : 'sample.ts',
          kind: markdown ? 'markdown' : 'text',
          sizeBytes: content.length,
          publishedAt: 1
        },
        result: {
          state: 'ready',
          format: markdown ? 'markdown' : 'text',
          content,
          language: markdown ? 'markdown' : 'typescript',
          mimeType: 'text/plain'
        }
      }}
    />
  )
}
function loadPlan(): void {
  const source = Array.from(
    { length: 2000 },
    (_, i) => `row${i}: plan entry with a [reference](https://example.invalid) and words.`
  ).join('\n\n')
  const session = 'surface-plan'
  useChatStore.setState({
    activeKey: session,
    sessions: {
      [session]: {
        session: {
          ...initialChatState,
          sessionId: session,
          planContent: source,
          pendingPlanReview: { requestId: 'review', plan: source }
        },
        live: { text: '', reasoning: '', reasoningVisible: false },
        subagentMeta: {}
      }
    }
  } as never)
}
const panel = (node: React.JSX.Element): React.JSX.Element => (
  <div
    style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', height: 700 }}
  >
    {node}
  </div>
)

// The Git review mounts like `visible-views/probe.tsx` (flex root → column section).
const diffPanel = (node: React.JSX.Element): React.JSX.Element => (
  <div style={{ position: 'fixed', top: 0, left: 0, right: 0, height: 570, display: 'flex' }}>
    <section
      style={{ height: 560, minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column' }}
    >
      {node}
    </section>
  </div>
)

// AC17 list surfaces `list-<kind>-<rows>` for the D-014 lists (EP-16).
function listRows(kind: string, n: number): React.JSX.Element {
  const sessionsN = Array.from({ length: n }, (_, i) => ({
    ...sessions[i % 300],
    id: 'session-' + i,
    title: 'Session ' + i,
    pinnedAt: 1
  }))
  if (kind === 'projects')
    return fill(
      <ProjectsScreen
        projects={Array.from({ length: n }, (_, i) => ({
          ...projects[i % 300],
          id: 'project-' + i,
          name: 'Project ' + i
        }))}
        loading={false}
        onCreate={async () => {}}
        onOpenProject={noop}
        onTogglePin={noop}
      />
    )
  if (kind === 'allSessions')
    return fill(
      <AllSessionsScreen
        sessions={sessionsN}
        loading={false}
        bodyHits={null}
        agentAppearance={appearance}
        currentSessionId={null}
        onSelect={noop}
        onDelete={noop}
        onRename={noop}
        onTogglePin={noop}
      />
    )
  if (kind === 'artifacts') {
    Object.assign(window, {
      oo: {
        artifacts: {
          catalog: () =>
            Promise.resolve(
              Array.from({ length: n }, (_, i) => ({
                ...artifacts[i % 2000],
                publicationId: 'publication-' + i,
                title: 'Plan ' + i
              }))
            )
        }
      }
    })
    return fill(
      <div className="flex min-h-0 min-w-0 flex-1">
        <ArtifactsView onOpen={noop} onDeleted={noop} />
      </div>
    )
  }
  if (kind === 'schedules')
    return fill(
      <SchedulesScreen
        tasks={Array.from({ length: n }, (_, i) => ({
          id: 'task-' + i,
          projectId: 'project',
          title: 'Task ' + i,
          trigger: { kind: 'hourly' },
          action: { kind: 'shell', command: 'pwd' },
          enabled: true,
          createdAt: 0,
          updatedAt: 0,
          nextRunAt: null,
          running: false,
          lastRun: null
        }))}
        loading={false}
        projects={[]}
        revision={0}
        pickers={{ project: () => null, execution: () => null }}
        onCreate={async () => {}}
        onUpdate={async () => {}}
        onDelete={noop}
        onRunNow={noop}
        onSetEnabled={noop}
        loadRuns={async () => []}
        onOpenSession={noop}
      />
    )
  if (kind === 'skills') return <SkillsList n={n} />
  // pinned: the Nav's pinned section rows (SidebarRows) inside the real sidebar scroller.
  return (
    <TweakProvider>
      <MemoryRouter>
        <div style={{ position: 'fixed', inset: 0, display: 'flex' }}>
          <Sidebar
            projectsSlot={null}
            pinnedSlot={
              <PinnedSectionView
                agentAppearance={appearance}
                sessions={sessionsN as never}
                currentSessionId={null}
                onSelectSession={noop}
                onTogglePinSession={noop}
                onDeleteSession={noop}
                onRenameSession={noop}
              />
            }
            sessionsSlot={null}
            footerSlot={<div>footer</div>}
          />
        </div>
      </MemoryRouter>
    </TweakProvider>
  )
}
function SkillsList({ n }: { n: number }): React.JSX.Element {
  const owner = useRef<HTMLDivElement>(null)
  return fill(
    <div ref={owner} className="min-h-0 flex-1 overflow-y-auto scroll-surface">
      <SkillCatalogList
        owner={owner}
        // One source heading + n − 1 skills = n catalog rows (the limit counts rows).
        skills={Array.from({ length: n - 1 }, (_, i) => ({
          name: 'skill-' + i,
          description: 'Skill number ' + i,
          sourceId: 'src',
          sourceLabel: 'Source',
          enabled: true,
          sourceKind: 'orcinus-orca',
          canToggle: true,
          canRemove: false,
          skillPath: '/s/' + i,
          skillDir: '/s'
        }))}
        onSelect={noop}
      />
    </div>
  )
}

/** Surfaces with more than one scroller name the measured one (default: the tallest). */
const SCROLLER: Record<string, string> = {
  gitInline: '[data-diff-scroll-owner]',
  gitSplit: '[data-diff-scroll-owner]',
  artifactCode: '[data-artifact-viewer-body]',
  artifactMarkdown: '[data-artifact-viewer-body]',
  plan: '[data-plan-task-overview]',
  composer: 'textarea',
  settingsRail: 'nav.overflow-y-auto'
}

// AC16 realistic contexts: the real chat tile with each right-panel tile open.
const PANEL_TILES = ['plan', 'subagent', 'task', 'diff', 'process', 'source'] as const
const chatFixture = (): void => {
  installNativeFixture()
  resetScenario('long-history-selection', 'claude')
}

/** Per-surface setup that must run before render (stores, IPC fixture). */
const SETUP: Record<string, () => void> = {
  chatTile: chatFixture,
  ...Object.fromEntries(PANEL_TILES.map((id) => ['chatTile-' + id, chatFixture])),
  plan: loadPlan,
  composer: () => {
    installNativeFixture()
    resetScenario('long-history-selection', 'claude')
  },
  settings: () => {
    installNativeFixture()
    useSettingsModalStore.getState().show('general')
  },
  // AC10: 32 providers so the Rail overflows.
  settingsRail: () => {
    installNativeFixture()
    useAgentStore.setState({
      agents: Array.from({ length: 32 }, (_, i) => ({
        key: 'provider-' + i,
        provider: 'Provider ' + i,
        adapter: 'opencode'
      }))
    } as never)
    useSettingsModalStore.getState().show('general')
  }
}

/** Per-surface step after render (e.g. type the composer draft). */
const AFTER: Record<string, () => void> = {
  ...Object.fromEntries(
    PANEL_TILES.map((id) => ['chatTile-' + id, () => flushSync(() => panelActions.tile(id))])
  ),
  composer: () => {
    const area = document.querySelector<HTMLTextAreaElement>('textarea')
    if (!area) return
    const value = Array.from({ length: 60 }, (_, i) => 'draft line ' + i + ' with @file chip').join(
      '\n'
    )
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(area, value)
    area.dispatchEvent(new Event('input', { bubbles: true }))
  }
}

const chatTileSurface = (): React.JSX.Element => (
  <MemoryRouter>
    <TweakProvider>
      <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column' }}>
        <ChatTile backendLabel="Claude" canAbort />
      </div>
    </TweakProvider>
  </MemoryRouter>
)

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
  gitInline: () => diffPanel(<GitDiff layout="inline" />),
  gitSplit: () => diffPanel(<GitDiff layout="side-by-side" />),
  artifactCode: () => panel(<Artifact markdown={false} />),
  artifactMarkdown: () => panel(<Artifact markdown />),
  plan: () =>
    panel(
      <PlanTileContent
        emptyDescriptionKey="chat.rightpanel.planEmptyTitle"
        selectHintKey="chat.rightpanel.planEmptyTitle"
      />
    ),
  chatTile: () => chatTileSurface(),
  ...Object.fromEntries(PANEL_TILES.map((id) => ['chatTile-' + id, () => chatTileSurface()])),
  composer: () => (
    <MemoryRouter>
      <TweakProvider>
        <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column' }}>
          <ChatTile backendLabel="Claude" canAbort />
        </div>
      </TweakProvider>
    </MemoryRouter>
  ),
  settings: () => (
    <TweakProvider>
      <SettingsModal />
    </TweakProvider>
  ),
  settingsRail: () => (
    <TweakProvider>
      <SettingsModal />
    </TweakProvider>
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
    __listState(): {
      firstRows: number
      progressive: number | null
      rows: number
      longTasks: number[]
      longTaskAt: string[]
      rowMutations: number
      edge: string
      edgeLoads: number
    }
    __resetRowMutations(): void
    __toEnd(): Promise<void>
    __themeFlip(): Promise<void>
    __mount(name: string): Promise<{
      x: number
      y: number
      scroller: string | null
      scrollHeight: number
      clientHeight: number
      scrollTop: number
    }>
    __scrollTop(): number
    __alignStart(): void
    __alignStop(): { dev: number; scrollTop: number }[]
    __focusComposerEnd(): { x: number; y: number }
    __railState(): {
      items: number
      scrollTop: number
      max: number
      lastVisible: boolean
      lastFocused: boolean
      firstAt: { x: number; y: number }
    }
    __focusRailFirst(): void
    __surfaceBoxes(): {
      id: number
      selector: string
      x: number
      y: number
      width: number
      height: number
    }[]
    __transparent(id: number, on: boolean): void
    __isolateHover(on: boolean): void
    __describeAt(x: number, y: number): string
    __describeNode(this: Element): string
    __describePoint(x: number, y: number): string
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
/** The element at a point with its touch-action and two ancestors (K1 owners). */
window.__describePoint = (x, y) => {
  const out: string[] = []
  let el = document.elementFromPoint(x, y)
  for (let i = 0; el && i < 3; i++, el = el.parentElement)
    out.push(describe(el) + ' {touch-action:' + getComputedStyle(el).touchAction + '}')
  return out.join(' < ')
}
window.__describeNode = function (this: Element) {
  return describe(this)
}
window.__scrollTop = () => scroller?.scrollTop ?? -1

/** AC4: per-frame offset between the decoration's first line and the textarea's first text line. */
let alignSamples: { dev: number; scrollTop: number }[] = []
let alignOn = false
window.__alignStart = () => {
  alignSamples = []
  alignOn = true
  const tick = (): void => {
    if (!alignOn) return
    const area = document.querySelector<HTMLTextAreaElement>('textarea')
    const view = document.querySelector<HTMLElement>('[data-composer-decoration-viewport]')
    const proj = document.querySelector<HTMLElement>('[data-composer-decoration-projection]')
    if (area && view && proj) {
      // Where the textarea's first text line is now vs where the decoration's first line is.
      const box = area.getBoundingClientRect()
      const textTop =
        box.top + area.clientTop + parseFloat(getComputedStyle(area).paddingTop) - area.scrollTop
      alignSamples.push({
        dev: proj.getBoundingClientRect().top - textTop,
        scrollTop: area.scrollTop
      })
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
window.__alignStop = () => {
  alignOn = false
  return alignSamples
}
/** AC10: rail facts — last item visible, focused element. */
window.__railState = () => {
  const rail = document.querySelector<HTMLElement>('nav.overflow-y-auto')!
  const items = [...rail.querySelectorAll<HTMLButtonElement>('button')]
  const last = items.at(-1)!
  const r = rail.getBoundingClientRect()
  const l = last.getBoundingClientRect()
  return {
    items: items.length,
    scrollTop: rail.scrollTop,
    max: rail.scrollHeight - rail.clientHeight,
    lastVisible: l.top >= r.top - 1 && l.bottom <= r.bottom + 1,
    lastFocused: document.activeElement === last,
    firstAt: (() => {
      const f = items[0].getBoundingClientRect()
      return { x: Math.round(f.left + 20), y: Math.round(f.top + f.height / 2) }
    })()
  }
}
window.__focusRailFirst = () => {
  const rail = document.querySelector<HTMLElement>('nav.overflow-y-auto')!
  rail.scrollTop = 0
  rail.querySelector<HTMLButtonElement>('button')!.focus()
}
window.__focusComposerEnd = () => {
  const area = document.querySelector<HTMLTextAreaElement>('textarea')!
  area.focus()
  area.setSelectionRange(area.value.length, area.value.length)
  const r = area.getBoundingClientRect()
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }
}

/** AC16: visible scroll boxes whose opaque background 0335 added (`scroll-surface*`). */
window.__surfaceBoxes = () => {
  const out: {
    id: number
    selector: string
    x: number
    y: number
    width: number
    height: number
  }[] = []
  let id = 0
  for (const el of document.body.querySelectorAll<HTMLElement>('*')) {
    const s = getComputedStyle(el)
    if (!/auto|scroll/.test(s.overflowY + s.overflowX)) continue
    const own =
      el.classList.contains('scroll-surface') || el.classList.contains('scroll-surface-tint')
    const pre =
      el.tagName === 'PRE' && !!el.parentElement?.closest('[class*="[&_pre]:scroll-surface"]')
    if (!own && !pre) continue
    const r = el.getBoundingClientRect()
    const x = Math.max(0, Math.round(r.left))
    const y = Math.max(0, Math.round(r.top))
    const width = Math.min(innerWidth, Math.round(r.right)) - x
    const height = Math.min(innerHeight, Math.round(r.bottom)) - y
    if (width < 8 || height < 8 || s.visibility === 'hidden') continue
    el.dataset.ooSurfaceBox = String(id)
    out.push({ id: id++, selector: describe(el), x, y, width, height })
  }
  return out
}
window.__transparent = (id, on) => {
  const el = document.querySelector<HTMLElement>(`[data-oo-surface-box="${id}"]`)
  if (el) el.style.setProperty('background', on ? 'transparent' : '', on ? 'important' : '')
}
const isolateStyle = document.createElement('style')
isolateStyle.textContent = '[data-oo-isolate-hover] > * { pointer-events: none !important; }'
document.head.append(isolateStyle)
window.__isolateHover = (on) => {
  if (!scroller) return
  if (on) scroller.setAttribute('data-oo-isolate-hover', '')
  else scroller.removeAttribute('data-oo-isolate-hover')
}

const SETUP_DONE = new Set<string>()
// AC17: long tasks, first-frame rows, row mutations during the wheel.
const longTasks: { start: number; duration: number; rows: number | null }[] = []
new PerformanceObserver((list) => {
  for (const e of list.getEntries())
    longTasks.push({ start: e.startTime, duration: e.duration, rows: progressiveRows() })
}).observe({ type: 'longtask', buffered: true })
let longTaskFrom = 0
const probeBusy: [number, number][] = []
// A task overlapping the probe's own work (it starts in the same task as the probe code) is the
// probe's, not the list's.
const ownTask = (t: { start: number; duration: number }): boolean =>
  t.start >= longTaskFrom && !probeBusy.some(([a, b]) => t.start <= b && t.start + t.duration >= a)
let firstRows = 0
let rowMutations = 0
const ROW_SELECTOR = 'li,[data-index],[data-session-id],[data-row]'
// Rows of the attached part: catalogs mark it (`data-progressive-rows`); the Nav (SidebarRows)
// renders a bare fragment, so count its rows unless the virtual window is showing.
const progressiveRows = (): number | null => {
  const marked = document.querySelector('[data-progressive-rows]')
  if (marked) return Number(marked.getAttribute('data-progressive-rows'))
  if (document.querySelector('[data-virtual-selection-scope]')) return null
  return document.querySelectorAll('[data-session-id]').length || null
}
// 0335 AC17′ ④: the paged edge row (`data-page-edge`) — its state and how often it began loading.
const edgeNow = (): string =>
  document.querySelector('[data-page-edge]')?.getAttribute('data-page-edge') ?? 'end'
let edgeLoads = 0
let lastEdge = 'end'
new MutationObserver(() => {
  const now = edgeNow()
  if (now === 'loading' && lastEdge !== 'loading') edgeLoads++
  lastEdge = now
}).observe(document.body, {
  subtree: true,
  childList: true,
  attributes: true,
  attributeFilter: ['data-page-edge']
})
// Jumps to two viewports before the end; the jump's own repaint is the probe's work (excluded
// like the scroller scan), the driver then reaches the edge with real wheel input.
window.__toEnd = async () => {
  if (!scroller) return
  const from = performance.now()
  scroller.scrollTop = scroller.scrollHeight - scroller.clientHeight * 3
  for (let i = 0; i < 20; i++) await new Promise((r) => requestAnimationFrame(r))
  probeBusy.push([from, performance.now()])
}
window.__listState = () => {
  return {
    edge: edgeNow(),
    edgeLoads,
    firstRows,
    progressive: progressiveRows(),
    rows: document.querySelectorAll(ROW_SELECTOR).length,
    longTasks: longTasks.filter(ownTask).map((t) => Math.round(t.duration)),
    // Diagnostics: when each long task happened (ms after mount) and the attached rows after it.
    longTaskAt: longTasks
      .filter(ownTask)
      .map((t) => `${Math.round(t.start - longTaskFrom)}ms:${Math.round(t.duration)}ms@${t.rows}`),
    rowMutations
  }
}
// AC17 ⑦: the long tasks of one theme switch (measured from the switch on).
window.__themeFlip = async () => {
  longTaskFrom = performance.now()
  const root = document.documentElement
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
  for (let i = 0; i < 10; i++) await new Promise((r) => requestAnimationFrame(r))
}
window.__resetRowMutations = () => {
  rowMutations = 0
}
let hoverListener = false
window.__mount = async (name) => {
  root?.unmount()
  host?.remove()
  if (['claude-code', 'claude-work', 'opencode-code'].includes(name)) loadTranscript(name)
  try {
    SETUP[name]?.()
  } catch (error) {
    ;(window as unknown as { __surfaceError?: string }).__surfaceError = String(
      (error as Error)?.message ?? error
    )
  }
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  const list = name.match(/^list-(\w+)-(\d+)$/)
  try {
    SETUP_DONE.add(name)
    longTaskFrom = performance.now()
    firstRows = 0
    edgeLoads = 0
    lastEdge = 'end'
    // ① rows of the first commit that has any (artifacts arrive from an async catalog call).
    const first = new MutationObserver(() => {
      const n = host!.querySelectorAll(ROW_SELECTOR).length
      if (n) {
        firstRows = n
        first.disconnect()
      }
    })
    first.observe(host, { childList: true, subtree: true })
    flushSync(() => root!.render(list ? listRows(list[1], Number(list[2])) : SURFACES[name]()))
  } catch (error) {
    ;(window as unknown as { __surfaceError?: string }).__surfaceError = String(
      (error as Error)?.message ?? error
    )
  }
  for (let i = 0; i < 30; i++) await new Promise((r) => requestAnimationFrame(r))
  // D-014·D-031 lists attach a page in idle time; judge only the attached page (plan B8). AC17 lists measure
  // the attach itself, so they do not wait here.
  for (let i = 0; i < 600 && !list && document.querySelector('[data-page-edge="loading"]'); i++)
    await new Promise((r) => setTimeout(r, 50))
  AFTER[name]?.()
  for (let i = 0; i < 30; i++) await new Promise((r) => requestAnimationFrame(r))
  // Content that arrives from a worker (diff rows) — wait until the named scroller can scroll.
  for (let i = 0; i < 300 && SCROLLER[name]; i++) {
    const el = document.querySelector<HTMLElement>(SCROLLER[name])
    if (el && el.scrollHeight > el.clientHeight + 50) break
    await new Promise((r) => requestAnimationFrame(r))
  }
  // Portals (settings modal) render outside the host — search the whole document.
  const named = SCROLLER[name] ? document.querySelector<HTMLElement>(SCROLLER[name]) : null
  // The probe's own scan (getComputedStyle of every element) is not the list's work: AC17 ignores
  // long tasks that start inside it.
  const scanFrom = performance.now()
  const candidates = [...document.body.querySelectorAll<HTMLElement>('*')].filter((el) => {
    const s = getComputedStyle(el)
    return /auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 50
  })
  scroller = named ?? candidates.sort((a, b) => b.scrollHeight - a.scrollHeight)[0] ?? null
  probeBusy.push([scanFrom, performance.now()])
  if (scroller) {
    new MutationObserver((records) => {
      if (records.some((r) => r.addedNodes.length || r.removedNodes.length)) {
        performance.mark('oo:rows')
        rowMutations++
      }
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
    error: (window as unknown as { __surfaceError?: string }).__surfaceError,
    x: Math.round(rect.left + Math.min(rect.width / 2, 160)),
    y: Math.round(rect.top + Math.min(rect.height / 2, 300)),
    scroller: scroller ? describe(scroller) : null,
    scrollHeight: scroller?.scrollHeight ?? 0,
    clientHeight: scroller?.clientHeight ?? 0,
    scrollTop: scroller?.scrollTop ?? 0
  }
}
