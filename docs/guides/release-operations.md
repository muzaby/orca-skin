# 릴리스 운영 가이드 (Windows unsigned NSIS + GitHub Releases)

Orcinus orca 의 사내용 릴리스 절차 정본. 파이프라인 구성은 핸드오프 [`0087-cicd-release-pipeline`](../handoff/0087-cicd-release-pipeline/plan.md), 업데이트 클라이언트 설계는 0084/0085 참조.

## 구조 한눈에

| 구성 요소 | 값 |
|---|---|
| 배포 채널 | GitHub Releases (`muzaby/orca-skin`, public) — `v*` 태그 push 시 **즉시 게시** |
| 산출물 | `orcinus-orca-<ver>-setup.exe` (NSIS installer) + `latest.yml` + `.blockmap` |
| 릴리스 CI | [`.github/workflows/release.yml`](../../.github/workflows/release.yml) — `v*` 태그 push 트리거, `windows-latest` |
| 상시 게이트 | [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) — main push + **모든 PR**(둘 다 `app/**`·`.github/workflows/**` 변경 시) + 수동 실행(`workflow_dispatch`) |
| 버전 진실원 | `app/package.json` `version` (렌더러 `__APP_VERSION__` · main `app.getVersion()` 모두 파생) |
| 서명 | **없음** (사내용) — 무결성은 HTTPS + `latest.yml` sha512 로 보장 (아래 §unsigned) |
| 앱 식별자 | `appId` = `com.orcinus-orca.app` · 설치 디렉토리 `%LOCALAPPDATA%\Programs\orcinus-orca` · 업데이트 캐시 `%LOCALAPPDATA%\orcinus-orca-updater` (전부 `app/package.json` `name` 파생 — 0225) |
| 업데이트 클라이언트 | electron-updater (0085 배선: idle-gated 설치 · published release 만 감지. 설정 `autoUpdate` 가 켜져 있으면 앱 시작 확인에서 찾은 새 버전을 앱을 열기 전에 설치 — 0336) |

## 릴리스 절차

1. **버전 bump**: 워킹트리를 clean 상태로 만든 뒤(먼저 다른 변경을 커밋), `app/` 에서 bump 스크립트 실행:
   ```bash
   cd app
   npm run release:minor    # = npm version minor: package.json + package-lock.json bump + "chore(release): vX.Y.Z" 커밋 + vX.Y.Z 태그를 원샷 생성
   ```
   - `release:patch` / `release:minor` / `release:major` 중 §버전 정책에 맞게 고른다. 태그 접두 `v` 는 release.yml 의 `v*` 트리거·`validate-release-version.mjs` 와 정합하며, package.json↔태그 일치가 자동 보장된다.
   - `npm version` 은 clean 트리를 요구한다(안전 가드) — dirty 면 실패하니 다른 변경을 먼저 커밋한다.
2. **push** (main 커밋 + 태그 함께):
   ```bash
   git push origin main --follow-tags
   ```
3. **CI 자동 수행** (release.yml, `v*` 태그 push 로 발동): 버전 검증(태그↔package.json) → 마이그레이션 가드(동기화+append-only) → lint/typecheck/test → NSIS 빌드 → **GitHub Release 즉시 게시** → 산출물 검증(sha512 대조) → workflow artifact 업로드.
4. **published release 확인**: GitHub Releases 에 자산 3종(`orcinus-orca-<ver>-setup.exe`, `latest.yml`, `.blockmap`)이 있는지 확인한다. 게시 완료 시점부터 기존 설치본의 electron-updater가 새 버전을 감지한다.
5. **수동 시나리오 테스트** (아래 체크리스트) 수행. 문제가 있으면 아래 롤백 절차로 즉시 전파를 중단한다.

> **dry-run**: Actions 탭에서 release.yml 을 `workflow_dispatch` 로 수동 실행하면 게시 없이 빌드+검증만 수행하고 결과를 workflow artifact 로 남긴다 (파이프라인 자체 점검용).

## 버전 정책 (SemVer, pre-1.0)

`orcinus-orca` 는 **0.1.0 에서 시작**한다. 1.0.0 GA 전까지 0.x 규약을 따른다:

