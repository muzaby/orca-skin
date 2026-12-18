import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { expect } from 'vitest'
import type { LiveTurn } from '../../node/adapters/common/types'
import type { TurnRequest } from '../adapters/common/turn'
import { tapProviderRecords } from '../adapters/common/acp-records.testfixture'

interface SharedMcpResponses {
  hold(text: string): Promise<void>
  verify(
    root: string,
    open: (cwd: string, text: string, phase?: TurnRequest['onWaitPhase']) => LiveTurn,
    select: (enabled: boolean) => void,
    called: string[],
    modelRequests: Record<string, unknown>[],
    observe: () => { pids: (number | undefined)[]; disposals: number }
  ): Promise<void>
}

/** Pause the mock model after tool discovery, before a running response requests its tools. */
export function sharedMcpResponses(): SharedMcpResponses {
  const gates = new Map(
    ['A', 'B'].map((key) => [
      key,
      { started: Promise.withResolvers<void>(), finish: Promise.withResolvers<void>() }
    ])
  )
  return {
    async hold(text) {
      for (const [key, gate] of gates) {
        if (text.includes('0333-probe-held-' + key)) {
          gate.started.resolve()
          await gate.finish.promise
        }
      }
    },
    async verify(root, open, select, called, modelRequests, observe) {
      const other = join(root, 'parallel')
      await mkdir(other)
      // 턴의 끝(idle 상태 갱신)을 차례로 기다린다 — 옛 배치 순회의 `turn.ended` 자리(0362 D-003).
      const idleGate = (turn: LiveTurn): { next(): Promise<void> } => {
        const errors: string[] = []
        let seen = 0
        let wanted = 0
        const waiters: { n: number; resolve: () => void }[] = []
        void tapProviderRecords(turn, ({ update }) => {
          if (update.sessionUpdate !== 'state_update' || update.state !== 'idle') return
          if (update.stopReason === 'error') errors.push('error')
          seen += 1
          for (const waiter of waiters.splice(0)) {
            if (seen >= waiter.n) waiter.resolve()
            else waiters.push(waiter)
          }
        }).catch(() => undefined)
        return {
          next: () => {
            wanted += 1
            const n = wanted
            return new Promise<void>((resolve) => {
              if (seen >= n) resolve()
              else waiters.push({ n, resolve })
            }).then(() => expect(errors).toEqual([]))
          }
        }
      }
      const input = (body: Record<string, unknown>): string => {
        const messages = body.messages as { role: string; content: unknown }[]
        return JSON.stringify(
          messages.filter((message) => message.role === 'user').at(-1)?.content ?? ''
        )
      }
      const actualCalls = (start: number, on: boolean): void => {
        for (const id of ['G', 'http', 'jira']) expect(called.slice(start).includes(id)).toBe(on)
        expect(called.slice(start)).toContain('ctl')
      }
      select(true)
      const s1 = open(root, '0333-probe-held-A')
      const s3 = open(other, '0333-probe-held-B')
      const idles = [idleGate(s1), idleGate(s3)]
      const oldA = idles[0].next()
      const oldB = idles[1].next()
      const drains = [oldA, oldB]
      let s2: LiveTurn | undefined
      try {
        await Promise.all([...gates.values()].map((gate) => gate.started.promise))
        const owners = observe()
        select(false)
        const waiting = Promise.withResolvers<void>()
        s2 = open(root, '0333-probe-peer', (phase) => {
          if (phase?.kind === 'mcp') waiting.resolve()
        })
        const peer = idleGate(s2).next()
        drains.push(peer)
        await waiting.promise
        const startB = called.length
        gates.get('B')!.finish.resolve()
        await oldB
        actualCalls(startB, true)
        const nextB = called.length
        expect(await s3.pushTurn!({ text: '0333-probe-next-B' })).toEqual({ kind: 'accepted' })
        await idles[1].next()
        actualCalls(nextB, false)
        expect(modelRequests.some((body) => input(body).includes('0333-probe-peer'))).toBe(false)
        const startA = called.length
        gates.get('A')!.finish.resolve()
        await Promise.all([oldA, peer])
        actualCalls(startA, true)
        const nextA = called.length
        expect(await s1.pushTurn!({ text: '0333-probe-next-A' })).toEqual({ kind: 'accepted' })
        await idles[0].next()
        actualCalls(nextA, false)
        for (const marker of ['0333-probe-next-A', '0333-probe-next-B', '0333-probe-peer']) {
          const requests = modelRequests.filter(
            (body) => input(body).includes(marker) && Array.isArray(body.tools) && body.tools.length
          )
          expect(requests.length).toBeGreaterThan(0)
          for (const body of requests)
            expect(JSON.stringify(body.tools)).not.toContain('docs_lookup')
        }
        expect(observe()).toEqual(owners)
      } finally {
        for (const gate of gates.values()) gate.finish.resolve()
        for (const turn of [s1, s2, s3]) turn?.close()
        await Promise.allSettled(drains)
      }
    }
  }
}
