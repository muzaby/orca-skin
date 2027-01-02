// 어댑터가 ACP 확장으로 낸 백그라운드 사실 · 원본 기록을 받은 차례로 모으는 client(시험 표본).
import type { BackgroundFact, ProviderMessageRecord } from '../../../shared/background-task'
import type { AcpTestClient } from './acp-connection.testfixture'
import { OO_BACKGROUND_FACT_UPDATE, OO_PROVIDER_MESSAGE_UPDATE } from './acp-extensions'

export function providerValueClient(): {
  client: Required<Pick<AcpTestClient, 'update' | 'extension'>>
  values: (BackgroundFact | ProviderMessageRecord)[]
} {
  const values: (BackgroundFact | ProviderMessageRecord)[] = []
  const client: Required<Pick<AcpTestClient, 'update' | 'extension'>> = {
    update: () => undefined,
    extension: (notification) => {
      const { update } = notification
      if (update.sessionUpdate === OO_BACKGROUND_FACT_UPDATE) values.push(update.fact)
      else if (update.sessionUpdate === OO_PROVIDER_MESSAGE_UPDATE) values.push(update.record)
    }
  }
  return { client, values }
}
