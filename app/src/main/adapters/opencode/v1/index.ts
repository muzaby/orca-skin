import type { OpenCodeImplementation } from '../implementation'
import { OpenCodeAdapter } from './adapter'
import {
  configuredOpenCodeResources,
  globalOpenCodeMcpFile,
  globalOpenCodeResources
} from './configured-resources'
import { openCodeContextWindow } from './context-usage'
import { openCodeDiscovery } from './discovery-cache'
import { openCodeGlobalConfigFiles, openCodeGlobalPluginFingerprint } from './global-plugins'
import { openCodeProjectResources } from './project-settings'
import { OpenCodeServerPool } from './server'
import { readUserOpenCodeSettings } from './settings'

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
