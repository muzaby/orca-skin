// 0365 AT-02 · R-02 — 옛 이벤트 이름이 코드와 현재 상태 문서에서 사라지고, 어댑터의 출력은 ACP 하나다(보호 시험 · 설계 턴
// 작성, 구현자 수정 불가).
//
// - `app/src` · `app/scripts` 의 모든 TypeScript · JavaScript 소스(시험 · 표본 포함)에 옛 이름이 식별자로 없다. 주석과 문자열은
//   세지 않는다 — 없음을 확인하는 정책 시험과 타입 표본이 이름을 문자열로 든다.
// - 어댑터 밖 생산 소스와 실기 도구(`app/scripts`)에 옛 종류 이름이 문자열로 없다 — 처리기 출력과 창 이벤트는 세션 이벤트다.
// - 하네스 해석 값 `HarnessEvent` 는 어댑터 폴더(`agent/adapters`) 밖에서 import 도 이름도 없다.
// - 채널(`LiveTurn`)에는 출력 열(비동기 반복자)이 없고 `run()` 이 있다. 과도기 파일 둘이 없다.
// - 현재 상태 문서에는 옛 이름이 없고, 창 · 처리기 쪽을 말하는 문서에는 옛 종류 이름도 없다. IPC 계약 3절의 표는 세션
//   이벤트 종류마다 한 행이다. 결정 기록(ADR) · 지난 작업 · 외부 문서는 과거 기록이라 세지 않는다. 문장은 구현자가 쓴다.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const OLD_NAMES = [
  'NormalizedEvent',
  'RetiredEventSuccessors',
  'ProviderMessageBatch',
  'eventBatches',
  'routeNativeSession',
  'channelRun',
  'MessageOwner',
  'PartEventType',
  'PART_EVENT_TYPES'
]
/** 세션 이벤트에 없는 옛 종류 — `session.schedules` · `artifact.published` 는 새 이름이기도 하다. */
const OLD_KINDS = [
  'response.boundary',
  'session.updated',
  'session.compacted',
  'worktree.preparing',
  'message.delta',
  'message.completed',
  'message.reasoning',
  'message.queued',
  'message.submitted',
  'message.committed',
  'message.cancelled',
  'input.echo',
  'input.received',
  'chat.activity',
  'tool.call.started',
  'tool.call.completed',
  'tool.call.retracted',
  'output.captured',
  'subagent.task',
  'turn.retrying',
  'turn.aborted',
  'turn.ended',
  'permission.requested',
  'permission.resolved'
]
const HARNESS_EVENT = 'app/src/agent/adapters/common/harness-event.ts'
const LIVE_TURN = 'app/src/node/adapters/common/types.ts'

