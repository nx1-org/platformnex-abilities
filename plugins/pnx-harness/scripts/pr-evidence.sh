#!/usr/bin/env bash
# PR evidence gate, opt-in per repository. A repository opts in by committing a `.pr-evidence`
# file at its root. Nothing happens anywhere else.
#
#   pr-evidence.sh pre   PreToolUse on Bash: blocks `gh pr create` (exit 2, reason on stderr) until
#                        ./evidence/ holds a picture or a test/output file changed in the last 24 h,
#                        or ./evidence/NOT-NEEDED.md says why this change needs none.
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
  if [ -d "$dir" ] && find "$dir" -maxdepth 2 -type f -mmin "-$max_age_min" \
       \( -iname '*.png' -o -iname '*.jpg' -o -iname '*.jpeg' -o -iname '*.gif' -o -iname '*.webp' \
          -o -iname '*.txt' -o -iname '*.log' -o -iname '*.md' -o -iname '*.json' -o -iname '*.html' \) \
       2>/dev/null | grep -q .; then
    exit 0
  fi
  cat >&2 <<'MSG'
Blocked by the pnx-harness PR evidence gate: this repository asks for evidence before a pull request
(it has a .pr-evidence file), and ./evidence/ has nothing from the last 24 hours.

Capture it first, then run gh pr create again:
- UI change: before and after screenshots (main vs this branch, same steps), made-up data only.
- Backend change: test output, API responses and read-only query results that show the fix.
- Bug fix: show the problem on main (a failing test or the wrong response), then the fixed result.
- Save the files in ./evidence/ (git-ignored). No secrets, tokens, personal or customer data.
- If this change truly needs no evidence (docs only, version bump), write ./evidence/NOT-NEEDED.md
  with one line saying why.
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
