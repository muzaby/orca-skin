// 0376 AT-01 — 답이 없는 MCP를 켜 둬도 질문은 합쳐 2초 안에 나간다. 실제 번들 CLI · 가짜 모델 · 가짜 stdio MCP로 본다.
// 설계 턴이 썼다. 구현자가 고치지 않는다.
import { afterEach, expect, it, vi } from 'vitest'
import {
  computer,
  look,
  pause,
  until,
  type Chat,
  type Computer
} from './claude-mcp-wait.testfixture'
import { scaleMs, scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

let at: Computer
afterEach(() => at.dispose())

/** CLI가 뜬 뒤 2초가 지나도록 답하지 않는다. */
async function past(chat: Chat, name: string): Promise<void> {
  await until(async () => (await chat.status(name)) === 'pending', '연결 중')
  await pause(3_000)
}

it('답이 없는 MCP 다섯이 있어도 첫 질문은 합쳐 2초 안에 나가고, 다음 질문과 새 대화는 기다리지 않는다', async () => {
  // 앞의 셋이 stdio MCP의 기본 묶음(3)을 채운다. `d`는 사용자의 `~/.claude.json`에, `e`는 프로젝트에 있다.
  at = await computer({
    servers: { a: 'held', b: 'held', c: 'held', fast: 'ready' },
    own: { d: 'held' },
    project: { e: 'held' }
  })
  const chat = at.chat()
  const first = await chat.ask('첫 질문')
  expect(first.waited).toBeLessThan(scaleMs(5_000))
  expect(first.requests.map(({ servers }) => servers)).toEqual([['fast']])
  // 실패로 끝나길 기다린 것이 아니다.
  for (const name of ['a', 'b', 'c', 'd', 'e']) expect(await chat.status(name)).toBe('pending')
  const second = await chat.ask('둘째 질문')
  expect(second.waited).toBeLessThan(2_000)
  expect(chat.spawns).toBe(1)
  const fresh = await at.chat().ask('새 대화의 질문')
  expect(first.waited - fresh.waited).toBeGreaterThan(1_000)
  expect(fresh.requests[0].servers).toEqual(['fast'])
})

it('늦게 연결된 MCP는 도는 답변이 바로 쓴다', async () => {
  at = await computer({ servers: { late: 'held', fast: 'ready' } })
  const chat = at.chat()
  const { requests } = await chat.ask('늦은 것을 써 줘', async (_request, turn) => {
    if (turn > 1) return turn === 2 ? look('late') : { text: '끝' }
    at.set('late', 'ready')
    await until(async () => (await chat.status('late')) === 'connected', '연결')
    return look('fast')
  })
  expect(requests.map(({ servers }) => servers.toSorted())).toEqual([
    ['fast'],
    ['fast', 'late'],
    ['fast', 'late']
  ])
  expect(requests[2].history).toContain('late answered')
})

it('`@`로 지정한 MCP는 연결된 뒤에 보낸다', async () => {
  at = await computer({ servers: { a: 'held', b: 'held', fast: 'ready' } })
  const chat = at.chat()
  const asked = chat.ask('@a 로 찾아 줘')
  await past(chat, 'a')
  at.set('a', 'ready')
  const { requests } = await asked
  expect(requests[0].servers.toSorted()).toEqual(['a', 'fast'])
  expect(await chat.status('b')).toBe('pending')
})

it('`@`로 지정한 MCP가 실패하면 그것 없이 보낸다', async () => {
  at = await computer({ servers: { a: 'held', fast: 'ready' } })
  const chat = at.chat()
  const asked = chat.ask('@a 로 찾아 줘')
  await past(chat, 'a')
  at.set('a', 'dead')
  const { requests } = await asked
  expect(requests.map(({ servers }) => servers)).toEqual([['fast']])
  expect(await chat.status('a')).toBe('failed')
})
