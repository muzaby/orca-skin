// 0346 IT-01 · AR-01 — 에이전트 호스트의 세션 이벤트 출구 전수(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 에이전트 호스트 소스(시험 제외)를 TypeScript AST로 읽어 본다:
// ① 버스(TypedBus · turn.event 맵 · 턴 sink)가 사라졌다.
// ② 창 전송 함수(`sendChatEvent`·`broadcastChatEvent`·`broadcastBackgroundEvent`)의 값 사용은 plan §10 표의
//    파일·개수와 정확히 같다(hook 원천이 아닌 직접 전송과 발행기·저장 송신기의 최종 전달만 남는다).
// ③ `.publish({ route })` 호출은 plan §10 표의 파일·경로·개수와 정확히 같다(route 가 리터럴이 아니면 '?').
// ④ 발행기는 `bootstrap.ts` 에서 한 번 만들고 저장 송신·제목·중계 단계를 저장 송신기와 제목 생성기에 잇는다.
//
// 0360 S-12 정정(설계 턴): 창 통지가 세션 이벤트가 된다(0360 D-001 · D-007). 후계 없는 `message.submitted` 는 창으로
// 보내지 않고(`enqueue.ts` 3 → 2), 보내기 거절 오류들은 `prompt.cancelled` 를 내는 거절 함수 하나로 보낸다(`send.ts`
// 15 → 5). 출구 파일과 발행 경로 표는 그대로다.
//
// 0364 S-12 정정(설계 턴): 사용자 중단(옛 `turn.aborted`)은 창 페이로드가 없던 중계라 사라진다(`index.ts` relay 1 → 0 ·
// `turn-coordinator.ts` relay 5 → 4) — 응답을 닫는 ACP `idle` 이 창의 끝이다.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const AGENT = join(APP, 'src', 'agent')
const SEND_NAMES = new Set(['sendChatEvent', 'broadcastChatEvent', 'broadcastBackgroundEvent'])
const BUS_NAMES = new Set(['TypedBus', 'MainBus', 'OoBusEvents', 'TurnEventSink'])

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sources(path)
    if (!/\.tsx?$/.test(entry.name) || /\.(test|testfixture)\.tsx?$/.test(entry.name)) return []
    return [path]
  })
}

interface Census {
  sends: Map<string, number>
  publishes: Map<string, number>
  busNames: string[]
  busEmits: string[]
  publisherFactories: Array<{ file: string; props: Record<string, string> }>
}

function census(): Census {
  const result: Census = {
    sends: new Map(),
    publishes: new Map(),
    busNames: [],
    busEmits: [],
    publisherFactories: []
  }
  const bump = (map: Map<string, number>, key: string): void => {
    map.set(key, (map.get(key) ?? 0) + 1)
  }
  for (const path of sources(AGENT)) {
    const file = relative(AGENT, path).replaceAll('\\', '/')
    const text = readFileSync(path, 'utf8')
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true)
    const visit = (node: ts.Node): void => {
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return
      if (ts.isIdentifier(node)) {
        if (
          SEND_NAMES.has(node.text) &&
          !(ts.isPropertyAssignment(node.parent) && node.parent.name === node)
        )
          bump(result.sends, file)
        if (BUS_NAMES.has(node.text)) result.busNames.push(`${file}:${node.text}`)
      }
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        const name = node.expression.name.text
        const target = node.expression.expression.getText(source)
        if (name === 'emit' && /(^|\.)bus$/.test(target)) result.busEmits.push(file)
        if (
          name === 'publish' &&
          node.arguments.length === 1 &&
          ts.isObjectLiteralExpression(node.arguments[0]!)
        ) {
          const route = node.arguments[0]!.properties.find(
            (p): p is ts.PropertyAssignment =>
              ts.isPropertyAssignment(p) && p.name.getText(source) === 'route'
          )
          if (route) {
            const value = ts.isStringLiteral(route.initializer) ? route.initializer.text : '?'
            bump(result.publishes, `${file} ${value}`)
          }
        }
      }
      if (
        ts.isCallExpression(node) &&
        node.expression.getText(source) === 'createSessionPublisher'
      ) {
        const props: Record<string, string> = {}
        const arg = node.arguments[0]
        if (arg && ts.isObjectLiteralExpression(arg)) {
          for (const p of arg.properties)
            if (p.name) props[p.name.getText(source)] = p.getText(source)
        }
        result.publisherFactories.push({ file, props })
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
  return result
}

const sorted = (map: Map<string, number>): Record<string, number> =>
  Object.fromEntries([...map.entries()].sort(([a], [b]) => a.localeCompare(b)))

describe('0346 IT-01 세션 이벤트 출구', () => {
  const found = census()

  it('버스와 턴 sink 가 없다', () => {
    expect(existsSync(join(AGENT, 'infra', 'bus', 'index.ts'))).toBe(false)
    expect(existsSync(join(AGENT, 'contracts', 'bus-events.ts'))).toBe(false)
    expect(found.busNames).toEqual([])
    expect(found.busEmits).toEqual([])
  })

  it('창 전송 함수의 값 사용은 표의 파일·개수뿐이다', () => {
    expect(sorted(found.sends)).toEqual({
      'app/agent-host/bootstrap.ts': 7,
      'app/chat-turn/enqueue.ts': 2,
      'app/chat-turn/index.ts': 3,
      'app/chat-turn/send.ts': 5
    })
  })

  it('발행 호출은 표의 파일·경로·개수와 같다', () => {
    expect(sorted(found.publishes)).toEqual({
      'app/agent-host/bootstrap.ts direct': 1,
      'app/agent-host/bootstrap.ts turn': 1,
      'app/chat-turn/approval.ts relay': 2,
      'app/chat-turn/background.ts background': 1,
      'app/chat-turn/index.ts turn': 1,
      'app/chat-turn/permission-mode-observer.ts direct': 1,
      'app/chat-turn/send.ts direct': 4,
      'features/chat/turn-coordinator.ts relay': 4,
      'features/chat/turn-coordinator.ts turn': 1
    })
  })

  it('발행기는 조립에서 한 번 만들고 단계를 저장 송신기·제목 생성기에 잇는다', () => {
    expect(found.publisherFactories.map((f) => f.file)).toEqual(['app/agent-host/bootstrap.ts'])
    const props = found.publisherFactories[0]!.props
    expect(Object.keys(props).sort()).toEqual(
      ['broadcastBackground', 'persist', 'relay', 'reportStageError', 'sendChat', 'title'].sort()
    )
    expect(props.persist).toContain('.onTurnEvent(')
    expect(props.title).toContain('.maybeStart(')
    expect(props.relay).toContain('.relay(')
  })
})
