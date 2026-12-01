import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from 'cheerio'
import { describe, expect, it } from 'vitest'
import type { ToolCall } from '../reducer/chatReducer'
import { ToolCard } from '../harnesses/claude/transcript/ToolCard'
import { ClaudeToolGroup as ToolGroup } from '../harnesses/claude/transcript/ToolGroup'
import { WorkToolRow } from '../harnesses/claude/transcript/WorkToolTimeline'
import { AgentTaskRow } from '../harnesses/common/transcript/AgentTaskRow'
import { ConversationStatusLine } from '../harnesses/claude/composer/ConversationStatusLine'
import { conversationStatusModel } from '../harnesses/claude/composer/statusViewModel'
import { Button } from '../../../shared/ui/Button'
import { agentUiPolicy } from '../lib/agentPresentation'

// 0335 EP-4 ①~⑥ (verify 5 D-26): each running-state site shows the compositor shimmer (a
// `ShimmerText` window) only while running — finished and failed states show none — and the
// warning beacon keeps its static halo ring under the pulse.
const policy = agentUiPolicy('code').transcript
const running: ToolCall = { toolUseId: 't', name: 'Read', input: { file_path: '/a.ts' } }
const done: ToolCall = { ...running, result: { output: 'ok', isError: false } }
const failed: ToolCall = { ...running, result: { output: 'boom', isError: true } }
const shimmers = (element: ReactElement): number =>
  load(renderToStaticMarkup(element))('[data-shimmer] .epitaxy-shine-window').length

describe('running shimmer per site', () => {
  it('① ToolCard verb', () => {
    expect(shimmers(createElement(ToolCard, { call: running, transcriptPolicy: policy }))).toBe(1)
    expect(shimmers(createElement(ToolCard, { call: done, transcriptPolicy: policy }))).toBe(0)
    expect(shimmers(createElement(ToolCard, { call: failed, transcriptPolicy: policy }))).toBe(0)
  })
  it('② Work tool row label', () => {
    expect(shimmers(createElement(WorkToolRow, { call: running }))).toBe(1)
    expect(shimmers(createElement(WorkToolRow, { call: done }))).toBe(0)
    expect(shimmers(createElement(WorkToolRow, { call: failed }))).toBe(0)
  })
  it('③ tool group header while a call is pending', () => {
    // The header button only — an open group also renders its running card.
    const header = (calls: ToolCall[]): number =>
      load(renderToStaticMarkup(createElement(ToolGroup, { calls, transcriptPolicy: policy })))(
        'button[aria-expanded] [data-shimmer] .epitaxy-shine-window'
      ).length
    expect(header([done, { ...running, toolUseId: 'u' }])).toBe(1)
    expect(header([done, { ...done, toolUseId: 'u' }])).toBe(0)
  })
  it('④ sub-agent row', () => {
    const agent = (call: ToolCall): ReactElement =>
      createElement(AgentTaskRow, { call: { ...call, name: 'Agent' }, transcriptPolicy: policy })
    expect(shimmers(agent(running))).toBe(1)
    expect(shimmers(agent(done))).toBe(0)
    expect(shimmers(agent(failed))).toBe(0)
  })
  it('⑤ busy button label', () => {
    expect(shimmers(createElement(Button, { busy: true }, 'Save'))).toBe(1)
    expect(shimmers(createElement(Button, { busy: false }, 'Save'))).toBe(0)
  })
})

it('⑥ the warning beacon keeps the static ring under the pulse (warn and danger)', () => {
  for (const state of ['warn', 'danger'] as const) {
    const $ = load(
      renderToStaticMarkup(
        createElement(ConversationStatusLine, {
          model: conversationStatusModel(state),
          open: false,
          onToggle: () => {},
          popoverId: 'p'
        })
      )
    )
    const beacon = $('.animate-status-beacon')
    expect(beacon).toHaveLength(1)
    expect(beacon.attr('class')).toContain('ring-4 ring-current/15')
  }
})
