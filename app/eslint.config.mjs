import { defineConfig } from 'eslint/config'
import tseslint from '@electron-toolkit/eslint-config-ts'
import eslintConfigPrettier from '@electron-toolkit/eslint-config-prettier'
import eslintPluginReact from 'eslint-plugin-react'
import eslintPluginReactHooks from 'eslint-plugin-react-hooks'
import eslintPluginReactRefresh from 'eslint-plugin-react-refresh'
import eslintPluginBoundaries from 'eslint-plugin-boundaries'
import eslintPluginImport from 'eslint-plugin-import'
import { harnessBoundary } from './scripts/harness-boundary.mjs'

export default defineConfig(
  { ignores: ['**/node_modules', '**/dist', '**/out'] },
  tseslint.configs.recommended,
  eslintPluginReact.configs.flat.recommended,
  eslintPluginReact.configs.flat['jsx-runtime'],
  {
    settings: {
      react: {
        version: 'detect'
      }
    }
  },
  {
    files: ['**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': eslintPluginReactHooks,
      'react-refresh': eslintPluginReactRefresh
    },
    rules: {
      ...eslintPluginReactHooks.configs.recommended.rules,
      ...eslintPluginReactRefresh.configs.vite.rules,
      // Provider 파일은 컴포넌트 (*Provider) + 동반 hook (use*Context) 을 함께 export
      // 하는 표준 패턴. fast-refresh 가 안전하게 다룰 수 있도록 hook export 를 명시 허용.
      'react-refresh/only-export-components': [
        'warn',
        {
          allowConstantExport: true,
          allowExportNames: [
            'useChatContext',
            'useBackendContext',
            'useSessionsContext',
            'useProjectsContext',
            'useTweakContext'
          ]
        }
      ]
    }
  },

  {
    files: ['scripts/**/*.mjs'],
    rules: {
      '@typescript-eslint/explicit-function-return-type': 'off'
    }
  },
  // Renderer 4-layer 경계 강제 — app → pages → features → shared, features 간 cross-import 금지.
  // CLAUDE.md "Cross-feature 의존 결정 트리" 1번 (feature 간 import 금지) 을 lint 레벨로 보장.
  {
    files: ['src/renderer/src/**/*.{ts,tsx}'],
    plugins: { boundaries: eslintPluginBoundaries },
    settings: {
      'boundaries/root-path': '.',
      'import/resolver': {
        node: { extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'] }
      },
      'boundaries/include': ['src/renderer/src/**/*'],
      'boundaries/elements': [
        // root: src/renderer/src/ 직속 entry 파일 (App.tsx, main.tsx, env.d.ts)
        { type: 'root', pattern: 'src/renderer/src/*.{ts,tsx}', mode: 'file' },
        { type: 'app', pattern: 'src/renderer/src/app', mode: 'folder' },
        { type: 'pages', pattern: 'src/renderer/src/pages', mode: 'folder' },
        {
          type: 'features',
          pattern: 'src/renderer/src/features/*',
          mode: 'folder',
          capture: ['feature']
        },
        { type: 'shared', pattern: 'src/renderer/src/shared', mode: 'folder' }
      ]
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          rules: [
            {
              from: { type: 'root' },
              allow: { to: { type: ['app', 'pages', 'features', 'shared', 'root'] } }
            },
            {
              from: { type: 'app' },
              allow: { to: { type: ['app', 'pages', 'features', 'shared'] } }
            },
            { from: { type: 'pages' }, allow: { to: { type: ['pages', 'features', 'shared'] } } },
            { from: { type: 'features' }, allow: { to: { type: 'shared' } } },
            {
              from: { type: 'features' },
              allow: {
                to: { type: 'features', captured: { feature: '{{from.feature}}' } }
              }
            },
            { from: { type: 'shared' }, allow: { to: { type: 'shared' } } }
          ]
        }
      ]
    }
  },
  // Node 쪽 네 실행 주체(main·agent·data·node) 공통 레이어 경계 강제 (handoff 0062 · 0340 D-011).
  // DAG: shared → infra → adapters(ports&adapters) → contracts(타입 계약) → features(수직 슬라이스) → app(컴포지션 루트).
  // 핵심 규칙: **features 는 같은 feature + contracts/adapters/infra/shared 만** — feature↔feature 교차 차단(주체 무관).
  // contracts = node 내부 타입 계약(TurnContext·bus-events·ports·session-state, 구현 최소). import/no-cycle 로
  // 같은-레이어 순환까지 차단(0011 config↔mcp 재발 방지).
  {
    files: ['src/{main,agent,data,node}/**/*.ts', 'src/shared/**/*.ts'],
    plugins: { boundaries: eslintPluginBoundaries, import: eslintPluginImport },
    settings: {
      'boundaries/root-path': '.',
      'import/parsers': { '@typescript-eslint/parser': ['.ts', '.tsx'] },
      'import/resolver': {
        node: { extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'] }
      },
      'boundaries/include': ['src/{main,agent,data,node}/**/*', 'src/shared/**/*'],
      // 순서 = specific → catch-all (adapter-impl 가 adapters 보다 먼저).
      'boundaries/elements': [
        { type: 'main-root', pattern: 'src/main/*.ts', mode: 'file' },
        { type: 'shared', pattern: 'src/*/shared', mode: 'folder' },
        { type: 'app', pattern: 'src/*/app', mode: 'folder' },
        { type: 'adapter-common', pattern: 'src/*/adapters/common', mode: 'folder' },
        // 어댑터 구현체(claude·opencode 서브폴더) — engine 별 격리(주체 건너도 같은 엔진은 한 덩어리).
        {
          type: 'adapter-impl',
          pattern: 'src/*/adapters/*',
          mode: 'folder',
          capture: ['subject', 'engine']
        },
        { type: 'adapters', pattern: 'src/*/adapters', mode: 'folder' },
        {
          type: 'features',
          pattern: 'src/*/features/*',
          mode: 'folder',
          capture: ['subject', 'feature']
        },
        { type: 'contracts', pattern: 'src/*/contracts', mode: 'folder' },
        { type: 'infra', pattern: 'src/*/infra', mode: 'folder' },
        { type: 'shared', pattern: 'src/shared', mode: 'folder' }
      ]
    },
    rules: {
      // 0124 AC3 — node 쪽·shared 는 console 직접 호출 금지(중앙 로거로만). 예외는 아래
      // infra/log/** override (emergency 경로 + dev 콘솔 미러 구현부) 한정.
      'no-console': 'error',
      'import/no-cycle': ['error', { maxDepth: Infinity }],
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          rules: [
            // 컴포지션 루트(index.ts·app/) → 전부 (구체 엔진명 리터럴 허용, 1회성 배선).
            {
              from: { type: 'main-root' },
              allow: {
                to: {
                  type: [
                    'main-root',
                    'app',
                    'adapters',
                    'adapter-common',
                    'adapter-impl',
                    'features',
                    'contracts',
                    'infra',
                    'shared'
                  ]
                }
              }
            },
            {
              from: { type: 'app' },
              allow: {
                to: {
                  type: [
                    'app',
                    'main-root',
                    'adapters',
                    'adapter-common',
                    'adapter-impl',
                    'features',
                    'contracts',
                    'infra',
                    'shared'
                  ]
                }
              }
            },
            // adapters(ports&adapters) → 구현체·infra·shared.
            {
              from: { type: 'adapters' },
              allow: {
                to: { type: ['adapters', 'adapter-common', 'adapter-impl', 'infra', 'shared'] }
              }
            },
            {
              from: { type: 'adapter-common' },
              allow: { to: { type: ['adapter-common', 'infra', 'shared'] } }
            },
            {
              from: { type: 'adapter-impl' },
              allow: { to: { type: 'adapter-impl', captured: { engine: '{{from.engine}}' } } }
            },
            {
              from: { type: 'adapter-impl' },
              allow: { to: { type: ['adapters', 'adapter-common', 'infra', 'shared'] } }
            },
            // features → **같은 feature 만** (교차 차단) + contracts/adapters/infra/shared.
            {
              from: { type: 'features' },
              allow: { to: { type: 'features', captured: { feature: '{{from.feature}}' } } }
            },
            {
              from: { type: 'features' },
              allow: {
                to: {
                  type: [
                    'contracts',
                    'adapters',
                    'adapter-common',
                    'adapter-impl',
                    'infra',
                    'shared'
                  ]
                }
              }
            },
            {
              from: { type: 'contracts' },
              allow: {
                to: { type: ['contracts', 'adapters', 'adapter-common', 'infra', 'shared'] }
              }
            },
            { from: { type: 'infra' }, allow: { to: { type: ['infra', 'shared'] } } },
            { from: { type: 'shared' }, allow: { to: { type: 'shared' } } }
          ]
        }
      ]
    }
  },
  // 0341 — 처분표가 정한 자리로 옮긴 시험 4건은 그 계층이 production 에서는 가져오지 못하는 구현을 같은 파일에서 함께 구동한다(원래 제목이 한 파일에 남아야 한다).
  // 시험 경계 규칙 (n)(`scripts/check-ui-thread.mjs`)은 이 파일들을 그대로 판정한다 — 여기서는 계층 방향만 푼다. 새 시험은 이 목록에 더하지 않고 app 계층에 둔다.
  {
    files: [
      'src/agent/adapters/claude/adapter.attachments.test.ts',
      'src/agent/infra/git/git-execution.test.ts',
      'src/data/features/extensions/common/skills/scan.native-paths.test.ts',
      'src/data/features/history/paged-recovery.integration.test.ts'
    ],
    rules: { 'boundaries/dependencies': 'off' }
  },
  // 호스트 프로그램 실행은 Git runner, Plugin 구현, 소유 로컬 OpenCode 서버로 한정한다.
  {
    files: ['src/{main,agent,data,node}/**/*.ts'],
    ignores: [
      'src/agent/infra/git/gateway.ts',
      'src/agent/infra/git/runner.ts',
      'src/agent/adapters/opencode/v1/server.ts',
      'src/*/features/plugins/**',
      // 예약 shell 명령 — 사용자가 적은 명령을 셸로 실행하는 것이 기능 자체다.
      // 경계는 docs/arch/backend/security.md §1.10.
      'src/node/infra/shell/shell-runner.ts',
      '**/*.test.ts',
      '**/*.testfixture.ts'
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: [{ name: 'child_process' }, { name: 'node:child_process' }] }
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportExpression[source.value=/^(node:)?child_process$/]',
          message: 'Use the Git gateway or a Plugin implementation.'
        },
        {
          selector:
            "CallExpression[callee.name='require'][arguments.0.value=/^(node:)?child_process$/]",
          message: 'Use the Git gateway or a Plugin implementation.'
        }
      ]
    }
  },
  // Plugin도 Git runner를 직접 가져오지 못한다. 실행 import 예외와 분리한다.
  {
    files: ['src/{main,agent,data,node}/**/*.ts'],
    ignores: [
      'src/agent/infra/git/gateway.ts',
      'src/agent/infra/git/runner.ts',
      '**/*.test.ts',
      '**/*.testfixture.ts'
    ],
    rules: {
      'import/no-restricted-paths': [
        'error',
        {
          zones: [
            { target: './src/main', from: './src/agent/infra/git/runner.ts' },
            { target: './src/agent', from: './src/agent/infra/git/runner.ts' },
            { target: './src/data', from: './src/agent/infra/git/runner.ts' },
            { target: './src/node', from: './src/agent/infra/git/runner.ts' }
          ]
        }
      ]
    }
  },
  // OpenCode SDK와 CLI 프로토콜은 v1 구현에만 둔다. 제품 공통 UI/포트는 SDK를 import하지 않는다.
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.ts', '**/*.test.tsx', '**/*.testfixture.ts'],
    plugins: { harness: harnessBoundary },
    rules: { 'harness/version-boundary': 'error', 'harness/ownership': 'error' }
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/*/adapters/opencode/v1/**'],
    plugins: { harness: harnessBoundary },
    rules: {
      'harness/sdk-version': 'error'
    }
  },
  // no-console 예외(0124 AC3) — 로깅 인프라 내부의 emergency 경로·dev 콘솔 미러 구현부만.
  {
    files: ['src/*/infra/log/**/*.ts'],
    rules: { 'no-console': 'off' }
  },
  eslintConfigPrettier
)
