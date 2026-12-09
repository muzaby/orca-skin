import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent
} from 'react'
import { Button } from '../../../../../shared/ui/Button'
import { quoteSnippet } from '../../../lib/planComments'
import { useI18n } from '../../../../../shared/i18n'

export interface PopoverAnchorPoint {
  x: number
  top: number
  bottom: number
  containerWidth: number
}

interface PlanCommentPopoverProps {
  anchor: PopoverAnchorPoint
  quote: string
  mode: 'create' | 'edit'
  initialBody?: string
  onSave: (body: string) => void
  onDelete?: () => void
  onClose: () => void
}

const GAP = 8
const EDGE_MARGIN = 8
const PANEL_WIDTH = 560

function clamp(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max)
}

// 계획 본문(contentRef) 내부 absolute 팝오버. 하이라이트와 같은 상대좌표계를 사용해 right panel/
// viewport 좌표계와 분리한다. 기본은 선택 영역 bottom 아래, 뷰포트를 넘으면 선택 영역 위로 flip.
export function PlanCommentPopover({
  anchor,
  quote,
  mode,
  initialBody = '',
  onSave,
  onDelete,
  onClose
}: PlanCommentPopoverProps): React.JSX.Element {
  const { tr } = useI18n()
  const panelRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [body, setBody] = useState(initialBody)
  const [placeAbove, setPlaceAbove] = useState(false)

  const canSave = body.trim() !== ''

  useLayoutEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    let frame: number | undefined
    const place = (): void => {
      frame = undefined
      const origin = panel.offsetParent?.getBoundingClientRect()
      if (!origin) return
      const bottom = origin.top + anchor.bottom + GAP + panel.offsetHeight
      const spaceAbove = origin.top + anchor.top - GAP
      setPlaceAbove(bottom > window.innerHeight - EDGE_MARGIN && spaceAbove >= panel.offsetHeight)
    }
    const schedule = (): void => {
      frame ??= requestAnimationFrame(place)
    }
    const observer = new ResizeObserver(schedule)
    observer.observe(panel)
    // 0335 EP-5 ⑥: only the popover's own scroller moves its anchor.
    const scroller = panel.closest('[data-plan-task-overview]') ?? panel.offsetParent
    scroller?.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    schedule()
    return () => {
      observer.disconnect()
      scroller?.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (frame !== undefined) cancelAnimationFrame(frame)
    }
  }, [anchor])

  useEffect(() => {
    const focusId = requestAnimationFrame(() => textareaRef.current?.focus())
    const onDocMouseDown = (e: MouseEvent): void => {
      const target = e.target as Node | null
      if (panelRef.current?.contains(target ?? null)) return
      onClose()
    }
    const onDocKeyDown = (e: globalThis.KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('mousedown', onDocMouseDown)
    document.addEventListener('keydown', onDocKeyDown)
    return () => {
      cancelAnimationFrame(focusId)
      document.removeEventListener('mousedown', onDocMouseDown)
      document.removeEventListener('keydown', onDocKeyDown)
    }
  }, [onClose])

  const submit = (): void => {
    if (canSave) onSave(body.trim())
  }

  const onTextareaKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
  }

  const panelW = Math.min(PANEL_WIDTH, Math.max(0, anchor.containerWidth - EDGE_MARGIN * 2))
  const left = clamp(
    anchor.x - panelW / 2,
    EDGE_MARGIN,
    Math.max(EDGE_MARGIN, anchor.containerWidth - panelW - EDGE_MARGIN)
  )
  const style: CSSProperties = placeAbove
    ? { left, top: anchor.top - GAP, width: panelW, transform: 'translateY(-100%)' }
    : { left, top: anchor.bottom + GAP, width: panelW }

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={tr(
        mode === 'create' ? 'chat.rightpanel.commentCreateAria' : 'chat.rightpanel.commentEditAria',
        { quote: quoteSnippet(quote, 120) }
      )}
      className="absolute z-50 overflow-hidden rounded-r6 border border-border bg-panel shadow-[0_8px_24px_rgba(0,0,0,.16)]"
      style={style}
      data-context="floating"
      data-behavior="dismissible"
    >
      <textarea
        ref={textareaRef}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={onTextareaKeyDown}
        rows={1}
        placeholder={tr('chat.rightpanel.commentPlaceholder')}
        aria-label={tr('chat.rightpanel.commentInputAria')}
        className="block max-h-48 min-h-12 w-full [field-sizing:content] resize-none overflow-y-auto border-0 bg-panel px-3 py-2.5 text-footnote text-t9 outline-none ring-0 placeholder:text-t6 focus:ring-0"
      />
      <div className="flex items-center justify-between border-t border-border px-3 py-2">
        {mode === 'edit' && onDelete ? (
          <Button size="small" leadingIcon="trash" onClick={onDelete}>
            {tr('common.delete')}
          </Button>
        ) : (
          <span />
        )}
        <Button variant="primary" size="small" onClick={submit} disabled={!canSave} kbd="↩">
          {tr('chat.rightpanel.commentSubmit')}
        </Button>
      </div>
    </div>
  )
}
