// 전역 MCP 서버 관리. 3개 출처를 조율한다:
//   ① mcp.json (~/.config/orcinus-orca) — 정규 소스(순정 Claude mcpServers 스키마 + ${VAR} 플레이스홀더)
//   ② secret-store (<userData>, safeStorage) — 비밀. env-var 이름으로 키잉.
//   ③ settings (electron-store) — enabled on/off(mcpEnabled) + Orcinus orca 전용 메타(mcpMeta.description)
//
// renderer 로 나가는 DTO(McpServer)는 id/transport/description 등 Orcinus orca 관점 필드를 갖는다.
// 정규 소스엔 id/description 이 없으므로 id = name(고유 키)으로 두고, description 은 settings 에서
// 합성한다. 비밀 평문은 절대 mcp.json·DTO 에 들어가지 않는다(hasAuth boolean 만 노출).

import {
  CreateMcpServerSchema,
  UpdateMcpServerSchema,
  type CreateMcpServerRequest,
  type McpServer,
  type Settings,
  type UpdateMcpServerRequest
} from '../../../../../node/shared/protocol'
import type { SettingsStore } from '../../../../infra/settings-store'
import { readMcpFile, writeMcpFile } from './file'
import type { SecretStore } from '../../../../infra/config/secret-store'
import type { Resolver } from '../../../../../node/infra/vars'
import { managedChoiceKey } from '../../../../../node/adapters/common/extension-control'
import { VAR_RE } from '../../../../../node/infra/vars'
import { makeResolver } from './resolver'
import { secretEnvAllowlist } from '../../../../../node/infra/config/oo-config'
import type { OoMcpServer, OoMcpConfig } from '../../../../../node/adapters/common/mcp-config'

// VAR_RE(global) 의 비-global 사본 — .exec 는 lastIndex 를 진행시키지 않아 무상태로 재사용 가능.
const VAR_NAME_RE = new RegExp(VAR_RE.source)

// 소스 항목이 참조하는 첫 ${VAR} 이름 = "인증 env-var". app 이 만든 서버는 정확히 하나.
// 손으로 편집한 다변수 서버는 첫 변수를 best-effort 로 노출(DTO 는 표시/편집용).
function authVarOf(server: OoMcpServer): string | null {
  const haystack =
    'url' in server ? Object.values(server.headers ?? {}) : Object.values(server.env ?? {})
  for (const v of haystack) {
    const m = VAR_NAME_RE.exec(v)
    if (m) return m[1]
  }
  return null
}

// authEnvKey 미지정 + 비밀만 있을 때 합성하는 env-var 이름.
function synthVar(name: string): string {
  return `ORCINUS_ORCA_MCP_${name.toUpperCase().replace(/[^A-Z0-9_]/g, '_')}_AUTH`
}

export class McpStore {
  // `${BINDING:<대상>}` 토큰 소스 (0157 → 0181 복구). 구조적 포트라 features 교차 import 가
  // 아니고, 컴포지션 루트가 부팅 시 주입한다. 미주입이면 대상 참조가 해석되지 않는다(서버 드롭).
  private tokens?: (providerId: string) => string | null
  // mcp.json 파스 캐시 — 이 스토어가 유일한 런타임 read/write 주체(bootstrap 싱글턴)라
  // write() 가 단일 무효화 지점이다. 매 턴(enabledConfig) 디스크 재파싱을 없앤다(0092).
  private cache: OoMcpConfig | null = null

  // 비밀 쓰기는 봉인을 기다린다(0324 EP-18). 그 사이에 다른 변경이 같은 mcp.json 을 읽고 쓰면 한쪽이
  // 사라지므로 변경(add·update·remove)을 한 줄로 세운다.
  private mutations: Promise<unknown> = Promise.resolve()

  // 비밀 저장소는 컴포지션 루트가 하나만 열어 vault 와 함께 쓴다 — 같은 파일을 두 사본이 열지 않는다.
  constructor(
    private readonly settings: SettingsStore,
    private readonly secrets: Pick<SecretStore, 'get' | 'has' | 'set' | 'delete'>
  ) {}

  private serial<T>(run: () => Promise<T> | T): Promise<T> {
    const next = this.mutations.then(run, run)
    this.mutations = next.catch(() => {})
    return next
  }

  private read(): OoMcpConfig {
    this.cache ??= readMcpFile().mcpServers
    // 호출부가 항목을 추가/삭제 후 write() 하므로 캐시 원본 오염을 막는 shallow copy 를 준다.
    return { ...this.cache }
  }

  private write(servers: OoMcpConfig): void {
    writeMcpFile({ mcpServers: servers })
    this.cache = servers
  }

