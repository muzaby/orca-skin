// 0335 D-023 — expected-main registry for `check-scroll-surfaces.mjs`.
//
// A finding that needs the main thread by nature goes here with its reason. Each entry is
// `{ surface, kind, match, reason }`: `kind` is K1~K5, `match` a substring of the finding's
// owner/detail. Unlisted main-thread findings are violations (fail-closed); an entry that
// matches nothing in a run is stale and also a violation.
// Row mounts (D-014 · virtualization) and hover changes (D-022) are attributed automatically
// from the probe's markers and are not listed here.
export const EXPECTED_MAIN = [
  {
    surface: 'chatTile-*',
    kind: 'K1',
    match: 'cursor-col-resize {touch-action:none}',
    reason:
      '오른쪽 패널 폭 조절 손잡이(7px) — 포인터 끌기에 touch-action:none 이 필요해 TouchEventHandler 영역이 된다. 스크롤 내용이 아니다'
  }
]

/** Surfaces not mounted by the probe (plan §25 선언 경계) — all mounted since r1.2 (2). */
export const NOT_COVERED = []
