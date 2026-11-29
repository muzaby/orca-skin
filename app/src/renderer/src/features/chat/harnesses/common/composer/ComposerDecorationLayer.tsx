import { forwardRef, useDeferredValue, useMemo } from 'react'
import { tokenizeComposerDecoration } from './composerDecoration'
import type { DraftSnapshot } from './draftSnapshot'

const EMPTY_PLUGIN_IDS = new Set<string>()

interface ComposerDecorationLayerProps {
  snapshot: DraftSnapshot
  knownSkillNames: ReadonlySet<string>
  validFilePaths: ReadonlySet<string>
  validPluginIds?: ReadonlySet<string>
  typographyClassName: string
}

// 파생 장식은 native textarea 아래에 배경만 그린다. 실제 glyph와 caret은 textarea가
// 소유하므로 장식 계산이 늦거나 실패해도 입력 피드백은 지연되지 않는다.
export const ComposerDecorationLayer = forwardRef<HTMLDivElement, ComposerDecorationLayerProps>(
  function ComposerDecorationLayer(
    {
      snapshot,
      knownSkillNames,
      validFilePaths,
      validPluginIds = EMPTY_PLUGIN_IDS,
      typographyClassName
    },
    ref
  ): React.JSX.Element {
    const deferredSnapshot = useDeferredValue(snapshot)
    // native textarea가 glyph를 소유하므로 stale 파생값은 글자를 겹치지 않고 배경만 잠깐
    // 뒤따른다. revision이나 IME composition마다 layer를 숨기면 chip이 사라지므로 마지막으로
    // 완료된 장식을 유지하고 deferred 결과가 준비되면 원자적으로 교체한다.
    const segments = useMemo(
      () =>
        tokenizeComposerDecoration(
          deferredSnapshot.text,
          knownSkillNames,
          validFilePaths,
          validPluginIds
        ),
      [deferredSnapshot.text, knownSkillNames, validFilePaths, validPluginIds]
    )

    // viewport는 textarea와 같은 wrap width/gutter를 유지하고 clip만 담당한다. scroll offset은
    // textarea의 scroll timeline(`--composer-y`)이 합성기에서 projection에 투영한다 — JS·강제 레이어 없음
    // (0335 EP-3 ③). 이동 범위 = 컨테이너 높이(100cqh) − projection 높이 = −(scrollHeight − clientHeight).
    return (
      <div
        aria-hidden
        data-composer-decoration-viewport
        className={`${typographyClassName} pointer-events-none absolute inset-0 max-h-56 min-h-9 overflow-hidden text-transparent [container-type:size]`}
      >
        <div
          ref={ref}
          data-composer-decoration-projection
          className="[animation:composer-scroll-projection_linear_both] [animation-timeline:--composer-y]"
        >
          {segments.map((segment, index) =>
            segment.kind === 'chip' ? (
              <span
                key={index}
                className={
                  segment.chip === 'skill'
                    ? 'rounded bg-blue-500/15 text-transparent'
                    : 'rounded bg-emerald-500/15 text-transparent'
                }
              >
                {segment.text}
              </span>
            ) : (
              <span key={index}>{segment.text}</span>
            )
          )}
          {deferredSnapshot.text.endsWith('\n') ? '\u200b' : ''}
        </div>
      </div>
    )
  }
)
