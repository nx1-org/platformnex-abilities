#!/usr/bin/env bash
# PreToolUse hook for Bash. Reads the tool call as JSON on stdin.
# Exit 2 blocks the command and shows stderr to the agent. Exit 0 allows it.
# This is an accident-prevention layer. The real controls are PlatformNEX
# approvals and IAM: developer credentials cannot change production.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
# shellcheck source=lib.sh
. "$here/lib.sh"

input="$(cat)"
cmd="$(printf '%s' "$input" | json_field command)"
if [ $? -eq 3 ]; then
  echo "pnx-harness guard-bash: neither jq nor python3 is installed, so commands cannot be checked. Install jq." >&2
  exit 2
fi
[ -z "$cmd" ] && exit 0

block() {
  echo "Blocked by the pnx-harness guard (guard-bash): $1" >&2
  echo "If this is legitimate, stop and ask the human to run it." >&2
  exit 2
}

# Check the command being run, not the text inside it. guard_text.py replaces search patterns,
# messages and document bodies with TEXT, and works out which kubectl calls stay on this machine.
# It fails closed: without python3, or when anything is unclear, the original command is checked.
checked="$cmd"
clustercmd="$cmd"
if parsed="$(printf '%s' "$input" | python3 -I "$here/guard_text.py" 2>/dev/null)" && [ -n "$parsed" ]; then
  sep=$'\n\x1e\n'
  checked="${parsed%%"$sep"*}"
  clustercmd="${parsed#*"$sep"}"
fi

# A here-string, not a pipe: with pipefail, grep -q closing a pipe early on a long command would
# turn a match into "no match".
has() { grep -Eiq -- "$1" <<<"$checked"; }

# A command that only prints or searches text cannot change anything, so a blocked phrase inside
# its arguments (git grep "gcloud run deploy" docs) is no reason to refuse it. The local-machine
# rules at the bottom still apply to it. A pipe, redirect, chain, background or substitution
# means it is not text-only, and neither do options that make the tool run another command.
textonly=0
if printf '%s' "$cmd" | grep -Eq '^[[:space:]]*(git[[:space:]]+grep|grep|egrep|fgrep|rg|ag|cat|echo|printf|head|tail|wc|ls|less|more)([[:space:]]|$)' \
   && ! printf '%s' "$cmd" | grep -Eq '[;&|<>`]|\$\(' \
   && ! printf '%s' "$cmd" | grep -Eq '[[:space:]]-O|--open-files-in-pager|--pre([[:space:]=]|$)|--hostname-bin'; then
  textonly=1
fi
hasx() { [ "$textonly" = 1 ] && return 1; has "$@"; }

# --- git: history and review integrity ---
hasx 'git[[:space:]]+push[^;&|]*[[:space:]](--force([[:space:]]|$)|-f([[:space:]]|$)|--force-with-lease)' && block "force push"
hasx 'git[[:space:]]+push[^;&|]*[[:space:]:](main|master)([[:space:]]|$)' && block "direct push to the default branch"
hasx 'git[[:space:]]+push[^;&|]*refs/heads/(main|master)([[:space:]]|$)' && block "direct push to the default branch"
hasx 'git[[:space:]]+push[^;&|]*[[:space:]]\+[^[:space:]]' && block "force push through a + refspec"
hasx 'git[[:space:]]+push[^;&|]*[[:space:]]-[a-zA-Z]*f[a-zA-Z]*([[:space:]]|$)' && block "force push"
hasx 'git[[:space:]]+(commit|push|merge)[^;&|]*--no-verify' && block "skipping git hooks (--no-verify)"
hasx 'git[[:space:]]+commit[^;&|]*--no-gpg-sign' && block "unsigned commit"
hasx 'git[[:space:]]+config[^;&|]*(commit\.gpgsign|core\.hooksPath)' && block "changing signing or hook configuration"
hasx 'git[[:space:]]+commit[^;&|]*\[(skip ci|ci skip)\]' && block "[skip ci] hides a change from the build"
hasx 'gh[[:space:]]+pr[[:space:]]+(merge|review)' && block "agents do not approve or merge pull requests"
hasx 'gh[[:space:]]+(repo[[:space:]]+(delete|edit)|secret|auth[[:space:]]+token|ruleset)' && block "GitHub admin or token operation"
hasx 'gh[[:space:]]+api[^;&|]*(rulesets|branches/[^[:space:]]*/protection|collaborators|/teams)' && block "changing GitHub protections or access"
hasx 'gh[[:space:]]+release[[:space:]]+(create|delete|edit)' && block "release tags are created by the PlatformNEX Release flow"

