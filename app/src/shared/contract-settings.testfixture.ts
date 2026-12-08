// 설정 스냅샷 계약 표본(0341) — 노드가 저장 문서를 파싱해 내는 설정 모양. 아무것도 import 하지 않는다.
// 노드 쪽은 `input` 을 실제 스키마로 파싱해 `settingsSnapshot(changed)` 와 같은지(생산), 창 쪽은 이 스냅샷을 받아
// 설정 화면·store 가 읽는지(소비) 본다. 스키마가 기본값을 바꾸면 노드 쪽 시험이 먼저 red 가 된다.

// 저장 문서가 비었을 때 스키마가 채우는 스냅샷 전체.
export const SETTINGS_DEFAULTS = {
  harnesses: { opencode: { instructions: '', autoApprovePermissions: true } },
  theme: 'white',
  transcriptTextSize: 'medium',
  transcriptWidth: 'medium',
  rightPanelOpen: false,
  rightPanelWidths: { work: 360, code: 520 },
  sidebarCollapsed: false,
  sidebarWidth: 248,
  lastBackend: null,
  lastCwd: null,
  lastSessionId: null,
  lastAgentKind: 'work',
  windowBounds: null,
  mcpEnabled: {},
  mcpMeta: {},
  skillEnabled: {},
  authBypass: false,
  language: '한국어',
  uiLocale: 'ko',
  accountInstructions: '',
  appFont: 'sans',
  notifyOnComplete: false,
  spendingLimitUsd: 90,
  autoUpdate: true,
  scheduler: { usageRecompute: { enabled: false, cron: '0 */1 * * *' } }
} as const

// 저장 문서(`input`)와, 파싱 결과가 기본 스냅샷에서 달라지는 키(`changed`).
export const SETTINGS_CASES = {
  defaults: { input: {}, changed: {} },
  autoUpdateOff: { input: { autoUpdate: false }, changed: { autoUpdate: false } },
  autoUpdateOn: { input: { autoUpdate: true }, changed: {} },
  // 잘못된 값은 기본값(켜짐)으로 복구된다.
  autoUpdateCorrupt: { input: { autoUpdate: 'yes' }, changed: {} },
  agentKindCode: { input: { lastAgentKind: 'code' }, changed: { lastAgentKind: 'code' } },
  // 손상된 값은 첫 실행 고정값(work)이다.
  agentKindCorrupt: { input: { lastAgentKind: 'bogus' }, changed: {} },
  harnessesSaved: {
    input: {
      harnesses: {
        claude: { instructions: 'keep', outputStyle: 'Learning' },
        opencode: { instructions: 'other' }
      }
    },
    changed: {
      harnesses: {
        claude: { instructions: 'keep', outputStyle: 'Learning' },
        opencode: { instructions: 'other', autoApprovePermissions: true }
      }
    }
  },
  opencodeApproveOff: {
    input: { harnesses: { opencode: { autoApprovePermissions: false } } },
    changed: { harnesses: { opencode: { instructions: '', autoApprovePermissions: false } } }
  }
} as const

export type SettingsCaseName = keyof typeof SETTINGS_CASES

// 사례의 파싱 결과 전체 — 창 쪽이 저장소가 돌려주는 값으로 쓴다.
export const settingsSnapshot = (
  changed: Record<string, unknown> = {}
): Record<string, unknown> => ({
  ...SETTINGS_DEFAULTS,
  ...changed
})
export const settingsCase = (name: SettingsCaseName): Record<string, unknown> =>
  settingsSnapshot(SETTINGS_CASES[name].changed)
