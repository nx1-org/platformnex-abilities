import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { FIND_PNX } from '../hooks/worker'

const BASE = 'https://portal.example.test'
const OPTIONS = { baseUrl: BASE }
const DIT2 = 'https://agentic-platformnex-portal.dit2.ivedha.dev'
// pnx is faked: its login prints events, its token prints a short token. By default the person is signed in already.
const PNX_OK = JSON.stringify({ cli: '/pnx/cli.js', version: '0.1.20' })
const FIND_OK = { stdout: PNX_OK, until: Promise.resolve() }
const TOKEN_A = 'sso-access-token-AAAAAAAAAAAA'
const tokenLine = (token: string, endsAt: number) => JSON.stringify({ accessToken: token, expiresAt: new Date(endsAt).toISOString() })
const SIGNED_OUT_LINE = JSON.stringify({ error: 'signed_out' })
const FAR = Date.parse('2030-01-01T00:00:00Z')
// The fake pnx process ends at once, so in these tests the worker is never online: the Dev cycles view says why instead of "No dev cycle running".
const NOT_ONLINE = /^(Connecting this machine to dev cycles|○ Not connected on this machine)/

const PANE = {
  plugin: 'pnx-context',
  component: 'Pane',
  requestId: 'pnx-context',
  props: { title: 'PlatformNEX', isFocused: false, bodyColumns: 60, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const

// A remote carrying a login: it must never leave the machine or reach the screen.
const SCAN = '/w/gateway\thttps://someone:s3cret-token@github.com/ivedha-tech/gateway.git\tfeat/x\tabc1234\n'

const ENV = (id: number, name: string, isProduction: boolean) => ({ id, name, isProduction })
const BY_REPO = {
  success: true,
  data: { items: [{ entityRef: 'component:default/gateway', kind: 'Component', namespace: 'default', name: 'gateway', title: 'Gateway', systemRefs: ['system:default/platform'], environments: [ENV(1, 'staging', false), ENV(2, 'production', true)] }] },
}
const HEALTH = {
  success: true,
  data: {
    current: { status: 'degraded', computed_at: '2026-11-17T09:00:00Z', components: [{ entityRef: 'component:default/gateway', status: 'at_risk' }], reasons: [{ message: 'Build failing on main' }] },
    history: ['healthy', 'healthy', 'at_risk'].map(status => ({ status })),
  },
}
const BATCH = {
  success: true,
  data: {
    entries: [
      { status: 'ok', payload: { pipelines: [{ status: 'SUCCESS', createTime: '1' }, { status: 'FAILURE', createTime: '2' }] } },
      null,
    ],
  },
}
const json = (body: unknown, status = 200) => ({ value: { status, ok: status >= 200 && status < 300, headers: {}, text: JSON.stringify(body) } })

type Sent = { url: string; method: string; headers: Record<string, string>; body?: string }

// A folder as the stub compares it: forward slashes, lower-case drive, no trailing slash (as the plugin keeps it).
const same = (path: string): string => path.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, d: string) => `${d.toLowerCase()}:`).replace(/\/+$/, '')

