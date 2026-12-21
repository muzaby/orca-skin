# 백그라운드 작업 상태와 출력

작성: Codex

## 수신과 상태

`ClaudeBackgroundMapper`는 SDK 메시지를 원본 기록(`ProviderMessageRecord`, 종류 `provider.message`)과 해석된 백그라운드 사실(`BackgroundFact`)로 나눈다. 어댑터는 둘을 ACP 확장 갱신 `_com.orcinus-orca/provider_message`(`record`)·`_com.orcinus-orca/background_fact`(`fact`)로 처리기 client 에 내고(`agent/adapters/common/acp-background-facts.ts`), 그 메시지의 묶음보다 먼저 낸다. `SessionRuntime`은 현재 채널의 이 알림을 받은 차례대로 일반 턴 프레임과 draining 판정과 무관하게 관찰자에 넘긴다. 메인 result·턴 취소·listen 종료는 작업의 종료 증거가 아니다. 프로세스 종료는 연결 상태에 기록한다.

백그라운드 상태의 원천은 백그라운드 사실 하나다. Claude(`ClaudeBackgroundMapper`)와 OpenCode(`OpenCodeActivityMapper`)는 하네스 신호를 어댑터 안에서 `BackgroundFact`로 정규화해 ACP 확장 `_com.orcinus-orca/background_fact`로만 낸다 — 어댑터 묶음(`ProviderMessageBatch`)은 사실을 싣지 않는다. main은 `subagent.task`나 도구 결과로 백그라운드 상태를 추적하지 않는다 — `subagent.task`는 transcript 카드 정착과 중단 요청의 id 상관표에만 쓴다. OpenCode는 child 세션 등록·백그라운드 표시와 같은 호출에서 `background.call`·`background.task`를 낸다.

정본 이벤트를 한 번도 내지 않은 세션은 빈 상태다 — 대기 아님, 개수 0, 백그라운드 판정 false이고 중단 확정 대기는 즉시 끝난다. DEV 전용 mock 어댑터(`adapters/claude/mock*.ts`)는 정본 이벤트를 내지 않으므로 그 세션의 백그라운드 시나리오는 빈 상태로 동작한다.

기록 요청(`provider.event`)은 사실을 그 사실을 실은 세션 이벤트(작업·도구 호출·제어는 `session.task`, 실시간 목록·연결은 `session.state`의 `oo.backgroundFact`)로, 원본은 원본 기록 그대로 싣는다(`shared/background-fact-event.ts`). `HistoryWriter.persistProviderEvent`는 그 값을 전용 DB journal에 기록 행 모양 그대로 먼저 커밋하고, 커밋된 사실만 같은 세션 이벤트로 창(`oo:chat:backgroundEvent`)에 보낸다. 세션 init보다 먼저 온 값은 세션 행 생성까지 보관한다. 원본은 일반 transcript·FTS·wire log·renderer 채널로 전달하지 않는다. 새 프로세스는 별도 generation을 갖고, 재로드된 journal은 과거 이력으로 복원한다.

`BackgroundTaskTracker`의 상태 정본은 shared의 순수 reducer다. taskId, toolUseId, agentId는 서로 다른 식별자다. 명시적 연결이 없는 Agent 실행 영수증은 호출에 남으며 임의 taskId를 만들지 않는다. 최신 전체 snapshot은 첫 수신부터 live 집합을 교체하고 snapshot에만 있는 작업도 표시한다. 집합에서 빠진 사실은 terminal 상태를 만들지 않는다. 비동기 작업의 대기 여부와 비ambient live 개수는 별도로 계산한다. Spark 개수는 shared `countedBackgroundTaskIds`의 길이이며 live 현재성이 미확립이면 빈 집합이다. renderer도 이 집합을 백그라운드 증거로 읽고 과거 관측을 보존한다. live 현재성이 확립된 정상 상태에서는 실행 중 작업 집합과 Spark 집합이 같다. live 포함 전의 실행 영수증, 첫 live 전의 시작·재연결, live 갱신 전의 종료 통지는 일시 차이를 만들 수 있다.

task patch의 누락 필드는 기존 값을 유지하고 false·0·빈 문자열은 값으로 반영한다. 종료 뒤 도착한 메타와 출력 참조도 보존하며, 늦은 running 갱신은 종료 상태를 되살리지 않는다. 상충하는 종료 증거는 별도 이력으로 남는다.

`isBackgrounded:false`이고 live 집합에 없으며 background 관측 이력이 없는 태스크는 포그라운드다. 포그라운드 태스크의 실행·중단 ACK 대기는 `backgroundPending`에서 제외한다. 이후 background 승격이나 live 포함을 관측하면 다시 대기 대상으로 계산한다. `post-turn` 로그의 `haveTasks`는 이 판정 값이며 표시용 `taskCount`와 분리한다.