# --- release path: build -> GitOps -> Argo CD, started from a PlatformNEX release session ---
hasx '(terraform|tofu)[[:space:]]+(apply|destroy|import|state[[:space:]]+(rm|mv|push))' && block "infrastructure changes go through an IaC pull request and its pipeline"
hasx 'gcloud[[:space:]]+(deploy|run[[:space:]]+(deploy|services[[:space:]]+(update|delete|replace|set-iam-policy|add-iam-policy-binding)))' && block "deploys go through the PlatformNEX Release flow"
hasx 'gcloud[[:space:]]+(beta[[:space:]]+)?builds[[:space:]]+(submit|triggers[[:space:]]+(run|create|delete|update|import))' && block "builds are started by PlatformNEX triggers, not by hand"
# Local clusters (kind, minikube, docker-desktop) are exempt from this rule only; see guard_text.py.
clusterrule='kubectl[^;&|]*[[:space:]](apply|delete|edit|patch|replace|create|scale|autoscale|set|annotate|label|taint|drain|cordon|uncordon|rollout[[:space:]]+(restart|undo|pause|resume))([[:space:]]|$)'
[ "$textonly" = 0 ] && grep -Eiq -- "$clusterrule" <<<"$clustercmd" && block "cluster changes go through the GitOps repository and Argo CD. For a local cluster, name it with --context (kind-*, minikube or docker-desktop); its API server must be on this machine"
hasx 'argocd[[:space:]]+(app[[:space:]]+(sync|rollback|set|delete|create|patch|terminate-op|actions)|proj|repo|cluster|account)' && block "Argo CD is changed through the GitOps repository; roll back from a PlatformNEX release session"
hasx 'helm[[:space:]]+(install|upgrade|rollback|uninstall|delete)' && block "releases go through the PlatformNEX Release flow"
hasx 'make[[:space:]]+[^;&|]*promote' && block "promotion happens in a PlatformNEX release session"

# --- access and secrets ---
hasx 'gcloud[^;&|]*(add-iam-policy-binding|set-iam-policy|remove-iam-policy-binding)' && block "IAM changes go through an IaC pull request"
hasx 'gcloud[^;&|]*service-accounts[[:space:]]+keys' && block "service account keys are prohibited"
hasx 'gcloud[[:space:]]+secrets[[:space:]]+(versions[[:space:]]+(access|add|destroy|disable)|create|delete|update)' && block "secrets are read and changed in a release's Configuration phase"
hasx 'gcloud[[:space:]]+auth[[:space:]]+(print-access-token|print-identity-token|application-default[[:space:]]+print-access-token)' && block "printing credentials"
hasx 'kubectl[^;&|]*[[:space:]]get[[:space:]]+secrets?([[:space:]/]|$)[^;&|]*(-o|--output)' && block "reading cluster secrets"
hasx '(gcloud|gsutil|bq|kubectl|argocd|helm)[^;&|]*[-_./=[:space:]](prod|production|stg)([^a-z0-9]|$)' && block "command targets staging or production"
hasx 'pnx[[:space:]]+dev[^;&|]*--env[=[:space:]]+(prod|production)([^a-z0-9]|$)' && block "pnx dev sessions never target production"

# --- local machine ---
has '(curl|wget)[^;&]*\|[[:space:]]*(sudo[[:space:]]+)?(ba|z|da)?sh([[:space:]]|$)' && block "piping a download into a shell"
has 'base64[^;&|]*(-d|--decode)[^;&]*\|[[:space:]]*(sudo[[:space:]]+)?(ba|z|da)?sh([[:space:]]|$)' && block "decoding text into a shell"
# shellcheck disable=SC2016
has 'rm[[:space:]]+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)[a-z]*[[:space:]]+(/|~|\$HOME|\.git)([[:space:]/]|$)' && block "destructive rm"
has '(^|[[:space:];&|])sudo[[:space:]]' && block "sudo"
has '(cat|less|more|head|tail|grep|awk|sed|cp|base64|xxd)[^;&|]*[[:space:]/]\.env(\.local|\.pnx)?([^a-zA-Z0-9._-]|$)' && block "reading .env"
has '(cat|less|head|tail|cp|base64|scp)[^;&|]*(\.ssh/|\.config/(gcloud|pnx)|id_(rsa|ed25519)|\.pem([[:space:]]|$)|\.tfstate)' && block "reading keys, credentials, or state"
has '(^|[[:space:];&|])(printenv|env)[[:space:]]*($|[|>;&])' && block "dumping the environment"


# --- FinOps: every pull request states its cost. Warns, never blocks: exit 0 with a message for
# the user and context for the agent, and no permission decision, so the normal prompt still applies.
if hasx 'gh[[:space:]]+pr[[:space:]]+create'; then
  costok=0
  printf '%s' "$cmd" | grep -Eiq '#{1,6}[[:space:]]*Cost([^a-zA-Z]|$)' && costok=1
  bf="$(printf '%s' "$cmd" | sed -nE "s/.*(--body-file|[[:space:]]-F)[[:space:]=]+(\"([^\"]+)\"|'([^']+)'|([^[:space:]]+)).*/\3\4\5/p" | head -n 1)"
  if [ "$costok" = 0 ] && [ -n "$bf" ] && [ "$bf" != "-" ]; then
    for f in "$bf" "${CLAUDE_PROJECT_DIR:-.}/$bf"; do
      if [ -f "$f" ] && grep -Eiq '^#{1,6}[[:space:]]*Cost([^a-zA-Z]|$)' "$f"; then costok=1; break; fi
    done
  fi
  if [ "$costok" = 0 ]; then
    printf '%s\n' '{"systemMessage":"pnx-harness FinOps: this pull request has no Cost section. Every plan and pull request states its cost (FinOps and cost policy).","hookSpecificOutput":{"hookEventName":"PreToolUse","additionalContext":"The pull request body has no \"## Cost\" section. Add one with the template cost-section.md in the pnx-harness:pr skill (today, change, worst case and ceiling, options, check date), or one line saying \"No cost change\" and why, then update the body with gh pr edit --body-file."}}'
  fi
fi

exit 0
