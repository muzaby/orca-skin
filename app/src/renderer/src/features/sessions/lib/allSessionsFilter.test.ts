import { describe, expect, it } from 'vitest'
import type { SessionListItem } from '../../../../../shared/ipc'
import { filterAllSessions } from './allSessionsFilter'

const session = (
  id: string,
  title: string | null,
  pinnedAt: number | null = null
): SessionListItem => ({
  agentKind: 'code',
  id,
  backend: 'claude',
  title,
  updatedAt: 1,
  preview: null,
  projectId: null,
  cwd: null,
  pinnedAt
})
const ids = (rows: SessionListItem[]): string[] => rows.map((row) => row.id)
const list = [
  session('a', 'Alpha 리포트', 1),
  session('b', 'beta'),
  session('c', null),
  session('d', 'delta', 2)
]

describe('filterAllSessions (0335 ΔV2)', () => {
  it('전체 탭은 모두, 고정됨 탭은 고정만 — 순서 유지', () => {
    expect(ids(filterAllSessions(list, 'all', '', null))).toEqual(['a', 'b', 'c', 'd'])
    expect(ids(filterAllSessions(list, 'pinned', '', null))).toEqual(['a', 'd'])
  })
  it('제목은 대소문자 무시 부분 일치', () => {
    expect(ids(filterAllSessions(list, 'all', '  ALPHA ', null))).toEqual(['a'])
  })
  it('본문 일치 세션은 제목이 달라도 들어온다', () => {
    expect(ids(filterAllSessions(list, 'all', 'needle', new Set(['c', 'b'])))).toEqual(['b', 'c'])
  })
  it('본문 응답 전(null)에는 제목만 본다', () => {
    expect(ids(filterAllSessions(list, 'all', 'needle', null))).toEqual([])
  })
  it('본문 일치도 탭을 따른다', () => {
    expect(ids(filterAllSessions(list, 'pinned', 'needle', new Set(['b', 'd'])))).toEqual(['d'])
  })
})
