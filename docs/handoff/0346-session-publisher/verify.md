# Verify — 0346-session-publisher

## 판정 — verify 1회째: **PASS**

PASS — 막는 발견 0(고침 구현자 0 · 설계자 0). 다음 주체 없음(종료).

| 항목 | 값 |
|---|---|
| 검증 세션 | 새 세션 · 에이전트 `claude` · 구현 턴(r1·r1.1·r1.2·r1.3)과 같은 에이전트이고 다른 모델: 예(`932b14d` 세션 기록 · `c3885a8`·`a720c66` trailer로 구현 모델 확인) |
| 대상 | 구현 커밋 `932b14d`(r1 부분) · `c3885a8`(r1.1) · `a720c66`(r1.2~r1.3) · 설계 `96b0aad`·`86419eb`(ΔV1) · 검증한 head `a720c66` |
| 확장 창 | verify 1회째 — 창 안 · 사용자 요구 변경 ΔV로 다시 열린 노드: 없음(ΔV1은 PLAN_GAP 정정) |
| 기준선 | `86419eb..HEAD`의 plan 변경은 `[구현자 기입]` 채움뿐, 규범 행 완화 없음. 보호 시험 4·`gate.json` diff 0 · `Hook-Override` 0건(`check-handoff.mjs --overrides`) |
| 게이트 | [`evidence/gate/verify1.md`](evidence/gate/verify1.md) — **PASS** · 44 s / 600 s · 보호 시험 4/4 · pair 7/7 · 변이 35(red 29 · green 6 = 등록 동치 6 · SKIP 0) · 찾은 것 0 |
| CI | head `a720c66`의 GitHub Actions 실행 0건(브랜치 push라 워크플로 트리거 밖 — `gh api …/actions/runs?head_sha`). 로컬 대응은 아래 표 |
| review 필요 | 불필요 |

**CI 로컬 대응(`app/AGENTS.md`, head `a720c66`)**

| 단계 | 결과 |
|---|---|
| 가드 6종(migrations-appendonly · doc-inventory `--check` · product-naming · test-budgets · ui-thread · compositor-rules) | rc 0 ×6 |
| `npm run lint` | 0 error · 20 warning. `--fix`가 이번 diff 밖 43파일을 고쳐 원복했다(기준선 서식, 검증 대상과 섞지 않음) |
| `npm run typecheck` | rc 0 |
| vitest 전체 | 3110파일 · 13985건 — 실패 414건/57파일. base `b4a8faf` 3101파일 · 13961건 — 실패 414건/57파일. 실패 케이스 이름 차집합 0, 원인 bindings 부재 406 · root 실행 Claude CLI 8 |
| vitest 재실행(better-sqlite3 prebuilt 설치 뒤, 실패 57파일과 같은 이름 74파일) | 699 통과 · 8 실패(전부 `claude-input.cli.integration.test.ts` root 실행 — base와 같음) |
| `node --test scripts/*.test.mjs` | 1548/1548 |
| `electron-vite build` · `smoke-preload` | rc 0 · OK(키 7) |
| `smoke-hosts` | sqlite 설치 전 head·base 모두 같은 실패(데이터 호스트 미준비) → 설치 뒤 head **OK**(데이터 → 에이전트 기동 · 피어 · 창 포트 · 종료 순서) |

### 체크리스트

