import { afterEach, expect, it, vi } from 'vitest'
import type { OpenCodeEvent } from './client'
import { OpenCodeTextFeed } from './text-feed'
import { setRootLogger } from '../../../../node/infra/log/registry'
import type { AppLogger } from '../../../../node/infra/log/log-manager'

afterEach(() => setRootLogger(null))
const event = (step: string, data: object): OpenCodeEvent =>
  ({
    type: `session.text.${step}`,
    data: { assistantMessageID: 'm', ordinal: 0, ...data }
  }) as never

it.each([
  ['보낸 것과 이어지지 않으면 내보내지 않고 기록한다', '다른 글', 1],
  ['보낸 것보다 짧으면 아직 덜 온 것이다', '가', 0]
])('%s', (_name, text, warnings) => {
  const warn = vi.fn()
  const logger = { warn, child: () => logger } as unknown as AppLogger
  setRootLogger(logger)
  const sent: string[] = []
  const feed = new OpenCodeTextFeed({
    read: async () => [],
    emit: (_, added) => void sent.push(added)
  })
  feed.apply(event('started', {}))
  feed.apply(event('delta', { delta: '가나' }))
  feed.apply(event('ended', { text }))
  expect(sent).toEqual(['가나'])
  expect(warn).toHaveBeenCalledTimes(warnings)
  expect(JSON.stringify(warn.mock.calls)).not.toContain('다른 글')
})
