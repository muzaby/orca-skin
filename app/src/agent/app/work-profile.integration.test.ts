import { loadClaudeSdk } from '../adapters/claude/sdk'
import { expect, it, vi } from 'vitest'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type { Options } from '@anthropic-ai/claude-agent-sdk'
import type { Settings } from '../../shared/ipc'
import type { RuntimeToolSnapshot } from '../../data/adapters/common/runtime-tools'

const { queryMock, holdQueries } = vi.hoisted(() => {
  // 승인 시험의 질의는 `close` 까지 끝나지 않는다 — 턴이 도는 동안 canUseTool 을 부를 수 있게 한다.
  const holdQueries = { on: false }
  const queryMock = vi.fn((request: unknown) => {
    void request
    let end!: () => void
    const closed = new Promise<void>((resolve) => (end = resolve))
    return {
      close: () => end(),
      [Symbol.asyncIterator](): AsyncIterator<never> {
        return {
          next: async () => {
            if (holdQueries.on) await closed
            return { done: true, value: undefined as never }
          },
          return: async () => {
            end()
            return { done: true, value: undefined as never }
          }
        }
      }
    }
  })
  return { queryMock, holdQueries }
})
vi.mock('@anthropic-ai/claude-agent-sdk', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@anthropic-ai/claude-agent-sdk')>()),
  query: queryMock
}))

import { ClaudeAdapter } from '../adapters/claude/adapter'
import { resolveAgentProfile } from '../../node/features/agents/profiles'
import { ExtensionBuilder } from '../features/extensions/common/builder'
import { prepareAgentExtensionProfile } from './harnesses/registry'
import { startHeldAcpTurn } from '../adapters/common/acp-records.testfixture'
import { acpApprovalClient } from '../adapters/common/acp-requests.testfixture'
import type { LiveTurn } from '../../node/adapters/common/types'

it('composes Work only into the SDK header while retaining Code execution, tools, plugins and approval', async () => {
  const root = mkdtempSync(join(tmpdir(), 'orcinus-orca-profile-query-'))
  const lives: LiveTurn[] = []
  try {
    mkdirSync(join(root, '.claude-plugin'))
    writeFileSync(join(root, '.claude-plugin/plugin.json'), JSON.stringify({ name: 'fixture' }))
    const snapshot: RuntimeToolSnapshot = {
      revision: 7,
      servers: new Map([
        [
          'fixture',
          {
            descriptor: {
              id: 'fixture',
              connectorId: 'fixture',
              tools: [
                {
                  name: 'write',
                  description: 'Fixture write',
                  annotations: { readOnlyHint: false }
                }
              ]
            },
            implementations: [
              { name: 'write', inputSchema: {}, handler: async () => ({ content: [] }) }
            ]
          }
        ]
      ])
    }
    const builder = new ExtensionBuilder(
      // 프로젝트 없는 새 채팅 — 데이터 호스트의 프로젝트 조회에는 부를 일이 없다.
      { getProjectContextForSession: () => null, getProject: () => null },
      () => [],
      () => ({ language: '한국어', accountInstructions: 'Keep facts' }) as Settings,
      'fixture',
      () => [root],
      { snapshot: () => snapshot }
    )
    const adapter = new ClaudeAdapter()
    const requestApproval = vi.fn(
      async () => ({ behavior: 'deny', message: 'fixture deny' }) as const
    )
    const options: Options[] = []
    queryMock.mockClear()
    holdQueries.on = true
    for (const kind of ['code', 'work'] as const) {
      const profile = await prepareAgentExtensionProfile(
        kind,
        resolve('resources/claude-plugins/work-profile')
      )
      const extensions = await builder.build(null, null, profile)
      const held = await startHeldAcpTurn(adapter, {
        sessionId: `work-profile-${kind}`,
        text: 'same user prompt',
        cwd: root,
        env: { CLAUDE_CONFIG_DIR: join(root, 'native-config') },
        extraDirs: [join(root, 'reference')],
        model: 'fixture-model',
        permissionMode: 'accept_edits',
        extensions
      })
      const live = held.live
      await held.attach(undefined, acpApprovalClient(requestApproval))
      // 첫 입력 수락 — 시작 경로(`sendPrepared`)가 하던 일을 그대로 한다.
      await live.submitInitial?.(new AbortController().signal)
      lives.push(live)
      const call = queryMock.mock.calls.at(-1)![0] as {
        prompt: AsyncIterable<unknown>
        options: Options
      }
      options.push(call.options)
      const firstInput = await call.prompt[Symbol.asyncIterator]().next()
      expect(firstInput.value).toMatchObject({ message: { content: 'same user prompt' } })
    }
    expect(queryMock).toHaveBeenCalledTimes(2)
    const [code, work] = options
    const codePrompt = code.systemPrompt as { append: string }
    const workPrompt = work.systemPrompt as { append: string }
    const section = `# Agent\n${resolveAgentProfile('work').instructions}\n\n`
    expect(workPrompt.append.split('# Agent\n')).toHaveLength(2)
    expect(workPrompt.append.replace(section, '')).toBe(codePrompt.append)
    for (const field of [
      'cwd',
      'additionalDirectories',
      'model',
      'permissionMode',
      'settingSources',
      'extraArgs',
      'pathToClaudeCodeExecutable'
    ] as const) {
      expect(work[field]).toEqual(code[field])
    }
    expect(code.plugins).toEqual([{ type: 'local', path: root }])
    expect(work.plugins).toEqual([
      { type: 'local', path: root },
      { type: 'local', path: resolve('resources/claude-plugins/work-profile') }
    ])
    expect(work.mcpServers?.fixture).toMatchObject({ type: 'sdk', name: 'fixture' })
    expect(code.mcpServers?.fixture).toMatchObject({ type: 'sdk', name: 'fixture' })
    expect(work.hooks?.PreToolUse).toHaveLength(code.hooks!.PreToolUse!.length)
    for (const option of options) {
      const result = await option.canUseTool!(
        'mcp__fixture__write',
        {},
        {
          signal: new AbortController().signal,
          toolUseID: 'fixture-call',
          requestId: 'fixture-request'
        }
      )
      expect(result).toMatchObject({ behavior: 'deny', message: 'fixture deny' })
    }
    expect(requestApproval).toHaveBeenCalledTimes(2)
    holdQueries.on = false
    await adapter.complete({ prompt: 'title fixture' })
    expect(queryMock).toHaveBeenCalledTimes(3)
    expect(
      JSON.stringify(
        (queryMock.mock.calls.at(-1)![0] as { options: Options }).options.systemPrompt ?? null
      )
    ).not.toContain('# Agent')
  } finally {
    for (const live of lives) live.close()
    rmSync(root, { recursive: true, force: true })
  }
})

// Exercise the settled SDK path; sdk.test.ts covers cold import and cancellation.
await loadClaudeSdk()
