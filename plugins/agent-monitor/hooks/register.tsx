import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { AgentRow, Ram, RosterEntry, Snapshot } from '../types'

const PANE = 'agent-monitor'
const TITLE = 'Agents · LIVE'
const RECENT_MS = 60_000
const ROSTER_EVERY = 20
const IDLE_SHOWN = 4
const IDLE_SHOWN_ACTIVE = 2
const POLL_MS = 3000
const HISTORY = 16
const SKILLS_KEPT = 8
const SKILLS_SHOWN = 5
const BAR = 12
const BLOCKS = '▁▂▃▄▅▆▇█'
const ENDED = new Set(['completed', 'failed', 'killed'])

const EMPTY: Snapshot = {
  now: 0,
  agents: [],
  roster: [],
  main: { window: 0 },
  ram: { samples: [] },
  skills: [],
}

// Change the tag when Snapshot's fields change: it declines what an earlier
// version stored, which outlives a reload.
const snapshot = atom(
  { plugin: 'agent-monitor', key: 'snapshot' } as const,
  EMPTY,
  { shape: 'snapshot-3' },
)

// Agent files Claude Code can really use, one `tag|path` a line: `c` the installed
// plugins (.../cache/<marketplace>/<plugin>/<version>/agents/<name>.md), `u` the
// user's own (~/.claude/agents), `p` this project's (<cwd>/.claude/agents, $1).
// Nothing is listed that is not on disk: an agent that is not installed is not
// shown, so the list never offers what Claude can't start.
const ROSTER_COMMAND =
  'for f in "$HOME"/.claude/plugins/cache/*/*/*/agents/*.md; do [ -f "$f" ] && echo "c|$f"; done; ' +
  'for f in "$HOME"/.claude/agents/*.md; do [ -f "$f" ] && echo "u|$f"; done; ' +
  'for f in "$1"/.claude/agents/*.md; do [ -f "$f" ] && echo "p|$f"; done; true'

const parseRoster = (stdout: string): RosterEntry[] => {
  const seen = new Set<string>()
  const roster: RosterEntry[] = []

  for (const line of stdout.split('\n')) {
    const [tag, ...rest] = line.trim().split('|')
    const parts = rest.join('|').split('/')
    const at = parts.lastIndexOf('agents')
    const name = parts[at + 1]?.replace(/\.md$/, '')
    const team = tag === 'u' ? 'your agents' : tag === 'p' ? 'this project' : parts[at - 2]
    if (at < 1 || team === undefined || team === '' || name === undefined || name === '') continue
    if (seen.has(`${team}:${name}`)) continue
    seen.add(`${team}:${name}`)
    roster.push({ team, name })
  }

  return roster
}

// One listing for everything RAM and CPU need: the host's pid, the core count, the machine's CPU counters
// (Linux and WSL), every process's parent, resident size and CPU time, then the machine's memory (macOS or Linux).
const RAM_COMMAND =
  'echo "@pid $PPID"; echo "@cores $(getconf _NPROCESSORS_ONLN 2>/dev/null)"; ' +
  'sed -n 1p /proc/stat 2>/dev/null | sed "s/^/@stat /"; ' +
  'ps -axo pid=,ppid=,rss=,time=; echo "@mem"; ' +
  'sysctl -n hw.memsize 2>/dev/null; vm_stat 2>/dev/null; ' +
  'cat /proc/meminfo 2>/dev/null'

/** ps's `time` column ([[dd-]hh:]mm:ss[.cc]) in seconds; undefined when it is not one. */
const cpuSeconds = (text: string | undefined): number | undefined => {
  const hit = /^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$/.exec(text ?? '')
  if (hit === null) return undefined

  return Number(hit[1] ?? 0) * 86400 + Number(hit[2] ?? 0) * 3600 + Number(hit[3]) * 60 + Number(hit[4])
}

type PosixCpu = { at: number; tree: number; all: number; busy: number; total: number }
let lastPosixCpu: PosixCpu | undefined

