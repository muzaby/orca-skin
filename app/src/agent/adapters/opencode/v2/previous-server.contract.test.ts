// 0378 IT-01 — 앞 서버가 비정상 종료하며 남긴 것이 있어도 대화를 이어 쓴다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 서버를 띄운 때가 어댑터와 채널을 지나 세션까지 이어져야 남은 기록을 가린다.
import { afterEach, beforeEach, expect, it } from 'vitest'
import { OpenCodeAdapter } from './adapter'
import { converse, until, type Conversation } from './conversation.testfixture'
import { FakeOpenCode, type FakeJob } from './fake-server.testfixture'

const ID = '대화'
let server: FakeOpenCode
let adapter: OpenCodeAdapter
/** 답변마다 받은 글과, 그때 대화에 있던 지시문 */
let answers: [string, string][]
beforeEach(() => {
  server = new FakeOpenCode()
  answers = []
  server.reply = (run) => {
    answers.push([run.texts.join(' '), rule()])
    run.text('ok')
  }
  adapter = new OpenCodeAdapter(server.servers, () => ({
    instructions: '',
    autoApprovePermissions: true
  }))
})
afterEach(() => adapter.close())

const rule = (): string => [...server.session(ID).entries.values()].join()
const open = (session = ''): Conversation =>
  converse(
    adapter.sendMessage({
      sessionId: ID,
      text: '',
      cwd: '/work',
      env: {},
      extensions: { skills: [], systemPromptParts: { shared: 'SHARED', session } },
      openOnly: true
    }),
    () => 'allow_once'
  )
const job = (extra: Partial<FakeJob>): FakeJob => ({
  id: '작업',
  kind: 'shell',
  shellID: '작업',
  command: 'x',
  sessionID: ID,
  status: 'running',
  ...extra
})
const child = { kind: 'subagent', childSessionID: '작업' } as const

it.each([
  ['돌던 명령', {}],
  ['결과를 넣지 못한 명령', { status: 'completed' }],
  ['돌던 하위 작업', child],
  ['취소만 한 하위 작업', { ...child, status: 'cancelled' }]
])('%s의 기록이 남아 있어도 질문에 답하고, 끝나면 지시문을 빼고, 닫힌다', async (_, extra) => {
  const left = job({ ...extra, time: { started: server.started - 1 } })
  server.jobs.push(left)
  const c = open('SESSION')
  await c.send('질문')
  await c.idles(1)
  expect(answers).toEqual([['질문', 'SESSION']])
  await until(() => !rule(), '지시문을 뺀다')
  await c.close()
  expect(server.jobs).toEqual([left])
})

it('이 서버가 시작한 작업은 멈춘 뒤에 답한다', async () => {
  server.jobs.push(job({ time: { started: server.started } }))
  const c = open('SESSION')
  await c.send('질문')
  await c.idles(1)
  expect(server.jobs).toEqual([])
  expect(answers).toEqual([['질문', 'SESSION']])
  await c.close()
})

it('그때의 지시문이 남아 있어도 새 질문에는 쓰지 않는다', async () => {
  server.session(ID).entries.set('orcinus-orca', '옛 지시문')
  const c = open()
  await c.send('질문')
  await c.idles(1)
  expect(answers).toEqual([['질문', '']])
  await c.close()
  expect(rule()).toBe('')
})
