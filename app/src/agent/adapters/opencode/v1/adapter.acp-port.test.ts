// 0348 VP-07 UT — OpenCodeAdapter.sendMessage 의 ACP 갱신 세션 id(목록 C · D-002): 복구로 네이티브 id 가 다르면
// 네이티브 id 갱신만 Orcinus orca 세션 id 로 바꿔 넘긴다. 채널은 흉내로 바꾸고, 채널이 받은 ACP 싱크(다섯째 인자)로
// 낸 갱신이 어떤 id 로 나가는지 본다(0362 — 요청에 client 를 싣지 않는다).
import { describe, expect, it, vi } from 'vitest'
import type { AcpUpdateSessionNotification } from '../../../../shared/acp/v2'
import type { AcpClientSink } from '../../common/acp-port'
import type { AcpSink } from '../../common/acp-connection'
import { retentionTransport } from './opencode-retention.testfixture'
import { openCodeChannel } from './channel'

const seen = vi.hoisted(() => ({
  received: [] as AcpUpdateSessionNotification[],
  inner: undefined as AcpClientSink | undefined
}))

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))
vi.mock('./channel', () => ({
  openCodeChannel: vi.fn(() => ({ close: () => undefined }))
}))
// 어댑터가 만드는 ACP 싱크의 바깥쪽 client — 받은 갱신을 기록한다(바인딩은 시험에서 필요 없다).
vi.mock('../../common/acp-connection', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../common/acp-connection')>()),
  createAcpSink: (): AcpSink => {
    const sink = {
      update: (note: AcpUpdateSessionNotification) => void seen.received.push(note)
    } as unknown as AcpClientSink
    seen.inner = sink
    return { sink, bind: () => undefined }
  }
}))

const channelRequest = (): Record<string, unknown> =>
  vi.mocked(openCodeChannel).mock.calls.at(-1)![0] as unknown as Record<string, unknown>
const channelAcp = (): AcpSink => vi.mocked(openCodeChannel).mock.calls.at(-1)![4]

function adapter(): ReturnType<typeof retentionTransport>['adapter'] {
  return retentionTransport(undefined, { global: () => ({}) }).adapter
}

const note = (sessionId: string): AcpUpdateSessionNotification =>
  ({ sessionId, update: { sessionUpdate: 'state_update', state: 'running' } }) as never

describe('OpenCode 어댑터 — ACP 갱신 세션 id (0348 목록 C · D-002)', () => {
  it('네이티브 id 가 Orcinus orca 세션 id 와 다르면 네이티브 id 갱신만 바꿔 넘긴다', () => {
    vi.mocked(openCodeChannel).mockClear()
    seen.received.length = 0
    adapter().sendMessage({
      sessionId: 'orcinus-orca-s1',
      nativeSessionId: 'ses_native',
      cwd: 'C:/work',
      text: 'x',
      extensions: { skills: [] }
    } as never)
    // 채널은 네이티브 id 로 돈다 — 나머지 요청 칸은 그대로 실린다.
    expect(channelRequest()).toMatchObject({ sessionId: 'ses_native', cwd: 'C:/work', text: 'x' })
    const sink = channelAcp().sink
    sink.update(note('ses_native') as never)
    sink.update(note('ses_other') as never)
    expect(seen.received.map((n) => n.sessionId)).toEqual(['orcinus-orca-s1', 'ses_other'])
    expect(seen.received[0]!.update).toEqual({ sessionUpdate: 'state_update', state: 'running' })
  })

  it('세션 id 가 없는 요청은 갱신 id 를 바꾸지 않는다', () => {
    vi.mocked(openCodeChannel).mockClear()
    seen.received.length = 0
    adapter().sendMessage({
      sessionId: undefined,
      nativeSessionId: 'ses_bare',
      cwd: 'C:/work',
      text: 'x',
      extensions: { skills: [] }
    } as never)
    channelAcp().sink.update(note('ses_bare') as never)
    expect(seen.received.map((n) => n.sessionId)).toEqual(['ses_bare'])
  })

  it('네이티브 id 가 같으면 ACP 싱크를 그대로 넘긴다', () => {
    vi.mocked(openCodeChannel).mockClear()
    adapter().sendMessage({
      sessionId: 'orcinus-orca-s2',
      nativeSessionId: 'orcinus-orca-s2',
      cwd: 'C:/work',
      text: 'x',
      extensions: { skills: [] }
    } as never)
    expect(channelAcp().sink).toBe(seen.inner)
  })

  it('요청에는 client 를 싣지 않는다 — 갱신은 채널이 받은 ACP 싱크로만 간다', () => {
    vi.mocked(openCodeChannel).mockClear()
    adapter().sendMessage({
      sessionId: 'orcinus-orca-s3',
      nativeSessionId: 'ses_native3',
      cwd: 'C:/work',
      text: 'x',
      extensions: { skills: [] }
    } as never)
    expect(channelRequest()).not.toHaveProperty('acpClient')
  })
})
