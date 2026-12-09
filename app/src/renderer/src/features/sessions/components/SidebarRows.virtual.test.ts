import { createElement } from 'react'
import { it } from 'vitest'
import { expectVirtualKeys } from '../../../shared/ui/virtual/rowKeys.testfixture'
// 0335 D-014: lists up to PROGRESSIVE_ROWS_LIMIT render every row; the window starts past it.
import { PROGRESSIVE_ROWS_LIMIT } from '../../../shared/ui/virtual/limits'

import { SidebarRows } from './SidebarRows'

it('keys the sidebar window by session ID', () => {
  const items = Array.from({ length: PROGRESSIVE_ROWS_LIMIT + 1 }, (_, i) => ({
    id: 'session-' + (100 - i)
  }))
  expectVirtualKeys(
    createElement(SidebarRows, { items, documentKey: 'recent', renderRow: () => null }),
    items.map((session) => session.id)
  )
})
