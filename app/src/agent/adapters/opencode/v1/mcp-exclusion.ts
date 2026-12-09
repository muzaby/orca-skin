// OpenCode names MCP tools `<server>_<tool>` with characters outside [A-Za-z0-9_-] replaced.
// The permission name of an MCP tool call is that tool name. Several server names can share a
// prefix (`docs`, `docs_v2`), so the longest matching known server owns the tool (0337 D-003).
function sanitize(name: string): string {
  return name.replace(/[^A-Za-z0-9_-]/g, '_')
}

/** The known server a permission name belongs to, if any. */
export function openCodeMcpServerOf(
  permission: string,
  servers: Iterable<string>
): string | undefined {
  let owner: string | undefined
  let length = -1
  for (const server of servers) {
    const prefix = `${sanitize(server)}_`
    if (permission.startsWith(prefix) && prefix.length > length) {
      owner = server
      length = prefix.length
    }
  }
  return owner
}

/** True when the permission belongs to an excluded server. */
export function isExcludedOpenCodeTool(
  permission: string,
  excluded: ReadonlySet<string>,
  known: Iterable<string>
): boolean {
  if (!excluded.size) return false
  const owner = openCodeMcpServerOf(permission, new Set([...known, ...excluded]))
  return owner !== undefined && excluded.has(owner)
}