/** Stubs what sits beneath the mod: the host's network, shell and repo. Records every request. */
const stubWorld = (
  on: On,
  sent: Sent[],
  opts: {
    scan?: string
    releases?: unknown
    /** One release session with its phases (GET /releases/:id). */
    release?: unknown
    created?: unknown
    byRepo?: unknown
    byRepoStatus?: number
    /** No sign-in saved: `pnx token` says signed out. */
    signedOut?: boolean
    /** The lookup's answer for a host other than BASE, by its address. */
    byRepoAt?: Record<string, unknown>
    /** Holds the repository scan numbered `scan` (from 1) until `until` resolves: a refresh caught mid-way. */
    holdScan?: { scan: number; until: Promise<void> }
    /** What the pnx lookup prints, after `until` resolves (the first `free` lookups do not wait): a worker caught while it starts. */
    findPnx?: { stdout: string; until: Promise<void>; free?: number }
    /** Every process the plugin starts (pnx), recorded and refused. */
    spawned?: (readonly string[])[]
    /** The repository the session is in, as Claude Code names it (`C:\w\gateway` on Windows); absent, none. */
    inRepo?: string
    /** The environment each started process got, in order. */
    spawnEnv?: (Record<string, string> | undefined)[]
    /** Every command the plugin ran to completion (not started), in order. */
    runs?: (readonly string[])[]
    /** What the clipboard was given. */
    copied?: string[]
    /** Every time the pane was asked to open. */
    opened?: string[]
    /** The session's folder, when it is not /w/gateway. */
    cwd?: string
    /** Every line written to a log. */
    logs?: string[]
    /**
     * A fake pnx for sign in. `login`: what `pnx login` prints, piece by piece (a promise is waited for first), then its
     * exit code. `tokens`: what `pnx token` prints on each call (the last one repeats). `logout`: what `pnx logout` prints.
     */
    pnx?: { login?: (string | Promise<void>)[]; loginExit?: number; tokens?: string[]; logout?: string }
    /** What the fake `pnx activity --json` prints, and each such call recorded. */
    activity?: () => string
    ran?: (readonly string[])[]
    /** What the server's live list would answer (a teammate's run): the view must never ask for it, so a test stubs it to prove that. */
    live?: unknown
  } = {},
) => {
  let scans = 0
  let tokenCalls = 0
  let lookupsOfPnx = 0
  const pnx = { logout: '{"event":"signed_out"}\n', tokens: opts.signedOut === true ? [SIGNED_OUT_LINE] : [tokenLine(TOKEN_A, FAR)], ...opts.pnx }
  const findPnx = opts.findPnx ?? FIND_OK
  if (opts.copied !== undefined) on('ui.copy', (_, e) => {
    opts.copied?.push(e.text)

    return { value: { isCopied: true as const } }
  })
  if (opts.logs !== undefined) on('ui.log', (_, e) => {
    opts.logs?.push(JSON.stringify(e))

    return { value: undefined }
  })
  // A started process is recorded and ends at once, printing nothing; the fake pnx's login prints what it was given.
  on('process.spawn', async function* (_, e) {
    opts.spawned?.push(e.argv)
    opts.spawnEnv?.push(e.env)
    if (opts.pnx !== undefined && e.argv[2] === 'login') {
      for (const piece of opts.pnx.login ?? []) {
        if (typeof piece === 'string') yield { stream: 'stdout' as const, text: piece }
        else await piece
      }

      return { value: { code: opts.pnx.loginExit ?? 0, signal: null } }
    }

    return { value: { code: 1, signal: null } }
  })
  on('command.register', () => ({ value: { command: 'pnx-context' } }))
  on('ui.open', (_, e) => {
    opts.opened?.push(e.id)

    return { value: { isPlaced: true } }
  })
  on('ui.status', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.cwd', () => ({ value: opts.cwd ?? '/w/gateway' }))
  // The repositories on disk, from `scan`'s lines (folder, remote, branch, short sha): the folders listed and git's answers.
  const repos = (opts.scan ?? SCAN)
    .split('\n')
    .filter(line => line.trim() !== '')
    .map(line => {
      const [root = '', remote = '', branch = '', head = ''] = line.split('\t')

      return { root: same(root), remote, branch, head }
    })
  // Not in a repository unless `inRepo` names one: the plugin then looks through the folders.
  on('session.repo', async () => {
    // Every scan asks this first, once.
    if (++scans === opts.holdScan?.scan) await opts.holdScan.until

    return { value: opts.inRepo === undefined ? null : { root: opts.inRepo, remote: 'x', internal: false, name: null } }
  })
  on('fs.list', (_, e) => {
    const dir = same(e.path)
    const under = (root: string) => (root.startsWith(`${dir}/`) ? root.slice(dir.length + 1).split('/')[0] : undefined)
    const names = [...new Set(repos.map(r => under(r.root)).filter((n): n is string => n !== undefined))]
    const entry = (name: string) => ({ name, kind: 'dir' as const, size: 0, mtimeMs: 0, isLink: false })

    return { value: [...(repos.some(r => r.root === dir) ? [entry('.git')] : []), ...names.map(entry)] }
  })
  on('process.run', async (_, e) => {
    opts.runs?.push(e.argv)
    const done = (stdout: string) => ({ value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } })
    if (e.argv[2] === 'token') return done(pnx.tokens[Math.min(tokenCalls++, pnx.tokens.length - 1)] ?? '')
    if (e.argv[2] === 'logout') return done(pnx.logout)
    if (e.argv[2]?.includes('hostname')) return done('dev-laptop')
    if (e.argv[0] === 'git') {
      const repo = repos.find(r => r.root === same(e.argv[2] ?? ''))
      const args = e.argv.slice(3).join(' ')
      const out = repo === undefined ? undefined : args === 'remote get-url origin' ? repo.remote : args === 'rev-parse --abbrev-ref HEAD' ? repo.branch : args === 'rev-parse --short HEAD' ? repo.head : undefined

      return { value: { exitCode: out === undefined || out === '' ? 128 : 0, stdout: out === undefined ? '' : `${out}\n`, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    }
    if (e.argv[2] === FIND_PNX) {
      if (++lookupsOfPnx > (findPnx.free ?? 0)) await findPnx.until

      return done(findPnx.stdout)
    }

    if (e.argv[2] === 'activity') {
      opts.ran?.push(e.argv)

      const printed = opts.activity?.() ?? ''

      // pnx exits 2 for an unreadable file.
      return { value: { exitCode: printed.includes('"error"') ? 2 : 0, stdout: printed, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    }

    return { value: { exitCode: 0, stdout: opts.scan ?? SCAN, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('http.fetch', (_, e) => {
    sent.push({ url: e.url, method: e.init?.method ?? 'GET', headers: (e.init?.headers ?? {}) as Record<string, string>, body: typeof e.init?.body === 'string' ? e.init.body : undefined })
    const elsewhere = Object.keys(opts.byRepoAt ?? {}).find(host => e.url.startsWith(`${host}/`))
    if (e.url.includes('/entities/by-repo') && elsewhere !== undefined) return json(opts.byRepoAt?.[elsewhere])
    if (e.url.includes('/entities/by-repo')) return opts.byRepoStatus === undefined ? json(opts.byRepo ?? BY_REPO) : json({ success: false }, opts.byRepoStatus)
    if (e.url.endsWith('/dev-cycles/codegen/live')) return json(opts.live ?? { success: true, data: { items: [] } })
    if (e.url.includes('/health')) return json(HEALTH)
    if (e.url.endsWith('/dashboard/batch')) return json(BATCH)
    if (e.url.includes('/releases') && (e.init?.method ?? 'GET') === 'POST') return json(opts.created ?? { success: true, data: { session: { id: 'rel-9' }, created: true } }, 201)
    if (/\/releases\/[^/?]+$/.test(e.url)) return json(opts.release ?? { success: true, data: { phases: [] } })
    if (e.url.includes('/releases')) return json(opts.releases ?? { success: true, data: { items: [] } })

    return json({ success: false }, 404)
  })
}

test('the pane shows the component, its health and the views, and no graphs or pull requests, on every surface', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent)

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const has = async (text: RegExp) => (await ui.find({ type: 'Text', text }))?.text

    expect(await has(/^GATEWAY$/)).toBe('GATEWAY')
    // The component's own status wins over the System's.
    expect(await has(/at risk/)).toMatch(/● at risk/)
    // One button for each view.
    for (const id of ['live', 'next', 'release', 'envs', 'dev']) expect(await ui.find({ key: `view-${id}` })).toBeDefined()
    // With no deploy running the pane opens on Next, where the health reason is the one thing to do.
    expect(await has(/Build failing/)).toMatch(/Build failing on main/)
    expect(await ui.find({ key: 'next-act-health-0' })).toBeDefined()
    // The graphs are gone, and pull requests are not drawn or asked for.
    expect(await has(/^builds/)).toBeUndefined()
    expect(await has(/^health \d+d/)).toBeUndefined()
    expect(await has(/passing/)).toBeUndefined()
    expect(await has(/PULL REQUESTS/)).toBeUndefined()
    expect(await has(/pull requests/)).toBeUndefined()
    await ui.unmount()
  }

  // The sign-in token goes to the signed-in host only.
  expect(sent.length).toBeGreaterThan(0)
  expect(sent.every(r => r.url.startsWith(`${BASE}/`))).toBe(true)
  expect(sent.every(r => r.headers['Authorization'] === `Bearer ${TOKEN_A}`)).toBe(true)
  // The login in the remote is stripped before anything is sent.
  expect(sent.some(r => r.url.includes('s3cret') || r.url.includes('someone'))).toBe(false)
  // Read-only: nothing but reads.
  expect(sent.filter(r => r.method !== 'GET')).toEqual([])
  expect(sent.some(r => r.url.includes('/refresh'))).toBe(false)
})

test('not signed in, the pane says how to set up and nothing is sent', async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  const sent: Sent[] = []
  stubWorld(on, sent, { signedOut: true })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect((await ui.find({ type: 'Text', text: /SET UP PLATFORMNEX/ }))?.text).toBe('SET UP PLATFORMNEX')
  expect((await ui.find({ key: 'signin-start' }))?.text).toBe('Sign in')
  expect(sent).toEqual([])
  await ui.unmount()
})

test('an http URL is refused: nothing is sent over it', { options: { baseUrl: 'http://portal.example.test' } }, async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  const sent: Sent[] = []
  stubWorld(on, sent)

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()

  expect(sent).toEqual([])
})

test('Start a release opens a draft only: confirm first, never production, never deploy', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent)

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  // Drafts are opened from the Release view.
  await ui.press({ key: 'view-release' })
  // Production has no button, only the reason.
  expect(await ui.find({ key: 'rel-component:default/gateway-2' })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /production: in the portal/ }))?.text).toBeDefined()

  const before = sent.length
  await ui.press({ key: 'rel-component:default/gateway-1' })
  expect((await ui.find({ type: 'Text', text: /Open a draft release\?/ }))?.text).toBe('Open a draft release?')
  expect((await ui.find({ type: 'Text', text: /does not deploy/ }))?.text).toMatch(/It does not deploy/)
  expect((await ui.find({ type: 'Text', text: /branch feat\/x/ }))?.text).toMatch(/branch feat\/x \(local abc1234\)/)
  // Nothing was sent just by asking.
  expect(sent.slice(before).filter(r => r.method === 'POST' && r.url.endsWith('/releases'))).toEqual([])

  await ui.press({ key: 'confirm' })
  await clock.settle()

  const posts = sent.filter(r => r.method === 'POST' && r.url.endsWith('/api/catalog/releases'))
  expect(posts.length).toBe(1)
  expect(JSON.parse(posts[0]?.body ?? '{}')).toEqual({ entityRef: 'component:default/gateway', environmentId: 1, targetKind: 'branch', targetRef: 'feat/x' })
  expect(sent.some(r => /\/(deploy|rollback|complete|canary|config|proposals)\b/.test(r.url))).toBe(false)
  expect((await ui.find({ type: 'Text', text: /Draft release opened/ }))?.text).toMatch(/Review and deploy it in the portal/)
  await ui.unmount()
})

test('a repository with several components gets one button that moves to the next component', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  const second = { ...BY_REPO.data.items[0], entityRef: 'component:default/web', name: 'web', title: 'Web' }
  stubWorld(on, sent, { byRepo: { success: true, data: { items: [BY_REPO.data.items[0], second] } } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect((await ui.find({ key: 'next-component' }))?.text).toMatch(/component 1\/2/)
  // The first component is shown until the button is pressed.
  expect((await ui.find({ type: 'Text', text: /^GATEWAY$/ }))?.text).toBe('GATEWAY')
  expect(await ui.find({ type: 'Text', text: /^WEB$/ })).toBeUndefined()

  await ui.press({ key: 'next-component' })
  expect((await ui.find({ type: 'Text', text: /^WEB$/ }))?.text).toBe('WEB')
  expect(await ui.find({ type: 'Text', text: /^GATEWAY$/ })).toBeUndefined()
  await ui.unmount()
})

test('an open release to the same environment is reused, not duplicated', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent, { releases: { success: true, data: { items: [{ id: 'rel-3', status: 'reviewing', environment_name: 'staging', target_ref: 'feat/x' }] } } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'view-release' })
  await ui.press({ key: 'rel-component:default/gateway-1' })
  await ui.press({ key: 'confirm' })
  await clock.settle()

  expect(sent.filter(r => r.method === 'POST' && r.url.endsWith('/api/catalog/releases'))).toEqual([])
  expect((await ui.find({ type: 'Text', text: /already open/ }))?.text).toMatch(/already open \(reviewing\)/)
  await ui.unmount()
})

test('/pnx-context setup says to sign in, and asks for no key', { options: OPTIONS }, async ($, on) => {
  const sent: Sent[] = []
  stubWorld(on, sent)
  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })

  const { text = '' } = await $.command.run({ command: 'pnx-context', args: 'setup', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })

  expect(text).toMatch(/press Sign in/)
  expect(text).toMatch(/\/plugin configure pnx-context@platformnex-abilities/)
  expect(text).toContain(BASE)
  expect(text).not.toMatch(/API key|read -rs/)
})

test('/pnx-context check passes every step when signed in, and never shows the token', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent)
  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  sent.length = 0

  const { text = '' } = await $.command.run({ command: 'pnx-context', args: 'check', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })

  expect(text).toMatch(/✓ sign-in works/)
  expect(text).toMatch(/✓ lookup route/)
  expect(text).toMatch(/Ready\./)
  expect(text).not.toContain(TOKEN_A)
  // It asks the lookup route one question: nothing else.
  expect(sent.map(r => r.url)).toEqual([expect.stringContaining('/entities/by-repo')])
})

