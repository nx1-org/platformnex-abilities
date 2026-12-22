import { expect, mock, test } from 'claude-code/testing'

const PANE = {
  plugin: 'agent-monitor',
  component: 'Pane',
  requestId: 'agent-monitor',
  props: {
    title: 'Agents',
    isFocused: false,
    bodyColumns: 44,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const AGENT = {
  description: 'find auth callers',
  kind: 'local_agent',
  cwd: '/',
  hasRow: true,
} as const

// macOS output, made up: host pid 100 (1 GB) with one child (512 MB), on a
// 16 GB machine with 8 GB in use (page size 16384).
const PS = [
  '@pid 100',
  '    1     0   2048',
  '  100     1 1048576',
  '  101   100  524288',
  '  999     1  999999',
  '@mem',
  '17179869184',
  'Mach Virtual Memory Statistics: (page size of 16384 bytes)',
  'Pages free:                                 1000.',
  'Pages active:                             262144.',
  'Pages wired down:                         131072.',
  'Pages occupied by compressor:             131072.',
  '',
].join('\n')

// What is on disk: four agents of one installed plugin and one of the person's own.
const ROSTER = [
  'c|/h/.claude/plugins/cache/platformnex-abilities/harness-core/1.0.0/agents/code-reviewer.md',
  'c|/h/.claude/plugins/cache/platformnex-abilities/harness-core/1.0.0/agents/security-auditor.md',
  'c|/h/.claude/plugins/cache/platformnex-abilities/harness-core/1.0.0/agents/test-engineer.md',
  'c|/h/.claude/plugins/cache/platformnex-abilities/harness-core/1.0.0/agents/web-performance-auditor.md',
  'u|/h/.claude/agents/mine.md',
  '',
].join('\n')

test('the pane shows agents, context use and RAM, on every surface', async ($, on) => {
  const clock = mock.clock(on, { now: 200_000 })

  on('command.register', () => ({ value: { command: 'agent-monitor' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({
    value: [
      {
        ...AGENT,
        id: 'a1',
        type: 'Explore',
        status: 'running',
        taskStatus: 'running',
        label: 'Reading gateway/auth.ts',
        startTime: 98_000,
        contextWindowSize: 200_000,
        tokenCount: 124_000,
        tokenSamples: [10_000, 60_000, 124_000],
      },
      {
        ...AGENT,
        id: 'a2',
        type: 'general-purpose',
        description: 'run unit tests',
        status: 'completed',
        taskStatus: 'completed',
        label: 'run unit tests',
        startTime: 50_000,
        tokenCount: 900,
        tokenSamples: [],
      },
    ],
  }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { tokens: 54_000, window: 200_000, percent: 27 }, rateLimits: [] },
  }))
  on('process.run', (_, e) => ({
    value: { exitCode: 0, stdout: e.argv.includes('roster') ? ROSTER : PS, stderr: '', isStdoutTruncated: false, isStderrTruncated: false },
  }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const has = async (text: RegExp) => (await ui.find({ type: 'Text', text }))?.text

    // 5 agents on disk (4 of one plugin, 1 of the person's own), plus the 2 built-in types spawned.
    expect(await has(/active/)).toBe('1/7 active')
    expect(await has(/done/)).toMatch(/1 done · 0 failed/)
    expect(await has(/Explore/)).toMatch(/● Explore/)
    // 200 000 - 98 000 ms since it started.
    expect(await has(/1m42/)).toBe(' 1m42')
    expect(await has(/124k/)).toMatch(/62% 124k\/200k/)
    // The task line is the description the agent was launched with, not a model's progress text.
    expect(await has(/find auth callers/)).toMatch(/find auth callers/)
    expect(await has(/▁▄█/)).toMatch(/▁▄█/)
    expect(await has(/Reading/)).toBeUndefined()
    // Finished a moment ago: shown as done, not as a row of its own forever.
    expect(await has(/general-purpose/)).toMatch(/general-purpose/)
    // Idle agents of the repo are listed, grouped by plugin.
    expect(await has(/○ code-reviewer/)).toMatch(/○ code-reviewer/)
    expect(await has(/0\/4/)).toMatch(/0\/4/)
    expect(await has(/27%/)).toMatch(/27% 54k\/200k/)
    expect(await has(/claude/)).toMatch(/claude 1\.0 GB \(with children 1\.5 GB\)/)
    expect(await has(/system/)).toMatch(/system 8\.0 \/ 16 GB/)
    await ui.unmount()
  }
})

test('an agent that is not installed is never listed, and RAM is not measured with nothing read', async ($, on) => {
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  // No hard-coded list: nothing on disk, nothing shown.
  expect((await ui.find({ type: 'Text', text: /active/ }))?.text).toBe('0/0 active')
  expect(await ui.find({ type: 'Text', text: /code-reviewer|code-developer/ })).toBeUndefined()
  expect((await ui.find({ type: 'Text', text: /RAM/ }))?.text).toBe('RAM  not measured yet')
  await ui.unmount()
})

test('a snapshot an earlier version stored is declined', async ($, on) => {
  on('state.get', () => ({ value: { value: { agents: 'old' }, version: 1 } }))

  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  expect((await ui.find({ type: 'Text', text: /active/ }))?.text).toBe('0/0 active')
  await ui.unmount()
})

// Windows output, made up: host pid 100 (1 GB) with one child (512 MB), 4 cores, a 16 GB machine with 8 GB free.
// The idle process (pid 0) and the host tree each have the CPU time a second sample later adds to.
const win = (idle: number, host: number, child: number) =>
  ['@host 100', '@cores 4', '@mem 16777216 8388608', `0 0 8192 ${idle} ${idle}`, `100 1 1073741824 ${host} 1`, `101 100 536870912 ${child} 1`, '999 1 99999999 5 1', ''].join('\n')

test('on Windows RAM and CPU are read with PowerShell, CPU from two samples', async ($, on) => {
  const clock = mock.clock(on, { now: 200_000 })
  let samples = 0

  on('command.register', () => ({ value: { command: 'agent-monitor' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.info', () => ({ value: { platform: 'windows' } }))
  on('session.cwd', () => ({ value: 'C:/w' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1000, window: 200_000, percent: 1 }, rateLimits: [] } }))
  on('process.run', (_, e) => {
    const out = (stdout: string) => ({ value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } })
    if (e.argv[0] !== 'powershell') return out('')
    // 6 s later on 4 cores (2.4e8 ticks): idle grew 1.8e8 (25% busy), the tree 2.4e7 (10%).
    return out(samples++ === 0 ? win(4_000_000_000, 1_000_000_000, 500_000_000) : win(4_180_000_000, 1_012_000_000, 512_000_000))
  })

  await $.session.start({ cwd: 'C:/w', surface: 'terminal', isInteractive: true })
  await clock.settle()
  await clock.advance(6000)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const has = async (text: RegExp) => (await ui.find({ type: 'Text', text }))?.text

  expect(await has(/claude/)).toMatch(/claude 1\.0 GB \(with children 1\.5 GB\)/)
  expect(await has(/system/)).toMatch(/system 8\.0 \/ 16 GB/)
  expect(await has(/CPU/)).toMatch(/CPU {2}claude 10% · system 25%/)
  await ui.unmount()
})

test('the skills that fire are listed, newest first', async ($, on) => {
  const clock = mock.clock(on, { now: 200_000 })

  on('command.register', () => ({ value: { command: 'agent-monitor' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 0, window: 200_000, percent: 0 }, rateLimits: [] } }))
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('skill.prompt', (_, e) => ({ text: e.text }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /none used yet/ }))?.text).toBeDefined()

  await $.skill.prompt({ skill: 'commit', text: 'a', frontmatter: {} })
  await clock.advance(5000)
  await $.skill.prompt({ skill: 'frontend-design', text: 'b', frontmatter: {} })
  await clock.settle()

  expect((await ui.find({ type: 'Text', text: /\/frontend-design/ }))?.text).toMatch(/\/frontend-design · 0m00 ago/)
  expect((await ui.find({ type: 'Text', text: /\/commit/ }))?.text).toMatch(/\/commit · 0m05 ago/)
  await ui.unmount()
})

// Linux output, made up: host pid 100 (1 GB, 10 s of CPU) with one child (512 MB, 5 s), 4 cores, 8 GB of 16 GB in use.
// /proc/stat's first line is user nice system idle iowait irq softirq steal, in jiffies.
const linux = (host: string, child: string, other: string, stat: string) =>
  ['@pid 100', '@cores 4', `@stat cpu  ${stat}`, `    1     0   2048 00:00:01`, `  100     1 1048576 ${host}`, `  101   100  524288 ${child}`, `  999     1  999999 ${other}`, '@mem', 'MemTotal:       16777216 kB', 'MemAvailable:    8388608 kB', ''].join('\n')

test('on Linux and WSL RAM and CPU come from ps and /proc, CPU from two samples', async ($, on) => {
  const clock = mock.clock(on, { now: 200_000 })
  let samples = 0

  on('command.register', () => ({ value: { command: 'agent-monitor' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.info', () => ({ value: { platform: 'wsl' } }))
  on('session.cwd', () => ({ value: '/w' }))
  on('agent.list', () => ({ value: [] }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 1000, window: 200_000, percent: 1 }, rateLimits: [] } }))
  on('process.run', (_, e) => {
    const out = (stdout: string) => ({ value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } })
    if (e.argv.includes('roster')) return out('')
    // 3 s later on 4 cores (12 core-seconds): the tree used 1.2 s (10%); the machine's counters moved 1000 jiffies, 250 busy (25%).
    return out(samples++ === 0 ? linux('00:00:10', '00:00:05', '01:00:00', '1000 0 500 8000 100 0 0 0') : linux('00:00:11', '00:00:05.2', '01:00:01', '1100 0 650 8750 100 0 0 0'))
  })

  await $.session.start({ cwd: '/w', surface: 'terminal', isInteractive: true })
  await clock.settle()
  await clock.advance(3000)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const has = async (text: RegExp) => (await ui.find({ type: 'Text', text }))?.text

  expect(await has(/claude/)).toMatch(/claude 1\.0 GB \(with children 1\.5 GB\)/)
  expect(await has(/system/)).toMatch(/system 8\.0 \/ 16 GB/)
  expect(await has(/CPU/)).toMatch(/CPU {2}claude 10% · system 25%/)
  await ui.unmount()
})

test('each running agent shows the description it was launched with and only a tag that is known', async ($, on) => {
  const clock = mock.clock(on, { now: 200_000 })
  const base = { ...AGENT, type: 'Explore', startTime: 190_000, contextWindowSize: 200_000, tokenCount: 5000 }

  on('command.register', () => ({ value: { command: 'agent-monitor' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({
    value: [
      { ...base, id: 'w', description: 'review last 3 commits', status: 'waiting', taskStatus: 'running', label: 'a model guess', tokenSamples: [1, 2] },
      { ...base, id: 'q', description: 'scan for secrets', status: 'running', taskStatus: 'running', label: 'another guess', tokenSamples: [5, 5, 5, 5, 5, 5] },
      { ...base, id: 'm', description: 'map the folders', status: 'running', taskStatus: 'running', label: 'x', tokenSamples: [1, 2, 3] },
    ],
  }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 0, window: 200_000, percent: 0 }, rateLimits: [] } }))
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const has = async (text: RegExp) => (await ui.find({ type: 'Text', text }))?.text

  // The task line is the launch description, never the model's progress text.
  expect(await has(/review last 3 commits/)).toBeDefined()
  expect(await has(/map the folders/)).toBeDefined()
  expect(await has(/a model guess|another guess/)).toBeUndefined()
  expect(await has(/waiting \(held by Claude Code\)/)).toBeDefined()
  expect(await has(/no activity for a while/)).toBeDefined()
  // The agent with moving tokens and no tool in flight has no tag at all.
  expect((await ui.findAll({ type: 'Text', text: /^ {2}(waiting \(held|no activity for|paused|in [A-Za-z])/ })).length).toBe(2)
  await ui.unmount()
})

test('an agent inside a tool is tagged with that tool while it runs, and the tag goes when the tool ends', async ($, on) => {
  const clock = mock.clock(on, { now: 200_000 })
  let release = (): void => undefined
  const held = new Promise<void>(resolve => {
    release = resolve
  })

  on('command.register', () => ({ value: { command: 'agent-monitor' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({
    value: [{ ...AGENT, id: 'a', type: 'Explore', description: 'map the folders', status: 'running', taskStatus: 'running', label: 'x', startTime: 190_000, tokenCount: 10, tokenSamples: [1, 2, 3] }],
  }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 0, window: 200_000, percent: 0 }, rateLimits: [] } }))
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('tool.run', async () => {
    await held

    return { result: { ok: true }, text: 'ok' }
  })

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })

  const call = $.tool.call({ tool: 'Bash', command: 'ls', agentId: 'a', tool_use_id: 'u1' } as never)
  await clock.advance(3000)
  expect((await ui.find({ type: 'Text', text: /in Bash/ }))?.text).toMatch(/in Bash/)

  release()
  await call
  await clock.advance(3000)
  expect(await ui.find({ type: 'Text', text: /in Bash/ })).toBeUndefined()
  await ui.unmount()
})

test('built-in group counts every running agent, and RAM, CPU and skills sit above the agent groups', async ($, on) => {
  const clock = mock.clock(on, { now: 200_000 })
  const base = { ...AGENT, startTime: 199_000, contextWindowSize: 1_000_000, status: 'running', taskStatus: 'running', label: 'x', tokenSamples: [] }

  on('command.register', () => ({ value: { command: 'agent-monitor' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.status', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('agent.list', () => ({
    value: [
      { ...base, id: '1', type: 'Explore', description: 'a', tokenCount: 0 },
      { ...base, id: '2', type: 'Explore', description: 'b', tokenCount: 4000 },
      { ...base, id: '3', type: 'general-purpose', description: 'c', tokenCount: 0 },
      { ...base, id: '4', type: 'general-purpose', description: 'd', tokenCount: 0 },
    ],
  }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { tokens: 0, window: 200_000, percent: 0 }, rateLimits: [] } }))
  on('process.run', () => ({ value: { exitCode: 1, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await clock.settle()
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  const has = async (text: RegExp) => (await ui.find({ type: 'Text', text }))?.text

  // Four agents of two kinds: 4 of 4, not 4 of 2.
  expect(await has(/4\/4/)).toMatch(/4\/4/)
  expect(await has(/4\/2/)).toBeUndefined()
  // Before its first token reading an agent says so, instead of a made-up 0/1.0M.
  expect(await has(/waiting for the first reading/)).toBeDefined()
  expect(await has(/0\/1\.0M/)).toBeUndefined()
  // RAM sits above the group list, so a long list cannot push it off the pane.
  const nodes = await ui.findAll({ type: 'Text', text: /RAM|built-in/ })
  expect(nodes[0]?.text).toMatch(/RAM/)
  await ui.unmount()
})