const parseRam = (stdout: string, at = 0): Omit<Ram, 'samples'> => {
  const lines = stdout.split('\n')
  const split = lines.indexOf('@mem')
  const host = Number(/^@pid (\d+)/.exec(lines[0] ?? '')?.[1])
  const cores = Number(/^@cores (\d+)/m.exec(stdout)?.[1]) || 1
  // Linux and WSL: user nice system idle iowait irq softirq steal, in jiffies.
  const stat = /^@stat cpu\s+(.*)$/m.exec(stdout)?.[1]?.trim().split(/\s+/).map(Number)
  const rss = new Map<number, number>()
  const seconds = new Map<number, number>()
  const children = new Map<number, number[]>()

  for (const line of lines.slice(1, split < 0 ? undefined : split)) {
    if (line.startsWith('@')) continue
    const [pidText, ppidText, kbText, timeText] = line.trim().split(/\s+/)
    const pid = Number(pidText)
    const ppid = Number(ppidText)
    const kb = Number(kbText)
    if (Number.isNaN(pid + ppid + kb) || pidText === undefined || ppidText === undefined || kbText === undefined) continue
    rss.set(pid, kb)
    const cpu = cpuSeconds(timeText)
    if (cpu !== undefined) seconds.set(pid, cpu)
    children.set(ppid, [...(children.get(ppid) ?? []), pid])
  }

  let selfMb: number | undefined
  let treeMb: number | undefined
  let cpuTreePct: number | undefined
  let cpuSystemPct: number | undefined
  if (rss.has(host)) {
    let kb = 0
    let treeSeconds = 0
    const queue = [host]
    const seen = new Set<number>()
    for (let pid = queue.pop(); pid !== undefined; pid = queue.pop()) {
      if (seen.has(pid)) continue
      seen.add(pid)
      kb += rss.get(pid) ?? 0
      treeSeconds += seconds.get(pid) ?? 0
      queue.push(...(children.get(pid) ?? []))
    }
    selfMb = (rss.get(host) ?? 0) / 1024
    treeMb = kb / 1024

    // CPU is a rate, so it needs the sample before. A process that ended between samples takes its time with it,
    // so a dip below zero is read as zero.
    if (seconds.size > 0) {
      let all = 0
      for (const value of seconds.values()) all += value
      const busy = stat === undefined ? 0 : stat.slice(0, 8).reduce((sum, n) => sum + (Number.isNaN(n) ? 0 : n), 0) - (stat[3] ?? 0) - (stat[4] ?? 0)
      const total = stat === undefined ? 0 : stat.slice(0, 8).reduce((sum, n) => sum + (Number.isNaN(n) ? 0 : n), 0)
      if (lastPosixCpu !== undefined && at > lastPosixCpu.at) {
        const wall = ((at - lastPosixCpu.at) / 1000) * cores
        const clamp = (value: number) => Math.min(100, Math.max(0, Math.round(value * 100)))
        cpuTreePct = clamp((treeSeconds - lastPosixCpu.tree) / wall)
        cpuSystemPct = stat !== undefined && total > lastPosixCpu.total ? clamp((busy - lastPosixCpu.busy) / (total - lastPosixCpu.total)) : clamp((all - lastPosixCpu.all) / wall)
      }
      lastPosixCpu = { at, tree: treeSeconds, all, busy, total }
    }
  }

  const mem = split < 0 ? [] : lines.slice(split + 1)
  const field = (name: string) => {
    const hit = mem.find(line => line.startsWith(name))
    const value = hit === undefined ? NaN : parseInt(hit.slice(name.length).replace(/[:\s]/g, ''), 10)

    return Number.isNaN(value) ? undefined : value
  }

  let usedMb: number | undefined
  let totalMb: number | undefined
  const linuxTotal = field('MemTotal')
  const linuxFree = field('MemAvailable')
  const macTotal = mem.find(line => /^\d+$/.test(line.trim()))
  const page = Number(/page size of (\d+) bytes/.exec(mem.join('\n'))?.[1])

  if (linuxTotal !== undefined && linuxFree !== undefined) {
    totalMb = linuxTotal / 1024
    usedMb = (linuxTotal - linuxFree) / 1024
  } else if (macTotal !== undefined && !Number.isNaN(page)) {
    const pages =
      (field('Pages active') ?? 0) +
      (field('Pages wired down') ?? 0) +
      (field('Pages occupied by compressor') ?? 0)
    totalMb = Number(macTotal.trim()) / 1048576
    usedMb = (pages * page) / 1048576
  }

  return { selfMb, treeMb, usedMb, totalMb, cpuTreePct, cpuSystemPct }
}

