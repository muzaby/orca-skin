// 계획 승인 턴 계약 — 생산 측(에이전트 호스트). 실제 Claude 어댑터가 `ExitPlanMode` 를 내고 승인 중개(`agentPermissionRequest`)가 승인 요청을 내는 한 턴의
// 단계가 계약 표본(`PLAN_REVIEW_FLOWS`)과 같은지 본다. 같은 표본을 데이터 호스트(`planMode.contract.test.ts` — 저장·복원)와 창(`planMode.render.test.ts` — 계획 카드)이 쓴다.
// SDK 전송만 대신하고(`query` 대본) 어댑터·승인 중개·권한 콜백은 production 이다.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { CanUseTool, HookCallback, Options } from '@anthropic-ai/claude-agent-sdk'

const { script } = vi.hoisted(() => ({
  script: { current: undefined as undefined | ((options: Options) => AsyncGenerator<unknown>) }
}))
vi.mock('@anthropic-ai/claude-agent-sdk', () => ({
  query: ({ options }: { options: Options }) => ({
    [Symbol.asyncIterator]: () => script.current!(options),
    setPermissionMode: vi.fn(),
    interrupt: vi.fn(),
    setModel: vi.fn(),
    close: vi.fn()
  })
}))

import type { LiveTurn } from '../../../node/adapters/common/types'
import type { PermissionAction } from '../../../shared/ipc'
import { PLAN_REVIEW_FLOWS } from '../../../shared/contract-turn-events.testfixture'
import { acpApprovalClient } from '../../adapters/common/acp-requests.testfixture'
import { ClaudeAdapter } from '../../adapters/claude/adapter'
import { sendPrepared } from '../../adapters/claude/prepared.testfixture'
import { agentPermissionRequest } from '../../features/approvals/permission-bridge'
import { connectAcp } from '../../adapters/common/acp-connection.testfixture'

const roots: string[] = []
const lives: LiveTurn[] = []
afterEach(async () => {
  script.current = undefined
  for (const live of lives.splice(0)) live.close()
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
})

async function hook(options: Options, event: 'PostToolUse' | 'Stop', file: string): Promise<void> {
  for (const matcher of options.hooks?.[event] ?? []) {
    if (matcher.matcher && !new RegExp(matcher.matcher).test('Write')) continue
    for (const callback of matcher.hooks as HookCallback[]) {
      await callback(
        {
          hook_event_name: event,
          tool_name: 'Write',
          tool_input: { file_path: file },
          tool_response: {}
        } as never,
        undefined,
        { signal: new AbortController().signal }
      )
    }
  }
}

describe('계획 승인 턴 계약 — 생산(에이전트)', () => {
  it.each(['started-first', 'approval-first'] as const)(
    '%s: 어댑터와 승인 중개가 표본의 단계·승인 시점 입력을 낸다',
    async (order) => {
      const root = await mkdtemp(path.join(tmpdir(), 'orcinus-orca-plan-card-'))
      roots.push(root)
      await mkdir(path.join(root, 'plans'))
      const file = path.join(root, 'plans', 'review.md')
      await writeFile(file, '# 시작 본문')
      const original = structuredClone(PLAN_REVIEW_FLOWS.original)
      const approved = { ...original, plan: '# 승인 시점 본문', planFilePath: file }
      const steps: { event: Record<string, unknown>; persisted: boolean }[] = []
      const actions: PermissionAction[] = []
      const results: Awaited<ReturnType<CanUseTool>>[] = []
      const approve = async (options: Options): Promise<void> => {
        await writeFile(file, approved.plan)
        results.push(
          await options.canUseTool!('ExitPlanMode', original, {
            requestId: 'control',
            toolUseID: 'exit',
            signal: new AbortController().signal
          } as never)
        )
      }
      script.current = async function* (options) {
        yield {
          type: 'system',
          subtype: 'status',
          session_id: 'plan-session',
          permissionMode: 'plan'
        }
        await hook(options, 'PostToolUse', file)
        if (order === 'approval-first') {
          await approve(options)
          await hook(options, 'Stop', file)
          await writeFile(file, '# 승인 뒤 파일 변경')
        }
        yield {
          type: 'assistant',
          message: {
            content: [
              { type: 'tool_use', id: 'neighbor', name: 'Read', input: { file_path: 'other.md' } },
              { type: 'tool_use', id: 'exit', name: 'ExitPlanMode', input: original }
            ]
          }
        }
        if (order === 'started-first') await approve(options)
      }
      const live = connectAcp(
        await sendPrepared(new ClaudeAdapter(), {
          sessionId: 'plan-session',
          text: 'submit plan',
          cwd: root,
          env: { CLAUDE_CONFIG_DIR: root },
          extensions: { skills: [] },
          // 모드 변경 통지는 화면에만 가고 저장되지 않는다.
          onPermissionModeChanged: (sessionId, mode) => {
            steps.push({
              event: { type: 'session.updated', sessionId, patch: { permissionMode: mode } },
              persisted: false
            })
          }
        }),
        acpApprovalClient(
          async (action) => {
            actions.push(action)
            steps.push({
              event: agentPermissionRequest('approval', action, 'plan-session') as never,
              persisted: true
            })
            return { behavior: 'allow' }
          },
          {
            update: (note) => {
              const u = note.update
              if (u.sessionUpdate === 'tool_call_update' && u.status === 'in_progress') {
                steps.push({
                  event: {
                    type: 'tool.call.started',
                    sessionId: note.sessionId,
                    toolRunId: u.toolCallId,
                    toolName: u.name,
                    args: u.rawInput
                  },
                  persisted: true
                })
              }
            },
            extension: () => undefined
          }
        )
      )
      lives.push(live)
      await live.run()
      expect(actions[0]).toMatchObject({ input: approved, request: { plan: approved.plan } })
      expect(results[0]).toMatchObject({ behavior: 'allow', updatedInput: approved })
      expect(original).not.toHaveProperty('plan')
      // 임시 작업 폴더와 승인 요청마다 새로 만드는 세대는 표본의 `ROOT`·`GEN` 으로 바꿔 비교한다.
      // 0364: 승인 중개가 이제 `session.permission` (`oo`)을 내므로, 표본(`permission.requested`)과 같은 모양으로 비교한다.
      const normalized = JSON.stringify(
        steps.map((step) => {
          const event = step.event as unknown as {
            type: string
            sessionId?: string
            oo?: { approvalId: string; origin: string; action: unknown }
          }
          return event.type === 'session.permission' && event.oo
            ? {
                ...step,
                event: {
                  type: 'permission.requested',
                  sessionId: event.sessionId,
                  approvalId: event.oo.approvalId,
                  origin: event.oo.origin,
                  action: event.oo.action
                }
              }
            : step
        })
      )
        .split(JSON.stringify(file).slice(1, -1))
        .join('ROOT/plans/review.md')
        .replace(/"generation":"[^"]+"/g, '"generation":"GEN"')
      expect(JSON.parse(normalized)).toEqual(PLAN_REVIEW_FLOWS.orders[order].steps)
    }
  )
})
