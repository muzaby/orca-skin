import { panelActions, useRightPanelStore } from './rightPanelStore'
import { userMessageId } from '../../../../../shared/message-id'
import { beforeEach, expect, it, vi } from 'vitest'
import { chatActions, ingestChatEvent, useChatStore } from './chatStore'
import { installChatStoreHarness } from './chatStore.testHarness'
import { acquireArtifacts, refreshArtifactList, useArtifactStore } from './artifactStore'
import { partsArtifacts } from '../lib/parts'
import { legacyToSessionEvent } from '../legacySessionEvent.testfixture'

const artifact = {
  publicationId: 'p',
  artifactFileId: 'f',
  title: 'Report',
  filename: 'report.md',
  kind: 'markdown' as const,
  sizeBytes: 10,
  publishedAt: 1
}
beforeEach(() => {
  installChatStoreHarness()
  panelActions.switchSession({ key: 's', kind: 'code', backend: 'claude' }, false)
  useArtifactStore.setState({ sessions: {} })
})
it('a repeat open preserves the current tile and background publication keeps it visible', () => {
  chatActions.setRightPanelTileActive('plan', true)
  const first = useRightPanelStore.getState().stack
  chatActions.setRightPanelTileActive('plan', true)
  const second = useRightPanelStore.getState().stack
  expect(second.at(-1)).toMatchObject({ id: 'plan' })
  expect(second).toBe(first)
  ingestChatEvent({ type: 'artifact.published', sessionId: 's', oo: { artifact } })
  expect(useRightPanelStore.getState().stack).toBe(second)
})
it('background publication refreshes a mounted list without changing chat layout or reveal identity', async () => {
  Object.assign(window.oo, { artifacts: { list: vi.fn().mockResolvedValue([artifact]) } })
  const release = acquireArtifacts('s', [], true)
  chatActions.setRightPanelTileActive('task', true)
  chatActions.setRightPanelTileActive('plan', true)
  const before = useChatStore.getState()
  const changed = vi.fn()
  const unsubscribe = useChatStore.subscribe(changed)
  ingestChatEvent({ type: 'artifact.published', sessionId: 's', oo: { artifact } })
  await Promise.resolve()
  await Promise.resolve()
  expect(useArtifactStore.getState().sessions.s.list).toEqual([artifact])
  expect(useChatStore.getState()).toBe(before)
  expect(changed).not.toHaveBeenCalled()
  expect(useRightPanelStore.getState().stack.at(-1)).toMatchObject({ id: 'plan' })
  unsubscribe()
  release()
})
it('session invalidation discards a pending artifact list and does not recreate its surface', async () => {
  let resolve!: (refs: (typeof artifact)[]) => void
  const list = vi.fn(
    () =>
      new Promise<(typeof artifact)[]>((done) => {
        resolve = done
      })
  )
  Object.assign(window.oo, { artifacts: { list } })
  acquireArtifacts('s', [], true)
  const pending = refreshArtifactList('s')
  chatActions.invalidateSessionCache('s')
  resolve([artifact])
  await pending
  expect(useArtifactStore.getState().sessions.s).toBeUndefined()
})
it('nested late completion retains the main live preview and attaches only to its original call', () => {
  // 하위 세션 이벤트는 그 도구 호출을 가진 채널 세션으로만 라우팅된다 — 부모 호출을 먼저 둔다.
  ingestChatEvent(
    legacyToSessionEvent({
      type: 'tool.call.started',
      sessionId: 's',
      toolRunId: 'parent',
      toolName: 'Task',
      args: {}
    })
  )
  ingestChatEvent(
    legacyToSessionEvent({
      type: 'tool.call.started',
      sessionId: 's',
      toolRunId: 'nested',
      toolName: 'publish_artifact',
      args: {},
      parentToolRunId: 'parent'
    })
  )
  ingestChatEvent(
    legacyToSessionEvent({
      type: 'message.committed',
      messageKey: userMessageId(['next']),
      messageId: 2,
      sessionId: 's',
      text: 'next',
      ids: ['next'],
      createdAt: 2
    })
  )
  ingestChatEvent(
    legacyToSessionEvent({
      type: 'tool.call.completed',
      sessionId: 's',
      toolRunId: 'nested',
      result: 'ok',
      isError: false,
      parentToolRunId: 'parent',
      artifact
    })
  )
  const messages = useChatStore.getState().sessions.s.session.messages
  expect(partsArtifacts(messages[0].parts)).toEqual([artifact])
  expect(messages.slice(1).flatMap((message) => partsArtifacts(message.parts))).toEqual([])
})

it('a captured output updates the original background session without starting a turn or clearing live text', () => {
  installChatStoreHarness({
    messages: [
      {
        id: 'm-100',
        role: 'assistant',
        createdAt: 1,
        parts: [{ type: 'tool_call', toolRunId: 'write', toolName: 'Write', args: {} }]
      }
    ]
  })
  useChatStore.setState((state) => ({
    activeKey: 'other',
    sessions: {
      s: {
        ...state.sessions.s,
        live: { text: 'streaming text', reasoning: 'reasoning', reasoningVisible: true }
      },
      other: { ...state.sessions.s, session: { ...state.sessions.s.session, sessionId: 'other' } }
    }
  }))
  const before = useChatStore.getState()
  ingestChatEvent(
    legacyToSessionEvent({ type: 'output.captured', sessionId: 's', toolRunId: 'write', artifact })
  )
  const after = useChatStore.getState()
  expect(partsArtifacts(after.sessions.s.session.messages[0].parts)).toEqual([artifact])
  expect(after.sessions.s.session.inflight).toBe(false)
  expect(after.sessions.s.live).toBe(before.sessions.s.live)
  expect(after.sessions.other).toBe(before.sessions.other)
  expect(after.activeKey).toBe('other')
})

it('a capture for an unknown session cannot fall back to a pending draft with the same call id', () => {
  installChatStoreHarness({
    messages: [
      {
        id: 'm-131',
        role: 'assistant',
        createdAt: 1,
        parts: [{ type: 'tool_call', toolRunId: 'write', toolName: 'Write', args: {} }]
      }
    ]
  })
  useChatStore.setState({ pendingNewChatKey: 's' })
  const before = useChatStore.getState()
  ingestChatEvent(
    legacyToSessionEvent({
      type: 'output.captured',
      sessionId: 'unknown',
      toolRunId: 'write',
      artifact
    })
  )
  expect(useChatStore.getState()).toBe(before)
})
