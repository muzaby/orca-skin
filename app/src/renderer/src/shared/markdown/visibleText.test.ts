import { describe, expect, it } from 'vitest'
import { parseMarkdown } from '../compute/worker/markdown'
import { hasVisibleChar, hasVisibleText } from './visibleText'

// 0331 D-034 ① — 규칙 칸 4분기(공백·Cf / 공백 엔티티 / 링크 정의 / 그 밖)와 대조 입력.
describe('hasVisibleText (0331 D-034 ①)', () => {
  it.each([
    ['empty', ''],
    ['whitespace', ' \n\t\r\n'],
    ['zero-width space', '\u200b'],
    ['word joiner and BOM', '\u2060\ufeff'],
    ['soft hyphen', '\u00ad'],
    ['zero-width joiner', '\u200d'],
    ['nbsp entity', '&nbsp;'],
    ['numeric nbsp entities', '&#160; &#xA0;\n&#x00a0;'],
    ['zero-width entities', '&ZeroWidthSpace;&#8203;&#x200B;&zwnj;&zwj;&lrm;&rlm;'],
    ['space entities', '&ensp;&emsp;&thinsp;'],
    ['link definition', '[ref]: https://example.com'],
    [
      'indented definitions with titles',
      '   [a]: <https://x.test> "title"\n[b]: /y \'t\'\n[c]: z (t)\r'
    ],
    ['definition plus blank entity', '[ref]: https://example.com\n&nbsp;\n\u200b']
  ])('treats %s as invisible', (_, text) => {
    expect(hasVisibleText(text)).toBe(false)
  })

  it.each([
    ['plain note', 'visible note'],
    ['entity inside inline code', '`&nbsp;`'],
    ['ampersand entity', '&amp;'],
    ['definition followed by text', '[ref]: https://example.com\ntext'],
    ['emoji', '👍'],
    ['visible char next to zero-width space', 'a\u200b'],
    ['footnote definition', '[^1]: footnote'],
    ['unknown entity', '&#x2002;'],
    ['case-mismatched entity', '&NBSP;'],
    ['definition without destination', '[ref]:'],
    ['definition title on the next line', '[ref]: https://example.com\n"title"']
  ])('treats %s as visible', (_, text) => {
    expect(hasVisibleText(text)).toBe(true)
  })
})

describe('hasVisibleChar (0331 D-034 ②)', () => {
  it.each([
    ['', false],
    ['  \n', false],
    ['\u200b\u2060\ufeff\u00ad', false],
    ['&nbsp;', true],
    ['a\u200b', true]
  ])('%j → %s', (text, expected) => {
    expect(hasVisibleChar(text)).toBe(expected)
  })
})

// 0331 EP-24 ①′ — 링크 정의로 보는 형태는 부분집합 (a)~(h)뿐이다. 그 밖의 `[…]:` 줄은 보이는 글이다.
const LONG_LABEL = 'a'.repeat(999)
const TOO_LONG_LABEL = 'a'.repeat(1000)
describe('hasVisibleText link definition subset (0331 EP-24 ①′)', () => {
  it.each([
    ['(a) blank label', '[ ]: x'],
    ['(a) tab label', '[\t]: https://x'],
    ['(b) bracket in label', '[a[b]: x'],
    ['(c) escaped bracket label', '[a\\]: x'],
    ['(c) escaped closing bracket', '[a\\]]: x'],
    ['(d) 1,000-char label', `[${TOO_LONG_LABEL}]: x`],
    ['(e) footnote', '[^1]: footnote'],
    ['(f) text after angle destination', '[a]: <b>c'],
    ['(f) angle bracket inside angle destination', '[a]: <b<c>'],
    ['(f) backslash inside angle destination', '[a]: <b\\>'],
    ['(g) backslash in bare destination', '[a]: x\\y'],
    ['(g) control character in bare destination', '[a]: x\u0001y'],
    ['(h) quote inside title', '[a]: x "a"b"'],
    ['(h) escaped quote inside title', '[a]: x "a\\"b"'],
    ['(h) backslash inside title', '[a]: x "a\\b"'],
    ['(h) quote inside single-quoted title', "[a]: x 'a'b'"],
    ['(h) backslash inside single-quoted title', "[a]: x 'a\\b'"],
    ['(h) closing parenthesis inside title', '[a]: x (a)b)'],
    ['(h) backslash inside parenthesized title', '[a]: x (a\\b)'],
    ['(g) unbalanced parenthesis', '[a]: (x'],
    ['(g) closing parenthesis', '[a]: x)'],
    ['(g) nested parentheses', '[a]: x(y(z))'],
    ['(g) missing destination', '[ref]:'],
    ['(h) text after title', '[a]: x "t" y'],
    ['(h) unterminated title', '[a]: x "t'],
    ['entity after a destination', '[a]: x &nbsp;'],
    ['definition continuing an invisible paragraph', '\u200b\n[a]: x'],
    ['definition continuing an entity paragraph', '&nbsp;\n[a]: x']
  ])('treats %s as visible', (_, text) => {
    expect(hasVisibleText(text)).toBe(true)
  })

  it.each([
    ['(a) label with a word', '[a b]: x'],
    ['(d) 999-char label', `[${LONG_LABEL}]: x`],
    ['(f) angle destination with space', '[a]: <b c>'],
    ['(f) empty angle destination', '[a]: <>'],
    ['(g) balanced parenthesis', '[a]: x(y)'],
    ['(h) angle destination with title', '[a]: <https://x.test> "title"'],
    ['(h) paren title', '[a]: x (t)'],
    ['(h) opening parenthesis inside title', '[a]: x (t(t)'],
    ['definition after a blank line', '\u200b\n\n[a]: x'],
    ['consecutive definitions', '[a]: x\n[b]: y']
  ])('treats %s as a hidden definition', (_, text) => {
    expect(hasVisibleText(text)).toBe(false)
  })
})

