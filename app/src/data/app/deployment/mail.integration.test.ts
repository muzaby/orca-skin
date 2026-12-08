import { EventEmitter } from 'node:events'
import { scaleMs } from '../../../../scripts/test-time.mjs'
import { mkdtemp, realpath, rm, readFile, stat, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { createAuthRuntime } from '../../features/auth/runtime'
import { createMemoryGrantPersistence } from '../../features/auth/store'
import { createVault } from '../../infra/vault'
import { warmFileSqlite } from '../../../node/infra/db/warm-file-sqlite'
import { createPop3Socket } from '../../infra/net/pop3-socket'
import { userDataPath } from '../../infra/config/user-data-path'
import { createMailAuth, mailSessionConfig } from '../../features/plugins/mail/auth'
import { mailTools } from '../../features/plugins/mail/tools'
import { createMailSyncManager } from '../../features/plugins/mail/sync-manager'
import { RuntimeToolRegistry } from '../../features/extensions/common/runtime-tool-registry'
import { createPluginBinding, type PluginDeploymentDeps } from './plugins'
import { confluenceTools } from '../../features/plugins/confluence/tools'
import { patSpec } from '../../features/auth/specs/credential'
import { Pop3Error } from '../../infra/net/pop3-errors'
import { parseMail } from '../../features/plugins/mail/mime'
import { prepareTemporaryFilesPath } from '../../../node/infra/config/temp-path'
import { setRootLogger } from '../../../node/infra/log/registry'
import type { AppLogger } from '../../../node/infra/log/log-manager'

vi.mock('../../infra/net/pop3-socket', () => ({ createPop3Socket: vi.fn() }))
vi.mock('../../infra/config/user-data-path', () => ({ userDataPath: vi.fn() }))
vi.mock('../../../node/infra/config/temp-path', () => ({ prepareTemporaryFilesPath: vi.fn() }))

const roots: string[] = []
const close: (() => void)[] = []
beforeAll(warmFileSqlite)
afterEach(async () => {
  for (const fn of close.splice(0)) fn()
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
  vi.clearAllMocks()
})

class ServerSocket extends EventEmitter {
  commands: string[] = []
  destroyed = false
  constructor(private reply: (line: string) => string | Buffer | null) {
    super()
    queueMicrotask(() => this.emit('data', Buffer.from('+OK ready\r\n')))
  }
  write(chunk: string | Uint8Array): boolean {
    const line = Buffer.from(chunk).toString().replace(/\r\n$/, '')
    this.commands.push(line)
    const reply = this.reply(line)
    if (reply !== null) queueMicrotask(() => this.emit('data', Buffer.from(reply)))
    return true
  }
  destroy(): void {
    this.destroyed = true
    this.emit('close')
  }
}

async function setup(withProbe = true): Promise<{
  root: string
  temp: string
  options: { accountId: string; timeouts: { commandMs: number; connectMs: number } }
  session: ReturnType<typeof mailSessionConfig>
  runtime: ReturnType<typeof createAuthRuntime>['runtime']
  auth: ReturnType<ReturnType<typeof createAuthRuntime>['runtime']['bindForPlugin']>
  server: ReturnType<typeof mailTools>
  registry: RuntimeToolRegistry
  binding: ReturnType<typeof createPluginBinding>
  sockets: ServerSocket[]
  login: () => ReturnType<ReturnType<typeof createAuthRuntime>['runtime']['login']>
  reject: () => void
  accept: () => void
  remote: (next: string[]) => void
  dates: (next: Record<number, number>) => void
  bodies: (next: Record<number, string>) => void
}> {
  const root = await mkdtemp(join(tmpdir(), 'orcinus-orca-mail-integration-'))
  roots.push(root)
  vi.mocked(userDataPath).mockResolvedValue(root)
  // 프로덕션 `prepareTemporaryFilesPath` 는 realpath 를 돌려준다. mkdtemp 원본은 Windows
  // 러너에서 `C:\\Users\\RUNNER~1\\...` 8.3 별칭이라 그대로 쓰면 mock 이 프로덕션과 다른
  // 값을 준다 — fixture 를 실제 계약에 맞춘다.
  const temp = await realpath(await mkdtemp(join(tmpdir(), 'orcinus-orca-mail-export-')))
  roots.push(temp)
  vi.mocked(prepareTemporaryFilesPath).mockResolvedValue(temp)
  // 좌표는 선언 입력에만 있고 런타임 옵션에는 없다 — 사본이 하나임을 fixture 도 따른다.
  const options = { accountId: 'account', timeouts: { commandMs: 100, connectMs: 100 } }
  const mail = createMailAuth('mail', '메일', { host: 'mail.test', ...options })
  if (!withProbe) delete mail.methods[0].probe
  const secrets = new Map<string, string>()
  const vault = createVault({
    get: (key) => secrets.get(key),
    set: (key, value) => void secrets.set(key, value),
    delete: (key) => void secrets.delete(key)
  })
  const wiki = {
    id: 'wiki',
    label: 'Wiki',
    origin: 'https://wiki.test',
    methods: [
      patSpec({
        label: 'PAT',
        fieldLabel: '토큰',
        present: { location: 'header', name: 'Authorization', scheme: 'bearer' }
      })
    ]
  }
  const { runtime } = createAuthRuntime({
    definitions: [mail, wiki],
    vault,
    persistence: createMemoryGrantPersistence(),
    fetchImpl: vi.fn()
  })
  const sockets: ServerSocket[] = []
  let rejected = false
  let remote = ['u1']
  // TOP 헤더 날짜는 기본이 현재 시각이다. 수집 경계 테스트만 메시지 번호별로 덮어쓴다.
  let headerDates: Record<number, number> = {}
  // RETR 원문을 메시지 번호별로 덮어쓴다 — 본문 출처 테스트(0302)만 쓴다.
  let rawBodies: Record<number, string> = {}
  const reply = (line: string): string => {
    const [command, index] = line.split(' ')
    if (command === 'USER' || command === 'PASS')
      return rejected ? '-ERR bad credentials\r\n' : '+OK\r\n'
    if (command === 'UIDL')
      return `+OK\r\n${remote.map((uidl, i) => `${i + 1} ${uidl}\r\n`).join('')}.\r\n`
    if (command === 'TOP')
      return `+OK\r\nDate: ${new Date(headerDates[Number(index)] ?? Date.now()).toUTCString()}\r\n.\r\n`
    if (command === 'RETR' && rawBodies[Number(index)] !== undefined)
      return `+OK\r\n${rawBodies[Number(index)]}\r\n.\r\n`
    if (command === 'RETR') {
      // 날짜를 지정한 메시지는 본문 헤더에도 같은 `Date:`를 싣는다 — 저장 메일의 실효 날짜가
      // 동기화 시각(first_seen_at)으로 떨어지면 정리 경계를 잴 수 없다 (r6 G2).
      const date = headerDates[Number(index)]
      const dateLine = date === undefined ? '' : `Date: ${new Date(date).toUTCString()}\r\n`
      return `+OK\r\n${dateLine}From: alice@example.test\r\nTo: bob@example.test\r\nCc: carol@example.test\r\nSubject: 회의일정 ${index}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n회의실 예약 ${index}\r\n.\r\n`
    }
    return '+OK\r\n'
  }
  vi.mocked(createPop3Socket).mockImplementation(() => {
    const socket = new ServerSocket(reply)
    sockets.push(socket)
    return socket
  })
  const auth = runtime.bindForPlugin('mail')
  const session = mailSessionConfig(auth.origin, options)
  const server = mailTools(auth, options)
  const registry = new RuntimeToolRegistry()
  const binding = createPluginBinding({ auth, server, registry })
  runtime.subscribe((change) => {
    if (change.kind === 'snapshot') binding.sync()
  })
  const login = (): ReturnType<typeof runtime.login> =>
    runtime.login('mail', 'password', { username: 'alice', password: ' p:a:ss ' })
  return {
    root,
    temp,
    options,
    session,
    runtime,
    auth,
    server,
    registry,
    binding,
    sockets,
    login,
    reject: () => {
      rejected = true
    },
    accept: () => {
      rejected = false
    },
    remote: (next: string[]) => {
      remote = next
    },
    dates: (next: Record<number, number>) => {
      headerDates = next
    },
    bodies: (next: Record<number, string>) => {
      rawBodies = next
    }
  }
}

describe('mail declaration → auth → plugin → infra', () => {
  it('reads search results once and reports the number returned after the limit', async () => {
    const f = await setup()
    const manager = await createMailSyncManager({
      auth: f.auth,
      options: f.options,
      session: f.session,
      root: f.root,
      socketFactory: createPop3Socket
    })
    close.push(() => manager.close())
    for (let i = 0; i < 3; i++)
      await manager.store.saveMessage(
        await parseMail(Buffer.from('Subject: cached\r\n\r\nbody'), {
          uidl: `count-${i}`,
          messageNumber: i + 1,
          firstSeenAt: Date.now()
        })
      )
    const read = vi.spyOn(manager.store, 'search')
    const result = manager.search('', 2)
    expect(read).toHaveBeenCalledTimes(1)
    expect(result.total).toBe(2)
    expect(result.results).toHaveLength(2)
  })
  it('search stays local and stale without a prior sync for every input shape', async () => {
    const f = await setup()
    vi.mocked(createPop3Socket).mockImplementation(() => {
      throw new Error('search must stay local')
    })
    for (const input of [
      {},
      { query: '' },
      { query: 'x'.repeat(1000) },
      { query: '2026-09-20' },
      { query: 'alice@example.test' },
      { query: '회의', limit: 999 }
    ]) {
      expect(await f.server.implementations[1].handler(input)).toMatchObject({
        structuredContent: { total: 0, stale: true, cacheAsOf: null }
      })
    }
    expect(createPop3Socket).not.toHaveBeenCalled()
  })
  it.each([
    [100, 10, true],
    [100, 50, false],
    [100, 49, true],
    [19, 1, false],
    [20, 1, true]
  ] as const)(
    'protection uses RETR as its observable boundary (%i ledger, %i retained)',
    async (count, retained, blocked) => {
      const f = await setup()
      await f.login()
      const manager = await createMailSyncManager({
        auth: f.auth,
        options: f.options,
        session: f.session,
        root: f.root,
        socketFactory: createPop3Socket
      })
      close.push(() => manager.close())
      const now = Date.now()
      for (let i = 0; i < count; i++)
        await manager.store.saveMessage({
          uidl: `old-${i}`,
          messageNumber: i + 1,
          headerDate: now,
          firstSeenAt: now,
          effectiveDate: now,
          fromAddr: '',
          toAddrs: '',
          ccAddrs: '',
          subject: 'cached',
          bodyText: '',
          bodySource: 'none',
          attachments: []
        })
      f.remote([...Array.from({ length: retained }, (_, i) => `old-${i}`), 'new'])
      const result = await manager.sync()
      expect('protection' in result && result.protection === 'bulk_loss_suspected').toBe(blocked)
      expect(
        f.sockets
          .flatMap((socket) => socket.commands)
          .filter((command) => command.startsWith('RETR'))
      ).toEqual(blocked ? [] : [`RETR ${retained + 1}`])
      expect(manager.store.countMail()).toBe(count + (blocked ? 0 : 1))
    }
  )
  it('an explicitly unprobed declaration still reports rejection on its first sync', async () => {
    const f = await setup(false)
    f.reject()
    await f.login()
    expect(f.auth.snapshot().status).toBe('valid')
    expect(f.sockets).toHaveLength(0)
    expect(await f.server.implementations[0].handler({})).toMatchObject({
      structuredContent: { error: 'auth_failed' }
    })
    expect(f.auth.snapshot().status).toBe('expired')
  })
  it('indexes decoded EUC-KR bytes and finds their Korean body text', async () => {
    const f = await setup()
    const manager = await createMailSyncManager({
      auth: f.auth,
      options: f.options,
      session: f.session,
      root: f.root,
      socketFactory: createPop3Socket
    })
    close.push(() => manager.close())
    const raw = Buffer.concat([
      Buffer.from(
        'Content-Type: text/plain; charset=euc-kr\r\nContent-Transfer-Encoding: 8bit\r\n\r\n'
      ),
      Buffer.from([0xc8, 0xb8, 0xc0, 0xc7, 13, 10])
    ])
    await manager.store.saveMessage(
      await parseMail(raw, { uidl: 'euc', messageNumber: 1, firstSeenAt: Date.now() })
    )
    expect(manager.search('회의').total).toBe(1)
    expect(f.sockets).toHaveLength(0)
  })
  it('cancellation after MIME parsing reports cancelled and never commits that message', async () => {
    const f = await setup()
    await f.login()
    const controller = new AbortController()
    const manager = await createMailSyncManager({
      auth: f.auth,
      options: f.options,
      session: f.session,
      root: f.root,
      socketFactory: createPop3Socket
    })
    close.push(() => manager.close())
    const result = await manager.sync(controller.signal, (event) => {
      if (event.stage === 'persist') controller.abort()
    })
    expect(result).toMatchObject({ error: 'cancelled' })
    expect(manager.store.countMail()).toBe(0)
    expect(await readdir(manager.store.attachmentRoot)).toEqual([])
    expect(f.sockets.at(-1)?.destroyed).toBe(true)
  })
  it('bulk-loss observations keep their baseline until the same fingerprint is confirmed', async () => {
    const f = await setup()
    await f.login()
    const now = Date.now()
    const manager = await createMailSyncManager({
      auth: f.auth,
      options: f.options,
      session: f.session,
      root: f.root,
      socketFactory: createPop3Socket,
      now: () => now
    })
    close.push(() => manager.close())
    for (let i = 0; i < 20; i++)
      await manager.store.saveMessage({
        uidl: `old-${i}`,
        messageNumber: i + 1,
        headerDate: now,
        firstSeenAt: now,
        effectiveDate: now,
        fromAddr: '',
        toAddrs: '',
        ccAddrs: '',
        subject: 'old',
        bodyText: '',
        bodySource: 'none',
        attachments: []
      })
    f.remote(['new-a'])
    expect(await manager.sync()).toMatchObject({ protection: 'bulk_loss_suspected' })
    f.remote(['new-b'])
    expect(await manager.sync()).toMatchObject({ protection: 'bulk_loss_suspected' })
    expect(f.sockets.flatMap((s) => s.commands).filter((c) => c.startsWith('RETR'))).toEqual([])
    expect(await manager.sync()).toMatchObject({ synced: true, newMails: 1 })
    expect(manager.store.countMail()).toBe(21)
  })

  it.each(['cancel', 'command-timeout'] as const)(
    '%s during RETR closes socket without a partial message',
    async (mode) => {
      const f = await setup()
      await f.login()
      const controller = new AbortController()
      let opened: ServerSocket | undefined
      vi.mocked(createPop3Socket).mockImplementation(() => {
        opened = new ServerSocket((line) => {
          if (line === 'UIDL') return '+OK\r\n1 u1\r\n.\r\n'
          if (line.startsWith('TOP')) return '+OK\r\n.\r\n'
          if (line.startsWith('RETR')) {
            if (mode === 'cancel') queueMicrotask(() => controller.abort())
            return null
          }
          return '+OK\r\n'
        })
        return opened
      })
      const manager = await createMailSyncManager({
        auth: f.auth,
        options: { ...f.options, timeouts: { commandMs: 30, connectMs: scaleMs(1000) } },
        session: { ...f.session, timeouts: { commandMs: 30, connectMs: scaleMs(1000) } },
        root: f.root,
        socketFactory: createPop3Socket
      })
      close.push(() => manager.close())
      expect(await manager.sync(controller.signal)).toMatchObject({
        error: mode === 'cancel' ? 'cancelled' : 'timeout'
      })
      expect(opened?.destroyed).toBe(true)
      expect(manager.store.countMail()).toBe(0)
      expect(await readdir(manager.store.attachmentRoot)).toEqual([])
      expect(f.auth.snapshot().status).toBe('valid')
    }
  )

  it('manifest identifiers export each attachment unchanged without revealing source paths', async () => {
    const f = await setup()
    await f.login()
    const manager = await createMailSyncManager({
      auth: f.auth,
      options: f.options,
      session: f.session,
      root: f.root,
      socketFactory: createPop3Socket
    })
    close.push(() => manager.close())
    const now = Date.now()
    await manager.store.saveMessage({
      uidl: 'attachments',
      messageNumber: 1,
      headerDate: now,
      firstSeenAt: now,
      effectiveDate: now,
      fromAddr: '',
      toAddrs: '',
      ccAddrs: '',
      subject: '첨부',
      bodyText: '',
      bodySource: 'none',
      attachments: [1, 2, 3].map((n) => ({
        filename: `item-${n}.bin`,
        mimeType: 'application/octet-stream',
        sizeBytes: 2,
        bytes: new Uint8Array([n, 255])
      }))
    })
    const search = await f.server.implementations[1].handler({ query: '첨부' })
    const hits = (
      search.structuredContent as {
        results: { mailId: string; attachments: { attachmentId: string }[] }[]
      }
    ).results
    expect(hits[0].attachments).toHaveLength(3)
    expect(JSON.stringify(search)).not.toContain('storedName')
    expect(JSON.stringify(search)).not.toContain(JSON.stringify(f.root).slice(1, -1))
    for (const attachment of hits[0].attachments) {
      const source = await manager.store.findAttachment(hits[0].mailId, attachment.attachmentId)
      expect(source).not.toBeNull()
      const before = await readFile(source!.path)
      const beforeStat = await stat(source!.path)
      const exported = await f.server.implementations[2].handler({
        mailId: hits[0].mailId,
        attachmentId: attachment.attachmentId
      })
      const saved = exported.structuredContent as { savedPath: string }
      expect(saved.savedPath.startsWith(f.temp)).toBe(true)
      expect(JSON.stringify(exported)).not.toContain(JSON.stringify(f.root).slice(1, -1))
      expect(await readFile(saved.savedPath)).toEqual(before)
      expect(await readFile(source!.path)).toEqual(before)
      expect((await stat(source!.path)).mtimeMs).toBe(beforeStat.mtimeMs)
    }
  })
  it('compiles HTTP and POP3 recipes with identical deployment deps', async () => {
    const f = await setup()
    const deps: PluginDeploymentDeps = { auth: f.runtime, registry: f.registry }
    const wikiAuth = deps.auth.bindForPlugin('wiki')
    const bindings = [
      createPluginBinding({
        auth: wikiAuth,
        server: confluenceTools(wikiAuth, { apiBasePath: '/confluence' }),
        registry: deps.registry
      }),
      f.binding
    ]
    expect(bindings.map((binding) => binding.auth.authId)).toEqual(['wiki', 'mail'])
    expect(f.sockets).toHaveLength(0)
  })

  it('probes the candidate, persists it, syncs with identical USER/PASS and searches locally', async () => {
    const f = await setup()
    expect(f.binding.toolNames()).toHaveLength(4)
    await f.login()
    expect(f.auth.snapshot().status).toBe('valid')
    expect(f.sockets).toHaveLength(1)
    expect(f.sockets[0].commands).toEqual(['USER alice', 'PASS  p:a:ss ', 'QUIT'])
    const simultaneous = await Promise.all(
      [1, 2, 3].map(() => f.server.implementations[0].handler({}))
    )
    expect(simultaneous[1]).toEqual(simultaneous[0])
    expect(simultaneous[2]).toEqual(simultaneous[0])
    const synced = simultaneous[0]
    expect(JSON.stringify(synced)).not.toContain(JSON.stringify(f.root).slice(1, -1))
    expect(synced.structuredContent).toMatchObject({ synced: true, newMails: 1 })
    expect(f.sockets[1].commands.slice(0, 2)).toEqual(f.sockets[0].commands.slice(0, 2))
    for (const query of ['', 'alice', 'bob', 'carol', '회의', '예약']) {
      const found = await f.server.implementations[1].handler({ query })
      expect(found.structuredContent).toMatchObject({ total: 1, stale: false })
      expect(JSON.stringify(found)).not.toContain(JSON.stringify(f.root).slice(1, -1))
    }
    expect(f.sockets).toHaveLength(2)
    await f.server.implementations[0].handler({})
    expect(f.sockets).toHaveLength(2)
    expect(f.sockets.every((socket) => socket.destroyed)).toBe(true)
  })

  it('syncs only new UIDLs after freshness expires; missing mail survives until retention', async () => {
    const f = await setup()
    await f.login()
    let now = Date.now()
    const manager = await createMailSyncManager({
      auth: f.auth,
      options: f.options,
      session: f.session,
      root: f.root,
      socketFactory: createPop3Socket,
      now: () => now
    })
    close.push(() => manager.close())
    await manager.sync()
    now += 299_000
    expect(await manager.sync()).toMatchObject({ fresh: true })
    expect(f.sockets).toHaveLength(2)
    now += 2_000
    f.remote(['u1', 'u2', 'u3'])
    expect(await manager.sync()).toMatchObject({ synced: true, newMails: 2 })
    expect(f.sockets[2].commands.filter((line) => line.startsWith('RETR'))).toEqual([
      'RETR 3',
      'RETR 2'
    ])
    now += 301_000
    f.remote(['u3'])
    await manager.sync()
    expect(manager.search('').total).toBe(3)
    expect(manager.store.ledger().filter((row) => row.state === 'missing')).toHaveLength(2)
    f.remote([])
    now += 15 * 86400_000
    expect(manager.search('').total).toBe(3)
    await manager.sync()
    expect(manager.search('').total).toBe(0)
  })

  it('USER rejection expires auth and removes all tools; new login restores them', async () => {
    const f = await setup()
    await f.login()
    f.reject()
    expect(await f.server.implementations[0].handler({})).toMatchObject({
      structuredContent: { error: 'auth_failed' }
    })
    expect(f.auth.snapshot().status).toBe('expired')
    expect(f.registry.snapshot().servers).toHaveLength(0)
    expect(f.binding.toolNames()).toHaveLength(4)
    f.accept()
    await f.login()
    expect(f.registry.snapshot().servers).toHaveLength(1)
  })

  it.each(['connection_failed', 'tls_failed', 'timeout', 'parse_failed', 'db_failed'] as const)(
    '%s preserves valid auth and stale cache',
    async (code) => {
      const f = await setup()
      await f.login()
      let now = Date.now()
      const manager = await createMailSyncManager({
        auth: f.auth,
        options: f.options,
        session: f.session,
        root: f.root,
        socketFactory: createPop3Socket,
        now: () => now
      })
      close.push(() => manager.close())
      await manager.sync()
      const cacheAsOf = manager.search('').cacheAsOf
      now += 301_000
      vi.mocked(createPop3Socket).mockImplementation(() => {
        throw new Pop3Error(code)
      })
      expect(await manager.sync()).toMatchObject({ error: code })
      expect(manager.search('')).toMatchObject({ stale: true, total: 1, cacheAsOf })
      expect(f.auth.snapshot().status).toBe('valid')
      expect(f.registry.snapshot().servers).toHaveLength(1)
    }
  )
})

// ── ΔV4 · VP-34 — TOP 수집 경계 (D-007 · D-026 · D-062) ───────────────────────
//
// 스캔은 messageNumber 역순이다. scanPos p → messageNumber = total + 1 - p.
const DAY_MS = 24 * 60 * 60 * 1000

function syncManager(
  f: Awaited<ReturnType<typeof setup>>,
  retentionDays?: number,
  now?: () => number
): ReturnType<typeof createMailSyncManager> {
  return createMailSyncManager({
    auth: f.auth,
    options: retentionDays === undefined ? f.options : { ...f.options, retentionDays },
    session: f.session,
    root: f.root,
    socketFactory: createPop3Socket,
    now
  })
}

const retrNumbers = (f: Awaited<ReturnType<typeof setup>>): number[] =>
  f.sockets
    .flatMap((socket) => socket.commands)
    .filter((command) => command.startsWith('RETR'))
    .map((command) => Number(command.split(' ')[1]))
    .sort((a, b) => a - b)

it('collects every recent mail when old-dated mail is scattered among it', async () => {
  const f = await setup()
  await f.login()
  // 9건씩 6블록의 옛 메일(54건)을 최근 메일 1건씩으로 끊고, 마지막에 최근 메일 1건을 둔다.
  // 연속 최대 9라 중단하지 않는다. 누적이면 50번째 옛 메일에서 끊겨 뒤의 최근 2건을 잃는다.
  const total = 61
  const old = new Set<number>()
  for (let block = 0; block < 6; block += 1)
    for (let i = 1; i <= 9; i += 1) old.add(total + 1 - (block * 10 + i))
  const now = Date.now()
  f.remote(Array.from({ length: total }, (_, i) => `u${i + 1}`))
  f.dates(
    Object.fromEntries(
      Array.from({ length: total }, (_, i) => [
        i + 1,
        old.has(i + 1) ? now - 20 * DAY_MS : now - 60_000
      ])
    )
  )
  const recent = Array.from({ length: total }, (_, i) => i + 1).filter((n) => !old.has(n))
  expect(recent).toHaveLength(7)

  const manager = await syncManager(f)
  close.push(() => manager.close())
  await manager.sync()

  expect(retrNumbers(f)).toEqual(recent)
})

it('stops scanning after grace consecutive out-of-window headers', async () => {
  const f = await setup()
  await f.login()
  // 최신 쪽 50건이 연속으로 경계 밖이면 그 지점에서 멈춘다 — 뒤의 최근 3건은 받지 않는다(D-026).
  const total = 53
  const now = Date.now()
  f.remote(Array.from({ length: total }, (_, i) => `u${i + 1}`))
  f.dates(
    Object.fromEntries(
      Array.from({ length: total }, (_, i) => {
        const scanPos = total - i
        return [i + 1, scanPos <= 50 ? now - 20 * DAY_MS : now - 60_000]
      })
    )
  )

  const manager = await syncManager(f)
  close.push(() => manager.close())
  await manager.sync()

  expect(retrNumbers(f)).toEqual([])
})

it.each([
  [undefined, []],
  [30, [1]]
] as const)(
  'retentionDays %s moves the ingest boundary with the cleanup boundary',
  async (retentionDays, expected) => {
    const f = await setup()
    await f.login()
    const now = Date.now()
    f.remote(['u1'])
    f.dates({ 1: now - 20 * DAY_MS })

    const manager = await syncManager(f, retentionDays)
    close.push(() => manager.close())
    await manager.sync()

    expect(retrNumbers(f)).toEqual(expected)
    // 같은 retentionDays가 정리 경계도 움직인다 — 수집된 메일이 곧바로 만료되지 않는다.
    expect(await manager.store.cleanupExpired(now, retentionDays)).toBe(0)
    expect(manager.search('회의', 10).results).toHaveLength(expected.length)
  }
)

it('retentionDays moves the cleanup boundary that sync applies to stored mail', async () => {
  const f = await setup()
  await f.login()
  let now = Date.now()
  f.remote(['u1'])
  f.dates({ 1: now - 20 * DAY_MS })

  // 30일 창: 20일 된 메일을 받고, 다음 동기화의 정리도 같은 30일 창이라 남긴다.
  const wide = await syncManager(f, 30, () => now)
  // 단언이 먼저 실패해도 afterEach 가 닫는다. better-sqlite3 close 는 두 번 불러도 된다.
  close.push(() => wide.close())
  await wide.sync()
  expect(retrNumbers(f)).toEqual([1])
  now += 301_000
  expect(await wide.sync()).toMatchObject({ synced: true, expired: 0 })
  expect(wide.search('회의', 10).results).toHaveLength(1)
  // 같은 캐시 파일을 다른 창으로 다시 연다 — 먼저 닫아 쓰기 연결을 하나로 둔다.
  wide.close()

  // 같은 캐시를 기본(14일) 창으로 열면 동기화의 정리가 그 메일을 만료시킨다.
  now += 301_000
  const narrow = await syncManager(f, undefined, () => now)
  close.push(() => narrow.close())
  expect(await narrow.sync()).toMatchObject({ synced: true, expired: 1 })
  expect(narrow.search('회의', 10).results).toHaveLength(0)
})

// ── 0302 — 본문 출처 · 메시지별 파싱 격리 · 동기화 집계 (VP-01·02·04) ─────────────
//
// 원문 5종은 본문 표지 단어가 서로 다르다. 4번은 postal-mime 가 실제로 throw 하는 입력이다
// (헤더 2 MiB 초과 — `Maximum header size of 2097152 bytes exceeded`).
const mailRaw = {
  plain:
    'Subject: plain mail\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n평문본문 plainbodyword',
  html: 'Subject: html mail\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<html><head><style>.x{color:red}</style></head><body><p>결재요청서 htmlbodyword</p></body></html>',
  none: 'Subject: none mail\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="B"\r\n\r\n--B\r\nContent-Type: application/pdf; name="a.pdf"\r\nContent-Disposition: attachment; filename="a.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\nJVBERi0=\r\n--B--',
  broken: `Subject: broken mail\r\nX-Big: ${'a'.repeat(2 * 1024 * 1024 + 16)}\r\nContent-Type: text/plain\r\n\r\nbrokenbodyword`,
  attachment:
    'Subject: attachment mail\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="B"\r\n\r\n--B\r\nContent-Type: text/html; charset=utf-8; name="link_1.html"\r\nContent-Disposition: attachment; filename="link_1.html"\r\n\r\n<p>첨부링크본문 attachbodyword</p>\r\n--B--'
}

function captureWarnings(): { events: { event: string; data?: Record<string, unknown> }[] } {
  const events: { event: string; data?: Record<string, unknown> }[] = []
  const logger: AppLogger = {
    debug: () => {},
    info: () => {},
    warn: (event, data) => void events.push({ event, data }),
    error: () => {},
    child: () => logger
  }
  setRootLogger(logger)
  close.push(() => setRootLogger(null))
  return { events }
}

describe('0302 mail body source through the deployed tools', () => {
  it('AC10·AC12·AC13 reports body-less and skipped mail, keeps syncing, and searches every source', async () => {
    const f = await setup()
    await f.login()
    const warnings = captureWarnings()
    f.remote(['m1', 'm2', 'm3', 'm4', 'm5'])
    f.bodies({
      1: mailRaw.plain,
      2: mailRaw.html,
      3: mailRaw.none,
      4: mailRaw.broken,
      5: mailRaw.attachment
    })

    const synced = await f.server.implementations[0].handler({})
    expect(synced.isError).not.toBe(true)
    expect(synced.structuredContent).toMatchObject({
      synced: true,
      newMails: 4,
      noBodyMails: 1,
      skippedMails: 1
    })
    expect(synced.structuredContent).not.toHaveProperty('error')

    const search = async (query: string): Promise<Record<string, unknown>> =>
      (await f.server.implementations[1].handler({ query })).structuredContent as Record<
        string,
        unknown
      >
    const html = (await search('htmlbodyword')) as {
      total: number
      results: Record<string, unknown>[]
    }
    expect(html.total).toBe(1)
    expect(html.results[0]).toMatchObject({ subject: 'html mail', bodySource: 'html' })
    expect(html.results[0].snippet).toContain('htmlbodyword')
    expect(html.results[0].snippet).not.toContain('color:red')
    const korean = (await search('결재')) as { total: number; results: Record<string, unknown>[] }
    expect(korean.total).toBe(1)
    expect(korean.results[0]).toMatchObject({ subject: 'html mail', bodySource: 'html' })
    const attached = (await search('attachbodyword')) as {
      total: number
      results: {
        subject: string
        bodySource: string
        snippet: string
        attachments: { mimeType: string }[]
      }[]
    }
    expect(attached.total).toBe(1)
    expect(attached.results[0]).toMatchObject({
      subject: 'attachment mail',
      bodySource: 'attachment'
    })
    expect(attached.results[0].snippet).toContain('attachbodyword')
    expect(attached.results[0].attachments.map((item) => item.mimeType)).toEqual(['text/html'])
    const all = (await search('')) as { results: { subject: string; bodySource: string }[] }
    expect(Object.fromEntries(all.results.map((hit) => [hit.subject, hit.bodySource]))).toEqual({
      'plain mail': 'plain',
      'html mail': 'html',
      'none mail': 'none',
      'attachment mail': 'attachment'
    })
    expect((await search('brokenbodyword')).total).toBe(0)

    expect(warnings.events.filter((item) => item.event.startsWith('mail.sync.'))).toEqual([
      {
        event: 'mail.sync.parse_failed',
        data: { uidl: 'm4', message: expect.stringContaining('Maximum header size') }
      },
      { event: 'mail.sync.body_none', data: { uidl: 'm3' } }
    ])
    expect(JSON.stringify(warnings.events)).not.toContain('none mail')
    expect(JSON.stringify(warnings.events)).not.toContain('alice@example.test')

    // 파싱 실패 메시지만 ledger 밖에 남아 freshness 뒤 다시 받는다.
    const manager = await syncManager(f, undefined, () => Date.now() + 301_000)
    close.push(() => manager.close())
    expect(manager.store.state().lastErrorCode).toBeNull()
    expect(
      manager.store
        .ledger()
        .map((row) => row.uidl)
        .sort()
    ).toEqual(['m1', 'm2', 'm3', 'm5'])
    const before = f.sockets.length
    expect(await manager.sync()).toMatchObject({ synced: true, newMails: 0, skippedMails: 1 })
    expect(
      f.sockets
        .slice(before)
        .flatMap((socket) => socket.commands)
        .filter((command) => command.startsWith('RETR'))
    ).toEqual(['RETR 4'])
  })

  it('AC10 counts body-less and skipped mail separately', async () => {
    const f = await setup()
    await f.login()
    f.remote(['n1', 'n2', 'b3'])
    f.bodies({ 1: mailRaw.none, 2: mailRaw.none, 3: mailRaw.broken })
    const synced = await f.server.implementations[0].handler({})
    expect(synced.structuredContent).toMatchObject({
      synced: true,
      newMails: 2,
      noBodyMails: 2,
      skippedMails: 1
    })
  })

  it('AC11 a storage failure still fails the whole sync instead of skipping the mail', async () => {
    const f = await setup()
    await f.login()
    f.bodies({ 1: mailRaw.plain })
    const manager = await syncManager(f)
    close.push(() => manager.close())
    vi.spyOn(manager.store, 'saveMessage').mockRejectedValue(new Error('database or disk is full'))
    const result = await manager.sync()
    expect(result).toMatchObject({ synced: false, error: 'db_failed', stale: true })
    expect(result).not.toHaveProperty('skippedMails')
    expect(manager.store.state().lastErrorCode).toBe('db_failed')
  })
})

// ── 0303 — 본문 분할 조회 · 모드별 재동기화 ──────────────────────────────────────
const readPage = async (
  f: Awaited<ReturnType<typeof setup>>,
  input: Record<string, unknown>
): Promise<import('../../features/plugins/mail/types').MailBodyPage> => {
  const response = await f.server.implementations[3].handler(input)
  expect(response.isError).not.toBe(true)
  return response.structuredContent as unknown as import('../../features/plugins/mail/types').MailBodyPage
}
const readHits = async (
  f: Awaited<ReturnType<typeof setup>>
): Promise<import('../../features/plugins/mail/types').MailSearchHit[]> =>
  (await f.server.implementations[1].handler({})).structuredContent!
    .results as import('../../features/plugins/mail/types').MailSearchHit[]

// 하나의 구간이 다른 구간과 같지 않도록 일련번호를 쓴다.
const longMailBody = Array.from({ length: 2000 }, (_, i) => i.toString().padStart(10, '0')).join('')

describe('0303 deployed mail get and sync modes', () => {
  it('AC1·2·3·4·16 reads every body window with distinct metadata and keeps the search surface', async () => {
    const f = await setup()
    await f.login()
    const date = new Date().toUTCString()
    f.bodies({
      1: `Date: ${date}\r\nFrom: from@example.test\r\nTo: to@example.test\r\nCc: cc@example.test\r\nSubject: window subject\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from(longMailBody).toString('base64')}`
    })
    await f.server.implementations[0].handler({})
    const hit = (await readHits(f))[0]
    expect(Object.keys(hit).sort()).toEqual(
      [
        'mailId',
        'date',
        'from',
        'to',
        'subject',
        'snippet',
        'bodySource',
        'rank',
        'attachmentCount',
        'attachments'
      ].sort()
    )
    expect(hit.snippet).toBe(longMailBody.slice(0, 300))
    const first = await readPage(f, { mailId: hit.mailId })
    expect(first).toEqual({
      mailId: hit.mailId,
      date: Date.parse(date),
      from: 'from@example.test',
      to: 'to@example.test',
      cc: 'cc@example.test',
      subject: 'window subject',
      bodySource: 'plain',
      totalChars: 20000,
      offset: 0,
      returnedChars: 8000,
      text: longMailBody.slice(0, 8000),
      nextOffset: 8000,
      attachmentCount: 0,
      attachments: []
    })
    const second = await readPage(f, { mailId: hit.mailId, offset: first.nextOffset })
    const third = await readPage(f, { mailId: hit.mailId, offset: second.nextOffset })
    expect([first.text, second.text, third.text].join('')).toBe(longMailBody)
    expect(third).toMatchObject({ offset: 16000, returnedChars: 4000, nextOffset: null })
    expect(await readPage(f, { mailId: hit.mailId, offset: 37, maxChars: 113 })).toMatchObject({
      text: longMailBody.slice(37, 150),
      offset: 37,
      returnedChars: 113,
      nextOffset: 150
    })
    expect(await readPage(f, { mailId: hit.mailId, maxChars: 99999 })).toMatchObject({
      returnedChars: 16000,
      nextOffset: 16000
    })
    expect(await readPage(f, { mailId: hit.mailId, offset: 99999 })).toMatchObject({
      text: '',
      returnedChars: 0,
      nextOffset: null
    })
  })

  it('AC6·9 reads an unsynchronized local cache and rejects loose ids even with id 100 present', async () => {
    const f = await setup()
    const manager = await syncManager(f)
    for (let i = 0; i < 100; i++)
      await manager.store.saveMessage(
        await parseMail(Buffer.from('Subject: local\r\n\r\ncached text'), {
          uidl: `local-${i}`,
          messageNumber: i + 1,
          firstSeenAt: Date.now()
        })
      )
    manager.close()
    const before = f.sockets.length
    expect(await readPage(f, { mailId: '100' })).toMatchObject({
      mailId: '100',
      text: 'cached text\n'
    })
    for (const mailId of ['99999', 'abc', '1e2', '0', '-1', '1.5', ' 1']) {
      const response = await f.server.implementations[3].handler({ mailId })
      expect(response).toMatchObject({
        isError: true,
        structuredContent: { error: 'mail_not_found' }
      })
      expect(JSON.stringify(response)).not.toContain(f.root)
    }
    expect(f.sockets).toHaveLength(before)
  })

  it('AC7·21 shares Unicode-safe snippets, metadata and attachment manifests with get', async () => {
    const f = await setup()
    await f.login()
    f.remote(['unicode', 'short', 'none', 'attached'])
    f.bodies({
      1: `From: first@test\r\nTo: target@test\r\nSubject: unicode\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${'가'.repeat(299)}😀끝`,
      2: 'From: second@test\r\nTo: other@test\r\nSubject: short\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n짧은 본문',
      3: mailRaw.none,
      4: mailRaw.attachment
    })
    await f.server.implementations[0].handler({})
    const hits = await readHits(f)
    expect(hits).toHaveLength(4)
    for (const hit of hits) {
      const page = await readPage(f, { mailId: hit.mailId, offset: 0, maxChars: 300 })
      expect(page.text).toBe(hit.snippet)
      for (const field of [
        'date',
        'from',
        'to',
        'subject',
        'bodySource',
        'attachmentCount',
        'attachments'
      ] as const)
        expect(page[field]).toEqual(hit[field])
      if (hit.subject === 'unicode') {
        expect(page.returnedChars).toBe(299)
        expect(page.nextOffset).toBe(299)
        expect(page.text.endsWith('가')).toBe(true)
      }
      if (hit.bodySource === 'none')
        expect(page).toMatchObject({ text: '', totalChars: 0, nextOffset: null })
      if (hit.bodySource === 'attachment') {
        expect(page.text).toContain('attachbodyword')
        expect(page.attachments).toHaveLength(1)
      }
    }
  })

  it('AC10 keeps incremental freshness and receives only newly seen UIDLs', async () => {
    const f = await setup()
    let now = Date.now()
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now)
    try {
      await f.login()
      f.remote(['i1', 'i2'])
      expect((await f.server.implementations[0].handler({})).structuredContent).toMatchObject({
        synced: true,
        mode: 'incremental',
        newMails: 2,
        updatedMails: 0
      })
      now += 301_000
      f.remote(['i1', 'i2', 'i3'])
      const before = f.sockets.length
      expect(
        (await f.server.implementations[0].handler({ mode: 'incremental' })).structuredContent
      ).toMatchObject({ mode: 'incremental', newMails: 1, updatedMails: 0 })
      expect(
        f.sockets
          .slice(before)
          .flatMap((s) => s.commands)
          .filter((c) => c.startsWith('RETR'))
      ).toEqual(['RETR 3'])
      const connected = f.sockets.length
      now += 299_000
      expect((await f.server.implementations[0].handler({})).structuredContent).toMatchObject({
        fresh: true
      })
      expect(f.sockets).toHaveLength(connected)
    } finally {
      clock.mockRestore()
    }
  })

  it('AC11 full bypasses freshness, re-fetches known mail, and splits new and updated counts', async () => {
    const f = await setup()
    await f.login()
    f.remote(['f1', 'f2', 'f3'])
    await f.server.implementations[0].handler({})
    const before = f.sockets.length
    f.remote(['f1', 'f2', 'f3', 'f4'])
    const timestamp = Date.now() + 1
    const clock = vi.spyOn(Date, 'now').mockReturnValue(timestamp)
    let response: Awaited<ReturnType<(typeof f.server.implementations)[0]['handler']>>
    try {
      response = await f.server.implementations[0].handler({ mode: 'full' })
    } finally {
      clock.mockRestore()
    }
    expect(response.structuredContent).toMatchObject({
      synced: true,
      mode: 'full',
      newMails: 1,
      updatedMails: 3
    })
    expect(response.structuredContent!.lastSyncAt).toBe(timestamp)
    expect(
      f.sockets
        .slice(before)
        .flatMap((s) => s.commands)
        .filter((c) => c.startsWith('RETR'))
    ).toEqual(['RETR 4', 'RETR 3', 'RETR 2', 'RETR 1'])
  })

  it('AC12·14 repairs existing empty bodies without changing mailId or deleting missing mail', async () => {
    const f = await setup()
    await f.login()
    f.remote(['keep1', 'keep2', 'missing'])
    f.bodies({ 1: mailRaw.none })
    await f.server.implementations[0].handler({})
    const original = await readHits(f)
    const empty = original.find((h) => h.bodySource === 'none')!
    const missing = original.find((h) => h.subject === '회의일정 3')!
    f.remote(['keep1', 'keep2'])
    f.bodies({ 1: mailRaw.html })
    expect(
      (await f.server.implementations[0].handler({ mode: 'full' })).structuredContent
    ).toMatchObject({ synced: true, updatedMails: 2, newMails: 0 })
    expect(await readPage(f, { mailId: empty.mailId })).toMatchObject({
      mailId: empty.mailId,
      bodySource: 'html',
      text: expect.stringContaining('htmlbodyword')
    })
    expect(await readPage(f, { mailId: missing.mailId })).toMatchObject({
      mailId: missing.mailId,
      text: expect.stringContaining('예약 3')
    })
    expect(await readHits(f)).toHaveLength(3)
  })

  it('AC13 full respects old TOP headers and isolates MIME parse failures', async () => {
    const f = await setup()
    await f.login()
    f.remote(['old', 'broken', 'recent', 'none'])
    f.dates({ 1: Date.now() - 15 * 86_400_000 })
    f.bodies({ 2: mailRaw.broken, 3: mailRaw.plain, 4: mailRaw.none })
    const response = await f.server.implementations[0].handler({ mode: 'full' })
    expect(response.structuredContent).toMatchObject({
      synced: true,
      mode: 'full',
      newMails: 2,
      noBodyMails: 1,
      skippedMails: 1
    })
    expect(retrNumbers(f)).toEqual([2, 3, 4])
  })

  it('AC13 full preserves bulk-loss protection without RETR', async () => {
    const f = await setup()
    await f.login()
    f.remote(Array.from({ length: 20 }, (_, i) => `p${i}`))
    await f.server.implementations[0].handler({})
    const before = f.sockets.length
    f.remote(['p0'])
    expect(
      (await f.server.implementations[0].handler({ mode: 'full' })).structuredContent
    ).toMatchObject({ error: 'bulk_loss_suspected' })
    expect(
      f.sockets
        .slice(before)
        .flatMap((s) => s.commands)
        .filter((c) => c.startsWith('RETR'))
    ).toEqual([])
    expect(await readHits(f)).toHaveLength(20)
  })

  it('EP-04 manager waits for incremental before full and joins every other mode pairing', async () => {
    for (const [running, requested, connections] of [
      ['incremental', 'full', 2],
      ['incremental', 'incremental', 1],
      ['full', 'incremental', 1],
      ['full', 'full', 1]
    ] as const) {
      const f = await setup()
      await f.login()
      const manager = await syncManager(f)
      close.push(() => manager.close())
      const before = f.sockets.length
      const first = manager.sync(undefined, undefined, running)
      const second = manager.sync(undefined, undefined, requested)
      const results = await Promise.all([first, second])
      expect(results[0]).toMatchObject({ mode: running })
      expect(results[1]).toMatchObject({ mode: connections === 2 ? requested : running })
      expect(f.sockets.length - before).toBe(connections)
      expect(retrNumbers(f)).toHaveLength(connections)
    }
  })
})

it('0303 counts a reappearing missing ledger entry as new rather than updated', async () => {
  const f = await setup()
  await f.login()
  await f.server.implementations[0].handler({})
  const manager = await syncManager(f)
  manager.store.markMissing(['u1'])
  manager.close()
  expect(
    (await f.server.implementations[0].handler({ mode: 'full' })).structuredContent
  ).toMatchObject({ newMails: 1, updatedMails: 0, mode: 'full' })
})
