import type { HookCallback } from '@anthropic-ai/claude-agent-sdk'
import type { ClaudeHookFragment } from './adapt'

// Claude names MCP tools `mcp__<server>__<tool>`. The CLI may normalize characters outside
// [A-Za-z0-9_-] in the server segment, so both spellings identify the server (0337 D-003).
function normalizeServer(name: string): string {
  return name.replace(/[^A-Za-z0-9_-]/g, '_')
}

/** The excluded server a Claude tool name belongs to, if any. */
export function claudeMcpServerOf(toolName: string, servers: Iterable<string>): string | undefined {
  if (!toolName.startsWith('mcp__')) return undefined
  for (const server of servers) {
    if (
      toolName.startsWith(`mcp__${server}__`) ||
      toolName.startsWith(`mcp__${normalizeServer(server)}__`)
    )
      return server
  }
  return undefined
}

// PreToolUse gate for MCP servers this input could not confirm. It reads the current set on
// every call; the adapter replaces the set at each input admission.
export function makeMcpExclusionHook(excluded: () => ReadonlySet<string>): ClaudeHookFragment {
  const callback: HookCallback = async (input) => {
    const i = input as { hook_event_name?: string; tool_name?: string }
    if (i.hook_event_name !== 'PreToolUse') return {}
    const server = claudeMcpServerOf(i.tool_name ?? '', excluded())
    if (server === undefined) return {}
    return {
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'deny',
        permissionDecisionReason: `MCP 연결을 확인하지 못해 이번 입력에서 사용할 수 없습니다: ${server}`
      }
    }
  }
  return { hooks: { PreToolUse: [{ hooks: [callback] }] } }
}
