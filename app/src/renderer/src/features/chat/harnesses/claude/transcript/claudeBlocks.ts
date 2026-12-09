import {
  deferredBlock,
  splitDeferred,
  type DeferredBlock
} from '../../../lib/transcript/deferredBody'
import type { MarkdownSourcePart } from '../../../../../shared/ui/markdown/sourceParts'
/**
 * Incremental block model for Claude transcripts (code & work modes) (EP-7 · EP-8 · EP-9).
 *
 * Maintains an immutable `BlockSnapshot<ClaudeBlock>` backed by `createBlockList` (64-slot chunks),
 * advancing incrementally from `transcriptChanges` via `foldChanges` and `messageOrderFor`.
 */
import type { AppMessagePart } from '../../../../../../../shared/ipc'
import type { Message, ToolCall } from '../../../reducer/chatReducer'
import {
  hasSegmentText,
  isMainTextPart,
  partsArtifacts,
  partsAttachments,
  partsDiffRequirements,
  partsText,
  toolResultFromPart,
  type MessageSegment
} from '../../../lib/parts'
import { createSegmentCache } from '../../../lib/segmentCache'
import { askHasExchange } from '../../../lib/ask'
import { createWorkProjector, type WorkActivityNode } from '../../../lib/workActivity'
import {
  createBlockList,
  type BlockList,
  type BlockSnapshot
} from '../../../lib/transcript/blockList'
import {
  changesSince,
  changedMessageLocations,
  foldChanges,
  type TranscriptChanges,
  type TranscriptRevision
} from '../../../lib/transcript/changeLog'
import { OrderedToolParts } from '../../../lib/transcript/orderedToolParts'
import { messageOrderFor } from '../../../lib/transcript/messageOrder'
import { isTurnStart } from '../../../../../../../shared/history-turn'
import {
  assertUniqueBlockKeys,
  carryPartKeys,
  partEntryText,
  liveBlockKey,
  partKeyKind,
  PartKeyTracker,
  representativePart,
  toolBlockKey,
  textPartGroups,
  turnArtifactsKey,
  turnMetaKey,
  userBlockKey,
  type MultiPartGroupRef,
  type PartKeyEntry
} from '../../../lib/transcript/blockKeys'
import { discardDisclosures, getDisclosure, setDisclosure } from '../../../store/disclosureStore'
import type { Turn } from '../../../lib/turns'

export type ClaudeBlockGap = 0 | 8 | 12 | 16 | 24

export interface ClaudeUserBlock {
  readonly kind: 'user'
  readonly key: string
  readonly messageId: string
  readonly partKeys: readonly string[]
  readonly turn: Turn
  readonly gap: ClaudeBlockGap
  readonly reserveTarget: boolean
}

export interface ClaudeSegmentBlock {
  readonly sourceParts?: readonly MarkdownSourcePart[]
  readonly kind: 'segment'
  readonly key: string
  readonly messageId: string
  readonly partKeys: readonly string[]
  readonly segment: MessageSegment
  readonly gap: ClaudeBlockGap
}

export interface ClaudeActivityBlock {
  readonly kind: 'activity'
  readonly key: string
  readonly representativePartKey: string
  readonly messageId: string
  readonly partKeys: readonly string[]
  readonly items: readonly {
    readonly key: string
    readonly messageId: string
    readonly segment: MessageSegment
    readonly sourceParts?: readonly MarkdownSourcePart[]
  }[]
  readonly toolCount: number
  readonly noteCount: number
  readonly gap: ClaudeBlockGap
}

export interface ClaudeStatusBlock {
  readonly kind: 'status'
  readonly key: string
  readonly messageId: string
  readonly outcome: 'ended' | 'aborted' | 'failed' | 'unknown'
  readonly gap: ClaudeBlockGap
}

export interface ClaudeArtifactsBlock {
  readonly kind: 'artifacts'
  readonly key: string
  readonly messageId: string
  readonly artifacts: ReturnType<typeof partsArtifacts>
  readonly gap: ClaudeBlockGap
}

export interface ClaudeMetaBlock {
  readonly kind: 'meta'
  readonly key: string
  readonly messageId: string
  readonly turn: Turn
  readonly copyable: boolean
  readonly createdAt: number
  readonly forkable: boolean
  readonly gap: ClaudeBlockGap
}

export interface ClaudeLiveBlock {
  readonly kind: 'live'
  readonly key: string
  readonly gap: ClaudeBlockGap
}

export type ClaudeBlock =
  | DeferredBlock
  | ClaudeUserBlock
  | ClaudeSegmentBlock
  | ClaudeActivityBlock
  | ClaudeStatusBlock
  | ClaudeArtifactsBlock
  | ClaudeMetaBlock
  | ClaudeLiveBlock

export interface ClaudeTranscriptInput {
  readonly messages: readonly Message[]
  readonly transcriptChanges: TranscriptChanges
}

export interface ClaudeAdvanceOptions {
  readonly showAutomaticFeeds?: boolean
  readonly hasLive?: boolean
  readonly inflight?: boolean
  readonly reserve?: boolean
  readonly forkable?: boolean
  // 산출물 카드는 세션 ID가 있어야 그린다(ArtifactCards) — 없으면 산출물 블록을 만들지 않는다
  // (0331 D-029 · EP-20 ⑥). 생략하면 있음으로 본다.
  readonly hasSession?: boolean
}

export interface ClaudeBlockModel {
  advance(state: ClaudeTranscriptInput, options?: ClaudeAdvanceOptions): BlockSnapshot<ClaudeBlock>
  snapshot(): BlockSnapshot<ClaudeBlock>
}

type ToolResult = NonNullable<ToolCall['result']>

interface TurnGroup {
  id: string
  role: 'user' | 'assistant'
  messageIds: string[]
  blockKeys: string[]
  artifactsKey?: string
  metaKey?: string
}

function filterVisibleMessage(message: Message, showAutomaticFeeds: boolean): Message | undefined {
  if (message.role !== 'user') return message
  const parts = message.parts.filter((part) => {
    if (part.type !== 'text' || !part.origin) return true
    return showAutomaticFeeds
  })
  if (parts.length === message.parts.length) return message
  const hasContent =
    partsText(parts).trim() || partsAttachments(parts).length || partsDiffRequirements(parts).length
  return hasContent ? { ...message, parts } : undefined
}

interface MessageScanCache {
  firstBoundary: number
  firstText: number
  artifactParts: { index: number; part: Extract<AppMessagePart, { type: 'artifact' }> }[]
}

const messageScanCache = new WeakMap<Message, MessageScanCache>()

function scanMessage(message: Message, previous?: Message, partsFrom = 0): MessageScanCache {
  const cached = messageScanCache.get(message)
  if (cached) return cached
  const prior = previous && messageScanCache.get(previous)
  const from = prior ? partsFrom : 0
  let firstBoundary = prior && prior.firstBoundary < from ? prior.firstBoundary : Infinity
  let firstText = prior && prior.firstText < from ? prior.firstText : Infinity
  const artifactParts = prior?.artifactParts.filter((item) => item.index < from) ?? []
  const parts = message.parts
  for (let index = from; index < parts.length; index++) {
    const part = parts[index]
    if (part.type === 'response_boundary') firstBoundary = Math.min(firstBoundary, index)
    else if (part.type === 'artifact') artifactParts.push({ index, part })
    else if (firstText === Infinity && isMainTextPart(part) && hasSegmentText(part.text))
      firstText = index
  }
  const entry = { firstBoundary, firstText, artifactParts }
  messageScanCache.set(message, entry)
  return entry
}

function hasResponseBoundary(messages: readonly Message[]): boolean {
  for (const m of messages) {
    if (scanMessage(m).firstBoundary !== Infinity) return true
  }
  return false
}

