# app/ — 코딩 에이전트용 가이드

이 디렉토리는 **Orcinus orca v1 의 실제 구현체** (electron-vite + React/TypeScript) 가 사는 곳이다. 이 파일은 **영속 작업 지침이지 changelog 가 아니다** — 완료 이력은 `git log`, 진행 중 작업은 [`../docs/handoff/INDEX.md`](../docs/handoff/INDEX.md).

> **정본 우선.** 아키텍처 상세 — 모듈 트리·Provider 합성 순서·DOM 마커 체계·IPC 카탈로그·보안 근거 — 의 SSOT 는 `../docs/` 다. 본 문서는 **app 디렉토리에서 코드를 짤 때의 작업 규칙**만 담는다. 본문과 SSOT 가 어긋나면 `../docs/` 와 코드가 진실이다.

## 스택 스냅샷

| 항목     | 값                                                              |
| -------- | -------------------------------------------------------------- |
| 빌드     | electron-vite (main/preload/renderer 3-config) + electron-builder |
| Electron | 39.x (`frame: false` + macOS `titleBarStyle: 'hidden'`)        |
| React    | 19.x                                                           |
| TypeScript | 5.x (strict, target ES2022)                                  |
| 스타일   | Tailwind CSS v4 (`@tailwindcss/vite`, CSS-first `@theme`)      |
| DB       | better-sqlite3@^12 (`<userData>/orcinus-orca.db`, WAL)                 |
| 스케줄링 | croner (`main` 프로세스 in-app cron, 앱 실행 중만 발화) |
| 라우팅   | react-router-dom v7 (`app://` 커스텀 스킴 + BrowserRouter)     |

## 모듈 레이아웃

**렌더러 4-layer** — 의존은 한 방향만 허용하며 ESLint `boundaries` v6 (`boundaries/dependencies`) 로 빌드 시 강제된다:

```
app/         → pages · features · shared      (셸: Provider 합성 · router · AppLayout)
pages/       → features · shared              (조립만 — Context 읽기 + features 배치. 로직 0)
features/<X>/ → shared + 동일 feature 내부     (도메인 로직. 다른 feature → 차단)
shared/      → shared 내부만                  (범용 atom. 도메인 로직 0)
```

전체 디렉토리 트리 · 슬롯별 책임 · App.tsx Provider 합성 순서는 [`../docs/arch/frontend/layers.md`](../docs/arch/frontend/layers.md) 가 정본이다 (여기 사본을 두면 드리프트한다). cross-feature 데이터가 필요하면 역방향/타-feature import 대신 **pages/ 또는 app/ 에서 props 로 전달**한다.

**Node 쪽 실행 주체 배치와 레이어 경계** — Node 쪽 코드는 실행 주체별로 `src/main/`(셸) · `src/agent/`(에이전트 호스트) · `src/data/`(데이터 호스트) · `src/node/`(공용) 네 디렉토리에 나뉘며([ADR-013](../docs/decisions/013-execution-subject-layout.md)), 네 디렉토리 모두 같은 **feature 수직 슬라이스 + adapters 한정 ports&adapters + 얇은 infra + app composition root** DAG 를 따른다(하향 한 방향만):

```
app           → 전부                                                 (컴포지션 루트 — 부팅 배선·핸들러 등록·턴 셋업)
features/<X>/ → 같은 feature · contracts · adapters · infra · shared (수직 슬라이스 — 주체가 달라도 교차 feature 차단)
contracts     → contracts · adapters · infra · shared                (턴/버스/런타임/인증 타입 계약)
adapters      → adapters · adapter-impl · infra · shared             (SessionAdapter 포트 & 구현)
infra         → infra · shared                                       (DB·bus·config·ipc·net·log·git·shell 헬퍼)
shared        → shared 내부만                                        (순수 타입/상수/zod, 런타임 의존 0)
```

하향 의존만 + feature 끼리 교차 import 금지를 `eslint-plugin-boundaries`(v6) + `import/no-cycle` 로 강제(`eslint.config.mjs` 의 `src/{main,agent,data,node}/**` · `src/shared/**` 블록). 공용 레이어·슬라이스·네트워크 규칙 정본은 [`src/AGENTS.md`](src/AGENTS.md), 주체별 규칙은 [`src/main/AGENTS.md`](src/main/AGENTS.md) · [`src/agent/AGENTS.md`](src/agent/AGENTS.md) · [`src/data/AGENTS.md`](src/data/AGENTS.md) · [`src/node/AGENTS.md`](src/node/AGENTS.md).

**Node 쪽 / preload 핵심 경로** (채널 전수·계약은 [`../docs/IPC_CONTRACT.md`](../docs/IPC_CONTRACT.md), 실행 주체·경계·배치 정본은 [실행 모델](../docs/arch/execution-model.md)):

| 경로 | 책임 |
| --- | --- |
| `src/main/` | **Electron 셸** — 진입점 `src/main/index.ts`, 두 호스트 감독·셸 서비스(`src/main/app/shell/`), 자동 업데이트(`src/main/app/updater.ts` · `updater-feed.ts`), 브라우저 로그인 창(`src/main/infra/browser-session.ts`). 구역 Z1·Z2(`scripts/check-ui-thread.mjs`). |
| `src/agent/` | **에이전트 호스트** — 진입점 `src/agent/app/agent-host/entry.ts` · 조립 `bootstrap.ts`, 턴 셋업(`src/agent/app/chat-turn/` — 표는 [`src/agent/AGENTS.md`](src/agent/AGENTS.md)), 어댑터 구현(`src/agent/adapters/claude/` · `opencode/v1/`), 슬라이스(`chat` · `sessions` · `approvals` · `worktrees` · `orchestration` · `harnesses` · `extensions`), 세션 발행기(`src/agent/features/sessions/session-publisher.ts`)·Git 인프라(`src/agent/infra/git/`). 구역 Z3~Z5. |
| `src/data/` | **데이터 호스트** — 진입점 `src/data/app/data-host/entry.ts` · 조립 `bootstrap.ts`, SQLite DB·마이그레이션(`src/data/infra/db/`), 설정·비밀(`src/data/infra/settings-store.ts` · `config/secret-store.ts` · `vault.ts`), 슬라이스(`auth` · `gate` · `plugins` · `history` · `usage` · `scheduler` · `scheduled-tasks`), 배포 확장(`src/data/app/deployment/plugins.ts`). 구역 Z6~Z8. |
| `src/node/` | **Node 공용** — 호스트 공용 부팅·포트(`src/node/app/host-process.ts` · `boot-report.ts` · `host-port-server.ts`), 공용 계약(`src/node/contracts/`), 공용 인프라(`ipc` · `log` · `net` · `config` · `errors` · `vars` · `shell` · `db/file-database.ts`), Node 전용 스키마(`src/node/shared/protocol.ts`). |
| `src/shared/` | 창(renderer/preload)과 Node 쪽이 함께 쓰는 순수 상수·타입·유틸(`src/shared/ipc.ts` · `src/shared/usage/` 등). 런타임 의존 0. |

