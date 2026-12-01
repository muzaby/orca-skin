// 0332 AC23 · D-024: status → dot colour, with failed > pending > connected > off.
import { expect, it } from 'vitest'
import { connectionTone, managedConnection, statusTone, toggleConnection } from './connectionTone'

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

// 0332 AC30 · D-032: the detail dot and label follow the switch.
it.each([
  [{ status: 'connected', selected: false, enabled: true }, 'slate', 'disabled'],
  [{ status: 'failed', selected: false, enabled: true }, 'slate', 'disabled'],
  [{ status: 'failed', selected: true, enabled: false }, 'red', 'failed'],
  [{ status: 'pending', enabled: true }, 'amber', 'pending'],
  [{ status: 'needs-auth', enabled: true }, 'amber', 'needs-auth'],
  [{ status: 'connected', enabled: true }, 'green', 'connected'],
  [{ status: 'configured', selected: true, enabled: false }, 'green', 'enabled'],
  [
    {
      status: 'installed',
      enabled: true,
      observations: [{ sessionId: 's', status: 'failed' as const }]
    },
    'red',
    'failed'
  ]
] as const)('toggleConnection(%j) → %s %s', (resource, tone, status) => {
  expect(
    toggleConnection({
      ...resource,
      observations: [...(('observations' in resource && resource.observations) || [])]
    })
  ).toEqual({ tone, status })
})

// 0332 AC32 · D-034: one switch for every harness entry — on only when all entries are on.
it('managedConnection is off unless every entry is on, then shows the strongest state', () => {
  expect(managedConnection([])).toBeUndefined()
  expect(
    managedConnection([
      { status: 'connected', enabled: true },
      { status: 'configured', enabled: false }
    ])
  ).toEqual({ tone: 'slate', status: 'disabled' })
  expect(
    managedConnection([
      { status: 'configured', enabled: true },
      { status: 'connected', enabled: true }
    ])
  ).toEqual({ tone: 'green', status: 'connected' })
  expect(
    managedConnection([
      { status: 'pending', enabled: true },
      { status: 'failed', enabled: true }
    ])
  ).toEqual({ tone: 'red', status: 'failed' })
  expect(
    managedConnection([
      { status: 'configured', enabled: true },
      { status: 'pending', enabled: true }
    ])
  ).toEqual({ tone: 'amber', status: 'pending' })
})
