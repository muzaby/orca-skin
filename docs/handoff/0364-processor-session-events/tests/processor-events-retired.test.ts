// 0364 AT-02 · R-02 — 어댑터 밖 코드는 옛 이벤트를 읽지도 만들지도 않고, 현재 상태 문서가 새 길을 말한다(보호 시험 · 설계 턴
// 작성, 구현자 수정 불가).
//
// - 에이전트 호스트(`app/src/agent`)와 공용(`app/src/node`)의 프로덕션 소스에서 어댑터 폴더 밖에는 옛 이벤트 타입 · 어댑터 출력
//   묶음 · 짝 장치 이름이 식별자로 없다. 주석은 세지 않는다.
// - 같은 자리에서 옛 종류 이름이 문자열로 없다. 점이 든 이름은 어느 자리든 세고, 한 낱말(`error` · `telemetry`)은 `type` 칸과
//   `.type` 비교에서만 센다. 새 세션 이벤트에도 있는 이름(`session.schedules` · `artifact.published`)은 뺀다.
// - 옛 종류 목록 파일 `agent/shared/model-output.ts` 는 어댑터만 import 한다(어댑터의 모델 출력 판정표 — 다음 단계가 지운다).
// - 현재 상태 문서와 폴더 지침은 짝 장치 · 어댑터 출력 묶음을 말하지 않고, 채널 `run()` 과 처리기 표지 `processor.inserted` 를
//   말한다. 로그 문서는 기록하지 않는 델타를 지금 이름으로 말한다. 문장은 구현자가 쓴다.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8').replaceAll('\r\n', '\n')

const OLD_NAMES = new Set([
  'NormalizedEvent',
  'ProviderMessageBatch',
  'eventBatches',
  'acpSourceOf',
  'takeAcp',
  'toScreenEvent'
])
const OLD_KINDS = new Set([
  'response.boundary',
  'session.updated',
  'session.compacted',
  'worktree.preparing',
  'message.delta',
  'message.completed',
  'message.reasoning',
  'message.reasoning.delta',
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
])
const OLD_WORDS = new Set(['error', 'telemetry'])
const ADAPTER_LIST = 'app/src/agent/shared/model-output.ts'

