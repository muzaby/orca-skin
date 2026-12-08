import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { stripCommentsAndStrings } from '../node/infra/source-scan'

describe('shell daily gate wiring', () => {
  // 셸은 깨어남을 두 호스트의 감독자로 보낸다 — 기동 중에도 가야 하므로 `send` 다(준비 뒤만 가는
  // `post` 가 아니다). 호스트는 `host-process.ts` 가 세운 셸 클라이언트로 받는다.
  const index = readFileSync(new URL('./index.ts', import.meta.url), 'utf8')
  it('the shell forwards wake to both host supervisors', () => {
    expect(index).toMatch(
      /const wake = \(reason: 'resume' \| 'unlock-screen' \| 'window-focus'\): void => \{\s*supervisors\.data\?\.send\(\{ type: 'wake', reason \}\)\s*supervisors\.agent\?\.send\(\{ type: 'wake', reason \}\)\s*\}/
    )
    const hostProcess = stripCommentsAndStrings(
      readFileSync(new URL('../node/app/host-process.ts', import.meta.url), 'utf8')
    )
    expect(hostProcess.match(/setShellServices\(runtime\.shell\)/g)).toHaveLength(1)
  })
  it.each([
    ['powerMonitor', 'resume', 'resume'],
    ['powerMonitor', 'unlock-screen', 'unlock-screen'],
    ['app', 'browser-window-focus', 'window-focus']
  ])('the shell turns %s %s into a wake(%s) for the hosts', (owner, event, reason) => {
    expect(
      index.match(
        new RegExp(`${owner}\\.on\\('${event}',\\s*\\(\\)\\s*=>\\s*wake\\('${reason}'\\)\\)`, 'g')
      )
    ).toHaveLength(1)
  })
})
