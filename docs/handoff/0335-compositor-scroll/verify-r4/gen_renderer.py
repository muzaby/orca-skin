import json, re, subprocess
R = "src/renderer/src/"
V = "./node_modules/.bin/vitest run "
G = "node scripts/check-compositor-rules.mjs"
TV = V + R + "features/chat/components/transcript " + R + "features/chat/lib/transcript"
CHAT = V + R + "features/chat " + R + "shared/ui"
OC = V + R + "features/chat/harnesses/opencode/transcript"
CLT = V + R + "features/chat/harnesses/claude/transcript"
HK = V + R + "features/chat/hooks " + R + "features/chat/harnesses/common/rightpanel"
SET = V + R + "features/settings " + R + "shared/ui"
LIST = V + R + "features/sessions " + R + "features/projects " + R + "features/schedules " + R + "features/artifacts " + R + "features/skills " + R + "shared/ui/virtual " + R + "shared/ui/paging " + R + "pages " + R + "app " + R + "shared/i18n"
TVF = R + "features/chat/components/transcript/TranscriptViewport.tsx"
rows = []
def m(i, f, old, new, o, occ=None):
    d = {"id": i, "file": f if f.startswith("src/") or f.startswith("scripts/") else R + f, "old": old, "new": new, "oracle": o, "expect": "red"}
    if occ is not None: d["occ"] = occ
    rows.append(d)

# EP-1 (rule: passive true at every site; ① both history states)
m("EP1-1", TVF, "    el.addEventListener('wheel', wheelListener, { passive: true })", "    el.addEventListener('wheel', wheelListener, { passive: !historyEnabled })", G + " && " + TV)
m("EP1-1b", TVF, "    const wheelListener = historyEnabled ? onWheel : interrupt", "    const wheelListener = onWheel", TV)
m("EP1-2", TVF, "    el.addEventListener('touchstart', interrupt, { passive: true })", "    el.addEventListener('touchstart', interrupt, { passive: false })", G)
m("EP1-3", "features/sessions/components/SearchModal.tsx", "{ capture: true, passive: true })", "{ capture: true, passive: false })", G)
m("EP1-4", "features/chat/lib/transcript/viewport/searchReveal.ts", "capture: true, passive: true }", "capture: true, passive: false }", G)
m("EP1-5", "features/chat/hooks/useHistoryControls.ts", "{ capture: true, passive: true })", "{ capture: true })", G)
m("EP1-6", "features/chat/harnesses/claude/transcript/useScrollAnchor.ts", "    el.addEventListener('wheel', onWheel, { passive: true })", "    el.addEventListener('wheel', onWheel)", G)
m("EP1-7", "features/chat/harnesses/opencode/transcript/ScrollController.tsx", "    el.addEventListener('wheel', wheel, { passive: true })", "    el.addEventListener('wheel', wheel, { passive: false })", G)
# EP-2 (no preventDefault on wheel; pull state kept) + overscroll replacement
m("EP2-1", TVF, "          setPulling('before')\n          return", "          setPulling('before')\n          event.preventDefault()\n          return", TV)
m("EP2-1keep", TVF, "          gesture.consumePendingPull(event.timeStamp)\n          setPulling('before')", "          gesture.consumePendingPull(event.timeStamp)", TV)
m("EP2-2s", TVF, "      if (input !== 'consumedPull') cancel()", "      if (input === 'started') event.preventDefault()\n      if (input !== 'consumedPull') cancel()", TV)
m("EP2-2c", TVF, "      if (input !== 'consumedPull') cancel()", "      if (input === 'consumedPull') event.preventDefault()\n      if (input !== 'consumedPull') cancel()", TV)
m("EP2-osC", "features/chat/harnesses/claude/transcript/Timeline.tsx", " overscroll-y-contain", "", CHAT)
m("EP2-osO", "features/chat/harnesses/opencode/transcript/Timeline.tsx", " overscroll-y-contain", "", CHAT)
# EP-3
m("EP3-1", TVF, "    directDomUpdatesMode: 'position',\n", "", G + " && " + TV)
m("EP3-2", "features/chat/harnesses/common/composer/ComposerDecorationLayer.tsx", "pointer-events-none absolute inset-0", "pointer-events-none absolute inset-0 will-change-transform", G)
# EP-4 ①~⑤ shimmer sites, ShimmerText parts, ⑥ beacon, ⑦~⑪ spark tracks, ⑫⑬ keyframes
m("EP4-1", "features/chat/harnesses/claude/transcript/ToolCard.tsx", "            active={!neutral && !isError && !done}", "            active={false}", CHAT)
m("EP4-2", "features/chat/harnesses/claude/transcript/WorkToolTimeline.tsx", "<ShimmerText active={view.status === 'running'}", "<ShimmerText active={false}", CHAT)
m("EP4-3", "features/chat/harnesses/claude/transcript/ToolGroup.tsx", "<ShimmerText active={!!pending}", "<ShimmerText active={false}", CHAT)
m("EP4-4", "features/chat/harnesses/common/transcript/AgentTaskRow.tsx", "          active={!isBad && running}", "          active={false}", CHAT)
m("EP4-5", "shared/ui/Button.tsx", "<ShimmerText active={!!busy}>", "<ShimmerText active={false}>", CHAT)
m("EP4-copyCls", "shared/ui/ShimmerText.tsx", "<span className={`epitaxy-shine-copy absolute inset-y-0 ${className}`}>", "<span className=\"epitaxy-shine-copy absolute inset-y-0\">", CHAT)
m("EP4-aria", "shared/ui/ShimmerText.tsx", "        aria-hidden=\"true\"\n        className=\"epitaxy-shine-window", "        className=\"epitaxy-shine-window", CHAT)
m("EP4-6", "features/chat/harnesses/claude/composer/ConversationStatusLine.tsx", " ring-4 ring-current/15 animate-status-beacon", " animate-status-beacon", CHAT)
for k, mk in enumerate("abcde"):
    old = "{mark(SPARK_TRACK_CLASS.d," if mk == "d" else f"        SPARK_TRACK_CLASS.{mk},"
    new = "{mark(''," if mk == "d" else "        '',"
    m(f"EP4-spark{mk}", "shared/ui/SparkSpinner.tsx", old, new, CHAT)
