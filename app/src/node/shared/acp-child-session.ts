// 하위 세션 id 규칙(ADR-019) — 부모 도구 호출 X 안의 일은 하위 세션 `subagent:X` 의 갱신이다. 대응(acp-content)과
// 저장(기록기)이 같은 규칙을 쓴다(0359).

const PREFIX = 'subagent:'

/** 부모 도구 호출 id → 하위 세션 id. */
export const acpChildSession = (toolRunId: string): string => `${PREFIX}${toolRunId}`

/** 하위 세션 id → 부모 도구 호출 id. 하위 세션이 아니면 undefined. */
export const acpChildToolRun = (sessionId: string): string | undefined =>
  sessionId.startsWith(PREFIX) && sessionId.length > PREFIX.length
    ? sessionId.slice(PREFIX.length)
    : undefined