// Windows has no ps or /proc: one PowerShell run lists the host's pid, the core count, the machine's memory and
// every process (pid, parent, working set in bytes, CPU time in 100 ns, kernel time in 100 ns).
const WIN_COMMAND = [
  "$ErrorActionPreference='SilentlyContinue'",
  '$s=New-CimSession',
  '$me=(Get-CimInstance -CimSession $s Win32_Process -Filter "ProcessId=$PID" -Property ParentProcessId).ParentProcessId',
  '$p=Get-CimInstance -CimSession $s Win32_Process -Property ProcessId,ParentProcessId,WorkingSetSize,KernelModeTime,UserModeTime',
  '$o=Get-CimInstance -CimSession $s Win32_OperatingSystem -Property TotalVisibleMemorySize,FreePhysicalMemory',
  '"@host $me"',
  '"@cores $([Environment]::ProcessorCount)"',
  '"@mem $($o.TotalVisibleMemorySize) $($o.FreePhysicalMemory)"',
  'foreach($x in $p){ "$($x.ProcessId) $($x.ParentProcessId) $([int64]$x.WorkingSetSize) $([int64]($x.KernelModeTime+$x.UserModeTime)) $([int64]$x.KernelModeTime)" }',
].join('; ')

type WinCpu = { at: number; tree: number; idle: number }
let lastCpu: WinCpu | undefined

const parseWindows = (stdout: string, at: number): Omit<Ram, 'samples'> => {
  const host = Number(/^@host (\d+)/m.exec(stdout)?.[1])
  const cores = Number(/^@cores (\d+)/m.exec(stdout)?.[1]) || 1
  const mem = /^@mem (\d+) (\d+)/m.exec(stdout)
  const bytes = new Map<number, number>()
  const cpu = new Map<number, number>()
  const children = new Map<number, number[]>()
  let idle = 0

  for (const line of stdout.split('\n')) {
    if (line.startsWith('@')) continue
    const [pid, ppid, ws, time, kernel] = line.trim().split(/\s+/).map(Number)
    if (pid === undefined || ppid === undefined || ws === undefined || time === undefined || kernel === undefined) continue
    if (Number.isNaN(pid + ppid + ws + time + kernel)) continue
    bytes.set(pid, ws)
    cpu.set(pid, time)
    if (pid === 0) idle = kernel
    children.set(ppid, [...(children.get(ppid) ?? []), pid])
  }

  let selfMb: number | undefined
  let treeMb: number | undefined
  let cpuTreePct: number | undefined
  let cpuSystemPct: number | undefined
  if (bytes.has(host)) {
    let total = 0
    let ticks = 0
    const queue = [host]
    const seen = new Set<number>()
    for (let pid = queue.pop(); pid !== undefined; pid = queue.pop()) {
      if (seen.has(pid)) continue
      seen.add(pid)
      total += bytes.get(pid) ?? 0
      ticks += cpu.get(pid) ?? 0
      queue.push(...(children.get(pid) ?? []))
    }
    selfMb = (bytes.get(host) ?? 0) / 1048576
    treeMb = total / 1048576
    // CPU is a rate: it needs the sample before. The idle process's kernel time is the machine's idle time.
    if (lastCpu !== undefined && at > lastCpu.at) {
      const wall = ((at - lastCpu.at) / 1000) * 1e7 * cores
      cpuTreePct = Math.min(100, Math.max(0, Math.round(((ticks - lastCpu.tree) / wall) * 100)))
      cpuSystemPct = Math.min(100, Math.max(0, Math.round((1 - (idle - lastCpu.idle) / wall) * 100)))
    }
    lastCpu = { at, tree: ticks, idle }
  }

  const totalKb = Number(mem?.[1])
  const freeKb = Number(mem?.[2])
  const hasMem = mem !== null && totalKb > 0 && !Number.isNaN(freeKb)

  return {
    selfMb,
    treeMb,
    usedMb: hasMem ? (totalKb - freeKb) / 1024 : undefined,
    totalMb: hasMem ? totalKb / 1024 : undefined,
    cpuTreePct,
    cpuSystemPct,
  }
}

const percentOf = (part: number | undefined, whole: number | undefined) =>
  part === undefined || whole === undefined || whole <= 0
    ? undefined
    : Math.min(100, Math.round((part / whole) * 100))

