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

// 플러그인 라우팅의 모든 상세 패널 상단 템플릿(0332 D-023 · D-025). 기준은 스킬 탭 상세에
// 제목 왼쪽 아이콘을 더한 형태이고, 제목 줄은 아이콘과 제목뿐이다. transcript는 쓰지 않는다.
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
  return (
    <header data-plugin-detail-header="" className="min-w-0">
      <div className="flex min-w-0 items-center gap-3">
        <div data-plugin-detail-title="" className="flex min-w-0 flex-1 items-center gap-g4">
          <Icon name={icon} size={20} className="shrink-0 text-ink2" />
          <h2 className="m-0 min-w-0 break-words text-heading text-ink">{title}</h2>
        </div>
        {(control || menu) && (
          <div data-plugin-detail-actions="" className="ml-auto flex shrink-0 items-center gap-2">
            {control}
            {menu}
          </div>
        )}
      </div>
      {items.length > 0 && (
        <div
          data-plugin-detail-meta=""
          className="mt-g1 flex min-w-0 flex-wrap items-center gap-g3 text-footnote text-ink3"
        >
          {items.map((item, index) => (
            <Fragment key={index}>
              {index > 0 && <span aria-hidden>·</span>}
              {typeof item === 'string' ? <span>{item}</span> : item}
            </Fragment>
          ))}
        </div>
      )}
    </header>
  )
}
