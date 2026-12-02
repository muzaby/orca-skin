import { Fragment, type ReactNode } from 'react'
import { Icon, type IconName } from '../../../../shared/ui/Icon'

interface PluginDetailHeaderProps {
  icon: IconName
  title: string
  /** 오른쪽 첫 칸 — 스위치 또는 일반 버튼. */
  control?: ReactNode
  /** 오른쪽 둘째 칸 — 케밥 메뉴 버튼. */
  menu?: ReactNode
  /** 제목 아래 보조 줄 — 연결 상태 · 날짜 · 기타 설명. 빈 항목은 빠진다. */
  meta?: readonly ReactNode[]
}

// 플러그인 라우팅의 모든 상세 패널 상단 템플릿(0332 D-023 · D-025 · D-031). transcript는 쓰지 않는다.
export function PluginDetailHeader({
  icon,
  title,
  control,
  menu,
  meta = []
}: PluginDetailHeaderProps): React.JSX.Element {
  const items = meta.filter(
    (item) => item !== null && item !== undefined && item !== false && item !== ''
  )
  // 2행 3열(0332 D-031): 1열 아이콘과 3열 조작은 두 행을 합친 칸의 세로 가운데, 2열은 1행 제목 ·
  // 2행 보조 줄. 보조 줄이 없어도 칸 배치는 같다.
  return (
    <header
      data-plugin-detail-header=""
      className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] grid-rows-[auto_auto] items-center gap-x-3"
    >
      <div
        data-plugin-detail-icon=""
        className="col-start-1 row-span-2 row-start-1 flex items-center self-center"
      >
        <Icon name={icon} size={40} className="shrink-0 text-ink2" />
      </div>
      <div data-plugin-detail-title="" className="col-start-2 row-start-1 min-w-0">
        <h2 className="m-0 min-w-0 break-words text-heading text-ink">{title}</h2>
      </div>
      {items.length > 0 && (
        <div
          data-plugin-detail-meta=""
          className="col-start-2 row-start-2 mt-g1 flex min-w-0 flex-wrap items-center gap-g3 text-footnote text-ink3"
        >
          {items.map((item, index) => (
            <Fragment key={index}>
              {index > 0 && <span aria-hidden>·</span>}
              {typeof item === 'string' ? <span>{item}</span> : item}
            </Fragment>
          ))}
        </div>
      )}
      {(control || menu) && (
        <div
          data-plugin-detail-actions=""
          className="col-start-3 row-span-2 row-start-1 flex shrink-0 items-center gap-2 self-center"
        >
          {control}
          {menu}
        </div>
      )}
    </header>
  )
}
