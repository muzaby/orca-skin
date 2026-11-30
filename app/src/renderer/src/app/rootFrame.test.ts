import { describe, expect, it } from 'vitest'
import type { ProviderGateState } from '../../../shared/ipc'
import { rootFrame } from './rootFrame'

const gate = (patch?: Partial<ProviderGateState>): ProviderGateState => ({
  required: true,
  passed: true,
  bypassed: false,
  dailyRelogin: [],
  ...patch
})

describe('rootFrame', () => {
  it('부팅 실패가 게이트보다 먼저다 — main 이 죽었으면 로그인할 상대가 없다', () => {
    expect(
      rootFrame({ bootPhase: 'failed', gate: gate(), resuming: false, updateBoot: 'open' })
    ).toBe('boot-failure')
    // 게이트 미판정이어도 실패가 이긴다.
    expect(rootFrame({ bootPhase: 'failed', gate: null, resuming: true, updateBoot: 'open' })).toBe(
      'boot-failure'
    )
  })

  it('게이트 미판정이면 통과시키지 않는다 — fail-closed', () => {
    // main 이 잠깐 응답하지 못하는 사이 로그인 강제 빌드가 무인증으로 열리면 안 된다.
    expect(rootFrame({ bootPhase: 'ready', gate: null, resuming: false, updateBoot: 'open' })).toBe(
      'waiting'
    )
  })

  it('부팅이 끝나지 않았으면 대기한다', () => {
    expect(
      rootFrame({ bootPhase: 'running', gate: gate(), resuming: false, updateBoot: 'open' })
    ).toBe('waiting')
  })

  it('게이트를 통과하지 못했으면 로그인 화면이다', () => {
    expect(
      rootFrame({
        bootPhase: 'ready',
        gate: gate({ passed: false }),
        resuming: false,
        updateBoot: 'open'
      })
    ).toBe('gate')
  })

  it('날짜 경계로 다시 로그인이 필요하면 로그인 화면이다', () => {
    expect(
      rootFrame({
        bootPhase: 'ready',
        gate: gate({ passed: false, dailyRelogin: ['corporate'] }),
        resuming: false,
        updateBoot: 'open'
      })
    ).toBe('gate')
  })

  // 0194 의 요구: 복원은 대기 화면이 떠 있는 동안 돌아야 한다. 여기서 'app' 을 내주면 나머지
  // Auth 의 재로그인 창이 **메인 UI 뒤에서** 뜬다.
  it('복원이 진행 중이면 통과 후에도 대기한다 — 라벨이 다른 대기다', () => {
    expect(
      rootFrame({ bootPhase: 'ready', gate: gate(), resuming: true, updateBoot: 'open' })
    ).toBe('waiting-resume')
  })

  // 0194 D5. 라벨 선택이 컴포넌트에 있던 동안, 이 조합은 **부팅 대기인데 "연결 복원" 라벨**을
  // 달았다 — 프레임은 `waiting` 인데 컴포넌트가 `resuming` 을 한 번 더 읽었기 때문이다.
  // 판정을 셀렉터로 내리면 그 조합이 여기서 잠긴다.
  it('부팅이 안 끝났으면 `resuming` 이어도 그냥 대기다 — 복원 라벨이 아니다', () => {
    expect(
      rootFrame({ bootPhase: 'running', gate: gate(), resuming: true, updateBoot: 'open' })
    ).toBe('waiting')
  })

  it('게이트 미판정이면 `resuming` 이어도 그냥 대기다', () => {
    expect(rootFrame({ bootPhase: 'ready', gate: null, resuming: true, updateBoot: 'open' })).toBe(
      'waiting'
    )
  })

  it('통과했고 복원이 끝났으면 메인 UI 다', () => {
    expect(
      rootFrame({ bootPhase: 'ready', gate: gate(), resuming: false, updateBoot: 'open' })
    ).toBe('app')
  })

  it('우회로 통과한 경우도 복원이 끝나면 들어간다', () => {
    const bypassed = gate({ bypassed: true })
    expect(
      rootFrame({ bootPhase: 'ready', gate: bypassed, resuming: false, updateBoot: 'open' })
    ).toBe('app')
  })

  // 0336 AC14 — 업데이트 부팅 게이트. 설치 중은 무엇보다 먼저, 판정 전은 대기다.
  it('시작 때 찾은 새 버전을 설치하는 중이면 부팅 실패·로그인보다 먼저 업데이트 화면이다', () => {
    expect(
      rootFrame({ bootPhase: 'failed', gate: null, resuming: false, updateBoot: 'installing' })
    ).toBe('updating')
    expect(
      rootFrame({ bootPhase: 'running', gate: gate(), resuming: true, updateBoot: 'installing' })
    ).toBe('updating')
    expect(
      rootFrame({
        bootPhase: 'ready',
        gate: gate({ passed: false }),
        resuming: false,
        updateBoot: 'installing'
      })
    ).toBe('updating')
  })

  it('업데이트 부팅 판정 전이면 부팅·게이트가 끝났어도 대기한다', () => {
    expect(
      rootFrame({ bootPhase: 'ready', gate: gate(), resuming: false, updateBoot: 'pending' })
    ).toBe('waiting')
    expect(
      rootFrame({ bootPhase: 'ready', gate: gate(), resuming: true, updateBoot: 'pending' })
    ).toBe('waiting')
  })

  it('판정 전이어도 부팅 실패면 실패 화면이다 — 실패 화면이 대기에 가려지지 않는다', () => {
    expect(
      rootFrame({ bootPhase: 'failed', gate: gate(), resuming: false, updateBoot: 'pending' })
    ).toBe('boot-failure')
  })
})