| bump | 명령 | 예 | 언제 |
|---|---|---|---|
| patch | `npm run release:patch` | 0.1.0 → 0.1.1 | 버그·핫픽스 |
| minor | `npm run release:minor` | 0.1.0 → 0.2.0 | 기능·주목할 변경 (0.x 에서는 파괴적 변경도 minor 로 흡수) |
| major | `npm run release:major` | 0.x → 1.0.0 | 안정(GA) 마일스톤에서만 |

- **단조 증가만** — 다운그레이드 배포 금지. electron-updater `allowDowngrade` 기본 false + DB `DB_SCHEMA_TOO_NEW` 가드로 구버전은 새 스키마 위에서 기동 거부된다(롤백은 §롤백 절차).
- 새 DB 마이그레이션(`NNNN_*.sql` 추가)을 포함한 릴리스는 **최소 patch** 를 올린다.
- 삭제·재작업한 버전 번호는 재사용하지 않고 다음 번호로 전진한다.

## 업데이트 시나리오 수동 체크리스트

릴리스 태그를 push하기 **전** 로컬 또는 별도 테스트 산출물로 사전 점검하고, 게시 후에는 테스트 머신에서 구버전→신버전 흐름을 즉시 확인한다:

- [ ] **구버전 설치**: 직전 릴리스의 `orcinus-orca-<old>-setup.exe` 설치 → 앱 실행 → 세션 생성·메시지 송수신으로 DB 데이터 생성.
- [ ] **신버전 공개**: 검증된 `v*` 태그를 push하여 release workflow가 published release를 생성하도록 한다.
- [ ] **시작 자동 설치(자동 업데이트 켜짐 — 기본)**: 구버전 앱 재시작 → 메인 화면 대신 부팅 화면에 "업데이트 다운로드 중… N%" → 설치 → 신버전으로 재실행 (0336).
- [ ] **감지(자동 업데이트 꺼짐)**: 설정 > 일반 > 업데이트의 '자동 업데이트'를 끄고 재시작 → 헤더에 파란 글자 '업데이트' 노출 (시작 시 1회 확인).
- [ ] **다운로드**: '업데이트' 클릭 → 안내 다이얼로그 → 다운로드 진행률 표시.
- [ ] **idle-gate 설치**: 턴 진행 중에는 설치가 거부되는지 확인 → idle 상태에서 설치 → 앱 재시작.
- [ ] **버전 확인**: 헤더에 `v<new>` 표시.
- [ ] **DB 마이그레이션**: 신버전에 새 마이그레이션이 있으면 `%APPDATA%/orcinus-orca/orcinus-orca.db.backup.before-<old>.<timestamp>` 백업 파일 생성 확인.
- [ ] **데이터 보존**: 기존 세션·메시지가 그대로 보이는지 확인.
- [ ] (선택) `orcinus-orca.json` 의 `update` override 경로를 쓰는 경우 해당 피드로도 감지 확인. 지원 provider: `github`(옵션 `host`=GitHub Enterprise) · `generic`(정적 HTTPS `url`) · `s3`(오브젝트 스토리지 — `bucket`+옵션 `endpoint`=MinIO/S3-호환·`region`·`path`) · `{ enabled: false }`(비활성). 스키마·조립은 `infra/config/oo-file.ts`·`app/updater-feed.ts`, 폐쇄망 배포는 [`closed-network-extensions.md §10`](./closed-network-extensions.md).

## 구버전(orca) 수동 제거

0.3.x 까지의 설치본은 제품 식별자가 `orca`(appId `com.orca.app`)였다. 0225 가 `appId` 를 바꾸면서
**신버전은 구버전을 덮어쓰지 않고 나란히 설치된다** — 제어판에 항목이 둘 보이고 시작 메뉴에도
바로가기가 둘 남는다. **신버전은 구버전 데이터를 자동으로 옮기지 않는다** — 그대로 실행하면 빈
앱으로 시작하고 옛 폴더는 손대지 않은 채 남는다. 대화·설정을 이어 쓰려면 아래 수동 이전을 한다.

### 데이터 수동 이전

릴리스 노트에 아래를 그대로 안내한다. 신버전을 먼저 실행했다면 새로 생긴
`%APPDATA%\orcinus-orca` · `~/.config/orcinus-orca` 를 치우고 시작한다.

