// 0335 D-016 · EP-17 ⑥: the Nav shows at most this many recent conversations; the rest are on
// the "모든 대화" page (/sessions). Keeping the Nav short keeps its scroll on the compositor.
export const RECENT_NAV_LIMIT = 50

export function navRecent<T>(items: readonly T[]): { visible: readonly T[]; hasMore: boolean } {
  return { visible: items.slice(0, RECENT_NAV_LIMIT), hasMore: items.length > RECENT_NAV_LIMIT }
}
