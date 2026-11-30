import { reportError } from '../../../shared/errors'
import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_AUTO_UPDATE, type Settings } from '../../../../../shared/ipc'
import { settingsApi } from '../../../shared/api/ipc'

// 자동 업데이트 스위치(0336) — settings 의 `autoUpdate` 양방향 바인딩. Tweaks 컨텍스트에 두지 않는 이유:
// 렌더러의 다른 곳은 이 값을 읽지 않는다(셸이 부팅 때 데이터 호스트 준비 메시지로 받는다). 이 슬라이스가
// settingsApi 를 직접 부른다.
export function useAutoUpdateSetting(): [boolean, (next: boolean) => void] {
  const [value, setValue] = useState<boolean>(DEFAULT_AUTO_UPDATE)

  useEffect(() => {
    let cancelled = false
    void settingsApi.get().then((s: Settings) => {
      if (!cancelled) setValue(s.autoUpdate)
    })
    return () => {
      cancelled = true
    }
  }, [])

  // 낙관적으로 먼저 반영하고, 저장이 실패하면 갱신 직전 값으로 되돌린다(TweakProvider와 같은 방식 —
  // 추가 IPC 없이 unmount 후에도 안전).
  const update = useCallback((next: boolean) => {
    let previous: boolean | null = null
    setValue((prev) => {
      previous = prev
      return next
    })
    void settingsApi.set({ autoUpdate: next }).catch((error) => {
      if (previous !== null) setValue(previous)
      reportError({
        event: 'settings.auto-update.save-failed',
        scope: 'settings',
        title: 'saveFailed',
        error: error
      })
    })
  }, [])

  return [value, update]
}