function withToolState(
  call: ToolCall,
  result: ToolResult | undefined,
  input: Record<string, unknown> | undefined
): ToolCall {
  if (call.result === result && (input === undefined || input === call.input)) return call
  const next = { ...call, ...(input === undefined ? {} : { input }) }
  if (result) next.result = result
  else delete next.result
  return next
}

function updateToolSegment(
  segment: MessageSegment,
  toolRunId: string,
  result: ToolResult | undefined,
  input: Record<string, unknown> | undefined
): MessageSegment {
  if (segment.kind === 'ask' && segment.call.toolUseId === toolRunId) {
    const call = withToolState(segment.call, result, input)
    return call === segment.call ? segment : { ...segment, call }
  }
  if (segment.kind === 'tools') {
    const index = segment.calls.findIndex((call) => call.toolUseId === toolRunId)
    if (index >= 0) {
      const call = withToolState(segment.calls[index], result, input)
      if (call !== segment.calls[index])
        return { ...segment, calls: segment.calls.with(index, call) }
    }
  }
  return segment
}

function segmentPartKeys(
  messageId: string,
  segment: MessageSegment,
  entries: readonly PartKeyEntry[],
  cursor: { index: number },
  tracker: PartKeyTracker
): { blockKey: string; partKeys: string[] } {
  if (segment.kind === 'tools' || segment.kind === 'ask') {
    const calls = segment.kind === 'tools' ? segment.calls : [segment.call]
    const keys = calls.map((call) => toolBlockKey(messageId, call.toolUseId))
    const last = calls.at(-1)!.toolUseId
    // A tool run may span invisible parts. Stop at its last call, leaving
    // adjacent AskUserQuestion and other visible part keys for their owners.
    while (cursor.index < entries.length) {
      if (entries[cursor.index++].toolRunId === last) break
    }
    return { blockKey: keys[0], partKeys: keys }
  }
  const targetKind = segment.kind
  const matched: string[] = []
  while (cursor.index < entries.length) {
    const entry = entries[cursor.index]
    if (entry.kind === targetKind) {
      matched.push(entry.key)
      cursor.index++
      if (targetKind !== 'text' && targetKind !== 'reasoning') break
    } else if (
      entry.kind === 'boundary' ||
      entry.kind === 'artifact' ||
      entry.kind === 'attachment' ||
      (entry.kind === 'text' && !hasSegmentText(partEntryText(entry))) ||
      (entry.kind === 'reasoning' && !hasSegmentText(partEntryText(entry)))
    ) {
      cursor.index++
    } else {
      break
    }
  }
  if (matched.length === 0) {
    const fallback = tracker.allocate(messageId, targetKind)
    return { blockKey: fallback, partKeys: [fallback] }
  }
  return { blockKey: matched[0], partKeys: matched }
}

