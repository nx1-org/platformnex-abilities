"""Helper for guard-bash.sh: separates the command being run from the text inside it.

Reads the hook JSON on stdin. Prints two versions of the command, split by a \\x1e line:
  1. the command with inert text (search patterns, messages, document bodies) replaced by TEXT;
  2. the same, minus kubectl calls proven to target a cluster on this machine. Only the
     cluster-change rule uses it, so the secrets and production rules still see those calls.

It fails closed. If any part of the command is not fully understood, or any program in it could
execute text, it exits 1 and the guard checks the original command instead.
"""
import json
import os
import re
import subprocess
import sys

PRINT = {"echo", "printf"}
SEARCH = {"grep", "egrep", "fgrep", "rg"}
# Programs that never execute their arguments or input. Shells, interpreters, xargs, find, sed,
# awk, env, cd and export are left out on purpose: they can run text or change what a later part means.
INERT = PRINT | SEARCH | {"cat", "head", "tail", "wc", "ls", "sort", "uniq", "cut", "tr", "jq",
                          "mkdir", "true", "pwd", "kubectl"}
GIT = {"add", "commit", "status", "diff", "log", "show", "grep", "push"}
DOCS = re.compile(r"\.(md|mdx|txt|rst|adoc|html|csv|json|ya?ml)$", re.I)
LOCAL_CONTEXT = re.compile(r"(kind-[A-Za-z0-9._-]+|minikube|docker-desktop)")
LOCAL_SERVER = re.compile(r"https?://(127\.0\.0\.1|localhost|\[::1\]|kubernetes\.docker\.internal)(:\d+)?/?")
OTHER_CLUSTER = re.compile(r"--(kubeconfig|cluster|server|user|token)(=.*)?|-[A-Za-z]*s.*", re.S)
MESSAGE = re.compile(r"(--(?:message|body|title))(?:=.*)?", re.S)


class Unclear(Exception):
    pass


class Word:
    def __init__(self):
        self.raw = ""      # as written
        self.value = ""    # after quote removal
        self.expands = False


def heredoc(s, i, delim, quoted, strip):
    """Returns (body, index after the closing delimiter) for a body starting at i."""
    start = i
    while i < len(s):
        end = s.find("\n", i)
        end = len(s) if end < 0 else end
        line = s[i:end]
        if (line.lstrip("\t") if strip else line) == delim:
            body = s[start:i]
            if not quoted and re.search(r"\$\(|`", body):
                raise Unclear("substitution in here-document")
            return body, end
        i = end + 1
    raise Unclear("unterminated here-document")


MESSAGE_DOC = re.compile(r"\$\(cat <<'(\w+)'\n")


