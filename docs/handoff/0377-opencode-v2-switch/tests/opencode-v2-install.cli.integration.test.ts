// 0377 AT-05 — 쓸 수 없는 OpenCode는 까닭과 할 일을 함께 알리고, 2.x를 설치하고 돌아오면 바로 쓴다(보호 시험 · 설계 턴 작성, 구현자 수정 불가).
import { chmod, copyFile, mkdir, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { load } from 'cheerio'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { AdapterRegistry } from '../../src/agent/adapters/common/registry'
import { createOpenCodeAdapter } from '../../src/agent/adapters/opencode'
import { HarnessUnavailableNotice } from '../../src/renderer/src/features/chat/components/HarnessUnavailableNotice'
import { i18n } from '../../src/renderer/src/shared/i18n'
import { en } from '../../src/renderer/src/shared/i18n/resources/en'
import { ko } from '../../src/renderer/src/shared/i18n/resources/ko'
import { scaledBudget } from '../test-time.mjs'
import { CLIS, versions, worlds } from './opencode-v2-channel.testfixture'

vi.setConfig(scaledBudget({ testTimeout: 60_000, hookTimeout: 30_000 }))
afterEach(async () => {
  vi.unstubAllEnvs()
  await i18n.changeLanguage('ko')
})

const windows = process.platform === 'win32'

describe.skipIf(!versions.length).each(versions.length ? versions : ['없음'])(
  'OpenCode %s를 설치하는 PC',
  (version) => {
    const world = worlds(version)

    it('없음 · 1.x · 덜 된 설치마다 할 일을 알리고, 설치하고 돌아오면 쓸 수 있다', async () => {
      const at = await world()
      // npm의 전역 폴더
      const folder = await at.folder('npm')
      const modules = join(folder, 'node_modules')
      const old = join(modules, 'opencode-ai', 'bin', windows ? 'opencode.exe' : 'opencode')
      const cli = join(modules, '@opencode', 'cli', 'bin', 'opencode.exe')
      await mkdir(dirname(old), { recursive: true })
      await mkdir(dirname(cli), { recursive: true })
      vi.stubEnv('PATH', folder)
      const adapter = createOpenCodeAdapter({
        dataDirectory: join(at.root, '앱', 'opencode'),
        preferences: () => undefined,
        fetchImpl: fetch
      })
      const checked = vi.spyOn(adapter, 'isInstalled')
      const registry = new AdapterRegistry([adapter], 'opencode')
      onTestFinished(() => registry.close())
      /** 다른 창에 갔다가 앱으로 돌아온다. */
      const back = async (): Promise<ReturnType<AdapterRegistry['availability']>> => {
        registry.focusRecheck()
        return registry.settled('opencode')
      }
      /** 화면에 보이는 글 — 한국어와 영어 */
      const shown = async (): Promise<string[]> => {
        const availability = registry.availability('opencode')
        const texts: string[] = []
        for (const language of ['ko', 'en']) {
          await i18n.changeLanguage(language)
          const notice = createElement(HarnessUnavailableNotice, {
            backend: 'opencode',
            availability
          })
          texts.push(load(renderToStaticMarkup(notice)).text())
        }
        return texts
      }
      const told = async (
        reason: 'missing' | 'unsupported' | 'incomplete',
        work: string[]
      ): Promise<void> => {
        const [korean, english] = await shown()
        expect(korean).toContain(ko.harnessUnavailable[reason])
        expect(english).toContain(en.harnessUnavailable[reason])
        for (const text of [korean, english]) for (const step of work) expect(text).toContain(step)
      }

      await registry.refreshInstallState('opencode')
      await told('missing', ['npm i -g @opencode/cli'])

      // Windows에서는 1.x인 척하는 실행 파일을 만들 수 없어 다른 버전 번호를 내는 것으로 본다
      if (windows) await copyFile(process.execPath, old)
      else await writeFile(old, '#!/bin/sh\necho 1.18.27\n')
      await chmod(old, 0o755)
      await back()
      await told(
        'unsupported',
        windows
          ? ['2.x(2.4.6 이상)를 설치']
          : ['npm uninstall -g opencode-ai', 'npm i -g @opencode/cli']
      )
      checked.mockClear()
      await back()
      expect(checked).not.toHaveBeenCalled()

      // 1.x를 지우고 설치했지만 패키지 관리자가 설치 스크립트를 막았다
      await rm(join(modules, 'opencode-ai'), { recursive: true })
      await writeFile(cli, 'echo "postinstall did not run"')
      await back()
      await told('incomplete', ['설치 스크립트를 허용', '@opencode/cli'])

      await copyFile(CLIS[version], cli)
      await chmod(cli, 0o755)
      expect(await back()).toEqual({ id: 'opencode', installed: true, usable: true, version })
    })
  }
)
