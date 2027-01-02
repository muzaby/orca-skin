import { OpenCode, type OpenCodeClient, type OpenCodeEvent } from '@opencode/client'

export type { OpenCodeClient, OpenCodeEvent }

/** 앱이 만든 서버의 계정 — 0369 C-09. */
export function createOpenCodeClient(options: {
  url: string
  password: string
  fetchImpl: typeof fetch
}): OpenCodeClient {
  const credentials = Buffer.from(`opencode:${options.password}`).toString('base64')
  return OpenCode.make({
    baseUrl: options.url,
    headers: { authorization: `Basic ${credentials}` },
    fetch: options.fetchImpl
  })
}

/** `signal`이 끊기면 답을 기다리지 않는다. 보낸 요청은 서버가 그대로 처리할 수 있다. */
export function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  const aborted = Promise.withResolvers<never>()
  const stop = (): void => aborted.reject(signal.reason)
  if (signal.aborted) stop()
  else signal.addEventListener('abort', stop, { once: true })
  return Promise.race([aborted.promise, work]).finally(() =>
    signal.removeEventListener('abort', stop)
  )
}
