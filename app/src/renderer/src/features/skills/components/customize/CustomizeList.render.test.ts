import { createElement, type ComponentProps } from 'react'
import { load } from 'cheerio'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { McpServer, ProviderInfo, SkillInfo } from '../../../../../../shared/ipc'
import type { CatalogTab } from '../../lib/catalogSelection'
import { CustomizeList } from './CustomizeList'
import { Icon } from '../../../../shared/ui/Icon'

const skill = (sourceId: string, sourceLabel: string): SkillInfo => ({
  name: 'review',
  description: 'Review changes',
  sourceId,
  sourceLabel,
  sourceKind: 'orcinus-orca',
  enabled: true,
  canToggle: sourceId === 'orcinus-orca',
  canRemove: true,
  skillPath: `/skills/${sourceId}/review/SKILL.md`,
  skillDir: `/skills/${sourceId}/review`,
  updatedAt: 1
})
const server = (id: string, enabled: boolean): McpServer => ({
  id,
  name: id,
  description: '',
  enabled,
  transport: 'http',
  command: null,
  args: [],
  authEnvKey: null,
  url: 'https://example.com/mcp',
  hasAuth: false
})
const provider = (id: string, kind: ProviderInfo['kind']): ProviderInfo => ({
  id,
  label: id,
  kind,
  authScheme: 'login-required',
  origin: 'https://example.com',
  auth: [{ kind: 'api-key', label: 'API 키', fields: [] }],
  activeAuthKind: 'api-key',
  status: 'valid',
  principal: null,
  expiresAt: null,
  tools: []
})
const render = (patch: Partial<ComponentProps<typeof CustomizeList>>): string =>
  renderToStaticMarkup(
    createElement(CustomizeList, {
      tab: 'skills',
      skills: [skill('orcinus-orca', 'Orcinus orca 스킬'), skill('adapter:claude', 'Claude 스킬')],
      mcpServers: [server('inactive', false), server('active', true)],
      providers: [provider('service', 'service'), provider('gate', 'gate')],
      onSelect: vi.fn(),
      ...patch
    })
  )
const rows = (markup: string): string[] =>
  [...markup.matchAll(/data-extensions-row="([^"]+)"/g)].map((match) => match[1])

