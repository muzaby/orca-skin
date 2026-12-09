import { beforeEach, describe, expect, it, vi } from 'vitest'
import { layerKey } from '../lib/rightPanelStack'
import { connectPanelSettings, panelActions as panel, useRightPanelStore } from './rightPanelStore'
import type { ArtifactViewerSelection } from './artifactViewerStore'

const code = { key: 'a', kind: 'code', backend: 'claude' } as const
const oc = { key: 'oc', kind: 'code', backend: 'opencode' } as const
const work = { key: 'w', kind: 'work', backend: 'claude' } as const
const stack = (): string[] => useRightPanelStore.getState().stack.map(layerKey)
const viewer: ArtifactViewerSelection = {
  sessionKey: 'a',
  sessionId: 'a',
  request: 1,
  loading: false,
  mode: 'code',
  expanded: false,
  artifact: {
    publicationId: 'p',
    artifactFileId: 'f',
    filename: 'f.txt',
    title: 'f',
    kind: 'text',
    sizeBytes: 1,
    publishedAt: 0
  }
}
beforeEach(() => useRightPanelStore.setState(useRightPanelStore.getInitialState(), true))
it('AC1 open state survives session switches', () => {
  const persist = vi.fn()
  const release = connectPanelSettings(persist)
  panel.switchSession(code, false)
  panel.tile('plan')
  panel.switchSession({ ...code, key: 'b' }, true)
  expect(stack()).toEqual(['plan'])
  panel.close()
  panel.switchSession(code, false)
  expect(stack()).toEqual([])
  expect(persist.mock.calls).toEqual([[true], [false]])
  release()
})
it.each(['E1', 'E2', 'E3'] as const)('AC3 %s remembers the uppermost tile', (example) => {
  panel.switchSession(code, true)
  panel.tile('diff')
  if (example === 'E2') panel.back()
  if (example === 'E3') panel.navigate({ kind: 'artifact', viewer })
  panel.switchSession({ ...code, key: 'b' }, true)
  expect(stack()).toEqual([example === 'E2' ? 'plan' : 'diff'])
})
it.each(['E4', 'E5', 'E6'] as const)(
  'AC3 %s falls back without changing the other harness memory',
  (example) => {
    panel.switchSession(oc, true)
    panel.tile('task')
    panel.navigate({ kind: 'detail', selection: { id: 'subagent', selectedId: 'child' } })
    panel.switchSession(code, true)
    expect(stack()).toEqual(['plan'])
    expect(useRightPanelStore.getState().memory.code).toBe('task')
    if (example === 'E6') panel.tile('diff')
    panel.switchSession({ ...oc, key: 'next' }, true)
    expect(stack()).toEqual([example === 'E6' ? 'diff' : 'task'])
  }
)
it('AC3 E7 clears task detail and E8 resets in-memory choices on restart', () => {
  panel.switchSession(work, true)
  panel.tile('task')
  panel.navigate({ kind: 'taskDetail', id: 'task', task: 'id' })
  panel.switchSession({ ...work, key: 'w2' }, true)
  expect(stack()).toEqual(['task'])
  useRightPanelStore.setState(useRightPanelStore.getInitialState(), true)
  panel.switchSession(code, true)
  expect(stack()).toEqual(['plan'])
  expect(useRightPanelStore.getState().memory).toEqual({})
})
it.each([false, true])(
  'AC14 A2 opens with a tile beneath the artifact (remembered=%s)',
  (remembered) => {
    panel.switchSession(code, false)
    if (remembered) {
      panel.tile('diff')
      panel.close()
    }
    panel.navigate({ kind: 'artifact', viewer })
    const base = remembered ? 'diff' : 'plan'
    expect(stack()).toEqual([base, 'artifact:p'])
    panel.navigate({ kind: 'artifact', viewer })
    expect(stack()).toEqual([base, 'artifact:p'])
    panel.back()
    expect(stack()).toEqual([base])
    panel.close()
    panel.tile('subagent')
    expect(stack()).toEqual(['subagent'])
  }
)
it('AC6 pop-to, toggle close, idempotent back at root and AC14 A9 close all layers', () => {
  panel.switchSession(code, true)
  panel.tile('diff')
  panel.navigate({ kind: 'artifact', viewer })
  panel.tile('plan')
  expect(stack()).toEqual(['plan'])
  panel.back()
  expect(stack()).toEqual(['plan'])
  panel.tile('plan', true)
  expect(stack()).toEqual([])
  panel.navigate({ kind: 'artifact', viewer })
  panel.close()
  expect(stack()).toEqual([])
})

it('returns focus to the control that opened a tile or a closed-panel artifact', () => {
  class FocusControl {}
  vi.stubGlobal('HTMLElement', FocusControl)
  const control = new FocusControl() as HTMLElement
  vi.stubGlobal('document', { activeElement: control })
  try {
    panel.switchSession(code, false)
    panel.tile('plan')
    panel.tile('diff')
    panel.back()
    expect(useRightPanelStore.getState().returnFocus).toBe(control)
    panel.close()
    panel.navigate({ kind: 'artifact', viewer, origin: control })
    panel.close()
    expect(useRightPanelStore.getState().returnFocus).toBe(control)
  } finally {
    vi.unstubAllGlobals()
  }
})

