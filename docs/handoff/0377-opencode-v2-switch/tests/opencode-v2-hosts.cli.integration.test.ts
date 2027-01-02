// 0377 AT-01 — 설치본과 같은 번들을 켜고 실제 CLI로 쓴다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { SessionListItem } from '../../src/shared/ipc'
import { scaledBudget } from '../test-time.mjs'
import { lastRole, shell, touch, using, versions } from './opencode-v2-channel.testfixture'
import { apps, conversation } from './opencode-v2-hosts.testfixture'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s로 켠 앱',
  (version) => {
    const open = apps(version)

    it('승인한 명령만 실행하고, 대화가 목록과 다시 열기에 남는다', async () => {
      const app = await open()
      expect(app.availability).toEqual({ id: 'opencode', installed: true, usable: true, version })
      const made = (name: string): string => join(app.at.root, name)
      app.at.script = using([shell(touch(made('allowed')))], '만들었다')
      await app.ask('하나')
      app.decide = () => ({ behavior: 'deny' })
      app.at.script = using([shell(touch(made('denied')))])
      await app.ask('둘')
      expect(app.asked).toMatchObject([{ kind: 'tool_approval' }, { kind: 'tool_approval' }])
      expect([existsSync(made('allowed')), existsSync(made('denied'))]).toEqual([true, false])
      expect(await conversation(app)).toEqual([
        'user 하나',
        'assistant tool_call tool_result 만들었다',
        'user 둘',
        'assistant tool_call tool_result'
      ])
      expect(await app.call<SessionListItem[]>('sessionList')).toMatchObject([
        { id: app.sessionId, backend: 'opencode', cwd: app.cwd }
      ])
    })

    it('앱에 더한 MCP를 그 대화의 다음 질문부터 쓴다', async () => {
      const app = await open()
      await app.ask('하나')
      const [command, ...args] = app.at.mcp('notes').command
      await app.call('mcpAdd', { name: 'notes', transport: 'stdio', command, args })
      app.at.script = (chat) => {
        const tool = chat.tools.find(({ function: { name } }) => name.endsWith('_ping'))
        if (lastRole(chat) === 'tool' || !tool) return '끝'
        return { tools: [{ name: tool.function.name, args: {} }] }
      }
      await app.ask('둘')
      expect(app.at.calls('notes')).toBe(1)
      expect(await conversation(app)).toHaveLength(4)
    })
  }
)
