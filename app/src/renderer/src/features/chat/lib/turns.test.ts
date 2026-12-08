import { describe, it, expect } from 'vitest'
import { turnCopyText, turnEquals, type Turn } from './turns'
import type { Message } from '../reducer/chatReducer'

let seq = 0
const msg = (role: 'user' | 'assistant', content: string, createdAt = 0): Message => ({
  id: `m-${++seq}`,
  role,
  createdAt,
  parts: content === '' ? [] : [{ type: 'text', text: content }]
})

const makeTurn = (role: Turn['role'], messages: Message[], startIndex = 0): Turn => ({
  role,
  startIndex,
  messages
})

describe('turnEquals', () => {
  it('같은 messages 배열로 만든 두 Turn(객체 identity 다름)은 동일 판정', () => {
    const messages = [msg('assistant', 'a1'), msg('assistant', 'a2')]
    const a = makeTurn('assistant', [...messages])
    const b = makeTurn('assistant', [...messages])
    expect(a).not.toBe(b)
    expect(turnEquals(a, b)).toBe(true)
  })

  it('마지막 메시지 객체가 교체되면(스트리밍 parts 추가) 다른 판정', () => {
    const m1 = [msg('assistant', 'a1'), msg('assistant', 'a2')]
    const m2 = [m1[0], msg('assistant', 'a2+')]
    expect(turnEquals(makeTurn('assistant', m1), makeTurn('assistant', m2))).toBe(false)
  })

  it('메시지가 추가돼 길이가 다르면 다른 판정', () => {
    const m1 = [msg('assistant', 'a1')]
    const m2 = [...m1, msg('assistant', 'a2')]
    expect(turnEquals(makeTurn('assistant', m1), makeTurn('assistant', m2))).toBe(false)
  })

  it('role / startIndex 가 다르면 다른 판정 (동일 내용이어도)', () => {
    const shared = [msg('user', 'x')]
    expect(turnEquals(makeTurn('user', shared, 0), makeTurn('assistant', shared, 0))).toBe(false)
    expect(turnEquals(makeTurn('user', shared, 0), makeTurn('user', shared, 1))).toBe(false)
  })
})

describe('turnCopyText', () => {
  it('빈 content 는 제외하고 합친다', () => {
    const turn = makeTurn('assistant', [
      msg('assistant', 'a1'),
      msg('assistant', ''),
      msg('assistant', 'a2')
    ])
    expect(turnCopyText(turn)).toBe('a1\n\na2')
  })
})
