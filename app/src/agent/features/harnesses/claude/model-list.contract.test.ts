// 0341 model-catalog 계약 — 에이전트(생산): 같은 설정·런타임 입력에서 파서가 계약 표본의 모델 목록을 낸다.
// 소비(창 composer)는 src/renderer/.../composer/modes.r7.test 가 같은 표본을 받는다.
import { describe, expect, it } from 'vitest'
import {
  parseClaudeModels,
  parseRuntimeModels
} from '../../../../node/features/harnesses/claude/model-parser'
import {
  MODEL_CATALOG_NAMES,
  MODEL_CATALOG_SAMPLE
} from '../../../../shared/contract-model-catalog.testfixture'

describe('Claude 모델 파서', () => {
  it.each(MODEL_CATALOG_NAMES)('설정 ANTHROPIC_MODEL=%s 는 표본의 목록을 낸다', (name) => {
    expect(parseClaudeModels({ env: { ANTHROPIC_MODEL: name } })).toEqual(
      MODEL_CATALOG_SAMPLE[name].settings
    )
  })

  it.each(MODEL_CATALOG_NAMES)('런타임 availableModels=[%s] 는 표본의 목록을 낸다', (name) => {
    expect(parseRuntimeModels({ availableModels: [name] })).toEqual(
      MODEL_CATALOG_SAMPLE[name].runtime
    )
  })

  it('1M 접미사는 모델 이름이 아니라 컨텍스트 표시다', () => {
    expect(MODEL_CATALOG_SAMPLE['claudecode-opus-4.8[1m]'].settings[0]).toMatchObject({
      model: 'claudecode-opus-4.8',
      oneMillionContext: true
    })
  })
})
