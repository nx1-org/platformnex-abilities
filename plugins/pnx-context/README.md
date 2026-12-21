# pnx-context

A Claude Code mod that shows, beside your conversation, which PlatformNEX component the repo you are in belongs to, in four short views. It can also open a **draft** release for a non-production environment. It never deploys.

## The four views

The header names the component and its health. Under it, `1` to `4` pick a view (`5` opens Dev cycles, below); the pane opens on **Live** while a deploy runs and on **Next** otherwise.

| View | Shows |
| --- | --- |
| `1` Live | The deploy under way (or the one that ended in the last 30 minutes) as steps: approval while it waits for one, tag pushed, build, rollout when the release holds a canary, deployed. Steps only: logs are a link to the portal. While a deploy runs its release is read again every 15 seconds. |
| `2` Next | Up to three things that need you, most urgent first: a build that did not start, a release that failed, a release ready to deploy, then the System's health reasons. Each has one action: a link to the release, or a button that first shows the line it would put into this chat and sends it only when you press **Send to chat** (**fix with Claude**, **bring into chat**). |
| `3` Release | The open release: how many phases are reviewed, the phase it stopped at (to review, not ready yet, or stale with the reason) and the phases left. The draft buttons are here. |
| `4` Environments | One row for each environment: what last deployed there, when, and any release open for it; plus your local branch and commit. |

A line above the prompt says the same in short while a deploy runs or something needs you, whether the pane is open or not.

The buttons that put text into the chat send nothing to PlatformNEX. Text that came from PlatformNEX is quoted in that prompt as data.

## When the pane opens by itself

Only in a PlatformNEX repo. At start the pane opens if the folder's git remote is under `nx1-org` or `ivedha-tech`, or, for a folder of repos (PNEX3, say), if any repo right under it (one level down, no deeper) is (no sign-in needed). For any other repo (TalentNEX, say) it opens once you are signed in and PlatformNEX says the repo belongs to a System; a folder holding several repos opens if any of them does. Everywhere else it stays closed, and `/pnx-context` opens it by hand in any folder (it is also how to sign in from a repo PlatformNEX does not know yet).

## Set up (once per person)

You connect by signing in with your PlatformNEX account. The connection acts as you, so keep it private.

**Sign in:** pick the environment in the pane (Production or dit2), then press **Sign in**. pnx opens the portal in your browser (the code is already filled in): sign in there if asked, check that the code matches the one in the pane, and press **Approve**. If the page does not open, the pane has a link (**copy link** helps). The pane then says `connected as <your email> via sign-in` and runs the check, whose result stays in the pane until `q` closes it. **Cancel** ends it at any time. The code runs out after 10 minutes (the pane counts down).

