// 0371 IT-02 — 앱의 종료와 지시문이 OpenCode 2.x 채널까지 닿는 길(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { afterEach, expect, it, vi } from 'vitest'
import type { Settings } from '../../../shared/ipc'
import { setHostEnvironment } from '../../../node/infra/host-environment'
import { installTestHostEnvironment } from '../../../node/infra/host-environment.testfixture'
import { AdapterRegistry } from '../../adapters/common/registry'
import { OpenCodeAdapter } from '../../adapters/opencode/v2/adapter'
import { converse, until } from '../../adapters/opencode/v2/conversation.testfixture'
import { FakeOpenCode } from '../../adapters/opencode/v2/fake-server.testfixture'
import { ExtensionBuilder } from '../../features/extensions/common/builder'
import { AgentBootstrap } from './bootstrap'

vi.mock('../../../node/infra/net/net-fetch', () => ({ netFetch: vi.fn() }))
afterEach(() => setHostEnvironment(null))

const project = { name: '센서 QA', instructions: '근거를 붙인다' }
const extensions = new ExtensionBuilder(
  { getProjectContextForSession: () => project, getProject: () => project } as never,
  () => [],
  () => ({ language: '한국어', accountInstructions: '간결하게' }) as Settings,
  '1.0.0'
)

it('앱 종료는 도는 답변을 멈추고 서버를 닫은 뒤에 끝난다', async () => {
  installTestHostEnvironment()
  const server = new FakeOpenCode()
  const adapter = new OpenCodeAdapter(server.servers, () => undefined)
  const host = new AgentBootstrap({ shell: {}, transport: {}, toShell: () => undefined } as never)
  Object.assign(host, { registry: new AdapterRegistry([adapter], 'opencode') })
  const c = converse(
    adapter.sendMessage({
      sessionId: null,
      text: '',
      cwd: '/work',
      extensions: await extensions.build('s1', null, { agentInstructions: '작업 지침' }),
      openOnly: true
    }),
    () => 'allow_once'
  )
  server.reply = (run) => run.until(new Promise(() => undefined))
  await c.send('질문')
  // 모든 대화에 같은 지시문은 서버 설정에, 대화마다 다른 것은 대화에 넣는다
  const shared = String(server.acquired[0].instructions)
  const own = String([...server.session().entries.values()])
  for (const text of ['# Orcinus orca', '# Tools', '한국어', '간결하게']) {
    expect(shared).toContain(text)
    expect(own).not.toContain(text)
  }
  for (const text of ['작업 지침', project.name, project.instructions]) {
    expect(shared).not.toContain(text)
    expect(own).toContain(text)
  }

  const closing = Promise.withResolvers<void>()
  server.before = (name) => (name === 'servers.close' ? closing.promise : undefined)
  let done = false
  const shutdown = host.shutdown().then(() => (done = true))
  await until(() => server.calls.includes('servers.close'))
  expect(server.session().running).toBeUndefined()
  expect(server.session().entries.size).toBe(0)
  expect(done).toBe(false)
  closing.resolve()
  await shutdown
})
