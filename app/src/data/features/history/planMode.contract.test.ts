// 계획 승인 턴 계약 — 저장·복원 측(데이터 호스트). 에이전트가 낸 단계(`PLAN_REVIEW_FLOWS`)의 저장 대상을 저장기가 받아 행으로 쓰고, 행에서 복원한 parts 가
// 표본(`PLAN_REVIEW_PARTS`)과 같은지 본다 — 승인 시점 입력이 `ExitPlanMode` 호출 행의 `args` 를 고친다. 같은 표본을 창이 `LOAD_SESSION` 에 넣는다.
import { describe, expect, it } from 'vitest'
import type { TurnContext } from '../../../node/contracts/turn'
import type { SessionEvent } from '../../../shared/session-events'
import { PLAN_REVIEW_PARTS } from '../../../shared/contract-history-parts.testfixture'
import { PLAN_REVIEW_FLOWS } from '../../../shared/contract-turn-events.testfixture'
import type { DbQueries } from '../../infra/db'
import { partFromRow } from '../../infra/ipc/dto'
import { HistoryWriter } from './writer'

function planSessionEvents(order: 'started-first' | 'approval-first'): SessionEvent[] {
  const neighbor: SessionEvent<'session.tool'> = {
    type: 'session.tool',
    sessionId: 'plan-session',
    acp: {
      sessionUpdate: 'tool_call_update',
      toolCallId: 'neighbor',
      status: 'in_progress',
      name: 'Read',
      rawInput: { file_path: 'other.md' }
    }
  }
  const exit: SessionEvent<'session.tool'> = {
    type: 'session.tool',
    sessionId: 'plan-session',
    acp: {
      sessionUpdate: 'tool_call_update',
      toolCallId: 'exit',
      status: 'in_progress',
      name: 'ExitPlanMode',
      rawInput:
        order === 'started-first'
          ? {
              ...structuredClone(PLAN_REVIEW_FLOWS.original),
              plan: '# 시작 본문',
              planFilePath: 'ROOT/plans/review.md'
            }
          : structuredClone(PLAN_REVIEW_FLOWS.original)
    }
  }
  const review: SessionEvent<'session.permission'> = {
    type: 'session.permission',
    sessionId: 'plan-session',
    oo: {
      planReview: {
        toolCallId: 'exit',
        input: structuredClone(PLAN_REVIEW_FLOWS.approved)
      }
    }
  }
  return order === 'started-first' ? [neighbor, exit, review] : [review, neighbor, exit]
}

describe('계획 승인 턴 계약 — 저장·복원(데이터)', () => {
  it.each(['started-first', 'approval-first'] as const)(
    '%s: 저장한 행에서 복원한 parts 가 표본과 같고 승인 시점 입력이 계획 호출을 고친다',
    (order) => {
      const rows: Parameters<typeof partFromRow>[0][] = []
      const db = {
        appendMessage: () => 1,
        appendPart: (part: { type: string; payloadJson: string; toolRunId: string | null }) => {
          rows.push({
            type: part.type,
            payload_json: part.payloadJson,
            tool_run_id: part.toolRunId
          } as Parameters<typeof partFromRow>[0])
        },
        updateToolCallInput: (
          sessionId: string,
          messageId: number,
          toolUseId: string,
          toolName: string,
          input: unknown
        ) => {
          expect(sessionId).toBe('plan-session')
          expect(messageId).toBe(1)
          expect(toolName).toBe('ExitPlanMode')
          for (const row of rows) {
            const payload = JSON.parse(row.payload_json)
            if (row.tool_run_id === toolUseId && payload.toolName === 'ExitPlanMode')
              row.payload_json = JSON.stringify({ ...payload, args: input })
          }
        }
      }
      const writer = new HistoryWriter(db as unknown as DbQueries, () => false)
      const turn = {
        agentKind: 'code',
        dbSessionId: 'plan-session',
        currentAssistantMessageId: null,
        assistantText: ''
      } as TurnContext
      for (const event of planSessionEvents(order)) writer.persist(turn, event)
      expect(rows.map(partFromRow)).toEqual(PLAN_REVIEW_PARTS)
    }
  )
})
