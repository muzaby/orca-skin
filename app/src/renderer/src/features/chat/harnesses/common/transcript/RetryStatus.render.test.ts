// 0367 VP-10 · MD-04 — 재시도 안내 한 줄(단위 시험): 몇 번째인지와 사유, 없으면 아무것도 그리지 않는다.

import { load } from 'cheerio'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import type { ChatState } from '../../../reducer/chatReducer'
import { installChatStoreHarness } from '../../../store/chatStore.testHarness'
import { RetryStatus } from './RetryStatus'

vi.mock('../../../store/chatStore', async (original) => {
  const module = await original<typeof import('../../../store/chatStore')>()
  return {
    ...module,
    useChatSession: (select: (state: ReturnType<typeof module.getActiveChatSession>) => unknown) =>
      select(module.getActiveChatSession())
  }
})

it.each<[string, ChatState['retry'], string]>([
  ['재시도가 없으면', undefined, ''],
  [
    '아는 사유면 그 이름을 붙여',
    { attempt: 2, max: 3, category: 'stream_error' },
    '재시도 2/3 · 스트림 오류'
  ],
  [
    '모르는 사유면 원문을 붙여',
    { attempt: 1, max: 4, category: 'odd' as never },
    '재시도 1/4 · odd'
  ]
])('%s 한 줄로 말한다', (_label, retry, text) => {
  installChatStoreHarness({ retry })
  const markup = renderToStaticMarkup(createElement(RetryStatus))
  expect(load(markup).text()).toBe(text)
})