// 0332 EP-4″ ② (verify 2 D-1) — 토글로 스택 중간 타일을 고르면 닫지 않고 그 층까지 pop한다.
it('AC6 a toggle on a covered tile pops to it instead of closing', () => {
  panel.switchSession(code, true)
  panel.tile('diff')
  expect(stack()).toEqual(['plan', 'diff'])
  panel.tile('plan', true)
  expect(stack()).toEqual(['plan'])
})

// 0332 AC3″ · EP-4‴ ⑦′ — 같은 세션 키에서 하네스·종류가 바뀌어도 세션 교체다.
it('AC3″ E9 a same-key harness change rebuilds the stack', () => {
  panel.switchSession(code, true)
  panel.tile('plan')
  panel.navigate({ kind: 'detail', selection: { id: 'subagent', selectedId: 'child' } })
  expect(stack()).toEqual(['plan', 'detail:subagent'])
  panel.switchSession({ ...code, backend: 'opencode' }, true)
  expect(stack()).toEqual(['plan'])
  expect(useRightPanelStore.getState()).toMatchObject({
    session: { key: 'a', kind: 'code', backend: 'opencode' },
    direction: 'session',
    memory: { code: 'plan' }
  })
})
it('AC3″ E10 an unsupported remembered tile falls back without changing memory', () => {
  panel.switchSession({ ...oc, key: 'k' }, true)
  // OpenCode 기본은 task(Claude Code 기본 plan과 다르다 — `initialLayer`의 하네스 정책).
  expect(stack()).toEqual(['task'])
  panel.tile('task')
  panel.switchSession({ ...code, key: 'k' }, true)
  expect(stack()).toEqual(['plan'])
  expect(useRightPanelStore.getState()).toMatchObject({
    session: { key: 'k', kind: 'code', backend: 'claude' },
    memory: { code: 'task' }
  })
})
it('AC3″ E11 a same-key kind change rebuilds the stack', () => {
  panel.switchSession(work, true)
  panel.tile('task')
  panel.navigate({ kind: 'taskDetail', id: 'task', task: 'id' })
  panel.switchSession({ ...work, kind: 'code' }, true)
  expect(stack()).toEqual(['plan'])
  expect(useRightPanelStore.getState()).toMatchObject({
    session: { key: 'w', kind: 'code', backend: 'claude' },
    memory: { work: 'task' }
  })
})
it('AC3″ same session keeps the stack', () => {
  const origin = {} as HTMLElement
  panel.switchSession(code, true)
  panel.tile('diff', false, origin)
  const before = useRightPanelStore.getState()
  panel.switchSession(code, true)
  expect(stack()).toEqual(['plan', 'diff'])
  expect(useRightPanelStore.getState()).toBe(before)
})

// 0332 AC34 · D-036 · EP-28 — 닫기 초점 = 뿌리 층 원점 → 맨 위 층 원점 → 옮기지 않음.
describe('AC34 close focus order', () => {
  const A = { name: 'A' } as unknown as HTMLElement
  const B = { name: 'B' } as unknown as HTMLElement
  const focus = (): [HTMLElement | undefined, HTMLElement | undefined] => {
    const { returnFocus, fallbackFocus } = useRightPanelStore.getState()
    return [returnFocus, fallbackFocus]
  }
  function rootAndTop(): void {
    panel.switchSession(code, false)
    panel.tile('plan', false, A)
    panel.tile('diff', false, B)
    expect(stack()).toEqual(['plan', 'diff'])
  }
  it('AC34 (a) returns to the root origin', () => {
    rootAndTop()
    panel.close()
    expect(focus()[0]).toBe(A)
  })
  it('AC34 (b) uses the top origin when the root has none', () => {
    panel.switchSession(code, false)
    panel.navigate({ kind: 'artifact', viewer, origin: B })
    expect(stack()).toEqual(['plan', 'artifact:p'])
    panel.close()
    expect(focus()).toEqual([B, B])
  })
  it('AC34 (c) keeps the top origin as the fallback', () => {
    rootAndTop()
    panel.close()
    expect(focus()).toEqual([A, B])
  })
  it('AC34 (d) moves no focus without origins', () => {
    panel.switchSession(code, true)
    panel.close()
    expect(stack()).toEqual([])
    expect(focus()).toEqual([undefined, undefined])
  })
  it('AC34 (e) the toggle close uses the same order', () => {
    rootAndTop()
    panel.tile('diff', true)
    expect(stack()).toEqual([])
    expect(focus()).toEqual([A, B])
  })
})

// EP-4‴ ⑦′ ⑦ — 기억 지원 검사는 새 하네스로 한다: OpenCode 전용 타일은 OpenCode 세션에서 살아난다.
it('AC3″ a remembered OpenCode-only tile survives an OpenCode session switch', () => {
  panel.switchSession(oc, true)
  panel.tile('source')
  expect(stack()).toEqual(['task', 'source'])
  panel.switchSession({ ...oc, key: 'oc2' }, true)
  expect(stack()).toEqual(['source'])
})

// EP-4‴ ⑦′ (iv) — 같은 세션에서 열림만 바뀌면 [기억 ∨ 기본] 또는 [].
it('AC3″ (iv) an open change on the same session opens or clears the stack', () => {
  panel.switchSession(code, true)
  panel.tile('diff')
  panel.switchSession(code, false)
  expect(stack()).toEqual([])
  panel.switchSession(code, true)
  expect(stack()).toEqual(['diff'])
})