m("EP4-12", "styles/app.css", "@keyframes epitaxy-shine-window {\n", "@keyframes epitaxy-shine-window {\n  50% { background-position: 0 0; }\n", G)
m("EP4-13", "styles/app.css", "@keyframes status-beacon {\n", "@keyframes status-beacon {\n  50% { box-shadow: 0 0 0 4px red; }\n", G)
# EP-5
m("EP5-1light", TVF, "        captureRestingAnchor(el, 'light')", "        captureRestingAnchor(el)", TV)
m("EP5-1end", TVF, "      if (!interruptedAnchorLayout.current && !isPinnedRef.current?.()) captureRestingAnchor(el)\n    }\n    const wheelListener", "    }\n    const wheelListener", TV)
m("EP5-2", TVF, "    root.addEventListener('scrollend', record, { passive: true })", "    root.addEventListener('scroll', record, { passive: true })", TV)
m("EP5-3scroll", "features/chat/harnesses/opencode/transcript/ScrollController.tsx", "    state.setTop(el.scrollTop)\n  }, [state])", "    state.setTop(el.scrollTop)\n    capture()\n  }, [state])", OC)
m("EP5-3end", "features/chat/harnesses/opencode/transcript/ScrollController.tsx", "      captureFrame.current = null\n      capture()\n    }", "      captureFrame.current = null\n    }", OC)
m("EP5-4", "features/chat/hooks/useDiffScrollCoordinator.ts", "      if (!scrolling) capture()", "      capture()", HK)
m("EP5-4flag", "features/chat/hooks/useDiffScrollCoordinator.ts", "      scrolling = true\n", "", HK)
m("EP5-4end", "features/chat/hooks/useDiffScrollCoordinator.ts", "      scrolling = false\n      capture()", "      scrolling = false", HK)
m("EP5-5", "features/chat/hooks/usePlanCommentGeometry.ts", "    window.addEventListener('resize', schedule)\n    scheduleRef", "    window.addEventListener('resize', schedule)\n    window.addEventListener('scroll', schedule, true)\n    scheduleRef", HK)
m("EP5-6", "features/chat/harnesses/common/rightpanel/PlanCommentPopover.tsx", "    const scroller = panel.closest('[data-plan-task-overview]') ?? panel.offsetParent", "    const scroller = window", HK)
m("EP5-6b", "features/chat/harnesses/common/rightpanel/PlanCommentPopover.tsx", "    scroller?.addEventListener('scroll', schedule, { passive: true })", "    void scroller", HK)
# EP-6
m("EP6-1", TVF, "    const onWheel = (event: WheelEvent): void => {\n      if (event.deltaY < 0) {", "    const onWheel = (event: WheelEvent): void => {\n      nestedScrollConsumes(event.target, el, event.deltaY)\n      if (event.deltaY < 0) {", TV)
m("EP6-2a", TVF, "      if (!atEdge || nestedScrollConsumes(target, el, delta) || !controls.request(direction))", "      if (nestedScrollConsumes(target, el, delta) || !atEdge || !controls.request(direction))", TV)
m("EP6-2b", TVF, "        if (el.scrollTop > head && !atEdge) return false\n", "", TV)
m("EP6-3", "features/chat/harnesses/opencode/transcript/ScrollController.tsx", "      if (unpinning && nestedScrollConsumes(event.target, el, event.deltaY)) return", "      if (nestedScrollConsumes(event.target, el, event.deltaY) && unpinning) return", OC)
# ΔV4 precise anchors kept at search entry · pull start · batch measure
m("DV4-search", TVF, "      anchorController.cancelAnchor()\n      captureRestingAnchor(root)", "      anchorController.cancelAnchor()\n      captureRestingAnchor(root, 'light')", TV)
m("DV4-608", TVF, "        if (el && !isPinnedRef.current?.()) captureRestingAnchor(el)", "        if (el && !isPinnedRef.current?.()) captureRestingAnchor(el, 'light')", TV)
# EP-9
m("EP9-minh", "shared/ui/Rail.tsx", "<nav className=\"flex min-h-0 ", "<nav className=\"flex ", SET)
m("EP9-ovf", "shared/ui/Rail.tsx", "flex-col gap-g2 overflow-y-auto border-r", "flex-col gap-g2 border-r", SET)
# EP-16 branches (≤ limits) + consumers + listMode
m("EP16-1a", "features/sessions/components/SidebarRows.tsx", "  if (props.items.length <= CATALOG_VIRTUALIZE_AFTER) return", "  if (props.items.length < CATALOG_VIRTUALIZE_AFTER) return", LIST)
m("EP16-1b", "features/sessions/components/SidebarRows.tsx", "  if (props.items.length <= PROGRESSIVE_ROWS_LIMIT) return", "  if (props.items.length < PROGRESSIVE_ROWS_LIMIT) return", LIST)
m("EP16-1c", "features/sessions/components/SidebarRows.tsx", "  if (props.items.length <= PROGRESSIVE_ROWS_LIMIT) return <SidebarProgressive {...props} />\n", "", LIST)
m("EP16-2", "features/projects/components/ProjectsScreen.tsx", "visible.length > CATALOG_VIRTUALIZE_AFTER ?", "visible.length >= CATALOG_VIRTUALIZE_AFTER ?", LIST)
m("EP16-3", "features/schedules/components/SchedulesScreen.tsx", "visible.length > CATALOG_VIRTUALIZE_AFTER ?", "visible.length >= CATALOG_VIRTUALIZE_AFTER ?", LIST)
m("EP16-4", "features/artifacts/components/ArtifactsView.tsx", "visible.length > CATALOG_VIRTUALIZE_AFTER ?", "visible.length >= CATALOG_VIRTUALIZE_AFTER ?", LIST)
m("EP16-5", "features/skills/components/customize/SkillCatalogList.tsx", "  if (owner && rows.length > CATALOG_VIRTUALIZE_AFTER)", "  if (owner && rows.length >= CATALOG_VIRTUALIZE_AFTER)", LIST)
m("EP16-6", "shared/ui/virtual/limits.ts", "export const PROGRESSIVE_ROWS_LIMIT = 2_000", "export const PROGRESSIVE_ROWS_LIMIT = 1_999", LIST)
m("EP16-6c", "shared/ui/virtual/VirtualCatalogList.tsx", "  if (props.items.length <= PROGRESSIVE_ROWS_LIMIT) return", "  if (props.items.length < PROGRESSIVE_ROWS_LIMIT) return", LIST)
m("EP16-7", "features/sessions/components/AllSessionsView.tsx", "visible.length > CATALOG_VIRTUALIZE_AFTER ?", "visible.length >= CATALOG_VIRTUALIZE_AFTER ?", LIST)
m("EP16-mode", "shared/ui/virtual/progressiveRows.ts", "  return count <= PROGRESSIVE_ROWS_LIMIT ? 'progressive' : 'virtual'", "  return count < PROGRESSIVE_ROWS_LIMIT ? 'progressive' : 'virtual'", LIST)
# EP-17
m("EP17-1", "features/sessions/lib/recentNavLimit.ts", "  return items.slice(0, RECENT_NAV_LIMIT)", "  return items", LIST)
m("EP17-6", "features/sessions/lib/recentNavLimit.ts", "export const RECENT_NAV_LIMIT = 50", "export const RECENT_NAV_LIMIT = 51", LIST)
m("EP17-1use", "features/sessions/components/SessionList.tsx", "  const recent = navRecent(sessions)", "  const recent = sessions", LIST)
m("EP17-2", "features/sessions/components/SessionList.tsx", "      {onShowAll && (", "      {false && onShowAll && (", LIST)
m("EP17-2wire", "app/hooks/useSidebarSlots.tsx", "        onShowAll={() => navigate('/sessions')}", "        onShowAll={() => navigate('/projects')}", LIST)
m("EP17-3", "app/router.tsx", "      <Route path=\"/sessions\" element={<SessionsPage />} />\n", "", LIST)
m("EP17-5", "shared/i18n/resources/ko.ts", "    recentsMore: '더 보기',", "    recentsMore: '전체',", LIST)
# ΔV2 D-019 store membership
m("DV2-gc", "features/sessions/store/sessionsStore.ts", "      for (const id of state.allIds ?? []) if (merged[id]) retainedIds.add(id)\n", "", LIST)
m("DV2-del", "features/sessions/store/sessionsStore.ts", "      allIds: state.allIds?.includes(sessionId)", "      allIds: false", LIST)

