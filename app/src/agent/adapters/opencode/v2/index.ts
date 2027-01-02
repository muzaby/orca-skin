import { readUserOpenCodeSettings } from '../../../../node/adapters/opencode/config'
import type { OpenCodeImplementation } from '../implementation'
import { OpenCodeAdapter } from './adapter'
import { openCodeContextWindow } from './choice'
import {
  configuredOpenCodeResources,
  globalOpenCodeMcpFile,
  globalOpenCodeResources,
  openCodeGlobalConfigFiles,
  openCodeGlobalPluginFingerprint,
  openCodeProjectResources
} from './configured-resources'
import { OpenCodeServers } from './server'

export const implementation: OpenCodeImplementation = {
  // 설정을 읽은 결과를 보관하지 않는다
  invalidateDiscovery: () => undefined,
  globalPluginFiles: openCodeGlobalConfigFiles,
  globalPluginFingerprint: openCodeGlobalPluginFingerprint,
  projectResources: openCodeProjectResources,
  createAdapter: ({
    dataDirectory,
    preferences,
    instructions,
    fetchImpl,
    extensionControl,
    managedMcp
  }) =>
    new OpenCodeAdapter(
      new OpenCodeServers({
        dataDirectory,
        executablePath: () => preferences()?.executablePath,
        fetchImpl,
        mcp: { control: extensionControl, managed: managedMcp }
      }),
      preferences,
      instructions
    ),
  readUserSettings: readUserOpenCodeSettings,
  configuredResources: configuredOpenCodeResources,
  globalResources: globalOpenCodeResources,
  globalResourcePath: globalOpenCodeMcpFile,
  contextWindow: openCodeContextWindow
}
