import { loadClaudeSdk } from './sdk'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import type { Options, SDKUserMessage } from '@anthropic-ai/claude-agent-sdk'
import { PRODUCT_SLUG } from '../../../shared/product'
import type { DiffRequirementAnchor } from '../../../shared/ipc'
import { formatDiffRequirementsPrompt } from '../common/diff-requirements'
import type { ExtractedAttachmentImage, ExtractedAttachmentText, TurnRequest } from '../common/turn'

const { queryMock, setModel } = vi.hoisted(() => {
  const setModel = vi.fn<(model?: string) => Promise<void>>(async () => undefined)
  return {
    setModel,
    queryMock: vi.fn((args: { prompt: AsyncIterable<SDKUserMessage>; options: Options }) => {
      void args
      // 출력 스트림은 턴이 닫힐 때까지 열려 있다 — 바로 끝나면 구동기가 입력 스트림을 닫아 밀어넣기가 거부된다(SDK 와 같다).
      let end!: () => void
      const ended = new Promise<void>((resolve) => (end = resolve))
      return {
        [Symbol.asyncIterator](): AsyncIterator<never> {
          return {
            next: async () => {
              await ended
              return { done: true, value: undefined as never }
            }
          }
        },
        setModel,
        setPermissionMode: vi.fn(async () => {}),
        interrupt: vi.fn(() => end()),
        close: vi.fn(() => end())
      }
    })
  }
})
vi.mock('@anthropic-ai/claude-agent-sdk', () => ({ query: queryMock }))

import { ClaudeAdapter } from './adapter'
import { sendPrepared } from './prepared.testfixture'
import { connectAcpPeer } from '../common/acp-records.testfixture'
import { methods } from '../common/acp-sdk'

const gateway = { ANTHROPIC_BASE_URL: 'https://llm.example.test' }
const base = (overrides: Partial<TurnRequest> = {}): TurnRequest => ({
  sessionId: null,
  text: 'initial',
  cwd: process.cwd(),
  env: {},
  extensions: { skills: [] },
  ...overrides
})
const textAttachment = (path: string): ExtractedAttachmentText => ({
  id: path,
  name: 'reference.md',
  mimeType: 'text/markdown',
  sourceKind: 'dialog',
  path
})
const image: ExtractedAttachmentImage = {
  id: 'image',
  name: 'screen.png',
  mimeType: 'image/png',
  sourceKind: 'clipboard',
  data: 'QUJD'
}
const requirement: DiffRequirementAnchor = {
  sessionId: 'session',
  baselineCommit: 'abc123',
  filePath: 'src/app.ts',
  oldLine: null,
  newLine: 4,
  hunkHeader: '@@ -1,3 +1,4 @@',
  contextBefore: ['before'],
  contextAfter: ['after'],
  comment: 'rename this',
  createdAt: 1
}

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllEnvs())

