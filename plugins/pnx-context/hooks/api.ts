// The only place that talks to PlatformNEX. It sends the sign-in token to one host (the signed-in base)
// and never puts a URL, a token or a response body into an error.
import type { EngineInterface } from 'claude-code'

import { cap, unwrap } from './lib'
import { SIGNED_OUT, TOKEN_FAILURE_TEXT, isTokenFresh, parseTokenOutput, tokenArgv } from './signin'

/** A sign-in's token state: the short-lived access token pnx last gave (memory only) and the `pnx token` run in flight. */
export type SigninTokens = { cached?: { value: string; expiresAt: number }; inflight?: Promise<string>; onSignedOut: () => void }

/** The connection in use: a sign-in whose tokens come from pnx. */
export type SigninCfg = { base: string; cli: string; tokens: SigninTokens }
export type Cfg = SigninCfg

/** A failure that is safe to show: a short reason, nothing from the request or the response. */
export class ApiFailure extends Error {
  constructor(
    readonly reason: string,
    readonly status?: number,
  ) {
    super(reason)
  }
}

const AGENT = 'pnx-context-mod/0.1.0'
const TIMEOUT_MS = 12_000
const MAX_BODY = 2_000_000

const reasonFor = (status: number): string =>
  status === 401 ? SIGNED_OUT : status === 403 ? 'no permission' : status === 404 ? 'not found' : status === 429 ? 'too many requests, try again soon' : `PlatformNEX error (${status})`

type Reply = { status: number; ok: boolean; text: string }

