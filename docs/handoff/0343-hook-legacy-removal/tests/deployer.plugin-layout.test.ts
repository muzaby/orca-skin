// 0343 IT-02 (AR-02 ↔ IT-02 · AC4) — Claude 플러그인 패키지 레이아웃.
//
// Orcinus orca 는 엔진 네이티브 hook 자산을 배포하지 않는다(D-002·D-005) — 관찰은 에이전트 hook,
// 차단은 어댑터 정책·승인 콜백이 맡는다. 그래서 플러그인 패키지에 빈 `hooks/` 스캐폴드를 두지 않고,
// 사람이 `sources/hooks/<engine>` 에 무엇을 두어도 dist 에 hooks 가 생기지 않는다. 나머지 레이아웃
// (매니페스트 · skills · agents · .mcp.json)은 그대로다.

import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { deploy } from './deployer'
import { PRODUCT_SLUG } from '../../../../shared/product'

let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'oo-plugin-layout-'))
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
})

function seed(path: string, content: string): void {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, content, 'utf8')
}

/** dist 아래 모든 디렉토리 이름(상대 경로 아님 — 이름만). */
function directoryNames(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? [entry.name, ...directoryNames(join(dir, entry.name))] : []
  )
}

describe('Claude 플러그인 패키지에는 hooks 스캐폴드가 없다 (0343 AC4)', () => {
  it('배포 뒤 플러그인 패키지는 매니페스트·skills·agents·.mcp.json 만 갖고 hooks 디렉토리는 없다', async () => {
    seed(join(root, 'sources', 'skills', 'demo', 'SKILL.md'), '# demo')
    seed(join(root, 'sources', 'mcp', 'mcp.json'), '{"mcpServers":{}}')
    await deploy('claude', { mcpConfig: {} }, root)

    const plugin = join(root, 'dist', 'claude', 'plugins', PRODUCT_SLUG)
    expect(existsSync(join(plugin, '.claude-plugin', 'plugin.json'))).toBe(true)
    expect(existsSync(join(plugin, 'skills', 'demo', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(plugin, 'agents'))).toBe(true)
    expect(existsSync(join(plugin, '.mcp.json'))).toBe(true)
    expect(existsSync(join(plugin, 'hooks'))).toBe(false)
  })

  it('sources/hooks/<engine> 에 파일이 있어도 dist 어디에도 hooks 디렉토리가 생기지 않는다', async () => {
    seed(join(root, 'sources', 'skills', 'demo', 'SKILL.md'), '# demo')
    seed(join(root, 'sources', 'hooks', 'claude', 'hooks.json'), '{"hooks":{}}')
    seed(join(root, 'sources', 'mcp', 'mcp.json'), '{"mcpServers":{}}')
    await deploy('claude', { mcpConfig: {} }, root)

    const dist = join(root, 'dist', 'claude')
    expect(existsSync(dist)).toBe(true)
    expect(directoryNames(dist)).not.toContain('hooks')
  })
})