describe('plugin catalog list', () => {
  it('renders switches only for Orcinus orca skills', () => {
    const entries = ['orcinus-orca', 'agents', 'adapter:claude', 'adapter:opencode'].map((source) =>
      skill(source, source)
    )
    const $ = load(render({ skills: entries }))
    expect($('[role=switch]')).toHaveLength(1)
    for (const entry of entries) {
      const row = $(`[data-extensions-row="${entry.sourceId}/${entry.name}"]`)
      expect(row).toHaveLength(1)
      expect(row.find('[title]').hasClass('text-ink3')).toBe(false)
      expect(row.find('[role=switch]')).toHaveLength(entry.sourceId === 'orcinus-orca' ? 1 : 0)
    }
  })

  it('hides native plugin skills and labels both native MCP groups with brand marks', () => {
    const markup = render({
      skills: [
        skill('plugin:claude', 'OLD'),
        skill('plugin:opencode', 'OLD'),
        skill('agents', 'OLD')
      ]
    })
    expect(markup).not.toContain('Claude 플러그인')
    expect(markup).not.toContain('OpenCode 플러그인')
    expect(markup).toContain('~/.agents/skills')
    expect(rows(markup)).toEqual(['agents/review'])

    const mcp = render({
      tab: 'mcp',
      nativeMcp: (['claude', 'opencode'] as const).map((backend) => ({
        backend,
        resource: {
          id: 'docs',
          name: `${backend} docs`,
          kind: 'mcp',
          status: 'configured',
          enabled: true,
          canToggle: false
        }
      }))
    })
    expect(rows(mcp)).toEqual(['active', 'inactive', 'claude:docs', 'opencode:docs'])
    // 0333 §9.1 — an Orcinus orca row from the harness catalog is not repeated as a native row.
    const managed = render({
      tab: 'mcp',
      nativeMcp: [
        {
          backend: 'opencode',
          resource: {
            id: 'managed:user:active',
            name: 'active',
            kind: 'mcp',
            status: 'configured',
            enabled: true,
            canToggle: true,
            origin: 'orcinus-orca',
            managedSource: { kind: 'user', sourceId: 'active' }
          }
        }
      ]
    })
    expect(rows(managed)).toEqual(['active', 'inactive'])
    expect(mcp).toContain('Claude')
    expect(mcp).toContain('OpenCode')
    expect(mcp).toContain('Orcinus orca')
    const headings = load(mcp)('li').filter((_, el) => !load(mcp)(el).attr('data-extensions-row'))
    expect(headings.eq(0).attr('class')).toContain('pt-5')
    expect(headings.eq(1).attr('class')).toContain('pt-8')
    expect(headings.eq(2).attr('class')).toContain('pt-8')
    expect(mcp).toContain('text-spinner')
    expect(mcp).toContain('text-oc-ink')
  })
  it.each<[CatalogTab, string[]]>([
    ['skills', ['orcinus-orca/review', 'adapter:claude/review']],
    ['mcp', ['active', 'inactive']],
    ['providers', ['gate', 'service']]
  ])('%s uses flat catalog buttons with selection and preserves its previous order', (tab, ids) => {
    const markup = render({ tab, selectedId: ids[1] })
    expect(rows(markup)).toEqual(ids)
    expect(markup.match(/<ul\b/g)).toHaveLength(1)
    expect(markup.match(/<li\b/g)).toHaveLength(tab === 'skills' ? 4 : 3)
    expect(markup.match(/<button\b/g)).toHaveLength(tab === 'skills' ? 3 : 2)
    expect(markup.match(/aria-pressed="true"/g)).toHaveLength(1)
    expect(markup).not.toMatch(/<(?:table|thead|th|h[1-6])(?:\s|>)/)
    expect(markup).not.toContain('aria-expanded')
  })

  it('groups skills and MCP by canonical source while retaining management metadata', () => {
    const skills = render({ tab: 'skills' })
    expect(skills).toContain('Claude')
    expect(skills).toContain('Orcinus orca')
    const $ = load(skills)
    expect($('li').not('[data-extensions-row]').last().hasClass('pt-8')).toBe(true)
    $('[data-extensions-row]').each((_, row) => {
      expect($(row).text()).toContain('review')
      expect($(row).text()).not.toContain('스킬')
      expect($(row).text()).not.toContain('Review changes')
    })
    expect(skills).not.toContain('aria-pressed="true"')
    const mcp = render({ tab: 'mcp' })
    expect(mcp).toContain('>http<')
    expect(mcp).not.toContain('role="switch"')
    const managed = render({
      tab: 'mcp',
      nativeMcp: (['claude', 'opencode'] as const).map((backend) => ({
        backend,
        resource: {
          id: 'managed:user:active',
          name: 'active',
          kind: 'mcp',
          status: 'configured',
          enabled: false,
          selected: backend === 'opencode',
          canToggle: true,
          managedSource: { kind: 'user', sourceId: 'active' }
        }
      }))
    })
    // 0332 D-034: one switch for both harnesses — on only when every harness entry is on.
    const switches = load(managed)('[data-extensions-row="active"] [role="switch"]')
    expect(switches.map((_, node) => node.attribs['aria-checked']).get()).toEqual(['false'])
    const providers = render({ tab: 'providers' })
    expect(providers).toContain('앱 로그인 · API 키')
    // 0332 D-027: the card carries no connection dot and no state text — the detail shows it.
    expect(providers).not.toContain('data-connection-tone')
    expect(providers).not.toContain('>연결됨<')
  })

  it('plugin catalog title을 locale에 맞게 목록에 표시한다', () => {
    const jira = {
      ...provider('jira-auth', 'service'),
      catalog: {
        icon: 'electrical_services' as const,
        title: { ko: '지라 데이터 센터', en: 'Jira Data Center' },
        body: { ko: '이슈 도구', en: 'Issue tools' }
      }
    }
    const markup = render({ tab: 'providers', providers: [jira] })

    expect(markup).toContain('지라 데이터 센터')
    expect(markup).not.toContain('>jira-auth<')
    expect(markup).toContain('M720-360v-80h80')
  })

  it('로그인 프리 행은 detail에 기본 제공만, trailing에 연결됨을 표시한다 (0249 AC1)', () => {
    const markup = render({
      tab: 'providers',
      providers: [
        {
          ...provider('builtin-tools', 'service'),
          authScheme: 'login-free',
          auth: [],
          activeAuthKind: null
        }
      ]
    })
    expect(markup).toContain('title="기본 제공">기본 제공</span>')
    // 0332 D-027: no connection dot on the card.
    expect(markup).not.toContain('data-connection-tone')
    expect(markup).not.toContain('>연결됨</span>')
    expect(markup).not.toContain('인증 불필요')
    expect(markup).not.toContain('기본 제공 ·')
    expect(markup).not.toContain('알 수 없음')
    expect(markup).not.toContain('API 키')
    expect(markup.match(/<button\b/g)).toHaveLength(1)
  })

  it.each([
    ['idle', '연결 안 됨'],
    ['checking', '확인 중…'],
    ['connected', '연결됨'],
    ['failed', '연결 실패']
  ] as const)(
    'login-free rows keep the host connection state off the card (0332 D-027) — %s',
    (state, label) => {
      const markup = render({
        tab: 'providers',
        providers: [
          {
            ...provider('opencode-llm', 'service'),
            authScheme: 'login-free',
            auth: [],
            activeAuthKind: null,
            status: state === 'connected' ? 'valid' : 'none',
            connection: { state, message: state === 'failed' ? '실패' : null }
          }
        ]
      })
      expect(markup).toContain('title="기본 제공">기본 제공</span>')
      expect(markup).not.toContain('data-connection-tone')
      expect(markup).not.toContain(`>${label}</span>`)
    }
  )

  it.each<CatalogTab>(['skills', 'mcp', 'providers'])(
    '%s exposes an empty state without a table',
    (tab) => {
      const markup = render({ tab, skills: [], mcpServers: [], providers: [] })
      expect(markup).toContain('role="status"')
      expect(rows(markup)).toEqual([])
      expect(markup).not.toContain('<table')
    }
  )
})