function files(dir: string, keep: (rel: string) => boolean): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`
    if (entry.isDirectory()) return files(rel, keep)
    return keep(rel) ? [rel] : []
  })
}

const production = (rel: string): boolean =>
  /\.(?:ts|mts|cts)$/.test(rel) &&
  !/\.test\.ts$|\.testfixture\.ts$/.test(rel) &&
  !/^app\/src\/(?:agent|node)\/adapters\//.test(rel)

const named = (name: ts.Node | undefined): boolean =>
  !!name && (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) && name.text === 'type'

/** 문자열이 이벤트 종류 칸에 있는가 — `{ type: '…' }` · `x.type === '…'` · `switch (x.type)` · 타입 선언의 `type` 칸. */
function inTypeSlot(node: ts.Node): boolean {
  let at = node.parent
  while (
    ts.isLiteralTypeNode(at) ||
    ts.isUnionTypeNode(at) ||
    ts.isAsExpression(at) ||
    ts.isSatisfiesExpression(at) ||
    ts.isParenthesizedExpression(at) ||
    ts.isConditionalExpression(at)
  )
    at = at.parent
  if (ts.isPropertyAssignment(at) || ts.isPropertySignature(at)) return named(at.name)
  const read = (value: ts.Expression): boolean =>
    ts.isPropertyAccessExpression(value) ? named(value.name) : named(value)
  if (ts.isBinaryExpression(at)) return read(at.left) || read(at.right)
  if (ts.isCaseClause(at)) return read(at.parent.parent.expression)
  return false
}

function hits(path: string): string[] {
  const source = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true)
  const found: string[] = []
  const visit = (node: ts.Node): void => {
    const old =
      (ts.isIdentifier(node) && OLD_NAMES.has(node.text)) ||
      (ts.isStringLiteralLike(node) &&
        (OLD_KINDS.has(node.text) || (OLD_WORDS.has(node.text) && inTypeSlot(node))))
    if (old)
      found.push(
        `${path}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${(node as ts.Identifier).text}`
      )
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

describe('0364 AT-02 어댑터 밖의 옛 이벤트와 현재 상태 문서', () => {
  it('에이전트 호스트 · 공용 소스의 어댑터 밖에는 옛 이벤트 이름과 종류가 없다', () => {
    const sources = [...files('app/src/agent', production), ...files('app/src/node', production)]
    for (const path of [
      'app/src/agent/features/sessions/session-runtime.ts',
      'app/src/agent/features/chat/turn-coordinator.ts',
      'app/src/agent/app/agent-host/persistence-sender.ts',
      'app/src/node/contracts/ports.ts'
    ])
      expect(sources).toContain(path)
    expect(sources.filter((path) => path !== ADAPTER_LIST).flatMap(hits)).toEqual([])
  })

  it('옛 종류 목록 파일은 어댑터만 import 하고, 짝 장치 파일은 없다', () => {
    const importers = files('app/src', (rel) => /\.tsx?$/.test(rel) && !/\.test\.tsx?$/.test(rel))
      .filter((path) => /from '[^']*\/model-output'/.test(read(path)))
      .filter((path) => !path.startsWith('app/src/agent/adapters/'))
    expect(importers).toEqual([])
    expect(existsSync(join(ROOT, 'app/src/agent/features/sessions/acp-received.ts'))).toBe(false)
  })

  it('현재 상태 문서와 폴더 지침은 짝 장치 · 어댑터 출력 묶음을 말하지 않는다', () => {
    const docs = [
      ...files('docs/arch', (rel) => rel.endsWith('.md')),
      'docs/TRD.md',
      'docs/IPC_CONTRACT.md',
      'docs/GLOSSARY.md',
      ...files('app/src', (rel) => rel.endsWith('/AGENTS.md'))
    ]
    expect(docs).toContain('docs/arch/backend/runtime-ipc.md')
    expect(docs).toContain('app/src/agent/AGENTS.md')
    const old = /\b(?:ProviderMessageBatch|eventBatches|acpSourceOf|takeAcp)\b/g
    expect(
      docs.flatMap((path) =>
        read(path)
          .split('\n')
          .flatMap((line, index) =>
            [...line.matchAll(old)].map((match) => `${path}:${index + 1} ${match[0]}`)
          )
      )
    ).toEqual([])
  })

  it('실행 계약 · 처리기 문서는 채널 run() 과 처리기 표지를, 호스트 지침은 새 종류를 말한다', () => {
    expect(read('docs/arch/backend/adapters.md')).toContain('`run()`')
    const ipc = read('docs/arch/backend/runtime-ipc.md')
    expect(ipc).toContain('`run()`')
    expect(ipc).toContain('`processor.inserted`')
    const outlet =
      read('app/src/agent/AGENTS.md')
        .split(/^## 세션 이벤트 출구[^\n]*$/m)[1]
        ?.split(/^## /m)[0] ?? ''
    for (const kind of ['`prompt.accepted`', '`session.notice`']) expect(outlet).toContain(kind)
    expect(outlet).not.toMatch(/turn\.retrying|message\.committed/)
  })

  it('로그 문서는 기록하지 않는 델타를 지금 이름으로 말한다', () => {
    const logs = read('docs/arch/backend/observability.md')
    for (const update of ['`agent_message_chunk`', '`agent_thought_chunk`'])
      expect(logs).toContain(update)
    expect(logs).not.toMatch(/message\.(?:reasoning\.)?delta/)
  })

  it('ADR-027 의 짝 장치 절은 0364 가 지웠다고 적는다', () => {
    const section =
      read('docs/decisions/027-session-events-storage.md')
        .split(/^## 짝 장치$/m)[1]
        ?.split(/^## /m)[0] ?? ''
    expect(section).toContain('](../handoff/0364-processor-session-events/plan.md)')
  })
})
