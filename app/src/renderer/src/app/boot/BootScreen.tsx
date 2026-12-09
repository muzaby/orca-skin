import { WinControls } from '../WinControls'
import { getPlatform } from '../../shared/api/ipc'
import { useI18n } from '../../shared/i18n'
import type { CSSProperties } from 'react'
import { PRODUCT_DISPLAY_NAME } from '../../../../shared/product'
import type { UpdateStateStatus } from '../../../../shared/ipc'

const DRAG_STYLE: CSSProperties = { WebkitAppRegion: 'drag' } as CSSProperties

// 대기 화면. 세 자리에서 쓴다 (0194 · 0336):
//   'boot'     — 부팅 준비 중 (기존)
//   'resuming' — 게이트 통과 후 나머지 Auth 복원 중
//   'updating' — 시작 때 찾은 새 버전을 앱을 열기 전에 내려받아 설치하는 중(0336 D-012). 스피너 아래에
//                진행 문구가 **보인다** — 사용자가 왜 앱이 열리지 않는지 알아야 한다
//
// **문자열이 아니라 variant 를 받는다** — 호출부가 `tr()` 을 부르게 하면 i18n 조회가 화면
// 바깥으로 샌다. 기본값이 'boot' 라 기존 호출부(`<BootScreen />`)의 DOM 이 그대로다.
// prop 이름이 `label` 이 아닌 이유가 그것이다(0197 C-3) — 라벨은 아래 `screenLabel`·`srLabel`
// 이고, 이 prop 은 그 둘을 고르는 variant 다.
export function BootScreen({
  variant = 'boot',
  update
}: {
  variant?: 'boot' | 'resuming' | 'updating'
  // 'updating' 의 진행 — 업데이트 상태의 status·백분율.
  update?: { status: UpdateStateStatus; percent?: number }
}): React.JSX.Element {
  const { tr } = useI18n()
  const resuming = variant === 'resuming'
  const updating = variant === 'updating'
  const screenLabel = updating
    ? tr('boot.updatingLabel')
    : resuming
      ? tr('boot.resumingLabel')
      : tr('boot.label')
  const srLabel = resuming ? tr('boot.resumingSr') : tr('boot.preparingSr')
  const updateText = updating ? updatingText(update, tr) : null
  const macOsPadLeft = getPlatform() === 'darwin' ? 'pl-[80px]' : 'pl-[14px]'
  return (
    <div
      className="app-frame-root flex h-full w-full flex-col overflow-hidden bg-bg font-sans text-ink"
      data-screen-label={`${PRODUCT_DISPLAY_NAME} · ${screenLabel}`}
      aria-busy="true"
    >
      <header
        className={`app-frame-header relative flex h-9 flex-none select-none items-center bg-bg ${macOsPadLeft} pr-[10px]`}
      >
        <div
          className="absolute inset-0"
          style={DRAG_STYLE}
          data-behavior="drag-region"
          aria-hidden
        />
        <div className="relative z-[1] flex-1" aria-hidden />
        <div
          className="relative z-[1] flex items-center"
          style={{ WebkitAppRegion: 'no-drag' } as CSSProperties}
        >
          <WinControls />
        </div>
      </header>
      <main
        data-surface-entry=""
        className="flex min-h-0 flex-1 items-center justify-center bg-bg"
        role="status"
      >
        {updateText === null && <span className="sr-only">{srLabel}</span>}
        <div className="flex flex-col items-center gap-3">
          <span
            className="h-7 w-7 animate-spin rounded-full border-2 border-border border-t-ink motion-reduce:animate-none"
            aria-hidden
          />
          {updateText !== null && <p className="text-[12.5px] text-ink2">{updateText}</p>}
        </div>
      </main>
    </div>
  )
}

// 진행 문구는 업데이트 대화상자의 상태 문구를 그대로 쓴다(0336 D-012). 다운로드 전(`available`)도 곧
// 내려받으므로 다운로드 문구다.
function updatingText(
  update: { status: UpdateStateStatus; percent?: number } | undefined,
  tr: ReturnType<typeof useI18n>['tr']
): string {
  if (update?.status === 'ready' || update?.status === 'installing') {
    return tr('update.status.installing')
  }
  const label = tr('update.status.downloading')
  if (update?.status !== 'downloading' || update.percent === undefined) return label
  return `${label} ${Math.round(Math.max(0, Math.min(100, update.percent)))}%`
}
