// 0378 — 앱의 지시문 없이 답하는 요청이 있는지 실제 CLI로 센다(보호 시험 아님 · plan §8 표 C를 잰 도구).
// app/scripts/e2e/zrace.cli.integration.test.ts 로 복사해 app/ 에서 돌리고, 끝나면 지운다:
//   KIND=during|idle|background|command PROBE_OUT=<결과 파일> node scripts/opencode-cli.mjs scripts/e2e/zrace.cli.integration.test.ts
// 시험은 늘 통과한다. 판정은 결과 파일의 '지시문 없음'과 '쉰 뒤 남음'이 모두 0인지다. 요청을 늦추거나 연결을 끊지 않는다.
//   during — 답변 중에 다음 질문을 보낸다 · idle — 답변이 끝난 직후에 보낸다
//   background — 앱처럼 대화가 쉴 때만, 백그라운드 명령이 끝날 무렵에 보낸다
//   command — 〃, 백그라운드 하위 작업이 시작한 명령이 그 작업보다 늦게 끝날 무렵에 보낸다
import { appendFileSync } from 'node:fs'
import { describe, it, vi } from 'vitest'
import {
  delegate,
  isChild,
  isResult,
  lastRole,
  pause,
  shell,
  versions,
  worlds
} from './opencode-v2-channel.testfixture'

vi.setConfig({ testTimeout: 120_000, hookTimeout: 30_000 })
const KIND = process.env.KIND ?? 'during'
const MS = Number(process.env.MS ?? 20_000)
const out = (text: string): void => appendFileSync(process.env.PROBE_OUT!, `${text}\n`)
const extra = {
  extensions: {
    skills: [],
    systemPromptParts: { shared: 'SHARED-RULE', session: 'SESSION-RULE' }
  }
}

describe.each(versions)('%s', (version) => {
  const start = worlds(version)
  it('지시문', async () => {
    const at = await start()
    const cwd = await at.folder('지시문')
    const c = at.open(cwd, extra)
    at.script = (chat) => {
      if (isResult(chat) || lastRole(chat) === 'tool') return 'ok'
      if (KIND === 'background') return { tools: [shell('sleep 0.12', { background: true })] }
      if (KIND === 'command' && isChild(chat))
        return { tools: [shell('sleep 0.35', { background: true })] }
      if (KIND === 'command')
        return { tools: [{ ...delegate, args: { ...delegate.args, background: true } }] }
      return { text: 'ok', hold: pause(5) }
    }
    const idles = (): number => c.lines.filter((line) => line.startsWith('idle ')).length
    const resting = (): boolean =>
      !!c.lines.findLast((line) => /^(running|idle)/.test(line))?.startsWith('idle')
    const wait = async (ready: () => boolean): Promise<void> => {
      while (!ready()) await new Promise(setImmediate)
    }
    await c.send('첫 질문')
    let count = 0
    for (const end = Date.now() + MS; Date.now() < end;) {
      count++
      if (KIND === 'idle') await wait(() => idles() >= count)
      if (KIND === 'background') await pause(40 + Math.random() * 160)
      if (KIND === 'command') await pause(500 + Math.random() * 400)
      if (KIND === 'background' || KIND === 'command') await wait(resting)
      await c.send(`질문 ${count}`)
    }
    await pause(2_000)
    // 하위 작업에는 대화의 지시문이 적용되지 않는다
    const chats = at.chats.filter((chat) => !isChild(chat))
    // 서버는 뺀 지시문을 지우지 않고 이제 따르지 말라고 덧붙인다
    const bad = chats.filter(({ messages }) => {
      const text = JSON.stringify(messages)
      return text.lastIndexOf('no longer applies') >= text.lastIndexOf('SESSION-RULE')
    })
    const { client } = await at.server(cwd, extra)
    const { entry } = client.experimental.session.instructions
    const left = await entry.list({ sessionID: c.sessionId })
    out(
      `${version} ${KIND} 질문 ${count} · 모델 요청 ${chats.length}(결과에 답함 ${chats.filter(isResult).length}) · ` +
        `지시문 없음 ${bad.length}(결과 ${bad.filter(isResult).length}) · 쉰 뒤 남음 ${left.length}`
    )
    await c.close()
  })
})
