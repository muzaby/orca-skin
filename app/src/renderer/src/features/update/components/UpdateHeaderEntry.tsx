import { useI18n } from '../../../shared/i18n'
import type { UpdateStateStatus } from '../../../../../shared/ipc'
import { updateActions, useUpdateState } from '../store/updateStore'

// 헤더의 업데이트 진입점(0336 D-007·D-008·D-009) — 아이콘 대신 보이는 글자 '업데이트'/'UPDATE'.
// 글자색은 제어 선택 토큰 `text-selected`(두 테마 값이 있는 파란 글자)이고 hover·focus 는 같은 계열이다 —
// 파란 글자 액션 선례(`ForegroundShellActions`)와 같은 형태다. `Button` 은 글자색을 variant 표로 고정해
// 파란 글자를 표현하지 못한다.
//
// 보이는 조건은 아이콘 시절과 같다 — 새 버전이 있거나 내려받기·설치가 진행 중일 때. 누르면 대화상자가
// 진행·재시작을 맡는다. 사용 중 발견은 두 모드 모두 이 표시만 한다(D-005).
const VISIBLE_STATUSES: ReadonlySet<UpdateStateStatus> = new Set([
  'available',
  'downloading',
  'ready',
  'installing'
])

export function UpdateHeaderEntry(): React.JSX.Element | null {
  const { tr } = useI18n()
  const state = useUpdateState()
  if (!VISIBLE_STATUSES.has(state.status)) return null
  const busy = state.status === 'downloading' || state.status === 'installing'
  return (
    <button
      type="button"
      aria-busy={busy}
      onClick={updateActions.openDialog}
      className="h-[1.7rem] rounded-r3 px-p3 text-caption font-medium text-selected outline-none transition-colors hover:bg-selected-soft focus-visible:bg-selected-soft focus-visible:ring-1 focus-visible:ring-selected"
    >
      {tr('header.update')}
    </button>
  )
}