const groupFixture = {
  skills: [
    skill('adapter:opencode', 'OpenCode 스킬'),
    skill('orcinus-orca', 'Orcinus orca 스킬'),
    skill('agents', '~/.agents/skills'),
    skill('adapter:claude', 'Claude 스킬')
  ],
  providers: [provider('service', 'service'), provider('model', 'llm'), provider('gate', 'gate')],
  nativeMcp: (['opencode', 'claude'] as const).flatMap((backend) =>
    (['mcp', 'plugin'] as const).map((kind) => ({
      backend,
      resource: {
        id: kind,
        name: `${backend}-${kind}`,
        kind,
        status: 'configured' as const,
        enabled: true,
        canToggle: false
      }
    }))
  )
}
const expectedGroups: Record<CatalogTab, string[]> = {
  skills: ['Orcinus orca', '~/.agents/skills', 'Claude', 'OpenCode'],
  mcp: ['Orcinus orca', 'Claude', 'OpenCode'],
  providers: ['Orcinus orca', 'Claude', 'OpenCode']
}
it.each<CatalogTab>(['skills', 'mcp', 'providers'])(
  'puts the Orcinus orca group first in every tab (%s)',
  (tab) => {
    const markup = render({ ...groupFixture, tab })
    const expectedRows = {
      skills: [
        'orcinus-orca/review',
        'agents/review',
        'adapter:claude/review',
        'adapter:opencode/review'
      ],
      mcp: ['active', 'inactive', 'claude:mcp', 'opencode:mcp'],
      providers: ['gate', 'model', 'service', 'claude:plugin', 'opencode:plugin']
    }
    expect(rows(markup)).toEqual(expectedRows[tab])
    const $ = load(markup)
    const headings = $('li').not('[data-extensions-row]')
    expect(headings.map((_, el) => $(el).text()).get()).toEqual(expectedGroups[tab])
    expect(headings.first().find('[aria-label="Orcinus orca"]')).toHaveLength(1)
  }
)

