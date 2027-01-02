// ACP v2 `session/prompt` 의 내용 블록 ↔ 처리기의 턴 입력(0353 · ADR-021). 처리기는 턴 입력을 블록으로 보내고,
// 어댑터는 블록을 같은 턴 입력으로 되돌려 지금과 같은 하네스 입력(Claude 내용 블록 · OpenCode 파트)을 만든다.
//
// 규칙:
// - 본문은 첫 text 블록이다(text 블록이 여럿이면 빈 줄로 잇는다).
// - 텍스트 첨부는 `resource_link`(uri = 파일 URL), 이미지 첨부는 `image`(base64 · uri = 경로가 있으면 파일 URL)다.
//   ACP 필드가 없는 첨부 값(id·출처·경로 원문·sha256)은 블록 `_meta["com.orcinus-orca/attachment"]` 에 원형으로 싣는다.
// - 요구 앵커는 요청 `_meta["com.orcinus-orca/requirements"]` 다.
// - 뒤따르는 prompt 의 앞 입력(프렐류드)은 요청 `_meta["com.orcinus-orca/prelude"]` 다 — 연결은 prompt 를 하나씩 배달하므로
//   한 묶음의 끝을 어댑터가 알 수 있게 싣는다(ADR-030).
// - 그 밖 블록(`resource` 등)은 받지 않는다 — `ACP_INVALID_PARAMS`.

import { fileURLToPath, pathToFileURL } from 'node:url'
import type { AcpContentBlock, AcpPromptRequest, AcpPromptResponse } from '../../../shared/acp/v2'
import type { DiffRequirementAnchor } from '../../../shared/ipc'
import type { AcpLifecycle } from './acp-lifecycle'
import {
  ACP_INTERNAL_ERROR,
  ACP_INVALID_PARAMS,
  ACP_REQUEST_CANCELLED,
  AcpPortError,
  acpPromptUnsentError
} from './acp-port'
import type { ExtractedAttachmentImage, ExtractedAttachmentText } from './turn'

export const ACP_ATTACHMENT_META = 'com.orcinus-orca/attachment'
export const ACP_REQUIREMENTS_META = 'com.orcinus-orca/requirements'
export const ACP_PRELUDE_META = 'com.orcinus-orca/prelude'

/** 처리기의 턴 입력 — 어댑터가 하네스 입력을 만드는 네 값이다. */
export interface AcpPromptInput {
  text: string
  attachmentTexts?: ExtractedAttachmentText[]
  attachmentImages?: ExtractedAttachmentImage[]
  requirements?: DiffRequirementAnchor[]
}

/** 블록 `_meta` 의 첨부 원형 — 블록 본문에 이미 있는 base64 는 다시 싣지 않는다. */
const attachmentMeta = (value: object): { _meta: Record<string, unknown> } => ({
  _meta: {
    [ACP_ATTACHMENT_META]: Object.fromEntries(
      Object.entries(value).filter(([key]) => key !== 'data')
    )
  }
})

/** 턴 입력 → `session/prompt` 요청. 본문 text 블록이 늘 첫째다. `prelude` 면 뒤따르는 prompt 의 앞 입력이다. */
export function acpPromptRequest(
  sessionId: string,
  input: AcpPromptInput,
  idempotencyKey?: string,
  prelude = false
): AcpPromptRequest {
  const blocks: [AcpContentBlock, ...AcpContentBlock[]] = [{ type: 'text', text: input.text }]
  for (const image of input.attachmentImages ?? [])
    blocks.push({
      type: 'image',
      data: image.data,
      mimeType: image.mimeType,
      ...(image.path ? { uri: pathToFileURL(image.path).href } : {}),
      ...attachmentMeta(image)
    })
  for (const file of input.attachmentTexts ?? [])
    blocks.push({
      type: 'resource_link',
      uri: pathToFileURL(file.path).href,
      name: file.name,
      mimeType: file.mimeType,
      ...(file.sizeBytes !== undefined ? { size: file.sizeBytes } : {}),
      ...attachmentMeta(file)
    })
  const meta = {
    ...(input.requirements?.length ? { [ACP_REQUIREMENTS_META]: input.requirements } : {}),
    ...(prelude ? { [ACP_PRELUDE_META]: true } : {})
  }
  return {
    sessionId,
    prompt: blocks,
    ...(idempotencyKey !== undefined ? { idempotencyKey } : {}),
    ...(Object.keys(meta).length > 0 ? { _meta: meta } : {})
  }
}

