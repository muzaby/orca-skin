// 0357 ST-01 · SD-01 — 처리기는 작업 중지를 ACP 요청으로, 백그라운드로 보내기를 Orcinus orca 확장 요청으로 낸다(보호
// 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 처리기의 `stopTask(작업 id)`(패널 중지 · 하위 에이전트 중지 · 턴 중단 정리가 모두 부른다)는 채널이 알린 갱신에서 그 작업의
// ACP 대상을 찾는다: 터미널(id = 작업 id) → `terminal/cancel` · 합성 도구 호출(`task:<작업 id>`) → `tool_call/cancel` · 하위
// 세션(작업 `_meta` 의 taskId) → 그 하위 세션의 `session/cancel`. cancel 능력을 알렸고 아직 끝나지 않은 대상만이고, 없으면
// 멈출 수 없다(거부 — 문구 'This task cannot be stopped' 는 하위 에이전트 카드가 원문으로 보인다). `backgroundTask(도구
// 호출 id)` 는 확장 요청 `_com.orcinus-orca/tool_call/background`(그 도구 호출의 세션)다 — 채널·세션을 모르거나 확장이
// 없거나 거부하면 false. 지금 길 어댑터(포트 prompt 를 알리지 않는 어댑터)는 어댑터 함수 그대로다(ADR-025).
// 0364(S-12): 흉내 채널은 응답의 끝을 옛 이벤트 묶음 대신 ACP `state_update` 로 알린다.
// 0366(S-12): 요청과 갱신은 SDK 연결로 오간다 — `update` 는 낸 것이 처리기에 닿은 뒤에 풀린다.