  private toDto(name: string, server: OoMcpServer, s: Settings): McpServer {
    const isHttp = 'url' in server
    const authEnvKey = authVarOf(server)
    return {
      id: name,
      name,
      description: s.mcpMeta[name]?.description ?? '',
      transport: isHttp ? 'http' : 'stdio',
      enabled: s.mcpEnabled[name] ?? true,
      command: isHttp ? null : (server.command ?? null),
      args: isHttp ? [] : (server.args ?? []),
      authEnvKey,
      url: isHttp ? server.url : null,
      hasAuth: authEnvKey != null && this.secrets.has(authEnvKey)
    }
  }

  list(): McpServer[] {
    const servers = this.read()
    const s = this.settings.getAll()
    return Object.entries(servers).map(([name, server]) => this.toDto(name, server, s))
  }

  // 정규 소스 항목 + 비밀 사이드 이펙트를 함께 구성한다.
  // auth 평문이 주어지면 secret-store 에 env-var 이름으로 저장하고 소스엔 ${VAR} 만 남긴다.
  private async buildSource(
    name: string,
    transport: 'stdio' | 'http',
    fields: {
      command?: string | null
      args?: string[]
      url?: string | null
      authEnvKey?: string | null
    },
    auth: string | undefined,
    prevAuthVar: string | null
  ): Promise<OoMcpServer> {
    // 인증 env-var 이름 결정: 명시 authEnvKey → 기존 var → (비밀 있으면) 합성.
    const explicit =
      fields.authEnvKey && fields.authEnvKey.trim() !== '' ? fields.authEnvKey.trim() : null
    const hasSecretNow =
      auth !== undefined ? auth !== '' : prevAuthVar != null && this.secrets.has(prevAuthVar)
    const authVar = explicit ?? prevAuthVar ?? (hasSecretNow ? synthVar(name) : null)

    // auth 미변경인데 env-var 이름이 바뀌면 기존 비밀을 새 이름으로 옮긴다(고아 방지).
    if (
      auth === undefined &&
      prevAuthVar &&
      authVar &&
      authVar !== prevAuthVar &&
      this.secrets.has(prevAuthVar)
    ) {
      const moved = this.secrets.get(prevAuthVar)
      if (moved !== undefined) await this.secrets.set(authVar, moved)
      this.deleteSecretIfUnused(prevAuthVar, name)
    }

    // 비밀 적용: auth undefined → 미변경. '' → 제거. 그 외 → 저장.
    if (auth !== undefined && authVar) {
      if (auth === '') this.deleteSecretIfUnused(authVar, name)
      else await this.secrets.set(authVar, auth)
    }

    const placeholder = authVar && hasSecretNow

    if (transport === 'http') {
      const headers = placeholder ? { Authorization: `Bearer \${${authVar}}` } : undefined
      return { type: 'http', url: (fields.url ?? '').trim(), ...(headers ? { headers } : {}) }
    }
    const env = placeholder ? { [authVar]: `\${${authVar}}` } : undefined
    return {
      command: (fields.command ?? '').trim(),
      ...(fields.args && fields.args.length > 0 ? { args: fields.args } : {}),
      ...(env ? { env } : {})
    }
  }

  add(input: unknown): Promise<McpServer> {
    const data: CreateMcpServerRequest = CreateMcpServerSchema.parse(input)
    return this.serial(() => this.addNow(data))
  }

  private async addNow(data: CreateMcpServerRequest): Promise<McpServer> {
    const servers = this.read()
    if (servers[data.name]) {
      throw new Error(`이미 존재하는 MCP 서버 이름입니다: ${data.name}`)
    }
    const source = await this.buildSource(
      data.name,
      data.transport,
      { command: data.command, args: data.args, url: data.url, authEnvKey: data.authEnvKey },
      data.auth,
      null
    )
    servers[data.name] = source
    this.write(servers)
    const s = this.settings.getAll()
    const patched = this.settings.patch({
      mcpEnabled: { ...s.mcpEnabled, [data.name]: data.enabled ?? true },
      mcpMeta: { ...s.mcpMeta, [data.name]: { description: data.description ?? '' } }
    })
    return this.toDto(data.name, source, patched)
  }

  update(input: unknown): Promise<McpServer | null> {
    const data: UpdateMcpServerRequest = UpdateMcpServerSchema.parse(input)
    return this.serial(() => this.updateNow(data))
  }