> 레이아웃에서 벗어나려면 사용자에게 먼저 확인하고, [ADR-013](../docs/decisions/013-execution-subject-layout.md) 와 코드를 동시에 갱신한다.

## 보안 베이스라인

`BrowserWindow` 생성 시 아래를 **명시**한다 — 스캐폴드 기본값을 신뢰하지 말 것. 템플릿은 이미 올바르나 변경 시 반드시 유지한다:

```ts
new BrowserWindow({
  webPreferences: {
    contextIsolation: true,  // 필수
    nodeIntegration: false,  // 필수
    sandbox: true,           // 필수
    devTools: import.meta.env.DEV, // 필수 — production 빌드에서 false (DevTools 차단)
    preload: join(__dirname, '../preload/index.js')
  }
})
```

- **CSP** (`src/renderer/index.html`): 외부 출처는 Google Fonts(`style-src … https://fonts.googleapis.com; font-src … https://fonts.gstatic.com`)와 Anthropic 자산 프록시(`img-src 'self' data: https://assets-proxy.anthropic.com`)만 허용 — 지시어 전문은 `../docs/arch/backend/security.md §1.6`.
- **외부 URL 로드 금지** — `webContents.setWindowOpenHandler` 로 차단 + OS 기본 브라우저 위임. DevTools 는 production 빌드에서 막는다 — 모든 창 생성자가 `webPreferences.devTools: import.meta.env.DEV` 를 명시하고, 빠뜨리면 `scripts/policy/browser-window-devtools.test.ts` 가 실패한다(`../docs/arch/backend/security.md §1.5`).
- 비밀은 `safeStorage` 로만 봉인한다 — MCP 인증값 + provider vault(`infra/vault.ts`). raw secret의 반출 예외는 `../docs/arch/backend/security.md §1.4-b` 경계표가 정본이다. OpenCode에는 사용자 MCP 실행 값과 bridge capability만 자식 환경으로 전달하며 내장 서비스 credential은 main에 유지한다 — 표 밖의 신규 노출 금지.
- **main 에서 Node 전역 `fetch` 를 쓰지 않는다** (0173/0174). 전역 `fetch(` 를 부를 수 있는 파일은 `infra/net/net-fetch.ts` 하나뿐이고, 소비자는 `typeof fetch` 포트로 **주입받는다**(기본값 금지 — 기본값은 곧 조용한 Node 스택 복귀). 위반은 `scripts/policy/no-node-fetch.test.ts` 가 잡는다. Chromium 스택을 무는 파일은 `net-fetch`·`net-request`·`browser-session` 셋뿐이다 — 근거·`redirect:'manual'` 의미차 → `../docs/arch/backend/security.md` §1.8·§1.9.
- 근거 · credential 모델 상세 → [`../docs/arch/backend/security.md`](../docs/arch/backend/security.md).

## DB · 캐시 정책 (app 고유)

- `better-sqlite3@^12` raw + prepared statements. 12.x 메이저 = Electron 39 V8 ABI 호환 (11.x 비호환, Windows prebuild 포함). ORM 미도입 — Drizzle 재검토는 Phase 4.
- **DB 위치** `<userData>/orcinus-orca.db` (`app.getPath('userData')` 단일 출처). 부팅 PRAGMA `journal_mode=WAL` + `foreign_keys=ON`. **dev/prod 데이터 격리**: `import.meta.env.DEV`(정확히 `npm run dev`)면 `index.ts` 가 부팅 전 `userData` 를 sibling `orcinus-orca-dev` 로 리디렉션한다(`devUserDataDir`, `infra/config/paths.ts`) — DB·WAL·마이그레이션 백업·secret-store 가 실제 설치본과 통째로 분리된다. prod 번들에선 dead-code 제거.
- **마이그레이션** `NNNN_<name>.sql` (4자리 zero-pad). **머지된 마이그레이션 파일은 절대 수정 금지** — 변경은 새 파일로. SQL 은 vite `?raw` 로 main 번들에 인라인. 상태는 `_migrations(name PK, applied_at)` 메타.
- **하네스 원본이 SSOT.** 세션과 하네스 리소스는 native 경로를 사용하고 Orcinus orca DB는 대화 사본·검색·앱 메타데이터를 보관한다. 목록 제거는 `hidden_at`만 기록하며 native 원본·작업 폴더·기존 보관 행을 삭제하지 않는다. 화면 로딩은 자동 복구하지 않는다. 명시 전송에서 확인된 원본 missing만 보관 전체+새 입력으로 복구하며, 안전한 입력 한도 초과 시 전송을 중단하고 보관을 유지한다. unavailable·인증·경로 충돌에는 재생성·재전송하지 않는다.
- **메모리 캐시**: `chatStore`의 `sessions`는 재열기 중 기존 화면을 유지한다. 캐시 재진입도 IPC로 native 이력을 확인하며 지각 응답·진행 중 실행은 덮어쓰지 않는다. 목록 제거 시 `invalidateSessionCache(id)`로 엔트리를 지운다. 크기 제한 없음 (LRU cap은 Future Scope).
- 스키마 · FTS5 · WAL 상세 → [`../docs/arch/backend/persistence.md`](../docs/arch/backend/persistence.md).

## 스타일링 · renderer 규칙

Tailwind 시맨틱 토큰 · 그룹 스코프 격리(`group/<이름>`) · 단일 파일 분해 가이드 ·
4-layer 의존 방향은 [`src/renderer/AGENTS.md`](src/renderer/AGENTS.md) 가 갖는다.

## 의존성 정책

- TRD §2 Stack 표 **밖**의 패키지 추가는 **사용자 승인 필수** + PR 설명에 _왜_ 명시.
- 이미 채택 (도입 시점만 자유): React, react-markdown(+remark-gfm), Markdown 워커용 unified·remark-parse·remark-rehype와 화면 변환용 hast-util-to-jsx-runtime, shiki, electron-store, zod, zustand@5, vitest, Tailwind v4, better-sqlite3@12, react-router-dom v7, croner, electron-updater@6, diff, `@tanstack/react-virtual`@3(transcript 가상화, 0102), i18next/react-i18next(0096, devDeps), recharts(설정 사용량 차트, 0112), Confluence storage→markdown 변환 3종(`cheerio`·`turndown`·`turndown-plugin-gfm`, 0160 승인 — **0188 이설**: `features/plugins/confluence/`), undici(devDeps), `@opencode/client`(OpenCode 2.x 서버 클라이언트, devDeps · 정확한 버전 고정 — 번들에 들어가므로 설치본의 의존성이 아니다. `src/agent/adapters/opencode/v2/` 안에서만 import), `@agentclientprotocol/sdk`(ACP 타입·메서드 상수·오류·앱 연결, 정확한 버전 고정 — 프록시(타입 `src/shared/acp/sdk.ts` · 값 `src/agent/adapters/common/acp-sdk.ts`)로만 import, ADR-026 · ADR-030). 템플릿 동봉(사전 승인): `@electron-toolkit/{utils,preload}`. (playwright 는 TRD 채택 목록에 있으나 아직 미설치 — 도입 시 devDependency 추가.)
- 미정 항목 (PRD §11 / TRD §10 — 단독 결정 금지): 코드 서명(현재 unsigned NSIS) · 텔레메트리 · 라이센스 · 성능 SLA · 기본 백엔드. (패키징=electron-builder NSIS·자동 업데이트=electron-updater 는 0084~0089 로 채택 완료.)

