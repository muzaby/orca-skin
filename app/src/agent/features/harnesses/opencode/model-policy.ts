import type { ParsedModel } from '../../../../node/features/harnesses/common/model-types'
import {
  modelForPreferredAlias,
  providerByPreference
} from '../../../../node/features/harnesses/common/models'

// Preserve the existing auxiliary-model/provider preference; native model IDs stay untouched.
export function resolveTitleModel(models: ParsedModel[]): string | undefined {
  return modelForPreferredAlias(models, 'haiku')
}

export function defaultProvider<T extends { modelProviderId: string }>(
  entries: readonly T[]
): T | undefined {
  return providerByPreference(entries, 'anthropic')
}
