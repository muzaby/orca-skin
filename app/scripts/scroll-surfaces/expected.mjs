// 0335 D-023 — expected-main registry for `check-scroll-surfaces.mjs`.
//
// A finding that needs the main thread by nature goes here with its reason. Each entry is
// `{ surface, kind, match, reason }`: `kind` is K1~K5, `match` a substring of the finding's
// owner/detail. Unlisted main-thread findings are violations (fail-closed); an entry that
// matches nothing in a run is stale and also a violation.
// Row mounts (D-014 · virtualization) and hover changes (D-022) are attributed automatically
// from the probe's markers and are not listed here.
export const EXPECTED_MAIN = []

/** Surfaces not mounted by the probe (plan §25 선언 경계) — all mounted since r1.2 (2). */
export const NOT_COVERED = []
