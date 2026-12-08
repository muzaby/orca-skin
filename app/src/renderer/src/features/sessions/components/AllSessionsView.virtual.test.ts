import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from 'cheerio'
import { expect, it, vi } from 'vitest'
import type { SessionListItem } from '../../../../../shared/ipc'
import { CATALOG_VIRTUALIZE_AFTER } from '../../../shared/ui/virtual/limits'
import type { CatalogRowPosition } from '../../../shared/ui/virtual/VirtualCatalogList'
import { AllSessionsScreen } from './AllSessionsView'

// 0335 ΔV2 D-018 (verify 5 D-23): past the catalog threshold the "모든 대화" rows go through the
// shared virtual list, and each row takes the window position the list hands it
// (`SessionRow` catalog `position`). The list itself is replaced by a stub that renders three rows
// with known positions — what is locked here is the hand-off, not TanStack.
vi.mock('../../../shared/ui/virtual/VirtualCatalogList', () => ({
  VirtualCatalogList: ({
    items,
    renderRow
  }: {
    items: readonly unknown[]
    renderRow: (item: unknown, position?: CatalogRowPosition) => ReactNode
  }) =>
    items
      .slice(0, 3)
      .map((item, index) =>
        renderRow(item, { ref: () => {}, 'data-index': index, style: { top: index * 72 } })
      )
}))

const session = (i: number): SessionListItem => ({
  agentKind: 'code',
  id: 's' + i,
  backend: 'claude',
  title: 'title-' + i,
  updatedAt: 1,
  preview: null,
  projectId: null,
  cwd: null,
  pinnedAt: null
})

it('virtual rows carry the position the shared list gives them', () => {
  const $ = load(
    renderToStaticMarkup(
      createElement(AllSessionsScreen, {
        sessions: Array.from({ length: CATALOG_VIRTUALIZE_AFTER + 1 }, (_, i) => session(i)),
        loading: false,
        bodyHits: null,
        agentAppearance: () => ({ navIcon: 'terminal2', label: 'chat.agent.code' }) as const,
        currentSessionId: null,
        onSelect: () => {},
        onDelete: () => {},
        onRename: () => {},
        onTogglePin: () => {}
      })
    )
  )
  const rows = $('[data-context="project-session"]')
  expect(rows.map((_, row) => $(row).attr('data-index')).get()).toEqual(['0', '1', '2'])
  expect(rows.map((_, row) => $(row).attr('data-session-id')).get()).toEqual(['s0', 's1', 's2'])
  expect(rows.eq(2).attr('style')).toContain('top:144px')
})