async function send($: EngineInterface, cfg: Cfg, method: string, path: string, headers: Record<string, string>, body?: unknown): Promise<Reply> {
  const request = $.http.fetch(`${cfg.base}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      'User-Agent': AGENT,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const timeout = $.clock.sleep(TIMEOUT_MS).then(() => {
    throw new ApiFailure('no answer in time')
  })
  // If the request wins the race, the timer's rejection must not surface later as an unhandled one.
  timeout.catch(() => undefined)
  let reply: Awaited<typeof request>
  try {
    reply = await Promise.race([request, timeout])
  } catch (error) {
    throw error instanceof ApiFailure ? error : new ApiFailure("can't reach PlatformNEX (check your internet or VPN)")
  }
  if (reply.text.length > MAX_BODY) throw new ApiFailure('answer too large')

  return { status: reply.status, ok: reply.ok, text: reply.text }
}

// pnx may wait up to 45 s for its refresh lock and 20 s for the renewal itself; killing it sooner could lose a renewed
// token it had not yet saved (the server then sees the old one used again and ends the session).
const TOKEN_TIMEOUT_MS = 90_000

/** One `pnx token` run. (Functions that take `$` are declared at the top of the file: the engine follows `$` only there.) */
async function askSigninToken($: EngineInterface, cfg: SigninCfg): Promise<string> {
  const ran = await $.process.run(tokenArgv(cfg.cli, cfg.base), { timeoutMs: TOKEN_TIMEOUT_MS }).catch(() => undefined)
  if (ran === undefined) throw new ApiFailure('pnx could not run')
  // pnx prints JSON even when it fails (exit 2 when signed out), so the answer is read whatever the exit code.
  const answer = parseTokenOutput(ran.stdout)
  if (!answer.ok && answer.reason === 'signed_out') {
    cfg.tokens.cached = undefined
    cfg.tokens.onSignedOut()
  }
  if (!answer.ok) throw new ApiFailure(TOKEN_FAILURE_TEXT[answer.reason], answer.reason === 'signed_out' ? 401 : undefined)
  cfg.tokens.cached = { value: answer.accessToken, expiresAt: answer.expiresAt }

  return answer.accessToken
}

/** The access token for a sign-in: the cached one while fresh, else one `pnx token` run that calls made together share. */
export async function signinToken($: EngineInterface, cfg: SigninCfg): Promise<string> {
  const tokens = cfg.tokens
  if (isTokenFresh(tokens.cached, await $.clock.now()) && tokens.cached !== undefined) return tokens.cached.value
  tokens.inflight ??= askSigninToken($, cfg).finally(() => {
    tokens.inflight = undefined
  })

  return tokens.inflight
}

/** Gets a token for the sign-in (or reuses the one held): throws ApiFailure when there is none. */
export async function signIn($: EngineInterface, cfg: Cfg): Promise<void> {
  await signinToken($, cfg)
}

/** Drops the token held for this connection, so the next call asks for a fresh one. */
const forgetFor = (cfg: Cfg): void => {
  cfg.tokens.cached = undefined
}

/** One authenticated call; a 401 gets one fresh token and one retry. Returns the parsed envelope data. */
export async function call($: EngineInterface, cfg: Cfg, method: 'GET' | 'POST', path: string, body?: unknown): Promise<{ status: number; data: unknown }> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const reply = await send($, cfg, method, path, { Authorization: `Bearer ${await signinToken($, cfg)}` }, body)
    if (reply.status === 401 && attempt === 0) {
      forgetFor(cfg)
      continue
    }
    if (!reply.ok) {
      const message = ((): string | undefined => {
        try {
          const parsed = JSON.parse(reply.text) as { error?: { message?: unknown } }

          return typeof parsed.error?.message === 'string' ? cap(parsed.error.message, 120) : undefined
        } catch {
          return undefined
        }
      })()
      throw new ApiFailure(message ?? reasonFor(reply.status), reply.status)
    }

    return { status: reply.status, data: unwrap(reply.text) }
  }

  throw new ApiFailure(reasonFor(401), 401)
}

/** An MCP Streamable HTTP reply is JSON, or one server-sent event whose `data:` line is the JSON. */
const mcpBody = (text: string): unknown => {
  const trimmed = text.trim()
  const line = trimmed.startsWith('{') ? trimmed : trimmed.split('\n').reverse().find(l => l.startsWith('data:'))?.slice(5).trim()
  try {
    return line === undefined ? undefined : JSON.parse(line)
  } catch {
    return undefined
  }
}

/**
 * One read-only tool call through the gateway's MCP proxy, as the person (their sign-in token).
 * Returns the tool's answer text. The proxy only offers read-only tools; this never calls anything else.
 */
export async function mcpCall($: EngineInterface, cfg: Cfg, name: string, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> {
  const body = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const reply = await send($, cfg, 'POST', '/api/catalog/mcp-proxy', { Authorization: `Bearer ${await signinToken($, cfg)}`, Accept: 'application/json, text/event-stream' }, body)
    if (reply.status === 401 && attempt === 0) {
      forgetFor(cfg)
      continue
    }
    if (!reply.ok) throw new ApiFailure(reasonFor(reply.status), reply.status)
    const parsed = mcpBody(reply.text) as { result?: { content?: { type?: string; text?: string }[]; isError?: boolean }; error?: { message?: unknown } } | undefined
    if (parsed === undefined) throw new ApiFailure('unexpected answer from PlatformNEX')
    if (parsed.error !== undefined) throw new ApiFailure(typeof parsed.error.message === 'string' ? cap(parsed.error.message, 120) : 'the tool was refused')
    const text = (parsed.result?.content ?? []).map(c => (c.type === 'text' && typeof c.text === 'string' ? c.text : '')).join('')

    return { text, isError: parsed.result?.isError === true }
  }
  throw new ApiFailure(reasonFor(401), 401)
}

export function byRepo($: EngineInterface, cfg: Cfg, repoUrl: string) {
  return call($, cfg, 'GET', `/api/catalog/catalog/entities/by-repo?repoUrl=${encodeURIComponent(repoUrl)}`)
}

export function systemHealth($: EngineInterface, cfg: Cfg, namespaceAndName: string) {
  return call($, cfg, 'GET', `/api/catalog/systems/${namespaceAndName.split('/').map(encodeURIComponent).join('/')}/health?historyDays=14`)
}

/** Cached read-only snapshots, many in one request. Never the refresh route: that one re-runs billed jobs. */
export function snapshots($: EngineInterface, cfg: Cfg, keys: { domain: string; resourceType: string; resourceKey: string }[]) {
  return call($, cfg, 'POST', '/api/aggregator/dashboard/batch', { keys })
}

/** The latest release sessions of a component, open and finished, newest first. */
export function recentReleases($: EngineInterface, cfg: Cfg, entityRef: string) {
  return call($, cfg, 'GET', `/api/catalog/releases?entityRef=${encodeURIComponent(entityRef)}&limit=30`)
}

/** One release session with its phases. */
export function releaseDetail($: EngineInterface, cfg: Cfg, id: string) {
  return call($, cfg, 'GET', `/api/catalog/releases/${encodeURIComponent(id)}`)
}

/** Opens a DRAFT release session. This is the only write the mod makes; it never calls deploy. */
export function createDraftRelease($: EngineInterface, cfg: Cfg, body: { entityRef: string; environmentId: number; targetKind: 'branch'; targetRef: string }) {
  return call($, cfg, 'POST', '/api/catalog/releases', body)
}

/** One line of `/pnx-context check`: ok is undefined for a step skipped. */
export type CheckStep = { label: string; ok: boolean | undefined; detail: string; fix?: string }

/** Gets a sign-in token and asks the lookup route one harmless question. Reasons only; nothing from the token or answer. */
export async function checkAccess($: EngineInterface, cfg: Cfg): Promise<CheckStep[]> {
  forgetFor(cfg)
  const steps: CheckStep[] = []
  const label = 'sign-in works'
  try {
    await signinToken($, cfg)
    steps.push({ label, ok: true, detail: 'signed in' })
  } catch (error) {
    steps.push({
      label,
      ok: false,
      detail: error instanceof ApiFailure ? error.reason : 'could not check',
      fix: 'sign in again (⚙ change)',
    })
    steps.push({ label: 'lookup route', ok: undefined, detail: 'skipped until the sign-in works' })

    return steps
  }
  try {
    await byRepo($, cfg, 'https://github.com/owner/name')
    steps.push({ label: 'lookup route', ok: true, detail: 'answers' })
  } catch (error) {
    const missing = error instanceof ApiFailure && error.status === 404
    steps.push({
      label: 'lookup route',
      ok: false,
      detail: missing ? "this PlatformNEX can't look up repos yet" : error instanceof ApiFailure ? error.reason : 'could not check',
      fix: missing ? 'ask the PlatformNEX team, or switch environment (⚙)' : undefined,
    })
  }

  return steps
}
