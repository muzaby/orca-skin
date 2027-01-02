// 0371 verify 9 — 넘기기를 준비하는 사이에 앞 답변이나 백그라운드 명령이 끝나면 지시문이 빠지는지 실제 CLI로 센다(D19 · 보호 시험 아님).
// app/scripts/e2e/zrace.cli.integration.test.ts 로 복사해 app/ 에서 돌린다:
//   KIND=during|idle|background PROBE_OUT=<결과 파일> node scripts/opencode-cli.mjs scripts/e2e/zrace.cli.integration.test.ts
// 시험은 늘 통과한다. 판정은 결과 파일의 '지시문 없음' 수다. 요청을 늦추거나 연결을 끊지 않는다.
//   during — 답변 중에 다음 질문을 보낸다 · idle — 답변이 끝난 직후에 보낸다
//   background — 앱처럼 대화가 쉴 때만, 백그라운드 명령이 끝날 무렵에 보낸다
import { appendFileSync } from 'node:fs'
import { describe, it, vi } from 'vitest'
import { isResult, lastRole, pause, shell, versions, worlds } from './opencode-v2-channel.testfixture'

vi.setConfig({ testTimeout: 120_000, hookTimeout: 30_000 })
const KIND = process.env.KIND ?? 'during'
const out = (text: string): void => appendFileSync(process.env.PROBE_OUT!, `${text}\n`)

describe.each(versions)('%s', (version) => {
  const start = worlds(version)
  it('지시문', async () => {
    const at = await start()
    const systemPromptParts = { shared: 'SHARED-RULE', session: 'SESSION-RULE' }
    const c = at.open(await at.folder('지시문'), { extensions: { skills: [], systemPromptParts } })
    at.script = (chat) => {
      if (isResult(chat) || lastRole(chat) === 'tool') return 'ok'
      if (KIND === 'background') return { tools: [shell('sleep 0.12', { background: true })] }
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
    for (const end = Date.now() + 25_000; Date.now() < end; ) {
      count++
      if (KIND === 'idle') await wait(() => idles() >= count)
      if (KIND === 'background') {
        await pause(40 + Math.random() * 160)
        await wait(resting)
      }
      await c.send(`질문 ${count}`)
    }
    await pause(1_500)
    const bad = at.chats.filter(({ messages }) => {
      const text = JSON.stringify(messages)
      return text.lastIndexOf('no longer applies') >= text.lastIndexOf('SESSION-RULE')
    })
    out(`${version} ${KIND} 질문 ${count} 모델 요청 ${at.chats.length} 지시문 없음 ${bad.length}`)
    if (bad[0]) out(`  ${JSON.stringify(bad[0].messages.slice(-3))}`)
    await c.close()
  })
})
