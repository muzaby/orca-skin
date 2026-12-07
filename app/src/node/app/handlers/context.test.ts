import { expectTypeOf, it } from 'vitest'
import type { RouterContext } from '../../../agent/app/context'
import type { registerBootHandlers } from '../../../data/app/handlers/boot'
import type { registerCostHandlers } from '../../../data/app/handlers/cost'
import type { registerEngineHandlers } from '../../../agent/app/handlers/engine'
import type { registerFilesHandlers } from '../../../data/app/handlers/files'
import type { registerMcpHandlers } from '../../../data/app/handlers/mcp'
import type { registerMiscHandlers } from '../../../agent/app/handlers/misc'
import type { registerProjectHandlers } from '../../../data/app/handlers/project'
import type { registerSessionHandlers } from '../../../data/app/handlers/session'
import type { registerSettingsHandlers } from '../../../data/app/handlers/settings'
import type { registerSkillsHandlers } from '../../../data/app/handlers/skills'
import type { registerUpdateHandlers } from '../../../main/app/handlers/update'

// 타입 검사는 typecheck:test가 수행한다. Electron 모듈은 타입만 읽고 실제 로드하지 않는다.
it('handler parameters expose only the consumed composition properties', () => {
  expectTypeOf<keyof Parameters<typeof registerBootHandlers>[0]>().toEqualTypeOf<'getBootReport'>()
  expectTypeOf<keyof Parameters<typeof registerCostHandlers>[0]>().toEqualTypeOf<'cost'>()
  expectTypeOf<keyof Parameters<typeof registerUpdateHandlers>[0]>().toEqualTypeOf<'updates'>()
  expectTypeOf<keyof Parameters<typeof registerFilesHandlers>[0]>().toEqualTypeOf<'db' | 'getCwd'>()
  expectTypeOf<keyof Parameters<typeof registerProjectHandlers>[0]>().toEqualTypeOf<'db'>()
  expectTypeOf<keyof Parameters<typeof registerSessionHandlers>[0]>().toEqualTypeOf<
    'db' | 'settings' | 'getCwd'
  >()
  expectTypeOf<keyof Parameters<typeof registerSettingsHandlers>[0]>().toEqualTypeOf<
    'settings' | 'scheduler'
  >()
  expectTypeOf<keyof Parameters<typeof registerMcpHandlers>[0]>().toEqualTypeOf<
    'mcp' | 'deployExtensions'
  >()
  expectTypeOf<keyof Parameters<typeof registerSkillsHandlers>[0]>().toEqualTypeOf<
    'getSkills' | 'settings' | 'deployExtensions' | 'refreshSkills'
  >()
  expectTypeOf<keyof Parameters<typeof registerMiscHandlers>[0]>().toEqualTypeOf<
    'registry' | 'debugMock' | 'harness'
  >()
  expectTypeOf<keyof Parameters<typeof registerEngineHandlers>[0]>().toEqualTypeOf<
    'deployExtensions' | 'harness'
  >()
  expectTypeOf<Extract<keyof RouterContext, 'auth' | 'gate'>>().toBeNever()
})
