import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BackgroundFact } from '../../../../shared/background-task'
import { OpenCodeBackground, type OpenCodeJob } from './background'
import type { OpenCodeToolCall } from './events'

const call = (extra: Partial<OpenCodeToolCall> = {}): OpenCodeToolCall => ({
  runId: 'c1',
  name: 'shell',
  input: { command: 'ls' },
  status: 'running',
  result: '',
  metadata: { shellID: 'sh1' },
  startedAt: 1,
  ...extra
})
/** 도구 호출은 진행되며 바뀌는 하나의 객체다. */
const ended = (running: OpenCodeToolCall, result = ''): OpenCodeToolCall =>
  Object.assign(running, { status: 'completed', result })
const task = (extra: Partial<OpenCodeToolCall> = {}): OpenCodeToolCall =>
  call({ name: 'subagent', input: {}, metadata: { sessionID: 'ses1' }, ...extra })
const shell = (status = 'running', extra: object = {}): OpenCodeJob =>
  ({
    kind: 'shell',
    id: 'sh1',
    sessionID: 's1',
    shellID: 'sh1',
    command: 'npm test',
    status,
    ...extra
  }) as OpenCodeJob
const child = (status = 'running'): OpenCodeJob =>
  ({
    kind: 'subagent',
    id: 'ses1',
    sessionID: 's1',
    childSessionID: 'ses1',
    agent: 'general',
    description: '맡긴 일',
    status
  }) as OpenCodeJob
/** 사실마다 달라지는 것만 */
const brief = (facts: readonly BackgroundFact[]): object[] =>
  facts.map((fact) =>
    fact.type === 'background.call'
      ? {
          call: fact.toolUseId,
          phase: fact.phase,
          status: fact.patch?.status,
          mode: fact.patch?.mode,
          result: fact.result
        }
      : fact.type === 'background.task'
        ? { task: fact.toolUseId, phase: fact.phase, status: fact.patch?.status }
        : { type: fact.type }
  )

const output = vi.fn()
const emit = vi.fn<(facts: BackgroundFact[]) => void>()
let background: OpenCodeBackground
beforeEach(() => {
  vi.useFakeTimers()
  vi.resetAllMocks()
  output.mockResolvedValue({ output: '', cursor: 0, size: 0, truncated: false })
  background = new OpenCodeBackground({ sessionId: 's1', generation: 'g', output, emit })
})
afterEach(() => {
  background.close()
  vi.useRealTimers()
})

describe('앞에서 도는 명령', () => {
  it('진행과 끝을 한 번씩 알리고, 작업 목록에는 넣지 않는다', () => {
    const at = call()
    expect(background.tool(at)).toStrictEqual([
      {
        type: 'background.call',
        sessionId: 's1',
        toolUseId: 'c1',
        toolName: 'Bash',
        phase: 'progress',
        input: { command: 'ls' },
        result: '',
        meta: { truncated: false },
        patch: { status: 'running', mode: 'foreground' },
        source: { generation: 'g', sequence: 1, receivedAt: Date.now(), replay: false }
      }
    ])
    expect(background.tool(at)).toEqual([])
    const facts = background.tool(ended(at, 'out'))
    expect(brief(facts)).toEqual([
      { call: 'c1', phase: 'returned', status: 'completed', mode: 'foreground', result: 'out' }
    ])
    expect(facts[0].source.sequence).toBe(2)
    // 넘어가지 않은 명령도 끝날 때 서버가 작업의 끝을 알린다
    expect(background.job(shell('completed'))).toEqual([])
    expect(background.job(shell())).toEqual([])
    expect(background.active).toBe(false)
  })

  it('다른 도구는 알리지 않고, 하위 작업 안의 명령은 그 작업의 것으로 알린다', () => {
    expect(background.tool(call({ name: 'read' }))).toEqual([])
    expect(background.tool(call(), 'parent')[0]).toMatchObject({ parentToolUseId: 'parent' })
  })
})

describe('백그라운드로 넘어간 작업', () => {
  it('명령은 도구 호출의 끝과 따로 끝난다', () => {
    const at = call()
    background.tool(at)
    const [started] = background.job(shell())
    expect(started).toMatchObject({
      type: 'background.task',
      toolUseId: 'c1',
      phase: 'started',
      patch: {
        status: 'running',
        isBackgrounded: true,
        taskType: 'local_bash',
        description: 'npm test'
      }
    })
    expect(background.job(shell())).toEqual([])
    expect(background.active).toBe(true)
    const [returned] = background.tool(ended(at, '넘어갔습니다'))
    const { taskId } = started as { taskId: string }
    expect(returned).toMatchObject({
      phase: 'returned',
      patch: { status: 'completed', mode: 'background', taskId }
    })
    const [finished] = background.end('sh1', 'completed')
    expect(finished).toMatchObject({
      taskId,
      phase: 'notification',
      patch: { status: 'completed' }
    })
    expect(background.end('sh1', 'completed')).toEqual([])
    expect(background.active).toBe(false)
  })

  it('하위 작업은 그 세션과 설명을 함께 알린다', () => {
    const at = task()
    background.tool(at)
    expect(background.job(child())[0]).toMatchObject({
      patch: { agentId: 'ses1', description: '맡긴 일' }
    })
    expect(background.tool(ended(at))[0]).toMatchObject({
      toolName: 'Task',
      patch: { mode: 'background', agentId: 'ses1' }
    })
  })

  it.each([
    ['completed', 'completed'],
    ['error', 'failed'],
    ['cancelled', 'stopped'],
    ['', 'completed']
  ])('서버의 끝 %s은(는) %s이다', (status, expected) => {
    for (const end of [
      background.end.bind(background, 'sh1', status),
      background.job.bind(background, shell(status))
    ]) {
      background.tool(call())
      background.job(shell())
      expect(end()[0]).toMatchObject({ phase: 'notification', patch: { status: expected } })
    }
  })

  it('명령에 붙은 제목이 있으면 그것을 보인다', () => {
    background.tool(call())
    expect(background.job(shell('running', { title: '시험' }))[0]).toMatchObject({
      patch: { description: '시험' }
    })
  })

  it('모르는 작업과 다른 종류의 작업은 알리지 않는다', () => {
    expect(background.job(shell())).toEqual([])
    expect(background.end('sh1', 'completed')).toEqual([])
    expect(background.job({ kind: 'other', id: 'x', status: 'running' } as never)).toEqual([])
  })

  it('도는 하위 작업에 이어서 지시한 호출은 그 작업을 가져가지 않는다', () => {
    background.tool(task())
    background.job(child())
    const again = task({ runId: 'c2' })
    expect(brief(background.tool(again))).toMatchObject([{ call: 'c2', mode: 'foreground' }])
    background.tool(ended(again))
    expect(background.active).toBe(true)
    expect(brief(background.end('ses1', 'completed'))).toMatchObject([{ task: 'c1' }])
  })

  it('끊긴 사이에 끝난 것은 끝내고, 시작한 것은 시작한다', () => {
    background.tool(call())
    background.job(shell())
    background.tool(task({ runId: 'c2' }))
    expect(brief(background.sync([child()]))).toEqual([
      { task: 'c2', phase: 'started', status: 'running' },
      { task: 'c1', phase: 'notification', status: 'completed' }
    ])
  })
})

