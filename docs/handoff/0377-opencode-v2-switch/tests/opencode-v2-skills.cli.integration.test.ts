// 0377 AT-04 — 앱의 스킬 화면은 CLI가 읽는 폴더의 스킬을 보인다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { basename, join, relative } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { readSkillCatalog } from '../../src/data/app/skill-catalog'
import { scaledBudget } from '../test-time.mjs'
import { versions, worlds, type World } from './opencode-v2-channel.testfixture'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))

const skill = (name: string): string => `---\nname: ${name}\ndescription: 설명\n---\n본문\n`

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s의 전역 스킬',
  (version) => {
    const world = worlds(version)
    const files = (at: World, folder: string, skills: string[]): Promise<string> =>
      at.folder(
        relative(at.root, folder),
        Object.fromEntries(skills.map((path) => [`${path}/SKILL.md`, skill(basename(path))]))
      )

    it.each([
      ['기본 폴더', false, ['one', 'two']],
      ['OPENCODE_CONFIG_DIR로 바꾼 폴더', true, ['four', 'three']]
    ])('%s의 스킬만 보인다', async (_, moved, names) => {
      const at = await world()
      await files(at, join(at.home, 'config', 'opencode'), [
        'skill/one',
        'skills/two',
        'elsewhere/no'
      ])
      const custom = await files(at, join(at.root, 'other'), ['skill/three', 'skills/four'])
      // 1.x의 플러그인이 들고 있던 스킬. 2.x는 읽지 않는다.
      await files(at, join(at.home, 'cache', 'opencode', 'packages', 'old'), ['skills/plugin'])
      const cwd = await at.folder('프로젝트')
      const env = { ...at.request(cwd).env, ...(moved ? { OPENCODE_CONFIG_DIR: custom } : {}) }
      const { client } = await at.server(cwd, { env })
      // 나머지는 CLI에 들어 있는 스킬이다
      const read = (await client.skill.list({ location: { directory: cwd } })).data
        .filter(({ path }) => path.startsWith(at.root))
        .map(({ id }) => id)
      const shown = (await readSkillCatalog([], {}, at.home, env))
        .filter(({ sourceId }) => sourceId.endsWith(':opencode'))
        .map(({ name }) => name)
      expect(read.sort()).toEqual(names)
      expect(shown.sort()).toEqual(names)
    })
  }
)
