import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from 'cheerio'
import type { Project, SessionListItem } from '../../../../../shared/ipc'
import type { PinnedSessions, ProjectChildSessions, RecentSessions } from '../lib/navSections'
import { PinnedSectionView } from './PinnedSection'
import { PinnedProjectChildren, PinnedProjectsSectionView } from './PinnedProjectsSection'
import { SessionListView } from './SessionList'
import { AllSessionsScreen } from './AllSessionsView'
import { RECENT_NAV_LIMIT } from '../lib/recentNavLimit'
import { PROGRESSIVE_INITIAL_ROWS } from '../../../shared/ui/virtual/limits'
import { formatRelativeDay } from '../../../shared/i18n'
import { ProjectSessionsPanel } from './ProjectSessionsPanel'
import { ArcSpinner } from '../../../shared/ui/ArcSpinner'
import { SessionRow, type AgentAppearanceResolver } from './SessionRow'
import { useSessionsStore } from '../store/sessionsStore'
import { projectNavActions, useProjectNavStore } from '../store/projectNavStore'

// 0203 ΔV1 EP-9 / ΔV2 AT-13a·AT-15 — 구획 컴포넌트는 **받은 목록만** 그리고,
// 어댑터가 파티션의 **다른 칸**을 넘기면 컴파일되지 않는다.
//
// JSX 를 쓰지 않는 이유: vitest include 가 `src/**/*.test.ts` 라 `.tsx` 를 잡지 않는다.
// jsdom·testing-library 없이 react-dom/server 로 돈다(신규 의존성 0, D-013).
//
// **모든 음성 단언에 양성 짝을 둔다**(ΔV2 AT-13a). 음성만 있으면 아무것도 그리지 않는 출력에서
// 자동으로 참이 된다 — r2 의 프로젝트 구획 단언이 정확히 그랬다(접힘 뒤라 0건 렌더).

function session(id: string, title: string, over: Partial<SessionListItem> = {}): SessionListItem {
  return {
    agentKind: 'code',
    id,
    backend: 'claude',
    title,
    updatedAt: 1,
    preview: null,
    projectId: null,
    cwd: null,
    pinnedAt: null,
    ...over
  }
}

// 브랜드는 `splitNavSections` 만 부여한다(EP-12). 테스트 fixture 는 그 산출이 아니므로 여기서
// 캐스트한다 — 프로덕션 어댑터가 받는 값에는 이 경로가 없다.
const asPinned = (items: SessionListItem[]): PinnedSessions => items as PinnedSessions
const asRecent = (items: SessionListItem[]): RecentSessions => items as RecentSessions
const asChildren = (items: SessionListItem[]): ProjectChildSessions => items as ProjectChildSessions

// 상위 조립자가 전달하는 표시 계약만 시험한다. chat feature를 직접 참조하지 않는다.
const resolveAppearance: AgentAppearanceResolver = (kind) =>
  (
    ({
      work: { navIcon: 'checklist', label: 'chat.agent.work' },
      code: { navIcon: 'terminal2', label: 'chat.agent.code' }
    }) as const
  )[kind]

const noop = (): void => {}
const rowHandlers = {
  currentSessionId: null,
  onDeleteProject: noop,
  onSelectSession: noop,
  onTogglePinSession: noop,
  onDeleteSession: noop,
  onRenameSession: noop
}

// 세 구획에 "준 것"과 "주지 않은 것"을 각각 하나씩 둔다. 재파생하는 구현은 주지 않은 쪽을
// 어디선가 끌어와 출력에 넣게 되므로 음성 단언이 그것을 본다.
const GIVEN = session('given', '준-대화')
const WITHHELD = session('withheld', '안준-대화', { pinnedAt: 55 })

const PROJECT: Project = {
  id: 'p1',
  name: '프로젝트하나',
  cwd: null,
  instructions: '',
  createdAt: 0,
  updatedAt: 0,
  pinnedAt: 1
}

function renderPinned(items: SessionListItem[]): string {
  return renderToStaticMarkup(
    createElement(PinnedSectionView, {
      agentAppearance: resolveAppearance,
      sessions: asPinned(items),
      ...rowHandlers
    })
  )
}

