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
