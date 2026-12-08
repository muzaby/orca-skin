# 0335 AC13 — 예산 재측정·분해 (r1.2, 2026-11-30)

판정: 두 판정 도구 `ok:true`(0331 `judge-without-budget` records 30 · 0332 records 132) · 장기 작업 귀속률 100%(1,318건, `attribute.mjs`).

## 같은 환경 대조 (컨테이너 · Xvfb · 소프트웨어 렌더, 30창)

| 입력 | 기준 트리 `9798542` | 현재 트리 r1.2 | 이관 기준선(0331 §26-A, 다른 환경) |
|---|---|---|---|
| B1 | 0/6 · 0건 | 0/6 · 0건 | 1/6 |
| B2 | 6/6 · 1,109건 · 합 82.2s · 최대 330ms | 6/6 · 1,146건 · 합 93.5s · 최대 330ms | 6/6 · LoAF 608건 37.2s |
| B3 | 0/6 | 0/6 | 0/6 |
| B4 | 4/6 · 276건 · 합 16.6s | 3/6 · 172건 · 합 10.8s | 3/6 · LoAF 43건 2.6s |
| B5 | 1/6 · 1건 76ms | 0/6 | 0/6 |

- 이관 기준선과의 차이는 측정 환경 몫이다 — 같은 컨테이너의 기준 트리도 B2 82.2s다. 1회 측정이라 B2 +14% 는 잡음 범위를 가르지 못했다.
- 오른쪽 패널(0332): 두 모드 장기 작업 0건(기준선 일반 모션 1건 52ms). 앞선 회귀 실행에서는 61·62ms 2건(`resize-persistence → mode-width-work` · `switch-claude-code-to-claude-work`).

## 분해 (현재 트리 — `attribution-r1.2.md`)

| 입력 | 렌더링(스타일·레이아웃) | 스크립트(프로브 번들 함수) | 미분해 — 프레임 밖 |
|---|---|---|---|
| claude-code B2 | 496건 · 최대 330ms | 20건 · rAF·onscroll·ResizeObserver | 54건 |
| opencode-code B2 | 8건 | 511건 · rAF 콜백 506 | 57건 |
| claude-code B4 | 25건 | 4건 | 39건 |
| opencode-code B4 | 72건 | 1건 | 30건 + 스크립트·렌더 작음 1건 |

- 프로브 번들이 축소돼 스크립트 함수 이름이 `nE`·`lA` 로 남는다 — 파일 단위(`probe.js`)까지만 귀속된다. 남은 원인은 INDEX 후보 행으로 올린다(D-008).
- 재현: `cd app && xvfb-run -a node scripts/check-transcript-history.mjs --perf > perf.log` · `xvfb-run -a node scripts/check-right-panel.mjs > panel.log` · 저장소 루트에서 `node docs/handoff/0335-compositor-scroll/evidence/budget/attribute.mjs perf.log panel.log out.md`.