function renderRecent(items: SessionListItem[]): string {
  return renderToStaticMarkup(
    createElement(SessionListView, {
      agentAppearance: resolveAppearance,
      sessions: asRecent(items),
      currentSessionId: null,
      onSelect: noop,
      onDelete: noop,
      onRename: noop,
      onTogglePin: noop
    })
  )
}

// 프로젝트 **하위 목록**은 행의 `expanded` 상태 뒤에 있어 구획 단위 렌더로는 0건이 나온다.
// 그래서 하위 목록 단언은 이 컴포넌트를 직접 렌더해서 잰다(0203 D7).
function renderProjectChildren(items: SessionListItem[] | undefined): string {
  return renderToStaticMarkup(
    createElement(PinnedProjectChildren, {
      agentAppearance: resolveAppearance,
      sessions: items === undefined ? undefined : asChildren(items),
      ...rowHandlers
    })
  )
}

function renderProjectsSection(pinnedProjects: Project[] = [PROJECT]): string {
  return renderToStaticMarkup(
    createElement(PinnedProjectsSectionView, {
      agentAppearance: resolveAppearance,
      pinnedProjects,
      projectChildren: {},
      onExpandProject: noop,
      onOpenProject: noop,
      onTogglePinProject: noop,
      ...rowHandlers
    })
  )
}

describe('구획 컴포넌트는 props 목록만 렌더한다 (EP-9 · AT-13a)', () => {
  it('"고정됨"은 준 목록을 그리고 안 준 것은 그리지 않는다', () => {
    const html = renderPinned([GIVEN])
    expect(html).toContain('준-대화') // 양성
    expect(html).not.toContain('안준-대화') // 음성
  })

  it('"최근 대화"는 준 목록을 그리고 안 준 것은 그리지 않는다', () => {
    const html = renderRecent([GIVEN])
    expect(html).toContain('준-대화')
    expect(html).not.toContain('안준-대화')
  })

  it('프로젝트 하위 목록은 준 목록을 그리고 안 준 것은 그리지 않는다', () => {
    const html = renderProjectChildren([GIVEN])
    expect(html).toContain('준-대화') // ← r2 에 없던 양성 짝. 0건 렌더면 여기서 깨진다
    expect(html).not.toContain('안준-대화')
  })

  // AT-05a 의 렌더 절반 — 같은 대화를 한 구획에만 주면 다른 구획 출력에는 없다.
  it('고정된 대화는 고정됨 출력에만 나타나고 최근 출력에는 없다', () => {
    const pinnedHtml = renderPinned([WITHHELD])
    const recentHtml = renderRecent([GIVEN])
    expect(pinnedHtml).toContain('안준-대화')
    expect(recentHtml).toContain('준-대화') // ← 양성 짝: 최근 출력이 비어 있지 않다
    expect(recentHtml).not.toContain('안준-대화')
  })

  it('빈 목록이면 대화 행은 없고 구획 자체는 남는다', () => {
    const pinnedHtml = renderPinned([])
    const recentHtml = renderRecent([])
    // 양성 짝 — 출력이 통째로 비어서 음성이 자동 참이 되는 경우를 배제한다.
    expect(pinnedHtml).toContain('aria-expanded') // 구획 헤더는 렌더됐다
    expect(recentHtml).toContain('아직 저장된 대화가 없습니다') // 빈 문구는 렌더됐다
    expect(pinnedHtml).not.toContain('준-대화')
    expect(recentHtml).not.toContain('준-대화')
  })

  it('하위 목록이 미조회면 로딩, 빈 배열이면 빈 문구를 그린다', () => {
    expect(renderProjectChildren(undefined)).not.toBe('')
    expect(renderProjectChildren([])).not.toBe('')
    expect(renderProjectChildren(undefined)).not.toBe(renderProjectChildren([]))
  })
})