## 빌드 / 실행

| 스크립트                  | 동작                                                                                          |
| ------------------------- | --------------------------------------------------------------------------------------------- |
| `npm run dev`             | `predev` 에서 better-sqlite3 Electron ABI 보장 후 electron-vite dev (HMR). |
| `npm run build`           | `prebuild` 에서 better-sqlite3 Electron ABI 보장 후 `npm run typecheck && electron-vite build` → `out/` |
| `npm run build:{win,mac,linux}` | electron-builder 플랫폼 배포 산출                                                        |
| `npm run typecheck`       | `tsc --noEmit` 3분할 — `typecheck:node`(tsconfig.node) + `typecheck:web`(tsconfig.web) + `typecheck:test`(tsconfig.test — main 테스트 타입) |
| `npm run lint` / `format` | ESLint (boundaries 포함, `./src` + `./scripts`) / Prettier                                     |
| `npm test`                | `pretest` 에서 better-sqlite3 Node ABI 보장 후 `vitest run` + `node --test "scripts/*.test.mjs"`(각 스크립트의 단위 테스트 — 개수는 `scripts/` 가 진실). `test:watch` = watch |
| `npm run release:{patch,minor,major}` | `npm version <bump>` — package.json+lock bump·커밋·`v*` 태그 원샷 (release.yml 트리거, 0088) |

### better-sqlite3 ABI · 제약 환경 게이트 가이드 (에이전트 필독)

`better-sqlite3` 네이티브 모듈은 **Electron 런타임 ABI** 와 **plain Node/Vitest ABI** 를 동시에 만족할 수 없다(한 번에 하나). `scripts/ensure-sqlite-abi.mjs` 가 `pretest`(Node = `npm rebuild better-sqlite3`)·`predev`/`prebuild`/`postinstall`(Electron = `electron-builder install-app-deps`) 진입점에서 현재 target ABI 를 멱등 보장한다. 수동 `npm rebuild better-sqlite3` 를 게이트 통과 절차로 요구하지 않는다.

**어떤 명령이 ABI 를 뒤집는가 — 코드 수정 루프에서 필히 구분.** ABI 를 바꾸는 것은 **오직 pre/post 훅이 붙은 4개 명령**뿐이다:

| 명령 | 훅 | 결과 ABI |
|---|---|---|
| `npm install` / `npm ci` | `postinstall` | **Electron** (단, better-sqlite3 자체 install 이 Node-ABI prebuilt 를 먼저 깔 수 있음 → 아래 주의) |
| `npm run dev` / `npm run build` | `predev` / `prebuild` | **Electron** |
| `npm test` | `pretest` | **Node** |

- **`npm run lint`·`npm run typecheck`·`npm run format` 은 pre/post 훅이 없고 네이티브 바이너리를 로드하지도 않는다 → 완전 ABI-중립.** 아무리 자주 돌려도 ABI 를 뒤집지 않고 rebuild 도 유발하지 않는다. **코드 수정 루프의 기본 게이트는 이 둘(lint + typecheck)로 삼는다.**
  - 다만 **`lint` 는 `--fix` 라 파일을 쓴다**(`format` 도 마찬가지). ABI 는 안 건드리지만 **작업 트리는 바꾼다** — autofix 는 물론 줄바꿈 정규화까지 포함이다. 남의 변경을 검증하는 턴이라면 실행 후 트리 변화를 확인하고 자기 실행분을 커밋에 섞지 않는다. `typecheck` 만 완전 읽기 전용이다.
- **ABI 마찰의 실체**: `npm test` 가 ABI 를 **Node** 로 뒤집는다. 그 직후 `npm run dev`/`build` 를 하면 다시 **Electron** 재빌드가 필요한데, egress 차단 환경에선 이 재빌드가 403 으로 막혀 **빌드가 실패**한다. 즉 lint/typecheck/format 이 아니라 **`npm test` → build 순서**가 원인이다.
- **handoff 게이트(`gate.mjs`)는 ABI 중립이다** — pair 시험과 변이 oracle을 `node node_modules/vitest/vitest.mjs run <파일>`(pretest 우회)로 돌린다. DB를 실제로 여는 시험을 pair에 넣으면 Node ABI가 필요하고 그 설정은 설계 턴이 `gate.json` pair `command`로 정한다. 아래 Electron 실기 판정 도구(`check-scroll-surfaces` 등)도 pair `command`로 넣을 수 있고, 그 시간도 10분 예산에 든다.
- **DB 를 실제로 실행하지 않는 로직 테스트는 ABI 를 안 뒤집고** 돌린다: `pretest` 를 우회해 `./node_modules/.bin/vitest run <suite>`(비-DB 스위트는 네이티브 미로드) 또는 `node --test scripts/*.test.mjs` 를 직접 호출한다. `npm test` 는 **DB 동작을 실제로 봐야 할 때만** 의도적으로 쓴다.
- **`npm install` 후 `npm run dev` 가 Node-ABI 에 고착되던 버그(수정됨)**: npm 의 prebuild-install 이 바이너리를 Node-ABI 로 되돌려도 Orcinus orca 마커는 `{target:electron}` 이라, 예전 fast-path 가 마커만 보고(binary-blind) 재빌드를 건너뛰었다. 이제 `ensure-sqlite-abi.mjs` 의 electron 판정이 **실제 로드 프로브**(plain Node 에서 로드되면 Node-ABI → 재빌드)를 겸해, 네트워크만 열려 있으면 `dev`/`build` 가 자동으로 Electron 재빌드로 자가 치유한다. (핸드오프 0104.)

**제약 환경(egress 차단) 주의 — 에이전트가 헛발질하기 쉬운 지점.** 에이전트 실행 환경은 electron 바이너리·헤더 다운로드가 **403 으로 차단**되곤 한다. 그러면 `postinstall`/`predev`/`prebuild`(Electron ABI)이 실패해 `npm ci`/`npm test`/`npm run build` 가 exit 1 을 낸다. 그럼에도 **node_modules 는 설치되어 lint·typecheck·순수(비-DB) vitest 는 정상 동작**하고, `better_sqlite3.node` 바인딩만 미빌드라 **DB 로드 스위트만** 실패한다.