test('/pnx-context check says when the server has no repo lookup yet', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent, { byRepoStatus: 404 })
  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  sent.length = 0

  const { text = '' } = await $.command.run({ command: 'pnx-context', args: 'check', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })

  expect(text).toMatch(/✓ sign-in works/)
  expect(text).toMatch(/✗ lookup route\s+this PlatformNEX can't look up repos yet/)
  expect(text).toMatch(/ask the PlatformNEX team, or switch environment/)
  expect(text).toMatch(/Not ready yet/)
})

test('/pnx-context check names a sign-in that has ended and skips the rest', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent, { pnx: { tokens: [tokenLine(TOKEN_A, FAR), SIGNED_OUT_LINE] } })
  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  sent.length = 0

  const { text = '' } = await $.command.run({ command: 'pnx-context', args: 'check', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })

  expect(text).toMatch(/✗ sign-in works\s+Your sign-in ended/)
  expect(text).toMatch(/sign in again/)
  expect(text).toMatch(/· lookup route\s+skipped/)
})

test('/pnx-context check when not signed in sends nothing and says what to do', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent, { signedOut: true })
  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  sent.length = 0

  const { text = '' } = await $.command.run({ command: 'pnx-context', args: 'check', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })

  expect(text).toMatch(/✗ signed in\s+not signed in/)
  expect(text).toMatch(/press Sign in/)
  expect(sent).toEqual([])
})

test('the pane says the server has no repo lookup yet, not just "not found"', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  const sent: Sent[] = []
  stubWorld(on, sent, { byRepoStatus: 404 })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect((await ui.find({ type: 'Text', text: /can't look up repos yet/ }))?.text).toBeDefined()
  await ui.unmount()
})

test('a state an earlier version stored is declined', { options: OPTIONS }, async ($, on) => {
  on('state.get', () => ({ value: { value: { repos: 'old' }, version: 1 } }))

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect((await ui.find({ type: 'Text', text: /SET UP PLATFORMNEX|No git repository/ }))?.text).toBeDefined()
  await ui.unmount()
})

test('a folder with many repositories lists them a page at a time, and a repository can be picked', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  const scan = Array.from({ length: 10 }, (_, i) => `/w/r${i}\thttps://github.com/ivedha-tech/r${i}.git\tmain\tabc123${i}\n`).join('')
  stubWorld(on, sent, { scan })
  // The folder holding them, not one of them: in a repository only that one is read.
  on('session.cwd', () => ({ value: '/w' }))

  await $.session.start({ cwd: '/w', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  // The list stays closed until asked for.
  expect(await ui.find({ type: 'Text', text: /REPOSITORIES/ })).toBeUndefined()
  await ui.press({ key: 'repos-toggle' })
  expect((await ui.find({ type: 'Text', text: /REPOSITORIES/ }))?.text).toMatch(/10/)
  // First page: eight rows, the one in view is not a button, the ninth repository is on the next page.
  expect(await ui.find({ key: 'pick-/w/r1' })).toBeDefined()
  expect(await ui.find({ key: 'pick-/w/r0' })).toBeUndefined()
  expect(await ui.find({ key: 'pick-/w/r8' })).toBeUndefined()

  await ui.press({ key: 'page-next' })
  expect(await ui.find({ key: 'pick-/w/r8' })).toBeDefined()
  expect(await ui.find({ key: 'pick-/w/r1' })).toBeUndefined()

  await ui.press({ key: 'pick-/w/r8' })
  await clock.settle()
  // Picking one closes the list; opened again, the one picked is in view.
  expect(await ui.find({ type: 'Text', text: /REPOSITORIES/ })).toBeUndefined()
  await ui.press({ key: 'repos-toggle' })
  expect(await ui.find({ key: 'pick-/w/r8' })).toBeUndefined()
  expect(await ui.find({ key: 'pick-/w/r0' })).toBeDefined()
  await ui.unmount()
})

test('change (s) opens the CONNECTION panel, and q closes it with the connection unchanged', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent)

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect((await ui.find({ type: 'Text', text: /^connected to / }))?.text).toBe('connected to portal.example.test')
  await ui.press({ key: 'conn-open' })
  expect((await ui.find({ type: 'Text', text: /^CONNECTION$/ }))?.text).toBe('CONNECTION')
  expect(await ui.find({ key: 'signin-start' })).toBeDefined()
  expect(await ui.find({ key: 'disconnect' })).toBeDefined()
  // The open button hides while the panel is open.
  expect(await ui.find({ key: 'conn-open' })).toBeUndefined()

  await ui.press({ key: 'conn-close' })
  expect(await ui.find({ type: 'Text', text: /^CONNECTION$/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /^GATEWAY$/ }))?.text).toBe('GATEWAY')
  await ui.unmount()
})

test('a sign-in that fails while switching keeps the connection in use', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent, { pnx: { login: [CODE_LINE, errorLine('denied')], loginExit: 1 } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'conn-open' })
  await ui.press({ key: 'signin-start' })
  await clock.settle()

  expect((await ui.find({ type: 'Text', text: /^✗ / }))?.text).toMatch(/Sign-in was denied/)
  expect((await ui.find({ type: 'Text', text: /^CONNECTION$/ }))?.text).toBe('CONNECTION')
  expect((await ui.find({ type: 'Text', text: /^connected to / }))?.text).toMatch(/portal\.example\.test/)
  expect((await ui.find({ type: 'Text', text: /^GATEWAY$/ }))?.text).toBe('GATEWAY')
  await ui.unmount()
})

test('switching to another environment connects there at once, asks only that one and remembers it', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  const stored: string[] = []
  on('store.get', () => ({ value: undefined }))
  on('store.set', (_, e) => {
    stored.push(JSON.stringify(e))

    return { value: undefined }
  })
  stubWorld(on, sent, { pnx: { login: [codeLine(DIT2), APPROVED_LINE] } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'conn-open' })
  await ui.press({ key: 'env-dit2' })
  sent.length = 0
  await ui.press({ key: 'signin-start' })
  await clock.settle()

  expect(await ui.find({ type: 'Text', text: /^CONNECTION$/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /^connected to / }))?.text).toBe('connected to dit2')
  expect(sent.length).toBeGreaterThan(0)
  expect(sent.every(r => r.url.startsWith(`${DIT2}/`))).toBe(true)
  expect(stored.join()).toContain(DIT2)
  await ui.unmount()
})

test('after a restart it reconnects to the environment last signed in to, not only the configured one', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  mock.store(on, { signinBase: DIT2 })
  stubWorld(on, sent)

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect((await ui.find({ type: 'Text', text: /^connected to / }))?.text).toBe('connected to dit2')
  expect(sent.every(r => r.url.startsWith(`${DIT2}/`))).toBe(true)
  await ui.unmount()
})

test('disconnect asks first, then goes back to setup and stops asking PlatformNEX', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent)

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'conn-open' })
  await ui.press({ key: 'disconnect' })

  // Nothing changes until yes.
  expect((await ui.find({ type: 'Text', text: /Disconnect from/ }))?.text).toMatch(/Disconnect from portal\.example\.test\?/)
  await ui.press({ key: 'disconnect-no' })
  expect(await ui.find({ type: 'Text', text: /Disconnect from/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /^GATEWAY$/ }))?.text).toBe('GATEWAY')

  await ui.press({ key: 'disconnect' })
  await ui.press({ key: 'disconnect-yes' })
  await clock.settle()

  expect((await ui.find({ type: 'Text', text: /SET UP PLATFORMNEX/ }))?.text).toBe('SET UP PLATFORMNEX')
  expect((await ui.find({ type: 'Text', text: /Signed out/ }))?.text).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^GATEWAY$/ })).toBeUndefined()

  sent.length = 0
  const { text = '' } = await $.command.run({ command: 'pnx-context', args: 'check', origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })
  expect(text).toMatch(/✗ signed in\s+not signed in/)
  expect(sent).toEqual([])
  await ui.unmount()
})

test('a sign-in with no repository to look up still shows Connected', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  const sent: Sent[] = []
  stubWorld(on, sent, { scan: '' })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect((await ui.find({ type: 'Text', text: /^connected to / }))?.text).toBe('connected to portal.example.test')
  expect((await ui.find({ type: 'Text', text: /No git repository found here/ }))?.text).toBeDefined()
  expect(sent).toEqual([])
  await ui.unmount()
})

test('refresh (r) reads everything again', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent)

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  sent.length = 0

  await ui.press({ key: 'refresh' })
  await clock.settle()

  expect(sent.some(r => r.url.includes('/entities/by-repo'))).toBe(true)
  expect((await ui.find({ type: 'Text', text: /^connected to / }))?.text).toBe('connected to portal.example.test')
  await ui.unmount()
})