패널은 종료 증거, 포그라운드 부모 호출 반환, 프로세스 종료·이전 세대, 현재 세대의 확립된 live 제외 순서로 표시 정착을 판정한다. 부모 호출만 반환했다면 부모의 결과를 표시하고 호출의 마지막 관측 시각에서 경과를 멈춘다. 호출 시각은 늦게 도착한 이전 시각의 이벤트로 되돌리지 않는다. 종료 통지가 없는 live 제외 작업과 종료되었거나 과거 세대인 작업·taskId 없는 호출은 원격 여부와 무관하게 `종료 확인 불가`로 완료 그룹에 놓고 마지막 관측 시각에서 시간을 멈춘다. 중단 버튼을 숨기고 완료 지우기 대상으로 삼는다. 표시 파생은 정본 status·terminalEvidence를 바꾸지 않으며 이후 실제 종료 통지가 오면 같은 완료 그룹의 결과를 갱신한다.

정본 반환이 없는 호출은 transcript의 결과를 표시 입력으로 합류한다. SDK 비실행 메타데이터와 host 정착 사유는 거부·취소·미실행을 실패와 구분하며, host 정착을 provider journal에 합성하지 않는다. 완료 지우기는 이 표시 정착 판정을 공유한다.

## 제어

`BackgroundController`는 세션·generation·taskId를 검증한 후 실제 `stopTask`를 호출한다. 요청·ACK·오류·종료 미확인을 작업 종료와 분리한다.

Code 패널은 개별 중단만 제공한다.

SDK 요청 응답과 ACK 이후 종료 확인은 각각 제한 시간을 가지며, 시간이 지나면 재시도 가능한 미확인 상태가 된다.

메인 응답 취소는 백그라운드 수신을 보존한다. 연결을 폐기하는 세션 전체 중단은 별도 동작이다. `reinitialize()`는 연결을 재동기화 상태로 바꾸며, 이후 snapshot을 받아야 live 현재성이 회복된다.

승인·질문은 SDK의 requestId·toolUseId·agentId·generation을 보존한다. 같은 query의 요청 재전달은 같은 Promise를 재사용한다. 메인 중지 후에도 SDK signal이 살아 있는 하위 승인 UI는 유지하며, Ask 답변의 부모 연결은 DB 재로드에서 복원한다. host MCP 도구는 개별 요청 signal과 채널 수명을 함께 따르고 형제 호출의 취소로 중단되지 않는다.

Code의 foreground 셸 단건 전환은 `BackgroundController.promote`가 현재 세대·연결·등록된 실행 중 local_bash와 toolUseId를 검증한 뒤 runtime의 `backgroundTask`로 전달한다. Bash와 PowerShell은 같은 SDK 단건 전환 경로를 사용한다. 빈 ID·중복 요청은 거부하고 SDK false/예외·응답 제한을 오류로 전달한다. 성공 응답 뒤에도 runtime identity와 generation을 확인하며 기존 호출의 phase를 유지한 채 background mode만 기록한다. 명령을 다시 실행하거나 임의 taskId를 만들지 않는다.

공유 상태의 `backgroundObserved`는 snapshot 포함·isBackgrounded:true·확인된 background/remote mode에서 누적하고 완료나 snapshot 제외로 지우지 않는다. 명시적 background 요청 인자는 표시 근거와 관측 사실을 구분한다. Explorer 호출 모델은 실제 child assistant의 message.model에서 기록하고 journal replay로 복원한다.

## 출력

어댑터는 SDK 메시지가 알려 준 출력 위치(`output_file`·`transcriptDir`·리소스 링크)를 작업·호출 기록의 `outputRefs`로 남긴다. 앱은 그 파일을 읽거나 복사하지 않는다 — 출력을 읽는 채널도 보존 저장소도 없다. URI는 자동으로 가져오지 않는다.

Claude query의 `CLAUDE_CODE_TMPDIR`는 앱 임시 루트로 고정하며 `options.env`와 명시 settings.env에서 같은 값을 사용한다. Windows SDK 내부 출력도 그 아래 `claude`에 생성된다. 부모 프로세스의 TEMP/TMP/TMPDIR는 바꾸지 않는다.

대화 목록 제거는 실행·메모리 상태만 정리하고 journal을 유지한다. 세션 보관 정책은 [persistence.md](./persistence.md)를 따른다.

Code 카드에는 실행 결과를 붙이지 않고 셸 상세는 ToolCard 본문만 표시한다. 상태 형식과 상세 계약은 [`shared/background-task.ts`](../../../app/src/shared/background-task.ts)와 [`IPC 계약`](../../IPC_CONTRACT.md)을 따른다.
