import { rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { ClaudeAdapter } from '../../adapters/claude/adapter'
import {
  HISTORY_SESSION_ID as id,
  historyEntry,
  nativeHistoryFixture
} from '../../adapters/claude/native-history.testfixture'
import type { AgentContext } from '../context'
import { fakeDataPort, fakeNativeHistoryData } from '../context.testfixture'
import { createNativeHistoryReader } from '../native-history'
import { prepareNativeSession } from './native-session'

const settings = vi.hoisted(() => ({ env: {} as Record<string, string> }))
vi.mock('./resolve-turn', () => ({ resolveTurnProvider: async () => ({ prepared: settings }) }))

// 보관 대화·검색·쪽 읽기는 데이터 호스트 몫이다(`native-sync.restored-history.db.test.ts`). 여기서는 실제 Claude
// 원본 파일을 읽는 에이전트가 사라진 원본 → 대체 파일 → 옛 UUID 복귀를 어떻게 따라가는지만 본다.
it('keeps the archive searchable and follows only the replacement Claude file after the old UUID returns', async () => {
  const fixture = await nativeHistoryFixture()
  try {
    const peer = fakeNativeHistoryData(id, { backend: 'claude', cwd: fixture.cwd })
    peer.appendArchive('archiveterm')
    peer.appendArchive('answer', 'assistant')
    const data = fakeDataPort(peer.answers)
    const adapter = new ClaudeAdapter()
    const request = { sessionId: id, cwd: fixture.cwd, env: { CLAUDE_CONFIG_DIR: fixture.config } }
    settings.env = request.env
    const read = createNativeHistoryReader({
      data,
      registry: { get: () => adapter }
    } as unknown as AgentContext)
    const uuid = '8ab5ea0b-7ad2-424a-875c-e218a9e4d419'
    const before = historyEntry(uuid, null, 'user', 'archiveterm')
    const answer = historyEntry('e914fc58-b3be-4c9c-96e6-7cf5ebd0cb70', uuid, 'assistant', [
      { type: 'text', text: 'answer' }
    ])
    await fixture.write([before, answer])
    expect((await read(id)).status).toBe('ready')
    await rename(fixture.file, fixture.file + '.saved')
    expect((await adapter.readHistory(request)).status).toBe('missing')
    const recovered = await prepareNativeSession(adapter, request, data)
    if (!recovered.ok || !recovered.value.nativeSessionId) throw Error('Expected a replacement')
    const nativeId = recovered.value.nativeSessionId
    expect(nativeId).not.toBe(id)
    expect(recovered.value).toMatchObject({
      recoveryFreshStart: true,
      recoveryHistory: expect.stringContaining('archiveterm')
    })
    expect((await data.query.nativeRecovery(id))?.native_id).toBe(nativeId)
    const prompt = 'bd546287-d5d4-48db-91f8-060b33318907'
    const reply = '7d659565-4a42-4f87-ab67-f15981c928dd'
    await data.write.nativeRecoveryPrompt(id, prompt, 'currentterm')
    const entries = [
      historyEntry(prompt, null, 'user', 'archiveterm + currentterm'),
      historyEntry(reply, prompt, 'assistant', [{ type: 'text', text: 'replacement answer' }])
    ]
    await writeFile(
      join(dirname(fixture.file), nativeId + '.jsonl'),
      entries
        .map((entry) => JSON.stringify({ ...entry, sessionId: nativeId, cwd: fixture.cwd }))
        .join('\n') + '\n'
    )
    await rename(fixture.file + '.saved', fixture.file)
    await fixture.write([historyEntry(uuid, null, 'user', 'returnedterm'), answer])
    // 옛 UUID 가 돌아와도 대체 파일만 따르고, 복구 접두는 가려서 현재 입력만 돌려준다.
    const reloaded = await read(id)
    expect(reloaded).toMatchObject({
      status: 'ready',
      snapshot: {
        sessionId: id,
        messages: [
          { id: prompt, parts: [{ type: 'text', text: 'currentterm' }] },
          { id: reply, parts: [{ type: 'text', text: 'replacement answer' }] }
        ]
      }
    })
    expect(JSON.stringify(reloaded)).not.toContain('returnedterm')
    expect(await prepareNativeSession(adapter, request, data)).toEqual({
      ok: true,
      value: { nativeSessionId: nativeId }
    })
    expect(peer.state.recovery?.accepted).toBe(1)
  } finally {
    await rm(fixture.root, { recursive: true, force: true })
  }
})
