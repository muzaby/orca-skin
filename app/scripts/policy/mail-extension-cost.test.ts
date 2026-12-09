// 확장 비용 게이트 (2) — core 가 프로토콜·메커니즘 이름을 갖는가. 세 주체의 contracts 와 data 의 auth 를
// 읽는 스윕이라 한 실행 주체 안의 시험이 아니다 — `scripts/policy/` 에 두고 `ALLOWED.n` 에 등록한다(0341).
// (1) 미지원 확장을 현재 계약만으로 적는 조립은 data 의 `app/deployment/mail-extension-cost.test.ts` 가 갖는다.

import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// 대상 집합은 **디렉토리에서 읽는다**:
// 손으로 적으면 새 core 파일이 조용히 분모 밖에 남는다.
const CORE_ROOTS = [
  'src/agent/contracts',
  'src/data/contracts',
  'src/node/contracts',
  'src/data/features/auth'
]
const PROTOCOL_NAMES = /\b(pop3s?|imaps?|smtps?|xoauth2|app-password)\b/i

function coreProductionFiles(): string[] {
  const found: string[] = []
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.name.endsWith('.ts') && !entry.name.includes('.test.')) found.push(path)
    }
  }
  for (const root of CORE_ROOTS) walk(root)
  return found
}

describe('extension cost', () => {
  it('costs core zero protocol or mechanism names', () => {
    const files = coreProductionFiles()
    expect(files.length).toBeGreaterThan(5)
    const offenders = files.filter((path) => PROTOCOL_NAMES.test(readFileSync(path, 'utf8')))
    expect(offenders).toEqual([])
  })
})
