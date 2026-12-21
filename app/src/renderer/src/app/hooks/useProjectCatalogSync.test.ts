import type { TestWireEvent } from '../../../../shared/test-wire-event.testfixture'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { SessionEvent } from '../../../../shared/session-events'
import { useProjectCatalogSync } from './useProjectCatalogSync'
import { legacyToSessionEvent } from '../../features/chat/legacySessionEvent.testfixture'
import { useProjectsStore } from '../../features/projects/store/projectsStore'
import {
  projectNavActions,
  useProjectNavStore
} from '../../features/sessions/store/projectNavStore'

const h = vi.hoisted(() => ({
  receive: null as ((event: SessionEvent) => void) | null,
  cleanup: null as (() => void) | null,
  refresh: vi.fn(async () => [{ id: 'created', name: 'Created project', cwd: 'D:/created' }]),
  load: vi.fn(async () => {}),
  unsubscribe: vi.fn()
}))
vi.mock('react', () => ({
  useEffect: (setup: () => () => void) => {
    h.cleanup = setup()
  }
}))
vi.mock('../../shared/api/ipc', () => ({
  projectApi: { list: h.refresh },
  chatApi: {
    onEvent: (listener: (event: SessionEvent) => void) => {
      h.receive = listener
      return h.unsubscribe
    }
  }
}))
vi.mock('../../features/projects', async () => ({
  projectsActions: (await import('../../features/projects/store/projectsStore')).projectsActions
}))
vi.mock('../../features/sessions', async () => {
  const { projectNavActions } = await import('../../features/sessions/store/projectNavStore')
  return { projectNavActions, sessionsActions: { loadProject: h.load } }
})
beforeEach(() => {
  vi.clearAllMocks()
  useProjectNavStore.setState({ expanded: {}, announced: new Set() })
  useProjectsStore.setState({ list: [], loading: true })
})
// 창이 받는 세션 이벤트 모양이다 — 프로젝트 생성 영수증은 `session.info` 의 `oo.patch` 로 온다(0360 §10-A).
const event = (projectId: string, created?: boolean): SessionEvent =>
  legacyToSessionEvent({
    type: 'session.updated',
    sessionId: 's1',
    patch: {
      projectId,
      ...(created !== undefined ? { projectCreated: created } : {})
    }
  } as TestWireEvent)

describe('newly created session projects expand from the main receipt', () => {
  it('ignores loading and existing projects, then expands the created ID before its catalog row arrives', async () => {
    useProjectCatalogSync()
    expect(useProjectNavStore.getState().expanded).toEqual({})
    h.receive!(event('existing'))
    h.receive!(event('existing', false))
    expect(useProjectNavStore.getState().expanded).toEqual({})
    expect(h.refresh).not.toHaveBeenCalled()
    h.receive!(event('created', true))
    expect(useProjectNavStore.getState().expanded).toEqual({ created: true })
    expect(h.refresh).toHaveBeenCalledOnce()
    expect(h.load).toHaveBeenCalledWith('created')
    await Promise.resolve()
    expect(useProjectsStore.getState()).toMatchObject({
      loading: false,
      list: [{ id: 'created', name: 'Created project', cwd: 'D:/created' }]
    })
    h.cleanup!()
    expect(h.unsubscribe).toHaveBeenCalledOnce()
  })

  it('preserves manual collapse across duplicate receipts, row remounts and existing-project activity', () => {
    useProjectCatalogSync()
    h.receive!(event('created', true))
    projectNavActions.setExpanded('created', false)
    h.receive!(event('created', true))
    h.receive!(event('created'))
    expect(useProjectNavStore.getState().expanded.created).toBe(false)
    expect(h.refresh).toHaveBeenCalledOnce()
    projectNavActions.setExpanded('already-shown', false)
    h.receive!(event('already-shown', true))
    expect(useProjectNavStore.getState().expanded['already-shown']).toBe(false)
    projectNavActions.setExpanded('existing', true)
    h.receive!(event('existing'))
    expect(useProjectNavStore.getState().expanded.existing).toBe(true)
  })
})
