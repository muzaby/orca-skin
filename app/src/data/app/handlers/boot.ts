import { CHANNELS } from '../../../node/shared/protocol'
import type { BootReport } from '../../../shared/ipc'
import { handlePlain } from '../../../node/infra/ipc/handle'
import type { RouterContext } from '../../../agent/app/context'

export function registerBootHandlers(ctx: Pick<RouterContext, 'getBootReport'>): void {
  handlePlain(CHANNELS.bootReport, (): BootReport => ctx.getBootReport())
}
