// 0375 IT-01 — 코드 실행이 낸 요청이 채널을 지나 승인과 멈춤으로 이어진다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 실제 CLI로는 만들 수 없는 순서를, 실측한 규칙을 흉내 내는 서버로 만든다.
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { TurnRequest } from '../../common/turn'
import { OpenCodeAdapter } from './adapter'
import { converse, until, type Conversation, type Decide } from './conversation.testfixture'
import { FakeOpenCode, type FakeRun } from './fake-server.testfixture'

let server: FakeOpenCode
let adapter: OpenCodeAdapter
let autoApprove = false
beforeEach(() => {
  server = new FakeOpenCode()
  autoApprove = false
  adapter = new OpenCodeAdapter(server.servers, () => ({
    instructions: '',
    autoApprovePermissions: autoApprove
  }))
})
afterEach(() => adapter.close())

const open = (decide: Decide = () => 'allow_once'): Conversation =>
  converse(
    adapter.sendMessage({
      sessionId: null,
      text: '',
      cwd: '/work',
      env: {},
      providerSettings: {
        providerKey: 'mock',
        provider: 'mock',
        sourceRevision: '1',
        settings: { model: 'mock/m1' }
      },
      extensions: { skills: [] },
      openOnly: true
    } as TurnRequest),
    decide
  )
const replies = (): string[] => server.calls.filter((call) => call.startsWith('permission.reply'))
const reasons = (): unknown[] =>
  server.inputs.filter(({ name }) => name === 'permission.reply').map(({ message }) => message)
/** 코드가 도구 하나를 부르고, 그 답을 결과로 적는다. */
const running = async (run: FakeRun, action: string): Promise<void> => {
  const tool = run.tool('execute', { code: `call('${action}')` })
  tool.end(await run.ask(action, tool.id))
}
const DIRECTLY = expect.stringContaining('directly')

it.each(['shell', 'edit', 'opencode_api'])(
  '끊긴 사이에 코드가 부른 것도 자동 수락하지 않는다 — %s',
  async (action) => {
    autoApprove = true
    server.reply = (run) => running(run, action)
    const c = open()
    await c.send('첫째')
    await c.idles(1)
    expect(reasons()).toEqual([DIRECTLY])
    server.reply = async (run) => {
      server.disconnect()
      await running(run, action)
    }
    await c.send('둘째')
    await until(() => server.permissions.length)
    server.reconnect()
    await c.idles(2)
    expect(replies()).toEqual(Array(2).fill('permission.reply reject'))
    expect(reasons()).toEqual([DIRECTLY, DIRECTLY])
    expect(c.asked).toEqual([])
    await c.close()
  }
)

it('끊긴 사이에 뜬 하위 작업의 코드가 부른 것도 자동 수락하지 않는다', async () => {
  autoApprove = true
  server.reply = (run) => {
    if (run.sessionID === 'child') return running(run, 'shell')
    if (run.texts[0] !== '맡겨줘') return run.text('noted')
    server.disconnect()
    run.delegate('child')
    return run.text('waiting')
  }
  const c = open()
  await c.send('맡겨줘')
  await until(() => server.permissions.length)
  server.reconnect()
  await c.seen('message noted')
  expect(replies()).toEqual(['permission.reply reject'])
  expect(reasons()).toEqual([DIRECTLY])
  expect(c.asked).toEqual([])
  await c.close()
})

it('끊긴 사이에 코드가 낸 웹 요청을 거부하면 답 대신 답변을 멈춘다', async () => {
  const c = open(() => 'reject_once')
  server.reply = async (run) => {
    if (run.texts[0] !== '읽어줘') return run.text('next')
    server.disconnect()
    return running(run, 'webfetch')
  }
  await c.send('읽어줘')
  await until(() => server.permissions.length)
  server.reconnect()
  await c.idles(1)
  expect(c.asked.map(({ title }) => title)).toEqual(['WebFetch'])
  expect(replies()).toEqual([])
  const stops = server.calls.filter((call) => call.startsWith('session.interrupt'))
  expect(stops).toEqual([`session.interrupt ${c.sessionId}`])
  expect(c.lines.at(-1)).toBe('idle end_turn')
  await c.send('다음')
  await c.idles(2)
  expect(c.lines.slice(-2)).toEqual(['message next', 'idle end_turn'])
  await c.close()
})

it('모델이 바로 부른 도구는 하던 대로 묻고 거부한다', async () => {
  const c = open(({ title }) => (title === 'Bash' ? 'reject_once' : 'allow_once'))
  server.reply = async (run) => {
    for (const name of ['webfetch', 'shell']) {
      const tool = run.tool(name, {})
      tool.end(await run.ask(name, tool.id))
    }
  }
  await c.send('해줘')
  await c.idles(1)
  expect(c.asked.map(({ title }) => title)).toEqual(['WebFetch', 'Bash'])
  expect(replies()).toEqual(['permission.reply once', 'permission.reply reject'])
  expect(reasons()).toEqual([undefined, undefined])
  expect(c.lines.at(-1)).toBe('idle end_turn')
  await c.close()
})
