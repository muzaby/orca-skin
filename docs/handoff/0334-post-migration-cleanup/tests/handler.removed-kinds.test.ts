// 0334 ΔV3 보호 시험 IT-W3 — 계산 워커는 전체 문자열 diff 요청(`diffLines`·`diffTokens`)을 더 받지 않는다(D1 · AC8).
// 모르는 요청은 그 요청만 실패 응답으로 끝나고 워커는 계속 산다 — 다음 요청(작은 diff 통계)은 정상 응답이다.
import { describe, expect, it } from 'vitest'
import { parseResponse, type WireResponse } from '../protocol'
import { handleMessage } from './handler'

async function roundTrip(
  request: Record<string, unknown>,
  id: number
): Promise<Extract<WireResponse, { ok: boolean }>> {
  const wire = JSON.parse(
    JSON.stringify(await handleMessage({ ...request, id } as never))
  ) as unknown
  const parsed = parseResponse(wire)
  if (!parsed || typeof parsed.ok !== 'boolean') throw new Error('응답 형식이 아니다')
  return parsed
}

describe('계산 워커 — 폐기한 전체 문자열 diff 요청', () => {
  it.each([
    ['diffLines', { kind: 'diffLines', oldValue: 'a\nb\n', newValue: 'a\nc\n' }],
    [
      'diffTokens',
      {
        kind: 'diffTokens',
        oldValue: 'const a = 1',
        newValue: 'const a = 2',
        lang: 'typescript',
        theme: 'github-dark'
      }
    ]
  ])('%s 요청은 그 요청만 실패 응답이 된다', async (kind, request) => {
    const response = await roundTrip(request, 11)
    expect(response.id).toBe(11)
    expect(response.ok).toBe(false)
    if (response.ok) return
    expect(response.error).toContain(kind)
  })

  it('실패 응답 뒤에도 같은 워커가 작은 diff 통계에 답한다', async () => {
    await roundTrip({ kind: 'diffLines', oldValue: 'a\n', newValue: 'b\n' }, 12)
    const response = await roundTrip(
      {
        kind: 'diffStat',
        sequence: 3,
        sources: [{ kind: 'pair', before: 'a\nb\nc\n', after: 'a\nB\nc\nd\n' }]
      },
      13
    )
    expect(response.id).toBe(13)
    expect(response.ok).toBe(true)
    if (!response.ok) return
    expect(response.result).toEqual({ added: 2, removed: 1 })
  })
})