export function createClaudeBlockModel(
  config: {
    readonly mode: 'code' | 'work'
    readonly sessionKey: string
  },
  onAllocate?: (block: ClaudeBlock) => void
): ClaudeBlockModel {
  function allocated<B extends ClaudeBlock>(block: B): B {
    onAllocate?.(block)
    return block
  }
  const { mode, sessionKey } = config
  const list: BlockList<ClaudeBlock> = createBlockList<ClaudeBlock>()
  let cursor: TranscriptRevision | undefined
  let prevShowAutomaticFeeds = false
  let prevHasLive = false
  let prevInflight = false
  let prevReserve = false
  let prevForkable = false

  const tracker = new PartKeyTracker()
  const partKeysByMessage = new Map<string, PartKeyEntry[]>()
  const keysForMessageObject = new WeakMap<Message, PartKeyEntry[]>()
  const workEdits = new WeakMap<Message, { previous: WeakRef<Message>; from: number }>()
  const textRefsByMessage = new Map<string, MultiPartGroupRef[]>()
  const artifactBlocks = new WeakMap<
    AppMessagePart,
    { parts: AppMessagePart[]; block: ClaudeArtifactsBlock }
  >()
  const blockBySegment = new WeakMap<MessageSegment, ClaudeSegmentBlock>()
  const segmentCaches = new Map<string, ReturnType<typeof createSegmentCache>>()
  const workProjectors = new Map<string, ReturnType<typeof createWorkProjector>>()
  const messageById = new Map<string, Message>()
  const visibleById = new Map<string, Message | undefined>()

  // Tool call deduplication & result tracking
  const toolResults = new Map<string, ToolResult>()
  const toolResultsByMessage = new Map<
    string,
    Map<number, { toolRunId: string; result: ToolResult }>
  >()
  const toolResultStacks = new Map<
    string,
    { messageId: string; partIndex: number; result: ToolResult }[]
  >()
  const toolOwnerBlockKey = new Map<
    string,
    { messageId: string; blockKey: string; itemIndex?: number }
  >()
  const toolInputs = new OrderedToolParts<Record<string, unknown>>()
  // 0331 D-029 · EP-20 ②③ — 질문 행은 답이 있어야 보인다. 빌드가 내린 판정과 그때의 call 을
  // 기억해, 늦은 결과·입력이 판정을 바꾸면 소유 턴을 다시 투영한다(제자리 갱신은 행을 만들거나 지우지 못한다).
  const askVisibility = new Map<string, { messageId: string; call: ToolCall; shown: boolean }>()
  let hasSession = true

  // Turn tracking
  let turns: TurnGroup[] = []
  let previousLastUser: TurnGroup | undefined
  let previousLastAssistant: TurnGroup | undefined
  const msgToTurn = new Map<string, TurnGroup>()

  function extractActivityRefs(
    snap: BlockSnapshot<ClaudeBlock>,
    start = 0,
    count = snap.count
  ): MultiPartGroupRef[] {
    const refs: MultiPartGroupRef[] = []
    for (let i = start; i < start + count; i++) {
      const block = snap.blockAt(i)
      if (block.kind === 'activity') {
        refs.push({
          key: block.key,
          repPartKey: block.representativePartKey,
          partKeys: new Set(block.partKeys)
        })
      }
    }
    return refs
  }

  function retractMessageToolResults(messageId: string, partsFrom: number): Set<string> {
    const affected = new Set<string>()
    toolInputs.retract(messageId, partsFrom, affected)
    const msgMap = toolResultsByMessage.get(messageId)
    if (!msgMap) return affected
    for (const [idx, entry] of msgMap) {
      if (idx < partsFrom) continue
      msgMap.delete(idx)
      affected.add(entry.toolRunId)
      const stack = toolResultStacks.get(entry.toolRunId)
      if (stack) {
        const filtered = stack.filter((s) => !(s.messageId === messageId && s.partIndex === idx))
        if (filtered.length > 0) {
          toolResultStacks.set(entry.toolRunId, filtered)
          toolResults.set(entry.toolRunId, filtered[filtered.length - 1].result)
        } else {
          toolResultStacks.delete(entry.toolRunId)
          toolResults.delete(entry.toolRunId)
        }
      }
    }
    if (msgMap.size === 0) toolResultsByMessage.delete(messageId)
    return affected
  }

  function indexMessageToolParts(
    message: Message,
    partsFrom: number,
    order?: ReturnType<typeof messageOrderFor>
  ): Set<string> {
    const affectedResults = retractMessageToolResults(message.id, partsFrom)
    let msgMap = toolResultsByMessage.get(message.id)
    for (let i = partsFrom; i < message.parts.length; i++) {
      const part = message.parts[i]
      if (part.type === 'tool_result') {
        const res = toolResultFromPart(part)
        if (!msgMap) {
          msgMap = new Map()
          toolResultsByMessage.set(message.id, msgMap)
        }
        const stack = toolResultStacks.get(part.toolRunId) ?? []
        if (msgMap.has(i)) {
          const oldSlot = stack.findIndex(
            (item) => item.messageId === message.id && item.partIndex === i
          )
          if (oldSlot >= 0) stack.splice(oldSlot, 1)
        }
        msgMap.set(i, { toolRunId: part.toolRunId, result: res })
        const entry = { messageId: message.id, partIndex: i, result: res }
        // A replacement can revisit an older message after a newer message already supplied a result.
        // Full rebuild visits transcript order; the incremental path inserts at that same position.
        const position = order && stack.length ? order.messagePosition(message.id) : -1
        const later =
          order && position >= 0
            ? stack.findIndex((candidate) =>
                candidate.messageId === message.id
                  ? candidate.partIndex > i
                  : order.messagePosition(candidate.messageId) > position
              )
            : -1
        if (later < 0) stack.push(entry)
        else stack.splice(later, 0, entry)
        toolResultStacks.set(part.toolRunId, stack)
        toolResults.set(part.toolRunId, stack[stack.length - 1].result)
        affectedResults.add(part.toolRunId)
      } else if (part.type === 'tool_call' && part.parentToolRunId === undefined) {
        const argsObj =
          part.args && typeof part.args === 'object' ? (part.args as Record<string, unknown>) : {}
        toolInputs.put(part.toolRunId, message.id, i, argsObj, order)
        affectedResults.add(part.toolRunId)
      }
    }
    return affectedResults
  }

  function ensurePartKeysIncremental(message: Message, partsFrom: number): PartKeyEntry[] {
    const prev = partKeysByMessage.get(message.id)
    if (prev && prev === keysForMessageObject.get(message)) return prev
    if (!prev || partsFrom === 0) {
      const carried = carryPartKeys(tracker, message.id, prev, message)
      keysForMessageObject.set(message, carried)
      partKeysByMessage.set(message.id, carried)
      return carried
    }
    const kept = prev.filter((e) => e.partIndex < partsFrom)
    for (let i = partsFrom; i < message.parts.length; i++) {
      const part = message.parts[i]
      const kind = partKeyKind(part)
      if (!kind) continue
      if (part.type === 'tool_call') {
        kept.push({
          partIndex: i,
          kind: 'tool',
          key: toolBlockKey(message.id, part.toolRunId),
          signature: null,
          toolRunId: part.toolRunId
        })
      } else {
        const key = tracker.allocate(message.id, kind)
        kept.push({
          partIndex: i,
          kind,
          key,
          ...((part.type === 'text' || part.type === 'reasoning') && { sourceText: part.text }),
          signature:
            part.type === 'text'
              ? `text:${part.text}`
              : part.type === 'reasoning'
                ? `reasoning:${part.text}`
                : null
        })
      }
    }
    keysForMessageObject.set(message, kept)
    partKeysByMessage.set(message.id, kept)
    return kept
  }

  function askShown(messageId: string, call: ToolCall): boolean {
    const shown = askHasExchange(call)
    askVisibility.set(call.toolUseId, { messageId, call, shown })
    return shown
  }

  function buildCodeMessageBlocks(
    message: Message,
    partsFrom: number | undefined,
    isFirstInDocument: boolean,
    previousBlock: ClaudeSegmentBlock | DeferredBlock | undefined,
    seenToolCalls: Set<string>
  ): (ClaudeSegmentBlock | DeferredBlock)[] {
    if (message.deferredBody) return [deferredBlock(message.deferredBody, isFirstInDocument)]
    let segCache = segmentCaches.get(message.id)
    if (!segCache) {
      segCache = createSegmentCache()
      segmentCaches.set(message.id, segCache)
    }
    const segments = segCache.segmentsFor(message, partsFrom, toolResults)
    const entries = ensurePartKeysIncremental(message, partsFrom ?? 0)
    const entryCursor = { index: 0 }
    const textGroups = textPartGroups(entries)
    const prevTextRefs = textRefsByMessage.get(message.id) ?? []
    const nextTextRefs: MultiPartGroupRef[] = []
    let textIndex = 0
    const blocks: ClaudeSegmentBlock[] = []

    for (let i = 0; i < segments.length; i++) {
      let seg = segments[i]
      // Deduplicate duplicate toolRunId calls (D-067): first instance owns the block,
      // subsequent re-emits update input on the first instance and do not emit a second block.
      if (seg.kind === 'tools') {
        const filteredCalls: ToolCall[] = []
        for (const call of seg.calls) {
          if (seenToolCalls.has(call.toolUseId)) continue
          if (toolInputs.firstOwner(call.toolUseId) !== message.id) continue
          seenToolCalls.add(call.toolUseId)
          const latestInput = toolInputs.latest(call.toolUseId)
          const res = toolResults.get(call.toolUseId)
          filteredCalls.push(withToolState(call, res, latestInput))
        }
        if (filteredCalls.length === 0) continue
        const sourceCalls = seg.calls
        if (
          filteredCalls.length !== sourceCalls.length ||
          filteredCalls.some((call, i) => call !== sourceCalls[i])
        ) {
          seg = { kind: 'tools', calls: filteredCalls }
        }
      } else if (seg.kind === 'ask') {
        if (seenToolCalls.has(seg.call.toolUseId)) continue
        if (toolInputs.firstOwner(seg.call.toolUseId) !== message.id) continue
        seenToolCalls.add(seg.call.toolUseId)
        const call = withToolState(
          seg.call,
          toolResults.get(seg.call.toolUseId),
          toolInputs.latest(seg.call.toolUseId)
        )
        if (call !== seg.call) seg = { kind: 'ask', call }
      }

      const matched = segmentPartKeys(message.id, seg, entries, entryCursor, tracker)
      if (seg.kind === 'ask' && !askShown(message.id, seg.call)) continue
      const sourceParts = seg.kind === 'text' ? textGroups[textIndex++] : undefined
      const partKeys = sourceParts?.map((part) => part.key) ?? matched.partKeys
      const blockKey = sourceParts
        ? representativePart(prevTextRefs, partKeys).repPartKey
        : matched.blockKey
      if (sourceParts) {
        nextTextRefs.push({ key: blockKey, repPartKey: blockKey, partKeys: new Set(partKeys) })
      }

      const previous = blocks.at(-1) ?? previousBlock
      const gap: ClaudeBlockGap = !previous
        ? isFirstInDocument
          ? 0
          : 24
        : seg.kind === 'tools' || (previous.kind === 'segment' && previous.segment.kind === 'tools')
          ? 8
          : 16

      const prior = blockBySegment.get(seg)
      if (
        prior &&
        prior.key === blockKey &&
        prior.gap === gap &&
        prior.partKeys.length === partKeys.length &&
        prior.partKeys.every((key, i) => key === partKeys[i]) &&
        prior.sourceParts?.length === sourceParts?.length &&
        (sourceParts === undefined ||
          sourceParts.every((part, i) => part.start === prior.sourceParts?.[i].start))
      ) {
        blocks.push(prior)
      } else {
        const block: ClaudeSegmentBlock = allocated({
          kind: 'segment',
          key: blockKey,
          messageId: message.id,
          partKeys,
          sourceParts,
          segment: seg,
          gap
        })
        blocks.push(block)
        blockBySegment.set(seg, block)
      }
    }
    textRefsByMessage.set(message.id, nextTextRefs)
    return blocks
  }

  function buildCodeTurnBlocks(
    messages: readonly Message[],
    firstInDocument: boolean,
    seenTools: Set<string>,
    offsets?: ReadonlyMap<string, number>
  ): (ClaudeSegmentBlock | DeferredBlock)[] {
    const output: (ClaudeSegmentBlock | DeferredBlock)[] = []
    let merged: { calls: ToolCall[]; keys: string[] } | undefined
    for (const message of messages) {
      for (const block of buildCodeMessageBlocks(
        message,
        offsets ? offsets.get(message.id) : 0,
        firstInDocument && !output.length,
        output.at(-1),
        seenTools
      )) {
        const previous = output.at(-1)
        if (
          block.kind === 'segment' &&
          block.segment.kind === 'tools' &&
          previous?.kind === 'segment' &&
          previous.segment.kind === 'tools'
        ) {
          if (!merged) {
            merged = { calls: [...previous.segment.calls], keys: [...previous.partKeys] }
            output[output.length - 1] = allocated({
              ...previous,
              segment: { kind: 'tools', calls: merged.calls },
              partKeys: merged.keys
            })
          }
          for (const call of block.segment.calls) merged.calls.push(call)
          for (const key of block.partKeys) merged.keys.push(key)
          registerToolOwners(block.segment, message.id, previous.key)
        } else {
          merged = undefined
          output.push(block)
          if (block.kind === 'segment') registerToolOwners(block.segment, message.id, block.key)
        }
      }
    }
    return output
  }

  function registerToolOwners(
    segment: MessageSegment,
    messageId: string,
    blockKey: string,
    itemIndex?: number
  ): void {
    const calls =
      segment.kind === 'tools' ? segment.calls : segment.kind === 'ask' ? [segment.call] : []
    for (const call of calls) {
      const owner = toolOwnerBlockKey.get(call.toolUseId)
      if (!owner || owner.messageId === messageId) {
        toolOwnerBlockKey.set(call.toolUseId, { messageId, blockKey, itemIndex })
      }
    }
  }

  function buildWorkTurnBlocks(
    turnMessages: readonly Message[],
    turnId: string,
    isFirstInDocument: boolean,
    prevActivities: readonly MultiPartGroupRef[],
    previousBlock?: (index: number, key: string) => ClaudeBlock | undefined
  ): ClaudeBlock[] {
    if (turnMessages.some((message) => message.deferredBody)) {
      return splitDeferred<ClaudeBlock>(
        turnMessages,
        (part) =>
          buildWorkTurnBlocks(
            part,
            part[0].id,
            isFirstInDocument && part[0] === turnMessages[0],
            []
          ),
        (ref) => deferredBlock(ref, isFirstInDocument && ref.message === turnMessages[0].id)
      )
    }
    // The Code projection does not receive edits while a Work boundary owns the
    // turn. A later Code projection must parse from its current message.
    for (const message of turnMessages) segmentCaches.delete(message.id)
    let projector = workProjectors.get(turnId)
    if (!projector) {
      projector = createWorkProjector(
        (message, from) => ensurePartKeysIncremental(message, from ?? 0),
        (message, previous) => {
          const edit = workEdits.get(message)
          return edit?.previous.deref() === previous ? edit.from : undefined
        }
      )
      workProjectors.set(turnId, projector)
    }
    const nodes: WorkActivityNode[] | null = projector(turnMessages, toolResults, toolInputs)
    if (!nodes) return []

    const blocks: ClaudeBlock[] = []
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]
      // 렌더가 비는 노드는 행을 만들지 않는다(0331 D-029 · EP-20 ①②③) — 다음 행의 간격은
      // 건너뛴 노드가 없었던 것처럼 이미 만든 행 수로 정한다.
      if (node.kind === 'status' && (node.outcome === 'ended' || node.outcome === 'unknown'))
        continue
      if (
        node.kind === 'segment' &&
        node.segment.kind === 'ask' &&
        !askShown(node.messageId, node.segment.call)
      )
        continue
      const gap: ClaudeBlockGap = blocks.length === 0 ? (isFirstInDocument ? 0 : 24) : 16
      if (node.kind === 'activity') {
        const itemPartKeys = node.items.flatMap((item) =>
          item.segment.kind === 'tools'
            ? item.segment.calls.map((call) => toolBlockKey(item.messageId, call.toolUseId))
            : (item.sourceParts?.map((part) => part.key) ?? [item.key])
        )
        const rep = representativePart(prevActivities, itemPartKeys)
        if (rep.droppedGroupKeys.length) discardDisclosures(sessionKey, rep.droppedGroupKeys)
        const actKey =
          rep.retainedGroupKey ?? `${node.items[0].messageId}:activity:${rep.repPartKey}`
        // Split inheritance (y13): if split off from an existing activity group, inherit its disclosure
        if (rep.inheritedFromKey && rep.inheritedFromKey !== actKey) {
          const prevOpen = getDisclosure(sessionKey, rep.inheritedFromKey)
          if (prevOpen !== undefined) {
            setDisclosure(sessionKey, actKey, prevOpen)
          }
        }
        node.items.forEach((item, index) =>
          registerToolOwners(item.segment, item.messageId, actKey, index)
        )
        const prior = previousBlock?.(blocks.length, actKey)
        if (
          prior?.kind === 'activity' &&
          prior.gap === gap &&
          prior.representativePartKey === rep.repPartKey &&
          prior.items.length === node.items.length &&
          prior.items.every((item, index) => item === node.items[index])
        ) {
          blocks.push(prior)
          continue
        }
        blocks.push(
          allocated({
            kind: 'activity',
            key: actKey,
            representativePartKey: rep.repPartKey,
            messageId: node.items[0]?.messageId ?? turnId,
            partKeys: itemPartKeys,
            items: node.items,
            toolCount: node.toolCount,
            noteCount: node.noteCount,
            gap
          })
        )
      } else if (node.kind === 'status') {
        const key = `${turnId}:${node.key}`
        const prior = previousBlock?.(blocks.length, key)
        if (prior?.kind === 'status' && prior.gap === gap && prior.outcome === node.outcome) {
          blocks.push(prior)
          continue
        }
        blocks.push(
          allocated({
            kind: 'status',
            key,
            messageId: turnId,
            outcome: node.outcome,
            gap
          })
        )
      } else {
        registerToolOwners(node.segment, node.messageId, node.key)
        const prior = previousBlock?.(blocks.length, node.key)
        if (
          prior?.kind === 'segment' &&
          prior.gap === gap &&
          prior.segment === node.segment &&
          prior.sourceParts === node.sourceParts
        ) {
          blocks.push(prior)
          continue
        }
        blocks.push(
          allocated({
            kind: 'segment',
            key: node.key,
            messageId: node.messageId,
            partKeys: node.sourceParts?.map((part) => part.key) ?? [node.key],
            sourceParts: node.sourceParts,
            segment: node.segment,
            gap
          })
        )
      }
    }
    return blocks
  }

  function buildTurnArtifactsAndMeta(
    turnMessages: readonly Message[],
    firstId: string,
    isLastTurn: boolean,
    inflight: boolean,
    forkable: boolean,
    hasPriorBlocks: boolean
  ): { artifactsBlock?: ClaudeArtifactsBlock; metaBlock?: ClaudeMetaBlock } {
    const artifactParts: AppMessagePart[] = []
    let copyable = false
    for (const m of turnMessages) {
      const scanned = scanMessage(m)
      for (const entry of scanned.artifactParts) artifactParts.push(entry.part)
      if (scanned.firstText !== Infinity) copyable = true
    }
    let artifactsBlock: ClaudeArtifactsBlock | undefined
    if (artifactParts.length && hasSession) {
      const gap = hasPriorBlocks ? 16 : 0
      const prior = artifactBlocks.get(artifactParts[0])
      if (
        prior?.block.messageId === firstId &&
        prior.block.gap === gap &&
        prior.parts.length === artifactParts.length &&
        prior.parts.every((part, index) => part === artifactParts[index])
      ) {
        artifactsBlock = prior.block
      } else {
        artifactsBlock = allocated({
          kind: 'artifacts',
          key: turnArtifactsKey(firstId),
          messageId: firstId,
          artifacts: partsArtifacts(artifactParts),
          gap
        })
        artifactBlocks.set(artifactParts[0], { parts: artifactParts, block: artifactsBlock })
      }
    }
    const showMeta = !(isLastTurn && inflight)
    const lastMsg = turnMessages[turnMessages.length - 1]
    const metaBlock: ClaudeMetaBlock | undefined = showMeta
      ? allocated({
          kind: 'meta',
          key: turnMetaKey(firstId),
          messageId: firstId,
          turn: { role: 'assistant', messages: [...turnMessages], startIndex: 0 },
          copyable,
          createdAt: lastMsg.createdAt,
          forkable: isLastTurn && forkable,
          gap: hasPriorBlocks || artifactsBlock ? 16 : 0
        })
      : undefined
    return { artifactsBlock, metaBlock }
  }

  function rebuildAll(
    messages: readonly Message[],
    opts: Required<ClaudeAdvanceOptions>
  ): BlockSnapshot<ClaudeBlock> {
    const prevBlocks: ClaudeBlock[] = []
    const oldSnap = list.snapshot()
    for (let i = 0; i < oldSnap.count; i++) prevBlocks.push(oldSnap.blockAt(i))
    const prevUserRefs: MultiPartGroupRef[] = []
    for (const b of prevBlocks) {
      if (b.kind === 'user')
        prevUserRefs.push({ key: b.key, repPartKey: b.key, partKeys: new Set(b.partKeys) })
    }
    const prevActivityRefs = mode === 'work' ? extractActivityRefs(oldSnap) : []

    const survivingMessages = new Set(messages.map((message) => message.id))
    for (const id of textRefsByMessage.keys())
      if (!survivingMessages.has(id)) textRefsByMessage.delete(id)
    messageById.clear()
    visibleById.clear()
    toolResults.clear()
    toolResultsByMessage.clear()
    toolResultStacks.clear()
    toolOwnerBlockKey.clear()
    askVisibility.clear()
    toolInputs.clear()
    msgToTurn.clear()
    turns = []

    // Pass 1: index messages, tool results, and latest tool call inputs
    const visibleMessages: Message[] = []
    for (const msg of messages) {
      messageById.set(msg.id, msg)
      const vis = filterVisibleMessage(msg, opts.showAutomaticFeeds)
      visibleById.set(msg.id, vis)
      indexMessageToolParts(msg, 0)
      if (vis) visibleMessages.push(vis)
    }

    // Group into turns using isTurnStart
    const grouped: { role: 'user' | 'assistant'; messages: Message[] }[] = []
    for (const msg of visibleMessages) {
      const prevTurn = grouped[grouped.length - 1]
      const prevMsg = prevTurn?.messages[prevTurn.messages.length - 1]
      if (!prevTurn || prevTurn.role !== msg.role || isTurnStart(prevMsg, msg)) {
        grouped.push({ role: msg.role, messages: [msg] })
      } else {
        prevTurn.messages.push(msg)
      }
    }

    // Determine last user turn and last assistant turn
    let lastUserTurnIdx = -1
    let lastAssistantTurnIdx = -1
    for (let i = 0; i < grouped.length; i++) {
      if (grouped[i].role === 'user') lastUserTurnIdx = i
      else lastAssistantTurnIdx = i
    }

    const allBlocks: ClaudeBlock[] = []
    const seenToolCalls = new Set<string>()

    for (let tIdx = 0; tIdx < grouped.length; tIdx++) {
      const g = grouped[tIdx]
      const firstId = g.messages[0].id
      const turnRecord: TurnGroup = {
        id: firstId,
        role: g.role,
        messageIds: g.messages.map((m) => m.id),
        blockKeys: []
      }
      for (const m of g.messages) msgToTurn.set(m.id, turnRecord)

      const isFirstInDoc = allBlocks.length === 0
      if (g.role === 'user') {
        const userPartKeys = g.messages.map((m) => userBlockKey(m.id))
        const { repPartKey: key } = representativePart(prevUserRefs, userPartKeys)
        const block: ClaudeUserBlock = allocated({
          kind: 'user',
          key,
          messageId: firstId,
          partKeys: userPartKeys,
          turn: { role: 'user', messages: g.messages, startIndex: 0 },
          gap: isFirstInDoc ? 0 : 24,
          reserveTarget: opts.reserve && tIdx === lastUserTurnIdx
        })
        allBlocks.push(block)
        turnRecord.blockKeys.push(key)
      } else {
        const turnBlocks: ClaudeBlock[] = []
        if (mode === 'work' && hasResponseBoundary(g.messages)) {
          const workBlocks = buildWorkTurnBlocks(
            g.messages,
            firstId,
            isFirstInDoc,
            prevActivityRefs
          )
          for (const b of workBlocks) {
            turnBlocks.push(b)
            turnRecord.blockKeys.push(b.key)
          }
        } else {
          for (const block of buildCodeTurnBlocks(g.messages, isFirstInDoc, seenToolCalls)) {
            turnBlocks.push(block)
            turnRecord.blockKeys.push(block.key)
          }
        }
        const isLastAssistant = tIdx === lastAssistantTurnIdx
        const { artifactsBlock, metaBlock } = buildTurnArtifactsAndMeta(
          g.messages,
          firstId,
          isLastAssistant,
          opts.inflight,
          opts.forkable,
          turnBlocks.length > 0
        )
        if (artifactsBlock) {
          turnBlocks.push(artifactsBlock)
          turnRecord.blockKeys.push(artifactsBlock.key)
          turnRecord.artifactsKey = artifactsBlock.key
        }
        if (metaBlock) {
          turnBlocks.push(metaBlock)
          turnRecord.blockKeys.push(metaBlock.key)
          turnRecord.metaKey = metaBlock.key
        }
        for (const b of turnBlocks) allBlocks.push(b)
      }
      turns.push(turnRecord)
    }

    if (opts.hasLive) {
      allBlocks.push(
        allocated({
          kind: 'live',
          key: liveBlockKey(sessionKey),
          gap: allBlocks.length === 0 ? 0 : 16
        })
      )
    }

    previousLastUser = turns[lastUserTurnIdx]
    previousLastAssistant = turns[lastAssistantTurnIdx]
    assertUniqueBlockKeys(allBlocks)
    return list.splice(0, oldSnap.count, allBlocks)
  }

  function updateToolBlockInPlace(toolRunId: string): void {
    const owner = toolOwnerBlockKey.get(toolRunId)
    if (!owner) return
    const snap = list.snapshot()
    const idx = snap.indexOf(owner.blockKey)
    if (idx < 0) return
    const block = snap.blockAt(idx)
    const result = toolResults.get(toolRunId)
    const input = toolInputs.latest(toolRunId)
    if (block.kind === 'activity' && owner.itemIndex !== undefined) {
      const item = block.items[owner.itemIndex]
      const segment = updateToolSegment(item.segment, toolRunId, result, input)
      if (segment !== item.segment) {
        list.splice(idx, 1, [
          allocated({ ...block, items: block.items.with(owner.itemIndex, { ...item, segment }) })
        ])
      }
    } else if (block.kind === 'segment') {
      const segment = updateToolSegment(block.segment, toolRunId, result, input)
      if (segment !== block.segment) list.splice(idx, 1, [allocated({ ...block, segment })])
    }
  }

  function refreshLastTurnFlags(opts: Required<ClaudeAdvanceOptions>): void {
    let lastUserTurn: TurnGroup | undefined
    let lastAssistantTurn: TurnGroup | undefined
    for (let i = turns.length - 1; i >= 0; i--) {
      if (!lastUserTurn && turns[i].role === 'user') lastUserTurn = turns[i]
      if (!lastAssistantTurn && turns[i].role === 'assistant') lastAssistantTurn = turns[i]
      if (lastUserTurn && lastAssistantTurn) break
    }

    // A change of tail can invalidate the prior tail as well as its successor.
    const users = new Set([previousLastUser, lastUserTurn])
    const assistants = new Set([previousLastAssistant, lastAssistantTurn])
    previousLastUser = lastUserTurn
    previousLastAssistant = lastAssistantTurn
    const snap = list.snapshot()
    // Update reserveTarget on user turns
    for (const t of users) {
      if (!t || t.blockKeys.length === 0) continue
      const idx = snap.indexOf(t.blockKeys[0])
      if (idx < 0) continue
      const b = snap.blockAt(idx)
      if (b.kind !== 'user') continue
      const want = opts.reserve && t === lastUserTurn
      if (b.reserveTarget !== want) {
        list.splice(idx, 1, [allocated({ ...b, reserveTarget: want })])
      }
    }

    // Update forkable & inflight meta visibility on assistant turns
    for (const t of assistants) {
      if (!t || t.messageIds.length === 0) continue
      const isLast = t === lastAssistantTurn
      const wantMeta = !(isLast && opts.inflight)
      const wantForkable = isLast && opts.forkable
      const curSnap = list.snapshot()

      if (t.metaKey) {
        const metaIdx = curSnap.indexOf(t.metaKey)
        if (!wantMeta && metaIdx >= 0) {
          list.splice(metaIdx, 1, [])
          t.blockKeys = t.blockKeys.filter((k) => k !== t.metaKey)
          t.metaKey = undefined
        } else if (wantMeta && metaIdx >= 0) {
          const metaBlock = curSnap.blockAt(metaIdx)
          if (metaBlock.kind === 'meta' && metaBlock.forkable !== wantForkable) {
            list.splice(metaIdx, 1, [allocated({ ...metaBlock, forkable: wantForkable })])
          }
        }
      } else if (wantMeta) {
        const turnMessages = t.messageIds
          .map((id) => visibleById.get(id))
          .filter((m): m is Message => m !== undefined)
        if (turnMessages.length > 0) {
          const { metaBlock } = buildTurnArtifactsAndMeta(
            turnMessages,
            t.id,
            isLast,
            opts.inflight,
            opts.forkable,
            t.blockKeys.length > 0
          )
          if (metaBlock) {
            const insertAt = findTurnEndIndex(curSnap, t)
            list.splice(insertAt, 0, [metaBlock])
            t.blockKeys.push(metaBlock.key)
            t.metaKey = metaBlock.key
          }
        }
      }
    }

    // Live block at end
    const liveKey = liveBlockKey(sessionKey)
    const liveSnap = list.snapshot()
    const liveIdx = liveSnap.indexOf(liveKey)
    if (opts.hasLive && liveIdx < 0) {
      list.splice(liveSnap.count, 0, [
        allocated({ kind: 'live', key: liveKey, gap: liveSnap.count === 0 ? 0 : 16 })
      ])
    } else if (!opts.hasLive && liveIdx >= 0) {
      list.splice(liveIdx, 1, [])
    }
  }

  function findTurnStartIndex(snap: BlockSnapshot<ClaudeBlock>, turn: TurnGroup): number {
    for (const k of turn.blockKeys) {
      const idx = snap.indexOf(k)
      if (idx >= 0) return idx
    }
    // Find where this turn belongs based on preceding turns
    const tPos = turns.at(-1) === turn ? turns.length - 1 : turns.indexOf(turn)
    for (let i = tPos - 1; i >= 0; i--) {
      const prev = turns[i]
      if (prev.blockKeys.length > 0) {
        const lastKey = prev.blockKeys[prev.blockKeys.length - 1]
        const idx = snap.indexOf(lastKey)
        if (idx >= 0) return idx + 1
      }
    }
    return 0
  }

  function findTurnEndIndex(snap: BlockSnapshot<ClaudeBlock>, turn: TurnGroup): number {
    if (turn.blockKeys.length > 0) {
      const lastKey = turn.blockKeys[turn.blockKeys.length - 1]
      const idx = snap.indexOf(lastKey)
      if (idx >= 0) return idx + 1
    }
    return findTurnStartIndex(snap, turn)
  }

  function rebuildSingleTurn(
    turn: TurnGroup,
    opts: Required<ClaudeAdvanceOptions>,
    partsFromByMsg?: ReadonlyMap<string, number>,
    previouslyPublished?: BlockSnapshot<ClaudeBlock>,
    affectedActivities?: MultiPartGroupRef[]
  ): void {
    const turnMessages = turn.messageIds
      .map((id) => visibleById.get(id))
      .filter((m): m is Message => m !== undefined)
    const snap = list.snapshot()
    const startIdx = findTurnStartIndex(snap, turn)
    const oldCount = turn.blockKeys.length

    if (turnMessages.length === 0) {
      if (oldCount > 0) list.splice(startIdx, oldCount, [])
      turn.blockKeys = []
      turn.artifactsKey = undefined
      turn.metaKey = undefined
      return
    }

    turn.id = turnMessages[0].id
    const isFirstInDoc = startIdx === 0
    const isLastAssistant =
      turn.role === 'assistant' && turns.findLast((t) => t.role === 'assistant') === turn
    const isLastUser = turn.role === 'user' && turns.findLast((t) => t.role === 'user') === turn

    const newBlocks: ClaudeBlock[] = []
    turn.blockKeys = []
    turn.artifactsKey = undefined
    turn.metaKey = undefined

    if (turn.role === 'user') {
      const userPartKeys = turnMessages.map((m) => userBlockKey(m.id))
      let key = userBlockKey(turn.id)
      let earliest = Infinity
      if (previouslyPublished && userPartKeys.length > 1) {
        for (const candidate of userPartKeys) {
          const at = previouslyPublished.indexOf(candidate)
          if (at >= 0 && at < earliest) {
            key = candidate
            earliest = at
          }
        }
      }
      const block: ClaudeUserBlock = allocated({
        kind: 'user',
        key,
        messageId: turn.id,
        partKeys: userPartKeys,
        turn: { role: 'user', messages: turnMessages, startIndex: 0 },
        gap: isFirstInDoc ? 0 : 24,
        reserveTarget: opts.reserve && isLastUser
      })
      newBlocks.push(block)
      turn.blockKeys.push(key)
    } else if (mode === 'work' && hasResponseBoundary(turnMessages)) {
      const previousActivities = affectedActivities ?? extractActivityRefs(snap, startIdx, oldCount)
      const workBlocks = buildWorkTurnBlocks(
        turnMessages,
        turn.id,
        isFirstInDoc,
        previousActivities,
        (offset, key) => {
          if (offset < oldCount) {
            const block = snap.blockAt(startIdx + offset)
            if (block.key === key) return block
          }
          if (offset >= oldCount) return undefined
          const position = snap.indexOf(key)
          return position >= startIdx && position < startIdx + oldCount
            ? snap.blockAt(position)
            : undefined
        }
      )
      for (const b of workBlocks) {
        newBlocks.push(b)
        turn.blockKeys.push(b.key)
      }
      const { artifactsBlock, metaBlock } = buildTurnArtifactsAndMeta(
        turnMessages,
        turn.id,
        isLastAssistant,
        opts.inflight,
        opts.forkable,
        newBlocks.length > 0
      )
      if (artifactsBlock) {
        newBlocks.push(artifactsBlock)
        turn.blockKeys.push(artifactsBlock.key)
        turn.artifactsKey = artifactsBlock.key
      }
      if (metaBlock) {
        newBlocks.push(metaBlock)
        turn.blockKeys.push(metaBlock.key)
        turn.metaKey = metaBlock.key
      }
    } else {
      const seenTools = new Set<string>()
      for (const block of buildCodeTurnBlocks(
        turnMessages,
        isFirstInDoc,
        seenTools,
        partsFromByMsg
      )) {
        newBlocks.push(block)
        turn.blockKeys.push(block.key)
      }
      const { artifactsBlock, metaBlock } = buildTurnArtifactsAndMeta(
        turnMessages,
        turn.id,
        isLastAssistant,
        opts.inflight,
        opts.forkable,
        newBlocks.length > 0
      )
      if (artifactsBlock) {
        newBlocks.push(artifactsBlock)
        turn.blockKeys.push(artifactsBlock.key)
        turn.artifactsKey = artifactsBlock.key
      }
      if (metaBlock) {
        newBlocks.push(metaBlock)
        turn.blockKeys.push(metaBlock.key)
        turn.metaKey = metaBlock.key
      }
    }

    list.splice(startIdx, oldCount, newBlocks)
  }

  return {
    snapshot: () => list.snapshot(),
    advance(state, rawOptions = {}) {
      const opts: Required<ClaudeAdvanceOptions> = {
        showAutomaticFeeds: rawOptions.showAutomaticFeeds ?? false,
        hasLive: rawOptions.hasLive ?? false,
        inflight: rawOptions.inflight ?? false,
        reserve: rawOptions.reserve ?? false,
        forkable: rawOptions.forkable ?? false,
        hasSession: rawOptions.hasSession ?? true
      }

      const { messages, transcriptChanges } = state
      const changes = changesSince(transcriptChanges, cursor)
      const optionsChanged =
        opts.showAutomaticFeeds !== prevShowAutomaticFeeds ||
        opts.hasLive !== prevHasLive ||
        opts.inflight !== prevInflight ||
        opts.reserve !== prevReserve ||
        opts.forkable !== prevForkable ||
        opts.hasSession !== hasSession

      if (changes !== 'reset' && changes.length === 0 && !optionsChanged && cursor !== undefined) {
        return list.snapshot()
      }

      const mustRebuild =
        changes === 'reset' ||
        changes.some((c) => c.kind === 'reset') ||
        opts.showAutomaticFeeds !== prevShowAutomaticFeeds ||
        opts.hasSession !== hasSession
      hasSession = opts.hasSession

      if (mustRebuild) {
        messageOrderFor(state, true)
        const snap = rebuildAll(messages, opts)
        cursor = { lineage: transcriptChanges.lineage, revision: transcriptChanges.revision }
        prevShowAutomaticFeeds = opts.showAutomaticFeeds
        prevHasLive = opts.hasLive
        prevInflight = opts.inflight
        prevReserve = opts.reserve
        prevForkable = opts.forkable
        return snap
      }

      const preservesTail =
        !optionsChanged &&
        changes.length > 0 &&
        changes.every((change) => change.kind === 'prepend') &&
        previousLastUser !== undefined &&
        previousLastAssistant !== undefined

      if (changes.length > 0) {
        const previouslyPublished = list.snapshot()
        const order = messageOrderFor(state, true)
        const folded = foldChanges(changes)
        const lateResultTools = new Set<string>()

        // 1. Handle T-preserving prepends first (O(prepended) + 1 boundary block — z6)
        const exposedBoundaries = new Set<TurnGroup>()
        const retiredKeys = new Set<string>()
        const { prependedIds, appendedIds, relocatedIds } = changedMessageLocations(changes)
        const affectedTurns = new Set<TurnGroup>()
        for (const id of relocatedIds) {
          const old = msgToTurn.get(id)
          if (!old) continue
          for (const key of old.blockKeys) retiredKeys.add(key)
          old.messageIds = old.messageIds.filter((member) => member !== id)
          msgToTurn.delete(id)
          affectedTurns.add(old)
          // Withdraw the old block before the same identity is inserted elsewhere.
          rebuildSingleTurn(old, opts, undefined, previouslyPublished)
        }
        if (prependedIds.length > 0) {
          const prependedMsgs: Message[] = []
          for (const id of prependedIds) {
            const pos = order.messagePosition(id)
            if (pos >= 0 && messages[pos]) {
              const m = messages[pos]
              messageById.set(m.id, m)
              const vis = filterVisibleMessage(m, opts.showAutomaticFeeds)
              visibleById.set(m.id, vis)
              for (const id of indexMessageToolParts(m, 0, order)) lateResultTools.add(id)
              if (vis) prependedMsgs.push(vis)
            }
          }
          if (prependedMsgs.length > 0) {
            const prefixGrouped: { role: 'user' | 'assistant'; messages: Message[] }[] = []
            for (const m of prependedMsgs) {
              const prev = prefixGrouped[prefixGrouped.length - 1]
              const prevM = prev?.messages[prev.messages.length - 1]
              if (!prev || prev.role !== m.role || isTurnStart(prevM, m)) {
                prefixGrouped.push({ role: m.role, messages: [m] })
              } else {
                prev.messages.push(m)
              }
            }
            const prefixBlocks: ClaudeBlock[] = []
            const prefixTurns: TurnGroup[] = []
            const seenTools = new Set<string>()
            for (const g of prefixGrouped) {
              const firstId = g.messages[0].id
              const tr: TurnGroup = {
                id: firstId,
                role: g.role,
                messageIds: g.messages.map((m) => m.id),
                blockKeys: []
              }
              for (const m of g.messages) msgToTurn.set(m.id, tr)
              const isFirst = prefixBlocks.length === 0
              if (g.role === 'user') {
                const userPartKeys = g.messages.map((m) => userBlockKey(m.id))
                const key = userBlockKey(firstId)
                prefixBlocks.push(
                  allocated({
                    kind: 'user',
                    key,
                    messageId: firstId,
                    partKeys: userPartKeys,
                    turn: { role: 'user', messages: g.messages, startIndex: 0 },
                    gap: isFirst ? 0 : 24,
                    reserveTarget: false
                  })
                )
                tr.blockKeys.push(key)
              } else if (mode === 'work' && hasResponseBoundary(g.messages)) {
                const wb = buildWorkTurnBlocks(g.messages, firstId, isFirst, [])
                for (const b of wb) {
                  prefixBlocks.push(b)
                  tr.blockKeys.push(b.key)
                }
                const { artifactsBlock, metaBlock } = buildTurnArtifactsAndMeta(
                  g.messages,
                  firstId,
                  false,
                  false,
                  false,
                  wb.length > 0
                )
                if (artifactsBlock) {
                  prefixBlocks.push(artifactsBlock)
                  tr.blockKeys.push(artifactsBlock.key)
                  tr.artifactsKey = artifactsBlock.key
                }
                if (metaBlock) {
                  prefixBlocks.push(metaBlock)
                  tr.blockKeys.push(metaBlock.key)
                  tr.metaKey = metaBlock.key
                }
              } else {
                for (const block of buildCodeTurnBlocks(g.messages, isFirst, seenTools)) {
                  prefixBlocks.push(block)
                  tr.blockKeys.push(block.key)
                }
                const { artifactsBlock, metaBlock } = buildTurnArtifactsAndMeta(
                  g.messages,
                  firstId,
                  false,
                  false,
                  false,
                  tr.blockKeys.length > 0
                )
                if (artifactsBlock) {
                  prefixBlocks.push(artifactsBlock)
                  tr.blockKeys.push(artifactsBlock.key)
                  tr.artifactsKey = artifactsBlock.key
                }
                if (metaBlock) {
                  prefixBlocks.push(metaBlock)
                  tr.blockKeys.push(metaBlock.key)
                  tr.metaKey = metaBlock.key
                }
              }
              prefixTurns.push(tr)
            }

            // Update boundary gap of old first block (at most 1 block)
            const curSnap = list.snapshot()
            if (curSnap.count > 0 && prefixBlocks.length > 0) {
              const oldFirst = curSnap.blockAt(0)
              if (oldFirst.gap === 0) {
                list.splice(0, 1, [{ ...oldFirst, gap: 24 }])
                if (onAllocate) onAllocate(list.snapshot().blockAt(0))
              }
              list.splice(0, 0, prefixBlocks)
            } else if (prefixBlocks.length > 0) {
              list.splice(0, 0, prefixBlocks)
            }
            if (turns[0] && prefixTurns.at(-1)?.role === turns[0].role)
              exposedBoundaries.add(turns[0])
            turns = [...prefixTurns, ...turns]
          }
        }

        // 2. Process remaining folded changes (append, replace, remove)
        const prependedSet = new Set(prependedIds)
        // Re-added IDs may have first appeared before other appended IDs in the fold.
        const ordered = new Map(folded)
        for (const id of appendedIds) ordered.delete(id)
        for (const id of appendedIds) ordered.set(id, 0)
        const partsFromByMsg = new Map<string, number>()

        for (const [id, partsFrom] of ordered) {
          if (prependedSet.has(id)) continue
          const pos = order.messagePosition(id)
          if (pos < 0) {
            // Removed message (z3)
            const removedTools = retractMessageToolResults(id, 0)
            for (const tid of removedTools) lateResultTools.add(tid)
            messageById.delete(id)
            visibleById.delete(id)
            segmentCaches.delete(id)
            textRefsByMessage.delete(id)
            const tr = msgToTurn.get(id)
            if (tr) {
              msgToTurn.delete(id)
              tr.messageIds = tr.messageIds.filter((mid) => mid !== id)
              affectedTurns.add(tr)
            }
            continue
          }

          const msg = messages[pos]
          const prevTurn = msgToTurn.get(id)
          for (const toolId of indexMessageToolParts(msg, partsFrom, order))
            lateResultTools.add(toolId)

          const previousMessage = messageById.get(id)
          if (previousMessage && previousMessage !== msg && msg.role === 'assistant') {
            if (mode === 'work')
              workEdits.set(msg, { previous: new WeakRef(previousMessage), from: partsFrom })
            scanMessage(msg, previousMessage, partsFrom)
          }
          messageById.set(id, msg)
          const vis = filterVisibleMessage(msg, opts.showAutomaticFeeds)
          visibleById.set(id, vis)
          partsFromByMsg.set(id, partsFrom)

          if (prevTurn) {
            // Existing message replaced in place
            // Fast path: if only a late tool_result was added to a code-mode message that doesn't own that tool,
            // we don't even need to rebuild this message's turn if its visible parts didn't change!
            affectedTurns.add(prevTurn)
          } else if (vis) {
            // Newly appended message
            const lastTurn = turns[turns.length - 1]
            const lastMsg = lastTurn
              ? visibleById.get(lastTurn.messageIds[lastTurn.messageIds.length - 1])
              : undefined
            if (lastTurn && lastTurn.role === vis.role && !isTurnStart(lastMsg, vis)) {
              lastTurn.messageIds.push(vis.id)
              msgToTurn.set(vis.id, lastTurn)
              affectedTurns.add(lastTurn)
            } else {
              const newTurn: TurnGroup = {
                id: vis.id,
                role: vis.role,
                messageIds: [vis.id],
                blockKeys: []
              }
              msgToTurn.set(vis.id, newTurn)
              turns.push(newTurn)
              affectedTurns.add(newTurn)
            }
          }
        }

        for (const toolId of lateResultTools) {
          const previous = toolOwnerBlockKey.get(toolId)
          const next = toolInputs.firstOwner(toolId)
          if (!previous || previous.messageId === next) continue
          toolOwnerBlockKey.delete(toolId)
          const oldTurn = msgToTurn.get(previous.messageId)
          const newTurn = next === undefined ? undefined : msgToTurn.get(next)
          if (oldTurn) affectedTurns.add(oldTurn)
          if (newTurn) affectedTurns.add(newTurn)
        }
        // A late answer can show a hidden question row, and a retracted one can hide it.
        for (const toolId of lateResultTools) {
          const ask = askVisibility.get(toolId)
          if (!ask) continue
          const call = withToolState(ask.call, toolResults.get(toolId), toolInputs.latest(toolId))
          if (askHasExchange(call) === ask.shown) continue
          const owner = msgToTurn.get(ask.messageId)
          if (owner) affectedTurns.add(owner)
        }

        // Empty turns can expose two adjacent fragments of one role. Rebuild the
        // merged range once, including both old sets of keys in its splice.
        for (const tr of [...affectedTurns]) {
          if (tr.messageIds.length !== 0) continue
          for (const key of tr.blockKeys) retiredKeys.add(key)
          rebuildSingleTurn(tr, opts)
          affectedTurns.delete(tr)
          const at = turns.at(-1) === tr ? turns.length - 1 : turns.indexOf(tr)
          turns.splice(at, 1)
          const next = turns[at]
          if (next) exposedBoundaries.add(next)
        }
        for (const right of exposedBoundaries) {
          const at = turns.at(-1) === right ? turns.length - 1 : turns.indexOf(right)
          const left = turns[at - 1]
          if (!left || left.role !== right.role) continue
          left.messageIds = left.messageIds.concat(right.messageIds)
          left.blockKeys = left.blockKeys.concat(right.blockKeys)
          for (const id of right.messageIds) msgToTurn.set(id, left)
          right.blockKeys = []
          right.messageIds = []
          turns.splice(at, 1)
          affectedTurns.delete(right)
          affectedTurns.add(left)
        }
        let affectedActivities: MultiPartGroupRef[] | undefined
        if (mode === 'work' && (exposedBoundaries.size || relocatedIds.size)) {
          for (const tr of affectedTurns) for (const key of tr.blockKeys) retiredKeys.add(key)
          const indices = Array.from(retiredKeys, (key) => previouslyPublished.indexOf(key))
            .filter((at) => at >= 0)
            .sort((a, b) => a - b)
          affectedActivities = indices.flatMap((at) =>
            extractActivityRefs(previouslyPublished, at, 1)
          )
        }
        for (const tr of affectedTurns) {
          rebuildSingleTurn(tr, opts, partsFromByMsg, previouslyPublished, affectedActivities)
        }

        // Update first block gap if turn 0 was removed
        const afterSnap = list.snapshot()
        if (afterSnap.count > 0) {
          const first = afterSnap.blockAt(0)
          if (first.gap !== 0) {
            list.splice(0, 1, [allocated({ ...first, gap: 0 })])
          }
        }

        // Propagate late tool results & duplicate call input updates to original owner blocks (z4)
        for (const toolRunId of lateResultTools) {
          const ownerMsgId = order.toolCallOwner(toolRunId)
          if (ownerMsgId) {
            updateToolBlockInPlace(toolRunId)
          }
        }
      }

      // 3. Refresh last-turn flags (reserveTarget, forkable, inflight meta, live block)
      if (!preservesTail) refreshLastTurnFlags(opts)

      cursor = { lineage: transcriptChanges.lineage, revision: transcriptChanges.revision }
      prevShowAutomaticFeeds = opts.showAutomaticFeeds
      prevHasLive = opts.hasLive
      prevInflight = opts.inflight
      prevReserve = opts.reserve
      prevForkable = opts.forkable
      return list.snapshot()
    }
  }
}
