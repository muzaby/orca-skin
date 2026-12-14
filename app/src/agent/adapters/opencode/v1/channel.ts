import type { Event, OpencodeClient } from '@opencode-ai/sdk/v2/client'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import type { NormalizedEvent } from '../../../../shared/ipc'
import type { NativeComposerCatalog, NativeResource } from '../../../../shared/native-resources'
import { pluginMentionIds } from '../../../../shared/plugin-mention'
import { reportError } from '../../../../node/infra/error-report'
import { recoveredPrompt } from '../../../../node/adapters/common/recovery'
import { McpAdmissionError, type TurnContinuation, type TurnRequest } from '../../common/turn'
import { isExcludedOpenCodeTool } from './mcp-exclusion'
import type { LiveTurn, ProviderMessageBatch } from '../../../../node/adapters/common/types'
import { OpenCodeActivityMapper } from './activity'
import { isSettledOpenCodePermission, replyToApproval } from './approval'
import { classifyOpenCodeError, openCodePreparationError } from './errors'
import { createOpenCodeMessageId } from './message-id'
import { modelRef } from './model-ref'
import { openCodeNativeCommands, openCodeNativePlugins } from './native-resources'
import type { OpenCodeClientLease } from './session-context'
import { OpenCodeTurnTrace } from './turn-trace'
import { OpenCodeWaitPhase } from './wait-phase'
import { OpenCodeAcpSignals } from './acp-signals'
import { createAcpContent } from '../../common/acp-content'
import { ACP_CONFIG_DEFAULT, createAcpConfig } from '../../common/acp-config'
import { createAcpLifecycle } from '../../common/acp-lifecycle'
import {
  ACP_INTERNAL_ERROR,
  ACP_REQUEST_CANCELLED,
  AcpPortError,
  acpPromptText,
  withAcpContent,
  type AcpAgentPort
} from '../../common/acp-port'
import type { AcpContentBlock, AcpPromptResponse } from '../../../../shared/acp/v2'

// A session.error does not identify its prompt. The indexed response can already be
// available before the following message.updated reaches the SSE consumer.
async function readFailedResponse(
  client: OpencodeClient,
  sessionID: string,
  directory: string,
  parentID: string,
  signal: AbortSignal
): Promise<
  | Pick<
      Extract<NormalizedEvent, { type: 'error' }>,
      'error' | 'nativeMessageId' | 'responseInputIds'
    >
  | undefined
> {
  try {
    const response = await client.session.messages(
      { sessionID, directory, limit: 8 },
      { signal: AbortSignal.any([signal, AbortSignal.timeout(1500)]), throwOnError: false }
    )
    const failed = response.data?.flatMap(({ info }) =>
      info.role === 'assistant' &&
      info.sessionID === sessionID &&
      info.parentID === parentID &&
      info.error &&
      info.error.name !== 'MessageAbortedError'
        ? [info]
        : []
    )
    if (failed?.length === 1)
      return {
        responseInputIds: [parentID],
        nativeMessageId: failed[0].id,
        error: classifyOpenCodeError(failed[0].error)
      }
  } catch {
    // A failed lookup leaves the original session notice available.
  }
  return undefined
}

