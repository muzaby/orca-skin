import json
M="./node_modules/.bin/vitest run src/main/adapters/claude/adapter.native-plugins.test.ts src/main/adapters/claude/input-resources.test.ts src/main/adapters/claude/mcp-exclusion.test.ts src/main/adapters/opencode/v1/adapter.test.ts src/main/adapters/opencode/v1/mcp-connection.test.ts src/main/adapters/opencode/v1/mcp-exclusion.test.ts src/main/app/harnesses/opencode/mcp-reconcile.test.ts"
R="./node_modules/.bin/vitest run src/renderer/src/app/hooks/useChatRouteSync.test.ts src/renderer/src/app/router.draft.test.ts src/renderer/src/features/chat/reducer/chatReducer.draftLock.test.ts src/renderer/src/pages/NewChatLandingPage.failure.test.ts src/renderer/src/features/chat/store"
IR="src/main/adapters/claude/input-resources.ts"
AD="src/main/adapters/claude/adapter.ts"
EX="src/main/adapters/claude/mcp-exclusion.ts"
MC="src/main/adapters/opencode/v1/mcp-control.ts"
CH="src/main/adapters/opencode/v1/channel.ts"
OX="src/main/adapters/opencode/v1/mcp-exclusion.ts"
RS="src/renderer/src/app/hooks/useChatRouteSync.ts"
CS="src/renderer/src/features/chat/store/chatStore.ts"
rows=[
# EP-1 Claude
("E1-1",IR,"      if (error instanceof UnregisteredClaudeMcpError) result.unregistered.push(target.name)\n","",M),
("E1-1b",IR,"      result.excluded.push(target.name)\n    }\n  }\n  return result","    }\n  }\n  return result",M),
("E1-1t",IR,"    } catch (error) {\n      signal.throwIfAborted()\n      if (error instanceof Unreg","    } catch (error) {\n      throw error\n      if (error instanceof Unreg",M),
("E1-2",IR,"          throw new Error(`Claude MCP 초기 연결 대기 시간이 초과됐습니다: ${target.name}`)","          return",M),
("E1-3",IR,"      if (!server) throw new Error(`Claude MCP 출처가 변경됐습니다: ${target.name}`)","      if (!server) return",M),
("E1-4",IR,"      if (actual !== 'pending' || Date.now() >= deadline)\n        throw new Error(","      if (actual !== 'pending' || Date.now() >= deadline)\n        return void (",M),
("E1-6",IR,"    result.excluded.push(...targets.map((target) => target.name))\n    return result","    return result",M),
("E1-6t",IR,"  } catch {\n    signal.throwIfAborted()\n    result.excluded.push","  } catch (e) {\n    throw e\n    result.excluded.push",M),
("E1-7a",AD,"            result.unregistered.length &&\n","",M),
("E1-7b",AD,"            return { kind: 'restartBeforeAccept' }\n          admissionSignal.throwIfAborted()","            void 0\n          admissionSignal.throwIfAborted()",M),
("E1-7c",AD,"          excluded = result.excluded\n","",M),
("E1-7d",AD,"            result = { excluded: next.targets.map((target) => target.name), unregistered: [] }","            result = { excluded: [], unregistered: [] }",M),
# EP-3
("E3-1",AD,",\n              makeMcpExclusionHook(() => excludedMcp)","",M),
("E3-1b",AD,"        excludedMcp = new Set(excluded)\n","        excludedMcp = new Set([...excludedMcp, ...excluded])\n",M),
("E3-2a",EX,"      toolName.startsWith(`mcp__${server}__`) ||\n","",M),
("E3-2b",EX,"||\n      toolName.startsWith(`mcp__${normalizeServer(server)}__`)","",M),
("E3-2c",EX,"  if (!toolName.startsWith('mcp__')) return undefined\n","",M),
("E3-2d",EX,"        permissionDecision: 'deny',","        permissionDecision: 'ask',",M),
("E3-2e",EX,"    if (i.hook_event_name !== 'PreToolUse') return {}\n","",M),
("E3-3a",CH,"          const reply = excludedTool\n            ? client","          const reply = false\n            ? client",M),
("E3-3b",CH,"directory: req.cwd, reply: 'reject' }","directory: req.cwd, reply: 'once' }",M),
("E3-3c",CH,"      excludedMcp = new Set(excluded)\n","",M),
("E3-3d",CH,"              connection?.mcpControl?.knownServers() ?? []","              []",M),
("E3-4a",OX,"if (permission.startsWith(prefix) && prefix.length > length)","if (permission.startsWith(prefix))",M),
("E3-4b",OX,"  const prefix = `${sanitize(server)}_`","  const prefix = `${server}_`",M),
("E3-4c",OX,"  const owner = openCodeMcpServerOf(permission, new Set([...known, ...excluded]))","  const owner = openCodeMcpServerOf(permission, excluded)",M),
("E3-4d",OX,"  if (!excluded.size) return false\n","",M),
# EP-2 OpenCode
("E2-1",MC,"            } catch {\n              combined.throwIfAborted()\n              unconfirmed = true","            } catch {\n              combined.throwIfAborted()",M),
("E2-2",MC,"? needed(id) && !this.unregistered.has(id) && (unconfirmed || !this.connected(id))","? needed(id) && !this.unregistered.has(id) && unconfirmed",M),
("E2-2b",MC,"? needed(id) && !this.unregistered.has(id) && (unconfirmed || !this.connected(id))","? !this.unregistered.has(id) && (unconfirmed || !this.connected(id))",M),
("E2-3a",MC,"              if (error instanceof McpRemovalError) applyFailed = true\n              else unconfirmed = true","              applyFailed = true",M),
("E2-3b",MC,"              if (error instanceof McpRemovalError) applyFailed = true\n              else unconfirmed = true","              unconfirmed = true",M),
("E2-3t",MC,"              // `removalFailed` stays set, so the next submission retries the same selection.\n              combined.throwIfAborted()","              throw error",M),
("E2-4",MC,": !this.unregistered.has(id) &&\n                  (unconfirmed || (this.actual.get(id)?.status ?? 'disabled') !== 'disabled')",": false",M),
("E2-4b",MC,"            throw new McpRemovalError(","            throw new McpAdmissionError(",M),
("E2-5",MC,"          if (!unconfirmed && !applyFailed) {","          if (true) {",M),
# EP-5 / EP-6 renderer
("E5-1","src/renderer/src/pages/NewChatLandingPage.tsx"," && !s.inflight && !s.sendCount"," && !s.inflight",R),
("E5-2",RS,"        cur.messages.length > 0 ||\n        !!cur.sendCount","        cur.messages.length > 0",R),
("E6-1","src/renderer/src/app/router.tsx","      <Route path=\"/new/:draftKey\" element={<NewChatLandingPage />} />\n","",R),
("E6-2a",RS,"      if (entered && !chatActions.activateDraft(urlDraftKey)) navigate('/new', { replace: true })","      if (entered) chatActions.activateDraft(urlDraftKey)",R),
("E6-2b",RS,"      if (entered && !chatActions.activateDraft(urlDraftKey)) navigate('/new', { replace: true })","      if (entered) navigate('/new', { replace: true })",R),
("E6-3",RS,"    navigate(`/new/${failedDraftKey}`, { replace: true })","    void 0",R),
("E6-3b",RS,"    if (!onNew || failedDraftKey == null) return","    if (failedDraftKey == null) return",R),
("E6-4",RS,"      urlDraftKey != null ||\n","",R),
("E6-5",CS,"      activeKey.startsWith('draft:') && getState().sessions[activeKey]?.clientKey === activeKey\n        ? activeKey","      false\n        ? activeKey",R),
("E6-6a",CS,"  if (!e || !key.startsWith('draft:') || e.session.sessionId != null || isContinuityDraft(e))","  if (!e)",R),
("E6-6b",CS,"  if (s.activeKey !== key) setState({ activeKey: key })\n","",R),
("E6-7",CS,"      if (!evSessionId || pendingFallback || getState().sessions[key]?.session.sessionId == null)","      if (!evSessionId || pendingFallback)",R),
("E6-8",CS,"  return session.sessionId == null && !session.inflight && session.sendCount > 0","  return session.sessionId == null && session.sendCount > 0",R),
("E6-9",CS,"  if (!s.activeKey.startsWith('draft:') || !e || isContinuityDraft(e)) return null","  if (!s.activeKey.startsWith('draft:') || !e) return null",R),
]
with open("sweep.jsonl","w") as f:
  for i,fi,o,n,orc in rows:
    f.write(json.dumps({"id":i,"file":fi,"old":o,"new":n,"oracle":orc,"expect":"red"},ensure_ascii=False)+"\n")
print(len(rows))
