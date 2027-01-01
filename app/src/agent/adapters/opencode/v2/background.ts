import type { BackgroundFact, BackgroundTaskPatch } from '../../../../shared/background-task'
import type { OpenCodeClient } from './client'
import type { OpenCodeEventOf, OpenCodeToolCall } from './events'

export type OpenCodeJob = OpenCodeEventOf<'experimental.job.updated'>['data']['info']
type ShellOutput = Awaited<ReturnType<OpenCodeClient['shell']['output']>>['data']

/** 화면에 남기는 출력의 끝부분 */
const OUTPUT_LIMIT = 64 * 1024
const POLL_MS = 500

interface Run {
  call: OpenCodeToolCall
  /** 하위 작업 안의 명령이면 그 하위 작업을 띄운 도구 호출 */
  parent?: string
  /** 백그라운드로 넘어간 뒤의 작업 번호 */
  taskId?: string
  about?: Partial<BackgroundTaskPatch>
  /** 실행 중에 읽은 출력 */
  output: string
  cursor: number
  followed?: boolean
  sent?: string
}

type Content<Fact> = Fact extends BackgroundFact ? Omit<Fact, 'sessionId' | 'source'> : never

/**
 * 명령과 하위 작업의 진행을 앱의 백그라운드 목록과 카드에 알릴 사실로 바꾼다.
 * 답변이 끝난 뒤에도 이어지므로 대화 하나가 하나를 계속 쓴다.
 */
export class OpenCodeBackground {
  /** 셸이나 하위 세션의 ID마다. 끝난 것은 지운다. */
  private readonly runs = new Map<string, Run>()
  private sequence = 0
  private closed = false

  constructor(
    private readonly deps: {
      /** 앱에 알리는 세션 */
      sessionId: string
      generation: string
      output(input: { id: string; cursor: number; limit: number }): Promise<ShellOutput>
      /** 도는 명령의 출력이 늘었다. */
      emit(facts: BackgroundFact[]): void
    }
  ) {}

  /** 돌고 있는 백그라운드 작업이 있는지 */
  get active(): boolean {
    return [...this.runs.values()].some((run) => run.taskId)
  }

  /** 도구 호출이 시작되거나 진행되거나 끝났다. */
  tool(call: OpenCodeToolCall, parent?: string): BackgroundFact[] {
    if (call.name !== 'shell' && call.name !== 'subagent') return []
    const id = call.metadata[call.name === 'shell' ? 'shellID' : 'sessionID']
    let run: Run | undefined
    if (typeof id === 'string') {
      run = this.runs.get(id)
      // 도는 하위 작업에 이어서 지시한 호출은 작업을 새로 만들지 않는다. 그 작업은 처음 호출의 것이다.
      if (run?.call !== call && !run?.taskId) this.runs.set(id, (run = newRun(call, parent)))
      if (call.name === 'shell') void this.follow(run, id)
      if (call.status !== 'running' && !run.taskId) this.runs.delete(id)
    }
    return this.report(
      run?.call === call ? run : newRun(call, parent),
      call.status === 'running' ? 'progress' : 'returned'
    )
  }

  /** 서버의 작업이 시작되거나 끝났다. 백그라운드로 넘어가지 않은 명령도 끝날 때 한 번 알려 온다. */
  job(job: OpenCodeJob): BackgroundFact[] {
    if (job.kind !== 'shell' && job.kind !== 'subagent') return []
    if (job.status !== 'running') return this.end(job.id, job.status)
    const run = this.runs.get(job.id)
    if (!run || run.taskId) return []
    run.taskId = `opencode:${JSON.stringify([job.id, run.call.runId])}`
    run.about =
      job.kind === 'shell'
        ? { taskType: 'local_bash', description: job.title ?? job.command }
        : { agentId: job.childSessionID, description: job.description }
    return this.task(run, 'started', 'running')
  }

