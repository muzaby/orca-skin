// 0332 AC23 · D-024: status → dot colour, with failed > pending > connected > off.
import { expect, it } from 'vitest'
import { connectionTone, statusTone, strongestConnection } from './connectionTone'

it('maps every status to its colour', () => {
  expect(
    (
      [
        'connected',
        'enabled',
        'pending',
        'needs-auth',
        'failed',
        'disabled',
        'configured',
        'installed'
      ] as const
    ).map(statusTone)
  ).toEqual(['green', 'green', 'amber', 'amber', 'red', 'slate', 'slate', 'slate'])
})

it('lets a failed or pending session observation win over the item status', () => {
  expect(
    connectionTone({ status: 'connected', observations: [{ sessionId: 's', status: 'failed' }] })
  ).toBe('red')
  expect(
    connectionTone({ status: 'configured', observations: [{ sessionId: 's', status: 'pending' }] })
  ).toBe('amber')
  expect(connectionTone({ status: 'connected' })).toBe('green')
})

it('picks the strongest harness entry and its status', () => {
  expect(strongestConnection([{ status: 'connected' }, { status: 'failed' }])).toEqual({
    tone: 'red',
    status: 'failed'
  })
  expect(strongestConnection([])).toBeUndefined()
})
