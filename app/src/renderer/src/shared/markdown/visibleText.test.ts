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
