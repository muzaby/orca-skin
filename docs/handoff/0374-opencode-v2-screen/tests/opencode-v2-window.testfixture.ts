// 0374 — 앱의 화면 저장소. 에이전트가 화면으로 보낸 것을 받아 대화를 만든다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import {
  initialChatState,
  type ChatState
} from '../../src/renderer/src/features/chat/reducer/chatReducer'
import {
  ingestBackgroundEvent,
  useBackgroundStore
} from '../../src/renderer/src/features/chat/store/backgroundStore'
import { ingestChatEvent, useChatStore } from '../../src/renderer/src/features/chat/store/chatStore'
import {
  flushRaf,
  installChatStoreHarness
} from '../../src/renderer/src/features/chat/store/chatStore.testHarness'
import type { BackgroundFactEvent } from '../../src/shared/background-fact-event'
import type { BackgroundSessionState } from '../../src/shared/background-task'
import type { SessionEvent } from '../../src/shared/session-events'

export interface ChatWindow {
  /** `app()`이 화면으로 보내는 것을 받는다. */
  event(event: SessionEvent): void
  background(event: BackgroundFactEvent): void
  /** 대화를 연다. */
  enter(id: string, session?: Partial<ChatState>): void
  session(): ChatState | undefined
  /** 화면이 받은 백그라운드 기록 */
  tasks(): BackgroundSessionState | undefined
}

/** 앞에서 연 앱이 늦게 보낸 것은 새 화면에 오지 않는다. */
let current: ChatWindow

/** `act` — 저장소가 바뀌면 화면을 다시 그린다. */
export function chatWindow(cwd: string, act = (run: () => void): void => run()): ChatWindow {
  installChatStoreHarness({ backend: 'opencode' })
  useBackgroundStore.setState({ sessions: {}, panels: {} })
  let opened = false
  const at: ChatWindow = {
    event: (event) =>
      act(() => {
        if (current !== at) return
        // 하위 작업의 것은 다른 이름으로 온다. 대화는 처음 온 것으로 연다.
        if (!opened) at.enter(event.sessionId!)
        ingestChatEvent(structuredClone(event))
        flushRaf()
      }),
    background: (event) =>
      act(() => {
        if (current === at) ingestBackgroundEvent(structuredClone(event))
      }),
    enter: (id, session = {}) => {
      opened = true
      useChatStore.setState({
        sessions: {
          [id]: {
            session: { ...initialChatState, backend: 'opencode', sessionId: id, cwd, ...session },
            live: { text: '', reasoning: '', reasoningVisible: false },
            subagentMeta: {}
          }
        },
        activeKey: id
      } as never)
    },
    session: () => {
      const { sessions, activeKey } = useChatStore.getState()
      return sessions[activeKey!]?.session
    },
    tasks: () => useBackgroundStore.getState().sessions[useChatStore.getState().activeKey!]?.state
  }
  return (current = at)
}
