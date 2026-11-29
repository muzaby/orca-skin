import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode
} from 'react'
import { Icon } from '../../../shared/ui/Icon'
import { searchApi } from '../../../shared/api/ipc'
import { useI18n } from '../../../shared/i18n'
import type { SearchHit } from '../../../../../shared/ipc'

interface SearchModalProps {
  open?: boolean
  onClose: () => void
  onCancelChoice?: () => void
  onChoose: (hit: SearchHit, keyboard: boolean) => Promise<boolean>
}

const DEBOUNCE_MS = 150
const LIMIT = 30

// 검색 모달은 퇴장 동안 내용을 유지하며 닫기와 함께 입력 및 미결 요청을 해제한다. 입력어는 150ms
// debounce 후 main 의 FTS5 IPC 로 전달. 인플라이트 request id 시퀀스 비교로 stale
// 응답을 폐기 — 빠르게 타이핑해도 마지막 응답만 반영.
export function SearchModal({
  open = true,
  onClose,
  onChoose,
  onCancelChoice
}: SearchModalProps): React.JSX.Element {
  const { tr } = useI18n()
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<SearchHit[] | null>(null)
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [positionFailed, setPositionFailed] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const reqSeqRef = useRef(0)
  const choice = useRef(0)

  // 검색어가 바뀌면 기존 선택을 비우고 최신 요청의 결과만 표시한다.
  useEffect(() => {
    const trimmed = query.trim()
    if (!open || trimmed === '') return
    const seq = ++reqSeqRef.current
    const handle = window.setTimeout(() => {
      void searchApi.messages(trimmed, LIMIT).then((rows) => {
        if (seq !== reqSeqRef.current) return
        setHits(rows)
        setSelectedIdx(0)
      })
    }, DEBOUNCE_MS)
    return () => {
      ++reqSeqRef.current
      window.clearTimeout(handle)
    }
  }, [open, query])

  // 외부 클릭 + Escape 로 닫기. Popover 패턴과 동일.
  useEffect(() => {
    if (!open) return
    const onMouseDown = (e: MouseEvent): void => {
      const target = e.target as Node | null
      if (panelRef.current?.contains(target ?? null)) return
      onClose()
    }
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    const onWheel = (event: WheelEvent): void => {
      if (panelRef.current?.contains(event.target as Node)) return
      ++choice.current
      onCancelChoice?.()
    }
    document.addEventListener('wheel', onWheel, { capture: true, passive: true })
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKey)
    return () => {
      ++choice.current
      document.removeEventListener('wheel', onWheel, true)
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose, onCancelChoice])

  const goto = useCallback(
    (hit: SearchHit, keyboard = false): void => {
      const request = ++choice.current
      setPositionFailed(false)
      void onChoose(hit, keyboard).then((found) => {
        if (request !== choice.current) return
        if (found) onClose()
        else setPositionFailed(true)
      })
    },
    [onChoose, onClose]
  )

  const onInputKey = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (!hits || hits.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIdx((i) => Math.min(i + 1, hits.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIdx((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const hit = hits[selectedIdx]
      if (hit) goto(hit, true)
    }
  }

  const showResults = query.trim() !== ''

  return (
    // 모달은 #app-frame-modal 의 grid 셀 중앙에 자리. 폭/높이는 콘텐츠 측에서 결정.
    <div
      data-surface-presence={open ? 'open' : 'closing'}
      inert={!open}
      aria-hidden={!open}
      className="grid h-full w-full place-items-center p-6"
    >
      <div
        ref={panelRef}
        className="app-frame-search-modal flex max-h-[60vh] w-[640px] max-w-[92vw] flex-col overflow-hidden rounded-r6 border border-border bg-panel shadow-xl"
        data-context="modal"
        data-behavior="focus-trap"
      >
        {positionFailed && (
          <p role="status" className="px-6 pt-3 text-sm text-ink3">
            {tr('search.locationMissing')}
          </p>
        )}
        <div className="flex flex-shrink-0 items-center gap-2 pl-6 pr-2.5 pt-[1.1rem] pb-[0.9rem]">
          <Icon name="search" size={18} />
          <input
            ref={inputRef}
            id="search-modal-input"
            type="text"
            value={query}
            onChange={(e) => {
              reqSeqRef.current++
              ++choice.current
              onCancelChoice?.()
              setPositionFailed(false)
              setHits(null)
              setSelectedIdx(0)
              setQuery(e.target.value)
            }}
            onKeyDown={onInputKey}
            placeholder={tr('search.placeholder')}
            autoFocus
            aria-label={tr('search.inputAria')}
            aria-controls="search-modal-results"
            aria-activedescendant={
              showResults && hits && hits.length > 0 ? `search-hit-${selectedIdx}` : undefined
            }
            className="flex-1 border-0 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink3"
          />
          <button
            type="button"
            aria-label={tr('common.close')}
            onClick={onClose}
            className="grid h-6 w-6 cursor-pointer place-items-center rounded border-0 bg-transparent text-ink2 hover:bg-sidebar"
          >
            <Icon name="x" size={14} />
          </button>
        </div>
        <div className="h-px w-full bg-border" />
        <SearchResults
          hits={showResults ? hits : null}
          selectedIdx={selectedIdx}
          onSelect={setSelectedIdx}
          onChoose={goto}
        />
      </div>
    </div>
  )
}

interface SearchResultsProps {
  hits: SearchHit[] | null
  selectedIdx: number
  onSelect: (idx: number) => void
  onChoose: (hit: SearchHit) => void
}

function SearchResults({
  hits,
  selectedIdx,
  onSelect,
  onChoose
}: SearchResultsProps): React.JSX.Element {
  const { tr } = useI18n()
  if (hits === null) {
    return (
      <div className="px-3 py-6 text-center text-[12.5px] text-ink3">
        {tr('search.typeToSearch')}
      </div>
    )
  }
  if (hits.length === 0) {
    return (
      <div className="px-3 py-6 text-center text-[12.5px] text-ink3">{tr('search.noMatches')}</div>
    )
  }
  return (
    <div data-surface-entry="" className="overflow-y-auto scroll-surface p-2.5">
      <div id="search-modal-results" role="listbox">
        {hits.map((hit, idx) => (
          <button
            key={hit.messageId}
            id={`search-hit-${idx}`}
            role="option"
            aria-selected={idx === selectedIdx}
            type="button"
            onMouseEnter={() => onSelect(idx)}
            onClick={() => onChoose(hit)}
            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border-0 px-2 py-1.5 text-left ${
              idx === selectedIdx ? 'bg-bg' : 'bg-transparent hover:bg-bg'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <Icon name={hit.role === 'user' ? 'user' : 'chat'} size={16} />
              <span className="truncate text-[13px] text-ink">{renderSnippet(hit.snippet)}</span>
            </span>
            <span className="flex-none text-xs text-ink3">
              {(hit.sessionTitle ?? tr('search.noTitle')) + ' · ' + formatHitTime(hit.createdAt)}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

// SQLite snippet() 출력에서 `<mark>…</mark>` 만 강조로 변환. innerHTML 우회 — 임의의
// HTML 태그가 메시지 본문에 섞여 있어도 그대로 텍스트로 보여 XSS 방어.
function renderSnippet(snippet: string): ReactNode[] {
  const parts: ReactNode[] = []
  const re = /<mark>([\s\S]*?)<\/mark>/g
  let lastIdx = 0
  let m: RegExpExecArray | null
  let key = 0
  while ((m = re.exec(snippet)) !== null) {
    if (m.index > lastIdx) {
      parts.push(<Fragment key={key++}>{snippet.slice(lastIdx, m.index)}</Fragment>)
    }
    parts.push(
      <mark key={key++} className="bg-rust-soft text-rust">
        {m[1]}
      </mark>
    )
    lastIdx = re.lastIndex
  }
  if (lastIdx < snippet.length) {
    parts.push(<Fragment key={key++}>{snippet.slice(lastIdx)}</Fragment>)
  }
  return parts
}

function formatHitTime(ts: number): string {
  const d = new Date(ts)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