1. 구버전·신버전 앱을 모두 종료한다 — 떠 있으면 DB 파일이 잠긴다.
2. `%APPDATA%\orca` 폴더 이름을 `orcinus-orca` 로 바꾼다.
3. 그 안의 파일 이름을 바꾼다.

   | 대상 | 이름 변경 |
   | --- | --- |
   | DB | `orca.db` → `orcinus-orca.db` · `orca.db-wal` → `orcinus-orca.db-wal` · `orca.db-shm` → `orcinus-orca.db-shm` (뒤 둘은 있을 때만) |
   | 설정·자격증명 | `orca-settings.json` → `orcinus-orca-settings.json` · `orca-secrets.json` → `orcinus-orca-secrets.json` · `orca-provider-grants.json` → `orcinus-orca-provider-grants.json` · `orca-provider-oauth.json` → `orcinus-orca-provider-oauth.json` |

4. `~/.config/orca` 의 `orca.json` 과 `sources/` 를 `~/.config/orcinus-orca` 로 **복사**하고, 복사본에서
   `orca.json` 을 `orcinus-orca.json` 으로, `sources/skills/.orca-builtin.json` 을
   `.orcinus-orca-builtin.json` 으로 바꾼다.
5. `~/.config/orca` 는 **지우지 않는다** — 기존 대화의 작업 폴더와 격리 워크트리가 그 안을 가리킨다.
   앱은 DB 에 저장된 경로를 다시 쓰지 않는다.
6. 신버전을 실행해 기존 세션 목록이 보이는지 확인한다.

### 구버전 앱 제거

1. 제어판 → 앱 → **"orca"** 항목을 제거한다. 신버전 항목은 **"Orcinus orca"** 로 표시된다.
2. 제거 후에도 남는 `%LOCALAPPDATA%\orca-updater` 는 지워도 된다. `~/.config/orca` 는 위 5번 때문에
   기존 대화를 더 쓰지 않을 때만 지운다.

> **자동 제거는 하지 않는다** (0225 D-013). NSIS 커스텀 언인스톨 스크립트로 남의 제품 GUID 를
> 지우는 경로는 되돌리기 어렵고, 같은 이름의 다른 Orca 제품을 지울 위험이 있다.

## 롤백 절차

원칙: **롤백보다 수정 patch 버전 전진 배포를 권장** (예: v0.1.1 문제 → v0.1.2 로 수정 배포). 전진 배포가 불가능할 때만 아래를 사용한다.

### 서버측 (전파 중단)

1. 문제 release 를 **draft 로 되돌리거나 삭제** (GitHub Releases UI, 또는 `gh release edit v0.1.1 --draft`).
2. 이후 electron-updater 는 직전 published release 를 latest 로 본다 — **아직 업데이트하지 않은** 클라이언트는 더 이상 문제 버전을 받지 않는다.
3. 필요하면 태그도 삭제(`git push origin :refs/tags/v0.1.1`). 삭제한 버전 번호는 재사용하지 않는다(클라이언트 캐시·혼동 방지 — 다음 번호로 전진).

> **한계**: 이미 업데이트를 마친 클라이언트는 자동으로 되돌아가지 않는다 (electron-updater `allowDowngrade` 기본 false + semver 비교). 그 클라이언트는 아래 클라이언트측 절차 필요.

### 클라이언트측 (개별 머신 복구)

새 버전에서 DB 마이그레이션이 실행됐다면 구버전 앱은 부팅 시 `DB_SCHEMA_TOO_NEW` 로 **의도적으로 기동 거부**한다 (`migrate.ts` 다운그레이드 가드). 순서:

1. 앱 종료 → 제어판/설정에서 Orcinus orca 제거 (사용자 데이터 `%APPDATA%/orcinus-orca` 는 유지됨).
2. 구버전 `orcinus-orca-<old>-setup.exe` 설치 (GitHub release 자산 또는 CI workflow artifact 에서 확보).
3. **DB 복원**: `%APPDATA%/orcinus-orca/` 에서
   - `orcinus-orca.db` 를 다른 이름으로 보관(포렌식용),
   - 마이그레이션 직전 백업 `orcinus-orca.db.backup.before-<old-ver>.<timestamp>` 를 `orcinus-orca.db` 로 복사,
   - 남아 있는 `orcinus-orca.db-wal` / `orcinus-orca.db-shm` 파일 삭제 (백업은 `VACUUM INTO` 산출이라 WAL 불필요).
4. 구버전 앱 실행 → 데이터 확인. (백업 시점 이후에 쓴 데이터는 유실된다 — 마이그레이션 이후 발생분.)

## unsigned 배포 주의사항

