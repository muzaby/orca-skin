// 0371 AT-01 — OpenCode 2.x 채널의 질문과 답변을 실제 CLI로 본다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { MINIMUM_OPENCODE_VERSION } from '../../src/agent/adapters/opencode/v2/cli'
import { acpClassifiedError, acpPromptUnsent } from '../../src/agent/adapters/common/acp-port'
import { devDependencies } from '../../package.json'
import {
  lastRole,
  lastText,
  pause,
  until,
  using,
  versions,
  world,
  type World
} from './opencode-v2-channel.testfixture'
import { scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

const PIXEL =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
const lifecycle = (lines: string[]): string[] =>
  lines.filter((line) => /^(user|running|requires_action|idle)/.test(line))

describe.skipIf(!versions.length)('OpenCode CLI', () => {
  it('지원하는 가장 낮은 버전과 고정 버전으로 돈다', () => {
    expect(versions).toEqual([MINIMUM_OPENCODE_VERSION, devDependencies['@opencode/client']])
  })
})

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 질문과 답변',
  (version) => {
    let at: World
    beforeAll(async () => void (at = await world(version)))
    afterAll(() => at?.dispose())

    it('질문은 삽입 · 시작 · 내용 · 끝 순서로 오고, 같은 질문을 두 번 보내도 한 번만 묻는다', async () => {
      const c = at.open(await at.folder('순서'))
      at.script = () => 'hello there friend'
      at.chats.length = 0
      const first = await c.send('안녕', { idempotencyKey: 'same' })
      expect(c.lines[0]).toBe('user 안녕')
      expect(first.messageId).toMatch(/^msg_/)
      await c.idles(1)
      expect(c.sessionId).toMatch(/^ses_/)
      expect(await c.send('안녕', { idempotencyKey: 'same' })).toEqual(first)
      expect(lifecycle(c.lines)).toEqual(['user 안녕', 'running', 'idle end_turn'])
      const text = c.lines.filter((line) => line.startsWith('text')).map((line) => line.slice(5))
      expect(text.join('')).toBe('hello there friend')
      expect(c.lines.filter((line) => line.startsWith('message'))).toEqual([
        'message hello there friend'
      ])
      // 제목을 만드는 요청도 없다
      expect(at.chats).toHaveLength(1)
      await c.close()
    })

    it('답변 중에 보낸 질문은 그 답변이 끝난 뒤에 이어서 답한다', async () => {
      const c = at.open(await at.folder('이어서'))
      const held = Promise.withResolvers<void>()
      at.script = (chat) =>
        lastText(chat).includes('첫째') ? { text: 'one', hold: held.promise } : 'two'
      const first = c.send('첫째')
      await c.seen('text one')
      const second = c.send('둘째')
      await pause(300)
      expect(c.lines).not.toContain('user 둘째')
      held.resolve()
      await Promise.all([first, second])
      await until(() => c.lines.includes('message two') && c.lines.at(-1) === 'idle end_turn')
      expect(c.lines.filter((line) => !line.startsWith('text'))).toEqual([
        'user 첫째',
        'running',
        'message one',
        'user 둘째',
        'message two',
        'idle end_turn'
      ])
      await c.close()
    })

    it('앞 입력과 본 질문은 한 번에 답한다', async () => {
      const c = at.open(await at.folder('묶음'))
      at.script = () => 'ok'
      at.chats.length = 0
      const ahead = { _meta: { 'com.orcinus-orca/prelude': true } }
      await Promise.all([c.send('앞 하나', ahead), c.send('앞 둘', ahead), c.send('본 질문')])
      await c.idles(1)
      expect(lifecycle(c.lines).filter((line) => line.startsWith('user'))).toEqual([
        'user 앞 하나',
        'user 앞 둘',
        'user 본 질문'
      ])
      expect(at.chats).toHaveLength(1)
      const sent = JSON.stringify(at.chats[0].messages)
      expect(sent.indexOf('앞 하나')).toBeLessThan(sent.indexOf('앞 둘'))
      expect(sent.indexOf('앞 둘')).toBeLessThan(sent.indexOf('본 질문'))
      await c.close()
    })

    it('도구는 앱의 이름으로 오고 파일 쓰기는 한 번 묻는다', async () => {
      const cwd = await at.folder('도구', { 'a.txt': 'x' })
      const c = at.open(cwd)
      at.script = (chat, n) =>
        lastRole(chat) !== 'tool'
          ? { text: 'looking', tools: [{ name: 'glob', args: { pattern: '*.txt' } }] }
          : JSON.stringify(chat.messages).includes('b.txt')
            ? `done ${n}`
            : { tools: [{ name: 'write', args: { path: join(cwd, 'b.txt'), content: 'hi' } }] }
      await c.send('찾고 써줘')
      await c.idles(1)
      const calls = c.updates
        .map(({ update }) => update as Record<string, unknown>)
        .filter((update) => update.sessionUpdate === 'tool_call_update' && update.name)
      expect(calls.map(({ name, kind }) => [name, kind])).toEqual([
        ['Glob', 'search'],
        ['Write', 'edit']
      ])
      expect(calls[1].rawInput).toMatchObject({ file_path: join(cwd, 'b.txt'), content: 'hi' })
      // 두 도구를 한 번씩 물었다. 파일을 고치는 도구의 권한 이름은 모두 edit다
      expect(c.asked.map(({ title }) => title)).toEqual(['Glob', 'Edit'])
      expect(lifecycle(c.lines)).toContain('requires_action')
      expect(readFileSync(join(cwd, 'b.txt'), 'utf8')).toBe('hi')
      await c.close()
    })

    it('답변을 중단하면 cancelled로 끝나고 다음 질문을 받는다', async () => {
      const c = at.open(await at.folder('중단'))
      const held = Promise.withResolvers<void>()
      at.script = () => ({ text: 'partial', hold: held.promise })
      await c.send('길게')
      await c.seen('text partial')
      await c.live.interrupt()
      await c.idles(1)
      held.resolve()
      expect(lifecycle(c.lines).at(-1)).toBe('idle cancelled')
      at.script = () => 'again'
      await c.send('다시')
      await c.idles(2)
      expect(c.lines.slice(-2)).toEqual(['message again', 'idle end_turn'])
      await c.close()
    })

    it('제공자의 원문은 내보내지 않고, 실패한 뒤에도 다음 질문을 받는다', async () => {
      const c = at.open(await at.folder('실패'))
      at.script = () => ({ status: 401, body: { error: { message: 'secret-body' } } })
      await c.send('실패')
      await c.idles(1)
      expect(c.lines.at(-1)).toBe('idle error')
      expect(JSON.stringify(c.updates)).not.toContain('secret-body')
      at.script = () => 'fine'
      await c.send('다시')
      await c.idles(2)
      expect(c.lines.slice(-2)).toEqual(['message fine', 'idle end_turn'])
      await c.close()
    })

    it('없는 모델은 보내지 않고 돌려준다', async () => {
      const c = at.open(await at.folder('모델'), { model: 'mock/none' })
      at.chats.length = 0
      const error = await c.send('질문').catch((error) => error)
      expect(acpPromptUnsent(error)).toBe('retry')
      expect(acpClassifiedError(error)?.message).toContain('mock/none')
      expect(at.chats).toHaveLength(0)
      await c.close()
    })

    it('명령 · 스킬 · 모르는 이름', async () => {
      const cwd = await at.folder('명령', {
        '.opencode/commands/hey.md':
          '---\ndescription: d\nagent: plan\nmodel: mock/m2\n---\nBODY $ARGUMENTS',
        '.opencode/skills/tip/SKILL.md': '---\nname: tip\ndescription: d\n---\nSKILL-BODY'
      })
      const c = at.open(cwd)
      at.script = () => 'ok'
      at.chats.length = 0
      await c.send('/hey one two')
      await c.idles(1)
      expect(c.lines[0]).toBe('user /hey one two')
      expect(lastText(at.chats[0])).toContain('BODY one two')
      expect(at.chats[0].model).toBe('m2')
      // 명령이 바꾼 에이전트와 모델은 다음 질문에 남지 않는다
      await c.send('그냥')
      await c.idles(2)
      expect(at.chats[1].model).toBe('m1')
      await c.send('/tip 해줘')
      await c.idles(3)
      expect(JSON.stringify(at.chats[2].messages)).toContain('SKILL-BODY')
      await c.send('/none 해줘')
      await c.idles(4)
      expect(lastText(at.chats[3])).toContain('/none 해줘')
      await c.close()
    })

    it('첨부한 파일과 이미지를 모델에 넘기고, 읽을 수 없는 파일이면 질문을 돌려준다', async () => {
      const cwd = await at.folder('첨부', { '메모.txt': 'FILE-BODY' })
      const c = at.open(cwd)
      const file = join(cwd, '메모.txt')
      const prompt = [
        { type: 'text', text: '봐줘' },
        { type: 'resource_link', uri: pathToFileURL(file).href, name: '메모.txt' },
        { type: 'image', data: PIXEL, mimeType: 'image/png' }
      ]
      at.script = () => 'seen'
      at.chats.length = 0
      await c.send('', { prompt })
      await c.idles(1)
      const sent = JSON.stringify(at.chats[0].messages)
      expect(sent).toContain('FILE-BODY')
      expect(sent).toContain(PIXEL)
      rmSync(file)
      const error = await c.send('', { prompt: prompt.slice(0, 2) }).catch((error) => error)
      expect(acpPromptUnsent(error)).toBe('retry')
      expect(acpClassifiedError(error)?.message).toContain('첨부 파일')
      expect(at.chats).toHaveLength(1)
      expect(c.lines.filter((line) => line.startsWith('user'))).toHaveLength(1)
      await c.close()
    })

    it('쓰던 대화를 열면 이어지고, 고른 모델 · 변형 · 에이전트를 쓴다', async () => {
      const cwd = await at.folder('다시 열기')
      const first = at.open(cwd)
      at.script = () => 'ok'
      at.chats.length = 0
      await first.send('첫째')
      await first.idles(1)
      const { sessionId } = first
      await first.close()
      const c = at.open(cwd, {
        sessionId,
        model: 'mock/m2',
        modelVariant: 'deep',
        harnessAgent: 'plan'
      })
      await c.send('둘째')
      await c.idles(1)
      expect(c.sessionId).toBe(sessionId)
      expect(JSON.stringify(at.chats[1].messages)).toContain('첫째')
      expect(at.chats[1]).toMatchObject({ model: 'm2', reasoning_effort: 'high' })
      const { client } = await at.server(cwd)
      const stored = await client.session.get({ sessionID: sessionId })
      expect(stored).toMatchObject({ title: '첫째', agent: 'plan' })
      await c.close()
    })

    it('보관한 대화로 복구하면 앞의 내용을 함께 넘기고 화면에는 질문만 보인다', async () => {
      const cwd = await at.folder('복구', { '.opencode/commands/hey.md': 'BODY $ARGUMENTS' })
      at.script = () => 'ok'
      for (const text of ['이어서', '/hey 이어서']) {
        at.chats.length = 0
        const onPrompt = vi.fn()
        const recovery = { history: 'EARLIER-TALK', freshStart: true, onPrompt }
        const c = at.open(cwd, { promptUuid: 'k1', recovery })
        const { messageId } = await c.send(text)
        await c.idles(1)
        expect(at.chats).toHaveLength(1)
        expect(JSON.stringify(at.chats[0].messages)).toContain('EARLIER-TALK')
        expect(lifecycle(c.lines)).toEqual([`user ${text}`, 'running', 'idle end_turn'])
        expect(onPrompt).toHaveBeenCalledExactlyOnceWith(messageId)
        await c.close()
      }
    })

    it('모델이 묻는 질문에 답하면 이어서 하고, 답하지 않으면 멈춘다', async () => {
      const question = {
        question: '어느 색?',
        header: '색',
        options: [
          { label: '빨강', description: 'r' },
          { label: '파랑', description: 'b' }
        ]
      }
      let answer: string | object = { q0: '파랑' }
      const c = at.open(await at.folder('질문'), {}, () => answer)
      at.script = using([{ name: 'question', args: { questions: [question] } }], 'thanks')
      at.chats.length = 0
      await c.send('물어봐')
      await c.idles(1)
      expect(c.asked[0].title).toBe('어느 색?')
      expect(lastText(at.chats[1])).toContain('파랑')
      expect(c.lines.at(-2)).toBe('message thanks')
      answer = 'decline'
      await c.send('또')
      await c.idles(2)
      expect(at.chats).toHaveLength(3)
      await c.close()
    })

    it('쓴 토큰과 문맥 한도를 알리고, 한 번 쓰는 요청은 대화를 남기지 않는다', async () => {
      const cwd = await at.folder('사용량')
      const c = at.open(cwd)
      at.script = () => 'ok'
      await c.send('안녕')
      await c.idles(1)
      const usage = c.updates
        .map(({ update }) => update as { sessionUpdate: string; used?: number; size?: number })
        .filter(({ sessionUpdate }) => sessionUpdate === 'usage_update')
      expect(usage).toMatchObject([{ used: 120, size: 50_000 }])
      const { client } = await at.server(cwd)
      const count = async (): Promise<number> => (await client.session.list({})).data.length
      const before = await count()
      at.chats.length = 0
      const { env, providerSettings } = at.request(cwd)
      const text = await at.adapter.complete({
        prompt: '제목',
        model: 'mock/m1',
        cwd,
        env,
        providerSettings
      })
      expect(text).toBe('ok')
      expect(at.chats).toHaveLength(1)
      expect(await count()).toBe(before)
      await c.close()
    })
  }
)