def parse(s):
    """Splits s into segments [(words, redirects, has_heredoc)] and the operators after them."""
    segments, operators, pending = [], [], []
    words, redirects, has_doc = [], [], False
    word, target, i = None, None, 0

    def finish_word():
        nonlocal word, target, has_doc
        if word is None:
            return
        if target is None:
            words.append(word)
        elif target in ("<<", "<<-"):
            if word.expands:
                raise Unclear("odd here-document delimiter")
            pending.append((word.value, word.raw != word.value, target == "<<-"))
            has_doc = True
        else:
            redirects.append((target, word))
        word, target = None, None

    def finish_segment(op):
        nonlocal words, redirects, has_doc
        finish_word()
        if target is not None:
            raise Unclear("redirect without a target")
        if words:
            segments.append((words, redirects, has_doc))
            operators.append(op)
        elif redirects or has_doc or op not in ("\n", ""):
            raise Unclear("empty command")
        words, redirects, has_doc = [], [], False

    while i < len(s):
        c = s[i]
        if c == "\\" and s[i + 1:i + 2] == "\n":
            i += 2
            continue
        if c in " \t":
            finish_word()
            i += 1
        elif c == "\n":
            finish_segment("\n")
            i += 1
            for delim, quoted, strip in pending:
                _, i = heredoc(s, i, delim, quoted, strip)
                i += 1
            pending.clear()
        elif c in "`(){}!#":
            raise Unclear("shell syntax: " + c)
        elif c in ";&|":
            m = re.match(r"&&|\|\||[;|&]", s[i:])
            if s.startswith(("&>", ";;", "|&"), i):
                raise Unclear("operator")
            finish_segment(m.group())
            i += len(m.group())
        elif c in "<>":
            m = re.match(r"<<-|<<(?!<)|>>|>&(?=[012-])|>(?![|&(])|<(?![<&>(])", s[i:])
            if not m:
                raise Unclear("redirect")
            if word is not None and word.raw in ("1", "2"):
                word = None
            finish_word()
            if target is not None:
                raise Unclear("redirect without a target")
            target = m.group()
            i += len(target)
        else:
            word = word or Word()
            if c == "'":
                end = s.find("'", i + 1)
                if end < 0:
                    raise Unclear("quote")
                word.value += s[i + 1:end]
                word.raw += s[i:end + 1]
                i = end + 1
            elif c == '"':
                start, i = i, i + 1
                while True:
                    if i >= len(s):
                        raise Unclear("quote")
                    d = s[i]
                    if d == '"':
                        i += 1
                        break
                    if d == "\\":
                        nxt = s[i + 1:i + 2]
                        word.value += nxt if nxt in '$`"\\' else "" if nxt == "\n" else d + nxt
                        i += 2
                        continue
                    if d == "$" and s.startswith("$(", i):
                        # The usual multi-line message form: "$(cat <<'EOF' ... EOF )".
                        m = MESSAGE_DOC.match(s, i)
                        if not m:
                            raise Unclear("substitution")
                        body, i = heredoc(s, m.end(), m.group(1), True, False)
                        close = re.compile(r"\s*\)").match(s, i)
                        if not close:
                            raise Unclear("substitution")
                        i = close.end()
                        word.value += body
                        word.expands = True
                        continue
                    if d == "`":
                        raise Unclear("substitution")
                    if d == "$":
                        word.expands = True
                    word.value += d
                    i += 1
                word.raw += s[start:i]
            elif c == "\\":
                word.value += s[i + 1:i + 2]
                word.raw += s[i:i + 2]
                i += 2
            else:
                if c == "$":
                    if s[i + 1:i + 2] in ("(", "'", '"', "{"):
                        raise Unclear("expansion")
                    word.expands = True
                elif c in "*?[~":
                    word.expands = True
                word.value += c
                word.raw += c
                i += 1
    finish_segment("")
    if pending:
        raise Unclear("unterminated here-document")
    return segments, operators


def check_inert(words, redirects, has_doc, cwd):
    """Raises unless nothing in this segment can execute text or plant text that runs later."""
    if is_env_template_copy(words, redirects, cwd):
        return
    name = words[0].value
    args = [w.value for w in words[1:]]
    if words[0].expands:
        raise Unclear("program name is computed")
    if name == "git":
        if not args or args[0] not in GIT or any(a.startswith(("-O", "--op")) for a in args):
            raise Unclear("git")
    elif name == "gh":
        if args[:1] not in (["pr"], ["issue"]):
            raise Unclear("gh")
    elif name not in INERT:
        raise Unclear("not known to be inert: " + name)
    if name == "rg" and any(a.startswith(("--pre", "--hostname-bin")) for a in args):
        raise Unclear("rg runs a program")
    if name == "sort" and any(a.startswith("--c") for a in args):
        raise Unclear("sort runs a program")
    if name == "kubectl" and {"config", "exec", "run", "debug", "attach"} & set(args):
        raise Unclear("kubectl changes what a context means, or runs a program in a pod")
    for op, target in redirects:
        if op in (">", ">>") and target.value != "/dev/null":
            path = target.value
            if target.expands or not DOCS.search(path) or re.search(r"(^|/)\.", path.replace("../", "").replace("./", "")):
                raise Unclear("writes something other than a document")
    if has_doc and name not in ("cat", "git", "gh", "kubectl"):
        raise Unclear("here-document")


def masked(word):
    # Hiding a change from CI is a property of the message itself, so keep that marker visible.
    skip = re.search(r"\[(skip ci|ci skip)\]", word.value, re.I)
    return "TEXT" + (" " + skip.group() if skip else "")