function files(dir: string, keep: (rel: string) => boolean): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`
    if (entry.isDirectory()) return files(rel, keep)
    return keep(rel) ? [rel] : []
  })
}

function parse(path: string): ts.SourceFile {
  return ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true)
}

/** 소스에서 `names` 가 식별자로 나온 자리. */
function identifiers(path: string, names: ReadonlySet<string>): string[] {
  const text = read(path)
  if (![...names].some((name) => text.includes(name))) return []
  const source = parse(path)
  const found: string[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && names.has(node.text))
      found.push(
        `${path}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${node.text}`
      )
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

const isSource = (rel: string): boolean => /\.(?:tsx?|mts|cts|mjs|cjs|js)$/.test(rel)
const sources = [...files('app/src', isSource), ...files('app/scripts', isSource)]

/** 소스에서 `kinds` 가 문자열로 나온 자리. */
function strings(path: string, kinds: ReadonlySet<string>): string[] {
  const text = read(path)
  if (![...kinds].some((kind) => text.includes(kind))) return []
  const source = parse(path)
  const found: string[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isStringLiteralLike(node) && kinds.has(node.text))
      found.push(
        `${path}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${node.text}`
      )
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

/** 문서 줄에서 `pattern` 이 나온 자리. */
const lines = (paths: string[], pattern: RegExp): string[] =>
  paths.flatMap((path) =>
    read(path)
      .split('\n')
      .flatMap((line, index) =>
        [...line.matchAll(pattern)].map((match) => `${path}:${index + 1} ${match[0]}`)
      )
  )
const isDoc = (rel: string): boolean => rel.endsWith('.md')

describe('0365 AT-02 어댑터 출력은 ACP 하나 — 코드', () => {
  it('옛 이벤트 이름이 소스와 시험 어디에도 식별자로 없다', () => {
    for (const path of [
      'app/src/shared/ipc.ts',
      LIVE_TURN,
      'app/src/agent/adapters/claude/adapter.ts',
      'app/src/renderer/src/features/chat/legacySessionEvent.testfixture.ts',
      'app/scripts/check-doc-inventory.mjs'
    ])
      expect(sources).toContain(path)
    const names = new Set(OLD_NAMES)
    expect(sources.flatMap((path) => identifiers(path, names))).toEqual([])
  })

  it('어댑터 밖 생산 소스와 실기 도구에 옛 종류 이름이 없다', () => {
    const readers = sources.filter(
      (path) =>
        !/\.(?:test|testfixture)\.[a-z]+$/.test(path) && !path.startsWith('app/src/agent/adapters/')
    )
    for (const path of [
      'app/src/renderer/src/features/chat/reducer/chatReducer.ts',
      'app/src/data/features/history/writer.ts',
      'app/scripts/smoke-opencode-retention.mjs',
      'app/scripts/transcript-layout/accepted-failures.mjs'
    ])
      expect(readers).toContain(path)
    const kinds = new Set([...OLD_KINDS, 'message.reasoning.delta'])
    expect(readers.flatMap((path) => strings(path, kinds))).toEqual([])
  })

  it('하네스 해석 값은 어댑터 폴더 밖으로 나가지 않는다', () => {
    expect(existsSync(join(ROOT, HARNESS_EVENT))).toBe(true)
    const outside = sources.filter((path) => !path.startsWith('app/src/agent/adapters/'))
    expect(outside.flatMap((path) => identifiers(path, new Set(['HarnessEvent'])))).toEqual([])
    expect(outside.filter((path) => /from '[^']*\/harness-event'/.test(read(path)))).toEqual([])
  })

  it('채널에는 출력 열이 없고 run() 이 있으며, 과도기 파일이 없다', () => {
    const live = parse(LIVE_TURN).statements.find(
      (node): node is ts.InterfaceDeclaration =>
        ts.isInterfaceDeclaration(node) && node.name.text === 'LiveTurn'
    )
    expect(live).toBeDefined()
    const members = live!.members.map((member) => member.getText())
    expect(members.some((text) => /^run\(\)/.test(text))).toBe(true)
    expect(members.filter((text) => /Async(?:Iterable|Iterator|Generator)/.test(text))).toEqual([])
    // 과도기 별칭(출력 열을 뺀 채널 타입)도 없다 — 채널 타입은 하나다.
    expect(identifiers(LIVE_TURN, new Set(['LiveChannel']))).toEqual([])
    for (const path of [
      'app/src/agent/adapters/common/channel-run.ts',
      'app/src/agent/shared/model-output.ts'
    ])
      expect([path, existsSync(join(ROOT, path))]).toEqual([path, false])
  })
})

describe('0365 AT-02 어댑터 출력은 ACP 하나 — 현재 상태 문서', () => {
  const current = [
    ...files('docs/arch', isDoc),
    ...files('docs/guides', isDoc),
    ...files('docs/generated', isDoc),
    ...readdirSync(join(ROOT, 'docs'))
      .filter(isDoc)
      .map((name) => `docs/${name}`),
    ...files('app/src', (rel) => rel.endsWith('/AGENTS.md')),
    'app/AGENTS.md',
    'AGENTS.md'
  ]

  it('옛 이벤트 이름을 말하지 않는다', () => {
    for (const path of [
      'docs/IPC_CONTRACT.md',
      'docs/arch/backend/provider-runtime.md',
      'docs/generated/inventory.md',
      'app/src/AGENTS.md'
    ])
      expect(current).toContain(path)
    expect(lines(current, new RegExp(`\\b(?:${OLD_NAMES.join('|')})\\b`, 'g'))).toEqual([])
  })

  it('창 · 처리기 쪽 문서는 옛 종류 이름을 말하지 않는다', () => {
    const consumers = [
      ...files('docs/arch/frontend', isDoc),
      'docs/arch/backend/runtime-ipc.md',
      'docs/generated/inventory.md',
      'docs/IPC_CONTRACT.md',
      'docs/GLOSSARY.md',
      'docs/TRD.md'
    ]
    const old = new RegExp(
      `\\b(?:${OLD_KINDS.map((kind) => kind.replaceAll('.', '\\.')).join('|')})\\b`,
      'g'
    )
    expect(lines(consumers, old)).toEqual([])
  })

  it('IPC 계약 3절의 표는 세션 이벤트 종류마다 한 행이다', () => {
    const union = parse('app/src/shared/session-events.ts').statements.find(
      (node): node is ts.TypeAliasDeclaration =>
        ts.isTypeAliasDeclaration(node) && node.name.text === 'SessionEventType'
    )?.type
    if (!union || !ts.isUnionTypeNode(union)) throw new Error('SessionEventType 합집합이 없다')
    const kinds = union.types.map((type) => type.getText().slice(1, -1))
    expect(kinds).toContain('session.message')
    const section =
      read('docs/IPC_CONTRACT.md')
        .split(/^## 3\. [^\n]*$/m)[1]
        ?.split(/^## /m)[0] ?? ''
    const rows = [...section.matchAll(/^\| `([a-z]+\.[a-z_.]+)`/gm)].map((match) => match[1]!)
    expect(rows.sort()).toEqual(kinds.sort())
  })
})
