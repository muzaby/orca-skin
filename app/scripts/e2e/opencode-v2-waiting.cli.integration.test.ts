// 0378 ΔV3 AT-02 — 답이 늦으면 기다리고, 요청이 늦거나 사라져도 다음 질문이 이어지고, 멈추거나 닫은 뒤에 남는 것이
// 없는지 실제 CLI로 본다
// (보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { readdirSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { createServer, request, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Conversation } from '../../src/agent/adapters/opencode/v2/conversation.testfixture'
import {
  pause,
  until,
  versions,
  world,
  type Chat,
  type World
} from './opencode-v2-channel.testfixture'
import { scaledBudget } from '../test-time.mjs'

vi.setConfig(scaledBudget({ testTimeout: 20_000, hookTimeout: 30_000 }))

const RULED = {
  extensions: {
    skills: [],
    systemPromptParts: { shared: 'SHARED-RULE', session: 'SESSION-RULE' }
  }
}
/** 앱의 정책 파일이 없으면 명령을 묻지 않고 실행하게 하는 프로젝트 설정 */
const ALLOW = { action: 'experimental.tool.auto', resource: '*', effect: 'allow' }
const GIVEN = /context key="(.+?)".*\nSESSION-RULE\n|under "(.+?)" no longer applies/g
/** 모델이 받은 글에 유효한 지시문이 있는지. 서버는 넣은 글과, 뺐으면 이제 따르지 말라는 말을 이름마다 덧붙인다. */
const ruled = ({ messages }: Chat): boolean => {
  const said = messages.map(({ content }) => String(content)).join('\n')
  const names = new Map<string, boolean>()
  for (const [, given, gone] of said.matchAll(GIVEN)) names.set(given ?? gone, !gone)
  return [...names.values()].includes(true)
}

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s 기다림',
  // 두 버전을 나란히 돌린다. 한 버전의 시험은 차례로 돈다
  { concurrent: true },
  (version) => {
    let at: World
    const gates: Server[] = []
    beforeAll(async () => {
      at = await world(version)
    })
    afterAll(async () => {
      for (const gate of gates) {
        gate.closeAllConnections()
        gate.close()
      }
      await at?.dispose()
    })
    beforeEach(() => {
      at.chats.length = 0
      at.script = () => 'ok'
      at.redirect = (url) => url
    })

    /** 앱이 `path`로 보내는 다음 `method` 요청 하나를 붙든다. 앱이 그사이에 끊어도 `pass` 때 서버에 넘긴다. */
    const hold = async (
      method: string,
      path: string
    ): Promise<{ reached: Promise<void>; pass(): void }> => {
      const reached = Promise.withResolvers<void>()
      const passed = Promise.withResolvers<void>()
      let origin = ''
      let waiting = true
      const gate = createServer((incoming, response) => {
        void (async () => {
          const body: Buffer[] = []
          for await (const chunk of incoming) body.push(chunk as Buffer)
          if (waiting && incoming.method === method) {
            waiting = false
            reached.resolve()
            await passed.promise
          }
          const options = { method: incoming.method, headers: incoming.headers }
          const upstream = request(new URL(incoming.url!, origin), options, (answer) => {
            response.writeHead(answer.statusCode!, answer.headers)
            answer.pipe(response)
          })
          for (const side of [upstream, response]) side.on('error', () => undefined)
          upstream.end(Buffer.concat(body))
        })().catch(() => response.destroy())
      })
      gates.push(gate)
      await new Promise<void>((done) => gate.listen(0, '127.0.0.1', done))
      at.redirect = (url) => {
        const target = new URL(url)
        if (!target.pathname.startsWith(path)) return url
        origin = target.origin
        target.port = String((gate.address() as AddressInfo).port)
        return target.href
      }
      return { reached: reached.promise, pass: passed.resolve }
    }
    const instructions = (id: string): string => `/api/experimental/session/${id}/instructions/`
    /** 서버가 이 대화에서 할 일이 없고, 대화에 지시문이 없다. */
    const rested = async (cwd: string, sessionID: string): Promise<void> => {
      const { client } = await at.server(cwd, RULED)
      const { entry } = client.experimental.session.instructions
      await until(async () => {
        if (sessionID in (await client.session.active())) return false
        const left = await client.session.inbox.list({ sessionID })
        return !left.length && !(await entry.list({ sessionID })).length
      }, '대화가 쉬고 지시문이 없다')
    }
    /** 첫 질문에 답하고 쉬는 대화 */
    const resting = async (name: string, files = {}): Promise<{ c: Conversation; cwd: string }> => {
      const cwd = await at.folder(name, files)
      const c = at.open(cwd, RULED)
      await c.send('첫 질문')
      await c.idles(1)
      await rested(cwd, c.sessionId)
      return { c, cwd }
    }
    /** 모델이 받은 질문마다 지시문이 있다. */
    const answered = (count: number): void =>
      expect(at.chats.map(ruled)).toEqual(Array(count).fill(true))

    it.sequential.each([
      ['남은 일을 묻는', '/api/experimental/job'],
      ['바뀐 설정을 확인하는', '/api/config']
    ])(
      '쉬는 대화의 정책이 풀린 뒤 %s 요청에 답이 없어도 다음 질문에 답한다',
      async (asking, path) => {
        const { c, cwd } = await resting(asking, { 'opencode.json': { policies: [ALLOW] } })
        const { reached } = await hold('GET', path)
        const data = join(at.root, '앱 데이터', 'opencode')
        await rm(
          join(
            data,
            readdirSync(data).find((name) => name.startsWith('policy-'))!
          )
        )
        // 남은 일은 묻지 않아도 된다
        await Promise.race([reached, pause(1_000)])
        await c.send('둘째 질문')
        await c.idles(2)
        answered(2)
        await rested(cwd, c.sessionId)
        await c.close()
      }
    )

    it.sequential(
      '지시문을 빼는 요청에 답이 없어도 다음 질문에 답하고, 끝나면 지시문이 없다',
      async () => {
        const cwd = await at.folder('빼기')
        const finish = Promise.withResolvers<void>()
        at.script = () => ({ text: 'ok', hold: finish.promise })
        const c = at.open(cwd, RULED)
        await c.send('첫 질문')
        const { reached } = await hold('DELETE', instructions(c.sessionId))
        finish.resolve()
        await c.idles(1)
        await reached
        await c.send('둘째 질문')
        await c.idles(2)
        answered(2)
        await rested(cwd, c.sessionId)
        await c.close()
      }
    )

    it.sequential('질문의 요청에 답이 5초 넘게 늦어도 기다렸다가 답한다', async () => {
      const { c, cwd } = await resting('늦음')
      const { reached, pass } = await hold('PUT', instructions(c.sessionId))
      const second = c.send('둘째 질문')
      await reached
      await pause(5_500)
      expect(at.chats).toHaveLength(1)
      pass()
      await second
      await c.idles(2)
      answered(2)
      await rested(cwd, c.sessionId)
      await c.close()
    })

    it.sequential(
      '질문의 요청에 답이 없으면 멈출 때 바로 돌아오고, 다음 질문에 답한다. 서버가 늦게 받아도 남는 것이 없다',
      async () => {
        const { c, cwd } = await resting('멈춤')
        const { reached, pass } = await hold('PUT', instructions(c.sessionId))
        const second = c.send('둘째 질문').then(
          () => '답변',
          () => '돌아옴'
        )
        await reached
        await c.live.interrupt()
        expect(await second).toBe('돌아옴')
        await c.send('셋째 질문')
        await c.idles(2)
        answered(2)
        await rested(cwd, c.sessionId)
        pass()
        await pause(300)
        await rested(cwd, c.sessionId)
        await c.close()
      }
    )

    it.sequential('넘기는 사이에 닫으면 서버가 늦게 받은 질문에도 답하지 않는다', async () => {
      const { c, cwd } = await resting('닫기')
      const { reached, pass } = await hold('POST', `/api/session/${c.sessionId}/prompt`)
      const second = c.send('둘째 질문').catch(() => undefined)
      await reached
      const closing = c.close()
      await pause(300)
      pass()
      await closing
      await second
      at.chats.length = 0
      await pause(500)
      expect(at.chats).toEqual([])
      await rested(cwd, c.sessionId)
    })
  }
)