// The tools each subagent is inside right now (agent id -> call id -> tool), from tool.call. A call that waits for the
// person's permission is inside it too: Claude Code gives no separate signal for that wait, so it is not told apart.
const inTools = new Map<string, Map<string, string>>()

// This many equal readings (about 5 s apart) with no tool under way is the one thing said about a quiet agent.
const QUIET_READINGS = 6

let isBusy = false
let ticks = 0
let isWindows: boolean | undefined

// PowerShell takes about a second, so Windows is read every other tick.
const WIN_EVERY = 2

/**
 * The one thing known about why a running agent is not progressing, or nothing: Claude Code's own `waiting` or `paused`,
 * the tool it is inside, or that no token has moved for a while. It never guesses a cause.
 */
const tagOf = (agent: { id: string; status: string; taskStatus: string; tokenSamples: number[] }): string | undefined => {
  if (ENDED.has(agent.status)) return undefined
  if (agent.status === 'waiting') return 'waiting (held by Claude Code)'
  if (agent.taskStatus === 'paused') return 'paused'
  const tools = [...new Set(inTools.get(agent.id)?.values() ?? [])]
  if (tools.length > 0) return `in ${tools.join(', ')}`
  const last = agent.tokenSamples.slice(-QUIET_READINGS)

  return last.length >= QUIET_READINGS && last.every(n => n === last[0]) ? 'no activity for a while' : undefined
}

const refresh = async ($: EngineInterface) => {
  if (isBusy) return
  isBusy = true
  try {
    isWindows ??= await $.session.info().then(info => info.platform === 'windows', () => false)
    const tick = ticks++
    const wantsRoster = tick % ROSTER_EVERY === 0
    const wantsRam = !isWindows || tick % WIN_EVERY === 0
    const cwd = wantsRoster ? await $.session.cwd().catch(() => '') : ''
    const [now, list, usage, ran, scan] = await Promise.all([
      $.clock.now(),
      $.agent.list(),
      $.session.usage(),
      !wantsRam
        ? undefined
        : isWindows
          ? $.process.run(['powershell', '-NoProfile', '-NonInteractive', '-Command', WIN_COMMAND], { timeoutMs: 8000 }).catch(() => undefined)
          : $.process.run(['sh', '-c', RAM_COMMAND], { timeoutMs: 5000 }).catch(() => undefined),
      wantsRoster
        ? $.process.run(['sh', '-c', ROSTER_COMMAND, 'roster', cwd], { timeoutMs: 5000 }).catch(() => undefined)
        : undefined,
    ])
    const measured = ran === undefined || ran.exitCode !== 0 ? undefined : isWindows ? parseWindows(ran.stdout, now) : parseRam(ran.stdout, now)
    const scanned = scan === undefined || scan.exitCode !== 0 ? undefined : parseRoster(scan.stdout)
    const next = await update($, snapshot, before => {
      const earlier = new Map(before.agents.map(one => [one.id, one]))
      const agents: AgentRow[] = list.map(agent => ({
        id: agent.id,
        type: agent.type,
        description: agent.description,
        label: agent.label,
        status: agent.status,
        startTime: agent.startTime,
        endedAt: ENDED.has(agent.status) ? (earlier.get(agent.id)?.endedAt ?? now) : undefined,
        tokenCount: agent.tokenCount,
        window: agent.contextWindowSize,
        samples: agent.tokenSamples.slice(-HISTORY),
        tag: tagOf(agent),
      }))
      const used = percentOf(measured?.usedMb, measured?.totalMb)
      const ram: Ram =
        measured === undefined
          ? before.ram
          : {
              ...measured,
              samples: used === undefined ? before.ram.samples : [...before.ram.samples, used].slice(-HISTORY),
            }

      // What is on disk now, even when that is nothing: a stale or made-up list would offer agents Claude can't start.
      const roster = scanned ?? before.roster

      return {
        now,
        agents,
        roster,
        main: { tokens: usage.context.tokens, window: usage.context.window },
        ram,
        skills: before.skills,
      }
    })

    const running = next.agents.filter(one => !ENDED.has(one.status)).length
    const used = percentOf(next.ram.usedMb, next.ram.totalMb)
    const parts = [
      running > 0 ? `${running} agent${running === 1 ? '' : 's'} running` : undefined,
      used !== undefined && (running > 0 || used >= 85) ? `RAM ${used}%` : undefined,
    ].filter(part => part !== undefined)
    $.ui.status(parts.length === 0 ? undefined : parts.join(' · '))
  } finally {
    isBusy = false
  }
}

