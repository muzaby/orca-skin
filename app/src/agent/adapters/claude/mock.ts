import { randomUUID } from 'node:crypto'
import type {
  ClassifiedError,
  DebugMockState,
  InstallStatus,
  ProviderDescriptor
} from '../../../shared/ipc'
import { acpAgentApp, createAcpAgentOutput } from '../common/acp-agent-app'
import { createAcpContent } from '../common/acp-content'
import { applyAcpSignals, createAcpLifecycle } from '../common/acp-lifecycle'
import { ACP_INTERNAL_ERROR, withAcpContent, type AcpLifecycleSignal } from '../common/acp-port'
import { acpUserRequester } from '../common/acp-requests'
import type { TurnRequest } from '../common/turn'
import { CLAUDE_DESCRIPTOR } from './descriptor'
import { claudeErrorClassifier } from './error-classifier'
import type { LiveTurn, SessionAdapter } from '../../../node/adapters/common/types'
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
    // 시나리오 이벤트와 승인도 실제 하네스와 같은 대응을 지난다 — 세션 확정 뒤 running 을 열고, 승인은 연결로 묻고, 오류나
    // 시나리오의 끝에서 구간을 닫는다. 중단은 수명 기계의 닫기가 cancelled 로 알린다.
    const output = createAcpAgentOutput()
    const lifecycle = createAcpLifecycle(output, sessionId)
    const content = createAcpContent()
    const ask = acpUserRequester(output, lifecycle, () => ({}))
    const events = runScenario(SCENARIOS[state.scenarioId], {
      sessionId,
      cwd: req.cwd,
      contextUsageRatio: state.contextUsageRatio,
      signal,
      requestApproval: (action) => ask(action, signal)
    })
    const run: LiveTurn['run'] = async () => {
      try {
        for await (const event of events) {
          const ended: AcpLifecycleSignal[] =
            event.type === 'error'
              ? [
                  {
                    kind: 'ended',
                    stopReason: 'error',
                    error: { code: ACP_INTERNAL_ERROR, message: event.error.message }
                  }
                ]
              : []
          if (event.type !== 'session.updated') lifecycle.apply({ kind: 'running' })
          applyAcpSignals(lifecycle, withAcpContent(ended, content.map([event])))
        }
        if (!signal.aborted) lifecycle.apply({ kind: 'ended', stopReason: 'end_turn' })
      } finally {
        lifecycle.close()
      }
      return { unbound: lifecycle.unbound }
    }
    const close = (): void => internal.abort()
    return {
      agent: acpAgentApp(output, {
        classifyError: (error) => this.classifyError(error, 'sendMessage'),
        // mock 은 큐 프로토콜이 없다 — 영수증 미보유(undefined = 잔여 미상)로 보고한다(0151 AC10).
        cancel: async () => {
          close()
          return undefined
        },
        close
      }),
      run,
      close,
      setPermissionMode: async () => {},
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
