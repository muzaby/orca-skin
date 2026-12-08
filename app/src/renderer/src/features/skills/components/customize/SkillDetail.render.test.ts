import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { load } from 'cheerio'
import { SkillDetail } from './SkillDetail'
import type { SkillInfo } from '../../../../../../shared/ipc'

it('renders no switch for default-path skills', () => {
  for (const sourceId of ['orcinus-orca', 'agents', 'adapter:claude', 'adapter:opencode']) {
    const skill: SkillInfo = {
      name: 'review',
      sourceId,
      sourceLabel: sourceId,
      sourceKind: sourceId === 'orcinus-orca' ? 'orcinus-orca' : 'adapter',
      enabled: true,
      canToggle: sourceId === 'orcinus-orca',
      canRemove: false,
      description: '',
      body: '',
      skillDir: '/fixture',
      skillPath: '/fixture/SKILL.md'
    }
    const $ = load(
      renderToStaticMarkup(
        createElement(SkillDetail, {
          skill,
          onToggle: vi.fn(),
          onTryInChat: vi.fn(),
          onOpenDefault: vi.fn(),
          onShowInFolder: vi.fn(),
          onRemove: vi.fn(async () => {})
        })
      )
    )
    expect($('[role=switch]')).toHaveLength(sourceId === 'orcinus-orca' ? 1 : 0)
    expect($('h2').hasClass('text-ink3')).toBe(false)
  }
})

// 0332 AC22 · EP-17 ①: the skill detail uses the plugin detail header — icon + title line,
// switch and kebab on the right, the last-updated date on the meta line.
it('renders the shared plugin detail header with switch, kebab and date', () => {
  const $ = load(
    renderToStaticMarkup(
      createElement(SkillDetail, {
        skill: {
          name: 'review',
          sourceId: 'orcinus-orca',
          sourceLabel: 'Orcinus orca',
          sourceKind: 'orcinus-orca',
          enabled: true,
          canToggle: true,
          canRemove: false,
          description: '',
          body: '',
          skillDir: '/fixture',
          skillPath: '/fixture/SKILL.md',
          createdAt: Date.UTC(2026, 10, 30)
        },
        onToggle: vi.fn(),
        onTryInChat: vi.fn(),
        onOpenDefault: vi.fn(),
        onShowInFolder: vi.fn(),
        onRemove: vi.fn(async () => {})
      })
    )
  )
  expect($('[data-plugin-detail-title]').children()).toHaveLength(1)
  expect($('[data-plugin-detail-title] h2').text()).toBe('review')
  expect($('[data-plugin-detail-actions] [role=switch]')).toHaveLength(1)
  expect($('[data-plugin-detail-actions] [aria-label]').length).toBeGreaterThanOrEqual(2)
  expect($('[data-plugin-detail-meta]').text()).toContain('2026')
  // verify 4 D-11 — EP-17 ①: skill row icon, and the meta line is exactly [last-updated date].
  expect($('[data-plugin-detail-icon] svg').attr('data-icon')).toBe('doc')
  expect($('[data-plugin-detail-meta]').children()).toHaveLength(1)
  expect($('[data-plugin-detail-meta]').text()).toMatch(/^마지막 업데이트 .*2026/)
})
