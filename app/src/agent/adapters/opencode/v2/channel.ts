import { randomBytes, randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { recoveredPrompt } from '../../../../node/adapters/common/recovery'
import type { LiveTurn } from '../../../../node/adapters/common/types'
import { reportError } from '../../../../node/infra/error-report'
import { acpChildToolRun } from '../../../../shared/acp-child-session'
import type { BackgroundFact } from '../../../../shared/background-task'
import type { NativeResource, NativeResources } from '../../../../shared/native-resources'
import { pluginMentionIds } from '../../../../shared/plugin-mention'
import { acpAgentApp, createAcpAgentOutput } from '../../common/acp-agent-app'
import { sendProviderValues } from '../../common/acp-background-facts'
import { ACP_CONFIG_DEFAULT, createAcpConfig } from '../../common/acp-config'
import { acpChildSession, createAcpContent } from '../../common/acp-content'
import { applyAcpSignals, createAcpLifecycle } from '../../common/acp-lifecycle'
import {
  ACP_INTERNAL_ERROR,
  ACP_REQUEST_CANCELLED,
  acpPromptUnsentError,
  AcpPortError,
  withAcpContent,
  type AcpLifecycleSignal
} from '../../common/acp-port'
import {
  createAcpPromptQueue,
  type AcpPromptHand,
  type AcpPromptInput
} from '../../common/acp-prompt'
import { acpUserRequester } from '../../common/acp-requests'
import type { TurnRequest } from '../../common/turn'
import { OpenCodeLists } from './catalog'
import { openCodeChanges, openCodeContextWindow, type OpenCodeChoice } from './choice'
import type { OpenCodeClient } from './client'
import { classifyOpenCodeError } from './errors'
import type { OpenCodeEventHub } from './event-hub'
import { isExcludedOpenCodeTool } from './mcp-exclusion'
import { openCodePolicyGuard, type OpenCodePolicySource } from './policy'
import { OpenCodeSession, type OpenCodeInput } from './session'
import { OpenCodeWaitPhase } from './wait-phase'

/** 대화가 쓰는 MCP 서버 */
export interface OpenCodeMcp {
  /** 답변하는 동안에는 끈 서버를 해제하지 않는다. 돌려준 함수를 부르면 더 묻지 않는다. */
  observe(answering: () => boolean): () => void
  /** 연결을 기다렸다가 `dispatch`를 부른다. 연결되지 않은 서버는 이번 질문에서 뺀다. `mentioned`는 언급한 이름이다. */
  submit<T>(
    signal: AbortSignal,
    dispatch: (excluded: readonly string[]) => Promise<T>,
    mentioned: readonly string[]
  ): Promise<T>
  /** 언급에 쓰는 이름과 서버의 이름 */
  references(): Readonly<Record<string, string>>
  knownServers(): Iterable<string>
  read(signal: AbortSignal): Promise<NativeResource[]>
  /** 바꾼 것 가운데 아직 적용하지 못한 것이 있는지 */
  pending(signal?: AbortSignal): Promise<boolean>
}

/** 대화 하나가 쓰는 서버와 폴더 */
export interface OpenCodeConnection {
  readonly client: OpenCodeClient
  readonly events: Pick<OpenCodeEventHub, 'subscribe'>
  /** 서버가 아는 폴더 경로 */
  readonly directory: string
  readonly policy: OpenCodePolicySource
  /** 서버를 띄운 때 */
  readonly started: number
  /** 서버가 끝나면 풀린다. */
  readonly signal: AbortSignal
  readonly mcp?: OpenCodeMcp
  /** 폴더의 설정과 도구가 준비될 때까지 기다린다. */
  ready(signal?: AbortSignal): Promise<void>
  release(): void
}

export interface OpenCodeChannel extends LiveTurn {
  /** 하위 작업까지 모두 멈춘 뒤 풀린다. */
  close(): Promise<void>
  /** 다 닫혔다. */
  readonly closed: Promise<void>
}

const COMMAND = /^\s*\/(\S+)(?:\s+([\s\S]*))?$/
const LIST_MS = 10_000

export function openCodeChannel(
  req: TurnRequest,
  deps: {
    connect(onStarting: () => void, signal: AbortSignal): Promise<OpenCodeConnection>
    /** 대화에만 넣는 지시문. 모든 대화에 같은 것은 서버 설정에 있다. */
    instructions?: string
    autoApprove(): boolean
    route?: (sessionId: string) => string
  }
): OpenCodeChannel {
  const providerGeneration = randomUUID()
  const settings = req.providerSettings?.settings ?? {}
  const output = createAcpAgentOutput(deps.route)
  let sessionID = req.sessionId ?? ''
  const lifecycle = createAcpLifecycle(output, sessionID)
  const content = createAcpContent()
  const waitPhase = new OpenCodeWaitPhase(req.onWaitPhase)
  const abort = new AbortController()
  /** 다 닫은 뒤에 답 없는 요청을 모두 끊는다. 두면 한 서버에 여섯 개뿐인 연결이 모자라 다른 대화가 묶인다. */
  const gone = new AbortController()
  const ended = Promise.withResolvers<void>()
  ended.promise.catch(() => undefined)
  let connecting: Promise<OpenCodeConnection> | undefined
  let connection: OpenCodeConnection | undefined
  let session: OpenCodeSession | undefined
  let forget: (() => void) | undefined
  let closing: Promise<void> | undefined
  const closed = Promise.withResolvers<void>()
  let retired = false
  let excluded = new Set<string>()

  // ── 설정 옵션

  const listing = (): AbortSignal => AbortSignal.any([abort.signal, AbortSignal.timeout(LIST_MS)])
  const names = (values: { id: string; name?: string }[]): { value: string; name: string }[] =>
    values.map(({ id, name = id }) => ({ value: id, name }))
  const standard = { value: ACP_CONFIG_DEFAULT, name: '기본' }
  let agents = names([])
  let variants = names([])
  const models = req.modelOptions ?? []
  const config = createAcpConfig(
    [
      {
        configId: 'model',
        name: '모델',
        category: 'model',
        initial: req.model ?? ACP_CONFIG_DEFAULT,
        options: () => [...models],
        accepts: (value) => !models.length || models.some((model) => model.value === value),
        apply: () => undefined
      },
      {
        configId: 'agent',
        name: '에이전트',
        category: 'mode',
        initial: req.harnessAgent ?? ACP_CONFIG_DEFAULT,
        options: () => [standard, ...agents],
        accepts: async (value) => {
          if (value === ACP_CONFIG_DEFAULT) return true
          if (!connection) return false
          const { client, directory } = connection
          const list = await new OpenCodeLists(client, directory).agents(listing())
          agents = names(list.map(({ name }) => ({ id: name })))
          return agents.some((agent) => agent.value === value)
        },
        apply: () => undefined
      },
      {
        configId: 'variant',
        name: '모델 변형',
        category: 'thought_level',
        initial: req.modelVariant ?? ACP_CONFIG_DEFAULT,
        options: () => [standard, ...variants],
        accepts: async (value) => {
          if (value === ACP_CONFIG_DEFAULT) return true
          if (!connection) return false
          const { client, directory } = connection
          const list = await client.model.list({ location: { directory } }, { signal: listing() })
          const model = list.data.find(
            ({ id, providerID }) => `${providerID}/${id}` === config.value('model')
          )
          variants = names((model?.variants ?? []).map(({ id }) => ({ id })))
          return variants.some((variant) => variant.value === value)
        },
        apply: () => undefined
      }
    ],
    (configOptions) =>
      lifecycle.apply({
        kind: 'update',
        update: { sessionUpdate: 'config_option_update', configOptions }
      })
  )
  config.announce()
  const choice = (): OpenCodeChoice => {
    const value = (id: string): string | undefined => {
      const chosen = config.value(id)
      return chosen === ACP_CONFIG_DEFAULT ? undefined : chosen
    }
    return { model: value('model'), agent: value('agent'), variant: value('variant') }
  }

  // ── 연결과 세션

  const connect = async (): Promise<OpenCodeConnection> => {
    if (req.forkFrom) throw new Error('OpenCode 세션 분기는 지원하지 않습니다.')
    const made = await deps.connect(() => waitPhase.serverStarting(), abort.signal)
    connection = made
    if (closing) made.release()
    abort.signal.throwIfAborted()
    made.signal.addEventListener('abort', () => {
      retired = true
      if (session) session.fail(made.signal.reason)
      else ended.reject(made.signal.reason)
    })
    forget = made.mcp?.observe(() => session?.quiet === false)
    waitPhase.connected()
    await made.ready(abort.signal)
    return made
  }

  /** 첫 질문에서 대화를 만들고, 그 뒤로는 고른 에이전트와 모델만 맞춘다. 질문을 멈추거나 채널을 닫으면 `caller`가 끊긴다. */
  const prepare = async (
    made: OpenCodeConnection,
    title: string,
    caller: AbortSignal
  ): Promise<OpenCodeSession> => {
    const { client, events, directory, policy, started, mcp } = made
    const options = { signal: caller }
    const signal = AbortSignal.any([made.signal, gone.signal])
    const existing = !!sessionID
    const current = existing ? await client.session.get({ sessionID }, options) : {}
    const { agent, model } = await openCodeChanges(made, current, choice(), caller)
    if (existing) {
      if (agent) await client.session.switchAgent({ sessionID, agent }, options)
      if (model) await client.session.switchModel({ sessionID, model }, options)
      if (session) {
        await session.resume(caller)
        return session
      }
    } else {
      waitPhase.creatingSession()
      const created = await client.session.create(
        { location: { directory }, title, agent, model },
        options
      )
      sessionID = created.id
    }
    caller.throwIfAborted()
    const opened = new OpenCodeSession({
      client,
      events,
      directory,
      sessionID,
      existing,
      generation: providerGeneration,
      started,
      signal,
      send: ({ facts = [], events = [], signals = [] }) => {
        const shown = [
          ...content.background(facts),
          ...facts.flatMap(stoppable),
          ...content.map(events)
        ]
        applyAcpSignals(lifecycle, withAcpContent(signals, shown))
        sendProviderValues(output, facts)
        waitPhase.observe(events)
      },
      ask: (action, { child, toolCallId }, signal) =>
        acpUserRequester(output, lifecycle, () => ({
          ...(child ? { sessionId: acpChildSession(child) } : {}),
          toolCallId
        }))(action, signal, toolCallId),
      autoApprove: deps.autoApprove,
      excluded: (action) => isExcludedOpenCodeTool(action, excluded, mcp?.knownServers() ?? []),
      approvalSignal: () => req.getMainApprovalSignal?.(),
      policy: openCodePolicyGuard(client, directory, policy, signal),
      contextWindow: (model) => openCodeContextWindow(settings, model),
      retrying: (attempt) => waitPhase.retrying(attempt),
      ended: () => waitPhase.end(),
      failed: () => {
        retired = true
        void close()
      }
    })
    session = opened
    if (existing) await opened.resume(caller)
    else {
      lifecycle.bind(sessionID)
      const patch = {
        backend: 'opencode',
        cwd: req.cwd,
        ...(req.model ? { model: req.model } : {})
      } as const
      const confirmed = { type: 'session.updated', sessionId: sessionID, patch } as const
      for (const signal of content.map([confirmed])) lifecycle.apply(signal)
    }
    return opened
  }

  // ── 질문

  const prompts = createAcpPromptQueue(lifecycle, (group, control) => hand(group, control))

  const hand: AcpPromptHand = async (group, control) => {
    if (closing || retired)
      throw acpPromptUnsentError(
        retired ? 'restart' : 'failed',
        ACP_REQUEST_CANCELLED,
        '채널이 닫혔습니다.'
      )
    let opened: OpenCodeConnection
    try {
      opened = await (connecting ??= connect())
    } catch (error) {
      ended.reject(error)
      throw new AcpPortError(
        { code: ACP_REQUEST_CANCELLED, message: '채널이 닫혀 삽입되지 않았습니다.' },
        { cause: error }
      )
    }
    const { client, directory, mcp } = opened
    const main = group.at(-1)!
    const recovery = main.key === req.promptUuid ? req.recovery : undefined
    const signal = AbortSignal.any([abort.signal, control.signal])
    try {
      const session = await prepare(opened, titleOf(main.input.text), signal)
      const inputs = await openCodeInputs(
        client,
        { sessionID, directory },
        group,
        recovery?.history,
        signal
      )
      const dispatch = (without: readonly string[]): ReturnType<OpenCodeSession['hand']> => {
        excluded = new Set(without)
        waitPhase.sending()
        const references = Object.entries(mcp?.references() ?? {})
        const usable = references.filter(([, server]) => !excluded.has(server))
        return session.hand(
          inputs,
          [
            deps.instructions,
            usable.length &&
              `Orcinus orca MCP references (JSON mapping of mention IDs to runtime server IDs): ${JSON.stringify(Object.fromEntries(usable))}`,
            req.extraDirs?.length &&
              `Additional context directories selected for this session (JSON): ${JSON.stringify(req.extraDirs)}`
          ]
            .filter(Boolean)
            .join('\n\n'),
          control
        )
      }
      waitPhase.admitting()
      const { delivered } = mcp
        ? await mcp.submit(signal, dispatch, pluginMentionIds(main.input.text))
        : await dispatch([])
      waitPhase.accepted()
      const ids = await delivered
      recovery?.onPrompt(ids.at(-1)!)
      return ids.slice(-group.length)
    } catch (error) {
      waitPhase.end()
      if (error instanceof AcpPortError) throw error
      const { message } = classifyOpenCodeError(error)
      // 새 채널에서 다시 보내면 풀리는 것은 서버가 끝난 때뿐이다. 그 밖에는 같은 실패를 되풀이한다
      const outcome = opened.signal.aborted ? 'restart' : 'retry'
      throw acpPromptUnsentError(outcome, ACP_INTERNAL_ERROR, message, error)
    }
  }

  // ── 끝

  const close = (): Promise<void> => (closing ??= finish())
  const finish = async (): Promise<void> => {
    lifecycle.close()
    waitPhase.end()
    abort.abort()
    try {
      await session?.end()
    } catch (error) {
      reportError({
        event: 'opencode.channel.abort.failed',
        scope: 'engine',
        title: 'engineInternal',
        level: 'warn',
        error,
        detail: null
      })
    }
    gone.abort()
    forget?.()
    connection?.release()
    ended.resolve()
    closed.resolve()
  }

  // ── 화면의 목록

  let shown: Pick<NativeResources, 'items' | 'commands' | 'composer'> = { items: [] }
  /** 하나를 읽지 못하면 앞서 읽은 것을 보인다. */
  const resources = async (): Promise<NativeResources> => {
    const disconnected: NativeResources = { state: 'disconnected', items: [] }
    // 놓은 폴더에 물으면 서버가 그 폴더를 다시 연다
    const live = (): OpenCodeConnection | undefined => (closing ? undefined : connection)
    const opened = live()
    if (!opened) return disconnected
    const { client, directory, mcp } = opened
    const lists = new OpenCodeLists(client, directory, settings, req.env)
    const signal = listing()
    let partial = false
    const read = async <T>(task: Promise<T> | undefined, previous: T): Promise<T> => {
      try {
        return (await task) ?? previous
      } catch {
        partial = true
        return previous
      }
    }
    const kept = (kind: NativeResource['kind']): NativeResource[] =>
      shown.items.filter((item) => item.kind === kind)
    const composer = Promise.all([lists.agents(signal), lists.models(signal)])
    const [servers, plugins, commands, choices, pending] = await Promise.all([
      read(mcp?.read(signal), kept('mcp')),
      read(lists.plugins(signal), kept('plugin')),
      read(lists.commands(signal), shown.commands),
      read(
        composer.then(([agents, models]) => ({ agents, models })),
        shown.composer
      ),
      read(mcp?.pending(signal), false)
    ])
    if (!live()) return disconnected
    shown = { items: [...servers, ...plugins], commands, composer: choices }
    return {
      state: 'connected',
      generation: providerGeneration,
      ...shown,
      configurationPending: pending,
      partial
    }
  }

  return {
    agent: acpAgentApp(output, {
      prompt: (request) => prompts.prompt(request),
      classifyError: classifyOpenCodeError,
      cancel: async ({ sessionId }) => {
        const child = acpChildToolRun(sessionId)
        if (child !== undefined) {
          await session?.stopChild(child)
          return undefined
        }
        prompts.cancelUnsent()
        lifecycle.cancelRequested()
        // 세션이 아직 없으면 멈출 답변도 없다. 다음 질문이 새 채널을 연다.
        if (session) await session.stop()
        else void close()
        return { stillQueued: [] }
      },
      setConfigOption: (request) => config.set(request),
      delivered: async () => {
        await session?.stopped()
        // 돌려준 입력의 응답이 먼저 나가야 한다
        await new Promise(setImmediate)
      },
      close
    }),
    providerGeneration,
    async run() {
      try {
        await ended.promise
      } catch (error) {
        if (!closing) {
          const classified = classifyOpenCodeError(error)
          const failed: AcpLifecycleSignal[] = [
            ...content.map([{ type: 'error', error: classified }]),
            {
              kind: 'ended',
              stopReason: 'error',
              error: { code: ACP_INTERNAL_ERROR, message: classified.message }
            }
          ]
          for (const signal of failed) lifecycle.apply(signal)
        }
      }
      await close()
      return { unbound: lifecycle.unbound }
    },
    close,
    closed: closed.promise,
    nativeResources: resources,
    // 서버와 앱이 바뀐 설정 파일을 답변 중에도 바로 적용한다
    nativeResourcesApplied: () => true,
    setPermissionMode: async () => {
      throw new Error('OpenCode 권한은 도구 요청마다 승인합니다.')
    },
    setModel: async (model) => config.report('model', model ?? ACP_CONFIG_DEFAULT),
    stopTask: async () => {
      throw new Error('OpenCode 하위 작업은 그 하위 세션을 취소해 멈춥니다.')
    },
    backgroundTask: async () => false
  }
}

/** 도는 하위 작업은 하나씩 멈출 수 있다고 알리고, 끝나면 거둔다. 명령에는 알리지 않는다. */
const stoppable = (fact: BackgroundFact): AcpLifecycleSignal[] => {
  if (fact.type !== 'background.task' || !fact.patch.agentId) return []
  const { taskId, toolUseId, phase } = fact
  const update = {
    sessionUpdate: 'subagent_update' as const,
    sessionId: acpChildSession(toolUseId!),
    ...(phase === 'started'
      ? { capabilities: { cancel: {} }, _meta: { 'com.orcinus-orca/task': { taskId } } }
      : { capabilities: null })
  }
  return [{ kind: 'update', update }]
}

/** 제목을 비우면 서버가 제목을 만드느라 모델을 한 번 더 부른다. */
const titleOf = (text: string): string =>
  text.trim().split('\n')[0].trim().slice(0, 60) || 'Orcinus orca'

const messageID = (): string => `msg_${Date.now().toString(16)}${randomBytes(10).toString('hex')}`

const files = ({
  attachmentTexts = [],
  attachmentImages = []
}: AcpPromptInput): { uri: string; name: string }[] => [
  ...attachmentTexts.map(({ path, name }) => ({ uri: pathToFileURL(path).href, name })),
  ...attachmentImages.map(({ mimeType, data, name }) => ({
    uri: `data:${mimeType};base64,${data}`,
    name
  }))
]

/**
 * 한 묶음의 입력. 앞 입력이 있으면 모두 `steer`로 넣어야 한 번에 답한다. 하나면 `queue`라 도는 답변이 끝난 뒤에 답한다.
 * 슬래시 명령과 스킬은 마지막 입력에서만 찾고, 없는 이름이면 그냥 글이다.
 */
async function openCodeInputs(
  client: OpenCodeClient,
  { sessionID, directory }: { sessionID: string; directory: string },
  group: Parameters<AcpPromptHand>[0],
  history: string | undefined,
  signal: AbortSignal
): Promise<OpenCodeInput[]> {
  const { input, content } = group.at(-1)!
  const location = { location: { directory } }
  const [, name, text = ''] = COMMAND.exec(input.text) ?? []
  const command =
    name && (await client.command.list(location, { signal })).data.find((it) => it.name === name)
  const skill =
    name &&
    !command &&
    (await client.skill.list(location, { signal })).data.find((it) => it.name === name)
  // 명령에는 글을 덧붙일 수 없다
  const context = command && recoveredPrompt(history, '')
  const delivery = group.length > 1 || context ? 'steer' : 'queue'
  const ahead = { sessionID, delivery, resume: false } as const
  const inputs = group.slice(0, -1).map(({ input, content }): OpenCodeInput => {
    const id = messageID()
    const prompt = { ...ahead, id, text: input.text, files: files(input) }
    return {
      id,
      content,
      send: (signal, resume = false) => client.session.prompt({ ...prompt, resume }, { signal })
    }
  })
  if (context) {
    const id = messageID()
    const synthetic = { ...ahead, id, text: context }
    inputs.unshift({
      id,
      send: (signal, resume = false) =>
        client.session.synthetic({ ...synthetic, resume }, { signal })
    })
  }
  if (command) {
    const prompt = { sessionID, name: command.name, text, files: files(input), delivery } as const
    inputs.push({ content, send: (signal) => client.session.command(prompt, { signal }) })
  } else {
    const id = messageID()
    const prompt = {
      sessionID,
      id,
      text: recoveredPrompt(history, skill ? text : input.text),
      files: files(input),
      ...(skill ? { skills: [{ id: skill.id }] } : {}),
      delivery
    } as const
    inputs.push({ id, content, send: (signal) => client.session.prompt(prompt, { signal }) })
  }
  return inputs
}
