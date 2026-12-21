// 0363 IT-03 · AR-04 — OpenCode 어댑터의 복구 감싸개는 백그라운드 사실 알림도 Orcinus orca 세션으로 바꿔 넘긴다(보호 시험 ·
// 설계 턴 작성, 구현자 수정 불가).
//
// 보존 뒤 복구로 네이티브 id 가 Orcinus orca 세션 id 와 다르면, 채널이 네이티브 id 로 낸 사실 알림은 알림 세션과 사실의
// 세션이 함께 Orcinus orca 세션 id 로 바뀌어 처리기에 닿는다 — 옛 길에서 묶음 경로 바꾸기(`routeNativeSession`)가 사실의
// 세션을 바꾸던 것과 같은 결과다(0362 D-008). 다른 세션의 알림은 그대로 넘긴다(0348 목록 C 와 같은 규칙).
import { describe, expect, it, vi } from 'vitest'
import type { AcpClientPort } from '../../common/acp-port'
import { retentionTransport } from './opencode-retention.testfixture'
import { openCodeChannel } from './channel'

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))
vi.mock('./channel', () => ({
  openCodeChannel: vi.fn(() => ({
    eventBatches: (async function* () {
      yield* []
    })(),
    close: () => undefined
  }))
}))

const FACT = '_com.orcinus-orca/background_fact'
type Note = { sessionId: string; update: Record<string, unknown> }

const fact = (sessionId: string): Record<string, unknown> => ({
  type: 'background.task',
  sessionId,
  source: { generation: 'g1', sequence: 1, receivedAt: 10, replay: false },
  taskId: 'opencode:["job","call-task"]',
  toolUseId: 'call-task',
  phase: 'started',
  patch: { status: 'running', isBackgrounded: true }
})

const note = (sessionId: string): Note => ({
  sessionId,
  update: { sessionUpdate: FACT, fact: fact(sessionId) }
})

describe('0363 IT-03 OpenCode 복구 감싸개의 백그라운드 사실 세션', () => {
  it('네이티브 id 의 사실 알림은 알림 세션과 사실 세션을 함께 바꾸고, 다른 세션의 알림은 그대로 넘긴다', () => {
    const received: Note[] = []
    const client = {
      update: () => undefined,
      extension: (n: Note) => received.push(structuredClone(n))
    } as unknown as AcpClientPort
    retentionTransport(undefined, { global: () => ({}) }).adapter.sendMessage({
      sessionId: 'orcinus-orca-s1',
      nativeSessionId: 'ses_native',
      cwd: 'C:/work',
      text: 'x',
      extensions: { skills: [] },
      acpClient: client
    } as never)
    const request = (
      vi.mocked(openCodeChannel).mock.calls.at(-1) as unknown as [Record<string, unknown>]
    )[0]
    expect(request).toMatchObject({ sessionId: 'ses_native' })
    const passed = request.acpClient as { extension?: (n: Note) => void }
    expect(typeof passed.extension).toBe('function')
    passed.extension!(note('ses_native'))
    passed.extension!(note('ses_other'))
    expect(received).toEqual([
      {
        sessionId: 'orcinus-orca-s1',
        update: { sessionUpdate: FACT, fact: fact('orcinus-orca-s1') }
      },
      { sessionId: 'ses_other', update: { sessionUpdate: FACT, fact: fact('ses_other') } }
    ])
  })
})
