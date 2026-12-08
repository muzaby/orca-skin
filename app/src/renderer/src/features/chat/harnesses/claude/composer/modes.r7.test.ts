import { describe, expect, it } from 'vitest'
import {
  MODEL_CATALOG_NAMES,
  MODEL_CATALOG_SAMPLE
} from '../../../../../../../shared/contract-model-catalog.testfixture'
import type { AgentEnvironment } from '../../../../../../../shared/ipc'
import { modelIdentity } from '../../../../../../../shared/model-identity'
import { coerceAutoPermissionModeForModelName } from '../../../../../../../shared/permission-mode'
import { selectedModelShape } from '../../../components/composer/modelSelection'
import { modeMenuOptions } from './modes'

describe('model variants through discovery, Composer and execution policy', () => {
  for (const name of MODEL_CATALOG_NAMES) {
    for (const source of ['settings', 'runtime'] as const) {
      it(`${source}: ${name}`, () => {
        // 목록은 파서가 낸 계약 표본이다(생산은 model-parser.contract.test 가 본다).
        const models = MODEL_CATALOG_SAMPLE[name][source]
        const selected = models.find((model) => modelIdentity(model) === name)!
        expect(selected.isCustom).toBe(false)
        const agent: AgentEnvironment = {
          key: 'fixture',
          adapter: 'claude',
          supported: true,
          models
        }
        const shape = selectedModelShape([agent], {
          providerKey: agent.key,
          adapter: 'claude',
          modelFamily: name,
          modelAlias: selected.alias
        })
        for (const kind of ['work', 'code'] as const) {
          expect(
            modeMenuOptions(shape, kind).some((option) => option.mode === 'auto_classified')
          ).toBe(true)
          expect(coerceAutoPermissionModeForModelName('auto_classified', name, kind)).toBe(
            'auto_classified'
          )
          expect(
            modeMenuOptions({ ...shape!, isCustom: true }, kind).some(
              (option) => option.mode === 'auto_classified'
            )
          ).toBe(false)
        }
      })
    }
  }
})