describe('구획 헤더 (D-003 · D-008)', () => {
  it('a newly created project mounts expanded in either group and preserves a manual collapse', () => {
    const initial = useProjectNavStore.getInitialState()
    const prior = { ...initial }
    useProjectNavStore.setState({ expanded: {}, announced: new Set() })
    try {
      projectNavActions.announceCreated(PROJECT.id)
      Object.assign(initial, useProjectNavStore.getState())
      const render = (embedded: boolean): ReturnType<typeof load> =>
        load(
          renderToStaticMarkup(
            createElement(PinnedProjectsSectionView, {
              agentAppearance: resolveAppearance,
              pinnedProjects: [PROJECT],
              embedded,
              projectChildren: { [PROJECT.id]: asChildren([GIVEN]) },
              onExpandProject: noop,
              onOpenProject: noop,
              onTogglePinProject: noop,
              ...rowHandlers
            })
          )
        )
      for (const embedded of [false, true]) {
        const $ = render(embedded)
        expect($('[data-project-id="p1"] button[aria-expanded]').attr('aria-expanded')).toBe('true')
        expect($('[data-session-id="given"]')).toHaveLength(1)
      }
      projectNavActions.setExpanded(PROJECT.id, false)
      projectNavActions.announceCreated(PROJECT.id)
      Object.assign(initial, useProjectNavStore.getState())
      const closed = render(true)
      expect(closed('[data-project-id="p1"] button[aria-expanded]').attr('aria-expanded')).toBe(
        'false'
      )
      expect(closed('[data-session-id="given"]')).toHaveLength(0)
    } finally {
      Object.assign(initial, prior)
      useProjectNavStore.setState(prior)
    }
  })

  it('project rows put the name before a smaller muted complete cwd', () => {
    const cwd = 'C:\\Users\\rlaeodud\\Desktop'
    const $ = load(renderProjectsSection([{ ...PROJECT, name: 'Desktop', cwd }]))
    const row = $('[data-context="project"]')
    expect(row.find('[data-project-name]').text()).toBe('Desktop')
    expect(row.find('[data-project-path]').text()).toBe(cwd)
    expect(row.find('[data-project-path]').hasClass('text-ink3')).toBe(true)
    expect(row.find('[data-project-path]').hasClass('text-[10.5px]')).toBe(true)
    expect(row.find('[data-project-name]').next('[data-project-path]').length).toBe(1)
    expect(row.find('[data-project-path-prefix]').length).toBe(0)
  })

  it('고정 항목이 0개여도 두 구획 헤더가 남는다', () => {
    expect(renderPinned([])).toContain('aria-expanded')
    expect(renderProjectsSection([])).toContain('aria-expanded')
  })

  // 헤더만 남기려고 고정 프로젝트를 비운다 — 프로젝트 **행**의 chevron·kebab 까지 세면
  // 이 단언은 헤더가 아니라 본문을 재게 된다(r2 초안이 그래서 3을 돌려줬다).
  it('구획 헤더의 컨트롤은 접기 토글 하나다 — 추가(+) 액션이 없다', () => {
    const html = renderProjectsSection([])
    expect(html.match(/<button/g) ?? []).toHaveLength(1) // 양성: 토글 1개는 있다
    expect(html).toContain('aria-expanded')
    expect(html).not.toMatch(/aria-label="[^"]*(추가|add)/i)
  })
})

// Google 공식 원본: material-design-icons/symbols/web/{terminal_2,checklist}/
// materialsymbolsoutlined/*_24px.svg. 소비 컴포넌트를 다시 불러 비교하지 않고 원본 glyph를 관측한다.
const TERMINAL_2_PATH =
  'M480-160v-80h320v80H480ZM220-320l-56-56 183-184-183-184 56-56 240 240-240 240Z'
const CHECKLIST_PATH =
  'M222-200 80-342l56-56 85 85 170-170 56 57-225 226Zm0-320L80-662l56-56 85 85 170-170 56 57-225 226Zm298 240v-80h360v80H520Zm0-320v-80h360v80H520Z'