const attachmentOf = (block: { _meta?: Record<string, unknown> | null }): Record<string, unknown> =>
  (block._meta?.[ACP_ATTACHMENT_META] as Record<string, unknown> | undefined) ?? {}

/** `session/prompt` 요청 → 턴 입력. 받지 않는 블록은 `ACP_INVALID_PARAMS`. */
export function acpPromptInput(
  request: Pick<AcpPromptRequest, 'prompt' | '_meta'>
): AcpPromptInput {
  const texts: string[] = []
  const attachmentTexts: ExtractedAttachmentText[] = []
  const attachmentImages: ExtractedAttachmentImage[] = []
  for (const block of request.prompt) {
    if (block.type === 'text') texts.push(block.text)
    else if (block.type === 'image') {
      const known = attachmentOf(block)
      attachmentImages.push({
        id: String(known.id ?? block.uri ?? `image-${attachmentImages.length}`),
        name: String(known.name ?? 'image'),
        sourceKind: (known.sourceKind as ExtractedAttachmentImage['sourceKind']) ?? 'dialog',
        ...known,
        mimeType: block.mimeType,
        data: block.data
      } as ExtractedAttachmentImage)
    } else if (block.type === 'resource_link') {
      const known = attachmentOf(block)
      attachmentTexts.push({
        id: String(known.id ?? block.uri),
        sourceKind: (known.sourceKind as ExtractedAttachmentText['sourceKind']) ?? 'dialog',
        path: typeof known.path === 'string' ? known.path : fileURLToPath(block.uri),
        ...known,
        name: block.name,
        mimeType: block.mimeType ?? 'text/plain'
      } as ExtractedAttachmentText)
    } else
      throw new AcpPortError({
        code: ACP_INVALID_PARAMS,
        message: `지원하지 않는 prompt 내용: ${block.type}`
      })
  }
  const requirements = request._meta?.[ACP_REQUIREMENTS_META] as DiffRequirementAnchor[] | undefined
  return {
    text: texts.join('\n\n'),
    ...(attachmentTexts.length ? { attachmentTexts } : {}),
    ...(attachmentImages.length ? { attachmentImages } : {}),
    ...(requirements?.length ? { requirements } : {})
  }
}

/** 넘길 prompt 하나 — 블록에서 되돌린 턴 입력 · 요청 키 · 원래 블록(`user_message` 내용). */
export interface AcpPromptHanding {
  input: AcpPromptInput
  key: string | undefined
  content: AcpContentBlock[]
}

/**
 * 하네스에 넘기기 — prompt 묶음(앞 입력들과 마지막 본 prompt)을 하네스 입력으로 만들어 한 번에 넘기고, 묶음 차례대로
 * 삽입을 기다릴 messageId 를 돌려준다. 묶음은 하네스 메시지 여럿이다(prompt 마다 하나 — ACP: 다른 제출은 다른 id).
 * `handing()` 은 되돌릴 수 없는 넘기기 바로 앞에서 부른다 — 거짓이면 이미 취소된 묶음이라 넘기지 않는다.
 * `signal` 은 넘기기 전 취소(session/cancel)다. 넘기지 못하면 `acpPromptUnsentError` 로 던진다. 채널이 닫혀
 * 하네스 스트림이 그 실패를 알리면 `ACP_PROMPT_UNSENT` 없는 `AcpPortError` 를 던진다.
 */
export type AcpPromptHand = (
  group: AcpPromptHanding[],
  control: { signal: AbortSignal; handing(): boolean }
) => Promise<string[]>

export interface AcpPromptQueue {
  /**
   * `session/prompt` — 받은 차례대로 넘긴다. 앞 입력 표지(`ACP_PRELUDE_META`)가 붙은 prompt 는 그 뒤 첫 표지 없는 prompt 와 한
   * 묶음이고, 그 prompt 가 올 때까지 기다린다. 삽입 뒤에만 messageId 로 풀린다. 같은 `idempotencyKey` 는 같은 응답을 받고 두 번
   * 넘기지 않는다.
   */
  prompt(request: AcpPromptRequest): Promise<AcpPromptResponse>
  /** 아직 넘기지 않은 prompt 를 바로 거부한다(`ACP_REQUEST_CANCELLED` · `retry`) — session/cancel. */
  cancelUnsent(): void
}

