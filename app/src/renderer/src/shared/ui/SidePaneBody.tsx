import { createContext, useContext, useState, type ReactNode } from 'react'
import { useI18n } from '../i18n'
import { ArcSpinner } from './ArcSpinner'

// 우측 패널 호스트(세션 `RightPanelFrame` · 라우팅 `SidePaneSlot`)가 내용 층을 마운트할지 알린다
// (0332 D-038). 값이 없으면(호스트 밖) 본문을 바로 그린다.
export const SidePaneContentContext = createContext<boolean | undefined>(undefined)

// `ResizableSidePane` 본문(0332 EP-29 ⓑ). 열기 중 내용이 아직 없으면 내용 영역 정중앙에 공통
// 스피너를 두고, 스피너를 대신해 들어오는 내용만 등장 전환을 받는다.
export function SidePaneBody({ children }: { children: ReactNode }): React.JSX.Element {
  const content = useContext(SidePaneContentContext)
  const { tr } = useI18n()
  const [waited, setWaited] = useState(content === false)
  if (content === false && !waited) setWaited(true)
  return (
    <div
      className={
        'flex min-h-0 min-w-0 flex-1 flex-col' +
        (content !== false && waited ? ' motion-safe:animate-surface-in' : '')
      }
    >
      {content === false ? (
        <div
          data-side-pane-loading=""
          role="status"
          aria-label={tr('common.loading')}
          className="flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden"
        >
          <ArcSpinner />
        </div>
      ) : (
        children
      )}
    </div>
  )
}
