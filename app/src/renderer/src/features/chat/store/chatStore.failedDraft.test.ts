// 0337 EP-6′ ⑦·⑨ — 세션 전 실패 초안의 키 재사용과 실패 초안 판정의 항(verify 2 D-10 · D-12).
import { describe, expect, it } from 'vitest'
import { initialChatState } from '../reducer/chatReducer'
import { chatActions, failedNewChatDraftKey, useChatStore } from './chatStore'
import { installChatStoreHarness } from './chatStore.testHarness'

describe('0337 EP-6′ ⑦ 재전송 키', () => {
  it('이어가기(fork) 초안의 첫 전송은 초안 키가 아니라 새 draft 키를 받는다 (D-10)', () => {
    const { chatSend } = installChatStoreHarness({
      sessionId: 's',
      backend: 'claude',
      loadingSession: false,
      inflight: false
    })
    expect(chatActions.startForkDraft()).toBe(true)
    const forkKey = useChatStore.getState().activeKey
    expect(forkKey.startsWith('draft:')).toBe(true)
    expect(chatActions.send('분기 첫 메시지')).toBe(true)
    const payload = chatSend.mock.calls[0][0]
    expect(payload.forkFrom).toBe('s')
    expect(payload.clientKey.startsWith('draft:')).toBe(true)
    expect(payload.clientKey).not.toBe(forkKey)
  })
})

describe('0337 EP-6′ ⑨ 실패 초안 판정', () => {
  const state = (
    patch: Partial<typeof initialChatState>,
    key = 'draft:a'
  ): Parameters<typeof failedNewChatDraftKey>[0] => ({
    activeKey: key,
    sessions: {
      [key]: {
        ...useChatStore.getState().sessions[useChatStore.getState().activeKey],
        session: { ...initialChatState, inflight: false, sendCount: 1, ...patch }
      }
    }
  })
  it('세션 없음 · inflight 아님 · 시도 1회의 draft 키는 실패 초안이다', () => {
    installChatStoreHarness({ sessionId: null })
    expect(failedNewChatDraftKey(state({ sessionId: null }))).toBe('draft:a')
  })
  it('세션이 생긴 draft 키는 실패 초안이 아니다 (D-12)', () => {
    installChatStoreHarness({ sessionId: null })
    expect(failedNewChatDraftKey(state({ sessionId: 'born' }))).toBeNull()
  })
  it('보낸 적 없는 draft 키는 실패 초안이 아니다 (0367)', () => {
    installChatStoreHarness({ sessionId: null })
    expect(failedNewChatDraftKey(state({ sessionId: null, sendCount: 0 }))).toBeNull()
  })
  it('멈췄어도 첫 보내기가 끝나기 전에는 실패 초안이 아니다 (0367)', () => {
    installChatStoreHarness({ sessionId: null })
    const stopped = (sendStage: (typeof initialChatState)['sendStage']): string | null =>
      failedNewChatDraftKey(state({ sessionId: null, inflight: false, sendStage }))
    expect(stopped('sent')).toBeNull()
    expect(stopped('taken')).toBeNull()
    expect(stopped('stopped')).toBe('draft:a')
  })
})
