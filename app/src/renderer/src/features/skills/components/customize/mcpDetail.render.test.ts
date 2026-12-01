// MCP 상세 헤더의 액션 구성을 **렌더 출력**으로 잠근다. 계약은 "활성 상태는 토글이 갖고,
// 그 밖의 동작은 케밥이 갖는다" 이고, 회귀는 조용하다 — 텍스트 버튼으로 되돌아가도
// typecheck·lint 는 통과한다.
//
// 케밥이 여는 메뉴 자체는 여기서 보지 못한다: `Popover` 는 열렸을 때만 `document.body` 로
// 포털하는데 vitest 환경이 node 라 DOM 이 없다(`vitest.config.ts`). 그래서 이 파일은
// **닫힌 상태에서 관측 가능한 것** — 토글의 존재·상태와 케밥 트리거 — 만 단언한다.
//
// JSX 를 쓰지 않는 이유: vitest include 가 `src/**/*.test.ts` 라 `.tsx` 를 잡지 않는다.
// useI18n 은 모듈 임포트 시 동기 초기화라 Provider 없이 렌더된다(shared/i18n/index.ts).

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { McpServer } from '../../../../../../shared/ipc'
import { ko } from '../../../../shared/i18n/resources/ko'
import { ExtensionChoice } from './ExtensionChoice'
import { McpDetail } from './McpDetail'
import { load } from 'cheerio'
import { Icon } from '../../../../shared/ui/Icon'

const server = (over: Partial<McpServer> = {}): McpServer => ({
  id: 'github',
  name: 'github',
  description: 'GitHub 도구',
  transport: 'stdio',
  enabled: true,
  command: 'npx',
  args: ['-y', '@modelcontextprotocol/server-github'],
  authEnvKey: 'GITHUB_TOKEN',
  url: null,
  hasAuth: true,
  ...over
})

// 0332 D-029: the harness toggle sits in the header (card form, left of the kebab); the body
// keeps only next-input / reason / retry details (D-028).
const entry = (over: Partial<McpServer> = {}): Parameters<typeof ExtensionChoice>[0]['entry'] => ({
  backend: 'claude',
  resource: {
    id: 'managed:user:github',
    name: 'github',
    kind: 'mcp',
    enabled: false,
    selected: server(over).enabled,
    canToggle: true,
    status: 'configured',
    pendingSessions: 1,
    controlReason: '제한 사유',
    observations: [{ sessionId: 'session-1', status: 'disabled' }]
  }
})
const render = (over: Partial<McpServer> = {}): string =>
  renderToStaticMarkup(
    createElement(McpDetail, {
      server: server(over),
      controls: createElement(ExtensionChoice, { entry: entry(over) }),
      choices: createElement(ExtensionChoice, { details: true, entry: entry(over) }),
      connection: { tone: 'slate', status: 'configured' },
      onEdit: () => {},
      onRemove: async () => {}
    })
  )

it.each(['http', 'stdio'] as const)(
  'uses the MCP icon in the header for both transports (%s)',
  (transport) => {
    const $ = load(render({ transport }))
    // 0332 D-023: the shared plugin detail header — title line is icon + title only.
    const expected = load(
      renderToStaticMarkup(
        createElement(Icon, { name: 'mcp', size: 20, className: 'shrink-0 text-ink2' })
      )
    )('svg').toString()
    expect($('[data-plugin-detail-icon] svg').first().toString()).toBe(expected)
    expect($('[data-plugin-detail-title]').children()).toHaveLength(1)
    expect($('[data-plugin-detail-meta]').text()).toContain(transport)
  }
)

describe('McpDetail — 활성 상태는 토글이 갖는다', () => {
  it('토글이 서고 서버의 활성 상태를 그대로 말한다', () => {
    expect(render({ enabled: true })).toContain('role="switch" aria-checked="true"')
    expect(render({ enabled: false })).toContain('role="switch" aria-checked="false"')
  })

  it('옛 활성화/비활성화 텍스트 버튼이 없다', () => {
    // 술어는 **엘리먼트 텍스트**(`>…<`)를 본다 — 토글의 aria-label 이 "…활성화" 라
    // 부분 문자열로 재면 그것에 걸려 회귀와 구분하지 못한다.
    // 두 상태를 모두 본다: 한쪽만 보면 반대 상태에 남은 버튼을 놓친다.
    for (const enabled of [true, false]) {
      const html = render({ enabled })
      expect(html, `enabled=${enabled}`).not.toContain('>활성화<')
      expect(html, `enabled=${enabled}`).not.toContain('>비활성화<')
    }
    // 양성 짝 — 상태 문구는 보조 줄에 한 번만 남는다(0332 D-028 — 본문 하단 중복 없음).
    for (const enabled of [true, false]) {
      const $ = load(render({ enabled }))
      expect($('[data-plugin-detail-meta]').text()).toContain(ko.chat.nativeResources.configured)
      expect($.text().split(ko.chat.nativeResources.configured)).toHaveLength(2)
    }
  })

  // 0332 AC27 · D-029: [toggle][kebab] on the right of the header; the body has no harness name.
  it('토글은 머리 오른쪽 케밥 왼쪽에 서고 본문에는 하네스 이름이 없다', () => {
    const $ = load(render())
    const actions = $('[data-plugin-detail-actions]').children()
    expect(actions).toHaveLength(2)
    expect(actions.first().find('[role="switch"]')).toHaveLength(1)
    expect(actions.last().attr('aria-haspopup')).toBe('menu')
    // 0332 AC31 · D-033: no next-input or session lines in the body even with pending sessions.
    expect($.text()).not.toContain('다음 입력')
    expect($.text()).not.toContain('session-1')
    expect($('[data-extension-details]').text()).toBe('제한 사유')
  })
})

describe('McpDetail — 그 밖의 동작은 케밥이 갖는다', () => {
  it('케밥 트리거가 서고 메뉴를 여는 버튼으로 표시된다', () => {
    const html = render()
    expect(html).toContain('aria-haspopup="menu"')
    expect(html).toContain(`aria-label="${ko.common.more}"`)
    // 닫힌 채로 렌더되므로 메뉴 항목은 아직 문서에 없다 — 열림 상태가 계약임을 함께 잠근다.
    expect(html).toContain('aria-expanded="false"')
  })

  it('제거 확인 모달은 닫힌 채로 시작한다', () => {
    expect(render()).not.toContain(ko.skills.mcpDetail.removeTitle)
  })
})

// 0332 AC23 · EP-17 ②: the representative connection state is a dot + label on the meta line.
it('shows the representative connection state on the meta line', () => {
  const $ = load(
    renderToStaticMarkup(
      createElement(McpDetail, {
        server: server(),
        choices: null,
        connection: { tone: 'red', status: 'failed' },
        onEdit: () => {},
        onRemove: async () => {}
      })
    )
  )
  expect($('[data-plugin-detail-meta] [data-connection-tone="red"]')).toHaveLength(1)
  expect($('[data-plugin-detail-meta]').text()).toContain(ko.chat.nativeResources.failed)
})