- **이건 환경 제약이지 코드 회귀가 아니다.** 아래 서명이 보이면 그렇게 판정한다:
  - electron install `Response code 403 (Forbidden)` · `node-gyp failed to rebuild 'better-sqlite3'` · `[sqlite-abi] ensure failed for electron`
  - vitest `Could not locate the bindings file … better_sqlite3.node` · `Cannot find module 'electron/package.json'`(설치 전 pretest)
  - 실패 스위트는 DB 를 인스턴스화하는 것들뿐이다 — **실측 5파일**(0180 재측정): `infra/db/{queries,migrate}.test.ts` · `features/extensions/builder` · `features/orchestration/fork` · `app/chat-turn.continuity`. 나머지 800+ 는 green.
- **DO ✅**
  - 설치: electron 바이너리 다운로드를 건너뛰고(`ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci`) postinstall(Electron ABI) 실패는 무시한 채 node_modules 를 그대로 쓴다. 필요하면 `npm rebuild better-sqlite3`(Node ABI, 소스 컴파일 — node 헤더가 로컬에 있으면 성공)로 DB 스위트까지 green 을 시도한다.
  - 게이트 판정: `npm run lint` + `npm run typecheck` + `vitest run`(또는 `./node_modules/.bin/vitest run`)의 **순수 스위트**로 한다. DB 로드 스위트 실패는 **알려진 베이스라인으로 분리 보고**한다 — 예: "N red = better-sqlite3 ABI egress 차단, 전부 DB 로드, 변경 무관".
  - `dev`/`build`/`electron-builder`/DB 런타임 실기를 요구하는 인수기준은 "네트워크 완전환경 / 사람 실기 대기"로 명시한다(0019·0102 선례). 실제 CI(`.github/workflows/ci.yml`, windows-latest)는 egress 가 열려 정상 rebuild 되므로 **최종 판정은 CI/사람 몫**이다.
- **DON'T ❌**
  - ABI 를 Node↔Electron 앞뒤로 뒤집으며 green 을 쫓지 마라 — 차단 환경에선 Electron ABI 자체가 불가하므로 테스트를 Node ABI 로 맞추면 이번엔 `dev`/`build` 가 깨지는 순환에 빠진다. 차단 환경에서 electron 로딩·빌드 검증은 **여기서 불가능**함을 받아들인다.
  - DB 로드 스위트의 bindings 실패를 자기 변경의 회귀로 보고하지 마라(코드 무관).

`scripts/` 에는 ABI 보장(`ensure-sqlite-abi.mjs`) 외 위생 스크립트가 있다 (각각 `*.test.mjs` 동반, `npm test` 가 자동 실행):

