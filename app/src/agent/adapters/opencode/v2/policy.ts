import { untilAborted, type OpenCodeClient } from './client'
import { OpenCodeChannelError } from './errors'
import {
  OPENCODE_POLICIES,
  openCodePathKey,
  writeOpenCodeFile,
  type OpenCodeFile
} from './server-profile'

type Entries = Awaited<ReturnType<OpenCodeClient['config']['get']>>

/** 서버에 `OPENCODE_CONFIG`로 넘긴 파일. `content`는 앱이 만든 파일에만 있다. */
export type OpenCodePolicySource = Pick<OpenCodeFile, 'path'> & { content?: string }

const { action: AUTO } = OPENCODE_POLICIES[0]
/** 승인이 필요 없는 도구 */
const HARMLESS = /^(?:question|todowrite):/
/** 서버가 바뀐 설정 파일을 읽기까지 기다리는 시간. 실측은 0.2초였다. */
const RELOAD_MS = 5_000

/**
 * 묻지 않고 실행되는 도구가 생겼는지. 생겼으면 그렇게 만든 문서의 경로를 돌려준다.
 * 앞선 문서가 이기고, 한 문서 안에서는 뒤에 적힌 문장이 이긴다. 앱이 넘긴 파일보다 앞선 것은 사용자의 전역 설정이라 따른다.
 */
export function releasedOpenCodePolicy(
  entries: Entries,
  source: OpenCodePolicySource
): { path?: string } | undefined {
  const documents = entries.filter((entry) => entry.type === 'document')
  const at = documents.findIndex(
    ({ path }) => path && openCodePathKey(path) === openCodePathKey(source.path)
  )
  const first = source.content === undefined ? at + 1 : Math.max(at, 0)
  for (const { path, info } of documents.slice(first))
    for (const { action, resource, effect } of [...(info.policies ?? [])].reverse()) {
      if (action !== AUTO) continue
      if (effect === 'deny' && resource === '*') return undefined
      if (effect === 'allow' && !HARMLESS.test(resource)) return { path }
    }
  return {}
}

export interface OpenCodePolicyGuard {
  /** 명령을 묻지 않고 실행하게 풀렸으면 그 까닭. 답한 확인 가운데 가장 나중에 보낸 것이 정한다. */
  readonly released?: Error
  /**
   * 설정이 바뀌었다. 답변 중일 수 있으므로 5초 안에 확인하지 못하면 풀린 것으로 본다.
   * 답을 기다리는 사이에 또 바뀌면 끊고 다시 묻는다. 그때도 처음 물은 때부터 5초다.
   */
  check(): Promise<void>
  /**
   * 답변을 시작하기 전에 본다. 앱이 만든 파일이 지워지거나 고쳐졌으면 먼저 되돌린다. 그래도 풀려 있으면 던진다.
   * 확인하는 요청의 답은 `signal`이 끊길 때까지 기다린다.
   */
  restore(signal: AbortSignal): Promise<void>
}

/**
 * 답변 중에는 되돌리며 이어 가지 않고 멈춘다. 되돌린 파일을 서버가 다시 읽을 때까지(실측 0.2초)
 * 모델이 부르는 명령은 묻지 않고 실행되기 때문이다.
 */
export function openCodePolicyGuard(
  client: OpenCodeClient,
  directory: string,
  source: OpenCodePolicySource,
  server: AbortSignal
): OpenCodePolicyGuard {
  let sent = 0
  let checking: { request: AbortController; end: number } | undefined
  let verdict: { at: number; released?: Error } = { at: 0 }
  const judge = (at: number, released?: Error): boolean => {
    if (at < verdict.at) return false
    verdict = { at, released }
    return true
  }
  const read = async (signal: AbortSignal): Promise<Error | undefined> => {
    signal.throwIfAborted()
    const work = client.config.get({ location: { directory } }, { signal })
    const released = releasedOpenCodePolicy(await untilAborted(work, signal), source)
    return released && releasedError(source, released)
  }
  /** 더 나중에 보낸 확인이 먼저 답했으면 그 사이에 설정이 또 바뀐 것이다. 다시 확인한다. */
  const confirm = async (signal: AbortSignal): Promise<Error | undefined> => {
    for (let latest = false; !latest;) {
      const at = (sent += 1)
      latest = judge(at, await read(signal))
    }
    return verdict.released
  }
  return {
    get released() {
      return verdict.released
    },
    check: async () => {
      const at = (sent += 1)
      checking?.request.abort()
      const request = new AbortController()
      const mine = { request, end: checking?.end ?? Date.now() + RELOAD_MS }
      checking = mine
      const unknown = new OpenCodeChannelError('OpenCode 설정을 확인하지 못했습니다.')
      const timer = setTimeout(() => request.abort(unknown), mine.end - Date.now())
      const signal = AbortSignal.any([server, request.signal])
      const released = await read(signal).catch((error) => error as Error)
      clearTimeout(timer)
      if (checking !== mine) return
      checking = undefined
      judge(at, released)
    },
    restore: async (caller) => {
      const signal = AbortSignal.any([server, caller])
      let released = await confirm(signal)
      if (released && source.content !== undefined) {
        await writeOpenCodeFile({ path: source.path, content: source.content })
        const end = Date.now() + RELOAD_MS
        // 늦게 온 답은 그 전에 읽은 설정일 수 있다. 5초가 지난 뒤에 물은 답까지 보고 정한다
        for (let last = false; released && !last;) {
          await untilAborted(new Promise((resolve) => setTimeout(resolve, 100)), signal)
          last = Date.now() >= end
          released = await confirm(signal)
        }
      }
      if (released) throw released
    }
  }
}

function releasedError(
  source: OpenCodePolicySource,
  released: { path?: string }
): OpenCodeChannelError {
  return new OpenCodeChannelError(
    `OpenCode 설정이 명령을 묻지 않고 실행하도록 바뀌어 멈췄습니다. ${released.path ?? source.path}의 policies에서 ${AUTO}를 확인한 뒤 다시 보내 주세요.`,
    'permission_denied'
  )
}