test('⟳ says "refreshing…" until the refresh ends, then when the pane last updated', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  let release = () => {}
  const until = new Promise<void>(resolve => {
    release = resolve
  })
  // The second scan is the ⟳ below: held, so the pane is seen mid-refresh.
  stubWorld(on, sent, { holdScan: { scan: 2, until } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  const repoLine = async () => (await ui.find({ type: 'Text', text: /repos ·/ }))?.text
  expect(await repoLine()).toMatch(/repos · updated just now$/)

  await ui.press({ key: 'refresh' })
  await clock.settle()
  expect(await repoLine()).toMatch(/repos · refreshing…$/)

  release()
  await clock.settle()
  expect(await repoLine()).toMatch(/repos · updated just now$/)
  await ui.unmount()
})

test('the header buttons are words, with the hotkey drawn by the terminal and spelled out elsewhere', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent)

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()

  // The terminal draws `r:` itself, so the label is the bare word; elsewhere the key goes in the label.
  const labels = { terminal: ['refresh', 'check', 'settings'], vscode: ['r refresh', 'k check', 's settings'] } as const
  for (const surface of ['terminal', 'vscode'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ key: 'refresh' }))?.text).toBe(labels[surface][0])
    expect((await ui.find({ key: 'check' }))?.text).toBe(labels[surface][1])
    expect((await ui.find({ key: 'conn-open' }))?.text).toBe(labels[surface][2])
    await ui.unmount()
  }

  // With the CONNECTION panel open Settings is hidden.
  const code = await $.ui.mount({ ...PANE, surface: 'vscode' })
  await code.press({ key: 'conn-open' })
  expect(await code.find({ key: 'conn-open' })).toBeUndefined()
  await code.unmount()
})

test('bring into chat shows the line first; only Send to chat puts it in the chat, Cancel drops it', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  const submitted: string[] = []
  on('prompt.submit', (_, e) => {
    submitted.push(e.text)

    return { drop: 'captured by the test' }
  })
  stubWorld(on, sent)

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  // Pressing it only shows the line.
  await ui.press({ key: 'next-act-health-0' })
  expect(submitted).toEqual([])
  expect((await ui.find({ type: 'Text', text: /Build failing on main/ }))?.text).toBeDefined()
  expect(await ui.find({ key: 'prompt-send' })).toBeDefined()

  // Cancel drops it, with nothing in the chat.
  await ui.press({ key: 'prompt-cancel' })
  expect(submitted).toEqual([])
  expect(await ui.find({ key: 'prompt-send' })).toBeUndefined()

  // Send puts it in the chat once, and the preview closes.
  await ui.press({ key: 'next-act-health-0' })
  await ui.press({ key: 'prompt-send' })
  expect(submitted).toHaveLength(1)
  expect(submitted[0]).toMatch(/Build failing on main/)
  expect(await ui.find({ key: 'prompt-send' })).toBeUndefined()
  await ui.unmount()
})

test('CHECK shows one summary line, and only what failed with its fix', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent, { logs: [] })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'check' })
  await clock.settle()

  expect((await ui.find({ type: 'Text', text: /^✓ sign-in$/ }))?.text).toBe('✓ sign-in')
  expect((await ui.find({ type: 'Text', text: /^✓ lookup$/ }))?.text).toBe('✓ lookup')
  // The steps that passed are not listed one by one, and the address is not repeated.
  expect(await ui.find({ type: 'Text', text: /URL set/ })).toBeUndefined()
  // Every line drawn under the summary is a failure or its fix.
  const fails = await ui.findAll({ type: 'Text', text: /^✗ / })
  const fixes = await ui.findAll({ type: 'Text', text: /^ {2}→ / })
  expect(fixes.length).toBeLessThanOrEqual(fails.length)
  await ui.unmount()
})

test('CHECK says not ready and names what failed, with its fix', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent, { byRepoStatus: 404, logs: [] })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'check' })
  await clock.settle()

  expect((await ui.find({ type: 'Text', text: /not ready/ }))?.text).toBe('✗ not ready')
  expect((await ui.find({ type: 'Text', text: /^✗ lookup$/ }))?.text).toBe('✗ lookup')
  expect((await ui.find({ type: 'Text', text: /→ ask the PlatformNEX team/ }))?.text).toBeDefined()
  await ui.unmount()
})

test('the header names the component, then the connection and the repository', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent)

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })

  expect((await ui.find({ type: 'Text', text: /^GATEWAY$/ }))?.text).toBe('GATEWAY')
  expect(await ui.find({ type: 'Text', text: /^PLATFORMNEX$/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /^connected to / }))?.text).toBe('connected to portal.example.test')
  expect((await ui.find({ type: 'Text', text: /^gateway$/ }))?.text).toBe('gateway')
  expect((await ui.find({ type: 'Text', text: /^feat\/x$/ }))?.text).toBe('feat/x')
  expect((await ui.find({ type: 'Text', text: /repos ·/ }))?.text).toMatch(/^1 of 1 repos · /)
  // The old two-column status rows are gone.
  expect(await ui.find({ type: 'Text', text: /^✓ PlatformNEX/ })).toBeUndefined()
  await ui.unmount()
})

test('without a component the header says PLATFORMNEX and no views are offered', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  const sent: Sent[] = []
  stubWorld(on, sent, { scan: '' })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })

  expect((await ui.find({ type: 'Text', text: /^PLATFORMNEX$/ }))?.text).toBe('PLATFORMNEX')
  expect((await ui.find({ type: 'Text', text: /^connected to / }))?.text).toBe('connected to portal.example.test')
  expect(await ui.find({ key: 'view-live' })).toBeUndefined()
  await ui.unmount()
})

const RELEASE = (over: Record<string, unknown>) => ({ id: 'rel-1', status: 'reviewing', environment_id: 1, environment_name: 'staging', target_ref: 'v1.2.0', target_sha: 'a81d07c9f0', kind: 'release', current_phase: 'readiness', created_at: '2026-11-17T09:00:00Z', ...over })

test('while a deploy runs the pane opens on Live and shows its steps, with no log lines', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent, { releases: { success: true, data: { items: [RELEASE({ status: 'deploying', tag_pushed_at: '2026-11-17T09:26:00Z', pipeline_run_id: 'build-7', rollout: { state: 'watching' } })] } } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  const has = async (text: RegExp) => (await ui.find({ type: 'Text', text }))?.text

  expect(await has(/^Deploying to/)).toBe('Deploying to staging')
  expect(await has(/^v1\.2\.0/)).toBe('v1.2.0 · a81d07c')
  expect(await has(/^Tag pushed$/)).toBe('Tag pushed')
  expect(await has(/^Build$/)).toBe('Build')
  expect(await has(/^Rollout$/)).toBe('Rollout')
  expect(await has(/^watching$/)).toBe('watching')
  expect(await has(/^Deployed$/)).toBe('Deployed')
  // Another view can still be picked, and stays picked.
  await ui.press({ key: 'view-envs' })
  expect(await has(/^Deploying to/)).toBeUndefined()
  expect(await has(/release deploying/)).toBe('release deploying')
  await ui.unmount()
})

test('the Release view shows how far review is, where it stopped, and what is left', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  const phases = [
    { phase: 'overview', status: 'acknowledged' },
    { phase: 'changes', status: 'acknowledged' },
    { phase: 'readiness', status: 'stale', stale_reason: 'A new commit changed the target' },
    { phase: 'impact', status: 'pending' },
    { phase: 'deploy', status: 'pending' },
  ]
  stubWorld(on, sent, { releases: { success: true, data: { items: [RELEASE({})] } }, release: { success: true, data: { ...RELEASE({}), phases } } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  const has = async (text: RegExp) => (await ui.find({ type: 'Text', text }))?.text
  await ui.press({ key: 'view-release' })

  expect(await has(/^Release to/)).toBe('Release to staging')
  expect(await has(/2 of 4$/)).toMatch(/▱▱ 2 of 4$/)
  expect(await has(/phases reviewed/)).toBe('2 phases reviewed')
  expect(await has(/^Readiness$/)).toBe('Readiness')
  expect(await has(/^stale$/)).toBe('stale')
  expect(await has(/new commit/)).toMatch(/A new commit changed the target/)
  // The deploy phase is not a review phase.
  expect(await has(/^○ Impact/)).toBe('○ Impact')
  await ui.unmount()
})

test('the Environments view has one row for each environment: what is deployed there and any open release', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  const items = [
    RELEASE({ id: 'rel-2', status: 'reviewing', environment_id: 2, environment_name: 'production', target_ref: 'v1.2.0' }),
    RELEASE({ id: 'rel-1', status: 'succeeded', target_ref: 'v1.2.0', completed_at: '2026-11-17T07:30:00Z' }),
  ]
  stubWorld(on, sent, { releases: { success: true, data: { items } } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  const has = async (text: RegExp) => (await ui.find({ type: 'Text', text }))?.text
  await ui.press({ key: 'view-envs' })

  expect(await has(/^your branch/)).toMatch(/^your branch\s+$/)
  expect(await has(/^staging/)).toMatch(/^staging\s+$/)
  expect(await has(/^2 h ago$/)).toBe('2 h ago')
  expect(await has(/^release reviewing$/)).toBe('release reviewing')
  await ui.unmount()
})

test('on Windows the repository you are in is found and shown, with no shell', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  const ran: (readonly string[])[] = []
  stubWorld(on, sent, { inRepo: 'C:\\w\\gateway', scan: 'C:\\w\\gateway\thttps://github.com/ivedha-tech/gateway.git\tfeat/x\tabc1234\n' })
  on('session.cwd', () => ({ value: 'C:\\w\\gateway\\src' }))
  on('process.run', async (_, e, next) => {
    ran.push(e.argv)

    return next(e)
  })

  await $.session.start({ cwd: 'C:\\w\\gateway\\src', surface: 'vscode', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })

  expect((await ui.find({ type: 'Text', text: /^gateway$/ }))?.text).toBe('gateway')
  expect((await ui.find({ type: 'Text', text: /^feat\/x$/ }))?.text).toBe('feat/x')
  expect((await ui.find({ type: 'Text', text: /repos ·/ }))?.text).toMatch(/^1 of 1 repos · /)
  expect((await ui.find({ type: 'Text', text: /^GATEWAY$/ }))?.text).toBe('GATEWAY')
  // git is run directly, never through sh.
  expect(ran.some(argv => argv[0] === 'sh')).toBe(false)
  await ui.unmount()
})

test('on Windows the repositories under the folder are found by listing it', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  const scan = ['a', 'b'].map(n => `C:\\w\\${n}\thttps://github.com/ivedha-tech/${n}.git\tmain\tabc123\n`).join('')
  stubWorld(on, sent, { scan })
  on('session.cwd', () => ({ value: 'C:\\w' }))

  await $.session.start({ cwd: 'C:\\w', surface: 'vscode', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })

  expect((await ui.find({ type: 'Text', text: /repos ·/ }))?.text).toMatch(/of 2 repos/)
  await ui.unmount()
})

