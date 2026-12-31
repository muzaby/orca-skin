// 0377 — 설치본과 같은 번들로 띄운 앱(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
// 셸이 하듯이 두 호스트를 띄워 잇고, 창이 하는 일을 시험이 한다. 하네스는 실제 CLI이고 모델은 가짜 끝점이다.
// 데이터 호스트가 SQLite를 열므로 better-sqlite3가 Node용이어야 한다(`node scripts/ensure-sqlite-abi.mjs node`).
import { execFile } from 'node:child_process'
import { rmSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { promisify } from 'node:util'
import { afterAll, afterEach, beforeAll, expect } from 'vitest'
import { CHANNEL_OWNER } from '../../src/shared/channel-owner'
import type { HistoryPageReply } from '../../src/shared/history-page'
import {
  CHANNELS,
  type ApprovalResolution,
  type HarnessAvailability,
  type LoadedMessage,
  type PermissionAction
} from '../../src/shared/ipc'
import type { SessionEvent } from '../../src/shared/session-events'
import { bootPair, type HostPair } from '../smoke-host-pair.mjs'
import { scaleMs } from '../test-time.mjs'
import { visible } from './opencode-v2-app.testfixture'
import { catalogWorld, type CatalogWorld } from './opencode-v2-catalog.testfixture'
import { CLIS } from './opencode-v2-channel.testfixture'
import { chatWindow } from './opencode-v2-window.testfixture'

const OUT = resolve('node_modules', '.cache', 'orcinus-orca', `opencode-v2-hosts-${process.pid}`)
/** 설치본과 같은 설정으로 셸과 두 호스트의 번들만 만든다. */
const BUILD = `
import { resolveConfig } from 'electron-vite'
import { build } from 'vite'
const inline = { build: { outDir: process.argv[1] }, logLevel: 'error' }
build((await resolveConfig(inline, 'build', 'production')).config.main)`

type Name = keyof typeof CHANNELS
type Decide = (action: PermissionAction) => ApprovalResolution
export interface RunningApp {
  at: CatalogWorld
  cwd: string
  /** 켜면서 OpenCode를 확인한 결과 */
  availability: HarnessAvailability
  /** 화면에 보인 승인 요청 */
  asked: PermissionAction[]
  decide: Decide
  /** 창에 온 것. 껐다 켜면 비운다. */
  events<T extends SessionEvent['type']>(type: T): SessionEvent<T>[]
  /** 처음 보낸 질문이 만든 대화 */
  readonly sessionId?: string
  call<T = void>(name: Name, payload?: unknown): Promise<T>
  /** 질문한다. 답변이 끝나면 풀린다. 답변 중에 보낸 것은 맡아 두므로 바로 풀린다. */
  ask(text: string): Promise<void>
  /** 지금 창에 보이는 대화 */
  shown(): LoadedMessage[]
  /** 다시 열면 보이는 대화 */
  reopened(): Promise<LoadedMessage[]>
  quit(): Promise<void>
  start(): Promise<void>
}

let built: Promise<unknown> | undefined
afterAll(() => rmSync(OUT, { recursive: true, force: true }))

/** 시험마다 새 홈 폴더로 앱을 켜고, 끝나면 모두 치운다. */
export function apps(version: string): () => Promise<RunningApp> {
  const made: (() => Promise<void>)[] = []
  beforeAll(async () => {
    const env = { ...process.env, NODE_ENV: 'production' }
    const args = ['--input-type=module', '-e', BUILD, OUT]
    built ??= promisify(execFile)(process.execPath, args, { env, timeout: scaleMs(60_000) })
    await built
  }, scaleMs(60_000))
  afterEach(async () => {
    for (const dispose of made.splice(0).reverse()) await dispose()
  })
  return async () => {
    const at = await catalogWorld(version)
    const cwd = await at.folder('프로젝트')
    const { env, providerSettings } = at.request(cwd)
    const outside = { ...process.env }
    Object.assign(process.env, env)
    const config = relative(at.root, join(at.home, '.config', 'orcinus-orca'))
    await at.folder('.', {
      [join(config, 'sources/settings/opencode/mock/settings.json')]: providerSettings!.settings!,
      'app/orcinus-orca-settings.json': {
        harnesses: { opencode: { executablePath: CLIS[version], autoApprovePermissions: false } }
      }
    })

    let pair: HostPair | undefined
    let conversation: string | undefined
    let opened = 0
    let answered = 0
    const app: RunningApp = {
      at,
      cwd,
      availability: undefined as never,
      get sessionId() {
        return (conversation ??= app.events('session.info')[0]?.sessionId)
      },
      asked: [],
      decide: () => ({ behavior: 'allow' }),
      events: (type) =>
        ((pair?.received ?? []) as SessionEvent[]).filter(
          (event) => event.type === type
        ) as never[],
      call: (name, payload) =>
        pair!.invoke(CHANNEL_OWNER[name] as 'agent' | 'data', CHANNELS[name], payload) as never,
      ask: (text) =>
        app.call('chatSend', {
          sessionId: app.sessionId ?? null,
          backend: 'opencode',
          agentKind: 'code',
          cwd,
          projectId: null,
          text,
          providerKey: 'opencode-mock',
          modelFamily: 'mock/m1',
          clientKey: 'window',
          clientRequestId: text
        }),
      shown: () => {
        const window = chatWindow(cwd)
        window.enter(app.sessionId!)
        for (const event of (pair?.received ?? []) as SessionEvent[]) window.event(event)
        return window.session()!.messages as LoadedMessage[]
      },
      reopened: async () => {
        const id = ++opened
        const reply = await app.call<HistoryPageReply>('sessionHistoryPage', {
          kind: 'latest',
          sessionId: app.sessionId,
          requestId: id,
          openGeneration: id
        })
        if (reply.status !== 'ok') throw new Error(`대화를 읽지 못함: ${reply.status}`)
        return reply.session.messages
      },
      quit: async () => {
        // 다시 켜면 받은 것이 비므로 대화의 이름을 먼저 읽어 둔다.
        void app.sessionId
        const closing = pair
        pair = undefined
        await closing?.close()
      },
      start: async () => {
        answered = 0
        pair = await bootPair(join(OUT, 'main'), at.root)
        app.availability = await app.call('harnessRecheck', { backend: 'opencode' })
      }
    }
    /** 화면의 승인 카드에 답한다. */
    const cards = setInterval(() => {
      const requests = app.events('session.permission').filter(({ oo }) => oo?.action)
      for (const { oo } of requests.slice(answered)) {
        answered++
        app.asked.push(oo!.action!)
        const resolution = app.decide(oo!.action!)
        void app.call('permissionRespond', { approvalId: oo!.approvalId, resolution })
      }
    }, 10)
    made.push(async () => {
      await app.quit()
      clearInterval(cards)
      for (const name of Object.keys(env!)) delete process.env[name]
      Object.assign(process.env, outside)
      await at.dispose()
    })
    await app.start()
    return app
  }
}

/** 대화를 한 메시지에 한 줄로 */
export const lines = (messages: LoadedMessage[]): string[] =>
  messages.map(({ role, parts }) =>
    [role, ...parts.map((part) => ('text' in part ? part.text : part.type))].join(' ')
  )
/** 답변의 글이 보이기 시작했다. */
export const writing = (app: RunningApp): boolean =>
  app.events('session.message').some(({ acp }) => acp?.sessionUpdate === 'agent_message_chunk')
/** 다시 열어도 지금 창에 보이는 그대로다. 그 대화를 줄로 준다. */
export async function conversation(app: RunningApp): Promise<string[]> {
  const again = await app.reopened()
  expect(visible(app.shown())).toEqual(visible(again))
  return lines(again)
}