describe('r5 모든 채팅 구획의 모드 아이콘과 완료 색', () => {
  // SSR은 Zustand getInitialState snapshot을 읽는다. 각 테스트 후 원본을 복원한다.
  const snapshot = useSessionsStore.getInitialState()
  const original = { ...snapshot }
  beforeEach(() => Object.assign(snapshot, original))
  afterEach(() => Object.assign(snapshot, original))

  const renderers: [string, (items: SessionListItem[]) => string][] = [
    ['recent', renderRecent],
    ['pinned', renderPinned],
    ['pinned project children', renderProjectChildren],
    [
      'project panel',
      (items) => {
        snapshot.byId = Object.fromEntries(items.map((item) => [item.id, item]))
        snapshot.projectSessionIds = { p1: items.map((item) => item.id) }
        return renderToStaticMarkup(
          createElement(ProjectSessionsPanel, {
            agentAppearance: resolveAppearance,
            projectId: 'p1',
            currentSessionId: null,
            refreshOnTurnEnd: false,
            onSessionSelected: noop,
            onDeleteSession: noop,
            onRenameSession: noop
          })
        )
      }
    ],
    [
      'draft',
      (items) =>
        renderToStaticMarkup(
          createElement(SessionListView, {
            agentAppearance: resolveAppearance,
            sessions: asRecent([]),
            currentSessionId: null,
            onSelect: noop,
            onDelete: noop,
            onRename: noop,
            onTogglePin: noop,
            drafts: items.map((item) => ({
              key: item.id,
              title: item.title,
              agentKind: item.agentKind,
              projectId: null,
              deletable: false
            }))
          })
        )
    ]
  ]

  it.each(renderers)(
    '0293 %s keeps the agent icon fixed and puts status in the right slot',
    (name, render) => {
      snapshot.generatingSessionIds = new Set(['work'])
      snapshot.unseenAttention = new Map([
        ['code', 'completed'],
        ['wait', 'awaiting-response']
      ])
      const $ = load(
        render([
          session('work', '문서 작업', { agentKind: 'work' }),
          session('code', '코딩 대화'),
          session('wait', '응답'),
          session('idle', '유휴')
        ])
      )
      const arc = load(renderToStaticMarkup(createElement(ArcSpinner)))('svg')
      for (const [id, state, label] of [
        ['work', 'in-progress', '답변 생성 중'],
        ['code', 'unseen-complete', '답변 완료'],
        ['wait', 'awaiting-response', '응답 대기'],
        ['idle', 'default', '']
      ]) {
        const row = $(`[data-session-id="${id}"]`)
        const icon = row.find('[data-context="session-agent-kind"]')
        expect(icon.attr('class')).toBe('inline-flex shrink-0')
        expect(icon.attr('data-state')).toBeUndefined()
        expect(icon.attr('aria-label')).toBe(id === 'work' ? '작업' : '코드')
        expect(icon.find('svg')).toHaveLength(1)
        expect(icon.find('path').attr('d')).toBe(id === 'work' ? CHECKLIST_PATH : TERMINAL_2_PATH)
        const status = row.find('[data-context="session-status"]')
        expect(status).toHaveLength(state === 'default' ? 0 : 1)
        if (state === 'default') continue
        expect(status.attr('data-state')).toBe(state)
        expect(status.attr('role')).toBe('img')
        expect(status.attr('aria-label')).toBe(label)
        expect(status.hasClass('h-5')).toBe(true)
        expect(status.hasClass('w-5')).toBe(true)
        expect(status.hasClass('group-hover/session:hidden')).toBe(
          name !== 'project panel' && name !== 'draft'
        )
        expect(status.hasClass('group-hover/catalog-row:hidden')).toBe(name === 'project panel')
        if (state === 'in-progress') {
          expect(status.find('svg')).toHaveLength(1)
          for (const attr of ['width', 'height', 'class'])
            expect(status.find('svg').attr(attr)).toBe(arc.attr(attr))
          expect(status.find('path').attr('d')).toBe(arc.find('path').attr('d'))
        } else {
          expect(status.find('svg')).toHaveLength(0)
          expect(status.find('span.bg-selected')).toHaveLength(1)
          expect(status.find('span.bg-selected').hasClass('ring-selected/20')).toBe(true)
        }
      }
    }
  )

  it.each(renderers)('%s uses official left icons without a right mode label', (_name, render) => {
    const items = [
      session('code', '코딩 대화', { agentKind: 'code' }),
      session('work', '문서 작업', { agentKind: 'work' })
    ]
    const $ = load(render(items))
    for (const [id, label, path] of [
      ['code', '코딩 대화', TERMINAL_2_PATH],
      ['work', '문서 작업', CHECKLIST_PATH]
    ]) {
      const row = $(`[data-session-id="${id}"]`)
      const icon = row.find('[data-context="session-agent-kind"]')
      expect(row.text()).toBe(label)
      expect(icon.attr('role')).toBe('img')
      expect(icon.attr('aria-label')).toBeTruthy()
      expect(icon.find('svg').attr('viewBox')).toBe('0 -960 960 960')
      expect(icon.find('path').attr('d')).toBe(path)
      expect(icon.find('svg').attr('fill')).toBe('currentColor')
    }
  })

  it('only non-viewed attention has a blue ball; opening it preserves the kind icon', () => {
    snapshot.unseenAttention = new Map([['work', 'completed']])
    const item = session('work', '읽지 않은 작업', { agentKind: 'work' })
    const render = (isActive: boolean): ReturnType<typeof load> =>
      load(
        renderToStaticMarkup(
          createElement(SessionRow, {
            appearance: resolveAppearance(item.agentKind),
            session: item,
            isActive
          })
        )
      )
    const hidden = render(false),
      open = render(true)
    expect(hidden('[data-context="session-status"]').attr('data-state')).toBe('unseen-complete')
    expect(open('[data-context="session-status"]')).toHaveLength(0)
    expect(hidden('[data-context="session-agent-kind"]').toString()).toBe(
      open('[data-context="session-agent-kind"]').toString()
    )
    snapshot.generatingSessionIds = new Set(['work'])
    expect(render(true)('[data-context="session-status"]').attr('data-state')).toBe('in-progress')
  })

  it('legacy sessions without a kind retain the Code icon', () => {
    const $ = load(renderRecent([session('legacy', '이전 대화')]))
    expect($('[data-context="session-agent-kind"] path').attr('d')).toBe(TERMINAL_2_PATH)
  })
})

