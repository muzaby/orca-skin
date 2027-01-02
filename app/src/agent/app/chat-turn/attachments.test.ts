import {
  mkdtemp,
  writeFile,
  readFile,
  readdir,
  realpath,
  rm,
  symlink,
  truncate
} from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { homedir, tmpdir } from 'node:os'
import { afterEach, describe, expect, it } from 'vitest'
import { PRODUCT_SLUG } from '../../../shared/product'
import { buildTurnContent } from '../../adapters/claude/adapter'
import {
  bufferToBase64Chunked,
  normalizeAttachments
} from '../../../node/features/chat/attachments'
import {
  MAX_ATTACHMENT_BYTES,
  nativeAttachmentDirectory
} from '../../../node/features/chat/attachment-files'

const createdDirs: string[] = []
const copiedFiles: string[] = []

async function trackTempDir(dir: string): Promise<string> {
  createdDirs.push(dir)
  return dir
}

async function makeTempDir(): Promise<string> {
  return trackTempDir(await mkdtemp(join(tmpdir(), 'orcinus-orca-attachment-test-')))
}

// normalizeAttachments 경로 첨부는 assertAllowedAttachmentPath 가 홈 하위 경로만
// 허용하므로(보안 검사) 홈 안에 만들 수밖에 없다 — afterEach 가 즉시 정리한다.
async function makeHomeTempDir(): Promise<string> {
  return trackTempDir(await mkdtemp(join(homedir(), '.orcinus-orca-attachment-test-')))
}