# EP-15 — every overflow site: drop its opaque background token (oracle R7 gate)
TOK = re.compile(r"(?<![\w/-])(?:\[&_pre\]:)?(?:scroll-surface(?:-tint)?|bg-(?:bg|bg2|panel|sidebar|oc-surface|oc-layer-1|oc-layer-2|oc-composer|t1|t2|t3|surface-primary-elevated|toast-bg))(?![\w/-])")
out = subprocess.run(["rg", "-n", r"overflow(-[xy])?-(auto|scroll)", "src/renderer", "-g", "!*.test.*", "-g", "!*.testfixture.*"], capture_output=True, text=True, cwd="/home/user/orca-skin/app").stdout
for line in out.splitlines():
    f, n, text = line.split(":", 2)
    t = TOK.search(text)
    sid = f"EP15-{f.split('/')[-1].split('.')[0]}:{n}"
    if not t:
        rows.append({"id": sid, "skip": "no token on line", "file": f})
        continue
    src = open("/home/user/orca-skin/app/" + f).read()
    occ = src.count(text)
    new = text[:t.start()] + text[t.end():]
    d = {"id": sid, "file": f, "old": text, "new": new, "oracle": G, "expect": "red"}
    if occ > 1:
        lines = src.split("\n"); idx = int(n) - 1
        d["occ"] = sum(1 for l in lines[:idx] if l == text)
    rows.append(d)
for r in rows: print(json.dumps(r, ensure_ascii=False))
