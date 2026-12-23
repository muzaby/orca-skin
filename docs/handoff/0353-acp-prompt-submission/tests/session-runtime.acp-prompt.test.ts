// 0353 ST-01 · SD-01 — 처리기는 모든 입력을 포트 `session/prompt` 로 보낸다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 포트 prompt 를 알리는 어댑터(`acpPrompt`)에는 채널을 열기만 하고(`openOnly`) 프렐류드 → 본 프롬프트를 prompt 로
// 보내며, 보내는 순간 전달됨이다(D-003 — 삽입을 기다리지 않는다). 이어지는 턴도 prompt 하나다. 넘기기 전 거부는
// `ACP_PROMPT_UNSENT` 로 다음 길을 고른다 — restart(새 채널에서 다시 보냄) · retry(입력을 돌려주고 채널 유지) ·
// failed(보내기 전 상태로 되돌리고 채널을 내림). 표지 없는 거부와 시도가 끝난 뒤의 거부는 지금 길(채널 스트림 ·
// 미확정 예약)이 맡는다. 포트 prompt 를 알리지 않는 어댑터는 지금 길(spawn 입력 · pushTurn)이다.
// 0364(S-12): 흉내 채널은 응답을 옛 이벤트 묶음 대신 ACP `state_update` 로 알리고, 채널 실행(`run`)의 거부가 스트림 오류다.
// 0366(S-12): prompt 는 SDK 연결로 간다. 보내기와 전달됨은 한 동기 구간이고 채널은 그 뒤에 받으므로 기록은 commit 이 먼저다.
// 거부는 연결을 건너 새 오류 객체로 온다 — 코드 · 메시지로 본다. 중단의 거부는 채널이 `session/cancel` 을 받아 낸다.

import { describe, expect, it } from 'vitest'
import type { AcpPromptRequest, AcpPromptResponse, AcpSessionUpdate } from '../../../shared/acp/v2'
import type { ClassifiedError } from '../../../shared/ipc'
import {
  McpAdmissionError,
  type SteerFlushBatch,
  type TurnContinuation,
  type TurnRequest
} from '../../adapters/common/turn'
import { fakeAcpAgent, type FakeAcpAgent } from '../../adapters/common/acp-connection.testfixture'
import { AcpPortError, acpPromptUnsentError } from '../../adapters/common/acp-port'
import { acpPromptInput } from '../../adapters/common/acp-prompt'
import type { RuntimeSessionAdapter } from '../../../node/contracts/ports'
import { makeClassifiedError } from '../../../node/infra/errors'
import { SessionRuntime } from './session-runtime'

type LiveChannel = ReturnType<RuntimeSessionAdapter['sendMessage']>
type RuntimeEvent = { type: string; acp?: AcpSessionUpdate }

type Channel = {
  index: number
  /** 응답 하나 — 구간을 열고 닫는다(실패가 있으면 닫는 idle 이 싣는다). */
  respond(failure?: ClassifiedError): void
  fail(error: Error): void
}
type Behaviour = (request: AcpPromptRequest, channel: Channel) => Promise<AcpPromptResponse>

const never = (): Promise<AcpPromptResponse> => new Promise(() => undefined)
// 본 프롬프트에 응답하고 삽입은 알리지 않는다 — 처리기가 삽입을 기다리지 않음을 본다.
const answerMain: Behaviour = (request, channel) => {
  if (request.idempotencyKey === 'main' || request.idempotencyKey === 'second') channel.respond()
  return never()
}

