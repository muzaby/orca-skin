// 에이전트 호스트 시험이 데이터 호스트의 제품(SettingsStore·DB·핸들러)을 열지 않고 데이터 피어를
// 흉내 내는 자리(0341). 에이전트가 실제로 읽는 것은 데이터 호스트가 보낸 **사본**(`SettingsMirror`)과
// 피어 요청의 **응답**(`DataPort`)뿐이다 — 이 파일은 그 둘을 에이전트 쪽 제품(`createSettingsMirror`)과
// 계약 표본으로만 채운다.

import type { Settings } from '../../node/shared/protocol'
import { DATA_PORT_SAMPLE } from '../../node/shared/contract-data-port.testfixture'
import type { DataPort } from './context'
import { createSettingsMirror, type SettingsMirror } from './agent-host/settings-mirror'

export interface SeededSettings extends SettingsMirror {
  // 데이터 호스트가 쓰기를 반영해 보낸 `settings.patch` 통지 — 바뀐 뒤의 **전체**를 준다.
  publish(next: Partial<Settings>): void
}

// 데이터 호스트가 첫 연결에 보낸 `settings.snapshot` 을 받은 뒤의 사본.
export function seededSettings(initial: Partial<Settings> = {}): SeededSettings {
  const mirror = createSettingsMirror({ requestWrite: async () => undefined })
  mirror.applySnapshot(initial)
  return Object.assign(mirror, {
    publish(next: Partial<Settings>): void {
      mirror.applyPatch({ settings: next, changedKeys: Object.keys(next) })
    }
  })
}

export interface FakeNativeChoices {
  getAll(): Settings
  // 데이터 호스트가 선택을 저장하고 낸 통지까지 반영한 revision 을 돌려준다.
  setNativeExtensionChoice(backend: 'claude' | 'opencode', key: string, enabled: boolean): number
}

// 확장 선택의 저장·통지 왕복 — 저장은 데이터 호스트 몫이고 에이전트는 통지로 바뀐 사본을 읽는다.
export function fakeNativeChoices(initial: Partial<Settings> = {}): FakeNativeChoices {
  const settings = seededSettings(initial)
  return {
    getAll: () => settings.getAll(),
    setNativeExtensionChoice(backend, key, enabled) {
      const current = settings.getAll()
      const choices = current.nativeExtensionChoices ?? {}
      const revision = (current.nativeExtensionRevision ?? 0) + 1
      settings.publish({
        ...current,
        nativeExtensionChoices: { ...choices, [backend]: { ...choices[backend], [key]: enabled } },
        nativeExtensionRevision: revision
      })
      return revision
    }
  }
}

// ── 데이터 피어 연산의 가짜 ──
// 에이전트 호스트 시험이 데이터 호스트의 연산 표(`data-ops`)를 열지 않고 `ctx.data` 를 채우는 자리(0341).
// 응답은 시험이 주거나 계약 표본(`contract-data-port`)이 준다 — 연산 표의 구현을 복제하지 않는다. 프로세스
// 경계와 같게 인자·결과를 구조화 복제하고 다음 마이크로태스크에 답한다.

type QueryOps = import('../../data/app/data-host/data-ops').DataQueryOps
type WriteOps = import('../../data/app/data-host/data-ops').DataWriteOps

export type DataQueryAnswers = {
  [K in keyof QueryOps]?: (...args: Parameters<QueryOps[K]>) => Awaited<ReturnType<QueryOps[K]>>
}
export type DataWriteAnswers = {
  [K in keyof WriteOps]?: (...args: Parameters<WriteOps[K]>) => Awaited<ReturnType<WriteOps[K]>>
}

export interface FakeDataCall {
  kind: 'query' | 'write'
  op: string
  args: unknown[]
}

export interface FakeDataPort extends DataPort {
  // 부른 순서대로 — 인자는 경계를 건넌 사본이다.
  readonly calls: FakeDataCall[]
}

function answering(
  kind: FakeDataCall['kind'],
  table: Record<string, ((...args: never[]) => unknown) | undefined>,
  calls: FakeDataCall[]
): never {
  return new Proxy(
    {},
    {
      get: (_target, op) => {
        if (typeof op !== 'string' || op === 'then') return undefined
        return async (...args: unknown[]) => {
          const copied = structuredClone(args)
          calls.push({ kind, op, args: copied })
          const answer = table[op]
          if (!answer) throw new Error(`가짜 데이터 포트에 답이 없는 연산: ${kind}.${op}`)
          const result: unknown = await (answer as (...a: unknown[]) => unknown)(...copied)
          return structuredClone(result)
        }
      }
    }
  ) as never
}

export function fakeDataPort(
  answers: { query?: DataQueryAnswers; write?: DataWriteAnswers } = {}
): FakeDataPort {
  const calls: FakeDataCall[] = []
  return {
    calls,
    query: answering('query', (answers.query ?? {}) as never, calls),
    write: answering('write', (answers.write ?? {}) as never, calls)
  }
}

// 계약 표본이 말하는 데이터 호스트 응답 — 하네스 이력이 저장돼 있고 복구 중이 아닌 세션.
export function sampleDataAnswers(): DataQueryAnswers {
  return {
    nativeRecovery: () => undefined,
    nativeHistoryPrevious: () => DATA_PORT_SAMPLE.answers.nativeHistoryPrevious,
    nativeHistoryRaw: () => DATA_PORT_SAMPLE.answers.nativeHistoryRaw
  }
}
