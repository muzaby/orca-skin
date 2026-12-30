import type { OpenCodeClient } from './client'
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
  /** 정책이 풀렸으면 던진다. */
  check(): Promise<void>
  /** 답변을 시작하기 전에 본다. 앱이 만든 파일이 지워지거나 고쳐졌으면 먼저 되돌린다. */
  restore(signal?: AbortSignal): Promise<void>
}

/**
 * 답변 중에는 되돌리며 이어 가지 않고 멈춘다. 되돌린 파일을 서버가 다시 읽을 때까지(실측 0.2초)
 * 모델이 부르는 명령은 묻지 않고 실행되기 때문이다.
 */
export function openCodePolicyGuard(
  client: OpenCodeClient,
  directory: string,
  source: OpenCodePolicySource,
  signal: AbortSignal
): OpenCodePolicyGuard {
  const read = (
    end: number,
    caller?: AbortSignal,
    fallback?: { path?: string }
  ): Promise<{ path?: string } | undefined> =>
    readPolicy(client, directory, source, end, signal, caller, fallback)
  const accept = (released?: { path?: string }): void => {
    if (released) throw releasedError(source, released)
  }
  return {
    check: async () => accept(await read(Date.now() + RELOAD_MS)),
    restore: async (caller) => {
      const end = Date.now() + RELOAD_MS
      let released = await read(end, caller)
      if (released && source.content !== undefined) {
        signal.throwIfAborted()
        caller?.throwIfAborted()
        await writeOpenCodeFile({ path: source.path, content: source.content })
        while (released && Date.now() < end) {
          await sleepPolicy(100, end, signal, caller)
          released = await read(end, caller, released)
        }
      }
      accept(released)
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

function abortWatch(
  server: AbortSignal,
  caller?: AbortSignal
): { promise: Promise<never>; dispose(): void } {
  const signals = caller ? [server, caller] : [server]
  let listeners: [AbortSignal, () => void][] = []
  const promise = new Promise<never>((_resolve, reject) => {
    listeners = signals.map((target) => {
      const onAbort = (): void => reject(target.reason)
      target.addEventListener('abort', onAbort, { once: true })
      return [target, onAbort]
    })
  })
  promise.catch(() => undefined)
  return {
    promise,
    dispose: () => {
      for (const [target, onAbort] of listeners) target.removeEventListener('abort', onAbort)
    }
  }
}

async function readPolicy(
  client: OpenCodeClient,
  directory: string,
  source: OpenCodePolicySource,
  end: number,
  server: AbortSignal,
  caller?: AbortSignal,
  fallback?: { path?: string }
): Promise<{ path?: string } | undefined> {
  server.throwIfAborted()
  caller?.throwIfAborted()
  const local = new AbortController()
  const combined = AbortSignal.any(caller ? [server, caller, local.signal] : [server, local.signal])
  const work = client.config.get({ location: { directory } }, { signal: combined })
  work.catch(() => undefined)
  const aborted = abortWatch(server, caller)
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(
      () => {
        local.abort()
        resolve('timeout')
      },
      Math.max(0, end - Date.now())
    )
  })
  let result: Entries | 'timeout'
  try {
    result = await Promise.race([work, timeout, aborted.promise])
  } finally {
    clearTimeout(timer)
    aborted.dispose()
  }
  if (result === 'timeout')
    throw fallback
      ? releasedError(source, fallback)
      : new OpenCodeChannelError('OpenCode 설정을 확인하지 못했습니다.')
  return releasedOpenCodePolicy(result, source)
}

async function sleepPolicy(
  ms: number,
  end: number,
  server: AbortSignal,
  caller?: AbortSignal
): Promise<void> {
  server.throwIfAborted()
  caller?.throwIfAborted()
  const aborted = abortWatch(server, caller)
  let timer: ReturnType<typeof setTimeout> | undefined
  const wait = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, Math.min(ms, Math.max(0, end - Date.now())))
  })
  try {
    await Promise.race([wait, aborted.promise])
  } finally {
    clearTimeout(timer)
    aborted.dispose()
  }
}
