// 0376 AT-02 — 대화 도중에 켜고 끈 MCP, 끊긴 MCP, 도는 작업, 단발 요청을 실제 번들 CLI · 가짜 모델 · 가짜 stdio MCP로 본다.
// 설계 턴이 썼다. 구현자가 고치지 않는다.
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { computer, pause, until, type Computer } from './claude-mcp-wait.testfixture'
import { scaleMs, scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

let at: Computer
afterEach(() => at.dispose())

it('껐던 셋을 한꺼번에 켜면 답이 없는 것이 있어도 같은 대화를 이어 간다', async () => {
  at = await computer({ servers: { a: 'held', b: 'held', c: 'ready', fast: 'ready' } })
  at.choose(['a', 'b', 'c'], false)
  const chat = at.chat()
  const first = await chat.ask('첫 질문')
  expect(first.requests[0].servers).toEqual(['fast'])
  const { sessionId } = chat
  at.choose(['a', 'b', 'c'], true)
  const second = await chat.ask('켠 뒤의 질문')
  expect(second.waited).toBeLessThan(scaleMs(5_000))
  expect(second.requests[0].servers.toSorted()).toEqual(['c', 'fast'])
  // 같은 대화이고, 앞의 질문을 기억한다.
  expect(chat.sessionId).toBe(sessionId)
  expect(second.requests[0].history).toContain('첫 질문')
  // CLI는 한 번만 다시 띄운다. 나머지 둘도 켜져 있다.
  expect(chat.spawns).toBe(2)
  for (const name of ['a', 'b']) expect(await chat.status(name)).toBe('pending')
  const third = await chat.ask('그다음 질문')
  expect(third.waited).toBeLessThan(2_000)
  expect(chat.spawns).toBe(2)
})

it('바로 실패한 MCP가 되살아나면 다음 질문이 다시 연결해 쓴다', async () => {
  at = await computer({ servers: { a: 'dead', fast: 'ready' } })
  const chat = at.chat()
  const first = await chat.ask('첫 질문')
  expect(first.requests[0].servers).toEqual(['fast'])
  at.set('a', 'ready')
  const second = await chat.ask('둘째 질문')
  expect(second.requests[0].servers.toSorted()).toEqual(['a', 'fast'])
  expect(chat.spawns).toBe(1)
})

it('늦다가 실패한 MCP는 다음 질문이 다시 연결하지 않는다. `@`로 지정하면 다시 연결한다', async () => {
  at = await computer({ servers: { a: 'held', fast: 'ready' } })
  const chat = at.chat()
  await chat.ask('첫 질문')
  at.set('a', 'dead')
  await until(async () => (await chat.status('a')) === 'failed', '실패')
  at.set('a', 'ready')
  const second = await chat.ask('둘째 질문')
  expect(second.requests[0].servers).toEqual(['fast'])
  expect(await chat.status('a')).toBe('failed')
  const third = await chat.ask('@a 로 찾아 줘')
  expect(third.requests[0].servers.toSorted()).toEqual(['a', 'fast'])
})

it('늦은 MCP를 껐다 켜면 다시 연결한다', async () => {
  at = await computer({ servers: { a: 'held', fast: 'ready' } })
  const chat = at.chat()
  await chat.ask('첫 질문')
  expect(await chat.status('a')).toBe('pending')
  at.choose(['a'], false)
  await chat.ask('끈 뒤의 질문')
  at.set('a', 'ready')
  at.choose(['a'], true)
  const { requests } = await chat.ask('켠 뒤의 질문')
  expect(requests[0].servers.toSorted()).toEqual(['a', 'fast'])
  expect(chat.spawns).toBe(1)
})

it('`@`로 지정한 MCP를 기다리다 멈추면 보내지 않고, 다음 질문은 바로 나간다', async () => {
  at = await computer({ servers: { a: 'dead', fast: 'ready' } })
  const chat = at.chat()
  await chat.ask('첫 질문')
  const before = at.starts('a')
  at.set('a', 'held')
  const asked = chat.ask('@a 로 찾아 줘')
  await until(() => at.starts('a') > before, '다시 연결')
  await pause(1_500)
  chat.stop()
  expect((await asked).requests).toEqual([])
  const next = await chat.ask('다음 질문')
  expect(next.waited).toBeLessThan(scaleMs(5_000))
  expect(next.requests[0].servers).toEqual(['fast'])
  expect(next.requests[0].history).toContain('첫 질문')
})

it('연결 중인 MCP를 끄면 바로 끊고, 뒤늦게 답해도 도구가 나오지 않는다', async () => {
  at = await computer({ servers: { a: 'held', fast: 'ready' } })
  const chat = at.chat()
  await chat.ask('첫 질문')
  expect(await chat.status('a')).toBe('pending')
  at.choose(['a'], false)
  const second = await chat.ask('끈 뒤의 질문')
  expect(second.waited).toBeLessThan(2_000)
  expect(await chat.status('a')).toBe('disabled')
  at.set('a', 'ready')
  await pause(500)
  const third = await chat.ask('그다음 질문')
  expect(third.requests[0].servers).toEqual(['fast'])
  expect(await chat.status('a')).toBe('disabled')
})

it('도는 작업이 있으면 끊긴 것을 다시 연결하지 않는다. 끝나면 다시 연결한다', async () => {
  at = await computer({ servers: { a: 'dead', fast: 'ready' } })
  const chat = at.chat()
  const [pidFile, hold] = ['pid', 'hold'].map((name) => join(at.cwd, name))
  const script =
    "const fs = require('fs'); fs.writeFileSync('hold', ''); fs.writeFileSync('pid', String(process.pid)); setInterval(() => fs.existsSync('hold') || process.exit(0), 50)"
  await chat.ask('백그라운드로 돌려 줘', (_request, turn) =>
    turn === 1
      ? {
          tool: {
            name: 'Bash',
            input: { command: `node -e "${script}"`, description: 'hold', run_in_background: true }
          }
        }
      : { text: '시작했다' }
  )
  await until(() => existsSync(pidFile) && readFileSync(pidFile, 'utf8'), '도는 작업')
  const pid = Number(readFileSync(pidFile, 'utf8'))
  const running = (): boolean => {
    try {
      return process.kill(pid, 0)
    } catch {
      return false
    }
  }
  at.set('a', 'held')
  const during = await chat.ask('도는 동안의 질문')
  expect(during.waited).toBeLessThan(2_000)
  expect(during.requests[0].servers).toEqual(['fast'])
  expect(chat.spawns).toBe(1)
  expect(running()).toBe(true)
  rmSync(hold)
  await until(() => during.requests.length > 1, '작업이 끝났다는 알림')
  at.set('a', 'ready')
  const after = await chat.ask('끝난 뒤의 질문')
  expect(after.requests[0].servers.toSorted()).toEqual(['a', 'fast'])
})

it('제목을 짓는 단발 요청은 프로젝트의 MCP를 띄우지 않는다', async () => {
  at = await computer({ project: { a: 'held' } })
  const text = await at.adapter.complete({
    prompt: '제목을 지어 줘',
    cwd: at.cwd,
    env: at.env,
    model: 'claude-sonnet-5'
  } as never)
  expect(text).toBe('ok')
  expect(at.starts('a')).toBe(0)
})
