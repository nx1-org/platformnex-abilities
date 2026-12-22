# agent-monitor

A pane called **Agents · LIVE**. It shows, while you work:

- every running subagent with the task it was launched with, its context use, and a tag only when the state is known (`waiting`, `paused`, `in <tool>`, `no activity for a while`; never a guessed cause)
- agents that finished in the last minute, with time and tokens
- the agents really installed on this machine (plugins, `~/.claude/agents`, the project's `.claude/agents`), idle ones listed under their plugin
- RAM and CPU: this Claude session (with its children) and the whole machine
- the skills that fired, newest first, from the main chat and from subagents

Subagents run inside the one Claude process, so RAM and CPU are shown for the session as a whole, not per subagent.

## Try it on a Mac (about 5 minutes)

```sh
git fetch origin
git checkout feat/agent-monitor-live-panel
claude --plugin-dir ./plugins/agent-monitor
```

If the plugin is also installed from the marketplace, turn that copy off first (`/plugin`, disable `agent-monitor`), so the two do not run together.

Then check, in order:

1. The **Agents · LIVE** pane opens by itself. If not, type `/agent-monitor`.
2. **RAM** shows a number like `claude 1.2 GB (with children 1.8 GB)` and `system 11 / 16 GB`, not "not measured yet".
3. **CPU** shows `claude N% · system N%` within about 6 seconds. Open Activity Monitor and see whether `system` is roughly the machine's total CPU use.
4. Ask Claude: `Launch 3 subagents in parallel, each reading a different folder of this repo and summarising it.` Each should appear with its task line and a context bar, and stay visible for a minute after it ends.
5. Run any skill, for example `/commit` or `/simplify`. It should appear under **Skills**. Ask a subagent to use a skill and check that one appears too.
6. The agent list shows only agents you really have. Nothing you cannot start should be listed.

What to send back: a screenshot of the pane, and the numbers from Activity Monitor next to it if CPU or RAM looks wrong.

## How RAM and CPU are read

| System | How |
| --- | --- |
| macOS | `ps` (resident size and CPU time of Claude and its children), `sysctl hw.memsize`, `vm_stat` |
| Linux and WSL | `ps`, `/proc/meminfo`, `/proc/stat` |
| Windows | PowerShell `Get-CimInstance` (about once a second to run, so read every 6 seconds) |

CPU is a rate, so the first reading needs a second one a few seconds later.

Run for real on Windows (Claude Code 2.1.332) and on WSL Ubuntu (2.1.355, 22 Dec 2026). macOS is tested only with made-up sample output so far: that is what the Mac check is for.

## Needs a recent Claude Code

Use 2.1.332 or newer (run `claude update`). On 2.1.325 the pane opens but stays empty: no agents, no RAM, no CPU. Skills still show there.
