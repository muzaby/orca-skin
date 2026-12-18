import { randomUUID } from 'node:crypto'
import type {
  ClassifiedError,
  DebugMockState,
  InstallStatus,
  ProviderDescriptor
} from '../../../shared/ipc'
import type { TurnRequest } from '../common/turn'
import { CLAUDE_DESCRIPTOR } from './descriptor'
import { claudeErrorClassifier } from './error-classifier'
import type { LiveTurn, SessionAdapter } from '../../../node/adapters/common/types'
import { acpAgentApp, createAcpSink } from '../common/acp-connection'
import { createAcpContent } from '../common/acp-content'
import { createAcpLifecycle } from '../common/acp-lifecycle'
import { publishHarnessAcp } from '../common/acp-publish'
import { runScenario, SCENARIOS } from './mock-scenarios'
import type { AgentKind } from '../../../shared/agent-kind'
import type { AdapterSpawnEnvPatch } from '../common/harness-config'
import { claudeAgentKindEnv } from './agent-kind-env'

export class MockAdapter implements SessionAdapter {
  readonly id = 'claude' as const

  constructor(private readonly getState: () => DebugMockState) {}

  agentSpawnEnv(agentKind: AgentKind): AdapterSpawnEnvPatch {
    return claudeAgentKindEnv(agentKind)
  }

  describe(): ProviderDescriptor {
    return CLAUDE_DESCRIPTOR
  }

  async isInstalled(): Promise<{ installed: boolean; version?: string; binPath?: string }> {
    return { installed: true, version: 'mock' }
  }

  async *install(): AsyncIterable<InstallStatus> {
    yield { step: 'mock-ready', done: true }
  }

  async complete(): Promise<string> {
    return 'Mock 자동 제목'
  }

  classifyError(error: unknown, phase: string): ClassifiedError {
    return claudeErrorClassifier.classify(error, { provider: this.id, phase })
  }

  sendMessage(req: TurnRequest): LiveTurn {
    const state = this.getState()
    const internal = new AbortController()
    const signal = combineSignals(req.signal, internal.signal)
    const sessionId = req.sessionId ?? randomUUID()
    const events = runScenario(SCENARIOS[state.scenarioId], {
      sessionId,
      cwd: req.cwd,
      contextUsageRatio: state.contextUsageRatio,
      signal,
      requestApproval: req.requestApproval
    })
    // 시나리오 사건을 ACP 갱신으로 바꿔 연결로 보낸다(0362 D-003). 끝은 `finished` 로 알린다.
    const acpSink = createAcpSink()
    const lifecycle = createAcpLifecycle(acpSink.sink, sessionId)
    const content = createAcpContent(undefined, { cancel: false })
    const finished = (async () => {
      // 턴을 먼저 연다 — 끝(idle)은 열린 턴에서만 나간다(D-008: 끝이 running 없이 오면 연다).
      lifecycle.apply({ kind: 'running' })
      for await (const event of events) publishHarnessAcp(lifecycle, content, [event])
    })()
    return {
      agent: acpAgentApp(
        {
          prompt: async () => {
            throw new Error('mock 은 포트 prompt 를 받지 않는다')
          },
          cancel: async () => {}
        },
        (connection) => acpSink.bind(connection)
      ),
      finished,
      close: () => internal.abort(),
      setPermissionMode: async () => {},
      // mock 은 큐 프로토콜이 없다 — 영수증 미보유(undefined = 잔여 미상)로 보고한다(0151 AC10).
      interrupt: async () => {
        internal.abort()
        return undefined
      },
      setModel: async () => {},
      // mock 은 시나리오 스크립트가 subagent.task settled(stopped)를 직접 emit 해 중단을 시연한다.
      stopTask: async () => {},
      backgroundTask: async () => false
    }
  }
}

function combineSignals(a: AbortSignal | undefined, b: AbortSignal): AbortSignal {
  return a ? AbortSignal.any([a, b]) : b
}
