// 0337 D-007 · EP-6 ①: `/new/<draft key>` renders the new-chat page (not the `*` fallback).
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'

vi.mock('../pages/ChatPage', async () => {
  const { createElement: h } = await import('react')
  return { ChatPage: () => h('p', { 'data-page': 'ChatPage' }) }
})
vi.mock('../pages/NewChatLandingPage', async () => {
  const { createElement: h } = await import('react')
  return { NewChatLandingPage: () => h('p', { 'data-page': 'NewChatLandingPage' }) }
})
vi.mock('../pages/ProjectsPage', async () => {
  const { createElement: h } = await import('react')
  return { ProjectsPage: () => h('p', { 'data-page': 'ProjectsPage' }) }
})
vi.mock('../pages/SchedulesPage', async () => {
  const { createElement: h } = await import('react')
  return { SchedulesPage: () => h('p', { 'data-page': 'SchedulesPage' }) }
})
vi.mock('../pages/ProjectLandingPage', async () => {
  const { createElement: h } = await import('react')
  return { ProjectLandingPage: () => h('p', { 'data-page': 'ProjectLandingPage' }) }
})
vi.mock('../pages/AgentPage', async () => {
  const { createElement: h } = await import('react')
  return { AgentPage: () => h('p', { 'data-page': 'AgentPage' }) }
})
vi.mock('../pages/CapturesPage', async () => {
  const { createElement: h } = await import('react')
  return { CapturesPage: () => h('p', { 'data-page': 'CapturesPage' }) }
})
vi.mock('../pages/SessionsPage', async () => {
  const { createElement: h } = await import('react')
  return { SessionsPage: () => h('p', { 'data-page': 'SessionsPage' }) }
})
vi.mock('../pages/ArtifactsPage', async () => {
  const { createElement: h } = await import('react')
  return { ArtifactsPage: () => h('p', { 'data-page': 'ArtifactsPage' }) }
})
vi.mock('../pages/PluginsPage', async () => {
  const { createElement: h } = await import('react')
  return { PluginsPage: () => h('p', { 'data-page': 'PluginsPage' }) }
})
vi.mock('./BootRedirector', async () => {
  const { createElement: h } = await import('react')
  return { BootRedirector: () => h('p', { 'data-page': 'BootRedirector' }) }
})
import { AppRouter } from './router'

const at = (path: string): string =>
  renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [path] },
      createElement(AppRouter, {
        artifactCatalog: {} as never,
        onDeleteProject: () => {}
      })
    )
  )

it('renders the new-chat page for a failed draft URL', () => {
  expect(at('/new/draft:1b4e28ba-2fa1-11d2-883f-0016d3cca427')).toContain(
    'data-page="NewChatLandingPage"'
  )
  expect(at('/new/draft:1b4e28ba/extra')).not.toContain('data-page')
})

// 0335 EP-17 ③ (verify 4 D-19): `/sessions` opens the "모든 대화" page directly and stays in the
// history stack, so going back from it lands on the previous page (not on the `*` fallback).
it('renders the all-conversations page at /sessions, and the page before it on back', () => {
  expect(at('/sessions')).toContain('data-page="SessionsPage"')
  const stack = (index: number): string =>
    renderToStaticMarkup(
      createElement(
        MemoryRouter,
        { initialEntries: ['/projects', '/sessions'], initialIndex: index },
        createElement(AppRouter, { artifactCatalog: {} as never, onDeleteProject: () => {} })
      )
    )
  expect(stack(1)).toContain('data-page="SessionsPage"')
  expect(stack(0)).toContain('data-page="ProjectsPage"')
})
