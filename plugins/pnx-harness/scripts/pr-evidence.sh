#!/usr/bin/env bash
# PR evidence gate, opt-in per repository. A repository opts in by committing a `.pr-evidence`
# file at its root. Nothing happens anywhere else.
#
#   pr-evidence.sh pre   PreToolUse on Bash: pauses `gh pr create` (exit 2, reason on stderr) until
#                        ./evidence/ holds a picture or a test/output file changed in the last 24 h,
#                        and tells Claude to ask the user whether this pull request needs evidence.
#                        A "no" is written to ./evidence/NOT-NEEDED.md for that branch and lets it through.
#   pr-evidence.sh post  PostToolUse on Bash: after `gh pr create`, tells Claude to attach the
#                        pictures to the pull request as comment attachments (never committed).
#
# Evidence lives in ./evidence/, which the repository git-ignores: pictures are attached to the pull
# request on GitHub, not stored in the repository. This hook only checks that evidence exists; Claude
# captures it (see the pr skill). It fails open: without jq or python3 it allows the command.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"

mode="${1:-pre}"
repo="${CLAUDE_PROJECT_DIR:-$PWD}"
[ -f "$repo/.pr-evidence" ] || exit 0

cmd="$(json_field command)" || exit 0
[ -z "$cmd" ] && exit 0
printf '%s' "$cmd" | grep -Eq '(^|[;&|[:space:]])gh[[:space:]]+pr[[:space:]]+create([[:space:]]|$)' || exit 0

dir="$repo/evidence"
max_age_min="${PR_EVIDENCE_MAX_AGE_MIN:-1440}"

if [ "$mode" = pre ]; then
  # The branch the pull request is for: an answer of "not needed" counts for this branch only.
  branch="$(git -C "$repo" symbolic-ref --short HEAD 2>/dev/null || git -C "$repo" rev-parse --abbrev-ref HEAD 2>/dev/null || true)"
  fresh() { [ -d "$dir" ] && find "$dir" -maxdepth 2 -type f -mmin "-$max_age_min" "$@" 2>/dev/null | grep -q .; }
  # Evidence captured in the last 24 hours (the user's "not needed" note doesn't count as evidence).
  if fresh \( -iname '*.png' -o -iname '*.jpg' -o -iname '*.jpeg' -o -iname '*.gif' -o -iname '*.webp' \
           -o -iname '*.txt' -o -iname '*.log' -o -iname '*.md' -o -iname '*.json' -o -iname '*.html' \) \
           ! -name 'NOT-NEEDED.md'; then
    exit 0
  fi
  # The user said this branch needs none.
  if fresh -name 'NOT-NEEDED.md' && { [ -z "$branch" ] || grep -Fqx "branch: $branch" "$dir/NOT-NEEDED.md"; }; then
    exit 0
  fi
  cat >&2 <<MSG
Paused by the pnx-harness PR evidence gate: this repository asks for evidence on every pull request
(it has a .pr-evidence file), and there is none yet for branch ${branch:-?} in ./evidence/.

Ask the user before going any further, with your question tool: "Does this pull request need
evidence?", two choices: "Yes, capture evidence" and "No, not needed" (with their reason). Never
answer it yourself.
- Yes: capture it into ./evidence/ (git-ignored), then run gh pr create again.
    UI change: before and after screenshots (main vs this branch, same steps), made-up data only.
    Backend change: test output, API responses and read-only query results that show the fix.
    Bug fix: the problem on main (a failing test or the wrong response), then the fixed result.
    No secrets, tokens, personal or customer data.
- No: write ./evidence/NOT-NEEDED.md with exactly these two lines, then run gh pr create again:
    branch: ${branch:-<branch>}
    reason: <the user's reason, in their words>
MSG
  exit 2
fi

if [ "$mode" = post ]; then
  msg='The pull request is open. Attach the evidence pictures in ./evidence/ to it as GitHub comment attachments; never commit them to the repository. The GitHub API cannot upload attachments, so use the browser (Claude in Chrome): open the pull request, find the comment box'"'"'s "Add files" control, upload the pictures to it, read the https://github.com/user-attachments/assets/... links GitHub puts in the comment text, clear the box, then post one "Evidence" comment with those links and a line per picture saying what it shows (gh api repos/<owner>/<repo>/issues/<number>/comments -f body=...). Check the pictures load. Without a browser, ask the user to drag the files into a comment. Put text evidence (test output) in the comment or the description as text.'
  if command -v python3 >/dev/null 2>&1; then
    python3 -c 'import json,sys; print(json.dumps({"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": sys.argv[1]}}))' "$msg"
  fi
  exit 0
fi
exit 0
