// 0335 D-023 — expected-main registry for `check-scroll-surfaces.mjs`.
//
// A finding that needs the main thread by nature goes here with its reason. Each entry is
// `{ surface, kind, match, reason }`: `kind` is K1~K5, `match` a substring of the finding's
// owner/detail. Unlisted main-thread findings are violations (fail-closed); an entry that
// matches nothing in a run is stale and also a violation.
// Row mounts (D-014 · virtualization) and hover changes (D-022) are attributed automatically
// from the probe's markers and are not listed here.
export const EXPECTED_MAIN = []

/** Surfaces this round does not mount (plan §25 선언 경계). */
export const NOT_COVERED = [
  { surface: 'S6 code (VirtualCodeView)', reason: '코드 색인 워커 픽스처가 필요하다' },
  { surface: 'S7 markdown (VirtualMarkdownView)', reason: 'Markdown 워커 픽스처가 필요하다' },
  { surface: 'S8 Git diff', reason: 'git 스냅샷 IPC 픽스처가 필요하다' },
  { surface: 'S9 composer', reason: '채팅 세션·IME 픽스처가 필요하다' },
  { surface: 'S10 plan panel', reason: '계획 댓글 IPC 픽스처가 필요하다' },
  { surface: 'S11 settings', reason: '설정·공급자 IPC 픽스처가 필요하다' }
]
