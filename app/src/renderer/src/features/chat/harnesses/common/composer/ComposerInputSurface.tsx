import type { ComposerAppearance } from '../../contracts'
import {
  forwardRef,
  useImperativeHandle,
  useRef,
  type ChangeEvent,
  type CompositionEvent,
  type KeyboardEvent
} from 'react'
import { ComposerDecorationLayer } from './ComposerDecorationLayer'
import type { DraftSnapshot } from './draftSnapshot'

interface ComposerInputSurfaceProps {
  appearance: Pick<ComposerAppearance, 'typography' | 'textarea'>
  snapshot: DraftSnapshot
  onTextChange: (text: string, selectionStart: number, selectionEnd: number) => void
  onSelectionChange: (selectionStart: number, selectionEnd: number) => void
  onCompositionChange: (
    composing: boolean,
    text: string,
    selectionStart: number,
    selectionEnd: number
  ) => void
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void
  knownSkillNames: ReadonlySet<string>
  validFilePaths: ReadonlySet<string>
  validPluginIds?: ReadonlySet<string>
  placeholder?: string
  ariaLabel?: string
}

export interface ComposerInputSurfaceHandle {
  focus(): void
  setSelectionRange(start: number, end: number): void
}

const EMPTY_PLUGIN_IDS = new Set<string>()

export const ComposerInputSurface = forwardRef<
  ComposerInputSurfaceHandle,
  ComposerInputSurfaceProps
>(function ComposerInputSurface(
  {
    appearance,
    snapshot,
    onTextChange,
    onSelectionChange,
    onCompositionChange,
    onKeyDown,
    knownSkillNames,
    validFilePaths,
    validPluginIds,
    placeholder,
    ariaLabel
  },
  ref
): React.JSX.Element {
  const typography = appearance.typography
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const decorationProjectionRef = useRef<HTMLDivElement>(null)

  useImperativeHandle(
    ref,
    () => ({
      focus: () => textareaRef.current?.focus(),
      setSelectionRange: (start, end) => textareaRef.current?.setSelectionRange(start, end)
    }),
    []
  )

  const selection = (target: HTMLTextAreaElement): void => {
    onSelectionChange(target.selectionStart, target.selectionEnd)
  }
  const change = (event: ChangeEvent<HTMLTextAreaElement>): void => {
    const target = event.currentTarget
    onTextChange(target.value, target.selectionStart, target.selectionEnd)
  }
  const composition = (event: CompositionEvent<HTMLTextAreaElement>, composing: boolean): void => {
    const target = event.currentTarget
    onCompositionChange(composing, target.value, target.selectionStart, target.selectionEnd)
  }
  return (
    <div className="relative [timeline-scope:--composer-y]">
      <ComposerDecorationLayer
        ref={decorationProjectionRef}
        snapshot={snapshot}
        knownSkillNames={knownSkillNames}
        validFilePaths={validFilePaths}
        validPluginIds={validPluginIds ?? EMPTY_PLUGIN_IDS}
        typographyClassName={typography}
      />
      <textarea
        ref={textareaRef}
        value={snapshot.text}
        onChange={change}
        onKeyDown={onKeyDown}
        onKeyUp={(event) => selection(event.currentTarget)}
        onMouseUp={(event) => selection(event.currentTarget)}
        onSelect={(event) => selection(event.currentTarget)}
        onCompositionStart={(event) => composition(event, true)}
        onCompositionEnd={(event) => composition(event, false)}
        placeholder={placeholder}
        rows={1}
        aria-label={ariaLabel}
        className={`${typography} relative ${appearance.textarea} resize-none overflow-y-auto border-0 bg-transparent outline-none [field-sizing:content] [scroll-timeline:--composer-y_y]`}
      />
    </div>
  )
})