| # | 확인 | 결과 · 근거 |
|---|---|---|
| 1 | pair 시험이 설계 문장을 검사 | ✅ AT-01 7건이 AC1·AC2·AC3·AC3′ ①②③과 SD 저장 우선을 1:1로 둔다(`session-order.test.ts:117-239`). ST-01 7건 = 표 A 네 경로 · 예외 전파/격리. UT 8건이 규칙 칸 ③·③′·④′·④″·⑥·⑦·⑧(①②④는 AT-01이 듦) |
| 2 | production 경로 | ✅ AT-01은 실제 `createPersistenceSender` + `createSessionPublisher`를 조립하고 링크만 흉내 낸다(`session-order.test.ts:11-12`). 조립 배선은 `host-assemblies-order.test.ts` 정적 단언과 `smoke-hosts` OK |
| 3 | 핵심 자리 · 인용 · 동치 | ✅ C1 `session-publisher.ts:34-59` · C2 `persistence-sender.ts:156-220` · C3 `:227-288`가 현재 코드 범위와 맞다. 동치 6을 코드로 읽었다 — 182 넷(빈 줄 정리 · 기다림은 자기 확인 이벤트를 같은 줄에 둔다 · drain 뒤 기다림 0이면 줄 0 · `Map.delete` 키 없음), 192 `and2`(`Set.delete(undefined)`), 214 `and4`(`failure`는 `error` 변형에만 — `shared/ipc.ts:787-789`) |
| 4 | Decision · Product/UX | ✅ D-005 배치 · D-006 단계(`bootstrap.ts:508-526`) · D-007 버스·sink·`bus-events.ts` 삭제 · D-009 이주 18자리(IT-01 4/4) · D-010 `session.publisher.stage-failed` warn · D-013 `drain(from)`(`persistence-sender.ts:195`). 창 채널·이벤트 형태 불변(소유자 `wc`→`turn.owner`는 둘 다 `event.sender`, `send.ts:223·532`) |
| 5 | diff 실패 모드 | ✅ 아래 발견 D1·D2 — 실패한 턴의 `relay`(중단·재시도·승인)가 자기 확인이 남았으면 버려진다(D-008·AC2 경계 안). 확인 응답이 오지 않는 경우는 `onClosed` → 전 턴 `fail`이 줄을 푼다(`persistence-sender.ts:222-224`). 동기 발행이라 동시 호출 경합 없음 |
| 6 | 역방향 탐색 | ✅ `scan-surface.sh b4a8faf..HEAD`: 시험 전용 후보는 `*.testfixture.ts` 픽스처 · 기존 export(`RETRY_BACKOFF_MS` 등, 이번 diff 밖) · `PublisherStage`(deps 시그니처가 씀). 형제 비대칭 0 |
| 7 | 사람 실기 | 없음 — 창 출력은 AT-01·VP-05(684건)가 잠그고, 호스트 조립은 `smoke-hosts`가 띄운다 |
| 8 | 운영 산출물 | ✅ `[구현자 기입]` 5필드 있음 · 구현 커밋 trailer 파싱 확인(`git log -1 --format='%(trailers:only=true)'` ×3) · 바뀐 `AGENTS.md` 3개는 버스 서술을 발행기 서술로만 바꿨고 비밀·일회성 정보 없음 · 새 `AGENTS.md` 없음 |

### 발견

| ID | 발견 | 출처 | 처리 | 근거 |
|---|---|---|---|---|
| — | 게이트 찾은 것 | `verify1.json` | — | 0건 |
| D1 | 저장 실패한 턴의 `turn.aborted interrupted`·`turn.retrying`·승인 이벤트가, 그 턴의 확인이 남아 있으면 창에 가지 않는다. 전에는 `forward`로 바로 갔다 | 체크 5 · `persistence-sender.ts:212-216` | 불필요(선언 경계 안) | D-008 "자기 줄 선 이벤트는 버린다" · D-009 이 이벤트들을 `relay`로 · AC2 "확인이 늦게 끝나도 더 나가지 않음". 실패 오류는 `failTurn`이 `direct`로 먼저 보낸다(`bootstrap.ts:238-249`) |
| D2 | `stage-failed` 보고 data가 plan §11의 `{stage, route, type}`이 아니라 `{isolated, stage, route, message}` | `bootstrap.ts:523` · plan §11 | 불필요(근거) | AC·Decision 밖 진단 필드. 옛 `bus.listener.failed` 형태(`isolated`·`message`)를 이었다 |

못 본 것: head의 GitHub Actions `ci.yml`(windows-latest)·`handoff.yml` 실행 결과 — 이 브랜치 push에는 워크플로가 돌지 않는다. Windows 전용 경로는 로컬 대응으로 대체하지 못한다.

환경: 컨테이너에 `app/node_modules`가 없어 `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci --ignore-scripts`로 설치했다. 그 뒤 게이트 `verify1`을 돌렸고, `npm rebuild better-sqlite3`(prebuilt) 뒤 DB 스위트·`smoke-hosts`를 다시 돌렸다. 둘 다 추적 파일을 바꾸지 않는다.

### 사람 vs 에이전트

- 사람 실기로 남긴 것: 없음.

### 갱신한 곳

- plan `[검증자 기입] 파생 이슈`: D1·D2(불필요).
- INDEX: 0346 행을 archive history로 옮김 — 대상 커밋은 `git cat-file -t` commit · `origin/main` 조상 아님(`claude/intelligent-tesla-v24cjc` 해시).
- 후보 표: 없음.