- `check-migrations-appendonly.mjs` — 머지된 마이그레이션 파일 수정 금지(아래 DB 정책)를 **기계 강제** (CI·release 게이트).
- `check-doc-inventory.mjs` — 문서가 코드 수치를 재서술하지 않는지 + 상대 링크가 해석되는지 **기계 강제**. `docs/generated/inventory.md` 를 재생성하고 `--check` 로 커밋본과 대조한다. 순수 Node 라 ABI 무관.
- `validate-release-version.mjs` — `v*` 태그 ↔ `package.json` 버전 일치 검증 (release.yml fail-fast).
- `check-test-budgets.mjs` — **테스트 시간 예산**을 기계 강제 (CI 게이트 + `npm test`). 실제 git 을 띄우는 `*.test.ts` 는 최상위 `vi.setConfig(scaledBudget({ testTimeout, hookTimeout }))` 을 갖고, 케이스별 인라인 타임아웃을 두지 않으며(더 작은 값이 파일 예산을 조용히 이긴다), `runGit` 을 쓸 때는 프로덕션 기본 상한(10s)을 상속하지 않고 `temp-repo.testfixture` 의 `FIXTURE_GIT_TIMEOUT_MS` 를 넘기고(같은 "더 작은 캡이 이긴다" 가 프로세스 층에 있다 — git 속도는 호스트 몫이라 Orcinus orca 가 정할 수 없다), 정리는 `infra/git/temp-repo.testfixture` 의 `removeTempRoots` 를 지나야 한다(끊긴 케이스가 남긴 고아 git 자식 때문에 `rm` 이 EBUSY/EPERM 으로 재실패하는 연쇄를 막는다). **모든** 테스트 소스(`*.test.ts`·`*.testfixture.ts(x)` — (A)~(E) 는 `*.test.ts` 만)는 (F) `vi.setConfig` 를 `scaledBudget`, 케이스·훅 타임아웃을 `scaleMs` 로 감싸고, (G) 픽스처 상한 기준값이 실-git 파일 기준 예산보다 크며, (H′) 테스트가 고른 시간 값이 실제 경과의 상한이 되는 자리 — 타이머 지연 · `x.setTimeout(N)` · `AbortSignal.timeout(N)` · `now()` 마감 산술·비교 · 경과 상한 단언 · `/timeout/i` 옵션(중첩 `timeouts` 객체·자식 프로세스·production 시간 인자) · `/timeout/i` 매개변수 기본값, 슬롯은 객체 속성·단축 속성·대입·클래스 필드·구조 분해 기본값·`/timeout/i` 이름 변수, now 원천은 `Date.now()`·`performance.now()`·`new Date().getTime()`·`.valueOf()` 이고 `+=` 도 마감이다 — 는 `scaleMs(기준값)` 을 지난다. 판정이 읽는 식(호출 대상·now 식·값·옵션 객체·맥락)은 **같은 파일 선언 그래프**를 따라간다(`scripts/test-budget-bindings.mjs` — 검사기 심볼의 스코프·변수와 대입·구조 분해·같은 파일 함수·메서드의 인자와 반환·단축 속성·객체 멤버·멤버(`this`·객체) 대입). 식 노드 종류 표의 정본은 해석기 헤더 주석과 [0294 plan §7-E·§7-F·§7-G](../docs/handoff/0294-slow-runner-hermetic-tests/plan.md)다. 증감·구조 분해 대입으로 바뀌는 **변수**는 같은 파일의 모든 이름 바인딩(변수 선언 · 구조 분해 선언 요소 · 매개변수 · for-of·for-in 머리 대입 대상)을 뜻하고, 구조 분해 값도 원천 멤버마다 같은 KM 판정을 받는다. 값 자리는 fail-closed이며 모르는 식과 증감·구조 분해 대입으로 바뀌는 변수·멤버는 **판정 불가** 위반으로 막는다. 리터럴·`scaleMs(…)`·같은 파일 선언으로 다시 쓰거나, 호출자가 값을 고르는 경계면 `UNRESOLVED_ALLOWED`에 `{file, reason, count, why}`를 등록한다(`reason`은 칸 ID, `count`는 같은 파일·같은 칸 자리 수, `why`는 사유). import·lib 전역·밖에서 부르는 콜백·`declare`는 경계 칸이다. production·라이브러리 호출의 위치 인자와 production import 상수는 비범위다. 변수에 담긴 슬롯은 참조가 **전부** 제외 자리(`vi.waitFor` 옵션·matcher 피연산자 등)일 때만 빠진다. 임계는 1초이고 abort·자식 프로세스 `timeout` 은 임계가 없다. 시간 초과 자체를 시험하거나(가짜 시계 포함) 데이터·하한인 의미 값은 `SEMANTIC_DELAYS` 에 `{file, value, count, reason}` 으로 등록한다 — 게이트가 같은 파일·같은 값의 자리 수를 `count` 와 대조하므로 새 자리도 지운 자리도 걸린다. `vi.waitFor` 옵션 안의 `scaleMs` 는 이중 배율이라 걸린다. `--report` 는 예산 자리를 형태와 함께 전부 나열한다. TypeScript AST 를 쓰지만 순수 Node 라 ABI 무관.
- `test-time.mjs` — **테스트 시간 예산의 정본** (0294). 기준 PC 는 5년 전 사무용 데스크톱이고 예산은 언제나 `기준값 × 배율`이다(기본 3, `ORCINUS_ORCA_TEST_TIME_SCALE` 로 덮어쓰기 — 1 이상의 유한한 수만, 그 밖은 vitest 시작 실패). 예산을 쓰는 자리는 기준값만 적고 다시 곱하지 않는다. `vi.waitFor` 는 setup 이 배율을 씌우므로 그 옵션에 `scaleMs` 를 쓰지 않는다.
- `test-host.mjs` + `vitest-setup.mjs` — **테스트는 실제 홈·호스트 설정을 보지 않는다** (0294). 파일마다 임시 루트로 `HOME`·`USERPROFILE`·XDG·(win32)`ProgramData`·git 전역/시스템 설정을 바꾸고 `ANTHROPIC_*`·`CLAUDE_*`·`CLAUDECODE`·`OPENCODE_*`·`GIT_*` 를 지운다. 호스트 설정을 읽는 동작을 시험하려면 home·env 를 **명시 주입**한다. 격리 전역 git 설정은 빈 파일이 아니라 고정 내용(`HERMETIC_GIT_CONFIG` — 신원 `Orcinus orca test <test@orcinus-orca.local>`·`core.autocrlf=false`·`maintenance.auto=false`, 0298)이라 **테스트 저장소에 `git config user.*`·`core.autocrlf` 를 다시 쓰지 않는다**(git 호출 하나가 Windows 에서 exe 실행이다 — `scripts/test-pools.test.mjs` 가 막는다). 배포 모듈(`app/deployment/*`)의 기본 내용("비어 있다")은 테스트로 고정하지 않는다 — 폐쇄망 포크가 채운다. **요청·통지 전송**: setup 이 케이스마다 새 테스트 전송(`src/node/infra/ipc/test-transport.testfixture.ts`)을 건다 — 핸들러는 `invokeChannel(채널, 값, fakeClient())` 로 부르고 창은 `fakeClient`(닫힘은 `close()`, 받은 통지는 `sent`)다. `electron` 의 `ipcMain`·`webContents` 를 흉내 내지 않는다 — 호스트 채널은 production 에서 창 포트로 받으므로 셸 전송 흉내는 production 에 없는 경로다(셸 전송 자체는 `electron-transport.test.ts`). 같은 케이스에서 다시 등록하면 `resetTestTransport()`.
- `test-pools.mjs` + `vitest-unit-guard.mjs` — **vitest 풀 분류** (0298). 자식 프로세스 import·git 픽스처·`runGit`·SQLite·`process.env.TZ`·`FORCED_IO` 중 하나라도 있는 테스트는 **io**(forks — 파일마다 프로세스), 나머지는 **unit**(threads — exe 없이)이고 둘은 같은 그룹에서 병렬로 돈다(Windows CI 직렬화는 실측에서 더 느려 없앴다, 0298). unit 에서 자식 프로세스·네이티브 SQLite 를 쓰면 호출자가 오류를 삼켜도 그 테스트가 red 다. 신호 문자열의 정본은 `test-source.mjs`(`check-test-budgets.mjs` 와 공유). 실측용으로 `ORCINUS_ORCA_TEST_IO_MODE`(`serial`·`sqlite-serial`·`parallel`)를 주면 플랫폼과 무관하게 그 구조로 돈다 — 미설정이 기본이고 `npm test`·`ci.yml` 은 설정하지 않는다. vitest 는 같은 `groupOrder` 의 프로젝트에 같은 `maxWorkers` 를 요구한다.
  - **exe 대체**: unit 테스트의 production 경로가 그 테스트의 oracle이 아닌 exe(git 조회 등)를 띄우면 그 경로를 mock으로 대체하고, io 신호·`FORCED_IO`는 프로세스·DB·프로세스 전역 상태 자체가 oracle일 때만 쓴다.
  - **환경 의존**: unit 가드 실패는 폴더 존재·PATH에 따라 환경마다 다르게 날 수 있으며, 한 환경에서라도 나면 그 파일의 규칙 위반이다.
  - **git 픽스처**: 테스트 저장소는 `infra/git/temp-repo.testfixture.ts`의 `createRepo`·`appendCommit`으로 만든다. io 가드(`vitest-io-guard.mjs`)가 테스트 측 `init`·`add`·`commit`·`fast-import` 직접 실행과 경로 없는 `git`·`git.exe` 실행을 기록하고 훅에서 실패시킨다. 실제 porcelain·서명·필터·훅 자체가 oracle이면 `scripts/test-pools.mjs`의 `IO_GIT_ALLOWED`에 `{file, subcommand, count, reason}`을 등록한다 — 파일 끝에 실제 호출 수가 `count`와 같아야 한다. 일반 검증 읽기·production 경로는 허용하고, 픽스처의 `execGit('git', …)`는 production과 같은 실행 파일·환경 해석을 거친다.
  - **IMPL_DONE 전 확인(handoff 구현 턴)**: handoff 게이트(`node .agents/skills/handoff-verify/scripts/gate.mjs <NNNN> --label rN` — 사용자 PC 10분 예산, [`../docs/handoff/AGENTS.md`](../docs/handoff/AGENTS.md) §게이트와 훅)와 `npm run lint`·`npm run typecheck`를 돌린다. 전체 `ci.yml` 단계는 push 뒤 GitHub Actions가 돈다 — 그 결과를 볼 수 없는 환경에서만 아래 **로컬 대응**을 10분 예산 밖에서 돌린다.
  - **로컬 대응**(`ci.yml` 결과를 볼 수 없을 때 · handoff 밖 작업의 마지막 확인): `app/`에서 `node scripts/check-migrations-appendonly.mjs`, `node scripts/check-doc-inventory.mjs --check`, `node scripts/check-product-naming.mjs`, `node scripts/check-test-budgets.mjs`, `node scripts/check-ui-thread.mjs`, `node scripts/check-compositor-rules.mjs`, `npm run lint`, `npm run typecheck`, 파일 필터 없는 `./node_modules/.bin/vitest run`, `node --test scripts/*.test.mjs`, `npx electron-vite build && node scripts/smoke-hosts.mjs && node scripts/smoke-preload.mjs out/preload`를 모두 실행한다(`ci.yml` 단계의 ABI-중립 대응이며 네이티브 로드 실패는 위 환경 서명·변경 전 실패 집합과 함께 분리 보고한다).
