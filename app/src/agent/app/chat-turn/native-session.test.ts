import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NativeHistoryResult } from '../../../node/adapters/common/native-history'
import { recoveredPrompt } from '../../../node/adapters/common/recovery'
import {
  archivePrompt,
  recoveryFitsContext,
  restoreRecoveryResult
} from '../../../node/features/history/native-recovery'
import type { AgentContext } from '../context'
import {
  fakeDataPort,
  fakeNativeHistoryData,
  withFakeData,
  type FakeDataPort,
  type FakeNativeHistoryData
} from '../context.testfixture'
import { prepareNativeSession } from './native-session'
import { resolveTurn } from './resolve-turn'
import { passthroughRuntimeConfig } from '../../../node/app/runtime-config.testfixture'

vi.mock('../../../node/infra/ipc/send', () => ({ sendChatEvent: vi.fn() }))
vi.mock('../../../node/infra/config/oo-config', () => ({ appEnv: () => ({ APP_ENV: 'app' }) }))

// 데이터 호스트 쪽(저장소·검색·표시 병합)은 가짜다 — 그쪽은 데이터 시험이 본다. 여기서는 에이전트가 묻고 쓰는 것만 본다.
let peer: FakeNativeHistoryData
const request = { sessionId: 'orcinus-orca-session', cwd: 'C:/work' }
const missing = { status: 'missing', message: 'Expired' } as const
const cwd = (): string => 'C:/work'
const portOf = (data: FakeNativeHistoryData): FakeDataPort => fakeDataPort(data.answers)
const texts = (): string[] => peer.texts()
function native(messages: Array<{ id: string; text: string }>): NativeHistoryResult {
  return {
    status: 'ready',
    snapshot: {
      sessionId: 'native-new',
      cwd: cwd(),
      sourceKey: 'native-file',
      revision: 'revision',
      messages: messages.map(({ id, text }) => ({
        id,
        role: 'user',
        createdAt: 1,
        parts: [{ type: 'text', text }]
      }))
    }
  }
}
beforeEach(() => {
  peer = fakeNativeHistoryData(request.sessionId, { cwd: cwd() })
  peer.appendArchive('archivedquestion')
  peer.appendArchive('archivedanswer', 'assistant')
})

