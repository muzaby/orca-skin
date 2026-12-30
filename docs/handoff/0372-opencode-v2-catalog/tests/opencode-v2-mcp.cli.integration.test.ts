// 0372 AT-01 — OpenCode 2.x의 MCP 연결을 실제 CLI로 본다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { describe, expect, it, vi } from 'vitest'
import {
  catalogWorlds,
  lastRole,
  lastText,
  pause,
  settles,
  soon,
  statusOf,
  toolsOf,
  until,
  using,
  versions
} from './opencode-v2-catalog.testfixture'
import { scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s MCP',
  (version) => {
    const world = catalogWorlds(version)

    it('열어 보기만 하면 연결하지 않고, 입력하려 하면 연결을 시작한다', async () => {
      const at = await world()
      at.global({ mcp: { docs: at.mcp('docs'), off: { ...at.mcp('off'), enabled: false } } })
      const cwd = await at.folder('프로젝트', { 'opencode.json': { mcp: { own: at.mcp('own') } } })
      const lease = await at.compose(cwd)
      await Promise.all([
        lease.read('agents', soon()),
        lease.read('models', soon()),
        lease.read('plugins', soon())
      ])
      expect(await lease.read('mcp', soon())).toEqual([])
      await pause(500)
      expect(at.starts()).toBe(0)
      lease.activate!()
      await settles(lease, 'docs', 'connected')
      await settles(lease, 'own', 'connected')
      const items = await lease.read('mcp', soon())
      expect(items).toMatchObject([
        { id: 'docs', kind: 'mcp', enabled: true, canToggle: false },
        { id: 'off', status: 'disabled', enabled: false },
        { id: 'own', status: 'connected' }
      ])
      expect([at.starts('docs'), at.starts('own'), at.starts('off')]).toEqual([1, 1, 0])
      await lease.release()
    })

    it('언급한 MCP는 연결되거나 실패할 때까지 기다린다', async () => {
      const at = await world()
      at.global({
        mcp: { slow: at.mcp('slow', { delay: 3_500 }), stuck: at.mcp('stuck', { silent: true }) }
      })
      const cwd = await at.folder('프로젝트')
      const c = at.open(cwd)
      await c.send('@slow 찾아줘')
      await c.idles(1)
      expect(toolsOf(at)).toContain('slow_ping')
      const waiting = c.send('@stuck 찾아줘')
      waiting.catch(() => undefined)
      await pause(3_000)
      expect(at.chats).toHaveLength(1)
      await c.live.acp.cancel({ sessionId: c.sessionId })
      await expect(waiting).rejects.toBeDefined()
      expect(at.chats).toHaveLength(1)
      await c.close()
    })

    it('앱에서 끈 MCP는 보이지 않고, 켜면 다음 질문부터 보인다', async () => {
      const at = await world()
      at.global({ mcp: { docs: at.mcp('docs'), notes: at.mcp('notes') } })
      at.choices = { 'mcp:docs': false }
      const cwd = await at.folder('프로젝트')
      const c = at.open(cwd)
      await c.send('하나')
      await c.idles(1)
      expect(toolsOf(at)).toContain('notes_ping')
      expect(toolsOf(at)).not.toContain('docs_ping')
      expect(at.starts('docs')).toBe(0)
      at.choices = { 'mcp:docs': true, 'mcp:notes': false }
      await at.adapter.reconcileConnections!()
      await c.send('둘')
      await c.idles(2)
      expect(toolsOf(at)).toContain('docs_ping')
      expect(toolsOf(at)).not.toContain('notes_ping')
      const { items } = await c.live.nativeResources!()
      expect(statusOf(items, 'docs')).toBe('connected')
      expect(statusOf(items, 'notes')).toBe('disabled')
      await c.close()
    })

    it('답변하는 동안에는 끈 것을 해제하지 않고 끝난 뒤에 해제한다', async () => {
      const at = await world()
      at.global({ mcp: { docs: at.mcp('docs') } })
      const cwd = await at.folder('프로젝트')
      const c = at.open(cwd)
      const hold = Promise.withResolvers<void>()
      at.script = (chat) => {
        if (lastRole(chat) === 'tool') return 'done'
        return { text: '잠깐', hold: hold.promise, tools: [{ name: 'docs_ping', args: {} }] }
      }
      await c.send('해줘')
      await until(() => at.chats.length === 1, '모델이 답하는 중')
      at.choices = { 'mcp:docs': false }
      await at.adapter.reconcileConnections!()
      expect(await c.live.nativeResources!()).toMatchObject({ configurationPending: true })
      hold.resolve()
      await c.idles(1)
      expect(lastText(at.chats.at(-1)!)).toContain('PONG docs')
      await at.adapter.reconcileConnections!()
      const { items, configurationPending } = await c.live.nativeResources!()
      expect(statusOf(items, 'docs')).toBe('disabled')
      expect(configurationPending).toBe(false)
      await c.close()
    })

    it('설정 파일을 고치면 답변 중이어도 바로 적용한다', async () => {
      const at = await world()
      const cwd = await at.folder('프로젝트', {
        'opencode.json': { mcp: { docs: at.mcp('docs', { mark: 'BEFORE' }) } }
      })
      const c = at.open(cwd)
      const hold = Promise.withResolvers<void>()
      at.script = (chat) => {
        if (lastRole(chat) === 'tool') return 'done'
        return { text: '잠깐', hold: hold.promise, tools: [{ name: 'docs_ping', args: {} }] }
      }
      await c.send('해줘')
      await until(() => at.chats.length === 1, '모델이 답하는 중')
      await at.folder('프로젝트', {
        'opencode.json': { mcp: { docs: at.mcp('docs', { mark: 'AFTER' }) } }
      })
      await until(() => at.starts('docs') === 2, '새 정의로 다시 연결')
      await pause(200)
      hold.resolve()
      await c.idles(1)
      expect(lastText(at.chats.at(-1)!)).toContain('PONG AFTER')
      await c.close()
    })

    it('권한에서 금지한 MCP는 묻지도 보이지도 않는다', async () => {
      const at = await world()
      at.global({ mcp: { docs: at.mcp('docs'), notes: at.mcp('notes') } })
      const cwd = await at.folder('프로젝트', {
        'opencode.json': { permission: { 'docs_*': 'deny' } }
      })
      const c = at.open(cwd)
      at.script = using([{ name: 'docs_ping', args: {} }])
      await c.send('해줘')
      await c.idles(1)
      expect(toolsOf(at)).toContain('notes_ping')
      expect(toolsOf(at)).not.toContain('docs_ping')
      expect(c.asked).toEqual([])
      expect(at.calls('docs')).toBe(0)
      at.script = using([{ name: 'notes_ping', args: {} }])
      await c.send('해줘')
      await c.idles(2)
      expect(c.asked).toHaveLength(1)
      expect(at.calls('notes')).toBe(1)
      await c.close()
    })
  }
)