  private async updateNow(data: UpdateMcpServerRequest): Promise<McpServer | null> {
    const servers = this.read()
    const prevName = data.id
    const prev = servers[prevName]
    if (!prev) return null

    const nextName = data.name ?? prevName
    if (nextName !== prevName && servers[nextName]) {
      throw new Error(`이미 존재하는 MCP 서버 이름입니다: ${nextName}`)
    }

    const transport: 'stdio' | 'http' = data.transport ?? ('url' in prev ? 'http' : 'stdio')
    const prevAuthVar = authVarOf(prev)
    const prevCmd = 'url' in prev ? null : prev.command
    const prevArgs = 'url' in prev ? [] : (prev.args ?? [])
    const prevUrl = 'url' in prev ? prev.url : null

    const source = await this.buildSource(
      nextName,
      transport,
      {
        command: data.command ?? prevCmd,
        args: data.args ?? prevArgs,
        url: data.url ?? prevUrl,
        authEnvKey: data.authEnvKey ?? prevAuthVar
      },
      data.auth,
      prevAuthVar
    )

    // rekey on rename.
    if (nextName !== prevName) delete servers[prevName]
    servers[nextName] = source
    this.write(servers)

    // settings 메타 이전.
    const s = this.settings.getAll()
    const enabled = { ...s.mcpEnabled }
    const meta = { ...s.mcpMeta }
    const wasEnabled = enabled[prevName] ?? true
    const prevDesc = meta[prevName]?.description ?? ''
    if (nextName !== prevName) {
      delete enabled[prevName]
      delete meta[prevName]
    }
    enabled[nextName] = data.enabled ?? wasEnabled
    meta[nextName] = { description: data.description ?? prevDesc }
    const patched = this.settings.patch(
      { mcpEnabled: enabled, mcpMeta: meta },
      nextName !== prevName
        ? { from: managedChoiceKey('user', prevName), to: managedChoiceKey('user', nextName) }
        : undefined
    )

    return this.toDto(nextName, source, patched)
  }

  remove(id: string): Promise<void> {
    return this.serial(() => this.removeNow(id))
  }

  private removeNow(id: string): void {
    const servers = this.read()
    const target = servers[id]
    if (!target) return
    const authVar = authVarOf(target)
    delete servers[id]
    this.write(servers)
    if (authVar) this.deleteSecretIfUnused(authVar, id)
    const s = this.settings.getAll()
    const enabled = { ...s.mcpEnabled }
    const meta = { ...s.mcpMeta }
    delete enabled[id]
    delete meta[id]
    this.settings.patch(
      { mcpEnabled: enabled, mcpMeta: meta },
      { from: managedChoiceKey('user', id) }
    )
  }

  // 같은 env-var 를 다른 서버가 참조하지 않을 때만 비밀을 삭제(공유 토큰 보호).
  private deleteSecretIfUnused(authVar: string, excludeName: string): void {
    const servers = this.read()
    const stillUsed = Object.entries(servers).some(
      ([n, srv]) => n !== excludeName && authVarOf(srv) === authVar
    )
    if (!stillUsed) this.secrets.delete(authVar)
  }

  // 활성화된 서버를 백엔드 중립 정규형(미확장 ${VAR})으로 반환. 어댑터가 자기 resolver 로 확장 후
  // 자기 형식으로 어댑트한다 — 변환·allowedTools 조립은 더 이상 McpStore 책임이 아니다
  // (설계검토 §9: router 는 백엔드 중립, 변환은 어댑터). 비밀은 디스크/이 반환값에 들어가지 않는다.
  enabledConfig(): OoMcpConfig {
    const s = this.settings.getAll()
    const all = this.read()
    const out: OoMcpConfig = {}
    for (const [name, server] of Object.entries(all)) {
      if ((s.mcpEnabled[name] ?? true) === true) out[name] = server
    }
    return out
  }

  executionDefinitions(): { definitions: OoMcpConfig; desired: Record<string, boolean> } {
    const definitions = this.read()
    const enabled = this.settings.getAll().mcpEnabled
    return {
      definitions,
      desired: Object.fromEntries(Object.keys(definitions).map((id) => [id, enabled[id] ?? true]))
    }
  }

  // resolver 팩토리 노출. 비밀 단일 소유권은 McpStore 가 유지하고(this.secrets), 확장 시점은
  // 어댑터의 어댑트 시점으로 미룬다 — 미확장 ${VAR} 를 넘기고 어댑터가 이 resolver 로 복호화.
  //
  // 0157: process.env 전체 fallback 을 제거하고 orcinus-orca.json 의 명시 allowlist 만 허용한다.
  // 0181: `${BINDING:<대상>}` 토큰 소스를 컴포지션 루트가 주입한다(`attachTokenSource`).
  resolver(): Resolver {
    return makeResolver({
      secrets: this.secrets,
      envAllowlist: secretEnvAllowlist(),
      ...(this.tokens ? { tokens: this.tokens } : {})
    })
  }

  // 컴포지션 루트가 provider 플랫폼 조립 후 1회 호출한다. 주입 전에는 대상 참조가 전부
  // 미해결이므로, 그 사이에 배포된 MCP 설정에는 인증이 필요한 서버가 빠진다(fail-closed).
  attachTokenSource(tokens: (providerId: string) => string | null): void {
    this.tokens = tokens
  }
}
