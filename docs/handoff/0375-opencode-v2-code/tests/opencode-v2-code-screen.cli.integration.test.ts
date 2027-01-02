// 0375 AT-03 — 코드가 부른 것이 대화와 "소스"에 보인다. 실제 CLI와 앱의 화면 코드로 본다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { describe, expect, it, vi } from 'vitest'
import { fromLoadedMessage } from '../../src/renderer/src/features/chat/reducer/chatReducer'
import { scaledBudget } from '../test-time.mjs'
import { app } from './opencode-v2-app.testfixture'
import { lastRole, until, using, versions, worlds } from './opencode-v2-channel.testfixture'
import { allowed, code, site } from './opencode-v2-code.testfixture'
import { draw, type Card } from './opencode-v2-screen.testfixture'
import { chatWindow } from './opencode-v2-window.testfixture'

vi.mock('../../src/node/infra/ipc/send', () => ({ sendChatEvent: () => undefined }))
vi.mock('@tanstack/react-virtual', async (original) => {
  const module = await original<typeof import('@tanstack/react-virtual')>()
  const initialRect = { width: 1200, height: 100_000 }
  return {
    ...module,
    useVirtualizer: (options: Parameters<typeof module.useVirtualizer>[0]) =>
      module.useVirtualizer({ ...options, initialRect })
  }
})
vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

/** 그 글들이 적은 차례대로 보인다. */
const inOrder = (text: string, parts: string[]): boolean => {
  let from = 0
  return parts.every((part) => {
    const at = text.indexOf(part, from)
    from = at + part.length
    return at >= 0
  })
}

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 코드 실행의 화면',
  (version) => {
    const world = worlds(version)

    it('부른 것 · 코드 · 결과가 카드에, 읽은 페이지가 소스에 보인다. 저장한 뒤에도, 다시 열어도 같다', async () => {
      const at = await world()
      at.autoApprove = true
      const { url } = await site()
      const files = allowed(['webfetch', '*/secret'])
      const cwd = await at.folder('프로젝트', files)
      const programs = [
        `await fetch('${url}/a')
await fetch('${url}/secret').catch(() => undefined)
return 'READ'`,
        `await fetch('${url}/b', { method: 'POST' })
throw new Error('BROKEN')`
      ]
      at.script = (chat) => {
        const step = chat.messages.filter(({ role }) => role === 'tool').length
        return lastRole(chat) === 'tool' && step === programs.length
          ? 'done'
          : { tools: [code(programs[step])] }
      }
      const live = chatWindow(cwd)
      const opened = app(at, cwd, { window: live })
      await opened.ask('읽어줘')
      expect(opened.failures).toEqual([])
      const seen = (): ReturnType<typeof draw> =>
        draw(opened.shown().map(fromLoadedMessage), opened.tasks())
      const views = [draw(live.session()!.messages, opened.tasks()), seen()]
      opened.leave()
      expect(await opened.reopen()).toBe('ready')
      views.push(seen())

      for (const { cards, panel } of views) {
        const [read, broken] = cards
        expect(cards).toHaveLength(2)
        expect(read).toMatchObject({ kind: 'code', outcome: 'completed' })
        expect(read.head).toContain(`${url}/a`)
        const lines = [`✓ fetch GET ${url}/a`, `✗ fetch GET ${url}/secret`, programs[0], 'READ']
        expect(inOrder(read.body, lines)).toBe(true)
        expect(broken).toMatchObject({ kind: 'code', outcome: 'failed' })
        const failed = [`✓ fetch POST ${url}/b`, programs[1], 'Error: BROKEN']
        expect(inOrder(broken.body, failed)).toBe(true)
        expect(panel[0]).toContain('소스 127.0.0.1/a 127.0.0.1/b ')
      }
      expect(views[1].cards).toEqual(views[0].cards)
      expect(views[2].cards).toEqual(views[0].cards)
    })

    it.each(['거부한', '멈춘'])('%s 코드도 부른 것과 함께 남는다', async (how) => {
      const at = await world()
      const denied = how === '거부한'
      at.autoApprove = !denied
      const { url, hits } = await site()
      const cwd = await at.folder('프로젝트', allowed())
      at.script = using([code(`for (let i = 0; ; i++) await fetch('${url}/' + i)`)])
      const live = chatWindow(cwd)
      const opened = app(at, cwd, { window: live, decide: () => ({ behavior: 'deny' }) })
      const asked = opened.ask('해줘')
      if (!denied) {
        await until(() => hits.length > 1, '접속을 되풀이함')
        opened.stop()
      }
      await asked
      const seen = (): Card[] => draw(opened.shown().map(fromLoadedMessage), opened.tasks()).cards
      const views = [draw(live.session()!.messages, opened.tasks()).cards, seen()]
      opened.leave()
      expect(await opened.reopen()).toBe('ready')
      views.push(seen())
      const [[{ outcome, head, body }]] = views
      expect(outcome).toBe('failed')
      expect(head).toContain(`fetch GET ${url}/0`)
      expect(inOrder(body, [`${denied ? '✗' : '✓'} fetch GET ${url}/0`, 'for (let i'])).toBe(true)
      expect(views).toEqual(Array(3).fill(views[0]))
    })
  }
)
