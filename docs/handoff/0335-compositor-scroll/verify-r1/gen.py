import json
U="./node_modules/.bin/vitest run src/renderer/src/shared/ui/paging src/renderer/src/shared/ui/virtual src/renderer/src/features/sessions/components"
P="src/renderer/src/shared/ui/paging/pagedRows.ts"
H="src/renderer/src/shared/ui/paging/usePagedRows.ts"
L="src/renderer/src/shared/ui/paging/usePagedList.ts"
E="src/renderer/src/shared/ui/paging/PageEdge.tsx"
rows=[
("P01",P,"  if (edge === 'loading' || edge === 'end') return null","  if (edge === 'end') return null"),
("P02",P,"  if (edge === 'loading' || edge === 'end') return null","  if (edge === 'loading') return null"),
("P03",P,"  const cursor = direction === 'after' ? state.end : state.start","  const cursor = state.end"),
("P04",P,"  const count = direction === 'after' ? pageSize : Math.min(pageSize, state.start)","  const count = pageSize"),
("P05",P,"  if (generation !== state.generation) return state\n  if (request.direction","  if (request.direction"),
("P06",P,"    const done = received < request.count || (total !== undefined && end >= total)","    const done = total !== undefined && end >= total"),
("P07",P,"    const done = received < request.count || (total !== undefined && end >= total)","    const done = received < request.count"),
("P08",P,"  const done = start <= 0 || received < request.count","  const done = received < request.count"),
("P09",P,"  const done = start <= 0 || received < request.count","  const done = start <= 0"),
("P10",P,"  if (generation !== state.generation) return state\n  return { ...state, edges: { ...state.edges, [direction]: 'error' } }","  return { ...state, edges: { ...state.edges, [direction]: 'error' } }"),
("P11",P,"    edges: { before: cursor <= 0 ? 'end' : 'ready', after: 'ready' },","    edges: { before: 'ready', after: 'ready' },"),
("P12",P,"  initialPaged(cursor, state.generation + 1)","  initialPaged(cursor, state.generation)"),
("R01",H,"    setState((s) => resetPaged(s, initialCursor))\n    setFetched([])","    setState((s) => resetPaged(s, initialCursor))"),
("R02",H,"    setState((s) => resetPaged(s, initialCursor))\n","\n"),
("R03",H,"            state.end >= length ? 'end' : state.edges.after === 'end' ? 'ready' : state.edges.after","            state.edges.after"),
("R04",H,"            state.end >= length ? 'end' : state.edges.after === 'end' ? 'ready' : state.edges.after","            state.end >= length ? 'end' : state.edges.after"),
("R05",H,"          if (live.current.state.generation !== generation) return\n","\n"),
("R06",H,"(direction === 'after' ? [...prior, ...rows] : [...rows, ...prior])","[...prior, ...rows]"),
("R07",H,"        () => setState((s) => failLoad(s, generation, direction))","        () => undefined"),
("R08",H,"    if (source.kind === 'async' && state.start === state.end && state.edges.after === 'ready')\n      request('after')","    void 0"),
("R09",H,"    () => (items ? items.slice(state.start, Math.min(state.end, items.length)) : fetched),","    () => (items ? items.slice(state.start, state.end + 1) : fetched),"),
("R10",H,"  return settleLoad(begun.state, 0, begun.request, Math.min(pageSize, length - cursor), length)","  return settleLoad(begun.state, 0, begun.request, pageSize, length)"),
("R11",H,"        src.kind === 'array' && direction === 'after' && now.end < src.items.length","        false"),
("L01",L,"  const edge: PageEdgeState = rendered < paged.rows.length ? 'loading' : paged.edges.after","  const edge: PageEdgeState = paged.edges.after"),
("L02",L,"        if (visible.current && shown.current === 'ready') request('after')","        if (visible.current) request('after')"),
("L03",L,"    if (edge === 'ready' && visible.current) request('after')","    void 0"),
("L04",L,"export const LIST_PAGE_ROWS = 500","export const LIST_PAGE_ROWS = 400"),
("L05",L,"      sentinel(node)\n","\n"),
("E01",E,"  if (state === 'end') return null\n",""),
("E02",E,"      {state === 'loading' && <ArcSpinner />}","      {null}"),
("E03",E,"          onClick={onRetry}","          onClick={() => undefined}"),
]
with open("sweep-paging.jsonl","w") as f:
  for i,fi,o,n in rows:
    f.write(json.dumps({"id":i,"file":fi,"old":o,"new":n,"oracle":U,"expect":"red"},ensure_ascii=False)+"\n")
print(len(rows))
