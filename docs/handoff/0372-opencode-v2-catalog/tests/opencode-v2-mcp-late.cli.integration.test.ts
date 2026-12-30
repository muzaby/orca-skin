// 0372 AT-01 — 답하지 않는 MCP가 질문을 붙들지 않는지 실제 CLI로 본다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { describe, expect, it, vi } from 'vitest'
import type { Conversation } from '../../src/agent/adapters/opencode/v2/conversation.testfixture'
import {
  catalogWorlds,
  settles,
  statusOf,
  toolsOf,
  versions
} from './opencode-v2-catalog.testfixture'
import { scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

/** 서버가 연결 중인 MCP를 두고 질문을 잡아 두는 시간. 이보다 빠르면 기다리지 않은 것이다. */
const HELD = 2_000
const timed = async (run: () => Promise<void>): Promise<number> => {
  const started = performance.now()
  await run()
  return performance.now() - started
}
const answered = async (c: Conversation, text: string, count: number): Promise<void> => {
  await c.send(text)
  await c.idles(count)
}

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 답하지 않는 MCP',
  (version) => {
    const world = catalogWorlds(version)

    it('답하지 않는 MCP가 있어도 첫 질문은 2초만 더 기다리고, 다음 질문은 기다리지 않는다', async () => {
      const at = await world()
      const silent = Object.fromEntries(
        ['s1', 's2', 's3'].map((name) => [name, at.mcp(name, { silent: true })])
      )
      at.global({ mcp: { ...silent, docs: at.mcp('docs') } })
      const cwd = await at.folder('프로젝트')
      const c = at.open(cwd)
      await c.send('하나')
      await c.idles(1)
      expect(toolsOf(at)).toContain('docs_ping')
      // 답한 뒤에도 연결 중이다. 실패할 때까지 기다린 것이 아니다.
      const { items } = await c.live.nativeResources!()
      expect(statusOf(items, 's1')).toBe('pending')
      expect(await timed(() => answered(c, '둘', 2))).toBeLessThan(HELD)
      await c.close()
    })

    it('늦게 실패한 MCP를 질문마다 다시 연결하지 않는다. 언급하면 다시 연결한다', async () => {
      const at = await world()
      at.global({ mcp: { stuck: { ...at.mcp('stuck', { silent: true }), timeout: 2_500 } } })
      const cwd = await at.folder('프로젝트')
      const lease = await at.compose(cwd)
      const c = at.open(cwd)
      await answered(c, '하나', 1)
      await settles(lease, 'stuck', 'failed')
      await lease.release()
      expect(await timed(() => answered(c, '둘', 2))).toBeLessThan(HELD)
      expect(at.starts('stuck')).toBe(1)
      await answered(c, '@stuck 셋', 3)
      expect(at.starts('stuck')).toBe(2)
      await c.close()
    })
  }
)