test('a very broad folder is searched only so far, so a refresh never hangs on it', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  stubWorld(on, sent, { scan: '' })
  // Every folder holds 40 more (a home folder or a drive): 1 + 40 + 1600 folders two levels deep.
  let reads = 0
  let most = 0
  on('session.repo', async (_, e, next) => {
    // Each scan asks this first: count its folder reads on their own.
    reads = 0

    return next(e)
  })
  on('fs.list', () => {
    reads += 1
    most = Math.max(most, reads)

    return { value: Array.from({ length: 40 }, (_, i) => ({ name: `d${i}`, kind: 'dir' as const, size: 0, mtimeMs: 0, isLink: false })) }
  })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()

  // Every folder one level down was read (repositories are usually there), and the search stopped at its cap.
  expect(most).toBeGreaterThan(41)
  expect(most).toBeLessThanOrEqual(500)
})

test('a refresh still running for the old connection never shows its data after a switch', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  const web = { ...BY_REPO.data.items[0], entityRef: 'component:default/web', name: 'web', title: 'Web' }
  let release = (): void => undefined
  const until = new Promise<void>(resolve => {
    release = resolve
  })
  // The second scan is the ⟳ refresh below, still with the old connection: it waits until the switch is done.
  stubWorld(on, sent, { holdScan: { scan: 2, until }, byRepoAt: { [DIT2]: { success: true, data: { items: [web] } } }, pnx: { login: [codeLine(DIT2), APPROVED_LINE] } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /^GATEWAY$/ }))?.text).toBe('GATEWAY')

  await ui.press({ key: 'refresh' })
  await ui.press({ key: 'conn-open' })
  await ui.press({ key: 'env-dit2' })
  await ui.press({ key: 'signin-start' })
  await clock.settle()
  // The old refresh ends now, with the old environment's answer.
  release()
  await clock.settle()

  expect((await ui.find({ type: 'Text', text: /^connected to / }))?.text).toBe('connected to dit2')
  expect((await ui.find({ type: 'Text', text: /^WEB$/ }))?.text).toBe('WEB')
  expect(await ui.find({ type: 'Text', text: /^GATEWAY$/ })).toBeUndefined()
  await ui.unmount()
})

test('a worker still looking for pnx when the connection is dropped never starts with the old sign-in', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  const spawned: (readonly string[])[] = []
  let release = (): void => undefined
  const until = new Promise<void>(resolve => {
    release = resolve
  })
  // pnx is there and new enough, but the lookup answers only after Disconnect.
  // The first lookup is the one that connects; the worker's, at the next tick, waits.
  stubWorld(on, sent, { spawned, findPnx: { stdout: PNX_OK, until, free: 1 } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  await clock.advance(20_000)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'conn-open' })
  await ui.press({ key: 'disconnect' })
  await ui.press({ key: 'disconnect-yes' })
  await clock.settle()
  release()
  await clock.settle()

  expect((await ui.find({ type: 'Text', text: /SET UP PLATFORMNEX/ }))?.text).toBe('SET UP PLATFORMNEX')
  expect(spawned).toEqual([])
  await ui.unmount()
})

// ---- Sign in (single sign-on through pnx). ----

const NOW = Date.parse('2026-11-17T09:30:00Z')
const DEVICE_SECRET = 'pnxd_device_secret_value'
const REFRESH_SECRET = 'pnxr_refresh_secret_value'
// pnx puts extra fields in its lines here on purpose: none of them may reach the screen, the state or a log.
const codeLine = (base: string) => `${JSON.stringify({ event: 'code', userCode: 'ABCD-1234', verificationUri: `${base}/account/device-login`, verificationUriComplete: `${base}/account/device-login?code=ABCD-1234`, expiresIn: 600, deviceCode: DEVICE_SECRET })}\n`
const CODE_LINE = codeLine(BASE)
const APPROVED_LINE = `${JSON.stringify({ event: 'approved', email: 'me@example.test', sessionExpiresAt: '2026-11-18T09:30:00Z', refreshToken: REFRESH_SECRET })}\n`
const errorLine = (code: string) => `${JSON.stringify({ event: 'error', code, message: 'text from pnx that is never shown' })}\n`
const gate = () => {
  let release = (): void => undefined
  const until = new Promise<void>(resolve => {
    release = resolve
  })

  return { until, release }
}

test('setup offers Sign in, and no API key', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const sent: Sent[] = []
  stubWorld(on, sent, { signedOut: true })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect((await ui.find({ key: 'signin-start' }))?.text).toBe('Sign in')
  expect(await ui.find({ type: 'Text', text: /API key/ })).toBeUndefined()
  expect(await ui.find({ key: 'setup-key' })).toBeUndefined()
  expect(sent).toEqual([])
  await ui.unmount()
})

test('Sign in shows the link, the code and a countdown, then connects as the person, with no key and no secret kept', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const sent: Sent[] = []
  const spawned: (readonly string[])[] = []
  const spawnEnv: (Record<string, string> | undefined)[] = []
  const runs: (readonly string[])[] = []
  const copied: string[] = []
  const logs: string[] = []
  const writes: string[] = []
  on('state.set', (_, e, next) => {
    writes.push(JSON.stringify(e))

    return next(e)
  })
  const approval = gate()
  // The first `pnx token` (at start, nobody signed in yet) says signed out; once approved there is a token.
  stubWorld(on, sent, {
    spawned,
    spawnEnv,
    runs,
    copied,
    logs,
    findPnx: FIND_OK,
    pnx: { login: [CODE_LINE.slice(0, 40), CODE_LINE.slice(40), 'Opening nothing, this is not an event\n', approval.until, APPROVED_LINE], tokens: [SIGNED_OUT_LINE, tokenLine(TOKEN_A, NOW + 600_000)] },
  })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /SET UP PLATFORMNEX/ }))?.text).toBe('SET UP PLATFORMNEX')

  await ui.press({ key: 'signin-start' })
  await clock.settle()
  // The code arrived in two pieces and an extra line: it is shown once, with the link and the time left.
  expect((await ui.find({ type: 'Text', text: /^ABCD-1234$/ }))?.text).toBe('ABCD-1234')
  expect((await ui.find({ type: 'Text', text: /device-login\?code=ABCD-1234/ }))?.text).toBe(`${BASE}/account/device-login?code=ABCD-1234`)
  expect((await ui.find({ type: 'Text', text: /Waiting for you/ }))?.text).toMatch(/Waiting for you · \d+:\d\d left/)
  expect(await ui.find({ key: 'signin-cancel' })).toBeDefined()
  expect(await ui.find({ key: 'signin-start' })).toBeUndefined()
  await ui.press({ key: 'signin-copy-code' })
  await ui.press({ key: 'signin-copy-link' })
  await clock.settle()
  expect(copied).toEqual(['ABCD-1234', `${BASE}/account/device-login?code=ABCD-1234`])
  expect(spawned.find(a => a[2] === 'login')).toEqual(['node', '/pnx/cli.js', 'login', '--json', '--client', 'pnx-context', '--name', 'dev-laptop', '--catalog-url', `${BASE}/api/catalog`])

  approval.release()
  await clock.settle()

  expect((await ui.find({ type: 'Text', text: /^connected to / }))?.text).toBe('connected to portal.example.test')
  expect((await ui.find({ type: 'Text', text: /connected as/ }))?.text).toBe('connected as me@example.test via sign-in')
  expect((await ui.find({ type: 'Text', text: /^GATEWAY$/ }))?.text).toBe('GATEWAY')
  // The token came from pnx, and nothing else carried an Authorization.
  expect(sent.length).toBeGreaterThan(0)
  expect(sent.every(r => r.headers['Authorization'] === `Bearer ${TOKEN_A}`)).toBe(true)
  // The plugin's settings are not rewritten.
  expect(runs.some(a => a.includes('configure'))).toBe(false)

  // Dev cycles start without any key: pnx reads the sign-in itself.
  await clock.advance(20_000)
  const worker = spawned.findIndex(a => a[2] === 'claude')
  expect(worker).toBeGreaterThanOrEqual(0)
  expect(spawnEnv[worker]).toEqual({ PNX_CATALOG_URL: `${BASE}/api/catalog` })

  // The device code, the refresh token and the access token are in no state, no log and nothing drawn.
  const everything = [JSON.stringify(await ui.drawn()), ...writes, ...logs].join('\n')
  for (const secret of [DEVICE_SECRET, REFRESH_SECRET, TOKEN_A, 'pnxd_', 'pnxr_']) expect(everything).not.toContain(secret)
  await ui.unmount()
})

