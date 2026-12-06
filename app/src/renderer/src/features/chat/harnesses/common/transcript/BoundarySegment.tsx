import { memo } from 'react'
import type { AgentTranscriptPresentation } from '../../../lib/agentPresentation'
import type { MessageSegment } from '../../../lib/parts'
import { CompactBoundaryMarker } from './CompactBoundaryMarker'
import { ForkBoundaryMarker } from './ForkBoundaryMarker'
import { SubagentNoticeRow } from './SubagentNoticeRow'

export type BoundarySegmentValue = Extract<
  MessageSegment,
  { kind: 'compact' | 'fork' | 'subagent_notice' }
>

export function isBoundarySegment(segment: MessageSegment): segment is BoundarySegmentValue {
  return segment.kind === 'compact' || segment.kind === 'fork' || segment.kind === 'subagent_notice'
}

export const BoundarySegment = memo(function BoundarySegment({
  segment: seg,
  transcriptPolicy
}: {
  segment: BoundarySegmentValue
  transcriptPolicy: AgentTranscriptPresentation
}): React.JSX.Element {
  switch (seg.kind) {
    case 'compact':
      return (
        <CompactBoundaryMarker
          trigger={seg.trigger}
          preTokens={seg.preTokens}
          postTokens={seg.postTokens}
        />
      )
    case 'fork':
      return <ForkBoundaryMarker />
    case 'subagent_notice':
      return (
        <SubagentNoticeRow
          toolRunId={seg.toolRunId}
          status={seg.status}
          durationMs={seg.durationMs}
          summary={seg.summary}
          transcriptPolicy={transcriptPolicy}
        />
      )
  }
})
