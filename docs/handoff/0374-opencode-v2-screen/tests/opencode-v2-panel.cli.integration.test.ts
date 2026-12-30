// 0374 AT-04 — 도는 하위 작업을 대화와 오른쪽 패널에서 보고 하나씩 멈춘다. 실제 CLI와 앱의 화면 코드로 본다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { describe, expect, it, vi } from 'vitest'
import { app } from './opencode-v2-app.testfixture'
import {
  delegate,
  isChild,
  isResult,
  lastRole,
  until,
  versions,
  worlds,
  type Chat,
  type World
} from './opencode-v2-channel.testfixture'
import { panel } from './opencode-v2-panel.testfixture'
import { scaledBudget } from '../test-time.mjs'

vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../../src/renderer/src/shared/ui/renderHarness.testfixture')).fakeHooks
}))
vi.mock('zustand', async (original) => {
  const { createFakeZustand } =
    await import('../../src/renderer/src/features/chat/components/transcript/viewportTestBridge.testfixture')
  return createFakeZustand(original)
})
vi.mock('zustand/react/shallow', () => ({
  useShallow: <T, U>(select: (state: T) => U) => select
}))
vi.mock('../../src/renderer/src/shared/i18n', async (original) => {
  const source = await original<typeof import('../../src/renderer/src/shared/i18n')>()
  return { ...source, useI18n: () => ({ tr: source.i18n.t.bind(source.i18n), locale: 'ko' }) }
})
vi.mock('../../src/node/infra/ipc/send', () => ({ sendChatEvent: () => undefined }))
vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

const task = (name: string): typeof delegate => ({
  ...delegate,
  args: { ...delegate.args, description: name, prompt: name }
})
/** 하위 작업을 맡기고 바로 답을 끝내는 모델. 하위 작업은 `finish`를 부를 때까지 돈다. */
function handOver(at: World, names: string[]): { finish(name: string): void } {
  const ends = new Map<string, () => void>()
  const holds = new Map(
    names.map((name) => [name, new Promise<void>((done) => ends.set(name, done))])
  )
  const of = (chat: Chat): string => {
    const text = JSON.stringify(chat.messages)
    return names.find((name) => text.includes(name))!
  }
  at.script = (chat) => {
    if (isChild(chat)) return { text: `${of(chat)}의 답`, hold: holds.get(of(chat)) }
    if (isResult(chat)) return '받았습니다'
    return lastRole(chat) === 'tool' ? '맡겼습니다' : { tools: names.map(task) }
  }
  return { finish: (name) => ends.get(name)!() }
}

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 하위 작업의 화면',
  (version) => {
    const world = worlds(version)

    it('답변이 끝나도 도는 것으로 보이고, 고른 하나만 멈춘다', async () => {
      const at = await world()
      const cwd = await at.folder('프로젝트')
      const screen = panel(cwd)
      const open = app(at, cwd, { window: screen.window })
      screen.connect(open)
      const work = handOver(at, ['첫째', '둘째'])
      const asked = open.ask('둘로 나눠줘')
      await until(() => screen.row('둘째').includes('실행 중') && screen.idle(), '답변이 끝남')
      expect(screen.summary()).toContain('활성 2 · 완료 0')
      expect(screen.row('첫째')).toContain('에이전트 실행 중')
      expect(screen.card('첫째')).toContain('실행 중')
      expect(screen.stop('첫째')).toBe(true)
      await until(() => screen.row('첫째').includes('에이전트 중단됨'), '첫째가 멈춤')
      expect(screen.summary()).toContain('활성 1 · 완료 1')
      expect(screen.stop('첫째')).toBe(false)
      expect(screen.row('둘째')).toContain('에이전트 실행 중')
      work.finish('둘째')
      await asked
      expect(screen.row('둘째')).toContain('에이전트 완료')
      expect(screen.row('첫째')).toContain('에이전트 중단됨')
      expect(screen.stop('둘째')).toBe(false)
      expect(screen.alerts()).toEqual([])
      expect(open.failures).toEqual([])
      open.leave()
    })

    it('멈추지 못하면 실패를 알리고, 다시 눌러 멈출 수 있다', async () => {
      const at = await world()
      const cwd = await at.folder('프로젝트')
      const screen = panel(cwd)
      const open = app(at, cwd, { window: screen.window })
      screen.connect(open)
      handOver(at, ['첫째'])
      const asked = open.ask('맡겨줘')
      await until(() => screen.row('첫째').includes('실행 중') && screen.idle(), '답변이 끝남')
      at.redirect = (url) => (url.includes('/interrupt') ? 'http://127.0.0.1:9/' : url)
      expect(screen.stop('첫째')).toBe(true)
      await until(() => screen.alerts().length, '알림')
      expect(screen.alerts()[0]).toContain('중단 요청 실패')
      expect(screen.summary()).toContain('활성 1 · 완료 0')
      at.redirect = (url) => url
      expect(screen.stop('첫째')).toBe(true)
      await until(() => screen.row('첫째').includes('에이전트 중단됨'), '첫째가 멈춤')
      expect(screen.alerts()).toEqual([])
      await asked
      open.leave()
    })
  }
)
