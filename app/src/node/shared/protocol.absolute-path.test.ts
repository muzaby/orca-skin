// `extraDirs`·`cwd` 절대 경로 강제 (AC12·AC26) — IPC 스키마 쪽. 판정 함수 자체는 src/shared/absolute-path.test.ts.
//
// 이 배열은 0075 workspace 가드의 read/write 루트로 그대로 흘러가므로, 여기가 느슨하면
// 사용자가 지목한 적 없는 폴더가 에이전트에게 열린다.

import { describe, expect, it } from 'vitest'
import { SendChatMessageSchema } from './protocol'

const send = (extraDirs: unknown): { success: boolean } =>
  SendChatMessageSchema.safeParse({
    sessionId: null,
    projectId: null,
    text: 'hi',
    extraDirs
  })

describe('SendChatMessageSchema.extraDirs', () => {
  it('절대 경로 배열을 통과시킨다', () => {
    expect(send(['/abs/refs']).success).toBe(true)
    expect(send(['/a', 'C:\\b']).success).toBe(true)
  })

  it('상대 경로 원소를 거부한다', () => {
    expect(send(['refs']).success).toBe(false)
    expect(send(['../x']).success).toBe(false)
    expect(send(['/ok', 'relative']).success).toBe(false)
  })

  it('빈 문자열·빈 세그먼트를 거부한다', () => {
    expect(send(['']).success).toBe(false)
    expect(send(['/a//b']).success).toBe(false)
  })

  it('미지정과 빈 배열은 통과한다 — 둘 다 "없음" 이다', () => {
    expect(send(undefined).success).toBe(true)
    expect(send([]).success).toBe(true)
  })
})

// D-019 — 루트는 모든 경로의 조상이라 가드 루트로 오르면 0075 격리가 no-op 이 된다.
describe('SendChatMessageSchema.extraDirs — 루트 거부 (AC12)', () => {
  it.each(['/', 'C:\\', '\\\\srv\\share'])('%s 를 거부한다', (value) => {
    expect(send([value]).success).toBe(false)
  })

  it('루트가 섞이면 배열 전체가 거부된다', () => {
    expect(send(['/abs/ok', '/']).success).toBe(false)
  })

  it('루트 밑의 실제 폴더는 계속 통과한다 — 범위 정책이 아니다', () => {
    expect(send(['/etc']).success).toBe(true)
    expect(send(['/a/b/c']).success).toBe(true)
  })
})

// D-019 확장 — cwd 는 `writeRoots[0]` 이라 루트면 가드가 판정할 바깥이 아예 없다.
describe('SendChatMessageSchema.cwd — 루트 거부 (AC26)', () => {
  const withCwd = (cwd: unknown): { success: boolean } =>
    SendChatMessageSchema.safeParse({ sessionId: null, projectId: null, text: 'hi', cwd })

  it.each(['/', 'C:\\', '\\\\srv\\share'])('%s 를 거부한다', (value) => {
    expect(withCwd(value).success).toBe(false)
  })

  it('루트 밑의 실제 폴더는 통과한다', () => {
    expect(withCwd('/repo/app').success).toBe(true)
  })

  it('null·미지정은 통과한다 — 프로젝트 파생으로 넘어간다', () => {
    expect(withCwd(null).success).toBe(true)
    expect(withCwd(undefined).success).toBe(true)
  })
})
