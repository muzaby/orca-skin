// 0377 AT-03 — 1.x에서 모두 허용했던 대화도 지금의 승인과 금지를 따른다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// `opencode-1x-conversation.json`의 대화에는 모든 도구를 허용한 규칙이 저장돼 있다.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { PermissionAction } from '../../src/shared/ipc'
import { scaledBudget } from '../test-time.mjs'
import { oldApp, oldStore } from './opencode-1x.testfixture'
import { app } from './opencode-v2-app.testfixture'
import { shell, touch, using, versions, worlds } from './opencode-v2-channel.testfixture'

vi.mock('../../src/node/infra/ipc/send', () => ({ sendChatEvent: () => undefined }))
vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s에서 잇는 1.x 대화의 권한',
  (version) => {
    const world = worlds(version)

    it('승인받아야 할 것은 묻고, 금지한 것은 묻지 않고 거절하고, 켠 도구만 보인다', async () => {
      const at = await world()
      const cwd = await at.folder('project', {
        'opencode.json': { permission: { bash: { '*금지*': 'deny' }, grep: 'deny' } }
      })
      const old = await oldStore(at, cwd)
      const asked: PermissionAction[] = []
      const opened = app(at, cwd, {
        database: await oldApp(old, cwd, old.archive),
        sessionId: old.id,
        decide: (action) => {
          asked.push(action)
          return { behavior: 'allow' }
        }
      })
      const run = async (name: string): Promise<boolean> => {
        at.script = using([shell(touch(join(at.root, name)))])
        await opened.ask(name)
        return existsSync(join(at.root, name))
      }
      expect(await run('금지한 것')).toBe(false)
      expect(asked).toEqual([])
      expect(await run('묻는 것')).toBe(true)
      expect(asked).toHaveLength(1)
      expect([opened.sessionId, opened.failures]).toEqual([old.id, []])
      // 2.7.0부터는 코드 실행이 `webfetch`를 대신한다(0375). 금지한 `grep`은 보이지 않는다
      const web = Number(version.split('.')[1]) >= 7 ? 'execute' : 'webfetch'
      expect(
        at.chats
          .at(-1)!
          .tools.map(({ function: { name } }) => name)
          .sort()
      ).toEqual(
        `edit glob question read shell skill subagent todowrite write ${web}`.split(' ').sort()
      )
    })
  }
)
