export const VIRTUAL_BODY_MIN_LINES = 400
export const VIRTUAL_BODY_MAX_HEIGHT_CLASS = 'max-h-[384px]'
export const VIRTUAL_OVERSCAN = 20
export const VIRTUAL_ROW_ESTIMATE_PX = 20

export const CATALOG_VIRTUALIZE_AFTER = 50

// 0335 D-014 · EP-16 ⑥: lists up to this many rows are rendered completely (first the visible
// part, the rest in idle time) so a finished list scrolls without mounting rows. Larger lists
// keep the virtual window. Fixed after the 0335 measurement; one SSOT.
export const PROGRESSIVE_ROWS_LIMIT = 2_000
export const PROGRESSIVE_INITIAL_ROWS = 30
// First idle chunk; later chunks are sized from the measured commit cost so that one chunk's
// render + commit + rendering step stays under PROGRESSIVE_CHUNK_BUDGET_MS (no 50ms long task).
export const PROGRESSIVE_CHUNK_ROWS = 10
export const PROGRESSIVE_CHUNK_BUDGET_MS = 12
export const PROGRESSIVE_CHUNK_MIN_ROWS = 5
export const PROGRESSIVE_CHUNK_MAX_ROWS = 100
