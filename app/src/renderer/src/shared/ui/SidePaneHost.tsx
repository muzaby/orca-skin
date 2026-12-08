import type { ReactNode } from 'react'
import { SidePaneSlot } from './SidePaneSlot'

interface SidePaneHostProps {
  /** 페이지 본문(목록·카탈로그). */
  children?: ReactNode
  /** 우측 패널 내용 — `null`이면 패널이 닫힌다. */
  pane: ReactNode | null
  /** 패널 내용 정체성(`<종류>:<항목 id>`). 열린 채 바뀌면 새 내용이 등장한다. */
  paneKey?: string
  /** 내용이 붙기 전 열림 움직임에 쓸 패널 폭(px). */
  paneWidth: number
  /** 페이지 표식(`data-*`). */
  markers?: Record<`data-${string}`, string | undefined>
}

// 라우팅 페이지 우측 패널의 공통 호스트(0332 D-018 · D-025). 페이지는 본문과 패널 내용만 넘기고
// 열기·닫기·내용 교체 전환은 여기서 한 번만 구현한다. `data-side-pane-host`는 이 컴포넌트와
// 세션 프레임(ChatTile)만 쓴다 — 가드 테스트(`sidePaneHost.guard.test.ts`)가 강제한다.
export function SidePaneHost({
  children,
  pane,
  paneKey,
  paneWidth,
  markers
}: SidePaneHostProps): React.JSX.Element {
  return (
    <section
      {...markers}
      data-side-pane-host=""
      className="relative flex min-h-0 min-w-0 flex-1 pb-2 pr-2"
    >
      {children}
      <SidePaneSlot contentKey={paneKey} paneWidth={paneWidth}>
        {pane}
      </SidePaneSlot>
    </section>
  )
}
