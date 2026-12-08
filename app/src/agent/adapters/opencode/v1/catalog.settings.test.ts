import { describe, expect, it } from 'vitest'
import { openCodeCatalog } from './catalog'

describe('OpenCode native model catalogs', () => {
  it('exposes configured models and primary agents without hidden or subagent-only choices', () => {
    const config = {
      provider: {
        vendor: {
          models: { m: { id: 'm', name: 'Model', variants: { high: {}, off: { disabled: true } } } }
        }
      },
      agent: {
        build: { mode: 'primary' },
        plan: { mode: 'all' },
        internal: { hidden: true },
        explore: { mode: 'subagent' }
      }
    }
    const result = openCodeCatalog(
      { key: 'opencode-local', adapter: 'opencode', supported: true, models: [] },
      config
    )
    expect(result.models[0]).toMatchObject({
      model: 'vendor/m',
      isDefault: true,
      variants: ['high']
    })
    expect(result.agents?.map((agent) => agent.name)).toEqual(['build', 'plan'])
  })
})
