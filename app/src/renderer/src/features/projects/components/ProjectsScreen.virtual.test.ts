import { createElement } from 'react'
import { it, vi } from 'vitest'
import { expectVirtualKeys } from '../../../shared/ui/virtual/rowKeys.testfixture'
// 0335 D-014: lists up to PROGRESSIVE_ROWS_LIMIT render every row; the window starts past it.
import { PROGRESSIVE_ROWS_LIMIT } from '../../../shared/ui/virtual/limits'

import { ProjectsScreen } from './ProjectsScreen'

it('gives the virtualizer the project IDs in visible order', () => {
  const projects = Array.from({ length: PROGRESSIVE_ROWS_LIMIT + 1 }, (_, i) => ({
    id: 'project-' + (100 - i),
    name: 'Project',
    cwd: null,
    createdAt: 0,
    updatedAt: 0,
    instructions: '',
    pinnedAt: null
  }))
  expectVirtualKeys(
    createElement(ProjectsScreen, {
      projects,
      loading: false,
      onOpenProject: vi.fn(),
      onCreate: vi.fn(),
      onTogglePin: vi.fn()
    }),
    projects.map((project) => project.id)
  )
})