type Entry = {
  handing: AcpPromptHanding
  prelude: boolean
  resolve(response: Promise<AcpPromptResponse>): void
  reject(error: unknown): void
}

const portError = (error: unknown): AcpPortError =>
  error instanceof AcpPortError
    ? error
    : acpPromptUnsentError(
        'failed',
        ACP_INTERNAL_ERROR,
        error instanceof Error ? error.message : String(error),
        error
      )

/** 어댑터 채널마다 하나 — 차례·묶음·같은 키·넘기기 전 취소를 한 곳에서 지킨다(0353). */
export function createAcpPromptQueue(
  lifecycle: Pick<AcpLifecycle, 'inserted'>,
  hand: AcpPromptHand
): AcpPromptQueue {
  // 키 없는 prompt(undefined)는 넣지 않는다 — 찾아도 없다.
  const keys = new Map<string | undefined, Promise<AcpPromptResponse>>()
  const waiting: Entry[] = []
  // 넘기는 중인 묶음 — 넘기기 전(handed 거짓)이면 취소가 거부한다.
  let current: { entries: Entry[]; controller: AbortController; handed: boolean } | undefined
  let draining = false
  // 다음 묶음 — 앞 입력들과 그 뒤 첫 본 prompt. 본 prompt 가 아직 오지 않았으면 없다.
  const nextGroup = (): Entry[] | undefined => {
    const main = waiting.findIndex((entry) => !entry.prelude)
    return main < 0 ? undefined : waiting.splice(0, main + 1)
  }

  const drain = async (): Promise<void> => {
    for (let entries = nextGroup(); entries; entries = nextGroup()) {
      const group = { entries, controller: new AbortController(), handed: false }
      current = group
      try {
        const ids = await hand(
          group.entries.map((entry) => entry.handing),
          {
            signal: group.controller.signal,
            handing: () => {
              // 취소(cancelUnsent)는 묶음의 신호를 끊는다.
              if (group.controller.signal.aborted) return false
              group.handed = true
              return true
            }
          }
        )
        // 넘기기 전에 취소된 묶음은 이미 거부했다 — 아래 resolve·reject 는 아무 일도 하지 않는다.
        group.entries.forEach((entry, index) => {
          const id = ids[index]
          if (id === undefined)
            entry.reject(
              acpPromptUnsentError('failed', ACP_INTERNAL_ERROR, 'prompt 를 넘기지 못했다')
            )
          else entry.resolve(lifecycle.inserted(id))
        })
      } catch (error) {
        // 넘긴 뒤의 실패는 어댑터가 정한 길을 따른다.
        for (const entry of group.entries) entry.reject(portError(error))
      } finally {
        current = undefined
      }
    }
    draining = false
  }

  return {
    prompt(request) {
      const key = request.idempotencyKey ?? undefined
      const known = keys.get(key)
      if (known) return known
      const result = Promise.withResolvers<AcpPromptResponse>()
      try {
        waiting.push({
          handing: { input: acpPromptInput(request), key, content: request.prompt },
          prelude: request._meta?.[ACP_PRELUDE_META] === true,
          resolve: result.resolve,
          reject: result.reject
        })
        if (!draining) {
          draining = true
          queueMicrotask(() => void drain())
        }
      } catch (error) {
        // 받지 않는 내용 — acpPromptInput 이 던진 오류(-32602 · 파일 URL 이 아닌 uri)다.
        result.reject(
          acpPromptUnsentError('failed', ACP_INVALID_PARAMS, (error as Error).message, error)
        )
      }
      if (key !== undefined) {
        keys.set(key, result.promise)
        result.promise.catch(() => {
          // 오류는 키를 남기지 않는다 — 같은 키로 다시 보낼 수 있다(ACP v2 prompt lifecycle).
          if (keys.get(key) === result.promise) keys.delete(key)
        })
      }
      return result.promise
    },
    cancelUnsent() {
      const entries = waiting.splice(0)
      if (current && !current.handed) {
        entries.unshift(...current.entries)
        current.controller.abort()
        current = undefined
      }
      for (const entry of entries)
        entry.reject(acpPromptUnsentError('retry', ACP_REQUEST_CANCELLED, '넘기기 전에 취소했다'))
    }
  }
}
