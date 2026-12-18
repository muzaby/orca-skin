import { describe, expect, it, vi } from 'vitest'
import type { SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import {
  ACP_INTERNAL_ERROR,
  ACP_INVALID_PARAMS,
  ACP_REQUEST_CANCELLED,
  acpPromptUnsent
} from '../common/acp-port'
import { acpPromptRequest } from '../common/acp-prompt'
import type { TurnRequest } from '../common/turn'
import type { LiveTurn } from '../../../node/adapters/common/types'

const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

const sdkState = vi.hoisted(() => ({
  seen: [] as SDKUserMessage[],
  applyFlagSettings: vi.fn<() => Promise<void>>(async () => undefined),
  interrupt: vi.fn(async () => undefined),
  initialMessages: 0,
  wakeFeed: undefined as undefined | (() => void),
  hold: true
}))

vi.mock('@anthropic-ai/claude-agent-sdk', () => ({
  query: (args: { prompt: AsyncIterable<SDKUserMessage> }) => {
    const drainPrompt = (async () => {
      for await (const msg of args.prompt) sdkState.seen.push(msg)
    })()
    void drainPrompt
    return {
      async *[Symbol.asyncIterator]() {
        yield {
          type: 'system',
          subtype: 'init',
          session_id: 's1',
          model: 'm',
          uuid: crypto.randomUUID()
        }
        while (sdkState.hold) {
          await new Promise<void>((resolve) => {
            sdkState.wakeFeed = resolve
          })
        }
      },
      setPermissionMode: async () => undefined,
      setModel: async () => undefined,
      applyFlagSettings: sdkState.applyFlagSettings,
      interrupt: sdkState.interrupt
    }
  }
}))

import { ClaudeAdapter } from './adapter'
import { acpCall, acpNotify, finishTurn, startWithClient } from '../common/acp-records.testfixture'
import { methods } from '../common/acp-sdk'

function baseReq(patch: Partial<TurnRequest> = {}): TurnRequest {
  return {
    sessionId: 's1',
    text: 'hello',
    cwd: '/tmp',
    extensions: { skills: [] },
    ...patch
  }
}

async function openChannel(adapter: ClaudeAdapter, req: TurnRequest): Promise<LiveTurn> {
  sdkState.seen = []
  sdkState.hold = true
  sdkState.applyFlagSettings.mockReset()
  sdkState.applyFlagSettings.mockResolvedValue(undefined)
  const live = await startWithClient(adapter, req)
  void (async () => {
    await finishTurn(live)
  })().catch(() => undefined)
  await tick()
  return live
}

describe('ClaudeAdapter.acp.prompt — 표 C5 (VP-01·09)', () => {
  it('출력 스타일 선호가 다르면 넘기기 전 applyFlagSettings 한 번, 같으면 부르지 않고, 선호 없으면 기본값이다', async () => {
    let style: string | undefined = 'concise'
    const adapter = new ClaudeAdapter(undefined, () => ({ outputStyle: style }) as never)
    const live = await openChannel(adapter, baseReq({ openOnly: true }))
    // 스폰 시점에 concise 적용됨 → 같으면 부르지 않음
    const p1 = acpCall(
      live,
      methods.agent.session.prompt,
      acpPromptRequest('s1', { text: 'first' }, 'k1')
    )
    p1.catch(() => undefined)
    await tick()
    expect(sdkState.applyFlagSettings).not.toHaveBeenCalled()

    // 선호 변경 → 넘기기 전 한 번 호출
    style = 'explanatory'
    const p2 = acpCall(
      live,
      methods.agent.session.prompt,
      acpPromptRequest('s1', { text: 'second' }, 'k2')
    )
    p2.catch(() => undefined)
    await tick()
    expect(sdkState.applyFlagSettings).toHaveBeenCalledTimes(1)
    expect(sdkState.applyFlagSettings).toHaveBeenLastCalledWith({ outputStyle: 'explanatory' })

    // 선호 없음 → 기본값(default)으로 한 번 호출
    style = undefined
    const p3 = acpCall(
      live,
      methods.agent.session.prompt,
      acpPromptRequest('s1', { text: 'third' }, 'k3')
    )
    p3.catch(() => undefined)
    await tick()
    expect(sdkState.applyFlagSettings).toHaveBeenCalledTimes(2)
    expect(sdkState.applyFlagSettings).toHaveBeenLastCalledWith({ outputStyle: 'Concise' })
    live.close()
  })

  it('키가 있으면 SDK uuid 로 쓰고, 키가 없으면 임의 uuid 를 쓴다', async () => {
    const adapter = new ClaudeAdapter()
    const live = await openChannel(adapter, baseReq({ openOnly: true }))
    const p1 = acpCall(
      live,
      methods.agent.session.prompt,
      acpPromptRequest('s1', { text: 'with-key' }, 'explicit-uuid')
    )
    const p2 = acpCall(
      live,
      methods.agent.session.prompt,
      acpPromptRequest('s1', { text: 'no-key' })
    )
    p1.catch(() => undefined)
    p2.catch(() => undefined)
    await tick()
    expect(sdkState.seen).toHaveLength(2)
    expect(sdkState.seen[0].uuid).toBe('explicit-uuid')
    expect(sdkState.seen[1].uuid).toBeTruthy()
    expect(sdkState.seen[1].uuid).not.toBe('explicit-uuid')
    live.close()
  })

  it('openOnly + 복구는 키가 promptUuid 인 prompt 에만 이력과 onPrompt 를 붙이고, openOnly 아니면 이력이 없다', async () => {
    const adapter = new ClaudeAdapter()
    const onPrompt = vi.fn()
    const live = await openChannel(
      adapter,
      baseReq({
        openOnly: true,
        promptUuid: 'main-key',
        recovery: {
          history: '이전 질문',
          freshStart: true,
          onPrompt
        }
      })
    )
    const pPre = acpCall(
      live,
      methods.agent.session.prompt,
      acpPromptRequest('s1', { text: '앞' }, 'pre-key')
    )
    const pMain = acpCall(
      live,
      methods.agent.session.prompt,
      acpPromptRequest('s1', { text: '본' }, 'main-key')
    )
    pPre.catch(() => undefined)
    pMain.catch(() => undefined)
    await tick()
    expect(onPrompt).toHaveBeenCalledTimes(1)
    expect(onPrompt).toHaveBeenCalledWith('main-key')
    expect(String(sdkState.seen[0].message.content)).toBe('앞')
    expect(String(sdkState.seen[1].message.content)).toContain('이전 질문')
    live.close()

    const onPromptNonOpenOnly = vi.fn()
    const live2 = await openChannel(
      adapter,
      baseReq({
        promptUuid: 'main-key',
        recovery: {
          history: '이전 질문',
          freshStart: true,
          onPrompt: onPromptNonOpenOnly
        }
      })
    )
    onPromptNonOpenOnly.mockClear()
    const p2 = acpCall(
      live2,
      methods.agent.session.prompt,
      acpPromptRequest('s1', { text: '본' }, 'main-key')
    )
    p2.catch(() => undefined)
    await tick()
    expect(onPromptNonOpenOnly).not.toHaveBeenCalled()
    expect(String(sdkState.seen[1].message.content)).toBe('본')
    live2.close()
  })

  it('openOnly 면 처음 입력을 넣지 않고, submitInitial 은 불리지 않는다', async () => {
    const adapter = new ClaudeAdapter()
    const live = await openChannel(
      adapter,
      baseReq({
        openOnly: true,
        text: 'initial ignored',
        preludes: [{ ids: ['p1'], uuid: 'p1', text: 'prelude ignored', createdAt: 1 }]
      })
    )
    expect(sdkState.seen).toHaveLength(0)
    live.close()
  })

  it('출력 스타일 적용 중 interrupt·cancel 은 그 prompt 를 -32800 retry 로 거부하고 SDK 에 넘기지 않는다', async () => {
    let releaseStyle!: () => void
    let style = 'concise'
    const adapter = new ClaudeAdapter(undefined, () => ({ outputStyle: style }) as never)
    const live = await openChannel(adapter, baseReq({ openOnly: true }))
    sdkState.applyFlagSettings.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          releaseStyle = resolve
        })
    )
    style = 'explanatory'
    const p = acpCall(
      live,
      methods.agent.session.prompt,
      acpPromptRequest('s1', { text: 'should-cancel' }, 'k-cancel')
    )
    await tick()
    await live.interrupt()
    releaseStyle()
    const err = await p.catch((e) => e)
    expect(acpPromptUnsent(err)).toBe('retry')
    expect((err as { code?: number }).code).toBe(ACP_REQUEST_CANCELLED)
    expect(sdkState.seen).toHaveLength(0)

    // acp.cancel 경로도 동일
    sdkState.applyFlagSettings.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          releaseStyle = resolve
        })
    )
    style = 'formal'
    const p2 = acpCall(
      live,
      methods.agent.session.prompt,
      acpPromptRequest('s1', { text: 'should-cancel-2' }, 'k-cancel-2')
    )
    await tick()
    await acpNotify(live, methods.agent.session.cancel, { sessionId: 's1' })
    releaseStyle()
    const err2 = await p2.catch((e) => e)
    expect(acpPromptUnsent(err2)).toBe('retry')
    expect(sdkState.seen).toHaveLength(0)
    live.close()
  })

  it('넘긴 뒤(echo 전) recovery.onPrompt 시점에 acp.cancel 이 와도 control.handing() 이 handed 를 세웠으므로 거부하지 않는다', async () => {
    const adapter = new ClaudeAdapter()
    const live = await openChannel(
      adapter,
      baseReq({
        openOnly: true,
        promptUuid: 'k-handed',
        recovery: {
          history: 'h',
          freshStart: true,
          onPrompt: () => {
            void acpNotify(live, methods.agent.session.cancel, { sessionId: 's1' })
          }
        }
      })
    )
    const p = acpCall(
      live,
      methods.agent.session.prompt,
      acpPromptRequest('s1', { text: 'handed' }, 'k-handed')
    )
    let rejected = false
    void p.catch(() => {
      rejected = true
    })
    await tick()
    expect(sdkState.seen).toHaveLength(1)
    expect(rejected).toBe(false)
    live.close()
  })

  it('배포 변경 시 restart, 닫힌 스트림은 failed(cause submission_rejected:stream_closed) 다', async () => {
    let changed = false
    const adapter = new ClaudeAdapter({
      global: () => ({}),
      deploymentRevision: () => (changed ? 2 : 1),
      mcpControl: {
        submit: async () => ({ excluded: [] })
      }
    } as never)
    const live = await openChannel(adapter, baseReq({ openOnly: true }))
    changed = true
    const errRestart = await acpCall(
      live,
      methods.agent.session.prompt,
      acpPromptRequest('s1', { text: 'after-change' }, 'k-restart')
    ).catch((e) => e)
    expect(acpPromptUnsent(errRestart)).toBe('restart')
    expect((errRestart as { code?: number }).code).toBe(ACP_REQUEST_CANCELLED)
    live.close()

    const liveClosed = await openChannel(adapter, baseReq({ openOnly: true }))
    liveClosed.close()
    const errClosed = await acpCall(
      liveClosed,
      methods.agent.session.prompt,
      acpPromptRequest('s1', { text: 'closed' }, 'k-closed')
    ).catch((e) => e)
    expect(acpPromptUnsent(errClosed)).toBe('failed')
    expect((errClosed as { code?: number }).code).toBe(ACP_INTERNAL_ERROR)
    // 원인(cause)은 와이어를 건너지 않는다 — 이 시험은 와이어에 실리는 분류(`acpPromptUnsent`)까지만 잠근다.
  })

  it('image 와 resource_link 를 받고 resource 는 -32602 로 거부한다', async () => {
    const adapter = new ClaudeAdapter()
    const live = await openChannel(adapter, baseReq({ openOnly: true }))
    const pOk = acpCall(
      live,
      methods.agent.session.prompt,
      acpPromptRequest('s1', {
        text: '첨부 확인',
        attachmentImages: [
          {
            id: 'img1',
            name: 'shot.png',
            mimeType: 'image/png',
            data: 'AAAA',
            sourceKind: 'clipboard'
          }
        ],
        attachmentTexts: [
          {
            id: 'txt1',
            name: 'note.txt',
            mimeType: 'text/plain',
            sourceKind: 'dialog',
            path: '/tmp/note.txt'
          }
        ]
      })
    )
    pOk.catch(() => undefined)
    await tick()
    expect(sdkState.seen).toHaveLength(1)
    expect(Array.isArray(sdkState.seen[0].message.content)).toBe(true)

    const pBad = acpCall(live, methods.agent.session.prompt, {
      sessionId: 's1',
      prompt: [{ type: 'resource', resource: { uri: 'file:///a', text: 'x' } }]
    } as never)
    const err = await pBad.catch((e) => e)
    expect((err as { code?: number }).code).toBe(ACP_INVALID_PARAMS)
    live.close()
  })

  it('같은 동기 구간의 prompt 둘은 메시지 둘로 넘어간다(묶음 계약은 common 계약 시험 acp-prompt.contract.test.ts 가 잠근다)', async () => {
    const deploymentRevision = vi.fn(() => 1)
    const adapter = new ClaudeAdapter({
      global: () => ({}),
      deploymentRevision
    } as never)
    const live = await openChannel(adapter, baseReq({ openOnly: true }))
    const p1 = acpCall(
      live,
      methods.agent.session.prompt,
      acpPromptRequest('s1', { text: 'one' }, 'b1')
    )
    const p2 = acpCall(
      live,
      methods.agent.session.prompt,
      acpPromptRequest('s1', { text: 'two' }, 'b2')
    )
    p1.catch(() => undefined)
    p2.catch(() => undefined)
    await tick()
    expect(sdkState.seen).toHaveLength(2)
    live.close()
  })
})
