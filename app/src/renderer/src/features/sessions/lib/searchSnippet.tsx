import { Fragment, type ReactNode } from 'react'

// SQLite snippet() 출력에서 `<mark>…</mark>` 만 강조로 변환. innerHTML 우회 — 임의의
// HTML 태그가 메시지 본문에 섞여 있어도 그대로 텍스트로 보여 XSS 방어.
export function renderSnippet(snippet: string): ReactNode[] {
  const parts: ReactNode[] = []
  const re = /<mark>([\s\S]*?)<\/mark>/g
  let lastIdx = 0
  let m: RegExpExecArray | null
  let key = 0
  while ((m = re.exec(snippet)) !== null) {
    if (m.index > lastIdx) {
      parts.push(<Fragment key={key++}>{snippet.slice(lastIdx, m.index)}</Fragment>)
    }
    parts.push(
      <mark key={key++} className="bg-rust-soft text-rust">
        {m[1]}
      </mark>
    )
    lastIdx = re.lastIndex
  }
  if (lastIdx < snippet.length) {
    parts.push(<Fragment key={key++}>{snippet.slice(lastIdx)}</Fragment>)
  }
  return parts
}
