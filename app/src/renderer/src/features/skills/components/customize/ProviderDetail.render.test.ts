import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { ProviderInfo } from '../../../../../../shared/ipc'
import { ProviderDetail } from './ProviderDetail'

const provider: ProviderInfo = {
  id: 'jira-dc',
  label: 'Jira Auth',
  kind: 'service',
  authScheme: 'login-required',
  origin: 'https://jira.example.com',
  auth: [{ kind: 'pat', label: 'PAT', fields: [] }],
  status: 'none',
  activeAuthKind: null,
  principal: null,
  expiresAt: null,
  tools: ['mcp__jira-dc-tools__jira_searchIssues'],
  catalog: {
    icon: 'electrical_services',
    title: { ko: '지라 데이터 센터', en: 'Jira Data Center' },
    body: { ko: '이슈와 첨부를 다룹니다.', en: 'Works with issues and attachments.' },
    attribution: {
      source: '@atlassian-dc-mcp/jira',
      version: '0.34.0',
      githubUrl: 'https://github.com/b1ff/atlassian-dc-mcp/tree/pinned/packages/jira',
      license: 'MIT'
    }
  }
}

describe('ProviderDetail plugin presentation', () => {
  it.each(['', 'https://public.example.com'])(
    '로그인 프리 상세는 도구와 상태를 표시하고 origin=%s 주소 유무를 따른다 (0248 AC12)',
    (origin) => {
      const markup = renderToStaticMarkup(
        createElement(ProviderDetail, {
          provider: {
            ...provider,
            authScheme: 'login-free',
            origin,
            auth: [],
            status: 'valid',
            activeAuthKind: null
          },
          step: null,
          onLogin: vi.fn(),
          onSubmit: vi.fn(),
          onReauth: vi.fn(),
          onRevoke: vi.fn(),
          onConnect: vi.fn()
        })
      )
      expect(markup).toContain('>기본 제공</span>')
      expect(markup).toContain('>연결됨</span>')
      expect(markup).not.toContain('인증 불필요')
      expect(markup.indexOf('>기본 제공</span>')).toBeLessThan(markup.indexOf('>연결됨</span>'))
      expect(markup).toContain('bg-good ring-good/20')
      expect(markup).toContain('mcp__jira-dc-tools__jira_searchIssues')
      expect(markup).not.toMatch(/<button\b|provider-authenticate|provider-reauth-menu/)
      expect(markup).not.toContain('연결 해제')
      expect(markup).not.toContain('연결되면 모델에게 노출됩니다.')
      expect(markup).not.toContain('PAT')
      expect(markup.includes('>주소</dt>')).toBe(origin !== '')
      if (origin !== '') expect(markup).toContain(origin)
    }
  )

  it('localized title/body와 source/version/GitHub/license를 auth detail과 함께 표시한다', () => {
    const markup = renderToStaticMarkup(
      createElement(ProviderDetail, {
        provider,
        step: null,
        onLogin: vi.fn(),
        onSubmit: vi.fn(),
        onReauth: vi.fn(),
        onRevoke: vi.fn(),
        onConnect: vi.fn()
      })
    )
    expect(markup).toContain('지라 데이터 센터')
    expect(markup).toContain('이슈와 첨부를 다룹니다.')
    expect(markup).toContain('@atlassian-dc-mcp/jira')
    expect(markup).toContain('0.34.0')
    expect(markup).toContain('https://github.com/b1ff/atlassian-dc-mcp/tree/pinned/packages/jira')
    expect(markup).toContain('MIT')
    expect(markup).toContain('jira-dc')
    expect(markup).toContain('https://jira.example.com')
    expect(markup).toContain('mcp__jira-dc-tools__jira_searchIssues')
    expect(markup).toContain('data-action="provider-authenticate"')
    expect(markup).toContain('>인증<')
    expect(markup).toContain('whitespace-pre-wrap')
    expect(markup).toContain('break-all')
  })

  it('인증 이력이 있으면 본문 상단에 재인증 dropdown trigger를 둔다', () => {
    const markup = renderToStaticMarkup(
      createElement(ProviderDetail, {
        provider: { ...provider, status: 'valid', activeAuthKind: 'pat' },
        step: null,
        onLogin: vi.fn(),
        onSubmit: vi.fn(),
        onReauth: vi.fn(),
        onRevoke: vi.fn(),
        onConnect: vi.fn()
      })
    )
    expect(markup).toContain('data-action="provider-reauth-menu"')
    expect(markup).toContain('aria-expanded="false"')
    expect(markup).toContain('>재인증<')
  })

  it('plugin catalog가 없으면 기존 Auth label과 power icon 동작을 유지한다', () => {
    const markup = renderToStaticMarkup(
      createElement(ProviderDetail, {
        provider: { ...provider, catalog: undefined, label: 'Legacy Auth' },
        step: null,
        onLogin: vi.fn(),
        onSubmit: vi.fn(),
        onReauth: vi.fn(),
        onRevoke: vi.fn(),
        onConnect: vi.fn()
      })
    )
    expect(markup).toContain('Legacy Auth')
    expect(markup).not.toContain('@atlassian-dc-mcp/jira')
  })

  it('colors the connection dot and shows the failure reason', () => {
    const render = (state: 'idle' | 'checking' | 'connected' | 'failed'): string =>
      renderToStaticMarkup(
        createElement(ProviderDetail, {
          provider: {
            ...provider,
            authScheme: 'login-free',
            auth: [],
            status: state === 'connected' ? 'valid' : 'none',
            connection: {
              state,
              message: state === 'failed' ? 'OpenCode가 설치되어 있지 않습니다.' : null
            }
          },
          step: null,
          onLogin: vi.fn(),
          onSubmit: vi.fn(),
          onReauth: vi.fn(),
          onRevoke: vi.fn(),
          onConnect: vi.fn()
        })
      )
    const idle = render('idle')
    expect(idle).toContain('bg-slate-dot')
    expect(idle).toContain('>연결 안 됨</span>')
    expect(idle).toContain('data-action="provider-connect"')
    expect(idle).toContain('>연결<')
    const checking = render('checking')
    expect(checking).toContain('bg-warn')
    expect(checking).toContain('>확인 중…</span>')
    expect(checking).toContain('aria-busy="true"')
    expect(checking).toContain('>다시 연결<')
    const connected = render('connected')
    expect(connected).toContain('bg-good')
    expect(connected).toContain('>연결됨</span>')
    expect(connected).not.toContain('provider-connection-error')
    const failed = render('failed')
    expect(failed).toContain('bg-bad')
    expect(failed).toContain('>연결 실패</span>')
    expect(failed).toMatch(/text-bad[^>]*>OpenCode가 설치되어 있지 않습니다\.</)
    expect(failed).toContain('>다시 연결<')
  })
})

