// 0352 IT-03 · AR-03 — 같은 공급자 안의 모델 변경은 채널을 다시 띄우지 않는다(보호 시험 · 설계 턴 작성, 구현자
// 수정 불가). 사용자 결정(2026-12-14) — 0128 의 "같은 provider 모델 변경 시 respawn" 을 대체한다. 모델은 포트 설정
// 옵션으로 바꾸고, 공급자가 바뀔 때는 지금처럼 다시 띄운다. 판정 입력 조립(`respawnInputs`)과 규칙(`decideRespawn`)을 함께 본다.

import { describe, expect, it } from 'vitest'
import { decideRespawn } from '../../features/sessions/respawn-policy'
import { respawnInputs, type SpawnRecord } from './respawn-inputs'

const settings = { settings: { env: { ANTHROPIC_BASE_URL: 'https://bedrock.example' } } }
const runtime = (): SpawnRecord =>
  ({
    channelAlive: true,
    spawnedProviderSettings: settings,
    spawnedRuntimeEnvFingerprint: 'fp',
    spawnedRuntimeToolsRevision: undefined
  }) as unknown as SpawnRecord
const prepared = { providerSettings: settings, runtimeEnvFingerprint: 'fp' } as never

const decide = (input: { previous: string; next: string; model: string }): boolean =>
  decideRespawn(
    respawnInputs({
      runtime: { ...runtime(), spawnedModel: 'claude-haiku-5-5' } as SpawnRecord,
      prepared,
      previousProviderKey: input.previous,
      nextProviderKey: input.next,
      model: input.model,
      runtimeToolsRevision: undefined,
      executionCwdRecovered: false
    } as Parameters<typeof respawnInputs>[0])
  )

describe('0352 IT-03 같은 공급자 모델 변경과 재시작', () => {
  it('같은 공급자(Bedrock) 안에서 haiku → sonnet 은 다시 띄우지 않는다', () => {
    expect(
      decide({ previous: 'claude-bedrock', next: 'claude-bedrock', model: 'claude-sonnet-5-5' })
    ).toBe(false)
  })

  it('공급자가 바뀌면(Bedrock → 커스텀 공급자) 다시 띄운다', () => {
    expect(
      decide({ previous: 'claude-bedrock', next: 'claude-custom', model: 'open-model-7b' })
    ).toBe(true)
  })
})
