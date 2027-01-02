// 0371 verify 7 — 다시 잇기 · 백그라운드 결과 · 묶음 · 슬래시 명령 · 거부 · 멈춤을 무작위로 섞는 시험(보호 시험 아님, 커밋하지 않는다).
// app/src/agent/adapters/opencode/v2/zfuzz.test.ts 로 복사해 app/ 에서 돌린다:
//   PROBE_OUT=<결과 파일> N=300 [FROM=1] [WITH_STOP=1] node node_modules/vitest/vitest.mjs run src/agent/adapters/opencode/v2/zfuzz.test.ts
// 시험은 늘 통과한다. 판정은 결과 파일의 '실패 a/b' 줄이다. 시각에 기대므로 같은 seed도 결과가 다를 수 있다.
import { appendFileSync } from 'node:fs'
import { it, vi } from 'vitest'
import { acpPromptUnsent } from '../../common/acp-port'
import { OpenCodeAdapter } from './adapter'
import { converse, pause } from './conversation.testfixture'
import { FakeOpenCode } from './fake-server.testfixture'
vi.setConfig({ testTimeout: 200_000 })
const out = (s: string) => appendFileSync(process.env.PROBE_OUT!, `${s}\n`)
const STOP = !!process.env.WITH_STOP
function rng(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
async function one(seed: number): Promise<string[]> {
  const r = rng(seed * 7919), bad: string[] = [], trace: string[] = []
  const server = new FakeOpenCode()
  const adapter = new OpenCodeAdapter(server.servers, () => ({ instructions: '', autoApprovePermissions: false }))
  const seen: string[] = []
  server.reply = async (run) => {
    seen.push(...(run.texts as string[]))
    run.text('답')
    const x = r()
    if (x < 0.25) { const t = run.tool('shell', { command: 'x' }); const d = await run.ask('shell', t.id); t.end(d) }
    else if (x < 0.8) await run.until(pause(r() * 12))
  }
  const c = converse(adapter.sendMessage({ sessionId: null, text: '', cwd: '/work', env: {}, providerSettings: { providerKey: 'mock', provider: 'mock', sourceRevision: '1', settings: { model: 'mock/m1' } }, extensions: { skills: [], systemPromptParts: { shared: 'S', session: 'SESSION' } }, openOnly: true } as any), async () => { await pause(r() * 4); return r() < 0.5 ? 'reject_once' : 'allow_once' })
  try {
    await c.send('처음'); await c.idles(1)
    server.before = () => (r() < 0.5 ? pause(r() * 8) : undefined) as any
    const S = c.sessionId, sent: { t: string; p: Promise<unknown>; o?: string }[] = []; let autos = 0, stops = 0
    const say = (t: string, x = {}) => { const e: any = { t }; e.p = c.send(t, x).then(() => (e.o = '답변'), (er) => (e.o = String(acpPromptUnsent(er) ?? er))); sent.push(e) }
    for (let i = 0; i < 8; i++) {
      const x = r()
      if (x < 0.3) { server.disconnect(); trace.push('끊김'); await pause(r() * 5); server.reconnect() }
      else if (x < 0.5) { trace.push('결과'); server.synthetic(S, `<결과${autos++}>`) }
      else if (x < 0.6 && STOP) { trace.push('멈춤'); stops++; void c.live.interrupt() }
      else if (x < 0.7) { trace.push('묶음'); say(`앞${i}#`, { _meta: { 'com.orcinus-orca/prelude': true } }); say(`뒤${i}#`) }
      else if (x < 0.85) { trace.push('명령'); say(`/hey 명${i}#`) }
      else { trace.push('질문'); say(`질${i}#`) }
      await pause(r() * 10)
    }
    await Promise.race([Promise.all(sent.map((e) => e.p)), pause(1500)])
    server.before = undefined
    await pause(20)
    say('끝질문#'); await Promise.race([sent.at(-1)!.p, pause(1500)])
    for (let i = 0; i < 60 && (server.session(S).running || server.session(S).entries.size); i++) await pause(10)
    await pause(20)
    for (const e of sent) {
      const key = e.t.replace('/hey ', '')
      const n = seen.filter((s) => s.includes(key)).length, u = c.lines.filter((l) => l.startsWith('user ') && l.includes(key)).length
      if (!e.o) bad.push(`끝나지 않음(${key[0]})`)
      else if (e.o === 'retry' && n) bad.push(`돌려주고 답함(${key[0]})`)
      else if (e.o === '답변' && n !== 1) bad.push(`모델 ${n}번`)
      else if (e.o === '답변' && u !== 1) bad.push(`질문 표시 ${u}번`)
      else if (!['retry', '답변'].includes(e.o)) bad.push(e.o.slice(0, 40))
    }
    for (let i = 0; i < autos; i++) {
      const n = seen.filter((s) => s === `<결과${i}>`).length, u = c.lines.filter((l) => l === `user <결과${i}>`).length
      if (n !== u) bad.push(`결과 표시 ${u}/${n}`)
    }
    if (server.session(S).entries.size) bad.push('지시문 남음')
    if (!c.lines.at(-1)!.startsWith('idle')) bad.push('끝 표시 없음')
    if (bad.length) bad.push(`[${trace.join(' ')}]`)
  } catch (e) { bad.push('예외 ' + String(e).slice(0, 80)) }
  server.before = undefined
  await Promise.race([adapter.close(), pause(1500)])
  return bad
}
it('fuzz', async () => {
  const from = Number(process.env.FROM ?? 1), n = Number(process.env.N ?? 400), W = 8
  const count: Record<string, number> = {}; let fails = 0, next = from; const ex: string[] = []
  await Promise.all(Array.from({ length: W }, async () => {
    while (next < from + n) { const s = next++; const b = await one(s); if (b.length) { fails++; for (const k of new Set(b.filter((x) => !x.startsWith('[')))) count[k] = (count[k] ?? 0) + 1; ex.push(`${s}: ${b.join(' ')}`) } }
  }))
  out(`${STOP ? '멈춤 섞음' : '멈춤 없음'} 실패 ${fails}/${n} ${JSON.stringify(count)}`); ex.slice(0, 12).forEach((e) => out('  ' + e))
})
