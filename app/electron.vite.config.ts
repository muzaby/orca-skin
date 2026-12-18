import { domFreeEntityDecoder, markdownWorkerBuild } from './scripts/markdown-worker-build.mjs'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { Plugin } from 'vite'

const packageJson = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8')
) as { version: string }
const appVersion = packageJson.version

// electron-vite 의 renderer preset 은 production 빌드에서 `base` 를 `./` 로 강제 설정
// (file:// 로딩 호환용). app:// 커스텀 스킴 + BrowserRouter 조합에서는 deep URL 진입 시
// `./assets/…` 가 `app://renderer/projects/abc/assets/…` 로 해석돼 404 → 화면 white.
// 따라서 preset 이 끝난 뒤(`enforce: 'post'`) `base` 를 절대 경로 `/` 로 되돌린다.
function absoluteRendererBase(): Plugin {
  return {
    name: 'orcinus-orca:absolute-renderer-base',
    enforce: 'post',
    config(config) {
      config.base = '/'
    }
  }
}

export default defineConfig({
  main: {
    build: {
      // ESM 전용 SDK 는 CommonJS main 에서 require 하지 않도록 번들에 포함한다(ACP SDK 는 ADR-026).
      externalizeDeps: { exclude: ['@opencode-ai/sdk', '@agentclientprotocol/sdk'] },
      // 셸 하나와 호스트 둘(0324 D-034) — 셸이 `out/main/<kind>-host.js` 를 utility 프로세스로 띄운다.
      rollupOptions: {
        input: {
          index: resolve('src/main/index.ts'),
          'data-host': resolve('src/data/app/data-host/entry.ts'),
          'agent-host': resolve('src/agent/app/agent-host/entry.ts')
        }
      }
    }
  },
  preload: {},
  renderer: {
    build: { minify: 'esbuild' },
    // 계산 워커(`shared/compute/worker`)는 동적 import 로 문법을 나눠 싣는다 — 모듈 워커로 낸다.
    worker: { format: 'es', plugins: () => [markdownWorkerBuild()] },
    define: {
      __APP_VERSION__: JSON.stringify(appVersion)
    },
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        // 계산·Markdown 워커에는 document가 없다 — dev·사전 번들·빌드 모두 DOM 없는 판으로(0331 D-035).
        'decode-named-character-reference': domFreeEntityDecoder()
      }
    },
    plugins: [react(), tailwindcss(), absoluteRendererBase()]
  }
})