describe('native retention recovery through the migrated archive', () => {
  it('displays and recovers a separated snapshot after the native source is deleted without reading raw', async () => {
    // 데이터 호스트가 분리해 둔 스냅샷(원본 레코드는 따로) — 보관 대화에는 그 메시지가 이미 보인다.
    peer.appendArchive('retained source question')
    const value = native([{ id: 'retained', text: 'retained source question' }])
    if (value.status !== 'ready') throw new Error('snapshot required')
    peer.state.snapshot = {
      snapshot: { ...value.snapshot, sessionId: request.sessionId },
      raw: [{ original: 'retained raw' }]
    }
    const displayed = texts()
    expect(displayed).toContain('retained source question')
    const data = portOf(peer)
    const result = await prepareNativeSession(
      {
        readHistory: async () => missing,
        recoverSession: async () => ({ sessionId: 'replacement', freshStart: false })
      },
      request,
      data
    )
    expect(result).toMatchObject({
      ok: true,
      value: {
        nativeSessionId: 'replacement',
        recoveryHistory: expect.stringContaining('retained source question')
      }
    })
    expect(texts()).toEqual(displayed)
    expect(data.calls.map((call) => call.op)).not.toContain('nativeHistoryRaw')
  })
  it('passes a stored snapshot and matching cursor on cold resume, but bypasses them for unsettled recovery', async () => {
    const value = native([{ id: 'existing', text: 'archive' }])
    if (value.status !== 'ready') throw new Error('snapshot required')
    const snapshot = { ...value.snapshot, sessionId: request.sessionId }
    const cursor = {
      version: 1 as const,
      sourceKey: snapshot.sourceKey,
      revision: snapshot.revision,
      checkpoint: { sequence: 1 }
    }
    peer.state.snapshot = { snapshot, cursor }
    const readHistory = vi.fn(async (): Promise<NativeHistoryResult> => ({ status: 'unchanged' }))
    expect((await prepareNativeSession({ readHistory }, request, portOf(peer))).ok).toBe(true)
    expect(readHistory).toHaveBeenLastCalledWith({
      ...request,
      previous: { snapshot, cursor, raw: expect.any(Function) }
    })
    peer.state.recovery = {
      native_id: 'replacement',
      archive_json: '[]',
      local_frontier: 0,
      fresh_start: 0,
      prompt_id: null,
      prompt_text: null,
      accepted: 0
    }
    await prepareNativeSession({ readHistory }, request, portOf(peer))
    expect(readHistory).toHaveBeenLastCalledWith({
      ...request,
      sessionId: 'replacement',
      previous: undefined
    })
  })
  it('uses the selected engine model context limit before creating a replacement', async () => {
    const adapter = {
      id: 'opencode' as const,
      agentSpawnEnv: () => ({}),
      readHistory: vi.fn(async () => missing),
      recoverSession: vi.fn(async () => ({ sessionId: 'replacement', freshStart: false }))
    }
    const entry = { key: 'opencode-local', harnessId: 'opencode', modelProviderId: 'local' }
    const ctx = withFakeData(
      {
        ...passthroughRuntimeConfig(),
        mcp: { resolver: () => () => undefined },
        harnessSettings: {
          list: () => [
            {
              ...entry,
              models: [{ model: 'local/large', isDefault: true }, { model: 'local/small' }]
            }
          ]
        },
        harnessRuntime: {
          resolve: async () => ({
            ...entry,
            runtimeEnv: {},
            settings: {
              settings: {
                provider: {
                  local: {
                    models: {
                      large: { limit: { context: 200000 } },
                      small: { limit: { context: 100 } }
                    }
                  }
                }
              }
            }
          })
        }
      },
      peer.answers
    ) as unknown as AgentContext
    const payload = {
      sessionId: request.sessionId,
      text: 'new request',
      agentKind: 'code',
      projectId: null,
      providerKey: entry.key,
      modelFamily: 'local/small'
    } as never
    const supervisor = { hasSession: () => false, peekRuntime: () => undefined } as never
    expect(await resolveTurn(ctx, supervisor, adapter, payload)).toMatchObject({ ok: false })
    expect(adapter.recoverSession).not.toHaveBeenCalled()
    expect(peer.state.recovery).toBeUndefined()
    expect(texts()).toEqual(['archivedquestion', 'archivedanswer'])
    expect(
      await resolveTurn(ctx, supervisor, adapter, {
        ...(payload as object),
        modelFamily: 'local/large'
      } as never)
    ).toMatchObject({ ok: true })
    expect(adapter.recoverSession).toHaveBeenCalledOnce()
  })
  it('bounds the complete UTF-8 recovery prompt including new text and attachments', () => {
    const history = archivePrompt(peer.state.archive)
    const text = '한글 입력'
    const bytes = Buffer.byteLength(recoveredPrompt(history, text))
    expect(recoveryFitsContext(history, text, bytes / 0.8)).toBe(true)
    expect(recoveryFitsContext(history, text, (bytes - 1) / 0.8)).toBe(false)
    expect(recoveryFitsContext(history, text, bytes / 0.8, 'attachment')).toBe(false)
  })

  it('rejects oversized recovery before creation and preserves the archive and receipt on retry', async () => {
    const adapter = {
      readHistory: vi.fn(async (): Promise<NativeHistoryResult> => missing),
      recoverSession: vi.fn(async () => ({ sessionId: 'replacement', freshStart: false }))
    }
    const original = texts()
    const input = { text: 'new input', contextWindow: 100 }
    const blocked = await prepareNativeSession(adapter, request, portOf(peer), input)
    expect(blocked).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining('입력 한도') }
    })
    expect(adapter.recoverSession).not.toHaveBeenCalled()
    expect(peer.state.recovery).toBeUndefined()
    expect(texts()).toEqual(original)
    expect(
      (
        await prepareNativeSession(adapter, request, portOf(peer), {
          ...input,
          contextWindow: 200000
        })
      ).ok
    ).toBe(true)
    const before = peer.state.recovery
    adapter.readHistory.mockResolvedValue(native([]))
    adapter.recoverSession.mockClear()
    expect((await prepareNativeSession(adapter, request, portOf(peer), input)).ok).toBe(false)
    expect(adapter.recoverSession).not.toHaveBeenCalled()
    expect(peer.state.recovery).toEqual(before)
    expect(texts()).toEqual(original)
  })

  it('passes new input and additional context through resolve before native recovery', async () => {
    const adapter = {
      id: 'opencode' as const,
      agentSpawnEnv: () => ({}),
      readHistory: vi.fn(async () => missing),
      recoverSession: vi.fn(async () => ({ sessionId: 'replacement', freshStart: false }))
    }
    const ctx = withFakeData(
      {
        ...passthroughRuntimeConfig(),
        harnessSettings: { list: () => [] },
        mcp: { resolver: () => () => undefined }
      },
      peer.answers
    ) as unknown as AgentContext
    const payload = {
      sessionId: request.sessionId,
      text: 'x'.repeat(80000),
      agentKind: 'code',
      projectId: null
    } as never
    const supervisor = { hasSession: () => false, peekRuntime: () => undefined } as never
    expect(await resolveTurn(ctx, supervisor, adapter, payload, 'a'.repeat(80000))).toMatchObject({
      ok: false
    })
    expect(adapter.recoverSession).not.toHaveBeenCalled()
    expect(texts()).toEqual(['archivedquestion', 'archivedanswer'])
  })
  it('carries cold-resume recovery through provider resolution while keeping the visible input unchanged', async () => {
    const adapter = {
      id: 'opencode' as const,
      agentSpawnEnv: () => ({}),
      readHistory: vi.fn(async () => missing),
      recoverSession: vi.fn(async () => ({ sessionId: 'native-new', freshStart: false }))
    }
    const ctx = withFakeData(
      {
        ...passthroughRuntimeConfig(),
        harnessSettings: { list: () => [] },
        mcp: { resolver: () => () => undefined }
      },
      peer.answers
    ) as unknown as AgentContext
    const result = await resolveTurn(
      ctx,
      { hasSession: () => false, peekRuntime: () => undefined } as never,
      adapter,
      {
        sessionId: request.sessionId,
        text: 'visible input',
        agentKind: 'code',
        projectId: null
      } as never
    )
    expect(result).toMatchObject({
      ok: true,
      value: {
        effectiveText: 'visible input',
        native: {
          nativeSessionId: 'native-new',
          recoveryFreshStart: false,
          recoveryHistory: expect.stringContaining('archivedanswer')
        }
      }
    })
    expect(adapter.readHistory).toHaveBeenCalledWith(expect.objectContaining(request))
    expect(adapter.recoverSession).toHaveBeenCalledOnce()
  })
  it('persists a replacement across restart and settles its receipt through the real history writer', async () => {
    const adapter = {
      readHistory: vi.fn(async (): Promise<NativeHistoryResult> => missing),
      recoverSession: vi.fn(async () => ({ sessionId: 'native-new', freshStart: false }))
    }
    const data = portOf(peer)
    await prepareNativeSession(adapter, request, data)
    await data.write.nativeRecoveryPrompt(request.sessionId, 'receipt', 'only new input')
    // 다시 시작한 뒤에도 저장된 대체 identity 와 영수증이 이어진다 — 저장 자체는 데이터 시험(recovery-receipt)이 본다.
    const restarted = peer.restart()
    expect(restarted.state.recovery).toMatchObject({
      native_id: 'native-new',
      prompt_id: 'receipt',
      accepted: 0
    })
    expect(restarted.texts()).toEqual(['archivedquestion', 'archivedanswer'])
    // 기록기가 그 메시지 번호로 사용자 행을 기록하면 데이터 호스트가 영수증을 정산한다.
    restarted.state.recovery = { ...restarted.state.recovery!, accepted: 1 }
    adapter.readHistory.mockResolvedValue(native([]))
    expect(await prepareNativeSession(adapter, request, portOf(restarted))).toEqual({
      ok: true,
      value: { nativeSessionId: 'native-new' }
    })
    expect(adapter.readHistory).toHaveBeenLastCalledWith(
      expect.objectContaining({ sessionId: 'native-new' })
    )
    expect(adapter.recoverSession).toHaveBeenCalledOnce()
  })
  it('replaces only a confirmed missing native identity and retains the transcript and search once', async () => {
    const recoverSession = vi.fn(async () => ({ sessionId: 'native-new', freshStart: false }))
    const result = await prepareNativeSession(
      { readHistory: async () => missing, recoverSession },
      request,
      portOf(peer)
    )
    expect(result).toEqual({
      ok: true,
      value: {
        nativeSessionId: 'native-new',
        recoveryFreshStart: false,
        recoveryHistory: expect.stringContaining('archivedanswer')
      }
    })
    expect(texts()).toEqual(['archivedquestion', 'archivedanswer'])
    expect(peer.state.backend).toBe('opencode')
    expect(peer.state.recovery?.native_id).toBe('native-new')
    expect(peer.state.snapshot).toBeUndefined()
    const readHistory = vi.fn(async () => native([]))
    expect(
      await prepareNativeSession({ readHistory, recoverSession }, request, portOf(peer))
    ).toMatchObject({
      ok: true,
      value: {
        nativeSessionId: 'native-new',
        recoveryHistory: expect.stringContaining('archivedquestion')
      }
    })
    expect(readHistory).toHaveBeenCalledWith(expect.objectContaining({ sessionId: 'native-new' }))
    expect(recoverSession).toHaveBeenCalledTimes(1)
  })

  it('keeps the recovery prefix out of native reload and does not refeed it after acceptance', async () => {
    const adapter = {
      readHistory: vi.fn(async (): Promise<NativeHistoryResult> => missing),
      recoverSession: vi.fn(async () => ({ sessionId: 'native-new', freshStart: false }))
    }
    const data = portOf(peer)
    await prepareNativeSession(adapter, request, data)
    await data.write.nativeRecoveryPrompt(request.sessionId, 'first-prompt', 'new request')
    const restored = restoreRecoveryResult(
      native([{ id: 'first-prompt', text: 'ARCHIVE PREFIX + new request' }]),
      request.sessionId,
      peer.state.recovery
    )
    // 데이터 쪽 갱신이 이 결과를 저장하면 보관 대화에는 가려진 입력만 보인다.
    expect(restored).toMatchObject({
      status: 'ready',
      snapshot: {
        sessionId: request.sessionId,
        messages: [{ id: 'first-prompt', parts: [{ type: 'text', text: 'new request' }] }]
      }
    })
    peer.appendArchive('new request')
    expect(texts()).toEqual(['archivedquestion', 'archivedanswer', 'new request'])
    adapter.readHistory.mockResolvedValue(
      native([{ id: 'first-prompt', text: 'ARCHIVE PREFIX + new request' }])
    )
    expect(await prepareNativeSession(adapter, request, portOf(peer))).toEqual({
      ok: true,
      value: { nativeSessionId: 'native-new' }
    })
    expect(peer.state.recovery?.accepted).toBe(1)
    // A second expiry archives both generations, with no duplicated first-generation rows.
    adapter.readHistory.mockResolvedValue(missing)
    adapter.recoverSession.mockResolvedValue({ sessionId: 'native-newer', freshStart: false })
    const again = await prepareNativeSession(adapter, request, portOf(peer))
    expect(again).toMatchObject({
      ok: true,
      value: {
        nativeSessionId: 'native-newer',
        recoveryHistory: expect.stringContaining('new request')
      }
    })
    expect(texts()).toEqual(['archivedquestion', 'archivedanswer', 'new request'])
    expect(peer.state.snapshot).toBeUndefined()
  })

  it.each(['unavailable', 'migration-required'] as const)(
    'does not create a session for %s',
    async (status) => {
      const recoverSession = vi.fn()
      const result = await prepareNativeSession(
        { readHistory: async () => ({ status, message: 'Unavailable' }), recoverSession },
        request,
        portOf(peer)
      )
      expect(result.ok).toBe(false)
      expect(recoverSession).not.toHaveBeenCalled()
      expect(texts()).toEqual(['archivedquestion', 'archivedanswer'])
    }
  )

  it('retains the archive when native creation fails or a concurrent write invalidates preparation', async () => {
    const adapter = {
      readHistory: async () => missing,
      recoverSession: vi.fn(async () => {
        throw new Error('offline')
      })
    }
    expect((await prepareNativeSession(adapter, request, portOf(peer))).ok).toBe(false)
    expect(peer.state.recovery).toBeUndefined()
    const result = await prepareNativeSession(
      {
        readHistory: async () => missing,
        recoverSession: async () => {
          peer.appendArchive('concurrent message')
          return { sessionId: 'unused-native', freshStart: false }
        }
      },
      request,
      portOf(peer)
    )
    expect(result.ok).toBe(false)
    expect(peer.state.recovery).toBeUndefined()
    expect(texts()).toEqual(['archivedquestion', 'archivedanswer', 'concurrent message'])
  })

  it('notifies onNativeHistory(true) while readHistory is pending and onNativeHistory(false) when settled', async () => {
    const gate = Promise.withResolvers<void>()
    const adapter = {
      id: 'opencode' as const,
      agentSpawnEnv: () => ({}),
      readHistory: vi.fn(async (): Promise<NativeHistoryResult> => {
        await gate.promise
        return { status: 'unchanged' }
      }),
      recoverSession: vi.fn()
    }
    const ctx = withFakeData(
      {
        ...passthroughRuntimeConfig(),
        mcp: { resolver: () => () => undefined },
        harnessSettings: { list: () => [] }
      },
      peer.answers
    ) as unknown as AgentContext
    const payload = {
      sessionId: request.sessionId,
      text: 'resume prompt',
      agentKind: 'code',
      projectId: null
    } as never
    const supervisor = { hasSession: () => false, peekRuntime: () => undefined } as never
    const calls: boolean[] = []

    const pending = resolveTurn(ctx, supervisor, adapter, payload, '', {
      onNativeHistory: (checking) => calls.push(checking)
    })
    await vi.waitFor(() => expect(adapter.readHistory).toHaveBeenCalledOnce())
    expect(calls).toEqual([true])

    gate.resolve()
    const resolved = await pending
    expect(resolved.ok).toBe(true)
    expect(calls).toEqual([true, false])
  })

  it('still calls onNativeHistory(false) in finally when readHistory rejects', async () => {
    const adapter = {
      id: 'opencode' as const,
      agentSpawnEnv: () => ({}),
      readHistory: vi.fn(async (): Promise<NativeHistoryResult> => {
        throw new Error('history read failed')
      }),
      recoverSession: vi.fn()
    }
    const ctx = withFakeData(
      {
        ...passthroughRuntimeConfig(),
        mcp: { resolver: () => () => undefined },
        harnessSettings: { list: () => [] }
      },
      peer.answers
    ) as unknown as AgentContext
    const payload = {
      sessionId: request.sessionId,
      text: 'resume prompt',
      agentKind: 'code',
      projectId: null
    } as never
    const supervisor = { hasSession: () => false, peekRuntime: () => undefined } as never
    const calls: boolean[] = []

    const resolved = await resolveTurn(ctx, supervisor, adapter, payload, '', {
      onNativeHistory: (checking) => calls.push(checking)
    })
    expect(resolved.ok).toBe(false)
    expect(calls).toEqual([true, false])
  })

  it('does not call onNativeHistory when supervisor.peekRuntime is already present', async () => {
    const adapter = {
      id: 'opencode' as const,
      agentSpawnEnv: () => ({}),
      readHistory: vi.fn(async (): Promise<NativeHistoryResult> => ({ status: 'unchanged' })),
      recoverSession: vi.fn()
    }
    const ctx = withFakeData(
      {
        ...passthroughRuntimeConfig(),
        mcp: { resolver: () => () => undefined },
        harnessSettings: { list: () => [] }
      },
      peer.answers
    ) as unknown as AgentContext
    const payload = {
      sessionId: request.sessionId,
      text: 'warm resume prompt',
      agentKind: 'code',
      projectId: null
    } as never
    const supervisor = { hasSession: () => false, peekRuntime: () => ({}) } as never
    const calls: boolean[] = []

    const resolved = await resolveTurn(ctx, supervisor, adapter, payload, '', {
      onNativeHistory: (checking) => calls.push(checking)
    })
    expect(resolved.ok).toBe(true)
    expect(calls).toEqual([])
    expect(adapter.readHistory).not.toHaveBeenCalled()
  })
})