/** One SDK subscription feeds the existing SessionRuntime pump for its entire lifetime. */
export function openCodeChannel(
  req: TurnRequest,
  connect: (observer?: { serverStarting?: () => void }) => Promise<OpenCodeClientLease>,
  release: () => void | Promise<void> = () => undefined,
  preferences?: () => import('../../../../shared/harness').OpenCodePreferences | undefined
): LiveTurn {
  const env = { ...process.env, ...req.env }
  const firstSubmission = Promise.withResolvers<void>()
  // Some adapter clients only consume eventBatches and receive the error event there.
  void firstSubmission.promise.catch(() => undefined)
  let pumping: Promise<void> | undefined
  let initialCallerSignal: AbortSignal | undefined
  const generation = randomUUID()
  const trace = new OpenCodeTurnTrace()
  const waitPhase = new OpenCodeWaitPhase(req.onWaitPhase)
  const controller = new AbortController()
  const signal = req.signal ? AbortSignal.any([req.signal, controller.signal]) : controller.signal
  let mainApproval = new AbortController()
  let admission = new AbortController()
  let client: OpencodeClient | undefined
  let connection: OpenCodeClientLease | undefined
  let composerCatalog: NativeComposerCatalog | undefined
  const lastResources: { mcp: NativeResource[]; plugins: NativeResource[] } = {
    mcp: [],
    plugins: []
  }
  let composerFlight: Promise<NativeComposerCatalog | undefined> | undefined
  const refreshComposer = (refresh = false): Promise<NativeComposerCatalog | undefined> => {
    if (composerFlight) return composerFlight
    if (!connection || closed) return Promise.resolve(undefined)
    const flight = Promise.all([
      connection.agents(signal, refresh),
      connection.models(signal, refresh)
    ])
      .then(([agents, models]) => {
        const catalog = { agents, models }
        if (!closed) composerCatalog = catalog
        return catalog
      })
      .catch(() => undefined)
      .finally(() => {
        if (composerFlight === flight) composerFlight = undefined
      })
    composerFlight = flight
    return flight
  }
  let sessionId = req.sessionId
  // ACP v2 에이전트 포트(0348) — root 세션의 하네스 신호를 수명 기계에 넣는다. 아직 판정에는 쓰지 않는다.
  // 첫 제출(submitPrepared initial)이 세션을 정하며 대응을 만들고 수명 기계를 bind 한다 — 그 전에는 신호가 없다.
  const lifecycle = createAcpLifecycle(req.acpClient)
  // 설정 옵션(ADR-020) — 모델·에이전트·변형. OpenCode 는 prompt 마다 이 값을 싣는다(적용은 다음 prompt 부터).
  const modelChoices = req.modelOptions ?? []
  let agentChoices: { value: string; name: string }[] = []
  let variantChoices: { value: string; name: string }[] = []
  const catalogSignal = (): AbortSignal => AbortSignal.any([signal, AbortSignal.timeout(10_000)])
  const acpConfig = createAcpConfig(
    [
      {
        configId: 'model',
        name: '모델',
        category: 'model',
        initial: req.model ?? ACP_CONFIG_DEFAULT,
        options: () => modelChoices,
        accepts: (value) =>
          modelChoices.length === 0 || modelChoices.some((choice) => choice.value === value),
        apply: () => undefined
      },
      {
        configId: 'agent',
        name: '에이전트',
        category: 'mode',
        initial: req.harnessAgent ?? ACP_CONFIG_DEFAULT,
        options: () => [{ value: ACP_CONFIG_DEFAULT, name: '기본' }, ...agentChoices],
        accepts: async (value) => {
          if (value === ACP_CONFIG_DEFAULT) return true
          if (!connection) return false
          const agents = await connection.agents(catalogSignal())
          agentChoices = agents.map((agent) => ({ value: agent.name, name: agent.name }))
          return agents.some((agent) => agent.name === value)
        },
        apply: () => undefined
      },
      {
        configId: 'variant',
        name: '모델 변형',
        category: 'thought_level',
        initial: req.modelVariant ?? ACP_CONFIG_DEFAULT,
        options: () => [{ value: ACP_CONFIG_DEFAULT, name: '기본' }, ...variantChoices],
        accepts: async (value) => {
          if (value === ACP_CONFIG_DEFAULT) return true
          if (!connection) return false
          const model = acpConfig.value('model')
          const variants =
            (await connection.models(catalogSignal())).find((item) => item.id === model)
              ?.variants ?? []
          variantChoices = variants.map((variant) => ({ value: variant, name: variant }))
          return variants.includes(value)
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
  acpConfig.announce()
  /** 설정 옵션의 지금 값 — 기본값이면 prompt 에 싣지 않는다. */
  const configured = (configId: string): string | undefined => {
    const value = acpConfig.value(configId)
    return value && value !== ACP_CONFIG_DEFAULT ? value : undefined
  }
  let acpSignals: OpenCodeAcpSignals | undefined
  const acpContent = createAcpContent()
  const promptKeys = new Map<string, Promise<AcpPromptResponse>>()
  type PortSubmission = { content: AcpContentBlock[]; onMessageId(id: string): void }
  const aborted = (): NormalizedEvent => ({
    type: 'turn.aborted',
    ...(sessionId ? { sessionId } : {}),
    reason: 'user_cancelled'
  })
  let activity: OpenCodeActivityMapper | undefined
  let iterator: AsyncGenerator<Event> | undefined
  let closed = false
  let ended = false
  let retiredAfterFailure = false
  let interrupted = false
  let responseOpen = false
  let detachActivity: (() => void) | undefined
  let submissionEpoch = 0
  let submittedPrompt: string | undefined
  // MCP servers the latest submission could not confirm — their tool permissions are rejected (0337).
  let excludedMcp: ReadonlySet<string> = new Set()
  let submittedNativeId: string | undefined
  let sequence = 0
  let cleanup: Promise<void> | undefined
  const queue: ProviderMessageBatch[] = []
  let submitting: ProviderMessageBatch[] | undefined
  let wake: (() => void) | undefined
  const publish = (
    events: NormalizedEvent[],
    providerEvents?: ProviderMessageBatch['providerEvents']
  ): void => {
    if (closed) return
    const batch = {
      sequence: ++sequence,
      events,
      ...(providerEvents?.length ? { providerEvents } : {})
    }
    if (submitting) {
      submitting.push(batch)
      return
    }
    queue.push(batch)
    wake?.()
    wake = undefined
  }
  const abortSession = async (id: string): Promise<void> => {
    await client?.session.abort(
      { sessionID: id, directory: req.cwd },
      {
        signal: AbortSignal.timeout(5000),
        throwOnError: true
      }
    )
  }
  const cleanupOwned = (): Promise<void> => {
    cleanup ??= (async () => {
      const ids = (activity?.ownedSessions() ?? (sessionId ? [sessionId] : [])).filter(
        (id) => id !== sessionId || responseOpen
      )
      // Retirement invalidates callbacks immediately; a failed abort must not claim task success.
      const results = await Promise.allSettled(ids.map(abortSession))
      if (results.some((result) => result.status === 'rejected'))
        reportError({
          event: 'opencode.channel.abort.failed',
          scope: 'engine',
          title: 'engineInternal',
          level: 'error',
          error: undefined,
          detail: null,
          data: {
            provider: 'opencode',
            failedCount: results.filter((result) => result.status === 'rejected').length
          }
        })
    })()
    return cleanup
  }
  const close = (): void => {
    if (closed) return
    closed = true
    lifecycle.close()
    mainApproval.abort()
    controller.abort()
    void cleanupOwned()
    ended = true
    wake?.()
    wake = undefined
  }
  const submit = async (
    next: TurnContinuation,
    initial = false,
    port?: PortSubmission
  ): Promise<void> => {
    const submittingSignal = AbortSignal.any([
      signal,
      admission.signal,
      ...(next.signal ? [next.signal] : []),
      ...(initial && initialCallerSignal ? [initialCallerSignal] : [])
    ])
    submittingSignal.throwIfAborted()
    if (!connection) throw new Error('OpenCode 이벤트 채널이 준비되지 않았습니다.')
    const slash = /^\s*\/([^\s]+)(?:\s+([\s\S]*))?$/.exec(next.text)
    let command: Awaited<ReturnType<typeof openCodeNativeCommands>>[number] | undefined
    if (slash) {
      try {
        command = (await connection.commands(submittingSignal)).find(
          (item) => item.name === slash[1]
        )
      } catch (error) {
        submittingSignal.throwIfAborted()
        throw openCodePreparationError('commands', error)
      }
    }
    submittingSignal.throwIfAborted()
    // Catalog membership is authoritative only after a successful live read.
    const harnessAgent = configured('agent')
    const modelVariant = configured('variant')
    const model = configured('model')
    const [agents, models] = await Promise.all([
      harnessAgent ? connection.agents(submittingSignal) : undefined,
      modelVariant ? connection.models(submittingSignal) : undefined
    ])
    const agent =
      agents && harnessAgent && !agents.some((item) => item.name === harnessAgent)
        ? undefined
        : harnessAgent
    const variant =
      models &&
      modelVariant &&
      !models.find((item) => item.id === model)?.variants.includes(modelVariant)
        ? undefined
        : modelVariant
    const dispatch = (excluded: readonly string[] = []): Promise<void> => {
      excludedMcp = new Set(excluded)
      return submitPrepared(next, initial, submittingSignal, {
        command: command?.name,
        args: slash?.[2],
        agent,
        variant,
        model,
        port
      })
    }
    if (!connection.mcpControl) return dispatch()
    const mentioned = pluginMentionIds(next.text).map(
      (id) => connection?.managedMcpReferences?.[id] ?? id
    )
    waitPhase.admitting()
    await connection.mcpControl.submit(submittingSignal, dispatch, mentioned)
  }
  const submitPrepared = async (
    next: TurnContinuation,
    initial: boolean,
    signal: AbortSignal,
    {
      command,
      args,
      agent,
      variant,
      model,
      port
    }: {
      command?: string
      args?: string
      agent?: string
      variant?: string
      model?: string
      port?: PortSubmission
    }
  ): Promise<void> => {
    signal.throwIfAborted()
    if (!client || !connection) throw openCodePreparationError('events')
    const canSubmit = initial ? req.canSubmitInitial : next.canSubmit
    if (canSubmit && !canSubmit())
      throw new McpAdmissionError('전송 대기 중인 입력이 취소되었습니다.')
    if (initial) {
      if (!sessionId) {
        waitPhase.creatingSession()
        sessionId =
          (
            await client.session.create(
              {
                directory: req.cwd,
                permission: [{ permission: '*', pattern: '*', action: 'ask' }]
              },
              { signal, throwOnError: true }
            )
          ).data?.id ?? null
      }
      if (!sessionId) throw new Error('OpenCode 세션 생성 실패')
      acpSignals ??= new OpenCodeAcpSignals(sessionId)
      lifecycle.bind(sessionId)
      publish([
        {
          type: 'session.updated',
          sessionId,
          patch: { backend: 'opencode', cwd: req.cwd, ...(req.model ? { model: req.model } : {}) }
        }
      ])
      activity = new OpenCodeActivityMapper(
        sessionId,
        createOpenCodeMessageId(),
        generation,
        req.providerSettings?.settings
      )
    }
    if (!sessionId || !activity) throw openCodePreparationError('events')
    signal.throwIfAborted()
    if (canSubmit && !canSubmit())
      throw new McpAdmissionError('전송 대기 중인 입력이 취소되었습니다.')
    // The runtime owns the input once its MCP boundary is confirmed. Subsequent
    // HTTP failures retain the existing classified error event and retry semantics.
    if (initial) firstSubmission.resolve()
    waitPhase.sending()
    const messageID = createOpenCodeMessageId()
    acpSignals?.deliver(messageID, port?.content ?? [{ type: 'text', text: next.text }])
    port?.onMessageId(messageID)
    const submission = ++submissionEpoch
    if (initial) req.recovery?.onPrompt(messageID)
    submittedPrompt = next.promptUuid
    submittedNativeId = messageID
    activity.acceptPrompt(messageID)
    trace.bind(sessionId, messageID)
    interrupted = false
    responseOpen = true
    mainApproval = new AbortController()
    const managedMcpMentions = connection?.managedMcpMentions
    const system = [
      req.extensions.systemPromptAppend,
      managedMcpMentions && Object.keys(managedMcpMentions).length
        ? `Orcinus orca MCP references (JSON mapping of mention IDs to runtime server IDs): ${JSON.stringify(managedMcpMentions)}`
        : undefined,
      req.extraDirs?.length
        ? `Additional context directories selected for this session (JSON): ${JSON.stringify(req.extraDirs)}`
        : undefined
    ]
      .filter(Boolean)
      .join('\n\n')
    const pending: ProviderMessageBatch[] = []
    submitting = pending
    try {
      const files = [
        ...(next.attachmentTexts ?? []).map((part) => ({
          type: 'file' as const,
          mime: part.mimeType,
          filename: part.name,
          url: pathToFileURL(part.path).href
        })),
        ...(next.attachmentImages ?? []).map((part) => ({
          type: 'file' as const,
          mime: part.mimeType,
          filename: part.name,
          url: `data:${part.mimeType};base64,${part.data}`
        }))
      ]
      if (command) {
        const context = [
          system,
          ...(initial ? (req.preludes ?? []) : []).map((part) => part.text),
          initial && req.recovery ? recoveredPrompt(req.recovery.history, '') : ''
        ]
          .filter(Boolean)
          .join('\n\n')
        if (context)
          await client.session.prompt(
            {
              sessionID: sessionId,
              directory: req.cwd,
              noReply: true,
              parts: [{ type: 'text', text: context, synthetic: true }]
            },
            { signal, throwOnError: true }
          )
        // command waits for the full model response. Keep the event pump free to process approvals.
        void client.session
          .command(
            {
              sessionID: sessionId,
              directory: req.cwd,
              messageID,
              command,
              arguments: args ?? '',
              model,
              agent,
              variant,
              parts: files
            },
            { signal, throwOnError: true }
          )
          .then(() => {
            if (!closed && submission === submissionEpoch) trace.accept()
          })
          .catch((error: unknown) => {
            if (!closed && !signal.aborted && submission === submissionEpoch)
              controller.abort(error)
          })
        waitPhase.accepted()
      } else {
        await client.session.promptAsync(
          {
            sessionID: sessionId,
            directory: req.cwd,
            messageID,
            ...(model ? { model: modelRef(model) } : {}),
            ...(agent ? { agent } : {}),
            ...(variant ? { variant } : {}),
            ...(system ? { system } : {}),
            parts: [
              {
                type: 'text',
                text: [
                  ...(initial ? (req.preludes ?? []) : []).map((part) => part.text),
                  recoveredPrompt(initial ? req.recovery?.history : undefined, next.text)
                ].join('\n\n')
              },
              ...files
            ]
          },
          { signal, throwOnError: true }
        )
        waitPhase.accepted()
        trace.accept()
      }
    } catch (error) {
      // Fence late SSE callbacks before releasing the uncertain warm submission's buffer.
      if (!initial) close()
      throw error
    } finally {
      submitting = undefined
    }
    if (closed) return
    for (const prelude of initial ? (req.preludes ?? []) : [])
      publish([
        {
          type: 'input.echo',
          sessionId,
          text: prelude.text,
          uuid: prelude.uuid,
          nativeMessageId: messageID
        }
      ])
    publish([
      {
        type: 'input.echo',
        sessionId,
        text: next.text,
        nativeMessageId: messageID,
        ...(next.promptUuid ? { uuid: next.promptUuid } : {})
      }
    ])
    for (const batch of pending) publish(batch.events, batch.providerEvents)
  }
  const run = async (): Promise<void> => {
    const requested = new Set<string>()
    try {
      signal.throwIfAborted()
      if (req.forkFrom) throw new Error('OpenCode 세션 분기는 지원하지 않습니다.')
      connection = await connect(
        req.onWaitPhase ? { serverStarting: () => waitPhase.serverStarting() } : undefined
      )
      detachActivity = connection.mcpControl?.observeActivity(() => responseOpen)
      client = connection.client
      signal.throwIfAborted()
      iterator = connection.events(signal)
      const timer = setTimeout(
        () => controller.abort(new Error('OpenCode 이벤트 연결 시간 초과')),
        15000
      )
      try {
        const first = await iterator.next()
        signal.throwIfAborted()
        if (first.done) throw openCodePreparationError('events')
      } finally {
        clearTimeout(timer)
      }
      waitPhase.connected()
      void refreshComposer()
      // Desktop prepares directory metadata in parallel. Only slash dispatch needs command readiness.
      void connection.commands(signal).catch(() => undefined)
      await connection.prepare(signal)
      signal.throwIfAborted()
      // Defaults require no catalog validation. Do not hold up the first prompt for menu metadata.
      try {
        await submit(req, true)
      } catch (error) {
        req.rollbackInitialSubmission?.()
        throw error
      }
      if (!activity) throw openCodePreparationError('events')
      for await (const event of { [Symbol.asyncIterator]: () => iterator! }) {
        signal.throwIfAborted()
        if (closed) return
        trace.observe(event)
        if (
          (event.type === 'permission.asked' || event.type === 'question.asked') &&
          activity.ownsSession(event.properties.sessionID) &&
          !requested.has(event.properties.id)
        ) {
          requested.add(event.properties.id)
          const isRoot = event.properties.sessionID === sessionId
          const mainSignal = isRoot ? req.getMainApprovalSignal?.() : undefined
          const approvalSignal = isRoot
            ? AbortSignal.any([signal, mainApproval.signal, ...(mainSignal ? [mainSignal] : [])])
            : signal
          // A tool of an MCP server this input could not confirm is never allowed, not even by
          // automatic approval (0337 D-003).
          const excludedTool =
            event.type === 'permission.asked' &&
            isExcludedOpenCodeTool(
              event.properties.permission,
              excludedMcp,
              connection?.mcpControl?.knownServers() ?? []
            )
          const autoApproved =
            !excludedTool &&
            event.type === 'permission.asked' &&
            preferences?.()?.autoApprovePermissions === true
          const reply = excludedTool
            ? client.permission.reply(
                { requestID: event.properties.id, directory: req.cwd, reply: 'reject' },
                { signal: approvalSignal, throwOnError: true }
              )
            : autoApproved
              ? client.permission.reply(
                  { requestID: event.properties.id, directory: req.cwd, reply: 'once' },
                  { signal: approvalSignal, throwOnError: true }
                )
              : replyToApproval(client, event, req, approvalSignal)
          const waitsForUser = isRoot && !excludedTool && !autoApproved
          if (waitsForUser) {
            const key = event.properties.id
            lifecycle.apply({ kind: 'blocked', key })
            void reply
              .finally(() => lifecycle.apply({ kind: 'unblocked', key }))
              .catch(() => undefined)
          }
          void reply.catch((error: unknown) => {
            if (
              event.type === 'permission.asked' &&
              isSettledOpenCodePermission(error, event.properties.id)
            )
              return
            if (!approvalSignal.aborted) controller.abort(error)
          })
        }
        const mapped = activity.map(event)
        if (acpSignals) {
          const received = mapped.events.flatMap((value) =>
            value.type === 'input.received' && value.uuid
              ? [{ uuid: value.uuid, text: value.text, origin: value.origin }]
              : []
          )
          for (const acpSignal of withAcpContent(
            acpSignals.map(event, received),
            acpContent.map(mapped.events)
          ))
            lifecycle.apply(acpSignal)
        }
        const rootFailure = mapped.events.find((value) => value.type === 'error')
        if (
          event.type === 'session.error' &&
          rootFailure &&
          responseOpen &&
          submittedNativeId &&
          sessionId
        ) {
          const proof = await readFailedResponse(
            client,
            sessionId,
            req.cwd,
            submittedNativeId,
            signal
          )
          if (proof) Object.assign(rootFailure, proof)
          else if (!req.sessionId && submissionEpoch === 1 && submittedPrompt)
            rootFailure.responseInputIds = [submittedPrompt]
        }
        if (mapped.events.some((value) => value.type === 'input.received')) {
          responseOpen = true
          if (mainApproval.signal.aborted) mainApproval = new AbortController()
        }
        if (event.type === 'session.status' && event.properties.sessionID === sessionId) {
          waitPhase.status(event.properties.status)
        }
        waitPhase.observe(mapped.events)
        if (activity.root.terminal && mapped.events.some((value) => value.type === 'error')) {
          // The consumer can open the next turn as soon as it sees this batch, before the SSE
          // cleanup completes. This channel will accept no more inputs.
          retiredAfterFailure = true
          publish(mapped.events, mapped.providerEvents)
          return
        }
        if (mapped.events.length || mapped.providerEvents.length)
          publish(mapped.events, mapped.providerEvents)
        const idle =
          event.type === 'session.idle' ||
          (event.type === 'session.status' && event.properties.status.type === 'idle')
        if (
          idle &&
          'sessionID' in event.properties &&
          event.properties.sessionID === sessionId &&
          responseOpen &&
          (activity.root.sawAssistant || interrupted)
        ) {
          waitPhase.end()
          responseOpen = false
          connection.mcpControl?.resourceActivityChanged()
          const events = activity.finish()
          publish(interrupted ? [aborted()] : events)
          interrupted = false
        }
      }
      signal.throwIfAborted()
      throw openCodePreparationError('events')
    } catch (error) {
      if (error instanceof McpAdmissionError || initialCallerSignal?.aborted)
        firstSubmission.reject(error)
      else firstSubmission.resolve()
      // 취소로 끝난 실행인가(입장 중단 · 바깥 신호 · AbortError 중단) — 창 이벤트(turn.aborted)와 ACP 끝이 같은 판정을 쓴다.
      // signal.reason 은 중단된 뒤에만 있고, req.signal 이 끊기면 signal 도 끊긴다(AbortSignal.any).
      const cancelledRun =
        admission.signal.aborted || req.signal?.aborted || signal.reason?.name === 'AbortError'
      if (!cancelledRun)
        lifecycle.apply({
          kind: 'ended',
          stopReason: 'error',
          error: {
            code: ACP_INTERNAL_ERROR,
            message: error instanceof Error ? error.message : String(error)
          }
        })
      if (!closed)
        publish(
          cancelledRun
            ? [aborted()]
            : [
                {
                  type: 'error',
                  ...(sessionId ? { sessionId } : {}),
                  error: classifyOpenCodeError(error, 'provider_connection_error')
                }
              ]
        )
    } finally {
      waitPhase.end()
      mainApproval.abort()
      controller.abort()
      await cleanupOwned()
      detachActivity?.()
      connection?.mcpControl?.resourceActivityChanged()
      await iterator?.return(undefined).catch(() => undefined)
      await release()
      ended = true
      wake?.()
      wake = undefined
    }
  }
  async function* batches(): AsyncGenerator<ProviderMessageBatch> {
    pumping ??= run()
    try {
      while (!ended || queue.length) {
        if (queue.length) {
          yield queue.shift()!
          continue
        }
        await new Promise<void>((resolve) => {
          wake = resolve
        })
      }
    } finally {
      close()
      await pumping
    }
  }
  const live: LiveTurn = {
    providerGeneration: generation,
    async submitInitial(signal) {
      initialCallerSignal = signal
      pumping ??= run()
      await firstSubmission.promise
      return { kind: 'accepted' }
    },
    projectResourcePolicy: () => connection?.mcpControl?.policy,
    reconcileNativeResources: async (revision, idle) =>
      connection?.mcpControl ? connection.mcpControl.reconcile(revision, idle) : 'applied',
    nativeResources: async () => {
      if (!client || closed || ended || connection?.signal.aborted)
        return { state: 'disconnected', items: [] }
      const configuration = client.config.get(
        { directory: req.cwd },
        { throwOnError: false, signal }
      )
      const [resourceReads, commands, composer] = await Promise.all([
        Promise.allSettled([
          connection!.mcp(signal),
          openCodeNativePlugins(client, req.cwd, env, signal, configuration)
        ]),
        openCodeNativeCommands(client, req.cwd, true, env, undefined, configuration).catch(
          () => undefined
        ),
        refreshComposer()
      ])
      if (closed || ended || connection?.signal.aborted) return { state: 'disconnected', items: [] }
      const [mcp, plugins] = resourceReads
      if (mcp.status === 'fulfilled') lastResources.mcp = mcp.value
      if (plugins.status === 'fulfilled') lastResources.plugins = plugins.value
      const partial =
        resourceReads.some((result) => result.status === 'rejected') ||
        commands === undefined ||
        composer === undefined
      if (commands !== undefined) connection?.rememberCommands(commands)
      composerCatalog = composer ?? composerCatalog
      const items = connection?.mcpControl
        ? await connection.mcpControl.preview([...lastResources.mcp, ...lastResources.plugins])
        : [...lastResources.mcp, ...lastResources.plugins]
      if (closed || ended || connection?.signal.aborted) return { state: 'disconnected', items: [] }
      return {
        state: 'connected',
        generation,
        ...((await connection?.mcpControl?.pending()) ? { configurationPending: true } : {}),
        items: connection?.mapMcpResources?.(items) ?? items,
        ...(commands !== undefined ? { commands } : {}),
        ...(composerCatalog !== undefined ? { composer: composerCatalog } : {}),
        ...(partial ? { partial: true } : {})
      }
    },
    eventBatches: batches(),
    close,
    pushTurn: async (next) => {
      if (retiredAfterFailure && !next.signal?.aborted) return { kind: 'restartBeforeAccept' }
      if (closed || ended || signal.aborted)
        return { kind: 'rejectedBeforeAccept', reason: 'stream_closed' }
      try {
        trace.start()
        admission = new AbortController()
        await submit(next)
      } catch (error) {
        if (admission.signal.aborted && !responseOpen) {
          publish([aborted()])
          return { kind: 'accepted' }
        }
        if (error instanceof McpAdmissionError) throw error
        // HTTP failure leaves acceptance uncertain. Retire this generation; the
        // runtime may open a new channel only for a later explicit input.
        close()
        throw error
      }
      return { kind: 'accepted' }
    },
    interrupt: async () => {
      if (closed) return { stillQueued: [] }
      lifecycle.cancelRequested()
      admission.abort()
      if (!sessionId) {
        controller.abort()
        return { stillQueued: [] }
      }
      interrupted = responseOpen
      submissionEpoch++
      mainApproval.abort()
      if (responseOpen) await abortSession(sessionId)
      return { stillQueued: [] }
    },
    acp: {
      prompt: (request) => {
        const key = request.idempotencyKey ?? undefined
        const known = key !== undefined ? promptKeys.get(key) : undefined
        if (known) return known
        const done = (async (): Promise<AcpPromptResponse> => {
          const text = acpPromptText(request.prompt)
          // 실패 은퇴는 SSE 정리를 기다린 뒤에야 controller 를 끊는다 — 그 사이 입력도 거부한다. 닫기·실행 끝은 signal 이 덮는다.
          if (retiredAfterFailure || signal.aborted)
            throw new AcpPortError({ code: ACP_REQUEST_CANCELLED, message: '채널이 닫혔다' })
          let messageId: string | undefined
          trace.start()
          admission = new AbortController()
          await submit({ text }, false, {
            content: request.prompt,
            onMessageId: (id) => (messageId = id)
          })
          if (!messageId)
            throw new AcpPortError({ code: ACP_INTERNAL_ERROR, message: 'prompt 를 넘기지 못했다' })
          return lifecycle.inserted(messageId)
        })()
        if (key !== undefined) {
          promptKeys.set(key, done)
          done.catch(() => {
            if (promptKeys.get(key) === done) promptKeys.delete(key)
          })
        }
        return done
      },
      // session/cancel 은 interrupt 와 같은 동작이다(영수증만 버린다).
      cancel: async () => {
        await live.interrupt()
      },
      setConfigOption: (request) => acpConfig.set(request)
    } satisfies AcpAgentPort,
    setPermissionMode: async () => {
      throw new Error('OpenCode 권한은 도구 요청마다 승인합니다.')
    },
    // 다음 prompt 의 모델 — 설정 옵션에 알린다(ADR-020).
    setModel: async (model) => {
      acpConfig.report('model', model ?? ACP_CONFIG_DEFAULT)
    },
    stopTask: async () => {
      throw new Error('OpenCode 개별 하위 작업 중단은 지원하지 않습니다.')
    },
    backgroundTask: async () => false
  }
  return live
}
