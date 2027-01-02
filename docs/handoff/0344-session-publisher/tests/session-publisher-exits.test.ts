// 0344 IT-01 · AR-01 — 창으로 가는 hook 원천 이벤트의 출구는 세션 발행기 하나다
// (보호 시험 · 설계 턴 작성, 구현자 수정 불가).
//
// 에이전트 호스트 소스(`src/agent`, 시험 제외)를 TypeScript AST 로 읽어 두 가지를 센다.
// 1) 창 직접 전송 — `sendChatEvent`·`broadcastChatEvent`·`broadcastBackgroundEvent` 를 값으로 쓰는 자리(import·타입
//    자리 제외). 호출 인자가 `type` 리터럴을 가진 객체면 그 type, 아니면 `?` 다. 남는 것은 hook 원천이 아닌 자리뿐이다:
//    턴 전 거절 오류 · 취소 응답 · 큐 이벤트 · 준비 진행 · 주인 없는 방송 · 발행기 자체의 전달 함수(ADR-015).
// 2) 발행 — `.publish({ route: '<리터럴>', … })` 호출. 경로 · 턴(`null` 리터럴이면 null) · 이벤트 type 리터럴로 센다.
// 조립 배선(발행기 생성 1 · 송신기 send/failTurn · 채팅 핸들러 주입)도 여기서 본다. 동작은 AT-01·ST-01 이 본다.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const APP = join(__dirname, '..', '..')
const AGENT = join(APP, 'src', 'agent')
const DIRECT = new Set(['sendChatEvent', 'broadcastChatEvent', 'broadcastBackgroundEvent'])

function walk(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) return walk(full)
    if (!/\.tsx?$/.test(entry) || /\.d\.ts$/.test(entry)) return []
    if (/\.(test|testfixture|testlib)\.tsx?$/.test(entry)) return []
    return [full]
  })
}

const FILES = walk(AGENT).map((file) => ({
  rel: relative(AGENT, file).split(sep).join('/'),
  source: ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
}))

function source(rel: string): ts.SourceFile {
  const found = FILES.find((file) => file.rel === rel)
  if (!found) throw new Error(`없다: src/agent/${rel}`)
  return found.source
}

function property(node: ts.ObjectLiteralExpression, name: string): ts.Node | undefined {
  for (const item of node.properties) {
    if (ts.isShorthandPropertyAssignment(item) && item.name.text === name) return item.name
    if (ts.isPropertyAssignment(item) && item.name.getText() === name) return item.initializer
  }
  return undefined
}

function typeLiteral(node: ts.Node | undefined): string {
  if (!node || !ts.isObjectLiteralExpression(node)) return '?'
  const type = property(node, 'type')
  return type && ts.isStringLiteral(type) ? type.text : '?'
}

// import 와 타입 자리는 값 출구가 아니다.
function visitValues(node: ts.Node, visit: (node: ts.Node) => void): void {
  if (ts.isImportDeclaration(node) || ts.isTypeNode(node)) return
  visit(node)
  ts.forEachChild(node, (child) => visitValues(child, visit))
}

function directExits(): string[] {
  const out: string[] = []
  for (const { rel, source: file } of FILES) {
    visitValues(file, (node) => {
      if (!ts.isIdentifier(node) || !DIRECT.has(node.text)) return
      const parent = node.parent
      if (ts.isPropertyAccessExpression(parent) && parent.name === node) return
      let type = '?'
      if (ts.isCallExpression(parent) && parent.expression === node) {
        const argument = node.text === 'sendChatEvent' ? parent.arguments[1] : parent.arguments[0]
        type = typeLiteral(argument)
      }
      out.push(`${rel} ${node.text}:${type}`)
    })
  }
  return out.sort()
}

function publishCalls(): string[] {
  const out: string[] = []
  for (const { rel, source: file } of FILES) {
    visitValues(file, (node) => {
      if (!ts.isCallExpression(node)) return
      const callee = node.expression
      if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== 'publish') return
      const input = node.arguments[0]
      if (!input || !ts.isObjectLiteralExpression(input)) return
      const route = property(input, 'route')
      if (!route) return
      const routeText = ts.isStringLiteral(route) ? route.text : '?'
      const turn = property(input, 'turn')
      const turnText = !turn ? '-' : turn.kind === ts.SyntaxKind.NullKeyword ? 'null' : 'turn'
      out.push(`${rel} ${routeText}:${turnText}:${typeLiteral(property(input, 'event'))}`)
    })
  }
  return out.sort()
}

function calls(file: ts.SourceFile, name: string): ts.CallExpression[] {
  const out: ts.CallExpression[] = []
  visitValues(file, (node) => {
    if (!ts.isCallExpression(node)) return
    const callee = node.expression
    const called = ts.isIdentifier(callee)
      ? callee.text
      : ts.isPropertyAccessExpression(callee)
        ? callee.name.text
        : undefined
    if (called === name) out.push(node)
  })
  return out
}

function objectArgument(call: ts.CallExpression): ts.ObjectLiteralExpression {
  const argument = call.arguments[0]
  if (!argument || !ts.isObjectLiteralExpression(argument)) throw new Error('객체 인자가 아니다')
  return argument
}

const repeat = (key: string, n: number): string[] => Array.from({ length: n }, () => key)

