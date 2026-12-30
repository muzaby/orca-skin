// 0374 — 실측한 규칙을 흉내 내는 서버로 여는 앱(보호 시험 · 설계 턴 작성, 구현자 수정 불가). 실제 CLI로는 만들 수 없는 순서를 만든다.
import { OpenCodeAdapter } from '../../src/agent/adapters/opencode/v2/adapter'
import { FakeOpenCode } from '../../src/agent/adapters/opencode/v2/fake-server.testfixture'
import {
  fromLoadedMessage,
  type Message
} from '../../src/renderer/src/features/chat/reducer/chatReducer'
import { app, type App } from './opencode-v2-app.testfixture'
import type { World } from './opencode-v2-channel.testfixture'
import { chatWindow, type ChatWindow } from './opencode-v2-window.testfixture'

export interface FakeApp {
  server: FakeOpenCode
  window: ChatWindow
  opened: App
}

export function fakeApp(cwd: string): FakeApp {
  const server = new FakeOpenCode(cwd)
  // 실제 서버는 일을 맡기고 바로 끝난 도구의 결과에 `status`를 적는다
  const emit = server.emit.bind(server)
  server.emit = (type, data, created) => {
    const { metadata } = data as { metadata?: { sessionID?: string; shellID?: string } }
    const started = type === 'session.tool.success' && (metadata?.sessionID || metadata?.shellID)
    emit(type, started ? { ...data, metadata: { ...metadata, status: 'running' } } : data, created)
  }
  const adapter = new OpenCodeAdapter(server.servers, () => ({
    instructions: '',
    autoApprovePermissions: true
  }))
  const settings = { model: 'mock/m1' }
  const providerSettings = { providerKey: 'mock', provider: 'mock', sourceRevision: '1', settings }
  const at = { adapter, request: () => ({ env: {}, providerSettings }) } as unknown as World
  const window = chatWindow(cwd)
  return { server, window, opened: app(at, cwd, { window }) }
}

/** 같은 대화를 보는 세 자리: 답변 중 · 저장한 뒤 · 다시 연 뒤 */
export async function views({ window, opened }: FakeApp): Promise<Record<string, Message[]>> {
  const live = window.session()!.messages
  const stored = opened.shown().map(fromLoadedMessage)
  opened.leave()
  await opened.reopen()
  return {
    '답변 중': live,
    '저장한 뒤': stored,
    '다시 연 뒤': opened.shown().map(fromLoadedMessage)
  }
}