  /** 작업이 끝났다. 서버가 대화에 넣는 결과로도 안다. */
  end(id: string, status: unknown): BackgroundFact[] {
    const run = this.runs.get(id)
    if (!run?.taskId) return []
    this.runs.delete(id)
    return this.task(run, 'notification', STATUS[String(status)] ?? 'completed')
  }

  /** 이벤트를 놓친 사이에 끝난 작업을 정리한다. 서버가 모르는 작업도 끝난 것이다. */
  sync(jobs: readonly OpenCodeJob[]): BackgroundFact[] {
    const running = new Set(jobs.map((job) => job.id))
    const ended = [...this.runs.keys()].filter((id) => !running.has(id))
    return [...jobs.flatMap((job) => this.job(job)), ...ended.flatMap((id) => this.end(id, ''))]
  }

  close(): void {
    this.closed = true
  }

  /** 명령이 끝날 때까지 출력을 읽는다. 서버는 출력을 이벤트로 보내지 않는다. */
  private async follow(run: Run, id: string): Promise<void> {
    if (run.followed) return
    run.followed = true
    for (let live = true; live;) {
      // 끝난 뒤에도 한 번 읽어 마지막 출력까지 보인다
      live = this.runs.get(id) === run
      await new Promise((resolve) => setTimeout(resolve, POLL_MS))
      if (this.closed || (run.call.status !== 'running' && !run.taskId)) return
      if (await this.read(run, id).catch(() => false)) this.deps.emit(this.report(run, 'progress'))
    }
  }

  private async read(run: Run, id: string): Promise<boolean> {
    let data = await this.deps.output({ id, cursor: run.cursor, limit: OUTPUT_LIMIT })
    if (data.cursor < data.size) {
      const cursor = Math.max(run.cursor, data.size - OUTPUT_LIMIT)
      data = await this.deps.output({ id, cursor, limit: OUTPUT_LIMIT })
      run.output = ''
    }
    run.cursor = data.cursor
    run.output = (run.output + data.output).slice(-OUTPUT_LIMIT)
    return data.output !== ''
  }

  private task(run: Run, phase: 'started' | 'notification', status: string): BackgroundFact[] {
    return this.fact({
      type: 'background.task',
      taskId: run.taskId!,
      toolUseId: run.call.runId,
      phase,
      patch: { status, isBackgrounded: true, ...run.about }
    })
  }

  private report(run: Run, phase: 'progress' | 'returned'): BackgroundFact[] {
    const { call, taskId, parent, about } = run
    const text = (call.status === 'running' || taskId ? run.output : '') || call.result
    const content: Content<BackgroundFact> = {
      type: 'background.call',
      toolUseId: call.runId,
      toolName: call.name === 'shell' ? 'Bash' : 'Task',
      ...(parent ? { parentToolUseId: parent } : {}),
      phase,
      input: call.input,
      result: text.slice(-OUTPUT_LIMIT),
      meta: { truncated: run.cursor > OUTPUT_LIMIT || text.length > OUTPUT_LIMIT },
      patch: {
        status: call.status,
        mode: taskId ? 'background' : 'foreground',
        ...(taskId ? { taskId } : {}),
        ...(about?.agentId ? { agentId: about.agentId } : {})
      }
    }
    const sent = JSON.stringify(content)
    if (run.sent === sent) return []
    run.sent = sent
    return this.fact(content)
  }

  private fact(content: Content<BackgroundFact>): BackgroundFact[] {
    if (this.closed) return []
    const { sessionId, generation } = this.deps
    const source = {
      generation,
      sequence: ++this.sequence,
      receivedAt: Date.now(),
      replay: false
    }
    return [{ ...content, sessionId, source } as BackgroundFact]
  }
}

const STATUS: Record<string, string> = { error: 'failed', cancelled: 'stopped' }

const newRun = (call: OpenCodeToolCall, parent?: string): Run => ({
  call,
  parent,
  output: '',
  cursor: 0
})
