/** 화면과 앱이 쓰는 도구 이름. 여기 없는 이름(MCP · `patch`)은 그대로 쓴다. */
const NAMES: Readonly<Record<string, string>> = {
  read: 'Read',
  write: 'Write',
  edit: 'Edit',
  shell: 'Bash',
  glob: 'Glob',
  grep: 'Grep',
  webfetch: 'WebFetch',
  websearch: 'WebSearch',
  subagent: 'Task',
  todowrite: 'TodoWrite',
  question: 'AskUserQuestion',
  skill: 'Skill'
}

/** 화면이 다른 이름으로 읽는 입력 칸. */
const INPUTS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  read: { path: 'file_path' },
  write: { path: 'file_path' },
  edit: {
    path: 'file_path',
    oldString: 'old_string',
    newString: 'new_string',
    replaceAll: 'replace_all'
  },
  subagent: { agent: 'subagent_type' }
}

/** OpenCode 도구를 앱의 이름과 입력 칸으로 옮긴다. 원래 칸도 남긴다. */
export function normalizeOpenCodeTool(
  name: string,
  input: Readonly<Record<string, unknown>>
): { name: string; input: Record<string, unknown> } {
  const mapped: Record<string, unknown> = { ...input }
  for (const [from, to] of Object.entries(INPUTS[name] ?? {}))
    if (from in input) mapped[to] = input[from]
  return { name: NAMES[name] ?? name, input: mapped }
}