// ── AT-15 · 이음매의 음성 타입 테스트 (ΔV2 EP-11) ──────────────────────────
//
// 렌더 단언은 컴포넌트가 **무엇을 그리는지**만 보고 어댑터가 **무엇을 넘겼는지**는 못 본다 —
// r2 에서 `pinned` 대신 `recent` 를 넘겨도 497 케이스가 전부 초록이었다. `@ts-expect-error` 는
// **뒤집힌 단언**이라 그 줄의 오류가 사라지면 `typecheck` 가 깨진다 — 한 번 심었다 지우는
// 변이와 달리 다음 라운드에도 남는 눈이다(같은 수단의 선례: `src/shared/obj.test.ts` · 0190).
describe('어댑터가 파티션의 다른 칸을 넘기면 컴파일되지 않는다 (AT-15)', () => {
  it('세 구획의 슬롯 브랜드가 서로 대입되지 않는다', () => {
    const pinned = asPinned([GIVEN])
    const recent = asRecent([GIVEN])
    const children = asChildren([GIVEN])

    createElement(PinnedSectionView, {
      agentAppearance: resolveAppearance,
      // @ts-expect-error "고정됨" 구획에 최근 대화 칸을 넘길 수 없다.
      sessions: recent,
      ...rowHandlers
    })
    createElement(PinnedProjectChildren, {
      agentAppearance: resolveAppearance,
      // @ts-expect-error 프로젝트 하위 목록에 고정됨 칸을 넘길 수 없다.
      sessions: pinned,
      ...rowHandlers
    })
    // `@ts-expect-error` 는 **바로 다음 줄**만 덮는다 — 여러 줄 호출이면 오류가 그 줄에 안 찍혀
    // 지시자가 `TS2578`(불필요)로 뒤집힌다. 그래서 나머지 props 를 먼저 묶어 한 줄로 좁힌다.
    const recentProps = {
      currentSessionId: null,
      onSelect: noop,
      onDelete: noop,
      onRename: noop,
      onTogglePin: noop
    }
    createElement(SessionListView, {
      agentAppearance: resolveAppearance,
      // @ts-expect-error "최근 대화" 구획에 프로젝트 하위 칸을 넘길 수 없다.
      sessions: children,
      ...recentProps
    })

    // 올바른 칸은 통과한다 — 브랜드가 모든 대입을 막는 것이 아니라 **혼동만** 막는다.
    expect(renderPinned([GIVEN])).toContain('준-대화')
  })
})