- **Needs pnx 0.1.20 or newer** (the pnx-fast-dev Ability installs and updates it, and is installed with this one), and the server must have sign-in turned on. If either is missing the pane says why (for example, your Google account can't download pnx).
- **Needs a secure credential store** (Windows Credential Manager, macOS Keychain or a Linux secret service). Without one you cannot sign in, which includes most containers, CI and headless machines.
- **Another environment:** if the `baseUrl` option (`/plugin configure pnx-context@platformnex-abilities`; https only, no path) is set to an address other than Production or dit2, the pane offers it as a third choice.
- **The plugin never holds your password or a long-lived token.** pnx does the sign-in and keeps what it needs in your operating system's credential store. The plugin only asks pnx for a short-lived access token (`pnx token`), keeps it in memory and asks again a minute before it ends. No token is written to the pane's saved state, a file or a log.
- **A session is limited.** A token lasts 10 minutes and a session at most 12 hours; it ends sooner when you sign out of the portal, end it in Account, Sessions, or leave it idle for 2 hours. The pane then goes back to setup and says "Your sign-in ended. Sign in again." Across Claude Code restarts the pane connects again by itself, to the environment you last signed in to (without showing your email).
- **Dev cycles use the same sign-in.** pnx runs without `PNX_API_KEY` and reads the session itself. An API key in pnx's own config or environment still wins over it.

**Used an API key before (0.12 and older)?** The plugin no longer takes one: sign in once. If nothing else uses that key, revoke it in the portal (user menu, **API keys**).

**refresh** (`r`) reads everything again, and if dev cycles are not running it starts them now, looking up Node.js, gh and pnx afresh (no wait for the next retry). Dev cycles that are already running are left alone, as a job may be under way. A program installed while Claude Code is open is found only if it went into a folder already on PATH; if its installer changed PATH, restart Claude Code (on Windows, close VS Code fully) first.

**✓** (check, `k`) at the top right tests the connection at any time.

**Change or disconnect** with **⚙** (change, `s`) at the top right. It opens a CONNECTION panel: pick another environment and press **Sign in** to switch (dev cycles restart on the new one, with no restart of Claude Code; if the sign-in fails you stay on the old one), or **⏻ disconnect**, which asks first, then stops dev cycles, tells PlatformNEX this machine is offline, runs `pnx logout` and goes back to setup. pnx ends the session on the server and deletes what it saved on this machine (if it can't, the pane says so; run `pnx logout` yourself). `q` closes the panel and changes nothing.

## Dev cycles on your Claude Code

Once you are signed in, the pane also keeps this machine's Claude Code connected to PlatformNEX whenever Claude Code is open (it runs `pnx claude run --allow-codegen --auto-link` in the background). That is what lets the development cycles you start use your own Claude Code: drafting the plan, Start coding, Continue and Run again. There is nothing else to run: it links this machine the first time, uses the address you signed in to here (pnx keeps its machine link and its one-per-machine lock in `~/.config/pnx`), and stops when you leave Claude Code, telling PlatformNEX at once.

- **It needs** Node.js 20 or newer, Claude Code signed in, `git` and `gh` signed in for coding jobs, and pnx 0.1.18 or newer, which the pnx-fast-dev Ability installs and keeps current.
- **The pane says nothing while it is online.** When it is not, one line says `○ Dev cycles offline · press k to see why`.
- **When it is offline, ✓ check (`k`) shows why**: which of those is missing (for pnx, also why pnx-fast-dev could not install it) and the last error, each ✗ with what to do. It also tries to connect again at once, so after installing what was missing there is no wait. More detail goes to the debug log (`claude --debug`).
- **One per machine.** A second Claude Code window shows it online too; if the window running it closes, another open one takes over within a minute.
- **To turn it off**, set the `devCycles` option to `off` (`/plugin configure pnx-context@platformnex-abilities`): the pane only.

A coding job may push a `platformnex/` branch and open a draft pull request with your own git and gh sign-ins; it never merges and never deploys.

## Dev cycles view

A fifth view, `5` Dev cycles, shows only dev cycles, because they are not about the open repository: nothing about repositories, health, releases or deploy steps is there. It is never picked by itself. Its label carries a badge so it is noticed from the other views: `◐N` while N jobs run, `✕` for a failure you have not seen yet (it clears once you have opened the view and left it), nothing when idle. On a narrow pane the label shortens to `Dev`. It is offered even where no component is found; the other four are not.

It shows up to five jobs, then `+N more`, two short lines each: `◐ title   writing 4 files`, then `repo · this machine · 3m`. Marks (always with a word): ◐ running, ✓ done (with `PR #n`), ✕ failed (with a short fixed reason) or interrupted, ⊘ cancelled. Under the rows is the log, the last 12 events as `HH:MM  text`, the newest on top; `l` shows the last 30 and back. A failed job and its log lines are red, and also say so in words. With nothing to show it says "No dev cycle running. Start one in PlatformNEX." When a job seen running on this machine finishes or fails, one line appears in the notice area (in this view under the log).

- **This machine** comes from `pnx activity --json`, which reads a small file the pnx worker keeps. It needs no key and makes no network call. It is read every 3 s while a job runs or the view is open, else every 15 s. It needs **pnx 0.1.19 or newer**. The log has phase lines (cloning, writing files, committing N files, opening the draft pull request, finished or failed with a short reason) only while a job runs, and, once at the commit step, one `changed <path>` line per file (first 10); there is no per-file line while Claude is still working. If the file can't be read the view says "Log unavailable on this machine" and never pnx's own text. With an older pnx (or none) it shows only one line, "Update pnx for the live log on this machine", and asks pnx-fast-dev for the newer pnx.
- **Only this machine's jobs.** The view reads nothing from the server, so a teammate's live runs in your Systems never appear, and neither does a run of yours that PlatformNEX runs itself rather than on this machine. Follow those in PlatformNEX (Home's Live now).
- **Never shown**: a key, token, address, the pull request's address (only its number), pnx's own error text, or anything outside the named fields. Everything from pnx is cut to a short length, stripped of control characters, and dropped if it looks like a secret.

## Commands

| Command | Does |
| --- | --- |
| `/pnx-context` | open the pane |
| `/pnx-context refresh` | open it and read everything again now |
| `/pnx-context setup` | say how to sign in |
| `/pnx-context check` | test the address, the sign-in and the lookup route, and say what to fix. It never shows a token |

In the pane (when it has focus): `1` to `5` switch views, `t` moves to the repository's next component, `w` opens the repository list (`a` to `h` pick one, `p` and `n` turn its page), `r` refreshes, `s` opens settings, `k` runs the check and shows its result in the pane (`q` closes it), `x` dismisses a plan, `m` shows it in full or short. In the Next view `a`, `b`, `c` run an item's action; in the Dev cycles view `l` shows the full log or the short one.

## Ask PlatformNEX for a change plan

Once signed in, Claude gets one read-only tool, `pnx_plan_change`. It is an optional extra: Claude uses it only when you ask it to plan a change **in PlatformNEX**, for example "use PlatformNEX to plan a change in speakupnex". Ordinary coding requests follow the repository's own rules.

The plan is drawn at the top of the pane (`ASK`; `m` shows it in full, `x` dismisses it): **create a ticket in ServiceNEX first**, then draft the change, approval, a linked release and a check, with the System's environments and approval gates. If asking fails, the pane says why (for example, that this PlatformNEX does not have the tool yet).

A plan is **a plan only**: nothing is created in PlatformNEX or ServiceNEX. Under a plan the pane shows **↗ Plan this in PlatformNEX (Agent mode)**: a link to the System's Components page that opens the assistant in Agent mode with `Plan: <the change>` typed and the component the pane identified as context. Opening it sends nothing; the person reads it and sends it. Claude is told to hand the same link on in its reply. The pane keeps the last five plans, cut down and capped, and never a key, token or the raw response.

Needs the gateway's `plan_propose` tool (platformnex-gateway PR #649) and, for the link, the portal's assistant links (platformnex-agentic-portal PR #439).

## If it shows an error

Run `/pnx-context check`. The usual causes:

- **Your sign-in ended**: the session is over (see the limits above). Press Sign in again.
- **this PlatformNEX does not have the repo lookup yet**: the server you point at has not been updated. Ask the platform team, or set `baseUrl` to an environment that has it.
- **not allowed** / **not found**: your account cannot see that repository's component. This is not an error in the mod.

## What it calls

Everything is read-only except one draft release, and it uses only you: your sign-in's short-lived token (which can read the catalog and open draft releases, nothing else). The plan tool calls the gateway's MCP proxy (`/api/catalog/mcp-proxy`), which offers read-only tools only, with the same token. See the pull request that added it for the full list. It never calls deploy, rollback, refresh or any live cost route.