- `check-compositor-rules.mjs` — **스크롤·합성 규칙**을 기계 강제 (CI 게이트, 0335). renderer 소스에 휠·터치 리스너의 비수동 등록(R1), `will-change`·`translateZ`·`translate3d` 같은 레이어 강제(R2), transform·opacity 밖을 움직이는 `@keyframes`(R3), 위치 모드 없는 `directDomUpdates`(R4), `background-attachment: fixed`(R5), 모르는 파일 형식(R6), 불투명 배경 없는 overflow auto/scroll 클래스(R7 — `scroll-surface` 또는 불투명 표면 토큰), `html`·`body` 의 `overflow`(R8 — 뷰포트가 스크롤 상자가 된다. 앱 루트는 `#root { overflow: clip }`), `scrollbar-gutter`(R9 — 불투명 상자도 휠마다 다시 래스터한다. 자리 예약은 `overflow-y: scroll`)가 들어오면 실패한다. 판정 못 하는 형태는 막고(fail-closed), 예외는 `ALLOWED` 에 `{file, rule, count, reason}` 으로 등록하며 개수가 늘어도 줄어도 실패한다. `--list` 는 발견을 전부 낸다. 순수 Node 라 ABI 무관.
- `check-scroll-surfaces.mjs` — **스크롤 표면 실기 판정** (verify 실행 도구 — CI 단계에 넣지 않는다, 0335). Electron 으로 production 스크롤 표면을 하나씩 띄워 실제 휠로 CDP `LayerTree`(메인 스레드 스크롤 영역·강제 레이어)와 trace(휠 중 Paint·Layout 프레임·래스터·입력 없는 Paint)를 재고, 발견마다 `compositor`·`expected-main`·`violation` 으로 가른다. 행 마운트·hover 변화는 프로브 표지로 자동 귀속하고, 본질적으로 메인 스레드가 필요한 나머지는 `scroll-surfaces/expected.mjs` 의 `EXPECTED_MAIN` 에 `{surface, kind, match, reason}` 으로 등록한다 — 등록 밖 발견도, 한 번도 맞지 않는 낡은 등록도 실패다. `--surfaces canary` 는 일부러 깨진 표면으로 검출을 증명한다. 원인 좁히기는 `OO_PROBE_EVAL=<js>`(마운트 뒤 실행). Linux 는 `xvfb-run -a node scripts/check-scroll-surfaces.mjs [--surfaces a,b] [--json out]`, 통과 0 · 위반/실행 실패 1 · Electron 바이너리 없음 3. 순수 판정부는 `check-scroll-surfaces.test.mjs`.
- `check-indicator-look.mjs` — **진행 표시 모양 비교** (verify 실행 도구 — CI 단계에 넣지 않는다, 0335). 광택 글자·경고등·스파크 스피너를 기준 커밋(git worktree, 기본 `ed0dc39`, `--base <ref>`)과 현재 트리에서 같은 마크업으로 띄워 모든 애니메이션을 같은 시각에 멈추고 화소로 비교한다 — 광택 띠 중심 ±8%, 경고등 반지름 ±1px, 스피너는 3×3 블러 뒤 97.5%, 감속 모션은 평범한 ink2 글자와 99%. `--keep <json>` 은 원본 캡처를 남긴다. Linux 는 `xvfb-run -a node scripts/check-indicator-look.mjs`, 통과 0 · 실패 1 · Electron 바이너리 없음 3. 순수 판정부는 `check-indicator-look.test.mjs`.
- `check-scroll-surface-colors.mjs` — **스크롤 상자 배경 동일성** (verify 실행 도구 — CI 단계에 넣지 않는다, 0335 AC16). `scroll-surface`(불투명 배경)를 쓴 스크롤 상자마다 light·dark 에서 그대로·배경 강제 투명(예전 모습) 두 장을 찍어, 다른 화소가 상자의 0.1% 이하이고 8단계를 넘지 않는지 본다(둥근 클립 가장자리 안티에일리어싱만 허용). 표면은 `scroll-surfaces/probe.tsx` 공용(실제 채팅 타일 + 오른쪽 패널 타일 6종 포함). Linux 는 `xvfb-run -a node scripts/check-scroll-surface-colors.mjs [--surfaces a,b] [--json out]`, 통과 0 · 차이/실행 실패 1 · Electron 바이너리 없음 3. 순수 판정부는 `check-scroll-surface-colors.test.mjs`.
- `check-list-attach.mjs` — **목록 점진 렌더 판정** (verify 실행 도구 — CI 단계에 넣지 않는다, 0335 AC17). 목록 6종(Nav 고정·프로젝트·예약 작업·산출물·스킬·모든 대화)을 300행·상한(`limits.ts` `PROGRESSIVE_ROWS_LIMIT`)·상한+1 로 띄워 첫 커밋 행 > 0 · 50ms 넘는 장기 작업 0 · 상한 이하 전 행 붙음 + 휠 24회 행 변화 0 · 상한+1 가상 창을 본다. 테마 전환 장기 작업은 정보로만 출력한다. Linux 는 `xvfb-run -a node scripts/check-list-attach.mjs [--surfaces list-<kind>-<n>,…]`, 통과 0 · 판정/실행 실패 1 · Electron 바이너리 없음 3. 순수 판정부는 `check-list-attach.test.mjs`.
- `check-composer-align.mjs` — **컴포저 장식 층 정렬** (verify 실행 도구 — CI 단계에 넣지 않는다, 0335 AC4). 긴 초안에서 휠·PageDown·캐럿 이동·끝에 입력·IME 조합 중 프레임마다 장식 층과 textarea 글줄의 어긋남이 1px 이하인지 본다. `xvfb-run -a node scripts/check-composer-align.mjs`, 통과 0 · 실패 1 · 바이너리 없음 3.
- `check-settings-rail.mjs` — **설정 Rail 도달** (verify 실행 도구 — CI 단계에 넣지 않는다, 0335 AC10). 항목이 넘치는 Rail 이 휠로 끝까지 가고 Tab 이 마지막 항목을 보이게 하는지 본다. `xvfb-run -a node scripts/check-settings-rail.mjs`, 통과 0 · 실패 1 · 바이너리 없음 3.
- `check-ui-thread.mjs` + `ui-thread-rules.mjs` — **프로세스 경계**를 기계 강제 (CI 게이트, 0324). 셸·에이전트 호스트·데이터 호스트 진입점의 import 그래프가 다른 프로세스의 의존(DB·어댑터·SDK·`child_process`·Electron)을 끌어오거나, UI 스레드에서 동기 I/O·등록 밖 경로를 쓰면 실패한다. 규칙 표의 정본은 [실행 모델](../docs/arch/execution-model.md)의 경로 표이고 허용 자리는 `ui-thread-rules.mjs` 에 등록한다. `--list` 는 규칙별 발견을 전부 낸다. 순수 Node 라 ABI 무관.
- `smoke-hosts.mjs` + `smoke-host-worker.mjs` — **두 호스트 기동 스모크** (CI 게이트, 0324). `electron-vite build` 산출(`out/main`)의 데이터 호스트 → 에이전트 호스트를 셸 대신 worker 스레드로 띄워(utility 부모 포트·`electron.net` 흉내) 준비 순서 · 피어 포트 · 창 포트 요청(소유 채널 응답·남의 채널 거부) · 에이전트 → 데이터 종료를 본다. 호스트 조립(`DataBootstrap`·`AgentBootstrap`)은 단위 테스트로 통째로 띄우지 못해 조립 안의 기동 순서 결함은 여기서만 잡힌다. 데이터 호스트가 SQLite 를 열어 better-sqlite3 가 Node ABI 여야 한다 — 로컬은 `npx electron-vite build && node scripts/smoke-hosts.mjs`.
- `smoke-preload.mjs` — **preload 산출 검사** (CI 게이트, 0324 D-058). sandbox 창의 preload 는 `require` 가 `electron` 하나만 불러온다 — `electron-vite build` 산출(`out/preload`)에 서드파티 의존(zod 등)·나뉜 조각·동적 import 가 남으면 창이 로드 중에 죽어 빈다. 산출의 `require` 를 대조하고, `electron` 만 주는 흉내 `require` 와 지정 전역만 있는 맥락에서 한 번 실행해 다리(`ooBridge`) 노출을 본다(fail-closed). preload 는 `electron` 과 zod 없는 shared 상수만 import 한다 — 전송·검증은 renderer 전송층(`src/renderer/src/shared/api/transport/`)이 갖는다. 순수 Node 라 ABI 무관 — 로컬은 빌드 뒤 `node scripts/smoke-preload.mjs out/preload`.
- `check-product-naming.mjs` — **제품 이름 표기**를 기계 강제 (CI 게이트, 0306). 지난 기록(스크립트의 `EXCLUDED` — handoff·archive·ADR·연구 문서·트랜스크립트·프로토타입 등)을 뺀 **추적 파일 전체**에서 옛 표기가 들어오면 실패한다 — 새 경로는 등록 없이 검사된다. 표기 규칙은 넷이다 — 산문은 표시명 `Orcinus orca`, 저장·전송되는 문자열 값은 슬러그 꼴(`orcinus-orca`·`orcinus_orca`·`ORCINUS_ORCA_`), 코드 식별자와 소스 파일명은 `oo`·`Oo`·`OO_`, IPC 채널 접두사는 `oo:`. 옛 이름을 일부러 쓰는 자리(구버전 안내·머지된 마이그레이션)는 스크립트의 `ALLOWED` 에 `{file, form, count, reason}` 으로 등록하고, 개수가 늘어도 줄어도 실패한다. 테스트에서 옛 이름이 필요하면 리터럴 대신 `PRODUCT_SLUG` 의 마지막 마디에서 만든다. 순수 Node 라 ABI 무관.
- `check-transcript-selection.mjs` — **transcript 선택·복사 실기 판정** (verify 실행 도구 — CI 단계에 넣지 않는다, 0326). 이미 devDependency 인 Electron 으로 세 화면(production `TranscriptView`)을 띄우고 `webContents.sendInputEvent` 의 실제 드래그·휠·키와 Electron `clipboard` 로 브라우저 기본 복사와 행 마운트 시 선택 취소를 판정한다(성능은 판정하지 않고 취소 시간만 기록). Electron 바이너리가 없으면 exit 3(`환경 없음`), 바이너리가 있는데 실행이 실패하면 exit 1. Linux 에서는 디스플레이가 필요하다(`xvfb-run -a node scripts/check-transcript-selection.mjs`). 순수 판정부는 `check-transcript-selection.test.mjs`.
- `check-transcript-history.mjs`는 세 transcript 화면에서 이전 턴을 추가할 때의 글줄 좌표와 실제 Chromium 휠 입력을 기록한다. Linux에서는 `xvfb-run -a node scripts/check-transcript-history.mjs`로 실행한다. 통과는 0, 판정·실행 실패는 1, Electron 바이너리 부재는 3이다.
- `measure-stage-e.mjs --baseline --old-db small|long`은 0329 구버전 SQLite 세션을 전량 열어 첫 본문 프레임, 읽기·전송량, 저장 공간을 측정한다. 도구 체크아웃에서 기준 커밋의 `app/src`를 복원하고 Electron ABI로 실행한다. `--app-source <full SHA>`로 소유자 후속 소스도 확인한다. 같은 스크립트의 `--old-db small|long`은 색인이 없는 첫 열기와 출판 뒤 재열기를 측정한다. 긴 DB의 `linuxLatencyGate`는 Linux 종료 코드에 적용된다. Windows 실행은 기능·크기 판정과 측정값을 기록한다.
- `windows-verdict.mjs`는 고정된 계획·실행·관측·원본 파일을 대조해 셀과 전체 판정을 JSON으로 출력한다. 입력 예제는 `scripts/windows-verdict/example/`에 있다. 진단 창에서는 `scripts/diagnostic-overlay/visibility-marks.js`로 선택과 대상 본문이 보인 프레임을 기록한다.
- `check-visible-views.mjs` — Git·산출물·transcript 7개 화면에서 선택·복사를 검증한다. Linux 실행은 `xvfb-run -a node scripts/check-visible-views.mjs`이며 통과 0, 실행·판정 실패 1, Electron 바이너리 없음 3을 반환한다.
- `check-transcript-streaming.mjs`는 Electron에서 세 transcript 화면의 긴 Markdown 꼬리를 재생한다. 하단 추적과 위로 스크롤한 읽기 위치를 단계마다 측정한다. `xvfb-run -a node scripts/check-transcript-streaming.mjs`의 JSON에 단계별 실측값이 남는다. 종료 코드 0은 통과, 1은 실행 또는 판정 실패, 3은 Electron 바이너리 부재다.
- `measure-stage-d.mjs` — 0328 Electron 진단. `xvfb-run -a node scripts/measure-stage-d.mjs`는 이미지 작업 대기·계획 댓글·설치 로그·입력 높이를 재생한다. `--host`는 Electron ABI로 파일·세션·프로젝트·산출물·예약의 실제 data 핸들러와 창 포트를 재생한다. `--shell`은 자산 요청과 실제 상태·로그 파일을 재생한다. 도구 체크아웃에 `c7d2adf2`의 `app/src`를 복원하고 `--baseline`으로 실행한다. `--app-source <full SHA>`는 후속 앱 소스를 대조한다. `--compare <기준 JSON> <적용 JSON>`은 `--host` 기록의 환경·크기·출처와 판정을 대조한다. `--catalogs`는 목록의 DOM 비용을 센다. 종료 코드는 성공 0, 실행·판정 실패 1, Electron 바이너리 부재 3이다.
- `opencode-cli.mjs` — **실제 OpenCode 2.x CLI 시험의 준비** (0370). 지원하는 가장 낮은 버전(`adapters/opencode/v2/cli.ts` 의 `MINIMUM_OPENCODE_VERSION`)과 고정 버전(`package.json` 의 `@opencode/client`)의 CLI 를 `node_modules/.cache/opencode-cli/` 에 받는다(버전마다 약 270 MB, 한 번). `node scripts/opencode-cli.mjs <시험 파일> …` 은 받은 뒤 그 시험을 돌리고 종료 코드를 넘긴다. PC 에 설치된 OpenCode 와 PATH 는 쓰지 않는다. `npm test` 에서는 넘겨받은 CLI 가 없어 그 시험을 건너뛴다.
- `validate-dist.mjs` — 릴리스 산출물(installer/latest.yml/blockmap) sha512 재계산 검증.
- `analyze-composer-input-trace.mjs` — Composer 입력 트레이스 분석 (0145 진단 도구).