it.each<CatalogTab>(['skills', 'mcp', 'providers'])(
  'titles every group by brand name only (%s)',
  (tab) => {
    const $ = load(render({ ...groupFixture, tab }))
    const headings = $('li').not('[data-extensions-row]')
    expect(headings.map((_, el) => $(el).text()).get()).toEqual(expectedGroups[tab])
    expect(
      headings
        .map((_, el) =>
          ($(el).attr('class') ?? '')
            .split(/\s+/)
            .filter((token) => token.startsWith('pt-'))
            .join(' ')
        )
        .get()
    ).toEqual(expectedGroups[tab].map((_, index) => (index ? 'pt-8' : 'pt-5')))
  }
)

it.each<CatalogTab>(['mcp', 'providers'])(
  'omits an empty Orcinus orca group and gives the first native heading initial spacing (%s)',
  (tab) => {
    const $ = load(render({ ...groupFixture, tab, providers: [], mcpServers: [] }))
    const headings = $('li').not('[data-extensions-row]')
    expect(headings.map((_, el) => $(el).text()).get()).toEqual(['Claude', 'OpenCode'])
    expect(headings.first().hasClass('pt-5')).toBe(true)
    expect(headings.last().hasClass('pt-8')).toBe(true)
    expect($('[aria-label="Orcinus orca"]')).toHaveLength(0)
  }
)

it.each<CatalogTab>(['skills', 'mcp', 'providers'])(
  'sizes the Orcinus orca mark by height only (%s)',
  (tab) => {
    const $ = load(render({ ...groupFixture, tab }))
    const tokens = ($('[aria-label="Orcinus orca"]').attr('class') ?? '').split(/\s+/)
    expect(tokens).toEqual(expect.arrayContaining(['h-4', 'w-auto', 'shrink-0']))
    expect(tokens.filter((token) => /^(size-|w-(?!auto$))/.test(token))).toEqual([])
    for (const viewBox of ['0 0 248 248', '0 0 16 20']) {
      const logo = $('svg').filter((_, element) => $(element).attr('viewBox') === viewBox)
      expect(logo).toHaveLength(1)
      expect(logo.hasClass('size-4')).toBe(true)
    }
  }
)

it('uses the MCP icon for Orcinus orca MCP rows of both transports', () => {
  const $ = load(
    render({
      tab: 'mcp',
      mcpServers: [
        server('http', true),
        { ...server('stdio', true), transport: 'stdio', command: 'node', url: null }
      ]
    })
  )
  const expected = load(
    renderToStaticMarkup(
      createElement(Icon, { name: 'mcp', size: 20, className: 'shrink-0 text-ink3' })
    )
  )('svg').toString()
  for (const transport of ['http', 'stdio']) {
    const row = $(`[data-extensions-row="${transport}"]`)
    expect(row.find('svg').first().toString()).toBe(expected)
    expect(row.text()).toContain(transport)
  }
})

it('orders Claude then OpenCode plugin groups after providers and keeps plugin toggle capability', () => {
  const nativeMcp = (['opencode', 'claude'] as const).flatMap((backend) =>
    [true, false].map((canToggle) => ({
      backend,
      resource: {
        id: `plugin-${canToggle}`,
        name: `${backend}-${canToggle}`,
        kind: 'plugin' as const,
        status: 'installed' as const,
        enabled: canToggle,
        canToggle,
        canOpen: true
      }
    }))
  )
  const markup = render({
    tab: 'providers',
    providers: [provider('service', 'service'), provider('model', 'llm'), provider('gate', 'gate')],
    nativeMcp
  })
  expect(rows(markup)).toEqual([
    'gate',
    'model',
    'service',
    'claude:plugin-true',
    'claude:plugin-false',
    'opencode:plugin-true',
    'opencode:plugin-false'
  ])
  const $ = load(markup)
  for (const { backend, resource } of nativeMcp) {
    const row = $(`[data-extensions-row="${backend}:${resource.id}"]`)
    expect(row.find('[role=switch]').is('[disabled]')).toBe(!resource.canToggle)
    expect(row.find('[title]').hasClass('text-ink3')).toBe(!resource.canToggle)
    expect(row.find('[role=switch]').attr('aria-checked')).toBe(String(resource.enabled))
  }
  expect(markup).toContain('Claude')
  expect(markup).toContain('OpenCode')
})

