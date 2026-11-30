// 0335 R-06 `look` fixture page source, written into each compared tree. The markup is the
// production markup of that tree: `variant` picks the shimmer form (pre-0335 `epitaxy-text-shine`
// class vs `ShimmerText`). Beacon and SparkSpinner keep the same markup across trees.
export function probeSource(variant) {
  const shimmer =
    variant === 'base'
      ? `<span className="epitaxy-text-shine text-[13px]">{TEXT}</span>`
      : `<ShimmerText active className="text-[13px]">{TEXT}</ShimmerText>`
  const importShimmer =
    variant === 'base' ? '' : `import { ShimmerText } from '@renderer/shared/ui/ShimmerText'\n`
  return `import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { SparkSpinner } from '@renderer/shared/ui/SparkSpinner'
${importShimmer}import appCss from '@renderer/styles/app.css?inline'

const style = document.createElement('style')
style.textContent = appCss + '\\nhtml, body { margin: 0; background: var(--color-bg); }'
document.head.append(style)
const TEXT = 'Reading src/renderer/src/features/chat/components/transcript/TranscriptView.tsx'
const box = (top: number, children: React.ReactNode, look: string, w = 600, h = 28) => (
  <div data-look={look} className="bg-bg text-ink" style={{ position: 'absolute', left: 20, top, width: w, height: h, display: 'flex', alignItems: 'center', justifyContent: look.startsWith('shimmer') ? 'flex-start' : 'center' }}>{children}</div>
)
flushSync(() =>
  createRoot(document.getElementById('root')!).render(
    <>
      {box(20, ${shimmer}, 'shimmer')}
      {box(60, <span className="text-[13px] text-ink3">{TEXT}</span>, 'shimmer-static')}
      {box(220, <span className="text-[13px] text-ink2">{TEXT}</span>, 'shimmer-ink2')}
      {box(100, <span className="flex h-2 w-2 rounded-full bg-current ring-4 ring-current/15 animate-status-beacon text-warn" />, 'beacon', 40, 40)}
      {box(160, <span className="text-ink"><SparkSpinner /></span>, 'spark', 40, 40)}
    </>
  )
)
Object.assign(window, {
  __freeze(t: number) {
    for (const a of document.getAnimations()) {
      a.pause()
      a.currentTime = t
    }
  },
  __animations() {
    return document.getAnimations().map((a) => (a as CSSAnimation).animationName + '@' + ((a.effect as KeyframeEffect)?.target as HTMLElement | null)?.tagName)
  },
  // AC6″: the beacon pulse's computed style at the frozen time.
  __pulse() {
    const dot = document.querySelector('[data-look="beacon"] > span')!
    const after = getComputedStyle(dot, '::after')
    return { transform: after.transform, opacity: after.opacity }
  },
  __rects() {
    return Object.fromEntries([...document.querySelectorAll<HTMLElement>('[data-look]')].map((el) => {
      const r = el.getBoundingClientRect()
      return [el.dataset.look, { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) }]
    }))
  }
})
`
}
