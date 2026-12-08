// 모델 카탈로그 계약 표본(0341) — Claude 모델 파서가 설정(`ANTHROPIC_MODEL`)·런타임(`availableModels`)에서 만드는 모델 목록. 아무것도 import 하지 않는다.
// 생산(에이전트·노드 파서)은 같은 입력에서 이 목록이 나오는지, 소비(창 composer)는 이 목록을 받아 모드 메뉴·권한 정책이 맞는지 본다.

export const MODEL_CATALOG_NAMES = [
  'claudecode-sonnet-5',
  'claudecode-opus-4.8',
  'claudecode-opus-4.8[1m]',
  'claudecode-opus-4-8[1m]',
  'claudecode-haiku-4.6',
  'claudecode-fable-4-6'
] as const

export interface ModelCatalogEntry {
  alias: string
  model: string
  isCustom: boolean
  oneMillionContext: boolean
  isDefault: boolean
}

// 이름 → 출처별 파서 결과
export const MODEL_CATALOG_SAMPLE: Record<
  (typeof MODEL_CATALOG_NAMES)[number],
  { settings: ModelCatalogEntry[]; runtime: ModelCatalogEntry[] }
> = {
  'claudecode-sonnet-5': {
    settings: [
      {
        alias: 'sonnet',
        model: 'claudecode-sonnet-5',
        isCustom: false,
        oneMillionContext: false,
        isDefault: true
      }
    ],
    runtime: [
      {
        alias: 'sonnet',
        model: 'claudecode-sonnet-5',
        isCustom: false,
        oneMillionContext: false,
        isDefault: true
      }
    ]
  },
  'claudecode-opus-4.8': {
    settings: [
      {
        alias: 'opus',
        model: 'claudecode-opus-4.8',
        isCustom: false,
        oneMillionContext: false,
        isDefault: true
      }
    ],
    runtime: [
      {
        alias: 'opus',
        model: 'claudecode-opus-4.8',
        isCustom: false,
        oneMillionContext: false,
        isDefault: true
      }
    ]
  },
  'claudecode-opus-4.8[1m]': {
    settings: [
      {
        alias: 'opus',
        model: 'claudecode-opus-4.8',
        isCustom: false,
        oneMillionContext: true,
        isDefault: true
      }
    ],
    runtime: [
      {
        alias: 'opus',
        model: 'claudecode-opus-4.8',
        isCustom: false,
        oneMillionContext: true,
        isDefault: true
      }
    ]
  },
  'claudecode-opus-4-8[1m]': {
    settings: [
      {
        alias: 'opus',
        model: 'claudecode-opus-4-8',
        isCustom: false,
        oneMillionContext: true,
        isDefault: true
      }
    ],
    runtime: [
      {
        alias: 'opus',
        model: 'claudecode-opus-4-8',
        isCustom: false,
        oneMillionContext: true,
        isDefault: true
      }
    ]
  },
  'claudecode-haiku-4.6': {
    settings: [
      {
        alias: 'haiku',
        model: 'claudecode-haiku-4.6',
        isCustom: false,
        oneMillionContext: false,
        isDefault: true
      }
    ],
    runtime: [
      {
        alias: 'haiku',
        model: 'claudecode-haiku-4.6',
        isCustom: false,
        oneMillionContext: false,
        isDefault: true
      }
    ]
  },
  'claudecode-fable-4-6': {
    settings: [
      {
        alias: 'fable',
        model: 'claudecode-fable-4-6',
        isCustom: false,
        oneMillionContext: false,
        isDefault: true
      }
    ],
    runtime: [
      {
        alias: 'fable',
        model: 'claudecode-fable-4-6',
        isCustom: false,
        oneMillionContext: false,
        isDefault: true
      }
    ]
  }
}
