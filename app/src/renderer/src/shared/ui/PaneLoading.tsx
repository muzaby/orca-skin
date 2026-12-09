import { useI18n } from '../i18n'
import { ArcSpinner } from './ArcSpinner'

// 우측 패널이 닫힘에서 열릴 때 내용이 붙기 전까지 내용 영역 정중앙에 보이는 공통 로딩 표시(0332 D-038 · AC35).
export function PaneLoading(): React.JSX.Element {
  const { tr } = useI18n()
  return (
    <div
      data-pane-loading=""
      role="status"
      aria-label={tr('common.loading')}
      className="absolute inset-0 flex items-center justify-center"
    >
      <ArcSpinner />
    </div>
  )
}