## CI / 릴리스 (0087~0089)

| 워크플로우 | 트리거 | 동작 |
| --- | --- | --- |
| `.github/workflows/ci.yml` | `main` push + 모든 PR (둘 다 paths `app/**`·`.github/workflows/**`) + 수동 dispatch | windows-latest · Node 22 — `npm ci` → 마이그레이션 append-only 가드 → 문서 인벤토리 가드 → 제품 이름 가드 → 테스트 예산 가드 → 프로세스 경계 가드 → lint → typecheck → test → 호스트 기동 스모크(번들 + 두 호스트) → preload sandbox 스모크(산출 대조 + 흉내 실행). PR CI 추가(0113 — 0088 "PR CI 없음" supersede), 로컬 게이트는 유지 |
| `.github/workflows/handoff.yml` | `main` push + 모든 PR (paths `docs/handoff/**`·`.agents/**`·`.githooks/**`·`AGENTS.md`·`app/**`) + 수동 dispatch | ubuntu · Node 22 — handoff 커밋 trailer·보호 시험·보드 검사(`check-handoff.mjs`, `.githooks/commit-msg`와 같은 검사) → Hook-Override 집계 → `npm ci --ignore-scripts` → handoff 도구 시험(node·python). 앱 게이트가 아니다 — handoff 운영 규칙(review round 63) |
| `.github/workflows/opencode-2x-windows.yml` | `main` push + 모든 PR (paths — 2.x 어댑터 · 그 실제 CLI 시험 · `app/package.json`) + 수동 dispatch | windows-latest · Node 22 — `npm ci --ignore-scripts` → `opencode-cli.mjs` 로 두 버전을 받아 실제 CLI 시험과 2.x 어댑터 시험(0370). 수동 dispatch 는 plan 용 측정(0369 · 0370 `evidence/`)도 돈다 |
| `.github/workflows/test-pools-experiment.yml` | 수동 dispatch(러너·모드·반복 입력)만 | 모드별 vitest 실측 행렬(0298) — npm ci → ABI(node) → vitest(기본 reporter: 파일별 `\|project\|` 줄 + Duration 분해) → `node --test`(dot). 게이트가 아니다 |
| `.github/workflows/release.yml` | `v*` 태그 push (수동 dispatch = 항상 dry-run) | 버전 검증(fail-fast) → 게이트 → NSIS `build:win` → GitHub Release **즉시 게시**(installer·latest.yml·blockmap) → sha512 검증 |

