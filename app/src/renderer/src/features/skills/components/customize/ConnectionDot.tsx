import { Dot, type StatusTone } from '../../../../shared/ui/Status'

// 플러그인 라우팅의 연결 상태 점(0332 D-024) — 색은 `connectionTone`이 정한다.
export function ConnectionDot({ tone }: { tone: StatusTone }): React.JSX.Element {
  return (
    <span data-connection-tone={tone} className="inline-flex shrink-0 items-center">
      <Dot tone={tone} />
    </span>
  )
}