test('Cancel ends the sign-in at once and goes back to the choice', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const sent: Sent[] = []
  const never = gate()
  stubWorld(on, sent, { findPnx: FIND_OK, pnx: { login: [CODE_LINE, never.until], tokens: [SIGNED_OUT_LINE] } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'signin-start' })
  await clock.settle()
  expect((await ui.find({ type: 'Text', text: /^ABCD-1234$/ }))?.text).toBe('ABCD-1234')

  await ui.press({ key: 'signin-cancel' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /ABCD-1234/ })).toBeUndefined()
  expect((await ui.find({ key: 'signin-start' }))?.text).toBe('Sign in')
  expect((await ui.find({ type: 'Text', text: /SET UP PLATFORMNEX/ }))?.text).toBe('SET UP PLATFORMNEX')
  expect(await ui.find({ type: 'Text', text: /^connected to / })).toBeUndefined()
  never.release()
  await ui.unmount()
})

for (const [name, line, text] of [
  ['denied in the portal', errorLine('denied'), /Sign-in was denied/],
  ['not available on this server (off)', errorLine('off'), /Sign in is not turned on for this environment/],
  ['the code ran out', errorLine('expired'), /The code ran out/],
  ['no credential store', errorLine('store'), /secure credential store/],
] as const) {
  test(`a sign-in that ends as ${name} says so and never shows pnx's own text`, { options: OPTIONS }, async ($, on) => {
    const clock = mock.clock(on, { now: NOW })
    const sent: Sent[] = []
    stubWorld(on, sent, { findPnx: FIND_OK, pnx: { login: [CODE_LINE, line], loginExit: 1, tokens: [SIGNED_OUT_LINE] } })

    await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
    await clock.settle()
    const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
    await ui.press({ key: 'signin-start' })
    await clock.settle()

    expect((await ui.find({ type: 'Text', text: /^✗ / }))?.text).toMatch(text)
    expect(JSON.stringify(await ui.drawn())).not.toContain('text from pnx that is never shown')
    // Not connected; Sign in can be pressed again.
    expect(await ui.find({ type: 'Text', text: /^connected to / })).toBeUndefined()
    expect((await ui.find({ key: 'signin-start' }))?.text).toBe('Sign in')
    await ui.unmount()
  })
}

test('a sign-in that ends without an approval (pnx exits 0 without the event) is a failure, not a connection', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const sent: Sent[] = []
  stubWorld(on, sent, { findPnx: FIND_OK, pnx: { login: [CODE_LINE], loginExit: 0, tokens: [SIGNED_OUT_LINE, tokenLine(TOKEN_A, NOW + 600_000)] } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'signin-start' })
  await clock.settle()

  expect((await ui.find({ type: 'Text', text: /^✗ / }))?.text).toMatch(/stopped before it finished/)
  expect(await ui.find({ type: 'Text', text: /^connected to / })).toBeUndefined()
  await ui.unmount()
})

test('without pnx, Sign in says so; nothing is started', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const sent: Sent[] = []
  const spawned: (readonly string[])[] = []
  stubWorld(on, sent, { spawned, findPnx: { stdout: JSON.stringify({ cli: '', version: '' }), until: Promise.resolve() } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'signin-start' })
  await clock.settle()

  expect((await ui.find({ type: 'Text', text: /^✗ / }))?.text).toMatch(/not installed/)
  expect(spawned.some(a => a[2] === 'login')).toBe(false)
  await ui.unmount()
})

test('a sign-in made earlier connects again at start; its token is kept until a minute before it ends', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const sent: Sent[] = []
  const runs: (readonly string[])[] = []
  stubWorld(on, sent, { runs, findPnx: FIND_OK, pnx: { tokens: [tokenLine(TOKEN_A, NOW + 600_000), SIGNED_OUT_LINE] } })
  const tokenRuns = () => runs.filter(a => a[2] === 'token').length

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /^connected to / }))?.text).toBe('connected to portal.example.test')
  // After a restart nobody tells the pane an email: connected, not "as" anyone.
  expect((await ui.find({ type: 'Text', text: /via sign-in/ }))?.text).toBe('connected via sign-in')
  expect(tokenRuns()).toBe(1)

  // Still fresh at 3 minutes (the detail is read again after 2): the same token, no new pnx call.
  await clock.advance(180_000)
  expect(tokenRuns()).toBe(1)
  await ui.unmount()
})

test('when the sign-in has ended, the pane goes back to setup and says "Your sign-in ended. Sign in again."', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const sent: Sent[] = []
  stubWorld(on, sent, { findPnx: FIND_OK, pnx: { tokens: [tokenLine(TOKEN_A, NOW + 600_000), SIGNED_OUT_LINE] } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /^GATEWAY$/ }))?.text).toBe('GATEWAY')

  // Past the token's end: the next call asks pnx, which says signed out.
  await clock.advance(10 * 60_000)

  expect((await ui.find({ type: 'Text', text: /SET UP PLATFORMNEX/ }))?.text).toBe('SET UP PLATFORMNEX')
  expect((await ui.find({ type: 'Text', text: /Your sign-in ended/ }))?.text).toMatch(/Your sign-in ended\. Sign in again\./)
  expect((await ui.find({ key: 'signin-start' }))?.text).toBe('Sign in')
  expect(await ui.find({ type: 'Text', text: /^GATEWAY$/ })).toBeUndefined()
  await ui.unmount()
})

test('Disconnect runs pnx logout, clears the pane and leaves the plugin settings alone', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const sent: Sent[] = []
  const runs: (readonly string[])[] = []
  stubWorld(on, sent, { runs, findPnx: FIND_OK, pnx: { tokens: [tokenLine(TOKEN_A, NOW + 600_000)], logout: '{"event":"signed_out"}\n' } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'conn-open' })
  // The CONNECTION panel offers Sign in too, and says what Disconnect does here.
  expect(await ui.find({ key: 'signin-start' })).toBeDefined()
  await ui.press({ key: 'disconnect' })
  expect((await ui.find({ type: 'Text', text: /signs out on this machine/ }))?.text).toBeDefined()
  await ui.press({ key: 'disconnect-yes' })
  await clock.settle()

  expect(runs.find(a => a[2] === 'logout')).toEqual(['node', '/pnx/cli.js', 'logout', '--json', '--catalog-url', `${BASE}/api/catalog`])
  expect((await ui.find({ type: 'Text', text: /SET UP PLATFORMNEX/ }))?.text).toBe('SET UP PLATFORMNEX')
  expect((await ui.find({ type: 'Text', text: /Signed out/ }))?.text).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /^GATEWAY$/ })).toBeUndefined()
  // The plugin's settings are not rewritten.
  expect(runs.some(a => a.includes('configure'))).toBe(false)
  await ui.unmount()
})

test('Disconnect says so when pnx could not end the sign-in', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: NOW })
  const sent: Sent[] = []
  stubWorld(on, sent, { findPnx: FIND_OK, pnx: { tokens: [tokenLine(TOKEN_A, NOW + 600_000)], logout: 'something went wrong\n' } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'conn-open' })
  await ui.press({ key: 'disconnect' })
  await ui.press({ key: 'disconnect-yes' })
  await clock.settle()

  expect((await ui.find({ type: 'Text', text: /could not end the sign-in/ }))?.text).toMatch(/Run pnx logout/)
  expect((await ui.find({ type: 'Text', text: /SET UP PLATFORMNEX/ }))?.text).toBe('SET UP PLATFORMNEX')
  await ui.unmount()
})

