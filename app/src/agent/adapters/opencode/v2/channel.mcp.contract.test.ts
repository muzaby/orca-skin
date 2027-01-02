// 0372 ΔV1 ST-04 — 대화는 MCP의 상태를 기다리다가도 멈추거나 닫으면 바로 돌아온다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 폴더 하나에서 지키는 규칙은 `mcp.waiting.contract.test.ts`가 본다. 여기서는 대화가 그 규칙에 잇는 신호를 본다.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { openCodeChannel } from './channel'
import { converse, type Conversation } from './conversation.testfixture'
import { FakeOpenCode } from './fake-server.testfixture'
import { DIRECTORY, FakeMcpServer, local } from './mcp.testfixture'
import { disturb, freeze, pass, within } from './virtual-clock.testfixture'

const SOON = 100
/** 화면의 목록이 답을 기다리는 시간. 10초와 그 뒤의 짧은 일이다. */
const LIMIT = 10_100

let c: Conversation
/** 답을 잃을 요청 */
let lost: string | undefined
/** 답을 기다리는 요청 */
let unanswered: () => string[]
let thaw: () => void
beforeEach(async () => {
  thaw = freeze()
  // 시간을 재고 끊는 것도 가짜 시계를 따른다
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
    const limit = new AbortController()
    setTimeout(() => limit.abort(new DOMException('제한 시간', 'TimeoutError')), ms)
    return limit.signal
  })
  const server = new FakeMcpServer()
  server.global = { docs: local('docs') }
  lost = undefined
  unanswered = disturb(server as never, (name) => (name === lost ? { silent: 'lost' } : undefined))
  const mcp = server.open()
  const cwd = DIRECTORY
  const lease = await new FakeOpenCode().servers.acquire({ engine: 'mock', cwd })
  const { directory, ready } = await lease.folders.acquire(cwd)
  const channel = openCodeChannel(
    { sessionId: null, text: '', cwd, extensions: { skills: [] } },
    { connect: async () => ({ ...lease, directory, ready, mcp }), autoApprove: () => false }
  )
  c = converse(channel, () => 'allow_once')
})
afterEach(() => {
  vi.restoreAllMocks()
  thaw()
})

it.each([
  ['멈추면', () => c.live.interrupt()],
  ['닫으면', () => c.close()]
])('MCP의 상태를 기다리던 질문은 %s 바로 돌아오고, 그 요청도 끊는다', async (_, stop) => {
  lost = 'mcp.list'
  const question = c.send('하나').then(
    () => '답변',
    () => '돌아옴'
  )
  await pass(500)
  expect(unanswered()).toEqual(['mcp.list'])
  void stop()
  expect(await within(SOON, question)).toBe(true)
  expect(await question).toBe('돌아옴')
  expect(unanswered()).toEqual([])
})

it('MCP의 상태에 답이 없어도 화면의 목록은 10초 안에 온다', async () => {
  expect(await within(SOON, c.send('하나'))).toBe(true)
  lost = 'mcp.list'
  const shown = c.live.nativeResources!()
  await pass(LIMIT)
  // 디스크를 읽는 일은 가짜 시계를 따르지 않는다
  expect(await shown).toMatchObject({ state: 'connected', partial: true })
})