// D-3 — 숨긴다고 본 정의는 production 파서도 아무 글자를 그리지 않는다(한 방향 대조).
function renderedText(source: string): string {
  const parts: string[] = []
  const visit = (node: { type: string; value?: string; children?: unknown[] }): void => {
    if (node.type === 'text' && node.value) parts.push(node.value)
    for (const child of node.children ?? []) visit(child as typeof node)
  }
  visit(parseMarkdown(source).hast)
  return parts.join('')
}

describe('D-3 hidden definitions render nothing in the production parser', () => {
  const labels = [
    'a',
    ' ',
    '\t',
    'a b',
    'a[b',
    'a\\]',
    'a\\]b',
    LONG_LABEL,
    TOO_LONG_LABEL,
    '^1',
    '\u200b',
    '\u00a0'
  ]
  const destinations = [
    'x',
    '<x>',
    '<x y>',
    '<x>y',
    '(x',
    'x)',
    'x(y)',
    'x(y(z))',
    '"x"',
    '',
    '<x<y>',
    '<x\\>',
    'x\\y'
  ]
  const titles = [
    '',
    ' "t"',
    " 't'",
    ' (t)',
    '"t"',
    ' "t" y',
    ' "t',
    ' "t"t"',
    ' "t\\"t"',
    ' (t(t)',
    ' (t)t)',
    " 't't'"
  ]
  const product = labels.flatMap((label) =>
    destinations.flatMap((destination) =>
      titles.map((title) => `[${label}]: ${destination}${title}`)
    )
  )
  const table = [
    '[ ]: x',
    '[\t]: https://x',
    '[a[b]: x',
    '[a\\]: x',
    '[a\\]]: x',
    '[^1]: footnote',
    '[a]: <b>c',
    '[a]: <b c>',
    '[a]: <>',
    '[a]: x "t" y',
    '[a]: <https://x.test> "title"',
    '   [a]: <https://x.test> "title"\n[b]: /y \'t\'\n[c]: z (t)\r',
    '[ref]: https://example.com\n"title"',
    '[a]: x &nbsp;',
    '\u200b\n[a]: x',
    '&nbsp;\n[a]: x',
    '\u200b\n\n[a]: x',
    '[a]: x\n[b]: y'
  ]

  it('covers every input of the product', () => {
    expect(product).toHaveLength(labels.length * destinations.length * titles.length)
    expect(product.filter((text) => !hasVisibleText(text)).length).toBeGreaterThan(0)
  })

  it.each([...product, ...table].map((text) => [JSON.stringify(text), text]))('%s', (_, text) => {
    if (!hasVisibleText(text)) expect(hasVisibleChar(renderedText(text))).toBe(false)
  })
})

