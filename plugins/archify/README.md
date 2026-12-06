# archify (mirrored)

Two skills from [tt-a1i/archify](https://github.com/tt-a1i/archify), copied unchanged at commit
`a59f876cfb11e362ae24273c78263e8de34f178a` (release v3.3.5):

| Skill | What it does |
|---|---|
| `archify:archify` | Validated diagrams (architecture, workflow, sequence, data flow, lifecycle, ERD, class, tree, timeline, waterfall) as standalone HTML, plus one-page explainers and story videos |
| `archify:archify-pr` | While you prepare a pull request with a material change, offers before-and-after change diagrams, builds them from the real diff and attaches them to the PR description |

## What is left out

`skills/archify/modules/code-analysis` (Archify's Code Analysis) is not included: it is 17 MB and the bundle limit is 20 MB.
PlatformNEX runs the same analysis on every pull request itself and shows it as **Structure** on the PR page.
If you ask the `archify` skill for Code Analysis it will report the module missing; that is expected.
Every other file is byte-for-byte upstream.

## How we use it

- **Team rule.** Put this line in the repository's `AGENTS.md` or `CONTRIBUTING.md`:

  ```
  [archify pr: ask, target=body]
  ```

  `ask` offers diagrams only for material changes (cross-module changes, queues and retries, state machines, schema and API changes) and stays silent for docs, lockfiles, formatting and small edits. `target=body` keeps the diagrams in one marked block of the PR description, so a re-run updates it in place and no extra comment is posted.
- **Who posts.** The diagrams are uploaded with the author's own `gh` login (GitHub `user-attachments`), not the PlatformNEX GitHub App. `gh` 2.99.0 or later is required.
- **In PlatformNEX.** The PR page's **Walkthrough** section lists the views from that block as **Open on GitHub** links. Images in private repositories only load for people signed in to GitHub, so the portal links to them rather than embedding them.
- **No verdicts.** The skill never writes `SAFE`, `LOW RISK`, `MERGEABLE` or any other risk verdict, and refuses a pack that contains one. The reviewer decides in PlatformNEX.
- **Update checks off.** Archify can GET a version manifest from archify.si to show an update reminder. Turn it off for everyone with these managed environment variables (an administrator adds them under Administration › Abilities › Additional settings):

  ```json
  { "env": { "ARCHIFY_UPDATE_CHECK_DISABLED": "1", "ARCHIFY_UPDATE_NOTICE_DISABLED": "1" } }
  ```

  Locally you can `export ARCHIFY_UPDATE_CHECK_DISABLED=1`. We update by changing the pinned commit in a pull request here, never through the reminder.

## Requirements

Node 18 or later. Rendering and `finalize` checks use a local Chrome or Chromium.

## Licence

Apache License 2.0 (`LICENSE`, `NOTICE`); parts under MIT (`LICENSE-MIT`) and third-party notices in `THIRD_PARTY_NOTICES.md`, all copied from upstream.

## Updating

Copy `archify/` (without `modules/code-analysis`) and `archify-pr/` from the new commit into `skills/`, update the commit in this README, and bump `version` in `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` together.
