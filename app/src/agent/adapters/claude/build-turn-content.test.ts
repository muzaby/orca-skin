import { describe, expect, it } from 'vitest'
import { buildTurnContent } from './adapter'
import type { ExtractedAttachmentImage, ExtractedAttachmentText } from '../common/turn'
import type { DiffRequirementAnchor } from '../../../shared/ipc'

const textAtt = (overrides: Partial<ExtractedAttachmentText> = {}): ExtractedAttachmentText => ({
  id: 'att_text',
  name: 'spec.md',
  mimeType: 'text/markdown',
  sizeBytes: 12,
  path: 'C:/tmp/spec with spaces.md',
  sourceKind: 'dialog',
  ...overrides
})

const imageAtt = (overrides: Partial<ExtractedAttachmentImage> = {}): ExtractedAttachmentImage => ({
  id: 'att_img',
  name: 'pic.png',
  mimeType: 'image/png',
  sizeBytes: 100,
  data: 'QUJD',
  sourceKind: 'clipboard',
  ...overrides
})

const requirement = (overrides: Partial<DiffRequirementAnchor> = {}): DiffRequirementAnchor => ({
  sessionId: 'session-1',
  baselineCommit: '3486398aecbc2b97e42d3dba1aae8d13b18d186c',
  filePath: 'app/src/agent/adapters/claude/adapter.ts',
  oldLine: 10,
  newLine: 12,
  hunkHeader: '@@ -10,2 +12,3 @@',
  contextBefore: ['before'],
  contextAfter: ['after'],
  comment: '여기를 반영해 주세요.',
  createdAt: 1_725_000_000_000,
  ...overrides
})

describe('buildTurnContent', () => {
  it('includes stored file paths and hashes for text and clipboard images while preserving image bytes', () => {
    const hash = 'a'.repeat(64)
    const content = buildTurnContent(
      'review',
      [textAtt({ path: 'C:/tmp/reference.md', sha256: hash })],
      [imageAtt({ path: 'C:/tmp/paste.png', sha256: hash })],
      []
    )
    const blocks = content as unknown as Array<Record<string, unknown>>
    expect(blocks[1].text).toContain('@"C:/tmp/reference.md"')
    expect(blocks[1].text).toContain('path="C:/tmp/paste.png"')
    expect(blocks[1].text).toContain(`sha256="${hash}"`)
    expect(blocks[0]).toMatchObject({ type: 'image', source: { data: 'QUJD' } })
  })

  it('첨부가 없으면 본문 text 를 string 그대로 반환한다(검증된 무첨부 경로)', () => {
    expect(buildTurnContent('hi', [], [], [])).toBe('hi')
  })

  it('텍스트 첨부만 있으면 CLI 멘션을 병합한 string 을 반환한다(AC21)', () => {
    const content = buildTurnContent('질문 본문', [textAtt()], [], [])
    expect(typeof content).toBe('string')
    expect(content).toContain('질문 본문')
    expect(content).toBe('질문 본문\n\n@"C:/tmp/spec with spaces.md"')
  })

  it('이미지 첨부가 있으면 원본 이미지 뒤 마지막 블록에 멘션 text 를 둔다(AC21)', () => {
    const content = buildTurnContent('보세요', [textAtt()], [imageAtt()], [])
    expect(Array.isArray(content)).toBe(true)
    const blocks = content as unknown as Array<Record<string, unknown>>
    expect(blocks[1]).toMatchObject({ type: 'text' })
    expect(blocks[1]!.text as string).toBe('보세요\n\n@"C:/tmp/spec with spaces.md"')
    expect(blocks[0]).toMatchObject({
      type: 'image',
      source: { type: 'base64', media_type: 'image/png', data: 'QUJD' }
    })
  })

  it('이미지만 있으면 image 블록들 뒤 마지막 본문 text 블록', () => {
    const content = buildTurnContent('cap', [], [imageAtt(), imageAtt({ id: 'att_img2' })], [])
    const blocks = content as unknown as Array<Record<string, unknown>>
    expect(blocks).toHaveLength(3)
    expect(blocks[0]).toMatchObject({ type: 'image' })
    expect(blocks[1]).toMatchObject({ type: 'image' })
    expect(blocks[2]).toMatchObject({ type: 'text', text: 'cap' })
  })

  it('requirements 가 비어 있으면 첨부-only string 경로도 byte-identical 하다', () => {
    const attachment = textAtt()
    expect(buildTurnContent('질문 본문', [attachment], [], [])).toBe(
      ['질문 본문', `@"${attachment.path}"`].join('\n\n')
    )
  })

  it('requirements 블록을 attachment 뒤 string content 에 합류시킨다', () => {
    const content = buildTurnContent('질문 본문', [textAtt()], [], [requirement()])
    expect(typeof content).toBe('string')
    expect(content).toContain('@"C:/tmp/spec with spaces.md"')
    expect(content).toContain('<<<ORCINUS_ORCA_DIFF_REQUIREMENTS_START count="1">>>')
    expect(content).toContain('filePath="app/src/agent/adapters/claude/adapter.ts"')
  })

  it('이미지 경로에서도 requirements 는 마지막 text 블록에만 실린다', () => {
    const content = buildTurnContent('보세요', [], [imageAtt()], [requirement()])
    const blocks = content as unknown as Array<Record<string, unknown>>
    expect(blocks[1]?.text).toContain('<<<ORCINUS_ORCA_DIFF_REQUIREMENTS_START count="1">>>')
    expect(blocks).toHaveLength(2)
  })

  it('첨부 순서대로 한 줄씩 멘션하고 이미지 메타·멘션·diff 순서를 보존한다(AC21)', () => {
    const content = buildTurnContent(
      'review',
      [textAtt(), textAtt({ path: 'C:/tmp/second.txt' })],
      [imageAtt({ path: 'C:/tmp/paste.png' })],
      [requirement()]
    )
    const blocks = content as Array<{ type: string; text?: string }>
    const text = blocks.at(-1)!.text!
    expect(text).toContain('@"C:/tmp/spec with spaces.md"\n@"C:/tmp/second.txt"')
    expect(text.indexOf('ORCINUS_ORCA_ATTACHMENT_END')).toBeLessThan(text.indexOf('@"'))
    expect(text.indexOf('@"C:/tmp/second.txt"')).toBeLessThan(
      text.indexOf('ORCINUS_ORCA_DIFF_REQUIREMENTS_START')
    )
    expect(text).not.toContain('Attachment truncated')
    expect(text).not.toContain('id="att_text"')
  })
})
