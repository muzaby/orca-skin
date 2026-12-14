# Plan — 0353-acp-prompt-submission

> 절차 정본은 [`handoff-plan/SKILL.md`](../../../.agents/skills/handoff-plan/SKILL.md), 협업/상태 머신은 [`docs/handoff/AGENTS.md`](../AGENTS.md). 시리즈 결정은 [0351 design.md](../0351-acp-content-updates/design.md)(H3b·H4b 설계)가 갖고, 이 plan 이 H4b 를 둘로 나눈 첫째다(D-001).

## 메타

| 항목 | 값 |
|---|---|
| slug | `0353-acp-prompt-submission` |
| 작성자 | Claude Code |
| 일자 | 2026-12-14 |
| 매핑 | 재설계 시리즈 H4b 의 첫째 — 보드 `## 새 handoff 후보` "H4b 삽입 확정·포트 prompt 제출" 행을 둘로 나눠 승격 |
| 상태 | **DRAFT** — 사용자 결정 반영(이 판). 시제품·보호 시험·`gate.json` 은 다음 설계 턴 |
| 선행 | 0352(설정 옵션) verify PASS |

# Part I — Product & UX Contract

## 1. Context / 목표

- 해결하려는 문제: 처리기는 Orcinus orca 입력을 `pushTurn`(이어지는 턴)과 `sendMessage`·`submitInitial`(채널을 띄울 때)로 하네스에 넘긴다. ACP 표준의 삽입 확정(0354)은 모든 입력이 `session/prompt` 로 가야 응답의 messageId 로 배치를 알 수 있다.
- 완료 후 달라지는 것: 처리기가 모든 Orcinus orca 입력(턴 프롬프트·프렐류드·이어지는 턴)을 포트 `prompt` 로 보낸다 — 첨부는 ACP 블록, 요구 앵커는 요청 `_meta`. 채널을 띄울 때는 입력 없이 열고 곧바로 prompt 를 보낸다. 확정 방식(echo·첫 모델 출력)은 그대로다(0354 가 바꾼다).
- 성공 한 문장: 사용자가 보는 대기·전달됨·답변 흐름과 하네스가 받는 입력(첨부 포함)이 지금과 같고, 처리기와 어댑터 사이에는 ACP `session/prompt` 만 오간다.

## 2. 사용자 의도 / 요구 출처

| 구분 | 내용 | 출처 |
|---|---|---|
| 명시 요구 | "핸드오프 352 구현 후 pass 판정까지 확인했다. 다음 핸드오프 작업을 진행하라" | 라이브 세션 2026-12-14 |
| 명시 결정 | 삽입과 대기 배치의 대조: "Acp v2 표준으로 지원이 가능한 방법으로 대응할 것" — prompt 응답의 messageId(확장 `_meta` 키 되돌리기는 쓰지 않는다) | 라이브 세션 2026-12-14 |
| 명시 결정 | '전달됨' 표시 = "prompt 를 보내는 순간" · H4b 를 "둘로 나눔"(0353 제출 → 0354 확정) · 하네스 입력 기록 이전은 "H5 로 미룸" | 라이브 세션 2026-12-14 |

## 3. Decision Ledger

| ID | 결정 | 이유/조건 | 출처 | 상태 | 대체 관계 |
|---|---|---|---|---|---|
| D-001 | H4b 를 둘로 나눈다 — 0353 = 포트 prompt 제출(모든 Orcinus orca 입력이 `session/prompt`, 첨부·요구 앵커 ACP 블록·요청 `_meta`, 채널을 띄울 때도 "세션 열기 → prompt", 처리기의 `pushTurn`·`submitInitial` 경로 퇴역, 확정 방식은 그대로). 0354 = 삽입 확정(`user_message` + prompt 응답 messageId 로 echo·첫 모델 출력 확정을 대체) | ACP 표준 대조는 모든 입력이 prompt 일 때만 성립한다. 각 게이트를 작게 한다 | 사용자 2026-12-14 | ACTIVE | — |
| D-002 | 삽입과 대기 배치는 ACP 표준으로 잇는다 — prompt 응답의 messageId. `user_message` 의 `_meta` 로 요청 키를 되돌리는 확장은 쓰지 않는다. design S-10 의 "표지 → 응답" 은 0354 가 정한다 | 사용자 결정 | 사용자 2026-12-14 | ACTIVE | — |
| D-003 | '전달됨'(취소 불가) 표시는 처리기가 prompt 를 보내는 순간이다. 삽입 전에 보내기가 실패하면 다시 '취소 가능'으로 되돌린다(지금 되돌리기 길) | ACP prompt 에는 수락 응답이 없고, 두 하네스는 받은 입력을 거둘 수 없다(0347 D-011) — 지금의 "수락 뒤 전달됨"과 뜻이 같다 | 사용자 2026-12-14 | ACTIVE | — |
| D-004 | 하네스가 스스로 넣은 입력(`input.received`)의 기록은 지금 길 그대로다 — `user_message` 출처 `_meta` 로 옮기는 일은 H5 | 사용자 결정 | 사용자 2026-12-14 | ACTIVE | — |

### 갱신 메모

- 첫 판(DRAFT): 사용자 결정 넷. 시제품 조사 초안(첨부 블록 대응·어댑터의 요청 키 쓰임·스폰 열기·거부 처리)은 다음 설계 턴이 시제품·보호 시험과 함께 Ledger 로 올린다.
