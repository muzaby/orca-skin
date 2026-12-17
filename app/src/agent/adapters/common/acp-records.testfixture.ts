import { client, methods } from './acp-sdk'
import { ACP_AGENT_INFO, ACP_PROTOCOL_VERSION } from './acp-connection'
import {
  OO_ACP_FLUSH,
  OO_BACKGROUND_FACT,
  OO_PROVIDER_MESSAGE,
  type OoBackgroundFactUpdate,
  type OoProviderMessageUpdate,
  type OoProviderRecord
} from './acp-extensions'
import type { LiveTurn } from '../../../node/adapters/common/types'
import type { BackgroundFact } from '../../../shared/background-task'

export interface ProviderRecordTap {
  /** 받은 원본 메시지 기록(받은 차례). */
  readonly records: OoProviderRecord[]
  /** 받은 백그라운드 사실(0362 D-019 · 받은 차례). */
  readonly facts: BackgroundFact[]
  /** 배치를 다 읽은 뒤 부른다 — 전달 경계를 기다린 뒤 `records` 를 돌려준다. */
  settle(): Promise<OoProviderRecord[]>
}

/**
 * 원본 메시지 기록(0362 D-007)과 백그라운드 사실(D-019)을 처리기가 받는 길로 잡는다 — 채널의 agent 앱에 client 를 잇고 프로토콜을 연다.
 * 배치를 읽기 **전에** 부른다: 연결 전에 쌓인 갱신은 잇는 순간 보내지는데, 프로토콜이 열리기 전이라 client 가 버린다
 * (처리기도 같은 순서 — 잇고 `initialize` 를 기다린 뒤 배치를 읽는다).
 */
export async function tapProviderRecords(live: LiveTurn): Promise<ProviderRecordTap> {
  if (!live.agent) throw new Error('live turn has no agent app')
  const records: OoProviderRecord[] = []
  const facts: BackgroundFact[] = []
  const connection = client()
    .onNotification(methods.client.session.update, ({ params }) => {
      const update = (params as { update?: { sessionUpdate?: string } }).update
      if (update?.sessionUpdate === OO_BACKGROUND_FACT) {
        facts.push((update as OoBackgroundFactUpdate).fact)
        return
      }
      if (update?.sessionUpdate !== OO_PROVIDER_MESSAGE) return
      const record = update as OoProviderMessageUpdate
      records.push({
        type: 'provider.message',
        sessionId: record.providerSessionId,
        source: record.source,
        raw: record.raw,
        ...(record.interpretationErrors
          ? { interpretationErrors: record.interpretationErrors }
          : {})
      })
    })
    .connect(live.agent)
  await connection.agent.request(methods.agent.initialize, {
    protocolVersion: ACP_PROTOCOL_VERSION,
    info: ACP_AGENT_INFO,
    capabilities: {}
  })
  return {
    records,
    facts,
    async settle() {
      await connection.agent.request(OO_ACP_FLUSH, {})
      return records
    }
  }
}
