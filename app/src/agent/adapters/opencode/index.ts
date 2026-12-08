import { implementation } from './v1'

// 현재는 1.x만 선택한다. 향후 버전은 동일 중립 계약을 구현해 이 조립점에서 선택한다.
// SDK 비의존 설정·모델 파서·스킬 경로는 데이터 호스트용 `adapters/opencode/config.ts`가 소유한다.
export const createOpenCodeAdapter = implementation.createAdapter
export const readUserOpenCodeSettings = implementation.readUserSettings
export const configuredOpenCodeResources = implementation.configuredResources
export const globalOpenCodeResources = implementation.globalResources
export const globalOpenCodeResourcePath = implementation.globalResourcePath
export const openCodeContextWindow = implementation.contextWindow
export type { OpenCodeRuntimeOptions, OpenCodeServer } from './implementation'

export const openCodeProjectResources = implementation.projectResources

export const openCodeGlobalConfigFiles = implementation.globalPluginFiles
export const openCodeGlobalPluginFingerprint = implementation.globalPluginFingerprint
export const invalidateOpenCodeDiscovery = implementation.invalidateDiscovery