- 릴리스 절차·수동 체크리스트·롤백 정본은 [`../docs/guides/release-operations.md`](../docs/guides/release-operations.md).
- 현재 채널: Windows unsigned NSIS + GitHub Releases (`v*` 태그 push 시 즉시 게시, 수동 dispatch는 dry-run). 인앱 자동 업데이트는 electron-updater (`src/main/app/updater.ts`, 0084~0086).

## 에이전트 원칙 (app 고유)

일반 원칙(트랜스크립트·PRD/TRD 우선, Open Questions 단독 결정 금지, 언어 규약)은 [`../AGENTS.md`](../AGENTS.md) 를 따른다. 여기엔 app 작업에만 적용되는 것만 둔다:

1. **TRD 먼저, 코드 나중.** 본 디렉토리 1차 사양은 `../docs/TRD.md`. TRD 와 코드가 충돌하면 사용자에게 묻고, TRD 갱신과 코드 변경은 같은(또는 짝) PR 로.
2. **레이어 경계를 지켜라.** `boundaries` 위반은 `npm run lint` error. cross-feature 흐름이 필요하면 pages/ 또는 app/ 에서 props 로 전달한다.
3. **Electron 보안 옵션은 항상 명시**(위 블록), **새 의존성은 사용자 확인**. renderer 제작·컴포넌트 추가·UI 수정은 [디자인 시스템](../docs/arch/frontend/design-system.md)·[컴포넌트 카탈로그](../docs/arch/frontend/design-components.md)를 먼저 읽고 준수한다. 절차·스타일 규칙은 `src/renderer/AGENTS.md`.
4. **테스트 동반.** 어댑터 정규화 · reducer · IPC 스키마 · 순수 변환기는 단위 테스트와 함께 작성 (UI 는 시각 검증으로 갈음). handoff 작업이면 AT·ST·IT 시험은 설계 턴이 먼저 쓴 **보호 시험**이라 구현자는 원본을 `gate.json`의 위치로 그대로 복사만 하고 바꾸지 않는다(훅·CI가 막는다) — UT는 구현자가 쓴다.
5. **`package.json` 메타데이터는 실값이다** (name=`orcinus-orca`·description·author·homepage — 앱 식별자는 `../docs/guides/release-operations.md`). **버전은 수동 편집하지 않는다** — `npm run release:{patch,minor,major}` 가 bump·커밋·태그를 원샷 처리한다 (SemVer pre-1.0 정책은 `../docs/guides/release-operations.md`).