const tone = (percent: number) => (percent >= 85 ? 'error' : percent >= 60 ? 'warning' : 'success')

const bar = (percent: number) => {
  const full = Math.round((percent / 100) * BAR)

  return '█'.repeat(full) + '░'.repeat(BAR - full)
}

const spark = (samples: number[], top?: number) => {
  const max = Math.max(1, top ?? Math.max(...samples))

  return samples.map(value => BLOCKS[Math.min(7, Math.max(0, Math.floor((value / max) * 8)))]).join('')
}

const tokens = (count: number) =>
  count >= 1_000_000 ? `${(count / 1_000_000).toFixed(1)}M` : count >= 1000 ? `${Math.round(count / 1000)}k` : `${count}`

const elapsed = (ms: number) => {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(seconds / 60)
  const two = (n: number) => String(n).padStart(2, '0')

  return minutes >= 60
    ? `${Math.floor(minutes / 60)}h${two(minutes % 60)}m`
    : `${minutes}m${two(seconds % 60)}`
}

const gb = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`)

const fit = (text: string, width: number) =>
  text.length <= width ? text.padEnd(width) : `${text.slice(0, Math.max(0, width - 1))}…`

const glyph = (status: string) =>
  status === 'completed' ? '✓' : status === 'failed' || status === 'killed' ? '✗' : status === 'running' ? '●' : '○'

const glyphTone = (status: string) =>
  status === 'completed' ? 'success' : status === 'failed' || status === 'killed' ? 'error' : status === 'running' ? 'success' : 'inactive'

type Line = { name: string; state: 'active' | 'ok' | 'failed' | 'idle'; agent?: AgentRow }
type Team = { name: string; total: number; active: number; lines: Line[] }

// Active while running; for RECENT_MS after it ends, ok or failed; then nothing.
const stateOf = (agent: AgentRow, now: number): Line['state'] | undefined => {
  if (!ENDED.has(agent.status)) return 'active'
  if (now - (agent.endedAt ?? now) > RECENT_MS) return undefined

  return agent.status === 'completed' ? 'ok' : 'failed'
}

const isType = (agent: AgentRow, entry: RosterEntry) =>
  agent.type === `${entry.team}:${entry.name}` || agent.type === entry.name

// Every agent the marketplace defines, by plugin, with what is running now.
// Agents spawned from outside the roster (Explore, general-purpose) go under
// "built-in" while they run, so nothing the session started goes missing.
const buildTeams = (snap: Snapshot): Team[] => {
  const byTeam = new Map<string, RosterEntry[]>()
  for (const entry of snap.roster) byTeam.set(entry.team, [...(byTeam.get(entry.team) ?? []), entry])

  const claimed = new Set<string>()
  const live = (agent: AgentRow, name: string): Line | undefined => {
    const state = stateOf(agent, snap.now)

    return state === undefined ? undefined : { name, state, agent }
  }
  const teams: Team[] = []

  for (const [name, entries] of byTeam) {
    const lines: Line[] = []
    for (const entry of [...entries].sort((a, b) => a.name.localeCompare(b.name))) {
      const mine = snap.agents.filter(agent => isType(agent, entry))
      mine.forEach(agent => claimed.add(agent.id))
      const shown = mine.map(agent => live(agent, entry.name)).filter(line => line !== undefined)
      const running = shown.filter(line => line.state === 'active')
      const latest = shown.filter(line => line.state !== 'active').sort(
        (a, b) => (b.agent?.endedAt ?? 0) - (a.agent?.endedAt ?? 0),
      )[0]

      if (running.length > 0) lines.push(...running)
      else if (latest !== undefined) lines.push(latest)
      else lines.push({ name: entry.name, state: 'idle' })
    }
    teams.push({
      name,
      total: entries.length,
      active: lines.filter(line => line.state === 'active').length,
      lines,
    })
  }

  const others = snap.agents
    .filter(agent => !claimed.has(agent.id))
    .map(agent => live(agent, agent.type))
    .filter(line => line !== undefined)
  if (others.length > 0) {
    teams.push({
      name: 'built-in',
      total: others.length,
      active: others.filter(line => line.state === 'active').length,
      lines: others,
    })
  }

  const rank = (line: Line) => (line.state === 'idle' ? 1 : 0)
  for (const team of teams) team.lines.sort((a, b) => rank(a) - rank(b))

  return teams.sort((a, b) => Number(b.active > 0) - Number(a.active > 0) || a.name.localeCompare(b.name))
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'agent-monitor',
      description: 'Show agent progress, context use and RAM in a pane',
    })
    void $.ui.open({ id: PANE, title: TITLE })
    void refresh($).catch(() => undefined)
    $.clock.every(POLL_MS, () => void refresh($).catch(() => undefined))

    return next(e)
  })

  // Which tool each subagent is inside, for the tag next to it.
  on('tool.call', async ($, e, next) => {
    const agent = e.agentId
    const call = e.tool_use_id
    if (agent === undefined || call === undefined) return next(e)
    inTools.set(agent, (inTools.get(agent) ?? new Map()).set(call, e.tool))
    try {
      return await next(e)
    } finally {
      const mine = inTools.get(agent)
      mine?.delete(call)
      if (mine?.size === 0) inTools.delete(agent)
    }
  })

  // Every skill the engine expands (a /command, the Skill tool, a preload), newest first, so the pane shows which ones fire.
  on('skill.prompt', async ($, e, next) => {
    const result = await next(e)
    const at = await $.clock.now()
    await update($, snapshot, before => ({
      ...before,
      skills: [{ name: e.skill, at }, ...before.skills].slice(0, SKILLS_KEPT),
    })).catch(() => undefined)

    return result
  })

  on('command.run', { command: 'agent-monitor' }, async $ => {
    await refresh($)
    await $.ui.open({ id: PANE, title: TITLE })

    return { text: 'Agent monitor pane opened.' }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const snap = await read($, snapshot)
    const clockNow = await $.clock.now().catch(() => snap.now)
    const columns = Math.max(24, e.props.bodyColumns ?? 40)
    const teams = buildTeams(snap)
    const activeCount = teams.reduce((sum, team) => sum + team.active, 0)
    const totalCount = teams.reduce((sum, team) => sum + team.total, 0)
    const count = (test: (status: string) => boolean) => snap.agents.filter(one => test(one.status)).length
    const mainPercent = percentOf(snap.main.tokens, snap.main.window)
    const ramPercent = percentOf(snap.ram.usedMb, snap.ram.totalMb)

    const meter = (percent: number | undefined, used: number, of: number | undefined) =>
      percent === undefined ? (
        <Text dimColor>{tokens(used)} tokens</Text>
      ) : (
        <Box flexDirection="row">
          <Text color={tone(percent)}>{bar(percent)}</Text>
          <Text>
            {' '}
            {String(percent).padStart(3)}% {tokens(used)}/{tokens(of ?? 0)}
          </Text>
        </Box>
      )

    return (
      <Box flexDirection="column">
        <Box flexDirection="row">
          {activeCount > 0 ? (
            <Text color="success" bold>
              {activeCount}/{totalCount} active
            </Text>
          ) : (
            <Text dimColor>
              {activeCount}/{totalCount} active
            </Text>
          )}
          <Text dimColor>
            {' '}
            · {count(s => s === 'completed')} done · {count(s => s === 'failed' || s === 'killed')} failed
          </Text>
        </Box>
        <Box flexDirection="row">
          <Text dimColor>{'main ctx '}</Text>
          {meter(mainPercent, snap.main.tokens ?? 0, snap.main.window)}
        </Box>
        {snap.ram.treeMb !== undefined && (
          <Text>
            RAM  claude {gb(snap.ram.selfMb ?? 0)} (with children {gb(snap.ram.treeMb)})
          </Text>
        )}
        {ramPercent !== undefined && (
          <Box flexDirection="row">
            <Text>
              {snap.ram.treeMb === undefined ? 'RAM  ' : '     '}system {((snap.ram.usedMb ?? 0) / 1024).toFixed(1)} /{' '}
              {Math.round((snap.ram.totalMb ?? 0) / 1024)} GB{' '}
            </Text>
            <Text color={tone(ramPercent)}>
              {ramPercent}% {spark(snap.ram.samples, 100)}
            </Text>
          </Box>
        )}
        {ramPercent === undefined && snap.ram.treeMb === undefined && <Text dimColor>RAM  not measured yet</Text>}
        {(snap.ram.cpuTreePct !== undefined || snap.ram.cpuSystemPct !== undefined) && (
          <Text>
            CPU  claude {snap.ram.cpuTreePct ?? '?'}% · system {snap.ram.cpuSystemPct ?? '?'}%
          </Text>
        )}
        <Text> </Text>
        <Text bold>Skills</Text>
        {snap.skills.length === 0 ? (
          <Text dimColor>{'  none used yet'}</Text>
        ) : (
          snap.skills.slice(0, SKILLS_SHOWN).map(one => (
            <Text dimColor>{fit(`  /${one.name} · ${elapsed(clockNow - one.at)} ago`, columns)}</Text>
          ))
        )}
        <Text> </Text>
        {teams.map(team => {
          const tally = `${team.active}/${team.total}`
          const hasAction = team.lines.some(line => line.state !== 'idle')
          const acted = team.lines.filter(line => line.state !== 'idle')
          const idle = team.lines.filter(line => line.state === 'idle')
          const cap = hasAction ? IDLE_SHOWN_ACTIVE : IDLE_SHOWN

          return (
            <Box flexDirection="column">
              <Box flexDirection="row">
                <Text bold>{fit(team.name, columns - tally.length - 1)}</Text>
                {team.active > 0 ? (
                  <Text color="success"> {tally}</Text>
                ) : (
                  <Text dimColor> {tally}</Text>
                )}
              </Box>
              {acted.map(line => {
                const one = line.agent
                if (one === undefined) return null
                const time = elapsed((one.endedAt ?? snap.now) - one.startTime)
                const used = one.tokenCount > 0 ? ` · ${tokens(one.tokenCount)}` : ''
                const label = fit(line.name, columns - 5 - time.length - (line.state === 'active' ? 0 : used.length))

                if (line.state !== 'active') {
                  return (
                    <Box flexDirection="column">
                      <Box flexDirection="row">
                        <Text color={glyphTone(one.status)}>{'  '}{glyph(one.status)} </Text>
                        <Text color={glyphTone(one.status)}>{label}</Text>
                        <Text dimColor> {time}{used}</Text>
                      </Box>
                      {one.description !== '' && <Text dimColor>{fit(`      ${one.description}`, columns)}</Text>}
                    </Box>
                  )
                }

                const percent = percentOf(one.tokenCount, one.window)
                const trend = spark(one.samples)

                return (
                  <Box flexDirection="column">
                    <Box flexDirection="row">
                      <Text color="success" bold>{'  '}● {label}</Text>
                      <Text dimColor> {time}</Text>
                    </Box>
                    {one.description !== '' && <Text dimColor>{fit(`      ${one.description}`, columns)}</Text>}
                    <Box flexDirection="row">
                      <Text dimColor>{'      ctx '}</Text>
                      {one.tokenCount === 0 ? <Text dimColor>waiting for the first reading</Text> : meter(percent, one.tokenCount, one.window)}
                    </Box>
                    {(trend !== '' || one.tag !== undefined) && (
                      <Box flexDirection="row">
                        <Text dimColor>{`      ${trend}`}</Text>
                        {one.tag !== undefined && <Text color="warning">{`  ${one.tag}`}</Text>}
                      </Box>
                    )}
                  </Box>
                )
              })}
              {idle.slice(0, cap).map(line => (
                <Text dimColor>{fit(`  ○ ${line.name}`, columns)}</Text>
              ))}
              {idle.length > cap && <Text dimColor>{`  … ${idle.length - cap} more`}</Text>}
              <Text> </Text>
            </Box>
          )
        })}
      </Box>
    )
  })

  // One row above the prompt while an agent is running; none otherwise.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const snap = await read($, snapshot)
    const names = [
      ...new Set(
        snap.agents
          .filter(one => !ENDED.has(one.status))
          .map(one => one.type.slice(one.type.lastIndexOf(':') + 1)),
      ),
    ]
    const running = snap.agents.filter(one => !ENDED.has(one.status)).length
    if (running === 0) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const more = names.length > 3 ? ` +${names.length - 3}` : ''

    return (
      <Box flexDirection="row">
        <Text color="success">
          ● {running} agent{running === 1 ? '' : 's'} active{' '}
        </Text>
        <Text dimColor>
          {names.slice(0, 3).join(' · ')}
          {more}
        </Text>
      </Box>
    )
  })
}
