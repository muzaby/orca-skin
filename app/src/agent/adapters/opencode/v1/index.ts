import type { OpenCodeImplementation } from '../implementation'
import { OpenCodeAdapter } from './adapter'
import {
  configuredOpenCodeResources,
  globalOpenCodeMcpFile,
  globalOpenCodeResources
} from '../../../../node/adapters/opencode/v1/configured-resources'
import { openCodeContextWindow } from './context-usage'
import { openCodeDiscovery } from '../../../../node/adapters/opencode/v1/discovery-cache'
import {
  openCodeGlobalConfigFiles,
  openCodeGlobalPluginFingerprint
} from '../../../../node/adapters/opencode/v1/global-plugins'
import { openCodeProjectResources } from './project-settings'
import { OpenCodeServerPool } from './server'
import { readUserOpenCodeSettings } from '../../../../node/adapters/opencode/v1/settings'

export const implementation: OpenCodeImplementation = {
  invalidateDiscovery: () => openCodeDiscovery.invalidate(),
  globalPluginFiles: openCodeGlobalConfigFiles,
  globalPluginFingerprint: openCodeGlobalPluginFingerprint,
  projectResources: openCodeProjectResources,
  createAdapter: (options) =>
    new OpenCodeAdapter(
      options.server ?? new OpenCodeServerPool(options),
      options.fetchImpl,
      options.openDatabase,
      options.extensionControl,
      options.preferences,
      options.managedMcp
    ),
  readUserSettings: readUserOpenCodeSettings,
  configuredResources: configuredOpenCodeResources,
  globalResources: globalOpenCodeResources,
  globalResourcePath: globalOpenCodeMcpFile,
  contextWindow: openCodeContextWindow
}
