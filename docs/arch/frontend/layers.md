# Frontend Architecture — Layers & App Shell (4-layer·디렉토리·boundaries)

> 이 문서의 독자: AI agent (1순위), 팀 동료 (2순위)
> 관련 문서: [../../ARCHITECTURE.md](../../ARCHITECTURE.md) (인덱스), [overview.md](./overview.md), [dom-architecture.md](./dom-architecture.md), [state.md](./state.md)
> 진실의 기준: **코드와 어긋날 경우 코드 우선** — 발견 시 사용자에게 보고.
> Decision rationale: [ADR-002](../../decisions/002-feature-slice-boundaries.md) — 레이어 경계를 강제하는 이유(main 과 같은 원칙).

## 1. 디렉토리 구조

### 1-1. 현재 상태 (코드 기준)

`app/src/renderer/src/` 의 실제 트리 (PR #29 적용, 0078~0093 반영 — 2026-07-10 검증). 4-layer (`app/` · `pages/` · `features/` · `shared/`) 가 ESLint boundaries v6 로 강제됨.

```
src/renderer/
├── index.html                       # React 마운트 + CSP + Google Fonts link
└── src/
    ├── main.tsx                     # React entrypoint (createRoot) + 글로벌 CSS import — 먼저 `installOo()` 로 `window.oo` 를 만들고, 다리가 없으면 실패 화면을 그린다
    ├── App.tsx                      # Provider 합성 루트 (Tweak → Backend → Sessions → Cost → Update → Chat, 초기화/구독 Provider + RootGate)
    ├── env.d.ts                     # Vite 클라이언트 타입
    │
    ├── app/                         ✅ 셸 — 고정 골격. cross-feature wiring 권한.
    │   ├── AppLayout.tsx            # Header + Sidebar (슬롯) + main + OverlayLayer 조립. 본체는 wiring hook 호출 + JSX 만
    │   ├── Header.tsx               # `app-frame-header` — 브랜드 + breadcrumb + WinControls + drag 2-layer + 조건부 업데이트 글자 진입점 `UpdateHeaderEntry`(0085/0086 · 0336) + 햄버거 메뉴(버전 → HeaderVersionModal, 0083)
    │   ├── Sidebar.tsx              # `app-frame-sidebar` — NAV(새 대화·프로젝트·예약됨·아티팩트·엔진&모델·플러그인) + collapsible/resizable + 슬롯 (pinned/projects/sessions/footer). React.memo + 도메인 특정 설정값 (SIDEBAR_MIN/MAX/DEFAULT_WIDTH) 유지
    │   ├── SidebarUserButton.tsx    # 사이드바 하단 사용자 버튼 (언어 플라이아웃 포함)
    │   ├── OverlayLayer.tsx         # `#app-frame-overlay` + `#app-frame-modal` + `#app-frame-debug` 3슬롯 통합 — SearchModal·ConfirmDialogHost·UpdateDialog(0085)·(dev) DebugPanel+UpdateDebugSection 호스트
    │   ├── RootGate.tsx             # 게이트 판정 — 부팅 실패(BootFailureFrame) → 미완료(BootScreen) → 미통과(GateFrame) → 메인.
    │   │                            #   판정 전(gate=null)에는 통과시키지 않는다(fail-closed). prod 는 게이트 선언 0개면 즉시 통과,
    │   │                            #   DEV 는 선언 0개여도 게이트를 세운다(탈출구 = 디버그 패널 우회 토글)
    │   ├── GateFrame.tsx            # 로그인 게이트 셸 (0181 — 구 LoginFrame. features/providers GateLogin 호스트)
    │   ├── BootFailureFrame.tsx     # 부팅 실패 화면 (0180 — 구 LoginFrame 의 나머지 절반)
    │   ├── BridgeMissingScreen.tsx  # preload 다리가 없을 때의 고정 실패 화면 — provider·`window.oo` 없이 그린다 (0324 D-059)
    │   ├── rootElement.ts           # 창의 첫 요소 선택 — 다리 없음이면 BridgeMissingScreen, 아니면 앱
    │   ├── boot/                    # BootScreen + bootStore + steps (부팅 오케스트레이션, 0077)
    │   ├── WinControls.tsx          # minimize/maximize/close IPC. macOS → null
    │   ├── router.tsx               # `<Routes>` — URL path → Page (which). `/`=BootRedirector · `/new`=NewChatLandingPage · `/chat`→/new · `/chat/:sessionId`=ChatPage · `/projects` · `/projects/:projectId` · `/scheduled` · `/artifacts` · `/plugins` · `/agent` · `/captures` · `*`→/new
    │   ├── BootRedirector.tsx       # `/` 라우트 element — settings.lastSessionId → `/chat/<id>` 또는 `/new` replace
    │   └── hooks/                   # cross-feature wiring (셸 내부 전용)
    │       ├── useChatRouteSync.ts      # URL ↔ ChatState 동기화. 새 랜딩의 실제 pathname 진입만 초안을 준비하고, 같은 경로의 sessionId null→non-null 승격을 `/chat/<id>`로 replace
    │       ├── useChatSessionsSync.ts   # inflight: true→false 전환 감지 → sessionsCtx.refresh(). 폴링·pub-sub 없음. AppLayout 에서 호출 (cross-feature wiring 권한 보유).
    │       ├── useProjectDeletion.ts    # Nav·개별 프로젝트 페이지의 확인→DB 삭제→feature별 소속 해제·현재 URL 이동 조합
    │       ├── useSessionHandlers.ts    # navigate(`/chat/<id>`)/chat/sessions 핸들러 합성 + projectNameById. currentSessionId = URL matchPath('/chat/:sessionId') 로 도출 (ChatContext.state 아님 — 활성 하이라이트 SSOT = URL).
    │       └── useSidebarSlots.tsx      # Sidebar React.memo 효과 위한 slot ReactNode 안정화
    │
    ├── pages/                       ✅ 조립 전용 — store 읽기 + features 배치. 비즈니스 로직 0.
    │   ├── NewChatLandingPage.tsx   # `/new` — 하네스별 랜딩. OpenCode는 로고→Composer→작업 컨텍스트, 메시지 있으면 ChatTile
    │   ├── ChatPage.tsx             # `/chat/:sessionId` — backend store → ChatView.backendLabel wiring
    │   ├── ProjectsPage.tsx         # ProjectsView 단순 배치
    │   ├── ProjectLandingPage.tsx   # 프로젝트 제목 → Composer → ProjectSessionsPanel. 랜딩 cwd·전환은 useChatRouteSync, 지침 편집은 제목 메뉴의 dialog가 담당
    │   ├── AgentPage.tsx            # `/agent` — 엔진&모델 설정 (features/engine AgentEnvironmentView 배치, 구 EnginePage)
    │   ├── CapturesPage.tsx
    │   └── useSessionActions.ts     # 페이지 공용 세션 액션 (rename/삭제 확인 다이얼로그 배선, 0083)
    │
    ├── features/                    ✅ 도메인 모듈 — 자기 레이어 내부만 의존. cross-feature import 금지.
    │                                #   (목록은 디렉토리가 진실, 개수는 ../../generated/inventory.md)
    │   ├── backend/                 # BackendProvider, useBackend, InstallerDialog, AuthExpiredModal
    │   ├── chat/                    # ChatProvider, chat store(Zustand)+chatReducer, useSkillAutocomplete, useMentionAutocomplete,
    │   │                            #   ChatTile, ChatTitleBar(폴더 아이콘→제목+인라인 rename), Composer, ChatView, PlanTile,
    │   │                            #   ApprovalCard, AskUserQuestionCard, StatusLine(0093 에서 shared/ui 로부터 이동),
    │   │                            #   UsagePanel(사용량 도넛 팝오버, 0079~0082), UserBubbleText(0083),
    │   │                            #   composer/, transcript/, markdown/(StreamingMarkdown), rightpanel/, format.ts
    │   ├── sessions/                # SessionsProvider, sessions store, useProjectSessions, SessionList, SessionRow, ProjectSessionsPanel, SearchModal(선택은 app callback)
    │   ├── projects/                # projects store(초기 조회는 app/boot/steps), ProjectsView, ProjectLandingHeader,
    │   │                            #   ProjectInstructionsSidebar, CreateProjectModal, EditInstructionsModal
    │   ├── schedules/               # 예약 작업 — schedules store(변경 push 재조회), SchedulesView/Screen, ScheduleRow,
    │   │                            #   ScheduleTaskModal, TriggerFields, RunHistory, lib/(scheduleForm·triggerLabel·taskActions)
    │   ├── cost/                    # CostProvider, cost store (일/주/월·provider별 사용량 미러, refreshCost) — 0079~0082
    │   ├── settings/                # SettingsModal + 탭(General/Usage/ProviderUsage) + settingsModalStore (0079~0082)
    │   ├── update/                  # UpdateProvider, updateStore(dummyMode 포함), UpdateDialog, UpdateDebugSection — 인앱 업데이트 UX (0085/0086)
    │   ├── providers/               # 연결(provider) — GateLogin(로그인 랜딩), useProviderGate, ProviderDetail,
    │   │                            #   principal.ts(신원 선택 규칙, 순수), bypassStore(DEV 우회 토글)
    │   ├── skills/                  # ExtensionsCatalogView + customize/ (tabs·list·detail·모달들),
    │   │                            #   useCustomizeSkills·useMcpServers·useProviders, extensionsModalStore, AddMcpServerModal
    │   ├── engine/                  # AgentEnvironmentView(구 EngineView), EngineFormModal(단일 화면, 0090), EngineCard, EngineModelList
    │   ├── captures/                # CapturesView
    │   └── debug/                   # (dev 전용) DebugPanel(Tweaks 컨트롤 흡수), useDebugMock — MockAdapter 하네스 UI. OverlayLayer 가 `import.meta.env.DEV` 게이트로 마운트
    │
    ├── shared/                      ✅ 범용 — 도메인 로직 0. 모든 레이어 의존 가능.
    │   ├── navigation/              # routes.ts (path 패턴 + 라벨 + breadcrumb 카탈로그 — AppLayout matchPath 소스)
    │   ├── i18n/                    # i18next 초기화 + 리소스 번들 + datetime 로캘 포맷 (0096/0097)
    │   ├── theme/                   # TweakProvider(인스턴스별 설정 store·DOM 효과), useTweakContext(필수 selector)
    │   ├── hooks/                   # useSkills (oo:skills:list), useAgents (engine/provider 목록), useDragResize (1D 드래그→숫자 일반 메커니즘)
    │   ├── stores/                  # agentStore (engine/provider 공유 store — 카드·Composer/ModelMenu 싱크)
    │   ├── api/transport/           # renderer 전송층 — preload 다리 위에 `window.oo` 설치(install) · 채널 소유에 따른 전송 선택(oo) · 호스트 포트 클라이언트 · 세션 이력 페이지·갱신 클라이언트 (0324 D-058)
    │   ├── api/ipc.ts               # `window.oo.*` 타입드 래퍼 — chatApi/backendApi/installApi/settingsApi/skillApi/fileApi/sessionApi/projectApi/windowApi/costApi/updateApi/debugApi(dev 전용)
    │   ├── config/theme.ts          # ThemeId 타입 + TRANSCRIPT_TEXT_SCALE·TRANSCRIPT_WIDTH_PX
    │   ├── logging.ts               # renderer 로그를 oo:log:emit 으로 중계 (0123/0124)
    │   └── ui/                      # Icon, Status, Popover, CopyIconButton, FloatingPanel(+ PanelSection/Toggle/Radio/Select/Slider atom),
    │                                #   Modal(공용 모달 셸, 0093 일반화), ConfirmDialogHost+confirmDialogStore(삭제 확인, 0083), RenameInput(0083),
    │                                #   Meter·UsageCircle·usageTone(사용량 시각화, 0079/0080), AutoGrowTextarea, ReadingColumn, OoLogo, Button, Toggle,
    │                                #   markdown/(Markdown·CodeBlock — features/chat 에는 StreamingMarkdown 만 잔류), elapsed, mock
    │
    └── styles/                      ✅
        ├── tokens.css               # Tailwind @theme + [data-theme] 스코프 (white 루트 기본값 + dark)
        └── app.css                  # @import tailwindcss + @layer base + @utility kbd
```

> **부재 확인 (`frame/` · `screens/` · `state/` · `components/`)**: 위 네 디렉토리는 코드에 존재하지 않는다. 4-layer 로 완전 해체됐다(PR #29). 해체 전후 귀속 매핑은 `git log`(PR #29, 2026-05-27)가 갖는다 — 이력은 architecture 가 아니다(`docs/AGENTS.md` 규칙 4).

### 1.1 디렉토리 책임 규칙

`features/chat`, `features/engine`은 각 feature 안의 `harnesses/claude/`·`harnesses/opencode/`에 하네스 전용 구현을 둔다. Chat의 공통 입력·메시지·패널 host는 `harnesses/common/`, engine의 공통 상태·폼은 각 feature의 `common/`이 소유한다. 도메인 지식을 가진 공통 코드를 전역 `shared/`로 올리지 않는다.

페이지와 feature의 조립 진입점은 `Backend`로 하네스별 모듈을 선택하고 공통 구현에 정책·컴포넌트 슬롯을 주입한다. 순수 정책 catalog와 표면별 React registry를 구분해 store나 transcript가 관련 없는 화면 구현을 끌어오지 않게 한다. 등록은 정적 타입 검사로 누락을 확인하며, 공통 구현에서 구체 하네스나 선택 registry로 거슬러 올라가는 의존과 하네스 형제 간 의존은 ESLint가 거부한다.

초안·첨부를 가진 input controller는 하네스별 컴포넌트 아래에서 다시 생성하지 않는다. 공통 부모와 입력 인스턴스는 유지하고 표현·controls·dock만 교체한다. 세션 store/reducer와 feature 간 데이터 전달은 기존 pages/app 조립 규칙을 따른다.

엔진의 공통 JSON 편집 폼과 OpenCode 신규 공급자 폼은 조립 진입점에서 선택한다. 저장은 공통 engine API를 사용하며 native 공급자 템플릿·필드 변환은 하네스별 구현이 제공한다. OpenCode 1.x 설정 형상은 `features/engine/harnesses/opencode/v1/`에 있다. 정규 IPC DTO만 소비하는 chat UI·엔진 폼 UI·로고는 API 버전에 종속시키지 않는다. Claude 설치·로그인 만료 안내는 backend feature의 Claude 구현이 소유한다.

> PR #29 로 강제됨 (ESLint `eslint-plugin-boundaries` v6 `boundaries/dependencies` 규칙). 의존 방향: `app/` → `pages/` → `features/` → `shared/`. 위반 시 `npm run lint` 가 차단.

- **`app/`**: Provider 합성 + 라우터 + 앱 셸 레이아웃 원자. `router.tsx` = 어느 pages/를 보여줄지. `AppLayout.tsx` = 셸 조립 (wiring hook 호출 + JSX 만). Header/Sidebar/OverlayLayer/WinControls = 레이아웃 컴포넌트 — 셸의 *도메인 특정 설정값과 적용* (예: `SIDEBAR_MIN/MAX/DEFAULT_WIDTH` + `setTweak('sidebarWidth', n)`) 은 컴포넌트 자체에 잔류 (공용 인프라가 아니므로). cross-feature wiring (chat→sessions 동기화, 다중 도메인 핸들러 합성, slot 안정화 등) 은 **`app/hooks/`** 에 캡슐화. ❌ 도메인 비즈니스 로직 (UI 위젯 설정/적용을 넘어선 도메인 규칙) 금지.
- **`pages/`**: 라우터가 `<Outlet>` (`app-frame-body > main`) 에 마운트하는 진입점. **무엇을 배치할지 조립만. 비즈니스 로직 없음.** features/ + shared/ 를 가져다 배치하는 역할.
- **`features/<domain>/`**: 도메인 기능 모듈. 6-슬롯 (`components/` / `hooks/` / `api/` / `store/` / `types.ts` / `index.ts`). 외부 노출: `index.ts` barrel 만. 다른 feature 의 내부 파일 직접 import 금지. features 간 직접 의존 금지 — 공유 필요 시 `shared/` 로. **IPC 호출: `shared/api/ipc.ts` 래퍼 경유만 허용. `window.oo.*` 직접 호출 금지.**
- **`shared/`** (renderer 내부): 도메인 지식 없는 재사용 자산. `ui/` = 도메인-무관 UI 원자 (구 `components/atoms/`). `hooks/` = 도메인-무관 hook — 셸 컴포넌트의 *재사용 가능한 메커니즘* (예: 1D 드래그→숫자 `useDragResize`) 도 여기에. *도메인 특정 설정* (sidebar 폭 경계, sessions 액션 wiring 등) 은 shared 자격 미달. `api/ipc.ts` = `window.oo.*` 타입드 래퍼. `config/` = 상수·테마 타입. **store / 도메인 hook import 금지.**
- **`styles/`**: Tailwind + CSS 변수만. JS 의존 없음.

### 1.2 새 파일을 만들 때 결정 흐름

1. **어느 페이지를 보여줄지 (라우팅)?** → `app/router.tsx` 에 경로 추가
2. **페이지 조립 (배치만, 로직 없음)?** → `pages/XxxPage.tsx`
3. **도메인 비즈니스 로직 (컴포넌트·hook·reducer)?** → `features/<domain>/components/` 또는 `features/<domain>/hooks/`
4. **도메인-무관 UI 원자 (presentational only)?** → `shared/ui/`
5. **도메인-무관 hook?** → `shared/hooks/`
6. **앱 셸 레이아웃 (라우팅 시 재마운트 없는 고정 컴포넌트)?** → `app/` 직속
7. **CSS 변수 추가?** → `styles/tokens.css` 의 `@theme` + 두 테마 스코프(white/dark) 모두

> 분해 가이드 (`app/AGENTS.md` 원칙 9): 한 파일이 (a) 5+ 컴포넌트를 담거나 (b) 400줄을 넘으면 분해 검토. 새 파일은 위 결정 흐름에 따라 배치.

### 1.A App Shell 조립 규칙 (PR #29 적용 완료)

#### 정규 레이아웃 다이어그램

```
app/AppLayout.tsx
└── app-frame                                    ← Frame 컨테이너
    ├── Header (TitleBar)                        ← 고정. 라우팅 시 재마운트 없음.
    ├── app-body (flex row)
    │   ├── Sidebar (aside)                      ← 고정. React.memo. 전용 selector만.
    │   └── main [data-context="route-target"]
    │       └── <Outlet />                       ← ★ 여기만 라우팅 전환 시 교체 → pages/ 마운트
    └── OverlayLayer                             ← z-index 토글, useOverlay() hook 제어
```

#### 슬롯별 불변 규칙

| 슬롯 | 규칙 | 위반 예시 |
|---|---|---|
| **Header** | 라우팅 변경 시 재마운트 없음. 도메인 상태 직접 소비 금지. | Header 안에서 useChat() 호출 |
| **Sidebar** | `React.memo()` 필수. NavigationContext/TweakContext/SessionsContext selector만 구독. ChatContext 직접 구독 금지. | Sidebar 에서 chat 스트리밍 상태 읽기 |
| **`<Outlet>`** | `app-frame-main` 슬롯 자식만 교체. Header/Sidebar unmount 없음. | 화면 전환 시 Header 리렌더 |
| **OverlayLayer** | `ModalLayer + DebugLayer` 통합. `useOverlay()` hook이 `modalActive` bool 관리. z-index 직접 토글. | 별도 backdrop 컴포넌트 추가 |

#### 조립 위치 원칙

- 셸 조립 = `app/AppLayout.tsx` 단일 파일에서 직접.
- `AppShell`, `AppContainer` 등 중간 wrapper 로 숨기지 않는다.
- Provider 합성은 `app/providers/` 에서 수행, 조립 파일은 JSX 레이아웃만.

#### 3계층 역할 구분

| 계층 | 역할 |
|---|---|
| `app/router.tsx` | **어느 pages/를 보여줄지** 결정 |
| `pages/XxxPage.tsx` | **무엇을 배치할지** 조립만 (비즈니스 로직 없음) |
| `features/<domain>/` | **실제 비즈니스 로직** (components + hooks + reducer) |

#### 적용 결과 (PR #29 + PR #30)

| 항목 | 적용 후 상태 |
|---|---|
| `frame/` 디렉토리 | ✅ 부재 — `app/` / `features/` / `shared/` 로 완전 분산 |
| ChatTile 위치 | ✅ `features/chat/components/ChatTile.tsx` |
| Composer 위치 | ✅ `features/chat/components/composer/` |
| 오버레이 | ✅ `app/OverlayLayer.tsx` 통합 (overlay/modal/debug 3슬롯, z 부호 반전 토글) |
| AppLayout 본체 | ✅ wiring 3-hook (`app/hooks/useChatSessionsSync` · `useSessionHandlers` · `useSidebarSlots`) 로 분리. 본체는 hook 호출 + JSX 조립만 (30여 줄). 도메인 Context 직접 구독 0건. |
| Sidebar 메모이제이션 | ✅ `React.memo()` + NavigationContext/TweakContext selector 한정 구독 (도메인 슬롯은 props 주입) |
| Sidebar 드래그 메커니즘 | ✅ `shared/hooks/useDragResize` 로 분리 (sidebar 핸들바·설정값 모르는 일반 1D 드래그→숫자 hook). `SIDEBAR_MIN/MAX/DEFAULT_WIDTH` 상수·`asideRef`·`setTweak('sidebarWidth', n)` 적용은 Sidebar 잔류 (도메인 특정 설정) |

---

프로젝트 목록은 `ProjectsScreen`이 아티팩트와 같은 중앙 목록 레이아웃 및 `CatalogListRow`를 사용하며 항목 제목 아래에 저장된 경로를 표시한다. 개별 프로젝트 landing은 새 대화와 같은 외곽 폭 및 `ReadingColumn` 거터로 제목·Composer·대화 목록을 맞춘다. `/plugins`는 `PluginsPage`가 `ExtensionsCatalogView`를 조립하고 제목 아래 가로 스킬·MCP·연결 탭으로 `CatalogListRow` 목록을 전환한다. 선택한 항목은 목록 옆 `ResizableSidePane`에 열며, 탭과 항목 ID를 함께 사용해 상세 폼 수명을 구분한다. 패널은 너비 조절과 전체 확대·복원을 지원하고 확대 중에는 뒤의 목록을 inert 처리한다. 닫으면 원래 항목으로 초점을 돌려준다.
