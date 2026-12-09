// 스킬 IPC 7종 — 목록·작성·업로드·활성토글·열기·폴더에서 보기·제거 (0179 에서 misc 에서 분리).

import { PRODUCT_DISPLAY_NAME } from '../../../shared/product'
import {
  AuthorSkillSchema,
  CHANNELS,
  SetSkillEnabledSchema,
  SkillTargetSchema,
  UploadSkillSchema,
  type SkillInfo
} from '../../../node/shared/protocol'
import { skillEnabledKey } from '../../features/extensions/common/skills/scan'
import {
  removeOoSkillDir,
  writeAuthoredSkill,
  writeUploadedSkill
} from '../../features/extensions/common/skills/sources'
import { handle, handlePlain } from '../../../node/infra/ipc/handle'
import type { RouterContext } from '../../../agent/app/context'
import { shellServices } from '../../../node/infra/shell-services'

type SkillsHandlerContext = Pick<
  RouterContext,
  'getSkills' | 'settings' | 'deployExtensions' | 'refreshSkills'
>

function findSkill(
  ctx: Pick<RouterContext, 'getSkills'>,
  sourceId: string,
  name: string
): SkillInfo {
  const skill = ctx.getSkills().find((s) => s.sourceId === sourceId && s.name === name)
  if (!skill) throw new Error(`스킬을 찾을 수 없습니다: ${sourceId}/${name}`)
  return skill
}

export function registerSkillsHandlers(ctx: SkillsHandlerContext): void {
  let listing: Promise<SkillInfo[]> | undefined
  const refresh = (): Promise<SkillInfo[]> => {
    const task = ctx.refreshSkills().finally(() => {
      if (listing === task) listing = undefined
    })
    listing = task
    return task
  }
  handlePlain(CHANNELS.skillsList, (): Promise<SkillInfo[]> => listing ?? refresh())

  handle(CHANNELS.skillsAuthor, AuthorSkillSchema, 'reject', async (req): Promise<SkillInfo[]> => {
    await writeAuthoredSkill(req)
    await ctx.deployExtensions()
    return refresh()
  })

  handle(CHANNELS.skillsUpload, UploadSkillSchema, 'reject', async (req): Promise<SkillInfo[]> => {
    await writeUploadedSkill(req)
    await ctx.deployExtensions()
    return refresh()
  })

  handle(
    CHANNELS.skillsSetEnabled,
    SetSkillEnabledSchema,
    'reject',
    async (req): Promise<SkillInfo[]> => {
      const skill = findSkill(ctx, req.sourceId, req.name)
      if (!skill.canToggle) return ctx.getSkills()
      const current = ctx.settings.getAll()
      ctx.settings.patch({
        skillEnabled: {
          ...current.skillEnabled,
          [skillEnabledKey(req.sourceId, req.name)]: req.enabled
        }
      })
      // 토글은 파일을 바꾸지 않는다(모든 Orcinus orca 스킬은 항상 배포됨) — 활성화는 런타임
      // options.skills 필터가 반영하므로 캐시 갱신만으로 충분(파일 재싱크 불필요).
      return refresh()
    }
  )

  handle(CHANNELS.skillsOpen, SkillTargetSchema, 'reject', async (req): Promise<void> => {
    await shellServices().call(
      'external.openPath',
      findSkill(ctx, req.sourceId, req.name).skillPath
    )
  })

  handle(CHANNELS.skillsShowInFolder, SkillTargetSchema, 'reject', async (req): Promise<void> => {
    await shellServices().call(
      'external.showItemInFolder',
      findSkill(ctx, req.sourceId, req.name).skillPath
    )
  })

  handle(CHANNELS.skillsRemove, SkillTargetSchema, 'reject', async (req): Promise<SkillInfo[]> => {
    const skill = findSkill(ctx, req.sourceId, req.name)
    if (!skill.canRemove) throw new Error(`${PRODUCT_DISPLAY_NAME} 스킬만 제거할 수 있습니다.`)
    await removeOoSkillDir(skill.skillDir)
    const current = ctx.settings.getAll()
    const skillEnabled = { ...current.skillEnabled }
    delete skillEnabled[skillEnabledKey(req.sourceId, req.name)]
    ctx.settings.patch({ skillEnabled })
    await ctx.deployExtensions()
    return refresh()
  })
}