def mask(words):
    """Returns the segment's words with text arguments replaced."""
    name = words[0].value
    out = [w.raw for w in words]
    if name in PRINT:
        return out[:1] + [masked(w) for w in words[1:]]
    first = 1
    if name == "git" and words[1].value == "grep":
        name, first = "grep", 2
    if name in SEARCH:
        by_option = False
        for n in range(first, len(words)):
            v = words[n].value
            if v == "--":
                break
            if re.match(r"-[A-Za-z]*[ef]|--(regexp|file)", v):
                by_option = True
                if re.fullmatch(r"-[A-Za-z]*e|--regexp", v) and n + 1 < len(words):
                    out[n + 1] = "TEXT"
        if not by_option:
            for n in range(first, len(words)):
                if not words[n].value.startswith("-"):
                    out[n] = "TEXT"
                    break
        return out
    if (name == "git" and words[1].value == "commit") or name == "gh":
        for n in range(2, len(words)):
            v = words[n].value
            short = r"-[a-z]*m" if name == "git" else r"-[bt]"
            long = MESSAGE.fullmatch(v)
            if long and "=" in v:
                out[n] = long.group(1) + "=" + masked(words[n])
            elif (long or re.fullmatch(short, v)) and n + 1 < len(words):
                out[n + 1] = masked(words[n + 1])
    return out


def is_local_kubectl(words):
    """True when --context names a local cluster and its API server really is on this machine."""
    if words[0].value != "kubectl":
        return False
    contexts, n = [], 1
    while n < len(words):
        w = words[n]
        if w.value == "--":
            break
        if OTHER_CLUSTER.fullmatch(w.value):
            return False
        if w.value == "--context" and n + 1 < len(words):
            n += 1
            contexts.append(words[n])
        elif w.value.startswith("--context="):
            c = Word()
            c.value, c.expands = w.value[len("--context="):], w.expands
            contexts.append(c)
        n += 1
    if len(contexts) != 1 or contexts[0].expands or not LOCAL_CONTEXT.fullmatch(contexts[0].value):
        return False
    try:
        # Reads the kubeconfig only; it does not contact the cluster and prints no credentials.
        view = subprocess.run(
            ["kubectl", "config", "view", "--minify", "--context", contexts[0].value, "-o",
             "jsonpath={.clusters[0].cluster.server}|{.clusters[0].cluster.proxy-url}"],
            stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=4)
    except (OSError, subprocess.SubprocessError):
        return False
    server, _, proxy = view.stdout.strip().partition("|")
    return view.returncode == 0 and not proxy and bool(LOCAL_SERVER.fullmatch(server))


def is_env_template_copy(words, redirects, cwd):
    """True for exactly `cp .env.example .env` when that .env does not exist yet."""
    v = [w.value for w in words]
    if v[:2] == ["cp", "-n"]:
        v.pop(1)
    if len(v) != 3 or v[0] != "cp" or redirects or any(w.expands for w in words):
        return False
    source, dest = v[1:]
    return (os.path.basename(source) == ".env.example" and os.path.basename(dest) == ".env"
            and os.path.dirname(source) == os.path.dirname(dest)
            and not os.path.lexists(os.path.join(cwd, dest)))


def main():
    data = json.load(sys.stdin)
    command = data["tool_input"]["command"]
    if "\x1e" in command:
        raise Unclear("contains the output separator")
    segments, operators = parse(command)
    if not segments:
        raise Unclear("nothing to run")
    cwd = data.get("cwd") or os.getcwd()
    for segment in segments:
        check_inert(*segment, cwd)
    text, cluster = "", ""
    for (words, redirects, _), op in zip(segments, operators):
        part = "cp TEXT" if is_env_template_copy(words, redirects, cwd) else " ".join(mask(words))
        part += "".join(" %s %s" % (o, w.raw) for o, w in redirects)
        text += part + " " + op + " "
        cluster += ("kubectl-local" if is_local_kubectl(words) else part) + " " + op + " "
    sys.stdout.write(text + "\n\x1e\n" + cluster)


if __name__ == "__main__":
    try:
        main()
    except Exception:  # any doubt at all: the guard checks the original command
        sys.exit(1)
