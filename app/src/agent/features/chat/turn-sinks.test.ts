import { expectTypeOf, it } from 'vitest'
import type { SessionEvent, SessionEventType } from '../../../shared/session-events'
import type {
  TurnAskAnswer,
  UserCommitBatch,
  UserCommitResult
} from '../../../node/shared/peer-protocol'
import type { PublishInput, SessionPublisher } from '../../contracts/session-publisher'

type OoOf<T extends SessionEventType> = NonNullable<SessionEvent<T>['oo']>

it('carries an optional identity on each assistant group event, and a required identity on the accepted prompt', () => {
  type GroupFields = {
    [T in 'session.message' | 'session.tool' | 'session.state']: Pick<
      OoOf<T>,
      'messageKey' | 'messageKeySource'
    >
  }
  expectTypeOf<GroupFields>().toEqualTypeOf<
    Record<
      'session.message' | 'session.tool' | 'session.state',
      { messageKey?: string; messageKeySource?: 'owner' }
    >
  >()
  expectTypeOf<Pick<OoOf<'prompt.accepted'>, 'messageKey'>>().toEqualTypeOf<{
    messageKey: string
  }>()
})

it('keeps the peer identity fields, commit result and required turn-aware relay contract', () => {
  expectTypeOf<Pick<TurnAskAnswer, 'messageKey'>>().toEqualTypeOf<{ messageKey?: string }>()
  expectTypeOf<Pick<UserCommitBatch, 'messageKey'>>().toEqualTypeOf<{ messageKey?: string }>()
  expectTypeOf<UserCommitResult>().toEqualTypeOf<{ id: number; created: boolean }>()
  expectTypeOf<SessionPublisher<string>['publish']>().toEqualTypeOf<
    (input: PublishInput<string>) => void
  >()
})
