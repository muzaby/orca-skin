// 0375 ST-01 — 거부하거나 멈추면 돌던 코드도 멈추고 더는 접속하지 않는다. 실제 CLI로 본다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { describe, expect, it, vi } from 'vitest'
import { scaledBudget } from '../test-time.mjs'
import { catalogWorlds, pause, until, using, versions } from './opencode-v2-catalog.testfixture'
import { delegate, isChild, isResult, lastRole, lastText } from './opencode-v2-channel.testfixture'
import { allowed, code, site } from './opencode-v2-code.testfixture'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 코드의 멈춤',
  (version) => {
    const world = catalogWorlds(version)

    it('하나를 거부하면 답변이 끝나고 아무 데도 접속하지 않는다. 기다리던 질문은 이어서 답한다', async () => {
      const at = await world()
      const { url, hits } = await site()
      const decision = Promise.withResolvers<string>()
      const c = at.open(await at.folder('프로젝트', allowed()), {}, () => decision.promise)
      const program = `const get = (path) => fetch('${url}/' + path).catch(() => undefined)
await Promise.all([get(1), get(2), get(3)])
for (let path = 4; path < 9; path++) await get(path)`
      at.script = (chat) => (lastText(chat).includes('다음') ? 'next' : { tools: [code(program)] })
      await c.send('해줘')
      await until(() => c.asked.length === 3, '셋을 함께 물음')
      const waiting = c.send('다음')
      await pause(100)
      decision.resolve('reject_once')
      await waiting
      await c.idles(2)
      expect(c.lines.slice(-2)).toEqual(['message next', 'idle end_turn'])
      await pause(300)
      expect(c.asked).toHaveLength(3)
      expect(hits).toEqual([])
      await c.close()
    })

    it('하위 작업의 코드가 낸 요청을 거부하면 그 작업만 멈춘다', async () => {
      const at = await world()
      const { url, hits } = await site()
      const c = at.open(await at.folder('프로젝트', allowed()), {}, ({ sessionId }) =>
        sessionId.startsWith('subagent') ? 'reject_once' : 'allow_once'
      )
      const program = `for (let i = 0; i < 5; i++) await fetch('${url}/' + i).catch(() => undefined)`
      at.script = (chat) => {
        if (isChild(chat)) return { tools: [code(program)] }
        if (isResult(chat)) return 'noted'
        return lastRole(chat) === 'tool' ? 'waiting' : { tools: [delegate] }
      }
      await c.send('맡겨줘')
      await c.idles(2)
      expect(c.asked.map(({ title }) => title)).toEqual(['Task', 'WebFetch'])
      expect(c.asked[1].sessionId).toMatch(/^subagent/)
      expect(c.lines).toContain('message waiting')
      expect(c.lines.slice(-2)).toEqual(['message noted', 'idle end_turn'])
      expect(hits).toEqual([])
      await c.close()
    })

    it('답변을 멈추면 접속을 되풀이하던 코드도 멈추고, 승인을 기다리던 요청은 보내지 않는다', async () => {
      const at = await world()
      const { url, hits } = await site()
      const cwd = await at.folder('프로젝트', allowed())
      const decision = Promise.withResolvers<string>()
      const c = at.open(cwd, {}, () => decision.promise)
      at.autoApprove = true
      at.script = using([code(`for (let i = 0; ; i++) await fetch('${url}/' + i)`)])
      await c.send('돌려줘')
      await until(() => hits.length > 3, '접속을 되풀이함')
      await c.live.interrupt()
      const stopped = hits.length
      expect(c.lines.at(-1)).toBe('idle cancelled')

      at.autoApprove = false
      await c.send('다시')
      await until(() => c.asked.length === 1, '물음')
      await c.live.interrupt()
      decision.resolve('allow_once')
      await pause(300)
      expect(hits).toHaveLength(stopped)
      expect(c.withdrawn).toHaveLength(1)
      await c.close()
    })

    it('끝없이 도는 코드도 멈추고, 그동안 다른 대화는 답한다', async () => {
      const at = await world()
      const cwd = await at.folder('프로젝트', allowed())
      const [c, other] = [at.open(cwd), at.open(cwd)]
      at.script = (chat) =>
        lastText(chat).includes('돌려줘') ? { tools: [code('for (;;) {}')] } : 'ok'
      await c.send('돌려줘')
      await c.seen(/^tool .* (?:pending|in_progress)$/)
      await other.send('안녕')
      await other.idles(1)
      expect(other.lines.slice(-2)).toEqual(['message ok', 'idle end_turn'])
      await c.live.interrupt()
      expect(c.lines.at(-1)).toBe('idle cancelled')
      await c.send('다음')
      await c.idles(2)
      expect(c.lines.slice(-2)).toEqual(['message ok', 'idle end_turn'])
      await Promise.all([c.close(), other.close()])
    })
  }
)