import { describe, expect, it, vi } from 'vitest'
import type { AcpSessionUpdate } from '../../../shared/acp/v2'
import { fakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

type Channel = ReturnType<RuntimeSessionAdapter['sendMessage']>

const TASK = 'com.orcinus-orca/task'

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function fixture(options: { acpPrompt?: boolean; extension?: boolean } = {}) {
  const port = {
    cancel: vi.fn(async () => {}),
    cancelTerminal: vi.fn(async () => ({})),
    cancelToolCall: vi.fn(async () => ({})),
    extension: vi.fn(async () => ({ backgrounded: true }))
  }
  const legacy = {
    stopTask: vi.fn(async () => {}),
    backgroundTask: vi.fn(async () => true)
  }
  const { agent, client, settled } = fakeAcpAgent({
    prompt: async () => ({ messageId: 'm1' }),
    cancel: port.cancel,
    cancelTerminal: port.cancelTerminal,
    cancelToolCall: port.cancelToolCall,
    ...(options.extension === false ? {} : { extension: port.extension })
  })
  const open = (): Channel => {
    let finish!: () => void
    const closed = new Promise<void>((resolve) => {
      finish = resolve
    })
    return {
      agent,
      run: async () => {
        await closed
        return { unbound: [] }
      },
      close: () => finish(),
      pushTurn: async () => ({ kind: 'accepted' }),
      setPermissionMode: async () => {},
      setModel: async () => {},
      stopTask: legacy.stopTask,
      backgroundTask: legacy.backgroundTask
    } as unknown as Channel
  }
  const adapter = {
    id: 'claude',
    ...(options.acpPrompt === false ? {} : { acpPrompt: true as const }),
    complete: async () => '',
    sendMessage: open,
    classifyError: (error: unknown) => makeClassifiedError('stream_error', String(error))
  } as RuntimeSessionAdapter
  const runtime = new SessionRuntime(adapter, 'persistent')
  const start = async (): Promise<void> => {
    void (async () => {
      for await (const _ of runtime.send({
        sessionId: 's1',
        text: 'main text',
        promptUuid: 'main',
        cwd: '/w',
        extensions: { skills: [] }
      }))
        void _
    })()
    await settled()
  }
  const update = (update: AcpSessionUpdate, sessionId = 's1'): Promise<void> => {
    client.update({ sessionId, update })
    return settled()
  }
  const finish = async (): Promise<void> => {
    await update({ sessionUpdate: 'state_update', state: 'running' })
    await update({ sessionUpdate: 'state_update', state: 'idle', stopReason: 'end_turn' })
  }
  return { runtime, port, legacy, start, update, finish }
}

describe('0357 ST-01 처리기의 작업 중지와 백그라운드로 보내기', () => {
  it('작업 id 의 ACP 대상을 찾아 terminal/cancel · tool_call/cancel · 하위 세션 session/cancel 로 멈춘다', async () => {
    const f = fixture()
    await f.start()
    await f.update({
      sessionUpdate: 'terminal_update',
      terminalId: 'b1',
      capabilities: { cancel: {} }
    })
    await f.update({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'task:w1',
      title: 'flow',
      kind: 'other',
      status: 'in_progress',
      capabilities: { cancel: {} }
    })
    await f.update({
      sessionUpdate: 'subagent_update',
      sessionId: 'subagent:toolu_a',
      capabilities: { cancel: {} },
      _meta: { [TASK]: { phase: 'started', taskId: 'a7' } }
    })
    await f.runtime.stopTask('b1')
    await f.runtime.stopTask('w1')
    await f.runtime.stopTask('a7')
    expect(f.port.cancelTerminal).toHaveBeenCalledWith({
      sessionId: 's1',
      terminalId: 'b1'
    })
    expect(f.port.cancelToolCall).toHaveBeenCalledWith({
      sessionId: 's1',
      toolCallId: 'task:w1'
    })
    expect(f.port.cancel).toHaveBeenCalledWith({
      sessionId: 'subagent:toolu_a'
    })
    expect(f.legacy.stopTask).not.toHaveBeenCalled()
    await f.finish()
  })

  it('cancel 능력을 알리지 않았거나 · 끝났거나 · 모르는 작업은 멈출 수 없다(거부)', async () => {
    const f = fixture()
    await f.start()
    await f.update({ sessionUpdate: 'terminal_update', terminalId: 'quiet' })
    await f.update({
      sessionUpdate: 'terminal_update',
      terminalId: 'b1',
      capabilities: { cancel: {} }
    })
    await f.update({
      sessionUpdate: 'terminal_update',
      terminalId: 'b1',
      exitStatus: {},
      capabilities: null
    })
    await f.update({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'task:w1',
      status: 'in_progress',
      capabilities: { cancel: {} }
    })
    await f.update({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'task:w1',
      status: 'failed'
    })
    await f.update({
      sessionUpdate: 'subagent_update',
      sessionId: 'subagent:toolu_a',
      capabilities: { cancel: {} },
      _meta: { [TASK]: { phase: 'started', taskId: 'a7' } }
    })
    await f.update({
      sessionUpdate: 'subagent_update',
      sessionId: 'subagent:toolu_a',
      state: { state: 'idle', stopReason: 'end_turn' },
      _meta: { [TASK]: { phase: 'settled', taskId: 'a7' } }
    })
    for (const taskId of ['quiet', 'b1', 'w1', 'a7', 'nobody'])
      await expect(f.runtime.stopTask(taskId)).rejects.toThrow('This task cannot be stopped')
    expect(f.port.cancelTerminal).not.toHaveBeenCalled()
    expect(f.port.cancelToolCall).not.toHaveBeenCalled()
    expect(f.port.cancel).not.toHaveBeenCalled()
    expect(f.legacy.stopTask).not.toHaveBeenCalled()
    await f.finish()
  })

  it('백그라운드로 보내기는 확장 요청이고, 채널·세션을 모르거나 확장이 없거나 거부하면 false 다', async () => {
    const f = fixture()
    expect(await f.runtime.backgroundTask('toolu_a')).toBe(false)
    await f.start()
    expect(await f.runtime.backgroundTask('toolu_a')).toBe(false)
    expect(f.port.extension).not.toHaveBeenCalled()
    await f.update({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'toolu_a',
      title: 'Agent',
      name: 'Agent',
      kind: 'other',
      status: 'in_progress'
    })
    expect(await f.runtime.backgroundTask('toolu_a')).toBe(true)
    expect(f.port.extension).toHaveBeenCalledWith({
      method: '_com.orcinus-orca/tool_call/background',
      params: { sessionId: 's1', toolCallId: 'toolu_a' }
    })
    f.port.extension.mockResolvedValueOnce({ backgrounded: false })
    expect(await f.runtime.backgroundTask('toolu_a')).toBe(false)
    f.port.extension.mockRejectedValueOnce(new Error('unknown method'))
    expect(await f.runtime.backgroundTask('toolu_a')).toBe(false)
    expect(f.legacy.backgroundTask).not.toHaveBeenCalled()
    await f.finish()
    const bare = fixture({ extension: false })
    await bare.start()
    expect(await bare.runtime.backgroundTask('toolu_a')).toBe(false)
    expect(bare.legacy.backgroundTask).not.toHaveBeenCalled()
    await bare.finish()
  })

  it('지금 길 어댑터는 어댑터 함수 그대로다', async () => {
    const f = fixture({ acpPrompt: false })
    await f.start()
    await f.runtime.stopTask('b1')
    expect(await f.runtime.backgroundTask('toolu_a')).toBe(true)
    expect(f.legacy.stopTask).toHaveBeenCalledWith('b1')
    expect(f.legacy.backgroundTask).toHaveBeenCalledWith('toolu_a')
    expect(f.port.cancelTerminal).not.toHaveBeenCalled()
    expect(f.port.extension).not.toHaveBeenCalled()
    await f.finish()
  })
})
