// 보이는 글 판정의 정본 (0331 D-034). 공백·보이지 않는 서식 문자(Unicode `Cf`)만 있거나, 글 전체가
// 공백 엔티티·링크 참조 정의 줄로만 된 text는 화면에 아무것도 그리지 않는다. 그런 text가 메모 행·
// 세그먼트·실시간 표시를 만들면 글 없는 점·빈 행이 남는다.
//
// 판정은 보수 쪽으로 닫는다 — 목록에 없는 엔티티·정의 형태는 보이는 글로 본다. 놓치면 지금처럼 빈
// 행이 남을 뿐 보이는 글이 사라지지는 않는다. 줄 단위로 앞에서부터 보고 보이는 줄을 찾으면 멈추므로
// 스트리밍 중인 긴 글도 첫 보이는 줄까지만 읽는다.

const VISIBLE_CHAR = /[^\s\p{Cf}]/u

// 화면에 공백·보이지 않는 문자로만 그려지는 엔티티. 이름은 대소문자를 구별한다(HTML 규칙).
const BLANK_ENTITY =
  /&(?:nbsp|ensp|emsp|thinsp|ZeroWidthSpace|zwnj|zwj|lrm|rlm|#0*160|#0*8203|#[xX]0*[aA]0|#[xX]0*200[bB]);/gu

// 한 줄짜리 링크 참조 정의(CommonMark) — 렌더 출력이 없다. 정의로 보는 형태는 아래 부분집합뿐이고
// 그 밖의 `[…]:` 줄은 보이는 글이다(0331 EP-24 ①′ — 판정을 모르면 글을 숨기지 않는다).
// (a) 레이블에 공백이 아닌 글자 (b) `[` 없음 (c) `\` 없음 (d) 999자 이하 (e) `^`(각주)로 시작하지 않음
// (f) `<…>` 목적지 뒤에는 공백·줄 끝 (g) 맨글 목적지는 공백·제어 문자·`\` 없음, 괄호는 한 단계 짝
// (h) 제목은 없거나 공백 뒤 `"…"`·`'…'`·`(…)`, 그 뒤 공백만. 제목이 다음 줄로 넘어가는 정의는 보이는 글이다.
const DEFINITION_HEAD = /^ {0,3}\[([^\]\n]*)\]:[ \t]*/u
const LABEL_LIMIT = 999
// 목적지 뒤의 글자는 제목 검사(`TITLE`)가 막는다 — 꺾쇠 바로 뒤에는 공백·줄 끝만 온다.
const ANGLE_DESTINATION = /^<[^<>\\\n]*>/u
const BARE_DESTINATION = /^[^\s\p{Cc}\\<][^\s\p{Cc}\\]*/u
const TITLE = /^(?:[ \t]+(?:"[^"\\\n]*"|'[^'\\\n]*'|\([^)\\\n]*\)))?[ \t\r]*$/u

function bareDestinationBalanced(destination: string): boolean {
  let depth = 0
  for (const char of destination) {
    if (char === '(') depth++
    else if (char === ')') depth--
    if (depth < 0 || depth > 1) return false
  }
  return depth === 0
}

function isLinkDefinition(line: string): boolean {
  const head = DEFINITION_HEAD.exec(line)
  if (!head) return false
  const label = head[1]
  if (
    !/[^ \t\n]/u.test(label) ||
    label.includes('[') ||
    label.includes('\\') ||
    label.length > LABEL_LIMIT ||
    label.startsWith('^')
  )
    return false
  const rest = line.slice(head[0].length)
  const angle = ANGLE_DESTINATION.exec(rest)
  const bare = angle ? null : BARE_DESTINATION.exec(rest)
  const destination = angle ?? bare
  if (!destination) return false
  if (bare && !bareDestinationBalanced(bare[0])) return false
  return TITLE.test(rest.slice(destination[0].length))
}

// 공백·`Cf`가 아닌 글자가 하나라도 있는가 — 조각 단위 판정(`ChunkedText`)이 쓰는 글자 규칙.
export function hasVisibleChar(text: string): boolean {
  return VISIBLE_CHAR.test(text)
}

// 판정은 CommonMark 줄과 블록 문맥을 따른다(0331 D-039). 줄은 LF·CRLF·CR로 나누고, 글 맨 앞 BOM 하나는
// 없는 것으로 본다. 문맥은 블록 시작(`start`)·문단·정의·들여쓴 코드 중 하나다.
// - 빈 줄(공백·탭뿐)은 블록 시작으로 돌린다.
// - 블록 시작·코드 줄 뒤의 들여쓴 줄(공백 4, 또는 공백 0~3 뒤 탭)은 코드 줄이다 — 엔티티를 풀지 않으므로
//   원문에 보이는 글자가 있으면 보인다.
// - 정의는 문단을 끊지 못한다 — 문단 줄 바로 뒤의 `[…]:` 줄은 그 문단의 글이다.
// - 정의 판정은 엔티티를 풀기 전 원문으로 한다 — 파서는 정의 안의 엔티티를 글자로 읽는다.
type Block = 'start' | 'paragraph' | 'definition' | 'code'
const LINE_END = /\r\n|\r|\n/gu
const BLANK_LINE = /^[ \t]*$/u
const INDENTED = /^(?: {0,3}\t| {4})/u
const BOM = '\ufeff'

function paragraphLineVisible(line: string): boolean {
  if (!hasVisibleChar(line)) return false
  const text = line.includes('&') ? line.replace(BLANK_ENTITY, ' ') : line
  return hasVisibleChar(text)
}

export function hasVisibleText(source: string): boolean {
  const text = source.startsWith(BOM) ? source.slice(BOM.length) : source
  const lineEnd = new RegExp(LINE_END)
  let block: Block = 'start'
  let start = 0
  for (;;) {
    const match = lineEnd.exec(text)
    const line = text.slice(start, match ? match.index : text.length)
    if (BLANK_LINE.test(line)) block = 'start'
    else if ((block === 'start' || block === 'code') && INDENTED.test(line)) {
      if (hasVisibleChar(line)) return true
      block = 'code'
    } else if (block !== 'paragraph' && isLinkDefinition(line)) block = 'definition'
    else {
      if (paragraphLineVisible(line)) return true
      block = 'paragraph'
    }
    if (!match) return false
    start = match.index + match[0].length
  }
}
