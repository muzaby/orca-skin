// 0348 VP-07 UT — OpenCodeAdapter.sendMessage 의 ACP 갱신 세션 id(목록 C · D-002): 복구로 네이티브 id 가 다르면
// 네이티브 id 갱신만 Orcinus orca 세션 id 로 바꿔 넘긴다. 채널은 흉내로 바꿔 넘긴 client 만 본다.
import { describe, expect, it, vi } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../../shared/acp/v2'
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

const channelRequest = (): Record<string, unknown> =>
  (vi.mocked(openCodeChannel).mock.calls.at(-1) as unknown as [Record<string, unknown>])[0]

function adapter(): ReturnType<typeof retentionTransport>['adapter'] {
  return retentionTransport(undefined, { global: () => ({}) }).adapter
}

const note = (sessionId: string): AcpUpdateSessionNotification =>
  ({ sessionId, update: { sessionUpdate: 'state_update', state: 'running' } }) as never

describe('OpenCode 어댑터 — ACP 갱신 세션 id (0348 목록 C · D-002)', () => {
  it('네이티브 id 가 Orcinus orca 세션 id 와 다르면 네이티브 id 갱신만 바꿔 넘긴다', () => {
    const received: AcpUpdateSessionNotification[] = []
    const client: AcpClientPort = { update: (n) => received.push(n) }
    adapter().sendMessage({
      sessionId: 'orcinus-orca-s1',
      nativeSessionId: 'ses_native',
      cwd: 'C:/work',
      text: 'x',
      extensions: { skills: [] },
      acpClient: client
    } as never)
    const request = channelRequest()
    // 채널은 네이티브 id 로 돈다 — 나머지 요청 칸은 그대로 실린다.
    expect(request).toMatchObject({ sessionId: 'ses_native', cwd: 'C:/work', text: 'x' })
    const passed = request.acpClient as AcpClientPort
    passed.update(note('ses_native') as never)
    passed.update(note('ses_other') as never)
    expect(received.map((n) => n.sessionId)).toEqual(['orcinus-orca-s1', 'ses_other'])
    expect(received[0]!.update).toEqual({ sessionUpdate: 'state_update', state: 'running' })
  })

  it('세션 id 가 없는 요청은 갱신 id 를 바꾸지 않는다', () => {
    const received: AcpUpdateSessionNotification[] = []
    const client: AcpClientPort = { update: (n) => received.push(n) }
    adapter().sendMessage({
      sessionId: undefined,
      nativeSessionId: 'ses_bare',
      cwd: 'C:/work',
      text: 'x',
      extensions: { skills: [] },
      acpClient: client
    } as never)
    const passed = channelRequest().acpClient as AcpClientPort
    passed.update(note('ses_bare') as never)
    expect(received.map((n) => n.sessionId)).toEqual(['ses_bare'])
  })

  it('네이티브 id 가 같으면 client 를 그대로 넘긴다', () => {
    const client: AcpClientPort = { update: () => undefined }
    adapter().sendMessage({
      sessionId: 'orcinus-orca-s2',
      nativeSessionId: 'orcinus-orca-s2',
      cwd: 'C:/work',
      text: 'x',
      extensions: { skills: [] },
      acpClient: client
    } as never)
    expect(channelRequest().acpClient).toBe(client)
  })

  it('client 가 없으면 갱신 포트를 만들지 않는다', () => {
    adapter().sendMessage({
      sessionId: 'orcinus-orca-s3',
      nativeSessionId: 'ses_native3',
      cwd: 'C:/work',
      text: 'x',
      extensions: { skills: [] }
    } as never)
    expect(channelRequest().acpClient).toBeUndefined()
  })
})
