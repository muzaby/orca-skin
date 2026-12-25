import { useI18n } from '../../../../../shared/i18n'
import { errorCategoryKey } from '../../../lib/errorLabels'
import { useChatSession } from '../../../store/chatStore'

/** 다시 보내는 중 안내 — 몇 번째인지와 사유. 두 하네스의 하단 묶음이 상태 줄 위에 그린다. */
export function RetryStatus(): React.JSX.Element | null {
  const { tr } = useI18n()
  const retry = useChatSession((s) => s.retry)
  if (!retry) return null
  const categoryKey = errorCategoryKey(retry.category)
  return (
    <div className="text-caption font-medium text-bad">
      {tr('errors.retrying', { attempt: retry.attempt, max: retry.max })} ·{' '}
      {categoryKey ? tr(categoryKey) : retry.category}
    </div>
  )
}