describe('0245 AC3 — all three execution model sites and model changes', () => {
  it('normalizes the spawn model without changing env, settings or the request identity', async () => {
    const env = Object.freeze({ ...gateway, CLAUDE_CODE_AUTO_COMPACT_WINDOW: '123456' })
    const req = base({ model: 'gw-opus-4.7', env })
    const live = await sendPrepared(new ClaudeAdapter(), req)
    const options = queryMock.mock.calls[0][0].options
    expect(options.model).toBe('gw-opus-4.7[1m]')
    expect(options.env).toMatchObject(env)
    // 0342 D-004 — 사용자가 창을 정하지 않았으면 spawn env 에만 200K 를 넣는다(요청 객체는 그대로).
    expect(options.env).toHaveProperty('CLAUDE_CODE_MAX_CONTEXT_TOKENS', '200000')
    expect(req.model).toBe('gw-opus-4.7')
    expect(env).toEqual({ ...gateway, CLAUDE_CODE_AUTO_COMPACT_WINDOW: '123456' })
    live.close()
  })

  it('resolves a different alias on every acp.setConfigOption before submitting the next content', async () => {
    const env = {
      ...gateway,
      ANTHROPIC_DEFAULT_OPUS_MODEL: 'gw-opus-4.7',
      ANTHROPIC_DEFAULT_SONNET_MODEL: 'internal-llm'
    }
    const live = await sendPrepared(new ClaudeAdapter(), base({ model: 'sonnet', env }))
    expect(queryMock.mock.calls[0][0].options.model).toBe('sonnet')
    const peer = await connectAcpPeer(live)
    await peer.request(methods.agent.session.setConfigOption, {
      sessionId: 's',
      configId: 'model',
      type: 'id',
      value: 'opus'
    })
    await live.pushTurn!({ text: 'next' })
    await peer.request(methods.agent.session.setConfigOption, {
      sessionId: 's',
      configId: 'model',
      type: 'id',
      value: 'sonnet'
    })
    await live.pushTurn!({ text: 'back' })
    expect(setModel.mock.calls).toEqual([['opus[1m]'], ['sonnet']])
    live.close()
  })

  it('resolves a different model for every LiveTurn.setModel control call', async () => {
    const live = await sendPrepared(
      new ClaudeAdapter(),
      base({ model: 'internal-llm', env: gateway })
    )
    await live.setModel('gw-opus-4.7')
    await live.setModel('claude-opus-4-6')
    await live.setModel('gw-fable-5')
    expect(setModel.mock.calls).toEqual([
      ['gw-opus-4.7[1m]'],
      ['claude-opus-4-6'],
      ['gw-fable-5[1m]']
    ])
    live.close()
  })

  it('passes settings env and settings model into the same resolver at spawn and transition (EP-08)', async () => {
    const settings = {
      model: 'gw-fable-5',
      env: { ...gateway, ANTHROPIC_DEFAULT_OPUS_MODEL: 'gw-opus-4.7' }
    }
    const live = await sendPrepared(
      new ClaudeAdapter(),
      base({
        env: undefined,
        providerSettings: {
          providerKey: 'test',
          provider: 'test',
          sourceRevision: 'test',
          settings
        }
      })
    )
    expect(queryMock.mock.calls[0][0].options.model).toBe('gw-fable-5[1m]')
    await live.setModel('opus')
    expect(setModel).toHaveBeenLastCalledWith('opus[1m]')
    expect(settings).toEqual({
      model: 'gw-fable-5',
      env: { ...gateway, ANTHROPIC_DEFAULT_OPUS_MODEL: 'gw-opus-4.7' }
    })
    live.close()
  })

  it('uses ANTHROPIC_MODEL from the prepared env before settings model (AC20)', async () => {
    const live = await sendPrepared(
      new ClaudeAdapter(),
      base({
        env: { ...gateway, ANTHROPIC_MODEL: 'gw-opus-4.7' },
        providerSettings: {
          providerKey: 'test',
          provider: 'test',
          sourceRevision: 'test',
          settings: { model: 'internal-llm' }
        }
      })
    )
    expect(queryMock.mock.calls[0][0].options.model).toBe('gw-opus-4.7[1m]')
    live.close()
  })

  it('preserves default-model delegation, injects the 200K unknown-model window and no auto-compact override', async () => {
    const live = await sendPrepared(new ClaudeAdapter(), base())
    const options = queryMock.mock.calls[0][0].options
    expect(options).not.toHaveProperty('model')
    // 0245 D-013 — 자동 요약 창은 주입하지 않는다. 0342 D-004 — 모르는 모델 창만 200K 로 고정한다.
    expect(options.env).not.toHaveProperty('CLAUDE_CODE_AUTO_COMPACT_WINDOW')
    expect(options.env).toHaveProperty('CLAUDE_CODE_MAX_CONTEXT_TOKENS', '200000')
    live.close()
  })
})

describe('0245 AC21 — three actual query input paths', () => {
  for (const path of ['initial', 'prelude', 'pushTurn'] as const) {
    it(`${path} delegates text to CLI mentions after original image blocks`, async () => {
      const attachments = {
        text: path,
        attachmentTexts: [
          textAttachment('C:/Temp/orcinus-orca/first reference.md'),
          textAttachment('C:/Temp/orcinus-orca/second.txt')
        ],
        attachmentImages: [image],
        requirements: [requirement]
      }
      const req = base({
        ...(path === 'initial' ? attachments : {}),
        ...(path === 'prelude'
          ? { preludes: [{ ...attachments, ids: ['prelude'], uuid: 'prelude', createdAt: 1 }] }
          : {})
      })
      const live = await sendPrepared(new ClaudeAdapter(), req)
      const args = queryMock.mock.calls[0][0]
      const input = args.prompt[Symbol.asyncIterator]()
      if (path === 'pushTurn') await input.next()
      if (path === 'pushTurn')
        expect(await live.pushTurn!({ ...attachments, promptUuid: 'p-1' })).toEqual({
          kind: 'accepted'
        })
      const message = (await input.next()).value as SDKUserMessage
      expect(message.message.content).toEqual([
        { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'QUJD' } },
        {
          type: 'text',
          text: `${path}\n\n@"C:/Temp/orcinus-orca/first reference.md"\n@"C:/Temp/orcinus-orca/second.txt"\n\n${formatDiffRequirementsPrompt([requirement])}`
        }
      ])
      if (path === 'pushTurn') expect(message.uuid).toBe('p-1')
      expect(args.options.additionalDirectories).toContain(resolve(tmpdir(), PRODUCT_SLUG))
      live.close()
    })
  }
})

// Exercise the warm channel path; sdk.test.ts covers the cold import boundary.
await loadClaudeSdk()