describe('도는 명령의 출력', () => {
  const read = (text: string, cursor: number, size = cursor): object => ({
    output: text,
    cursor,
    size,
    truncated: false
  })

  it('0.5초마다 이어서 읽고, 늘었을 때만 알리고, 끝난 뒤 한 번 더 읽는다', async () => {
    output
      .mockResolvedValueOnce(read('가', 3))
      .mockResolvedValueOnce(read('', 3))
      .mockRejectedValueOnce(new Error('잠깐 끊겼다'))
      .mockResolvedValueOnce(read('나', 6))
      .mockResolvedValueOnce(read('', 6))
      .mockResolvedValueOnce(read('다', 9))
      .mockRejectedValue(new Error('더 읽었다'))
    const at = call()
    background.tool(at)
    background.tool(at)
    background.job(shell())
    background.tool(ended(at))
    await vi.advanceTimersByTimeAsync(500)
    expect(output).toHaveBeenLastCalledWith({ id: 'sh1', cursor: 0, limit: 65_536 })
    await vi.advanceTimersByTimeAsync(1_500)
    expect(output).toHaveBeenLastCalledWith({ id: 'sh1', cursor: 3, limit: 65_536 })
    expect(emit.mock.calls.map(([facts]) => brief(facts)[0])).toMatchObject([
      { phase: 'progress', result: '가' },
      { phase: 'progress', result: '가나' }
    ])
    background.end('sh1', 'completed')
    await vi.advanceTimersByTimeAsync(5_000)
    expect(emit).toHaveBeenCalledTimes(3)
    expect(emit.mock.calls[2][0]).toMatchObject([{ result: '가나다' }])
    expect(output).toHaveBeenCalledTimes(6)
  })

  it('앞에서 도는 명령의 결과는 읽던 출력이 아니라 서버가 적은 것이다', async () => {
    output.mockResolvedValueOnce(read('중간', 6))
    const at = call()
    background.tool(at)
    await vi.advanceTimersByTimeAsync(500)
    expect(brief(emit.mock.calls[0][0])).toMatchObject([{ result: '중간' }])
    expect(brief(background.tool(ended(at, '모두')))).toMatchObject([{ result: '모두' }])
  })

  it('하위 작업에는 읽을 출력이 없다', async () => {
    background.tool(task())
    background.job(child())
    await vi.advanceTimersByTimeAsync(5_000)
    expect(output).not.toHaveBeenCalled()
  })

  it('앞에서 도는 명령은 끝나면 그만 읽는다', async () => {
    const at = call()
    background.tool(at)
    background.tool(ended(at))
    await vi.advanceTimersByTimeAsync(5_000)
    expect(output).not.toHaveBeenCalled()
  })

  it('한 번에 읽을 수 있는 것보다 많으면 끝부분만 남긴다', async () => {
    output
      .mockResolvedValueOnce(read('앞', 65_536, 200_000))
      .mockResolvedValueOnce(read('뒤', 200_000))
    background.tool(call())
    await vi.advanceTimersByTimeAsync(500)
    expect(output).toHaveBeenLastCalledWith({ id: 'sh1', cursor: 200_000 - 65_536, limit: 65_536 })
    expect(emit).toHaveBeenCalledOnce()
    expect(emit.mock.calls[0][0][0]).toMatchObject({ result: '뒤', meta: { truncated: true } })
  })

  it('끝난 도구의 결과가 길면 끝부분만 남긴다', () => {
    const [fact] = background.tool(ended(call(), `${'x'.repeat(65_536)}끝`)) as {
      result: string
      meta: object
    }[]
    expect(fact.result).toHaveLength(65_536)
    expect(fact.result.endsWith('끝')).toBe(true)
    expect(fact.meta).toEqual({ truncated: true })
  })
})

it('닫으면 더 알리지 않는다', async () => {
  background.tool(call())
  background.job(shell())
  background.close()
  expect(background.end('sh1', 'completed')).toEqual([])
  await vi.advanceTimersByTimeAsync(5_000)
  expect(output).not.toHaveBeenCalled()
  expect(emit).not.toHaveBeenCalled()
})
