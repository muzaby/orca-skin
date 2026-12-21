// 0363 MD-01 — 백그라운드 사실 · 원본 기록의 ACP 확장 알림 규칙(구현자 UT).
import { describe, expect, it } from 'vitest'
import type { BackgroundFact, ProviderMessageRecord } from '../../../shared/background-task'
import {
  OO_BACKGROUND_FACT_UPDATE,
  OO_PROVIDER_MESSAGE_UPDATE,
  type OoAcpExtensionNotification
} from './acp-extensions'
import { routedExtension, sendProviderValues } from './acp-background-facts'

const source = { generation: 'g1', sequence: 1, receivedAt: 1, replay: false }
const fact = (sessionId: string): BackgroundFact =>
  ({
    type: 'background.call',
    sessionId,
    source,
    toolUseId: 'toolu_1',
    phase: 'started',
    patch: { status: 'running' }
  }) as unknown as BackgroundFact
const record = (sessionId: string): ProviderMessageRecord => ({
  type: 'provider.message',
  sessionId,
  source,
  raw: { uuid: 'u1' }
})

function collect(): {
  notes: OoAcpExtensionNotification[]
  client: { update: () => void; extension: (n: OoAcpExtensionNotification) => void }
} {
  const notes: OoAcpExtensionNotification[] = []
  return { notes, client: { update: () => undefined, extension: (n) => notes.push(n) } }
}

describe('sendProviderValues', () => {
  it('원본 기록은 provider_message(record), 사실은 background_fact(fact)로 받은 차례대로 낸다', () => {
    const { notes, client } = collect()
    sendProviderValues(client, [record('s1'), fact('s1')])
    expect(notes).toEqual([
      {
        sessionId: 's1',
        update: { sessionUpdate: OO_PROVIDER_MESSAGE_UPDATE, record: record('s1') }
      },
      { sessionId: 's1', update: { sessionUpdate: OO_BACKGROUND_FACT_UPDATE, fact: fact('s1') } }
    ])
  })

  it('route 가 세션을 바꾸면 알림 세션과 값의 세션을 함께 바꾸고, 그대로면 값을 그대로 싣는다', () => {
    const { notes, client } = collect()
    const kept = fact('s1')
    sendProviderValues(client, [record('native'), fact('native'), kept], (id) =>
      id === 'native' ? 's1' : id
    )
    expect(notes).toEqual([
      {
        sessionId: 's1',
        update: { sessionUpdate: OO_PROVIDER_MESSAGE_UPDATE, record: record('s1') }
      },
      { sessionId: 's1', update: { sessionUpdate: OO_BACKGROUND_FACT_UPDATE, fact: fact('s1') } },
      { sessionId: 's1', update: { sessionUpdate: OO_BACKGROUND_FACT_UPDATE, fact: kept } }
    ])
    expect((notes[2]!.update as { fact: BackgroundFact }).fact).toBe(kept)
  })

  it('client 가 던져도 다음 값을 낸다 · client 나 extension 이 없으면 아무 일도 없다', () => {
    const notes: string[] = []
    let first = true
    sendProviderValues(
      {
        update: () => undefined,
        extension: (n) => {
          notes.push(n.update.sessionUpdate)
          if (first) {
            first = false
            throw new Error('boom')
          }
        }
      },
      [record('s1'), fact('s1')]
    )
    expect(notes).toEqual([OO_PROVIDER_MESSAGE_UPDATE, OO_BACKGROUND_FACT_UPDATE])
    expect(() => sendProviderValues(undefined, [fact('s1')])).not.toThrow()
    expect(() => sendProviderValues({ update: () => undefined }, [fact('s1')])).not.toThrow()
  })
})

describe('routedExtension', () => {
  it('사실 · 원본 기록의 값 세션이 알림 세션과 같으면 둘 다 옮기고, 알림의 다른 칸(_meta)은 그대로다', () => {
    expect(
      routedExtension(
        {
          sessionId: 'native',
          update: { sessionUpdate: OO_BACKGROUND_FACT_UPDATE, fact: fact('native') },
          _meta: { n: 1 }
        },
        's1'
      )
    ).toEqual({
      sessionId: 's1',
      update: { sessionUpdate: OO_BACKGROUND_FACT_UPDATE, fact: fact('s1') },
      _meta: { n: 1 }
    })
    expect(
      routedExtension(
        {
          sessionId: 'native',
          update: { sessionUpdate: OO_PROVIDER_MESSAGE_UPDATE, record: record('native') },
          _meta: { n: 2 }
        },
        's1'
      )
    ).toEqual({
      sessionId: 's1',
      update: { sessionUpdate: OO_PROVIDER_MESSAGE_UPDATE, record: record('s1') },
      _meta: { n: 2 }
    })
  })

  it('값 세션이 알림 세션과 다르면 알림 세션만 옮긴다', () => {
    expect(
      routedExtension(
        {
          sessionId: 'native',
          update: { sessionUpdate: OO_BACKGROUND_FACT_UPDATE, fact: fact('other') }
        },
        's1'
      )
    ).toEqual({
      sessionId: 's1',
      update: { sessionUpdate: OO_BACKGROUND_FACT_UPDATE, fact: fact('other') }
    })
    expect(
      routedExtension(
        {
          sessionId: 'native',
          update: { sessionUpdate: OO_PROVIDER_MESSAGE_UPDATE, record: record('other') }
        },
        's1'
      )
    ).toEqual({
      sessionId: 's1',
      update: { sessionUpdate: OO_PROVIDER_MESSAGE_UPDATE, record: record('other') }
    })
  })

  it('다른 확장 갱신은 알림 세션만 옮기고 몸통과 _meta 는 그대로다', () => {
    const update = {
      sessionUpdate: '_com.orcinus-orca/schedules',
      schedules: [],
      _meta: { k: 1 }
    } as unknown as OoAcpExtensionNotification['update']
    const routed = routedExtension({ sessionId: 'native', update, _meta: { n: 1 } } as never, 's1')
    expect(routed).toEqual({ sessionId: 's1', update, _meta: { n: 1 } })
  })
})