// 0332 AC25(AC20′)·AC21 · D-027·D-022: card controls carry only the switch (and a harness logo
// when one item spans two harnesses) — no dot, no text — and native plugins use electrical_services.
type Entry = NonNullable<ComponentProps<typeof CustomizeList>['nativeMcp']>[number]
describe('0332 card controls', () => {
  const native = (
    backend: 'claude' | 'opencode',
    kind: 'mcp' | 'plugin',
    status = 'failed'
  ): Entry => ({
    backend,
    resource: {
      id: `${kind}-x`,
      name: `${kind}-x`,
      kind,
      status: status as 'failed',
      enabled: true,
      selected: true,
      canToggle: true,
      pendingSessions: 1,
      controlReason: '제한 사유'
    }
  })
  const controls = (markup: string, row: string): ReturnType<ReturnType<typeof load>> => {
    const $ = load(markup)
    return $(`[data-extensions-row="${row}"] [data-extension-choice]`)
  }

  it.each([
    ['mcp', 'mcp'],
    ['providers', 'plugin']
  ] as const)('%s tab native row: switch only, no dot or text', (tab, kind) => {
    const markup = render({ tab, nativeMcp: [native('claude', kind)] })
    const box = controls(markup, `claude:${kind}-x`)
    expect(box.text()).toBe('')
    expect(load(markup)('[data-connection-tone]')).toHaveLength(0)
    expect(box.find('[role="switch"]')).toHaveLength(1)
    expect(markup).not.toContain('다음 입력에 적용')
    expect(markup).not.toContain('제한 사유')
  })

  // 0332 AC32 · D-034: a user MCP spanning two harnesses has one global switch, no harness logo.
  it.each([
    [[true, true], 'true'],
    [[true, false], 'false']
  ] as const)('a user MCP spanning two harnesses has one switch (on %j → %s)', (on, checked) => {
    const entry = (backend: 'claude' | 'opencode', selected: boolean): Entry => ({
      backend,
      resource: {
        ...native(backend, 'mcp', 'connected').resource,
        id: 'managed:user:active',
        selected,
        managedSource: { kind: 'user' as const, sourceId: 'active' }
      }
    })
    const markup = render({
      tab: 'mcp',
      nativeMcp: [entry('claude', on[0]), entry('opencode', on[1])]
    })
    const $ = load(markup)
    const row = $('[data-extensions-row="active"]')
    expect(row.find('[data-managed-choice]')).toHaveLength(1)
    expect(
      row
        .find('[role="switch"]')
        .map((_, n) => n.attribs['aria-checked'])
        .get()
    ).toEqual([checked])
    expect(row.find('[data-harness-logo]')).toHaveLength(0)
    expect(row.find('[data-connection-tone]')).toHaveLength(0)
  })

  it('native plugin rows use the electrical_services icon and MCP rows the MCP mark', () => {
    const plugin = load(render({ tab: 'providers', nativeMcp: [native('claude', 'plugin')] }))
    expect(plugin('[data-extensions-row="claude:plugin-x"] svg').first().attr('data-icon')).toBe(
      'electricalServices'
    )
    const mcp = load(render({ tab: 'mcp', nativeMcp: [native('claude', 'mcp')] }))
    expect(mcp('[data-extensions-row="claude:mcp-x"] svg').first().attr('data-icon')).toBe('mcp')
  })

  // 0332 AC28 · D-030: the row whose detail is open carries the selected state — native rows too.
  it.each([
    ['mcp', 'claude:mcp-x', 'native:claude:mcp:mcp-x'],
    ['providers', 'claude:plugin-x', 'native:claude:plugin:plugin-x']
  ] as const)('%s tab: the opened native row is pressed and its sibling is not', (tab, row, id) => {
    const kind = tab === 'mcp' ? 'mcp' : 'plugin'
    const $ = load(
      render({
        tab,
        nativeMcp: [native('claude', kind), native('opencode', kind)],
        selectedId: id
      })
    )
    const pressed = (r: string): string | undefined =>
      $(`[data-extensions-row="${r}"] [aria-pressed]`).first().attr('aria-pressed')
    expect(pressed(row)).toBe('true')
    expect(pressed(row.replace('claude', 'opencode'))).toBe('false')
  })
})