// 0331 EP-24 ①″ (D-039) — 판정은 CommonMark 줄(LF·CRLF·CR)과 블록 문맥(블록 시작·문단·정의·들여쓴 코드)을
// 따른다. 분기 L1~L9마다 보임·숨김 입력.
const BLOCK_CONTEXT: readonly (readonly [string, string, boolean])[] = [
  ['L1 CR-only label', '[\r]: x', true],
  ['L1 CR inside an angle destination', '[a]: <x\ry>', true],
  ['L1 CRLF definitions', '[a]: x\r\n[b]: y', false],
  ['L1 CR definitions', '[a]: x\r[b]: y', false],
  ['L1 CR continues an invisible paragraph', '​\r[a]: x', true],
  ['L2 BOM before indented code', '\ufeff\t&nbsp;', true],
  ['L2 BOM line before indented code', '\ufeff\n\t&nbsp;', true],
  ['L2 BOM before a definition', '\ufeff[a]: x', false],
  ['L2 only one leading BOM is dropped before code', '\ufeff\ufeff\t&nbsp;', false],
  ['L2 only one leading BOM is dropped before a definition', '\ufeff\ufeff[a]: x', true],
  ['L2 a BOM after the first line is kept', '\u200b\n\n\ufeff\t&nbsp;', false],
  ['L3 blank line closes the paragraph', '​\n\n[a]: x', false],
  ['L3 space-and-tab line closes the paragraph', '​\n \t\n[a]: x', false],
  ['L4 definition continuing an invisible paragraph', '​\n[a]: x', true],
  ['L4 definition continuing an entity paragraph', '&nbsp;\n[a]: x', true],
  ['L4 definition continuing an nbsp paragraph', ' \n[a]: x', true],
  ['L5 consecutive definitions', '[a]: x\n[b]: y', false],
  ['L5 definition after an invisible code line', '    ​\n[a]: x', false],
  ['L6 tab-indented entity', '\t&nbsp;', true],
  ['L6 four-space-indented entity', '    &nbsp;', true],
  ['L6 space and tab indent', ' \t&nbsp;', true],
  ['L6 three spaces and a tab', '   \t&zwj;', true],
  ['L6 code after a blank line', '​\n\n\t&nbsp;', true],
  ['L6 code continues after a code line', '    ​\n\t&nbsp;', true],
  ['L6 code continues across a blank line', '    ​\n\n    &nbsp;', true],
  ['L6 three spaces are a paragraph', '   &nbsp;', false],
  ['L6 invisible code line', '    ​', false],
  ['L7 indented continuation of a paragraph', '​\n    &nbsp;', false],
  ['L7 indented continuation of a definition', '[a]: x\n    &nbsp;', false],
  ['L8 entity paragraph', '&nbsp;', false],
  ['L8 invisible paragraph', '​', false],
  ['L8 visible paragraph', 'a', true],
  ['L9 entity after a destination', '[a]: x &nbsp;', true]
]
describe('EP-24 ①″ block context (0331 D-039)', () => {
  it('covers 33 branch inputs', () => expect(BLOCK_CONTEXT).toHaveLength(33))
  it.each(BLOCK_CONTEXT.map(([name, text, visible]) => [name, text, visible] as const))(
    '%s',
    (_, text, visible) => {
      expect(hasVisibleText(text)).toBe(visible)
    }
  )
})

// D-039 — 렌더러 대조(한 방향)를 여러 줄 문맥으로 넓힌다: 숨긴다고 본 글은 production 파서도 아무
// 글자를 그리지 않는다.
describe('D-039 hidden text renders nothing across lines', () => {
  const previous = ['', '​', '&nbsp;', '[b]: y', '    ​']
  const separators = ['\n', '\r\n', '\r', '\n\n']
  const lines = [
    '[a]: x',
    '[a]: <x>',
    '\t&nbsp;',
    '    &nbsp;',
    ' \t&zwj;',
    '   &nbsp;',
    '&nbsp;',
    '​'
  ]
  const product = [
    ...previous.flatMap((head) =>
      separators.flatMap((separator) => lines.map((line) => (head ? head + separator : '') + line))
    ),
    ...separators.flatMap((separator) => lines.map((line) => `\ufeff${separator}${line}`)),
    ...lines.map((line) => `\ufeff${line}`),
    ...BLOCK_CONTEXT.map(([, text]) => text)
  ]
  it.each(product.map((text) => [JSON.stringify(text), text]))('%s', (_, text) => {
    if (!hasVisibleText(text)) expect(hasVisibleChar(renderedText(text))).toBe(false)
  })

  // 시드 고정 생성 입력 — 테스트 입력 50,000개(앱 실행 중에는 쓰지 않는다). 조각은 판정의 전처리 가정(줄 끝 ·
  // 들여쓰기 · BOM · 엔티티 · 앞 줄 문맥)을 바꾸는 것들이다. 같은 시드라 매번 같은 입력이다.
  const ATOMS = [
    '[',
    ']',
    ':',
    ' ',
    '\t',
    '\n',
    '\n',
    '\n',
    '\r\n',
    '\r',
    '​',
    ' ',
    '<',
    '>',
    '(',
    ')',
    '"',
    "'",
    '\\',
    '&nbsp;',
    'a',
    '^',
    '[a]: x',
    '[a]:',
    '    ',
    '  ',
    '&#x200B;',
    '[a]',
    ' ',
    '\f',
    '&zwj;',
    '\ufeff',
    ' x',
    '\v',
    ' "t"',
    '\t&nbsp;'
  ]
  const SEED = 0x0331
  const INPUTS = 50_000
  it('D-039 seeded fuzz renders nothing for every hidden text', () => {
    expect(ATOMS).toHaveLength(36)
    let state = SEED
    const next = (n: number): number => {
      state = (state + 0x6d2b79f5) | 0
      let t = Math.imul(state ^ (state >>> 15), 1 | state)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) % n
    }
    const mismatches: string[] = []
    let hidden = 0
    for (let i = 0; i < INPUTS; i++) {
      let text = ''
      for (let k = 1 + next(9); k > 0; k--) text += ATOMS[next(ATOMS.length)]
      if (hasVisibleText(text)) continue
      hidden++
      if (hasVisibleChar(renderedText(text)) && mismatches.length < 5)
        mismatches.push(JSON.stringify(text))
    }
    expect(hidden).toBeGreaterThan(0)
    expect(mismatches).toEqual([])
  })
})
