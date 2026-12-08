// 0334 ΔV3 보호 시험 AT-T7 — 압축·분기·서브에이전트 통지 행은 두 하네스가 같은 공통 표시(`BoundarySegment`)로 그린다
// (D2 · AC3 · AC5). 운반 값(trigger·전후 토큰·상태·시간·요약)은 표시에 남고 서로 바꾸면 표시가 달라진다.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { agentUiPolicy } from '../../../lib/agentPresentation'
import type { MessageSegment } from '../../../lib/parts'
import { ClaudeAssistantSegment } from '../../claude/transcript/AssistantSegment'
import { OpenCodeAssistantSegment } from '../../opencode/transcript/AssistantSegment'
import { BoundarySegment, isBoundarySegment, type BoundarySegmentValue } from './BoundarySegment'

const policy = agentUiPolicy('code').transcript
const SEGMENTS: BoundarySegmentValue[] = [
  { kind: 'compact', trigger: 'manual', preTokens: 123456, postTokens: 7890 },
  { kind: 'compact', trigger: 'auto', preTokens: 123456, postTokens: 7890 },
  { kind: 'compact' },
  { kind: 'fork' },
  {
    kind: 'subagent_notice',
    toolRunId: 'run-a',
    status: 'failed',
    durationMs: 65000,
    summary: '요약 가'
  },
  { kind: 'subagent_notice', toolRunId: 'run-b', status: 'completed', summary: '요약 나' }
]

const common = (segment: BoundarySegmentValue): string =>
  renderToStaticMarkup(createElement(BoundarySegment, { segment, transcriptPolicy: policy }))

describe('경계 행 — 두 하네스의 공통 표시', () => {
  it('경계 판정은 압축·분기·서브에이전트 통지만 참이다', () => {
    for (const segment of SEGMENTS) expect(isBoundarySegment(segment)).toBe(true)
    const others: MessageSegment[] = [
      { kind: 'text', text: '본문' } as MessageSegment,
      { kind: 'reasoning', items: [] } as unknown as MessageSegment
    ]
    for (const segment of others) expect(isBoundarySegment(segment)).toBe(false)
  })

  it('Claude·OpenCode 행은 공통 표시와 같은 마크업을 낸다', () => {
    for (const segment of SEGMENTS) {
      const expected = common(segment)
      expect(expected.length).toBeGreaterThan(0)
      expect(
        renderToStaticMarkup(
          createElement(ClaudeAssistantSegment, { segment, transcriptPolicy: policy })
        )
      ).toBe(expected)
      expect(
        renderToStaticMarkup(
          createElement(OpenCodeAssistantSegment, { segment, transcriptPolicy: policy })
        )
      ).toBe(expected)
    }
  })

  it('운반 값이 표시를 가른다 — trigger·전후 토큰·상태·요약', () => {
    const manual = common(SEGMENTS[0])
    expect(common(SEGMENTS[1])).not.toBe(manual)
    expect(
      common({ kind: 'compact', trigger: 'manual', preTokens: 7890, postTokens: 123456 })
    ).not.toBe(manual)
    expect(common({ kind: 'compact', trigger: 'manual', preTokens: 123456 })).not.toBe(manual)
    const failed = common(SEGMENTS[4])
    expect(failed).toContain('요약 가')
    expect(
      common({
        ...(SEGMENTS[4] as Extract<BoundarySegmentValue, { kind: 'subagent_notice' }>),
        status: 'completed'
      })
    ).not.toBe(failed)
    expect(
      common({
        ...(SEGMENTS[4] as Extract<BoundarySegmentValue, { kind: 'subagent_notice' }>),
        durationMs: 5000
      })
    ).not.toBe(failed)
    const other = common({
      ...(SEGMENTS[4] as Extract<BoundarySegmentValue, { kind: 'subagent_notice' }>),
      summary: '요약 다'
    })
    expect(other).toContain('요약 다')
    expect(other).not.toBe(failed)
  })
})
