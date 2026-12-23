import { expectTypeOf, it } from 'vitest'
import type { SessionEvent } from '../../../shared/session-events'
import type {
  TurnAskAnswer,
  UserCommitBatch,
  UserCommitResult
} from '../../../node/shared/peer-protocol'
import type { PublishInput, SessionPublisher } from '../../contracts/session-publisher'

type SessionEventOf<T extends SessionEvent['type']> = Extract<SessionEvent, { type: T }>

it('carries optional oo messageKey identity on session events and required messageKey on prompt.accepted', () => {
  expectTypeOf<SessionEventOf<'session.message'>['oo']>().toEqualTypeOf<
    | {
        messageKey?: string
        messageKeySource?: 'owner'
      }
    | undefined
  >()
  expectTypeOf<NonNullable<SessionEventOf<'session.tool'>['oo']>['messageKey']>().toEqualTypeOf<
    string | undefined
  >()
  expectTypeOf<
    NonNullable<SessionEventOf<'session.tool'>['oo']>['messageKeySource']
  >().toEqualTypeOf<'owner' | undefined>()
  expectTypeOf<NonNullable<SessionEventOf<'prompt.accepted'>['oo']>['messageKey']>().toEqualTypeOf<
    string
  >()
})

it('keeps the peer identity fields, commit result and required turn-aware relay contract', () => {
  expectTypeOf<Pick<TurnAskAnswer, 'messageKey'>>().toEqualTypeOf<{ messageKey?: string }>()
  expectTypeOf<Pick<UserCommitBatch, 'messageKey'>>().toEqualTypeOf<{ messageKey?: string }>()
  expectTypeOf<UserCommitResult>().toEqualTypeOf<{ id: number; created: boolean }>()
  expectTypeOf<SessionPublisher<string>['publish']>().toEqualTypeOf<
    (input: PublishInput<string>) => void
  >()
})