// 0332 AC22 · EP-17 ③: the built-in provider detail uses the plugin detail header with its
// catalog icon, the auth buttons on the right and kind · status dot on the meta line.
it('renders the shared plugin detail header for a built-in provider', async () => {
  const { load } = await import('cheerio')
  const $ = load(
    renderToStaticMarkup(
      createElement(ProviderDetail, {
        provider,
        step: null,
        onLogin: vi.fn(),
        onSubmit: vi.fn(),
        onReauth: vi.fn(),
        onRevoke: vi.fn(),
        onConnect: vi.fn()
      })
    )
  )
  expect($('[data-plugin-detail-title]').children()).toHaveLength(1)
  expect($('[data-plugin-detail-icon] svg').attr('data-icon')).toBe('electricalServices')
  expect($('[data-plugin-detail-actions] button').length).toBeGreaterThan(0)
  // 0332 D-035: an auth-required service without a grant is yellow '인증 필요'.
  expect($('[data-plugin-detail-meta] [data-connection-tone="amber"]')).toHaveLength(1)
  expect($('[data-plugin-detail-meta]').text()).toContain('인증 필요')
})

// 0332 EP-17 ③ (verify 4 D-11): the meta line is [kind, status dot + label, auth method?] — the
// auth method item appears only once an auth method is active.
it('adds the active auth method as the last meta item', async () => {
  const { load } = await import('cheerio')
  const meta = (value: ProviderInfo): string[] => {
    const $ = load(
      renderToStaticMarkup(
        createElement(ProviderDetail, {
          provider: value,
          step: null,
          onLogin: vi.fn(),
          onSubmit: vi.fn(),
          onReauth: vi.fn(),
          onRevoke: vi.fn(),
          onConnect: vi.fn()
        })
      )
    )
    return $('[data-plugin-detail-meta]')
      .children()
      .toArray()
      .filter((node) => $(node).attr('aria-hidden') === undefined)
      .map((node) => $(node).text())
  }
  const granted = meta({ ...provider, status: 'valid', activeAuthKind: 'pat' })
  expect(granted).toHaveLength(3)
  expect(granted[2]).toBe('PAT(으)로 연결됨')
  expect(meta(provider)).toHaveLength(2)
})

// 0332 AC27 · D-029: the harness toggles of the provider's MCP sit first in the header actions
// (left of the auth control); their next-input/reason details sit in the body.
it('puts the managed MCP toggles first in the header actions and their details in the body', async () => {
  const { load } = await import('cheerio')
  const $ = load(
    renderToStaticMarkup(
      createElement(ProviderDetail, {
        provider,
        toggles: createElement('span', { 'data-fixture-toggles': '' }),
        choices: createElement('p', { 'data-fixture-details': '' }),
        step: null,
        onLogin: vi.fn(),
        onSubmit: vi.fn(),
        onReauth: vi.fn(),
        onRevoke: vi.fn(),
        onConnect: vi.fn()
      })
    )
  )
  const actions = $('[data-plugin-detail-actions]').children()
  expect(actions.first().is('[data-fixture-toggles]')).toBe(true)
  expect(actions.length).toBeGreaterThan(1)
  expect($('[data-plugin-detail-header] [data-fixture-details]')).toHaveLength(0)
  expect($('[data-fixture-details]')).toHaveLength(1)
})