const states = (events: RuntimeEvent[]): (string | undefined)[] =>
  events.map(({ acp }) => (acp?.sessionUpdate === 'state_update' ? acp.state : acp?.sessionUpdate))

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function fixture(
  options: { behaviour?: Behaviour; acpPrompt?: boolean; onCancel?: () => void } = {}
) {
  const log: string[] = []
  const prompts: AcpPromptRequest[] = []
  const opens: TurnRequest[] = []
  const behaviour = options.behaviour ?? answerMain
  const fakes: FakeAcpAgent[] = []
  let channels = 0
  const open = (req: TurnRequest): LiveChannel => {
    const index = ++channels
    opens.push(req)
    log.push(`open ${index}${req.openOnly ? ' openOnly' : ''}`)
    let fail!: (error: Error) => void
    const broken = new Promise<never>((_, reject) => {
      fail = reject
    })
    const respond = (failure?: ClassifiedError): void => {
      const update = (value: AcpSessionUpdate): void =>
        fake.client.update({ sessionId: 's1', update: value })
      update({ sessionUpdate: 'state_update', state: 'running' })
      update({
        sessionUpdate: 'state_update',
        state: 'idle',
        ...(failure
          ? { _meta: { 'com.orcinus-orca/error': failure } }
          : { stopReason: 'end_turn' as const })
      })
    }
    const channel: Channel = { index, respond, fail }
    const fake = fakeAcpAgent({
      prompt: (request) => {
        log.push(`prompt ${index} ${request.idempotencyKey}`)
        prompts.push(request)
        return behaviour(request, channel)
      },
      cancel: async () => {
        log.push(`cancel ${index}`)
        options.onCancel?.()
      }
    })
    fakes.push(fake)
    return {
      agent: fake.agent,
      run: () => {
        // 지금 길(포트 prompt 를 알리지 않는 어댑터)은 spawn 입력에 응답한다.
        if (options.acpPrompt === false) respond()
        return broken
      },
      close: () => log.push(`close ${index}`),
      pushTurn: async (next: TurnContinuation) => {
        log.push(`push ${index} ${next.promptUuid}`)
        respond()
        return { kind: 'accepted' }
      },
      setPermissionMode: async () => {},
      setModel: async () => {},
      stopTask: async () => {},
      backgroundTask: async () => false
    } as unknown as LiveChannel
  }
  const adapter = {
    id: 'claude',
    ...(options.acpPrompt === false ? {} : { acpPrompt: true as const }),
    complete: async () => '',
    sendMessage: open,
    classifyError: (error: unknown) => makeClassifiedError('stream_error', String(error))
  } as RuntimeSessionAdapter
  const runtime = new SessionRuntime(adapter, 'persistent')
  const request = (patch: Partial<TurnRequest> = {}): TurnRequest => ({
    sessionId: 's1',
    text: 'main text',
    promptUuid: 'main',
    cwd: '/w',
    extensions: { skills: [] },
    canSubmitInitial: () => true,
    commitInitialSubmission: () => {
      log.push('commit')
      return true
    },
    reopenInitialSubmission: () => {
      log.push('reopen')
      return true
    },
    rollbackInitialSubmission: () => {
      log.push('rollback')
    },
    ...patch
  })
  const send = async (patch: Partial<TurnRequest> = {}): Promise<RuntimeEvent[]> => {
    const events: RuntimeEvent[] = []
    for await (const event of runtime.send(request(patch)) as AsyncIterable<unknown>)
      events.push(event as RuntimeEvent)
    return events
  }
  /** 열린 채널마다 오간 것이 닿고, 처리기가 그 뒤 일을 마치기를 기다린다. */
  const tick = async (): Promise<void> => {
    for (const { settled } of fakes) await settled()
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  return { runtime, log, prompts, opens, send, request, tick }
}

const prelude = (uuid: string, text: string): SteerFlushBatch => ({
  ids: [uuid],
  uuid,
  text,
  createdAt: 1
})

describe('0353 ST-01 처리기의 포트 prompt', () => {
  it('스폰은 채널을 열기만 하고 프렐류드 → 본 프롬프트를 prompt 로 보내며, 보내는 순간(삽입 전) 전달됨이다', async () => {
    const f = fixture()
    const image = {
      id: 'img',
      name: 'a.png',
      mimeType: 'image/png',
      data: 'AAAA',
      sourceKind: 'clipboard' as const
    }
    await f.send({
      preludes: [{ ...prelude('p1', '앞 입력'), attachmentImages: [image] }, prelude('p2', '둘째')],
      attachmentImages: [image]
    })
    expect(f.opens).toHaveLength(1)
    expect(f.opens[0].openOnly).toBe(true)
    expect(f.log).toEqual([
      'open 1 openOnly',
      'commit',
      'prompt 1 p1',
      'prompt 1 p2',
      'prompt 1 main'
    ])
    expect(acpPromptInput(f.prompts[0])).toEqual({ text: '앞 입력', attachmentImages: [image] })
    expect(acpPromptInput(f.prompts[1])).toEqual({ text: '둘째' })
    expect(acpPromptInput(f.prompts[2])).toEqual({ text: 'main text', attachmentImages: [image] })
  })

  it('이어지는 턴은 살아 있는 채널에 prompt 하나를 보낸다 — pushTurn 도 새 채널도 없다', async () => {
    const f = fixture()
    await f.send()
    await f.tick()
    f.log.length = 0
    await f.send({ text: 'second text', promptUuid: 'second' })
    expect(f.log).toEqual(['commit', 'prompt 1 second'])
    expect(acpPromptInput(f.prompts[1])).toEqual({ text: 'second text' })
  })

  it('retry 거부 — 입력을 돌려주고(reopen → rollback) 채널은 그대로이며, 턴은 원 오류로 끝난다', async () => {
    const admission = new McpAdmissionError('MCP 상태를 확인하지 못했습니다.')
    const f = fixture({
      behaviour: (request, channel) =>
        request.idempotencyKey === 'second'
          ? Promise.reject(acpPromptUnsentError('retry', -32603, admission.message, admission))
          : answerMain(request, channel)
    })
    await f.send()
    await f.tick()
    f.log.length = 0
    await expect(f.send({ text: 'x', promptUuid: 'second' })).rejects.toMatchObject({
      code: -32603,
      message: admission.message
    })
    expect(f.log).toEqual(['commit', 'prompt 1 second', 'reopen', 'rollback'])
    f.log.length = 0
    await f.send({ text: 'y', promptUuid: 'main' })
    expect(f.log).toEqual(['commit', 'prompt 1 main'])
  })

  it('failed 거부 — 보내기 전 상태로 되돌리고(reopen, rollback 아님) 채널을 내리며, 턴은 원 오류로 끝난다', async () => {
    const closed = new Error('submission_rejected:stream_closed')
    const f = fixture({
      behaviour: (request, channel) =>
        request.idempotencyKey === 'second' && channel.index === 1
          ? Promise.reject(acpPromptUnsentError('failed', -32603, '입력 스트림이 닫혔다', closed))
          : answerMain(request, channel)
    })
    await f.send()
    await f.tick()
    f.log.length = 0
    await expect(f.send({ text: 'x', promptUuid: 'second' })).rejects.toMatchObject({
      code: -32603,
      message: '입력 스트림이 닫혔다'
    })
    expect(f.log).toEqual(['commit', 'prompt 1 second', 'reopen', 'close 1'])
    f.log.length = 0
    await f.send({ text: 'x', promptUuid: 'second' })
    expect(f.log).toEqual(['open 2 openOnly', 'commit', 'prompt 2 second'])
  })

  it('restart 거부 — 되돌리고 채널을 내린 뒤 새 채널을 열어 같은 prompt 를 다시 보낸다', async () => {
    const f = fixture({
      behaviour: (request, channel) =>
        request.idempotencyKey === 'second' && channel.index === 1
          ? Promise.reject(acpPromptUnsentError('restart', -32800, '은퇴'))
          : answerMain(request, channel)
    })
    await f.send()
    await f.tick()
    f.log.length = 0
    const events = await f.send({ text: 'again', promptUuid: 'second' })
    expect(states(events)).toEqual(['running', 'idle'])
    expect(f.log).toEqual([
      'commit',
      'prompt 1 second',
      'reopen',
      'close 1',
      'open 2 openOnly',
      'commit',
      'prompt 2 second'
    ])
    expect(acpPromptInput(f.prompts[2])).toEqual({ text: 'again' })
  })

  it('보내기 직전 예약이 낡았으면 prompt 를 보내지 않고 submission_stale 로 끝나며 연 채널을 내린다', async () => {
    const f = fixture()
    let checks = 0
    const error = await f
      .send({ canSubmitInitial: () => ++checks < 2 })
      .then(() => undefined)
      .catch((caught: unknown) => caught)
    expect(String((error as Error).message)).toMatch(/^submission_stale:/)
    expect(checks).toBe(2)
    await f.tick()
    expect(f.log).toEqual(['open 1 openOnly', 'close 1'])
  })

  it('묶음의 prompt 가 함께 거부되면 한 번만 되돌린다', async () => {
    const closed = new Error('submission_rejected:stream_closed')
    const f = fixture({
      behaviour: () =>
        Promise.reject(acpPromptUnsentError('failed', -32603, '입력 스트림이 닫혔다', closed))
    })
    await expect(
      f.send({ preludes: [prelude('p1', '앞'), prelude('p2', '둘째')] })
    ).rejects.toMatchObject({ message: '입력 스트림이 닫혔다' })
    await f.tick()
    const count = (entry: string): number => f.log.filter((logged) => logged === entry).length
    expect(['commit', 'reopen', 'rollback', 'close 1'].map(count)).toEqual([1, 1, 0, 1])
  })

  it('채널 스트림 오류는 그대로 그 턴의 오류다 — 거부 처리 없음', async () => {
    const broken = new Error('harness stream broke')
    const f = fixture({
      behaviour: (request, channel) => {
        if (request.idempotencyKey === 'second') channel.fail(broken)
        else return answerMain(request, channel)
        return never()
      }
    })
    await f.send()
    await f.tick()
    f.log.length = 0
    await expect(f.send({ text: 'x', promptUuid: 'second' })).rejects.toBe(broken)
    // 스트림이 끝난 채널은 지금처럼 내려간다(finishPump).
    expect(f.log).toEqual(['commit', 'prompt 1 second', 'close 1'])
  })

  it('표지 없는 거부(넘긴 뒤 채널이 닫혀 삽입되지 않음)는 건드리지 않는다 — 턴은 채널 스트림이 끝낸다', async () => {
    const f = fixture({
      behaviour: (request, channel) => {
        if (request.idempotencyKey !== 'second') return answerMain(request, channel)
        channel.respond(makeClassifiedError('stream_error', 'harness exited'))
        return Promise.reject(
          new AcpPortError({ code: -32800, message: '채널이 닫혀 삽입되지 않았다' })
        )
      }
    })
    await f.send()
    await f.tick()
    f.log.length = 0
    const events = await f.send({ text: 'x', promptUuid: 'second' })
    expect(states(events)).toEqual(['running', 'idle'])
    expect(events[1].acp).toMatchObject({
      _meta: { 'com.orcinus-orca/error': { message: 'harness exited' } }
    })
    expect(f.log).toEqual(['commit', 'prompt 1 second'])
  })

  it('시도가 끝난 뒤 온 거부는 건드리지 않는다(미확정 예약은 지금 길)', async () => {
    let reject: (error: unknown) => void = () => undefined
    const f = fixture({
      behaviour: (request, channel) => {
        channel.respond()
        return new Promise<AcpPromptResponse>((_, fail) => {
          if (request.idempotencyKey === 'main') reject = fail
        })
      }
    })
    await f.send()
    await f.tick()
    reject(acpPromptUnsentError('failed', -32603, 'late'))
    await f.tick()
    expect(f.log).toEqual(['open 1 openOnly', 'commit', 'prompt 1 main'])
  })

  it('중단이 넘기기 전 prompt 를 바로 거부하면 같은 시도 안에서 입력을 돌려준다(reopen → rollback 이 send 의 끝보다 먼저)', async () => {
    let reject: (error: unknown) => void = () => undefined
    const f = fixture({
      behaviour: (request, channel) =>
        request.idempotencyKey === 'second'
          ? new Promise<AcpPromptResponse>((_, fail) => (reject = fail))
          : answerMain(request, channel),
      // 어댑터는 `session/cancel` 을 받은 자리에서 넘기기 전 prompt 를 거부한다.
      onCancel: () => reject(acpPromptUnsentError('retry', -32800, '넘기기 전에 취소했다'))
    })
    await f.send()
    await f.tick()
    f.log.length = 0
    const done = (async () => {
      try {
        await f.send({ text: 'x', promptUuid: 'second' })
      } catch {
        // 중단된 턴의 오류는 코디네이터가 중단으로 다룬다.
      }
      f.log.push('send done')
    })()
    await f.tick()
    f.runtime.markAborted('user_cancelled')
    await done
    expect(f.log).toEqual([
      'commit',
      'prompt 1 second',
      'cancel 1',
      'reopen',
      'rollback',
      'send done'
    ])
  })

  it('포트 prompt 를 알리지 않는 어댑터는 지금 길이다 — spawn 입력, 이어지는 턴은 pushTurn', async () => {
    const f = fixture({ acpPrompt: false })
    await f.send()
    await f.tick()
    await f.send({ text: 'second text', promptUuid: 'second' })
    expect(f.opens[0].openOnly).toBeUndefined()
    expect(f.log).toEqual(['open 1', 'commit', 'push 1 second', 'commit'])
    expect(f.prompts).toHaveLength(0)
  })
})
