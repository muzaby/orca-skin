// 0337 AC10: `/new` shows the landing only before the first send. A draft whose first send
// failed before a session existed stays in the conversation view (ChatTile + error banner).
import { afterEach, expect, it, vi } from 'vitest'
import { initialChatState, type ChatState } from '../features/chat/reducer/chatReducer'

const fixture = vi.hoisted(() => ({ session: {} as ChatState }))

vi.mock('react-router-dom', () => ({
  useLocation: () => ({ state: null }),
  useNavigate: () => vi.fn()
}))
vi.mock('../features/projects', () => ({
  useProjectsState: (select: (state: { list: never[]; loading: boolean }) => unknown) =>
    select({ list: [], loading: false })
}))
vi.mock('../features/backend', () => ({
  useBackendLabel: () => 'Claude',
  useBackendCapabilities: () => null
}))
vi.mock('../features/settings', () => ({
  useOpenSettings: () => vi.fn(),
  providerTabId: (key: string) => key
}))
vi.mock('../features/chat', () => ({
  ChatTile: function ChatTile() {
    return null
  },
  Landing: function Landing() {
    return null
  },
  useChatSession: (select: (state: ChatState) => unknown) => select(fixture.session),
  useUsageForTelemetryProvider: () => undefined
}))

afterEach(() => {
  fixture.session = initialChatState
})

async function renderedName(session: ChatState): Promise<string> {
  fixture.session = session
  const { NewChatLandingPage } = await import('./NewChatLandingPage')
  const element = NewChatLandingPage() as { type: { name: string } }
  return element.type.name
}

it('shows the landing for an untouched draft', async () => {
  expect(await renderedName(initialChatState)).toBe('Landing')
})

it('keeps the conversation view after a failed first send removed the only bubble', async () => {
  expect(
    await renderedName({
      ...initialChatState,
      sendCount: 1,
      error: { category: 'stream_error', message: 'failed', retryable: false }
    })
  ).toBe('ChatTile')
})
