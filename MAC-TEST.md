# Mac test: agents panel and PlatformNEX pane

Branch `feat/agents-panel-and-pnx-pane-mac-test`. Not for main. Nothing here is released: the plugins load from this folder only.

## Install first (once)

- A recent Claude Code: run `claude update`, then `claude --version` must say **2.1.332 or newer**. On 2.1.325 the agents panel stays empty.
- **Node.js 20 or newer** (`node -v`).
- The Google Cloud CLI, then both sign-ins, with your work account: `gcloud auth login` and `gcloud auth application-default login`. The first start uses them to install `pnx` by itself.

## Get the branch and start Claude

```sh
git clone git@github.com:nx1-org/platformnex-abilities.git   # skip if you have it
cd platformnex-abilities
git fetch origin
git checkout feat/agents-panel-and-pnx-pane-mac-test
P="$PWD/plugins"
cd /path/to/a/PlatformNEX/repo        # for example platformnex-gateway
claude --settings '{"enabledPlugins":{"pnx-context@platformnex-abilities":false,"pnx-fast-dev@platformnex-abilities":false,"agent-monitor@platformnex-abilities":false}}' --plugin-dir "$P/pnx-context" --plugin-dir "$P/pnx-fast-dev" --plugin-dir "$P/agent-monitor"
```

The `--settings` part switches off any installed copy of these three, so only the branch versions run. Only this session is affected.

The first start installs `pnx` in the background (about 10 seconds). In the PlatformNEX tab press **refresh** (`r`), then **Sign in**. If the browser does not open, use **copy link**.

## Test prompt

```text
In parallel, launch 4 read-only subagents on this repo (no edits): an Explore agent to map the folder structure, an Explore agent to list modules with no tests, a general-purpose agent to review the last 3 commits on main, and a general-purpose agent to run one safe, read-only skill and say which one. Summarise each in 3 lines. Then use the Skill tool yourself to run one safe, read-only skill and tell me which one.
```

## What to check

**Agents · LIVE tab, about 10 seconds in:**

1. **RAM**: `claude N GB (with children N GB)` and `system N / N GB`, not "not measured yet". Compare `system` with Activity Monitor (Memory tab, "Memory Used").
2. **CPU**: `claude N% · system N%` within about 6 seconds. Compare `system` with Activity Monitor's total CPU use.
3. **Four agents running**, each with its task line, a context bar, and a tag only when something is known (`in Bash`, `waiting`, `no activity for a while`).
4. **Skills** lists the skills that ran, newest first.
5. RAM, CPU and Skills stay visible at the top while agents run.

**PlatformNEX tab:**

6. In a repo of a PlatformNEX system (remote under `nx1-org` or `ivedha-tech`) the pane **opens by itself**.
7. In a repo from anywhere else (a personal repo, for example) it **does not open by itself**. `/pnx-context` still opens it.
8. In a plain folder that holds a PlatformNEX repo directly inside it, it opens too.

## Send back

A screenshot of the Agents tab while the agents run, and one of the PlatformNEX tab. If CPU or RAM looks wrong, add Activity Monitor's numbers from the same moment. If something errors, copy the pane text.
