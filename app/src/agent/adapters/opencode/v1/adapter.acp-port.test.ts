// 0348 VP-07 UT — OpenCodeAdapter.sendMessage 가 채널에 주는 세션 경로(목록 C · D-002 · 0366): 복구로 네이티브 id 가 다르면
// 네이티브 id 만 Orcinus orca 세션 id 로 바꾼다. 채널은 흉내다 — 경로가 실제 알림·요청에 걸리는지는 `adapter.background-facts` 와
// `adapter.acp-connection` 이 본다.
import { describe, expect, it, vi } from 'vitest'
import { retentionTransport } from './opencode-retention.testfixture'
import { openCodeChannel } from './channel'

vi.mock('../../../../node/infra/error-report', () => ({ reportError: vi.fn() }))
vi.mock('./channel', () => ({
  openCodeChannel: vi.fn(() => ({ run: async () => ({}), close: () => undefined }))
}))

function opened(request: { sessionId?: string; nativeSessionId: string }): {
  request: Record<string, unknown>
  route: (sessionId: string) => string
} {
  retentionTransport(undefined, { global: () => ({}) }).adapter.sendMessage({
    cwd: 'C:/work',
    text: 'x',
    extensions: { skills: [] },
    ...request
  } as never)
  const [channelRequest, , , , route] = vi.mocked(openCodeChannel).mock.calls.at(-1)!
  return { request: channelRequest as never, route: route! }
}

describe('OpenCode 어댑터 — 알리는 세션 id (0348 목록 C · D-002)', () => {
  it('네이티브 id 가 Orcinus orca 세션 id 와 다르면 네이티브 id 만 바꾼다', () => {
    const { request, route } = opened({
      sessionId: 'orcinus-orca-s1',
      nativeSessionId: 'ses_native'
    })
    // 채널은 네이티브 id 로 돈다 — 나머지 요청 칸은 그대로 실린다.
    expect(request).toMatchObject({ sessionId: 'ses_native', cwd: 'C:/work', text: 'x' })
    expect([route('ses_native'), route('ses_other')]).toEqual(['orcinus-orca-s1', 'ses_other'])
  })

  it('세션 id 가 없는 요청은 네이티브 id 를 그대로 알린다', () => {
    expect(opened({ nativeSessionId: 'ses_bare' }).route('ses_bare')).toBe('ses_bare')
  })
})
