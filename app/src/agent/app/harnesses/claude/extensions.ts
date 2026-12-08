import type { McpStore } from '../../../../data/features/extensions/common/mcp/store'
import type { SkillScanRoot } from '../../../../data/features/extensions/common/skills/scan'
import { ExtensionDeploymentService } from '../../../features/extensions/common/extension-deployment-service'
import { deploy } from '../../../features/extensions/claude/deployer'
import { resolveMcpConfig } from '../../../../node/features/extensions/common/mcp/resolve'
import { builtInHarnessPluginRoot } from '../../../features/extensions/claude/plugin'
import { userClaudePluginRoot } from '../../../features/extensions/claude/user-skills'
import { ooConfigDir } from '../../../../node/infra/config/paths'
import { reportError } from '../../../../node/infra/error-report'
import { getLogger } from '../../../../node/infra/log'

export function claudePluginRoots(): string[] {
  return [
    builtInHarnessPluginRoot(ooConfigDir(), 'claude'),
    userClaudePluginRoot(ooConfigDir(), 'claude')
  ]
}

export function createClaudeDeploymentService(
  mcp: Pick<McpStore, 'enabledConfig' | 'resolver'>,
  skillRoots: () => SkillScanRoot[]
): ExtensionDeploymentService {
  const log = getLogger().child('extensions')
  return new ExtensionDeploymentService({
    standard: 'claude',
    deploy: async () => {
      const { config, dropped } = resolveMcpConfig(mcp.enabledConfig(), mcp.resolver())
      for (const d of dropped)
        reportError({
          event: 'mcp.server.skipped',
          scope: 'extensions',
          title: 'mcpServerSkipped',
          level: 'warn',
          detail: d.name + ': ' + d.reason,
          data: { name: d.name, reason: d.reason }
        })
      const result = await deploy('claude', { skillRoots: skillRoots(), mcpConfig: config })
      if (!result.validation.ok) throw new Error('플러그인 배포 검증에 실패했습니다.')
      log.info('extensions.deploy.completed', {
        standard: 'claude',
        validationOk: result.validation.ok
      })
      return result
    },
    onWarning: (message) =>
      reportError({
        event: 'extensions.deploy.warning',
        scope: 'extensions',
        title: 'extensionsFailed',
        level: 'warn',
        detail: message,
        data: { message }
      })
  })
}
