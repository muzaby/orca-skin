// 0374 ST-01 — 하위 작업과 백그라운드 명령이 끝나거나 앱을 다시 켠 뒤에 보이는 것. 실제 CLI와 앱의 화면 코드로 본다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { app } from './opencode-v2-app.testfixture'
import {
  delegate,
  isChild,
  isResult,
  lastRole,
  shell,
  until,
  versions,
  worlds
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

const NAME = String(delegate.args.description)

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 백그라운드 일의 화면',
  (version) => {
    const world = worlds(version)

    it('도는 중에 앱을 끄고 다시 켜면 끝난 것으로 보이고 중단 버튼이 없다', async () => {
      const at = await world()
      const cwd = await at.folder('프로젝트')
      const screen = panel(cwd)
      const open = app(at, cwd, { window: screen.window })
      screen.connect(open)
      at.script = (chat) => {
        if (isChild(chat)) return { text: '하는 중', hold: new Promise(() => undefined) }
        return lastRole(chat) === 'tool' ? '맡겼습니다' : { tools: [delegate] }
      }
      const asked = open.ask('맡겨줘')
      await until(() => screen.row(NAME).includes('실행 중') && screen.idle(), '답변이 끝남')
      open.leave()
      await asked
      const next = panel(cwd)
      const again = app(at, cwd, { database: open.database, sessionId: open.sessionId })
      await next.show(again)
      expect(next.summary()).toContain('활성 0 · 완료 1')
      expect(next.row(NAME)).toContain('에이전트 중단됨')
      expect(next.card(NAME)).toContain('에이전트 중단됨')
      expect(next.stop(NAME)).toBe(false)
    })

    it('실패한 하위 작업은 실패로 보인다', async () => {
      const at = await world()
      const cwd = await at.folder('프로젝트')
      const screen = panel(cwd)
      const open = app(at, cwd, { window: screen.window })
      screen.connect(open)
      at.script = (chat) => {
        if (isChild(chat)) return { status: 400 }
        if (isResult(chat)) return '받았습니다'
        return lastRole(chat) === 'tool' ? '맡겼습니다' : { tools: [delegate] }
      }
      await open.ask('맡겨줘')
      expect(screen.row(NAME)).toContain('에이전트 실패')
      expect(screen.card(NAME)).toContain('에이전트 실패')
      expect(screen.stop(NAME)).toBe(false)
      open.leave()
    })

    it('백그라운드 명령은 끝날 때까지 도는 것으로 보이고, 카드에 그 명령의 출력이 보인다', async () => {
      const at = await world()
      const cwd = await at.folder('프로젝트')
      const gate = join(cwd, '문')
      writeFileSync(gate, '')
      const command = `node -e "console.log('FIRST');const t=setInterval(()=>{if(!require('fs').existsSync('문')){clearInterval(t);console.log('LAST')}},50)"`
      const screen = panel(cwd)
      const open = app(at, cwd, { window: screen.window })
      screen.connect(open)
      at.script = (chat) => {
        if (isResult(chat)) return '받았습니다'
        return lastRole(chat) === 'tool'
          ? '띄웠습니다'
          : { tools: [shell(command, { background: true, description: '지켜보기' })] }
      }
      const asked = open.ask('띄워줘')
      await until(() => screen.summary().includes('FIRST') && screen.idle(), '답변이 끝남')
      expect(screen.card('지켜보기')).toContain('실행 중')
      rmSync(gate)
      await asked
      expect(screen.summary()).not.toContain('FIRST')
      await until(() => /FIRST\s+LAST/.test(screen.card('지켜보기')), '마지막 출력')
      expect(screen.card('지켜보기')).not.toContain('실행 중')
      expect(screen.card('지켜보기')).not.toContain('running in the background')
      open.leave()
    })
  }
)
