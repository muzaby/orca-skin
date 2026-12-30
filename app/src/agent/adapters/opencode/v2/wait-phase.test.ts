import { expect, it } from 'vitest'
import type { ChatWaitPhase } from '../../../../shared/ipc'
import type { HarnessEvent } from '../../common/harness-event'
import { OpenCodeWaitPhase } from './wait-phase'

const delta: HarnessEvent = { type: 'message.delta', sessionId: 's1', delta: { text: 'a' } }
const other: HarnessEvent = { type: 'session.compacted', sessionId: 's1', trigger: 'auto' }
const send = { kind: 'send' }
const model = { kind: 'model' }
const retry = (attempt: number): object => ({ kind: 'retry', attempt })

it.each<[string, (phase: OpenCodeWaitPhase) => void, (object | null)[]]>([
  [
    '첫 질문의 차례',
    (phase) => {
      phase.serverStarting()
      phase.connected()
      phase.creatingSession()
      phase.admitting()
      phase.sending()
      phase.accepted()
      phase.observe([delta])
    },
    [
      { kind: 'server' },
      { kind: 'project' },
      { kind: 'session' },
      { kind: 'mcp' },
      send,
      model,
      null
    ]
  ],
  ['같은 단계는 한 번만 알린다', (phase) => [phase.sending(), phase.sending()], [send]],
  ['답이 아닌 것은 지나친다', (phase) => [phase.sending(), phase.observe([other])], [send]],
  [
    '받았다는 답보다 글이 먼저 왔다',
    (phase) => [phase.sending(), phase.observe([other, delta]), phase.accepted()],
    [send, null]
  ],
  [
    '앞 답변의 글은 다음 질문과 무관하다',
    (phase) => [phase.observe([delta]), phase.sending(), phase.accepted()],
    [send, model]
  ],
  [
    '보내기 전의 답은 모델을 기다리는 것이 아니다',
    (phase) => [phase.connected(), phase.accepted()],
    [{ kind: 'project' }]
  ],
  [
    '재시도는 횟수마다 알린다',
    (phase) => [phase.retrying(1), phase.retrying(1), phase.retrying(2), phase.observe([delta])],
    [retry(1), retry(2), null]
  ],
  ['끝나면 지운다', (phase) => [phase.sending(), phase.end(), phase.end()], [send, null]]
])('%s', (_name, run, expected) => {
  const calls: (ChatWaitPhase | null)[] = []
  run(new OpenCodeWaitPhase((phase) => calls.push(phase)))
  expect(calls).toEqual(expected)
})

it('알릴 곳이 없어도 된다', () => {
  expect(() => new OpenCodeWaitPhase().sending()).not.toThrow()
})