describe('0344 IT-01 hook 원천 이벤트의 출구', () => {
  it('창 직접 전송은 hook 원천이 아닌 자리만 남는다 — 자리·종류·개수가 정확히 이것이다', () => {
    expect(directExits()).toEqual(
      [
        // 발행기의 전달 함수와 주인 없는 방송(채팅 중계 통지 · 활동 사본 · 산출물 게시 알림).
        'app/agent-host/bootstrap.ts sendChatEvent:?',
        'app/agent-host/bootstrap.ts broadcastBackgroundEvent:?',
        ...repeat('app/agent-host/bootstrap.ts broadcastChatEvent:?', 2),
        'app/agent-host/bootstrap.ts broadcastChatEvent:artifact.published',
        // 큐 거절 · 대기열 · 제출 확인.
        'app/chat-turn/enqueue.ts sendChatEvent:error',
        'app/chat-turn/enqueue.ts sendChatEvent:message.queued',
        'app/chat-turn/enqueue.ts sendChatEvent:message.submitted',
        // 예약 취소 응답과 세션 전체 중단의 취소 응답.
        ...repeat('app/chat-turn/index.ts sendChatEvent:message.cancelled', 2),
        'app/chat-turn/index.ts sendChatEvent:?',
        // 턴 전 거절·준비 실패 오류 · 취소 응답 · worktree 준비 진행.
        ...repeat('app/chat-turn/send.ts sendChatEvent:error', 11),
        ...repeat('app/chat-turn/send.ts sendChatEvent:message.cancelled', 3),
        'app/chat-turn/send.ts sendChatEvent:worktree.preparing'
      ].sort()
    )
  })

  it('hook 원천 자리는 발행기로 간다 — 경로·턴·이벤트가 자리마다 이것이다', () => {
    const published = publishCalls()
    const migrated = [
      'app/agent-host/bootstrap.ts',
      'app/chat-turn/approval.ts',
      'app/chat-turn/background.ts',
      'app/chat-turn/index.ts',
      'app/chat-turn/permission-mode-observer.ts',
      'app/chat-turn/send.ts'
    ]
    expect(published.filter((key) => migrated.includes(key.split(' ')[0]!))).toEqual(
      [
        // 저장 송신기의 중계(그 턴) · 저장 실패로 끝낸 턴의 오류(그 턴).
        'app/agent-host/bootstrap.ts turn:turn:?',
        'app/agent-host/bootstrap.ts direct:turn:error',
        // 승인 요청 · 승인 해소(그 턴).
        'app/chat-turn/approval.ts direct:turn:?',
        'app/chat-turn/approval.ts direct:turn:permission.resolved',
        // 백그라운드 공개.
        'app/chat-turn/background.ts background:-:?',
        // 사용자 중단(그 턴).
        'app/chat-turn/index.ts direct:turn:turn.aborted',
        // 권한 모드 보고(세션 범위).
        'app/chat-turn/permission-mode-observer.ts direct:null:session.updated',
        // 세션 갱신 넷(세션 범위) · 턴 조정기 forward sink(그 턴).
        ...repeat('app/chat-turn/send.ts direct:null:session.updated', 4),
        'app/chat-turn/send.ts direct:turn:?'
      ].sort()
    )
  })

  it('send.ts 의 턴 조정기 forward sink 가 그 턴을 싣는 발행이다', () => {
    const send = source('app/chat-turn/send.ts')
    const coordinators: ts.NewExpression[] = []
    visitValues(send, (node) => {
      if (
        ts.isNewExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'TurnCoordinator'
      )
        coordinators.push(node)
    })
    expect(coordinators).toHaveLength(1)
    const deps = coordinators[0]!.arguments?.[0]
    expect(deps && ts.isObjectLiteralExpression(deps)).toBe(true)
    const sink = property(deps as ts.ObjectLiteralExpression, 'forward')
    expect(sink && ts.isObjectLiteralExpression(sink)).toBe(true)
    const forward = property(sink as ts.ObjectLiteralExpression, 'forward')
    const text = forward?.getText() ?? ''
    expect(text).toMatch(/\.publish\(\s*\{[^}]*route:\s*'direct'/)
    expect(text).not.toMatch(/turn:\s*null/)
    expect(text).not.toMatch(/sendChatEvent/)
  })

  it('조립은 발행기를 하나 만들고 송신기 중계·실패 종료와 채팅 핸들러에 그것을 넘긴다', () => {
    const created = FILES.flatMap(({ rel, source: file }) =>
      calls(file, 'createSessionPublisher').map(() => rel)
    )
    expect(created).toEqual(['app/agent-host/bootstrap.ts'])

    const bootstrap = source('app/agent-host/bootstrap.ts')
    const senders = calls(bootstrap, 'createPersistenceSender')
    expect(senders).toHaveLength(1)
    const senderDeps = objectArgument(senders[0]!)
    expect(property(senderDeps, 'send')?.getText() ?? '').toMatch(/route:\s*'turn'/)
    const failTurn = property(senderDeps, 'failTurn')?.getText() ?? ''
    expect(failTurn).toMatch(/route:\s*'direct'/)
    expect(failTurn).toMatch(/controller\.abort\(\)/)
    expect(failTurn).not.toMatch(/sendChatEvent/)

    const handlers = calls(bootstrap, 'registerChatHandlers')
    expect(handlers).toHaveLength(1)
    expect(property(objectArgument(handlers[0]!), 'publisher')).toBeDefined()
  })
})
