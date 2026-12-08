// 계약 표본 — 공급자가 받은 입력의 형식 표지(에이전트 어댑터 → 데이터 호스트 이력 저장) (0341). import 없음.
//
// 에이전트는 공급자가 받은 입력의 바깥 봉투를 분류해 `origin.format` 을 붙이고(`withReceivedInputFormat`),
// 데이터 호스트는 그 입력을 원문 그대로 user 메시지로 저장해 되읽을 때 같은 형식·출처로 돌려준다.
// 두 실행 주체의 시험이 같은 표본을 본다 — 표본이 바뀌면 양쪽 시험이 함께 바뀌어야 하므로 한쪽만 고쳐서는
// 통과하지 못한다.
//
// `classify` 가 있는 입력은 에이전트가 그 문자열을 분류해 `base` 에 `format` 을 붙인 것이 `origin` 이다.
// (분류는 바깥 봉투만 보므로 앞뒤 공백이 붙은 `text` 가 아니라 봉투 본문을 준다.)

export interface ReceivedInputSampleItem {
  text: string
  classify?: string
  base?: { kind: string; label?: string }
  origin?: { kind: string; label?: string; format: string }
}

export const RECEIVED_INPUT_SAMPLE: { inputs: ReceivedInputSampleItem[] } = {
  inputs: [
    {
      text: '\n<system-reminder>  계속  </system-reminder>\n',
      classify: '<system-reminder>  계속  </system-reminder>',
      base: { kind: 'automatic' },
      origin: { kind: 'automatic', format: 'system-reminder' }
    },
    {
      text: '<task id="t">done</task>',
      classify: '<task id="t">done</task>',
      base: { kind: 'task', label: 't' },
      origin: { kind: 'task', label: 't', format: 'tagged' }
    },
    { text: 'Continue.', origin: { kind: 'automatic', format: 'plain' } },
    { text: '<task>legacy</task>', origin: { kind: 'task', format: 'tagged' } },
    { text: '<system-reminder>user-authored example</system-reminder>' }
  ]
}