// A pnx that has `pnx activity`, and what the fake one prints.
const NEW_PNX = JSON.stringify({ cli: '/pnx/cli.js', version: '0.1.20' })
const ACTIVITY_AT = '2026-11-17T09:20:00Z'
const activityOf = (state: string, extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    v: 1,
    online: true,
    daemon: { pid: 1, startedAt: ACTIVITY_AT },
    jobs: [{ id: 'job-1', kind: 'code', title: 'Add retry to the client', repo: 'ivedha-tech/gateway', branch: 'platformnex/retry', state, phase: state === 'running' ? 'writing' : null, filesChanged: 4, startedAt: ACTIVITY_AT, endedAt: state === 'running' ? null : '2026-11-17T09:28:00Z', prUrl: state === 'done' ? 'https://github.com/ivedha-tech/gateway/pull/42' : null, reason: state === 'failed' ? 'no changes' : null, ...extra }],
    // What pnx really logs: phases, then the changed files once at the commit step.
    events: Array.from({ length: 14 }, (_, i) => ({ at: ACTIVITY_AT, job: 'job-1', level: 'info', text: `changed src/file${i}.ts` })),
  })
// A teammate's run, as the server's live list would answer it: the view must neither ask for it nor show it.
const LIVE = { success: true, data: { items: [{ runId: 'run-1', kind: 'generate', status: 'running', progress: { phase: 'committing', filesChanged: 2, filesTotal: 3, areas: [] }, startedAt: '2026-11-17T09:25:00Z', intent: 'Teammate change', componentRef: 'component:default/portal', requestedBy: 'someone@example.test' }] } }

/** Starts the session with the fake pnx and lets the 3 s poll run once. */
const startPolling = async (start: () => Promise<unknown>, clock: ReturnType<typeof mock.clock>) => {
  await start()
  await clock.settle()
  await clock.advance(3_000)
  await clock.settle()
}

test('Dev cycles is a view of its own: no dev cycle content in the others, no repository content in it', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const sent: Sent[] = []
  const ran: (readonly string[])[] = []
  stubWorld(on, sent, { findPnx: { stdout: NEW_PNX, until: Promise.resolve() }, activity: () => activityOf('running'), ran, live: LIVE })
  await startPolling(() => $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true }), clock)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const has = async (text: RegExp) => (await ui.find({ type: 'Text', text }))?.text

  // Never picked by itself: the pane opens on Next, with no dev cycle rows or log; the Dev cycles label carries the badge.
  expect(await has(/Build failing/)).toMatch(/Build failing on main/)
  expect(await has(/Add retry/)).toBeUndefined()
  expect(await has(/file2\.ts/)).toBeUndefined()
  // One local job is running; a teammate's run (stubbed on the server) is not counted.
  expect((await ui.find({ key: 'view-dev' }))?.text).toBe('Dev cycles ◐1')

  // Dev cycles view: only dev cycles.
  await ui.press({ key: 'view-dev' })
  await clock.settle()
  expect((await ui.find({ key: 'view-dev' }))?.text).toBe('Dev cycles ◐1')
  expect(await has(/Add retry/)).toBe('◐ Add retry to the client')
  expect(await has(/^writing 4 files$/)).toBe('writing 4 files')
  expect(await has(/this machine/)).toMatch(/ivedha-tech\/gateway · this machine · \d+m/)
  expect(await has(/Teammate change/)).toBeUndefined()
  expect(await has(/Build failing/)).toBeUndefined()
  expect(await ui.find({ key: 'next-act-health-0' })).toBeUndefined()
  expect(await has(/Nothing needs you|No deploy running|No open release|^your branch/)).toBeUndefined()
  expect(await has(/REPOSITORIES|repos ·/)).toBeUndefined()
  expect(await has(/^No dev cycle running/)).toBeUndefined()
  expect(await has(/Update pnx/)).toBeUndefined()
  // The log: the last 12 of 14 events, newest first; l shows all and again the short log.
  expect(await has(/src\/file1\.ts$/)).toBeUndefined()
  expect(await has(/src\/file2\.ts$/)).toMatch(/^\d\d:\d\d {2}changed src\/file2\.ts$/)
  expect(await has(/src\/file13\.ts$/)).toBeDefined()
  await ui.press({ key: 'log-toggle' })
  await clock.settle()
  expect(await has(/src\/file0\.ts$/)).toBeDefined()
  await ui.press({ key: 'log-toggle' })
  await clock.settle()
  expect(await has(/src\/file0\.ts$/)).toBeUndefined()

  // Back to Next with its button; the choice is kept, never changed by itself.
  await ui.press({ key: 'view-next' })
  await clock.settle()
  expect(await has(/Build failing/)).toBeDefined()
  expect(await has(/Add retry/)).toBeUndefined()
  await clock.advance(15_000)
  await clock.settle()
  expect(await has(/Add retry/)).toBeUndefined()

  // pnx is asked for nothing but the log, with no key; the server's live runs are never asked for, so a teammate's run cannot show.
  expect(ran.length).toBeGreaterThan(0)
  expect(ran.every(argv => argv.join(' ') === 'node /pnx/cli.js activity --json')).toBe(true)
  expect(sent.filter(r => r.url.includes('/dev-cycles/'))).toEqual([])
  await ui.press({ key: 'view-dev' })
  expect(await has(/example\.test/)).toBeUndefined()
  await ui.unmount()
})

test('the view buttons open Dev cycles and leave it for any other view, which stays as picked', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  stubWorld(on, [], { findPnx: { stdout: NEW_PNX, until: Promise.resolve() }, activity: () => activityOf('running') })
  await startPolling(() => $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true }), clock)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const dev = async () => (await ui.find({ type: 'Text', text: /Add retry/ }))?.text

  // The harness presses by key, not hotkey; 5 is the Dev cycles button's hotkey.
  expect(await dev()).toBeUndefined()
  await ui.press({ key: 'view-dev' })
  await clock.settle()
  expect(await dev()).toBeDefined()
  await ui.press({ key: 'view-envs' })
  await clock.settle()
  expect(await dev()).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /^your branch/ }))?.text).toBeDefined()
  await ui.press({ key: 'view-dev' })
  await clock.settle()
  await ui.press({ key: 'view-next' })
  await clock.settle()
  expect(await dev()).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /Build failing/ }))?.text).toBeDefined()
  await ui.unmount()
})

test('on a narrow pane the Dev cycles label shortens to Dev, keeping its badge', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  stubWorld(on, [], { findPnx: { stdout: NEW_PNX, until: Promise.resolve() }, activity: () => activityOf('running') })
  await startPolling(() => $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true }), clock)
  const narrow = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: 40 } })
  expect((await narrow.find({ key: 'view-dev' }))?.text).toBe('Dev ◐1')
  expect((await narrow.find({ key: 'view-envs' }))?.text).toBe('Envs')
  await narrow.unmount()
  const wide = await $.ui.mount({ ...PANE, surface: 'terminal', props: { ...PANE.props, bodyColumns: 60 } })
  expect((await wide.find({ key: 'view-dev' }))?.text).toBe('Dev cycles ◐1')
  expect((await wide.find({ key: 'view-envs' }))?.text).toBe('Environments')
  await wide.unmount()
})

test('without a component Dev cycles is still offered, and the four views of a component are not', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  stubWorld(on, [], { scan: '', findPnx: { stdout: NEW_PNX, until: Promise.resolve() }, activity: () => JSON.stringify({ v: 1, online: false, jobs: [], events: [] }) })
  await startPolling(() => $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true }), clock)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect(await ui.find({ key: 'view-live' })).toBeUndefined()
  expect(await ui.find({ key: 'view-next' })).toBeUndefined()
  await ui.press({ key: 'view-dev' })
  await clock.settle()
  expect((await ui.find({ type: 'Text', text: NOT_ONLINE }))?.text).toMatch(NOT_ONLINE)
  expect(await ui.find({ type: 'Text', text: /^No dev cycle running/ })).toBeUndefined()
  await ui.unmount()
})

test('outside the terminal, Dev cycles alone has no number: its key would point at views that are not there', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  stubWorld(on, [], { scan: '', findPnx: { stdout: NEW_PNX, until: Promise.resolve() }, activity: () => JSON.stringify({ v: 1, online: false, jobs: [], events: [] }) })
  await startPolling(() => $.session.start({ cwd: '/w/gateway', surface: 'vscode', isInteractive: true }), clock)
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode', props: { ...PANE.props, bodyColumns: 80 } })

  expect(await ui.find({ key: 'view-live' })).toBeUndefined()
  expect((await ui.find({ key: 'view-dev' }))?.text).toBe('Dev cycles')
  await ui.unmount()
})