// Claude Code 2.1.267 번들의 quoted mention과 #L/anchor 정규식.
// 인용된 문자열이 아니라 CLI가 파일 읽기에 쓰는 경로를 대조한다(0245 D1).
function cliMentionPaths(text: string): string[] {
  return Array.from(
    text.matchAll(/(^|[\s\u3002\u3001\uFF1F\uFF01])@"([^"]+)"/g),
    (match) => /^([^#]+)(?:#L(\d+)(?:-(\d+))?)?(?:#[^#]*)?$/.exec(match[2])?.[1] ?? match[2]
  )
}

afterEach(async () => {
  await Promise.all(copiedFiles.splice(0).map((file) => rm(file, { force: true })))
  await Promise.all(createdDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('attachment files and text normalization', () => {
  it('stores attachments in the product child of the OS temporary directory by default', () => {
    expect(nativeAttachmentDirectory()).toBe(resolve(tmpdir(), PRODUCT_SLUG))
  })
  it('copies file and clipboard input into the product Temp child without touching the source', async () => {
    const source = join(await makeHomeTempDir(), 'reference.md')
    await writeFile(source, '# Source')
    const normalized = await normalizeAttachments(
      [
        {
          kind: 'path',
          path: source,
          name: 'reference.md',
          mimeType: 'text/markdown',
          sourceKind: 'dialog'
        },
        {
          kind: 'inline',
          name: 'clipboard.png',
          mimeType: 'image/png',
          data: Buffer.from('clipboard').toString('base64'),
          sourceKind: 'clipboard'
        }
      ],
      { views: [] }
    )
    for (const view of normalized.attachmentViews ?? []) {
      copiedFiles.push(view.path!)
      expect(dirname(view.path!)).toBe(await realpath(join(tmpdir(), PRODUCT_SLUG)))
    }
    expect(normalized.attachmentViews).toHaveLength(2)
    expect(await readFile(normalized.attachmentViews![0].path!, 'utf8')).toBe('# Source')
    expect(await readFile(normalized.attachmentViews![1].path!, 'utf8')).toBe('clipboard')
    expect(await readFile(source, 'utf8')).toBe('# Source')
  })
  it('passes the saved UTF-8 file path to the CLI and preserves BOM bytes (AC22)', async () => {
    const dir = await makeHomeTempDir()
    const path = join(dir, 'note.md')
    await writeFile(path, '\uFEFFhello')

    const directory = await makeTempDir()
    const result = await normalizeAttachments(
      [{ kind: 'path', path, name: 'note.md', mimeType: 'text/markdown', sourceKind: 'dialog' }],
      { directory, views: [] }
    )
    expect(result.attachmentTexts[0]?.path).toBe(result.attachmentViews![0].path)
    expect(await readFile(result.attachmentTexts[0].path, 'utf8')).toBe('\uFEFFhello')
    expect(result.attachmentTexts[0]).not.toHaveProperty('text')
  })

  it('rejects binary-like text', async () => {
    const dir = await makeHomeTempDir()
    const path = join(dir, 'bad.txt')
    await writeFile(path, Buffer.from([65, 0, 66]))

    await expect(
      normalizeAttachments([
        { kind: 'path', path, name: 'bad.txt', mimeType: 'text/plain', sourceKind: 'dialog' }
      ])
    ).rejects.toThrow('binary-like')
  })
})

describe('normalizeAttachments', () => {
  it('normalizes inline image data by stripping data URL prefix', async () => {
    const result = await normalizeAttachments([
      {
        kind: 'inline',
        name: 'paste.png',
        mimeType: 'image/png',
        data: 'data:image/png;base64,abc123',
        sourceKind: 'clipboard'
      }
    ])

    expect(result.attachmentImages[0]).toMatchObject({ data: 'abc123', sourceKind: 'clipboard' })
  })

  it('preserves text beyond 24,000 characters and 256KB in the saved file (AC22)', async () => {
    const dir = await makeHomeTempDir()
    const path = join(dir, 'large.txt')
    const original = 'a'.repeat(300_000) + '\nKEEP_THIS_END'
    await writeFile(path, original)
    const directory = await makeTempDir()

    const result = await normalizeAttachments(
      [
        {
          kind: 'path',
          path,
          name: 'large.txt',
          mimeType: 'text/plain',
          sourceKind: 'dialog'
        }
      ],
      { directory, views: [] }
    )

    const attachment = result.attachmentTexts[0]
    expect(await readFile(attachment.path, 'utf8')).toBe(original)
    expect(attachment).toMatchObject({
      sizeBytes: Buffer.byteLength(original),
      path: result.attachmentViews![0].path
    })
    for (const field of ['text', 'charsOriginal', 'charsIncluded', 'truncated']) {
      expect(attachment).not.toHaveProperty(field)
    }
  })

  it('stores dialog, drop and clipboard bytes at unique paths while preserving display views and model data', async () => {
    const source = await makeHomeTempDir()
    const directory = await makeTempDir()
    const path = join(source, 'note.md')
    await writeFile(path, '# Reference')
    const image = Buffer.from('clipboard image bytes')
    const attachments = [
      {
        kind: 'path' as const,
        path,
        name: 'note.md',
        mimeType: 'text/markdown',
        sourceKind: 'dialog' as const
      },
      {
        kind: 'path' as const,
        path,
        name: 'note.md',
        mimeType: 'text/markdown',
        sourceKind: 'drag_drop' as const
      },
      {
        kind: 'inline' as const,
        name: 'note.md',
        mimeType: 'image/png',
        data: image.toString('base64'),
        sourceKind: 'clipboard' as const
      }
    ]
    const views = [
      {
        id: 'original-view',
        name: 'note.md',
        mimeType: 'text/markdown',
        kind: 'file' as const,
        path: '/forged',
        sha256: 'forged'
      }
    ]
    const result = await normalizeAttachments(attachments, { directory, views })
    expect(result.attachmentViews).toHaveLength(3)
    expect(new Set(result.attachmentViews!.map((view) => view.path)).size).toBe(3)
    expect(result.attachmentViews![0]).toMatchObject({ id: 'original-view', name: 'note.md' })
    for (const [index, view] of result.attachmentViews!.entries()) {
      expect(dirname(view.path!)).toBe(await realpath(directory))
      expect(basename(view.path!)).not.toBe('note.md')
      const bytes = await readFile(view.path!)
      expect(bytes).toEqual(index === 2 ? image : Buffer.from('# Reference'))
      expect(view.sha256).toBe(createHash('sha256').update(bytes).digest('hex'))
    }
    expect(result.attachmentTexts[0]).toMatchObject({
      path: result.attachmentViews![0].path
    })
    expect(result.attachmentImages[0]).toMatchObject({
      data: image.toString('base64'),
      path: result.attachmentViews![2].path,
      sourceKind: 'clipboard'
    })
    expect(await readFile(path, 'utf8')).toBe('# Reference')
  })

  it('sanitizes stored names so quoted CLI mentions have no embedded quotes (AC21)', async () => {
    const path = join(await makeHomeTempDir(), 'source.md')
    await writeFile(path, 'reference')
    const directory = await makeTempDir()
    const result = await normalizeAttachments(
      [
        {
          kind: 'path',
          path,
          name: '../../quoted"name?:file.md',
          mimeType: 'text/markdown',
          sourceKind: 'dialog'
        }
      ],
      { directory, views: [] }
    )
    expect(result.attachmentTexts[0].path).not.toContain('"')
    expect(dirname(result.attachmentTexts[0].path)).toBe(await realpath(directory))
    expect(await readFile(result.attachmentTexts[0].path, 'utf8')).toBe('reference')
  })

  it.each(['issue#12.md', 'C# notes.md', 'lines#L2-4.txt', 'a#b#c.md'])(
    'CLI mentions read the saved bytes of %s from dialog and drop without renaming display views (0245 D1)',
    async (name) => {
      const path = join(await makeHomeTempDir(), name)
      const original = Buffer.from(`# Reference\n${name}\nKeep the complete attachment.\n`)
      await writeFile(path, original)
      const directory = await makeTempDir()
      const result = await normalizeAttachments(
        (['dialog', 'drag_drop'] as const).map((sourceKind) => ({
          kind: 'path' as const,
          path,
          name,
          mimeType: 'text/plain',
          sourceKind
        })),
        { directory, views: [] }
      )

      const savedPaths = result.attachmentTexts.map((attachment) => attachment.path)
      const content = buildTurnContent('review', result.attachmentTexts, [], [])
      const cliPaths = cliMentionPaths(content as string)
      expect(cliPaths).toEqual(savedPaths)
      expect(new Set(savedPaths).size).toBe(2)
      expect(result.attachmentViews!.map((view) => view.name)).toEqual([name, name])
      expect(result.attachmentViews!.map((view) => view.path)).toEqual(savedPaths)
      for (const cliPath of cliPaths) {
        expect(dirname(cliPath)).toBe(await realpath(directory))
        expect(await readFile(cliPath)).toEqual(original)
      }
      expect(await readFile(path)).toEqual(original)
    }
  )

  it('rejects unsupported text extensions before passing a path to the CLI (AC22)', async () => {
    const path = join(await makeHomeTempDir(), 'script.ts')
    await writeFile(path, 'text')
    await expect(
      normalizeAttachments([
        {
          kind: 'path',
          path,
          name: 'script.ts',
          mimeType: 'text/plain',
          sourceKind: 'dialog'
        }
      ])
    ).rejects.toThrow('unsupported attachment type')
  })

  it('rolls back files from this batch when a later attachment fails', async () => {
    const directory = await makeTempDir()
    await writeFile(join(directory, 'unrelated.txt'), 'keep')
    await expect(
      normalizeAttachments(
        [
          {
            kind: 'inline',
            name: 'paste.png',
            mimeType: 'image/png',
            data: 'YWJj',
            sourceKind: 'clipboard'
          },
          {
            kind: 'inline',
            name: 'bad.txt',
            mimeType: 'text/plain',
            data: 'YWJj',
            sourceKind: 'clipboard'
          }
        ],
        { directory, views: [] }
      )
    ).rejects.toThrow('must be an image')
    expect(await readdir(directory)).toEqual(['unrelated.txt'])
  })

  it('rejects redirected storage roots before writing attachment bytes', async () => {
    const container = await makeTempDir()
    const actual = await makeTempDir()
    const directory = join(container, 'redirect')
    await symlink(actual, directory, process.platform === 'win32' ? 'junction' : 'dir')
    await expect(
      normalizeAttachments(
        [
          {
            kind: 'inline',
            name: 'paste.png',
            mimeType: 'image/png',
            data: 'YWJj',
            sourceKind: 'clipboard'
          }
        ],
        { directory, views: [] }
      )
    ).rejects.toThrow('unsafe attachment directory')
    expect(await readdir(actual)).toEqual([])
  })

  it('bounds actual file bytes regardless of the advertised size and rejects malformed clipboard data', async () => {
    const source = await makeHomeTempDir()
    const directory = await makeTempDir()
    const path = join(source, 'large.txt')
    await writeFile(path, '')
    await truncate(path, MAX_ATTACHMENT_BYTES + 1)
    await expect(
      normalizeAttachments(
        [
          {
            kind: 'path',
            path,
            name: 'large.txt',
            mimeType: 'text/plain',
            sizeBytes: 1,
            sourceKind: 'drag_drop'
          }
        ],
        { directory, views: [] }
      )
    ).rejects.toThrow('32 MiB')
    await expect(
      normalizeAttachments(
        [
          {
            kind: 'inline',
            name: 'paste.png',
            mimeType: 'image/png',
            data: 'not base64!?',
            sourceKind: 'clipboard'
          }
        ],
        { directory, views: [] }
      )
    ).rejects.toThrow('base64')
    expect(await readdir(directory)).toEqual([])
  })
})

// 0110 — 청크 인코딩은 단일 toString('base64') 와 결과가 바이트 동일해야 한다(패딩 경계 3의 배수).
describe('bufferToBase64Chunked', () => {
  it('청크 경계·비정렬 chunkBytes·소형 버퍼 모두 단일 인코딩과 동치', async () => {
    const sizes = [0, 1, 2, 3, 4, 5, 6, 7, 100, 1024, 3 * 1024 + 1]
    for (const size of sizes) {
      const buf = Buffer.from(Array.from({ length: size }, (_, i) => (i * 7 + 13) % 256))
      const expected = buf.toString('base64')
      // 3의 배수 / 비정렬(내부에서 3의 배수로 내림) / 최소값 미만(3으로 클램프) 청크 크기.
      for (const chunk of [3, 4, 5, 64, 1, 2]) {
        expect(await bufferToBase64Chunked(buf, chunk)).toBe(expected)
      }
    }
  })

  it('기본 청크(3MiB)보다 작은 버퍼는 단일 패스로 인코딩한다', async () => {
    const buf = Buffer.from('hello world')
    expect(await bufferToBase64Chunked(buf)).toBe(buf.toString('base64'))
  })
})
