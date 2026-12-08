import { describe, expect, it } from 'vitest'
import type { DbQueries } from '../../infra/db/queries'
import type { LoadedPartRow } from '../../../node/infra/db/types'
import type { ReceivedMessageOrigin } from '../../../shared/session-schedules'
import { RECEIVED_INPUT_SAMPLE } from '../../../node/shared/contract-received-input.testfixture'

import { HistoryWriter } from './writer'
import { loadSession } from './reader'

describe('received input format history', () => {
  it.each(['claude', 'opencode'] as const)(
    'preserves source, format and the exact input through %s writer, DTO and reader',
    (backend) => {
      const messages: Parameters<DbQueries['appendMessage']>[0][] = []
      const parts: LoadedPartRow[] = []
      const db = {
        appendMessage: (message: Parameters<DbQueries['appendMessage']>[0]) => {
          messages.push(message)
          return messages.length
        },
        appendPart: (part: Parameters<DbQueries['appendPart']>[0]) => {
          const message = messages[part.messageId - 1]
          parts.push({
            message_id: part.messageId,
            message_key: null,
            role: message.role,
            created_at: message.createdAt,
            complete: 1,
            message_idx: part.messageId - 1,
            part_idx: 0,
            type: part.type,
            tool_run_id: part.toolRunId ?? null,
            payload_json: part.payloadJson
          })
          return parts.length
        },
        loadParts: () => parts,
        getSessionById: () => ({ id: 's', backend, agent_kind: 'code', cwd: '/fixture' }),
        getLineage: () => undefined,
        getManagedWorktreeBySession: () => undefined,
        usage: { getLatestTurnUsage: () => undefined, sumSessionCostUsd: () => 0 }
      } as unknown as DbQueries
      const writer = new HistoryWriter(db, () => false)
      // 에이전트가 형식 표지를 붙여 보내는 입력 — 계약 표본이다(분류는 `received-input.contract.test.ts`).
      const input = structuredClone(RECEIVED_INPUT_SAMPLE.inputs).map((item) => ({
        text: item.text,
        ...(item.origin ? { origin: item.origin as ReceivedMessageOrigin } : {})
      })) as { text: string; origin?: ReceivedMessageOrigin }[]
      const original = structuredClone(input)
      for (const [index, item] of input.entries()) {
        writer.persistUserMessage('s', item.text, 100 + index, undefined, undefined, item.origin)
      }
      const loaded = loadSession(db, 's', () => '/fallback')
      expect(loaded?.backend).toBe(backend)
      expect(loaded?.messages).toEqual(
        input.map((item, index) => ({
          id: `m:${index + 1}`,
          role: 'user',
          createdAt: 100 + index,
          parts: [{ type: 'text', ...item }]
        }))
      )
      expect(messages.map((message) => message.content)).toEqual(input.map((item) => item.text))
      expect(input).toEqual(original)
    }
  )
})