test('outside the terminal, with a component the views are numbered, Dev cycles as 5', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  stubWorld(on, [], { findPnx: { stdout: NEW_PNX, until: Promise.resolve() }, activity: () => JSON.stringify({ v: 1, online: false, jobs: [], events: [] }) })
  await startPolling(() => $.session.start({ cwd: '/w/gateway', surface: 'vscode', isInteractive: true }), clock)
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode', props: { ...PANE.props, bodyColumns: 80 } })

  expect((await ui.find({ key: 'view-live' }))?.text).toBe('1 Live')
  expect((await ui.find({ key: 'view-dev' }))?.text).toBe('5 Dev cycles')
  await ui.unmount()
})

test('Dev cycles says it is turned off when the option is off, not that nothing runs', { options: { ...OPTIONS, devCycles: 'off' } }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  stubWorld(on, [], { findPnx: { stdout: NEW_PNX, until: Promise.resolve() }, activity: () => JSON.stringify({ v: 1, online: false, jobs: [], events: [] }) })
  await startPolling(() => $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true }), clock)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'view-dev' })
  await clock.settle()

  expect((await ui.find({ type: 'Text', text: /^Dev cycles are turned off/ }))?.text).toBe('Dev cycles are turned off in settings.')
  expect(await ui.find({ type: 'Text', text: /^No dev cycle running/ })).toBeUndefined()
  await ui.unmount()
})

test('Dev cycles shows at most 5 rows then +N more', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  const many = JSON.stringify({ v: 1, online: true, daemon: { pid: 1, startedAt: ACTIVITY_AT }, jobs: Array.from({ length: 7 }, (_, i) => ({ id: `job-${i}`, kind: 'code', title: `Local change ${i}`, repo: 'ivedha-tech/gateway', branch: `platformnex/c${i}`, state: 'running', phase: 'writing', filesChanged: 1, startedAt: ACTIVITY_AT, endedAt: null, prUrl: null, reason: null })), events: [] })
  stubWorld(on, [], { findPnx: { stdout: NEW_PNX, until: Promise.resolve() }, activity: () => many })
  await startPolling(() => $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true }), clock)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'view-dev' })
  await clock.settle()

  expect((await ui.find({ type: 'Text', text: /Local change 4/ }))?.text).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Local change 5/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /^\+2 more$/ }))?.text).toBe('+2 more')
  await ui.unmount()
})

test('Dev cycles says so when nothing runs, and its label has no badge', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  stubWorld(on, [], { findPnx: { stdout: NEW_PNX, until: Promise.resolve() }, activity: () => JSON.stringify({ v: 1, online: false, jobs: [], events: [] }) })
  await startPolling(() => $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true }), clock)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect((await ui.find({ key: 'view-dev' }))?.text).toBe('Dev cycles')
  await ui.press({ key: 'view-dev' })
  await clock.settle()
  expect((await ui.find({ type: 'Text', text: NOT_ONLINE }))?.text).toMatch(NOT_ONLINE)
  expect(await ui.find({ type: 'Text', text: /^No dev cycle running/ })).toBeUndefined()
  await ui.unmount()
})

test('a job seen running that then fails: one notice line, a ✕ badge on the Dev cycles label until the view is opened', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  let state = 'running'
  stubWorld(on, [], { findPnx: { stdout: NEW_PNX, until: Promise.resolve() }, activity: () => activityOf(state) })
  await startPolling(() => $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true }), clock)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ key: 'view-dev' }))?.text).toBe('Dev cycles ◐1')
  expect(await ui.find({ type: 'Text', text: /^Dev cycle failed/ })).toBeUndefined()

  state = 'failed'
  await clock.advance(3_000)
  await clock.settle()
  // On another view: the notice line, and the badge says failed (a symbol, not only a colour).
  expect((await ui.find({ type: 'Text', text: /^Dev cycle failed/ }))?.text).toBe('Dev cycle failed: Add retry to the client · no changes')
  expect((await ui.find({ key: 'view-dev' }))?.text).toBe('Dev cycles ✕')

  // Opening the view shows the failed row with its mark and reason and the notice line, once; the badge is gone after leaving it.
  await ui.press({ key: 'view-dev' })
  await clock.settle()
  expect((await ui.find({ type: 'Text', text: /^✕ Add retry/ }))?.text).toBe('✕ Add retry to the client')
  expect((await ui.find({ type: 'Text', text: /^no changes$/ }))?.text).toBe('no changes')
  expect((await ui.find({ type: 'Text', text: /^Dev cycle failed/ }))?.text).toBe('Dev cycle failed: Add retry to the client · no changes')
  await ui.press({ key: 'view-next' })
  await clock.settle()
  expect((await ui.find({ key: 'view-dev' }))?.text).toBe('Dev cycles')
  await ui.unmount()
})

test('anything odd in pnx output is never drawn: junk, a seeded token, an error object', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-11-17T09:30:00Z') })
  let out = '{"error":"unreadable","detail":"C:\\\\secret\\\\path"}'
  stubWorld(on, [], { findPnx: { stdout: NEW_PNX, until: Promise.resolve() }, activity: () => out })
  await startPolling(() => $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true }), clock)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.press({ key: 'view-dev' })
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /secret|unreadable/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: NOT_ONLINE }))?.text).toBeDefined()
  // Only a fixed line: pnx's own text is never shown.
  expect((await ui.find({ type: 'Text', text: /^Log unavailable/ }))?.text).toBe('Log unavailable on this machine')

  out = activityOf('running', { title: 'Bearer abc.def', reason: 'pnx_secretvalue' }).replace('changed src/file3.ts', 'ghp_seededtoken123')
  await clock.advance(3_000)
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /Bearer|ghp_|pnx_secret/ })).toBeUndefined()
  await ui.unmount()
})

test('a configured address that is not built in is offered and picked, not replaced by production', { options: { baseUrl: 'https://portal.other.example' } }, async ($, on) => {
  const clock = mock.clock(on, { now: 0 })
  const sent: Sent[] = []
  stubWorld(on, sent, { signedOut: true })
  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect(await ui.find({ key: 'env-own' })).toBeDefined()
  expect((await ui.find({ key: 'env-own' }))?.text).toMatch(/portal\.other\.example/)
  await ui.unmount()
})

test('the pane opens by itself in a repo of PlatformNEX\'s organisations, once', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-12-21T09:30:00Z') })
  const opened: string[] = []
  stubWorld(on, [], { opened, signedOut: true })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()

  // SCAN's repo is under ivedha-tech: no sign-in or lookup needed.
  expect(opened).toEqual(['pnx-context'])
})

test('the pane stays closed in a repo outside PlatformNEX', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-12-21T09:30:00Z') })
  const opened: string[] = []
  stubWorld(on, [], { opened, signedOut: true, scan: '/w/gateway\thttps://github.com/someone/blog.git\tmain\tabc1234\n', byRepo: { success: true, data: { items: [] } } })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  expect(opened).toEqual([])
})

test('the pane stays closed in a folder with no repo', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-12-21T09:30:00Z') })
  const opened: string[] = []
  stubWorld(on, [], { opened, signedOut: true, scan: '\n' })

  await $.session.start({ cwd: '/w/empty', surface: 'terminal', isInteractive: true })
  await clock.settle()
  expect(opened).toEqual([])
})

test('a repo of another organisation opens the pane once signed in, when PlatformNEX knows it', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-12-21T09:30:00Z') })
  const opened: string[] = []
  // Signed in (the default fake pnx) and BY_REPO's default answer lists the repo's component.
  const sent: Sent[] = []
  mock.store(on, {})
  stubWorld(on, sent, { opened, scan: '/w/gateway\thttps://github.com/other-org/talentnex-api.git\tmain\tabc1234\n' })

  await $.session.start({ cwd: '/w/gateway', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await clock.settle()

  expect(sent.some(r => r.url.includes('/by-repo'))).toBe(true)
  expect(opened).toEqual(['pnx-context'])
  await ui.unmount()
})

test('the pane opens by itself in a folder of repos when one is a PlatformNEX repo, even signed out', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-12-21T09:30:00Z') })
  const opened: string[] = []
  const scan = '/w/blog\thttps://github.com/someone/blog.git\tmain\tabc1\n/w/gateway\thttps://github.com/nx1-org/gateway.git\tmain\tabc2\n'
  stubWorld(on, [], { opened, signedOut: true, scan, cwd: '/w' })

  await $.session.start({ cwd: '/w', surface: 'terminal', isInteractive: true })
  await clock.settle()

  expect(opened).toEqual(['pnx-context'])
})

test('only one folder level down is looked at: a PlatformNEX repo two levels down does not open the pane', { options: OPTIONS }, async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-12-21T09:30:00Z') })
  const opened: string[] = []
  stubWorld(on, [], { opened, signedOut: true, scan: '/w/team/gateway\thttps://github.com/nx1-org/gateway.git\tmain\tabc2\n', cwd: '/w' })

  await $.session.start({ cwd: '/w', surface: 'terminal', isInteractive: true })
  await clock.settle()

  expect(opened).toEqual([])
})
