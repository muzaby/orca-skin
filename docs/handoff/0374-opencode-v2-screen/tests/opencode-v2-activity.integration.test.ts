// 0374 IT-02 — 어댑터가 알린 백그라운드 사실이 패널과 카드의 상태로 이어진다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { describe, expect, it, vi } from 'vitest'
import { until } from '../../src/agent/adapters/opencode/v2/fake-server.testfixture'
import { openCodeActivity } from '../../src/renderer/src/features/chat/harnesses/opencode/activity'
import { withOpenCodeActivity } from '../../src/renderer/src/features/chat/harnesses/opencode/rightpanel/model'
import { describeTool } from '../../src/renderer/src/features/chat/harnesses/opencode/toolPresentation'
import { partsToolCalls } from '../../src/renderer/src/features/chat/lib/parts'
import { sessionPanelModel } from '../../src/renderer/src/features/chat/lib/transcriptIndex.legacy.testfixture'
import { fakeApp, type FakeApp } from './opencode-v2-fake-app.testfixture'

vi.mock('../../src/node/infra/ipc/send', () => ({ sendChatEvent: () => undefined }))

interface Opened extends FakeApp {
  /** 하위 작업을 끝낸다. 오류를 주면 실패한다. */
  end(name: string, error?: unknown): void
  /** 패널의 하위 작업마다 `이름 상태 모델`. 멈출 수 있으면 끝에 `*`가 붙는다. */
  agents(): string[]
  /** 대화의 카드마다 */
  cards(): { outcome: string; output: string }[]
}
/** `맡겨`에는 하위 작업 둘을, `돌려`에는 백그라운드 명령을 띄우고 바로 답을 끝낸다. */
async function open(text: '맡겨' | '돌려'): Promise<Opened & { asked: Promise<void> }> {
  const app = fakeApp('/work')
  const { server, window, opened } = app
  const ends = new Map<string, (error?: unknown) => void>()
  server.reply = async (run) => {
    const [asked] = run.texts
    if (asked === '맡겨') for (const child of ['첫째', '둘째']) run.delegate(child)
    if (asked === '돌려') {
      run.background('sh1')
      ends.set('sh1', () => undefined)
    }
    if (asked === '첫째' || asked === '둘째')
      await run.until(
        new Promise<void>((done, fail) =>
          ends.set(asked, (error) => (error ? fail(error) : done()))
        )
      )
    run.text('답')
  }
  const calls = (): ReturnType<typeof partsToolCalls> =>
    partsToolCalls(window.session()!.messages.flatMap(({ parts }) => parts))
  const at = {
    ...app,
    asked: opened.ask(text),
    end: (name: string, error?: unknown) => ends.get(name)!(error),
    agents: () => {
      const state = window.tasks()
      const { agents } = withOpenCodeActivity(
        sessionPanelModel(window.session()!.messages, state),
        state
      )
      return agents.map(({ description, status, model, activity }) =>
        [description, status, model, activity?.stoppable ? '*' : ''].filter(Boolean).join(' ')
      )
    },
    cards: () =>
      calls().map((call) => {
        const activity = openCodeActivity(call.toolUseId, window.tasks())
        const { outcome, output } = describeTool(call, activity)
        return { outcome, output }
      })
  }
  const idle = (): boolean => window.session()?.inflight === false
  await until(() => idle() && calls().length && ends.size === calls().length, '답변이 끝남')
  // 하위 작업의 모델은 그 답변이 시작될 때 안다
  await until(() => at.agents().every((row) => row.includes(' m1')), '하위 작업이 답을 시작함')
  return at
}
/** 끝난 명령의 출력을 서버가 대화에 넣는다. */
const printed = ({ server }: Opened, output: string): void =>
  server.synthetic(
    server.session().id,
    `<background-result kind="shell" id="sh1" state="completed" command="sh1">\n${output}\n</background-result>`,
    { shellID: 'sh1', state: 'completed' }
  )

describe('하위 작업', () => {
  it('답변이 끝나도 돌고, 끝난 것과 실패한 것을 저마다 보인다', async () => {
    const at = await open('맡겨')
    expect(at.agents()).toEqual(['첫째 running m1 *', '둘째 running m1 *'])
    expect(at.cards()).toEqual(Array(2).fill({ outcome: 'running', output: '' }))
    at.end('첫째')
    await until(() => at.agents()[0] === '첫째 completed m1', '첫째가 끝남')
    expect(at.agents()[1]).toBe('둘째 running m1 *')
    at.end('둘째', { type: 'provider', message: 'secret' })
    await at.asked
    expect(at.agents()).toEqual(['첫째 completed m1', '둘째 failed m1'])
    expect(at.cards().map(({ outcome }) => outcome)).toEqual(['completed', 'failed'])
    at.opened.leave()
  })

  it('서버가 갑자기 끝나면 도는 것으로 남지 않고, 멈출 수도 없다', async () => {
    const at = await open('맡겨')
    at.server.crash()
    await at.asked
    expect(at.agents()).toEqual(['첫째 aborted m1', '둘째 aborted m1'])
    expect(at.cards()).toEqual(Array(2).fill({ outcome: 'aborted', output: '' }))
  })

  it('이벤트가 끊긴 사이에 끝난 것도 다시 이으면 끝난 것으로 보인다', async () => {
    const at = await open('맡겨')
    at.server.disconnect()
    at.end('첫째')
    await until(() => at.server.jobs.length === 1, '첫째가 끝남')
    expect(at.agents()[0]).toBe('첫째 running m1 *')
    at.server.reconnect()
    await until(() => at.agents()[0] === '첫째 completed m1', '다시 이음')
    expect(at.agents()[1]).toBe('둘째 running m1 *')
    at.end('둘째')
    await at.asked
    at.opened.leave()
  })
})

describe('백그라운드 명령', () => {
  it('끝날 때까지 돌고, 끝나면 그 명령의 출력을 보인다', async () => {
    const at = await open('돌려')
    expect(at.cards()).toEqual([{ outcome: 'running', output: '' }])
    printed(at, 'LAST\n\nExit code: 3')
    at.server.job({ ...at.server.jobs[0], status: 'completed' })
    await at.asked
    expect(at.cards()).toEqual([{ outcome: 'completed', output: 'LAST\n\nExit code: 3' }])
    at.opened.leave()
  })
})
