// 0373 AT-01 — OpenCode 1.x에서 나눈 대화를 2.x에서 잇는다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { describe, expect, it, vi } from 'vitest'
import type { LoadedMessage } from '../../src/shared/ipc'
import { scaledBudget } from '../test-time.mjs'
import { oldApp, oldStore } from './opencode-1x.testfixture'
import { app, visible } from './opencode-v2-app.testfixture'
import { versions, worlds } from './opencode-v2-channel.testfixture'

vi.mock('../../src/node/infra/ipc/send', () => ({ sendChatEvent: () => undefined }))
vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

/** 누가 언제 무엇을 썼는지. 요약의 경계선이 어느 메시지에 붙었는지는 견주지 않는다. */
const lines = (messages: LoadedMessage[]): unknown[] =>
  messages.flatMap(({ role, createdAt, parts }) =>
    parts.map((part) => (part.type === 'compact_boundary' ? { part } : { role, createdAt, part }))
  )
const texts = (messages: LoadedMessage[]): string[] =>
  messages.flatMap(({ parts }) => parts.map((part) => (part.type === 'text' ? part.text : '')))

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s에서 여는 1.x 대화',
  (version) => {
    const world = worlds(version)

    it('앱이 보관한 대화는 그대로 보이고, 같은 대화에 이어 쓰고, 앱을 다시 켜도 이어진다', async () => {
      const at = await world()
      const cwd = await at.folder('project')
      const old = await oldStore(at, cwd)
      const first = app(at, cwd, {
        database: await oldApp(old, cwd, old.archive),
        sessionId: old.id
      })
      const before = first.shown()
      expect(before).toHaveLength(20)
      expect(await first.reopen()).toBe('ready')
      expect(first.shown()).toEqual(before)
      expect(at.chats).toEqual([])

      at.script = () => '이은 답'
      await first.ask('이어서')
      expect([first.blocked, first.failures]).toEqual([undefined, []])
      const sent = JSON.stringify(at.chats[0].messages)
      for (const text of ['SUMMARY of it', 'after please', '이어서']) expect(sent).toContain(text)
      const after = first.shown()
      expect(after.slice(0, 20)).toEqual(before)
      expect(texts(after.slice(20))).toEqual(['이어서', '이은 답'])
      first.leave()
      expect(await first.reopen()).toBe('ready')
      expect(visible(first.shown())).toEqual(visible(after))
      // 대화도 이력도 서버 하나를 함께 쓴다
      expect(at.pids).toHaveLength(1)

      await at.adapter.close()
      const again = await world({ home: at.home })
      const second = app(again, cwd, { database: first.database, sessionId: old.id })
      expect(await second.reopen()).toBe('unchanged')
      again.script = () => '다시 이은 답'
      await second.ask('또')
      expect([second.blocked, second.failures, second.sessionId]).toEqual([undefined, [], old.id])
      expect(JSON.stringify(again.chats[0].messages)).toContain('이은 답')
      second.leave()
      expect(await second.reopen()).toBe('ready')
      expect(visible(second.shown().slice(0, 22))).toEqual(visible(after))
      expect(texts(second.shown().slice(22))).toEqual(['또', '다시 이은 답'])
    })

    it('앱이 보관하지 않은 대화도 글 · 도구 · 시각 · 오류가 1.x에서 보이던 것과 같다', async () => {
      const at = await world()
      const cwd = await at.folder('project')
      const old = await oldStore(at, cwd)
      const kept = app(at, cwd, {
        database: await oldApp(old, cwd, old.archive),
        sessionId: old.id
      }).shown()
      const bare = app(at, cwd, { database: await oldApp(old, cwd), sessionId: old.id })
      expect(await bare.reopen()).toBe('ready')

      // OpenCode가 옮기지 않는 것: 하위 작업을 맡기는 명령과 그 답, 요약한 글
      const lost = ['msg_2c64a275d', 'msg_2c64a279b', 'msg_2c64a2e03']
      const isLost = ({ id }: LoadedMessage): boolean => lost.some((part) => id.includes(part))
      expect(kept.filter(isLost)).toHaveLength(3)
      const [, ...rest] = bare.shown()
      expect(lines(rest)).toEqual(lines(kept.slice(1).filter((message) => !isLost(message))))
      // 첨부는 이름만 남고, 첨부하면서 자동으로 붙은 글은 하나로 합쳐진다
      const parts = kept[0].parts.filter((part) => part.type === 'text')
      const [asked, ...added] = parts.map(({ text }) => text)
      expect(added).toHaveLength(2)
      expect(bare.shown()[0].parts).toEqual([
        { type: 'text', text: asked },
        { type: 'file', path: 'dot.png' },
        { type: 'file', path: 'a.txt' },
        {
          type: 'text',
          text: added.join('\n\n'),
          origin: { kind: 'automatic', format: 'plain' }
        }
      ])
    })

    it('1.x의 대화를 옮기는 동안 보내도 지워진 대화로 보지 않고 기다렸다가 잇는다', async () => {
      const at = await world()
      const cwd = await at.folder('project')
      const old = await oldStore(at, cwd, { copies: 150 })
      const opened = app(at, cwd, {
        database: await oldApp(old, cwd, old.archive),
        sessionId: old.id
      })
      const { client } = await at.server(cwd)
      const get = client.session.get({ sessionID: old.id })
      await expect(get).rejects.toMatchObject({ _tag: 'SessionNotFoundError' })
      await opened.ask('이어서')
      expect([opened.blocked, opened.failures]).toEqual([undefined, []])
      const { data } = await client.message.list({ sessionID: old.id, limit: 5 })
      expect(data).toContainEqual(expect.objectContaining({ type: 'user', text: '이어서' }))
    })

    it('옮기지 못한 대화는 사본을 만들지 않고 까닭을 알린다. 보관한 대화는 그대로다', async () => {
      const at = await world()
      const cwd = await at.folder('project')
      const old = await oldStore(at, cwd, { broken: true })
      const opened = app(at, cwd, {
        database: await oldApp(old, cwd, old.archive),
        sessionId: old.id
      })
      const before = opened.shown()
      expect(await opened.reopen()).toBe('unavailable')
      await opened.ask('이어서')
      expect(opened.blocked).toMatch(/이전 버전의 대화를 옮기지 못했습니다/)
      expect(opened.shown()).toEqual(before)
      expect(at.chats).toEqual([])
      const { client } = await at.server(cwd)
      expect((await client.session.list({})).data).toEqual([])
    })
  }
)