describe('0335 D-016 · EP-17 — Nav recents cap and the all-conversations page', () => {
  const many = (n: number): SessionListItem[] =>
    Array.from({ length: n }, (_, i) => session('s' + i, 'title-' + i))
  it.each([
    [0, 0, false],
    [1, 1, true],
    [50, 50, true],
    [51, 50, true],
    [300, 50, true]
  ])('renders %i recents as %i rows, show-all=%s', (n, rows, more) => {
    expect(RECENT_NAV_LIMIT).toBe(50)
    const html = renderToStaticMarkup(
      createElement(SessionListView, {
        agentAppearance: resolveAppearance,
        sessions: asRecent(many(n)),
        currentSessionId: null,
        onSelect: noop,
        onDelete: noop,
        onRename: noop,
        onTogglePin: noop,
        onShowAll: noop
      })
    )
    const $ = load(html)
    const titles = (html.match(/title-\d+/g) ?? []).filter((t, i, a) => a.indexOf(t) === i)
    expect(titles).toHaveLength(rows)
    if (rows) expect(titles.at(-1)).toBe('title-' + (rows - 1))
    // D-016: "더 보기" is always shown under the recents (0 recents → empty state only).
    expect($('[data-behavior="recents:show-all"]')).toHaveLength(more ? 1 : 0)
  })
})

describe('0335 ΔV2 — all-conversations page', () => {
  const screen = (sessions: SessionListItem[], loading = false): ReturnType<typeof load> =>
    load(
      renderToStaticMarkup(
        createElement(AllSessionsScreen, {
          sessions,
          loading,
          agentAppearance: resolveAppearance,
          currentSessionId: null,
          onSelect: noop,
          onDelete: noop,
          onRename: noop,
          onTogglePin: noop
        })
      )
    )

  it('uses the projects page template: title, count, 전체/고정됨 tabs and a search button', () => {
    const $ = screen([session('a', 'alpha'), session('b', 'beta', { pinnedAt: 5 })])
    expect($('[data-all-sessions] h1').text()).toContain('모든 대화')
    expect($('[data-all-sessions] h1').text()).toContain('2')
    expect(
      $('[data-sessions-tab]')
        .map((_, el) => $(el).text())
        .get()
    ).toEqual(['전체', '고정됨'])
    expect($('[data-all-sessions] button[aria-label="대화 검색"]')).toHaveLength(1)
    expect($('[data-all-sessions] .scroll-surface')).toHaveLength(1)
  })

  it('전체 shows every stored conversation, pinned ones included, past the Nav cap', () => {
    const all = Array.from({ length: RECENT_NAV_LIMIT + 10 }, (_, i) =>
      session('s' + i, 'title-' + i, i === 3 ? { pinnedAt: 1 } : {})
    )
    const $ = screen(all)
    const titles = ($.html().match(/title-\d+/g) ?? []).filter((t, i, a) => a.indexOf(t) === i)
    // 0335 D-014·D-029: the first commit renders the visible part; the rest attach in idle time
    // (Electron AC17 `check-list-attach.mjs`). The list still covers every stored conversation:
    // the spacer reserves the rows not yet attached.
    expect(titles).toHaveLength(PROGRESSIVE_INITIAL_ROWS)
    expect(titles[3]).toBe('title-3')
    expect($('[data-progressive-rows]').attr('data-progressive-rows')).toBe(
      String(PROGRESSIVE_INITIAL_ROWS)
    )
    const spacer = $('[data-progressive-pending]').attr('style') ?? ''
    expect(spacer).toMatch(
      new RegExp(`height:\\s*${(all.length - PROGRESSIVE_INITIAL_ROWS) * 72}px`)
    )
  })

  it("shows each row's date on the right like the artifacts catalog", () => {
    const $ = screen([session('a', 'alpha', { updatedAt: Date.UTC(2024, 0, 2) })])
    const date = $('[data-context="project-session"] button > span').last()
    expect(date.attr('class')).toContain('@[560px]/catalog:block')
    expect(date.text()).toBe(formatRelativeDay(Date.UTC(2024, 0, 2), 'ko'))
  })

  it('renders loading, then the empty state', () => {
    expect(screen([], true)('[role="status"]').text()).toBe('불러오는 중…')
    expect(screen([])('[role="status"]').text()).toBe('아직 저장된 대화가 없습니다.')
  })
})
