import { StreamingMarkdown } from '../../../components/markdown/StreamingMarkdown'
import { useLiveText, useLiveReasoning } from '../../../store/chatStore'
import { ReasoningBlock } from './ReasoningBlock'
import { surfaces } from '../surfaces'

// 라이브 델타 구독을 리프에 유지해 정적 셸과 이미 확정된 transcript를 재렌더하지 않는다.
function LiveText(): React.JSX.Element | null {
  const text = useLiveText()
  return text === '' ? null : <StreamingMarkdown source={text} />
}

function LiveReasoning(): React.JSX.Element | null {
  const text = useLiveReasoning()
  return text === '' ? null : <ReasoningBlock items={[{ text }]} defaultOpen streaming />
}

/** 아직 확정되지 않은 답변 글과 생각 — 상태 줄과 재시도 안내는 하단 묶음이 그린다. */
export function PendingAssistant(): React.JSX.Element {
  return (
    <div
      className={`flex flex-col gap-2.5 text-[calc(14px*var(--transcript-text-scale,1))] ${surfaces.message}`}
    >
      <LiveReasoning />
      <LiveText />
    </div>
  )
}