- **서명이 없다** — 파이프라인·electron-builder 설정 어디에도 인증서/`CSC_*` 가 없으며 의도된 상태다(사내용). 추후 서명 도입 시 `win.certificateFile` 계열 설정 + CI secrets 추가만으로 전환 가능.
- **SmartScreen**: 브라우저로 setup.exe 를 처음 내려받아 실행하면 Mark-of-the-Web 때문에 "Windows의 PC 보호" 경고가 뜬다 → **추가 정보 → 실행**. 인앱 자동 업데이트가 받는 파일에는 MOTW 가 붙지 않아 통상 경고가 없다.
- **무결성 근거**: 다운로드는 HTTPS(GitHub) + `latest.yml` 의 sha512 를 electron-updater 가 다운로드 시 강제 대조한다. 이 sha512 는 release.yml 의 `validate-dist.mjs` 가 빌드 시점에 실파일과 대조해 고정한다.
- **저장소 public 전제**: 저장소를 private 으로 전환하면 클라이언트 피드가 깨진다(토큰 필요). 전환 전 배포 채널 재설계 필요.

## 트러블슈팅

| 증상 | 원인 / 조치 |
|---|---|
| release.yml 이 버전 검증에서 실패 | 태그 ≠ `app/package.json` version. 태그 삭제 → 버전 커밋 반영 → 재태그 |
| 마이그레이션 가드 실패 (append-only) | 머지된 `NNNN_*.sql` 이 수정/삭제됨 — 금지. 변경은 새 번호 파일로 |
| 마이그레이션 가드 실패 (sync) | `migrations/` 디렉토리와 `migrate.ts` import 불일치(잉여/누락 .sql). 둘을 정합화 |
| 앱이 업데이트를 감지 못함 | 1순위: tag workflow가 아닌 `workflow_dispatch` dry-run으로 실행했는지 확인. 그 외: release가 draft 상태, 버전이 semver로 더 낮음, `orcinus-orca.json` `update.enabled=false` |
| 같은 태그 재실행 시 업로드 충돌 | 기존 release에 동명 자산이 남아 있음 — 실패 버전 번호를 재사용하지 말고 다음 patch 버전으로 전진 |
| 구버전 설치 후 앱이 안 뜸 | `DB_SCHEMA_TOO_NEW` 다운그레이드 가드 — 위 클라이언트측 롤백 3단계(DB 백업 복원) 수행 |
| 느린 러너(self-hosted·오래된 PC)에서 테스트가 시간 초과 · 작업이 상한에서 끊김 | 테스트 예산은 `기준값 × 배율`(기본 3)이다. 저장소 Settings → Variables 에 `ORCINUS_ORCA_TEST_TIME_SCALE`(1 이상의 수, 예 `5`)을 두면 CI·release 의 Test 단계가 그 배율을 쓴다. 작업 상한은 `ORCINUS_ORCA_CI_TIMEOUT_MINUTES`(기본 90)·`ORCINUS_ORCA_RELEASE_TIMEOUT_MINUTES`(기본 135)로 함께 올린다 — 정본 `app/scripts/test-time.mjs`. 세 변수는 0306 에서 이름이 바뀌었다 — 이전 이름으로 둔 값은 읽지 않으므로 새 이름으로 다시 만든다(없으면 기본값으로 돈다) |
| CI 에서 better-sqlite3 로드 실패 | `ensure-sqlite-abi.mjs` 훅 순서 전제(`npm ci`→test→build) 위반 여부 확인 — `npx electron-builder` 직접 호출 금지 |

## 압축된 renderer 스택 복원

1. 오류가 난 설치본의 버전과 소스 커밋을 확인하고 같은 태그 또는 커밋을 별도 작업 트리에 연다.
2. 해당 잠금 파일로 의존성을 설치한 뒤 `app`에서 `./node_modules/.bin/electron-vite build --sourcemap --outDir <진단 출력 경로>`를 실행한다.
3. renderer의 대응 청크와 `.map`을 함께 사용하여 스택의 생성 코드 줄·열을 원본 소스로 매핑한다. 청크 파일명이 다르면 동일 소스·잠금 파일·빌드 환경인지 먼저 확인한다.

소스맵은 진단 산출물로 보관하고 사용자 로그와 함께 공개 게시하지 않는다. main·preload의 빌드 압축 정책은 변경하지 않는다.
