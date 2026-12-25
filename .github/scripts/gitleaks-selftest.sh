#!/usr/bin/env bash
# Prove the secret scanner, and THIS REPO'S OWN RULES, can actually fail.
#
# WHY THIS EXISTS.
#
# If --config cannot be read, gitleaks does not error — it falls back to its
# bundled ruleset and carries on. Every rule in .gitleaks.toml (internal domains,
# the 10.10.1.x range, the real ntfy channels) then silently stops running, while
# the scan still passes green on a repo that holds no generic secrets. That is the
# precise shape of a gate that cannot fail, and nothing in the output says so.
#
# So the config being LOADED is asserted on every run, not assumed.
#
# WHAT THIS CHECKS, AND HOW — three things, each learned the hard way.
#
# 1. THE BINARY EXISTS. Checked explicitly, because the obvious formulation
#    `if gitleaks …; then` treats exit 127 "command not found" as a successful
#    detection: with no gitleaks on PATH at all, an earlier version of this script
#    reported both probes passing and exited 0.
#
# 2. THE EXIT CODE IS NOT ENOUGH. gitleaks exits 1 both for "leaks found" and for
#    "could not read the config" (measured, v8.30.1). A non-zero exit therefore
#    cannot distinguish the thing being tested from the failure it is testing for.
#    So the probes read the JSON report and assert the EXACT RuleID that should
#    have matched.
#
# 3. THE PROBES MUST BE DETERMINISTIC. gitleaks scores entropy on its
#    high-cardinality rules, so a generated token is not a reliable trigger: a
#    random `ghp_` + 36 chars fired on 13 of 40 trials (measured, v8.30.1). A
#    probe like that turns a merge gate into a coin flip. A memorable placeholder
#    is no better — low entropy never fires — and AWS's documented
#    AKIAIOSFODNN7EXAMPLE key is allowlisted upstream, so it is a guaranteed
#    false green. Both probes below are regex rules with no entropy term, which is
#    why they fire every time.
#
# 4. THE ALLOWLISTS REACH ONLY WHAT THEY NAME. .gitleaks.toml used to carry a
#    GLOBAL allowlist holding '''\$\{.*\}''', which also covered every default
#    rule: a private key whose body held `${` scanned clean (measured, v8.30.1).
#    So a default-rule probe runs too: a synthetic private key, its body at least
#    the 64 characters the private-key rule needs (a truncated one never fires),
#    holding `${` and then a placeholder. The private-key rule has no entropy
#    term, so it fires every time. The exact-value exemption for the vendored
#    EasyList is probed both ways: its value on a fresh commit is still reported,
#    and on a commit the exemption lists it is not.
#
# 5. THE HISTORY SCAN IS THE ONE IN secret-scan.yml. Its command is asserted
#    below, exactly, and the history probes run it with the same --log-opts.
#    `--text` is what makes git print the diff of a path .gitattributes marks
#    -diff or binary (otherwise "Binary files differ", and gitleaks reads
#    nothing); `-m` is what makes it print a merge resolution. Each has a
#    probe and a control: a -diff path, and a value that exists only in a
#    hand-resolved merge conflict. Each control scans without its option and
#    must find nothing: if a gitleaks or git upgrade ever reads those anyway,
#    the control goes red, and the probe needs re-measuring rather than
#    trusting.
#
#    Both lines must sit inside the `history` job, the PR-head fetch before
#    this self-test (its marker search reads `git log --all`), and that job
#    may carry no `if:`, `continue-on-error:` or `shell:` key anywhere: each
#    is a way to keep the job green with the scan switched off.
#
# 6. THE SCANNED TREE CHOOSES NO SUPPRESSION OF ITS OWN. An inline allow marker
#    anywhere in history, or a root .gitleaksignore, fails the self-test. Both
#    are honoured by gitleaks whatever .gitleaks.toml says. In the `tree` job the
#    checkout is shallow, so only the `history` job's run sees all of history.
#
# WHAT THIS DELIBERATELY DOES NOT CHECK.
#
# The workflow is read as text, line by line, not parsed as YAML: a key written
# in flow style or quoted (`"if":`) is not seen by the history-job key check.
# The rest of gitleaks' bundled ruleset. The entropy-scored rules are the flaky
# ones above; that is upstream's test suite's job. Git LFS content: a path
# .gitattributes routes through filter=lfs has only its pointer in history, so
# nothing here or in the scan reads it (this repo does not use LFS). gitleaks'
# default path allowlist, which useDefault brings in, skips some files outright
# (images, PDFs, some lockfiles) even with --text.
#
# THE PROBE STRINGS ARE ASSEMBLED AT RUNTIME, NEVER WRITTEN AS LITERALS. This file
# lives inside the tree the real scan reads, so a literal 10.10.1.x here would be
# found by the very rule it tests — the gate would flag its own test data and go
# red for the wrong reason. A gitleaks allowlist entry for this path would be
# worse: an allowlist path excuses the WHOLE file, so a real secret pasted here
# later would be excused too.
set -euo pipefail

if ! command -v gitleaks >/dev/null 2>&1; then
  echo "::error::gitleaks is not on PATH — nothing was scanned" >&2
  exit 1
fi
if ! command -v jq >/dev/null 2>&1; then
  echo "::error::jq is not on PATH — cannot read the gitleaks report" >&2
  exit 1
fi

# A fresh directory from mktemp, not a name built from the PID: a predictable path under
# a shared /tmp can be created first by someone else, and `mkdir -p` would reuse it.
probe_root="$(mktemp -d "${RUNNER_TEMP:-/tmp}/gitleaks-selftest.XXXXXX")"
trap 'rm -rf -- "$probe_root"' EXIT

fail=0

# Suppressions the scanned tree chooses for itself (measured with 8.30.1): gitleaks skips a
# finding on a line carrying its inline allow marker, and one whose fingerprint is in a
# root .gitleaksignore, read with no flag. A PR could add either to silence its own finding,
# and no config check sees it. Neither is used here, so either is a failure: one added
# later is seen and reviewed. The marker is assembled, because a line holding it is itself
# exempt from the scan. The history search uses the history scan's own options.
allow_marker="gitleaks"":allow"
if [ -e .gitleaksignore ]; then
  echo "::error::a root .gitleaksignore exists: its fingerprints suppress findings"
  fail=1
fi
marked="$(git log --all --full-history -m --text --format=%H -G "$allow_marker" | sort -u)"
if [ -n "$marked" ]; then
  echo "::error::$(printf '%s\n' "$marked" | grep -c .) commit(s) add or remove a line holding gitleaks' inline allow marker, first ${marked:0:12}: that line is exempt from the scan"
  fail=1
else
  echo "ok: no inline allow marker in history and no .gitleaksignore"
fi

# Runs gitleaks over a one-file directory and asserts which rules matched.
#   $1 label   $2 expected RuleID, or "" to expect no findings at all
#   $3 body    file content to scan
check() {
  # Declared separately: bash expands every word of a `local` command before
  # assigning any of them, so `dir="$probe_root/$label"` on one line would read an
  # unset $label and trip `set -u`.
  local label="$1"
  local want="$2"
  local body="$3"
  local dir="$probe_root/$label"
  local report="$probe_root/$label.json"

  mkdir -p "$dir"
  cp .gitleaks.toml "$dir/"
  printf '%s\n' "$body" > "$dir/probe.txt"

  # `|| true` because a detection exits 1 and `set -e` would abort here. The
  # verdict comes from the report, not the exit code — see note 2 above.
  gitleaks dir "$dir" --config "$dir/.gitleaks.toml" --no-banner --redact \
    --report-format json --report-path "$report" >/dev/null 2>&1 || true

  if [ ! -f "$report" ]; then
    echo "::error::probe '$label': gitleaks wrote no report — it did not run as expected"
    fail=1
    return
  fi

  local got
  got="$(jq -r '[.[].RuleID] | unique | join(",")' "$report")"

  if [ -z "$want" ]; then
    if [ -n "$got" ]; then
      echo "::error::probe '$label': expected no findings, got [$got] — the rules match too much"
      fail=1
    else
      echo "ok: probe '$label' found nothing, as it must"
    fi
    return
  fi

  case ",$got," in
    *",$want,"*) echo "ok: probe '$label' matched rule '$want', as it must" ;;
    *) echo "::error::probe '$label': expected rule '$want', got [${got:-none}] — .gitleaks.toml is not being applied"
       fail=1 ;;
  esac
}

# Both custom rules, so one rule being deleted or broken cannot hide behind the
# other. Assembled, not literal.
check internal-ip     real-internal-ip "$(printf 'SEARXNG_URL=http://10.10.%d.%d:8080' 1 42)"
check internal-domain internal-domain  "$(printf 'u = https://searxng.%s.me/x' tadmstr)"

# The control. Without it, a config that matched everything would look identical
# to one that works.
check clean "" "SEARXNG_URL=http://searxng:8080"

# A default rule, through every allowlist. The header and footer are split so this
# file never holds a PEM marker; the body is synthetic and long enough to match.
pem_head="-----BEGIN RSA PRIVATE"" KEY-----"
pem_tail="-----END RSA PRIVATE"" KEY-----"
pem_body="MIIEowIBAAKCAQEAx9Kq2mVb7TzR4nJ8pLw3sYd6HgF5cQa1BeN0"
pem_rest="x9Kq2mVb7TzR4nJ8pLw3sYd6HgF5cQa1BeN0x9Kq2mVb7TzR4nJ8pLw3sYd6"
# SC2016: the `${X}` is the probe. It must reach the file literally, unexpanded.
# shellcheck disable=SC2016
check key-dollar private-key \
  "$(printf 'KEY = """%s\n%s${X}%s\n%s"""' "$pem_head" "$pem_body" "$pem_rest" "$pem_tail")"
check key-placeholder private-key \
  "$(printf 'KEY = """%s\n%syour-domain%s\n%s"""' "$pem_head" "$pem_body" "$pem_rest" "$pem_tail")"

# --- History: the scan secret-scan.yml's history job runs --------------------------

history_log_opts="--all --full-history -m --text"
history_cmd="gitleaks git . --config .gitleaks.toml --no-banner --redact --verbose --log-opts=\"$history_log_opts\""
pr_fetch="git fetch --no-tags origin '+refs/pull/*/head:refs/remotes/origin/pull/*'"
workflow=.github/workflows/secret-scan.yml

# Exactly once each, as whole `run:` lines. grep -F, so nothing in them is a pattern.
for want in "run: $history_cmd" "run: $pr_fetch"; do
  n="$(grep -cxF -- "        $want" "$workflow" || true)"
  if [ "$n" != 1 ]; then
    echo "::error::$workflow: expected exactly one line '$want', found $n — the history scan is not the one this self-test proves"
    fail=1
  else
    echo "ok: $workflow runs '$want'"
  fi
done

# ...and inside the `history` job, from its `  history:` line to the next job key.
# A line that is right but sits in the shallow `tree` job scans one commit.
history_job="$(awk '/^  history:[[:space:]]*$/ {in_job = 1; print; next}
  in_job && /^  [^[:space:]#]/ {exit}
  in_job {print}' "$workflow")"
if [ -z "$history_job" ]; then
  echo "::error::$workflow: no \`history:\` job"
  fail=1
fi
fetch_at="$(printf '%s\n' "$history_job" | grep -nxF -- "        run: $pr_fetch" | cut -d: -f1 || true)"
scan_at="$(printf '%s\n' "$history_job" | grep -nxF -- "        run: $history_cmd" | cut -d: -f1 || true)"
selftest_at="$(printf '%s\n' "$history_job" | grep -nxF -- "        run: ./.github/scripts/gitleaks-selftest.sh" | cut -d: -f1 || true)"
if [ -z "$fetch_at" ] || [ -z "$scan_at" ] || [ -z "$selftest_at" ]; then
  echo "::error::$workflow: the history job must run the PR-head fetch, this self-test and the history scan itself"
  fail=1
elif [ "$fetch_at" -gt "$selftest_at" ] || [ "$selftest_at" -gt "$scan_at" ]; then
  echo "::error::$workflow: the history job must fetch PR heads, then run this self-test, then scan"
  fail=1
else
  echo "ok: the history job fetches PR heads, runs this self-test, then scans"
fi
# Comments skipped, so the job's own explanation can name the keys.
skip_keys="$(printf '%s\n' "$history_job" | grep -vE '^[[:space:]]*#' \
  | grep -nE '^[[:space:]]*(-[[:space:]]+)?(if|continue-on-error|shell):' || true)"
if [ -n "$skip_keys" ]; then
  echo "::error::$workflow: the history job carries a key that can keep it green with the scan off: ${skip_keys%%$'\n'*}"
  fail=1
else
  echo "ok: the history job has no if:, continue-on-error: or shell: key"
fi

# A throwaway repository holding .gitleaks.toml, for one history probe.
new_repo() {
  local dir="$probe_root/$1"
  mkdir -p "$dir"
  git -C "$dir" init -q -b main
  cp .gitleaks.toml "$dir/"
  git_in "$dir" add -A
  git_in "$dir" commit -qm base
}
git_in() {
  local dir="$1"
  shift
  git -C "$dir" -c user.email=selftest@example.invalid -c user.name=selftest \
    -c commit.gpgsign=false "$@"
}
# Commit $3 to $2 in repo $1, then remove it, so it exists only in history.
plant() {
  printf '%s\n' "$3" > "$1/$2"
  git_in "$1" add -A
  git_in "$1" commit -qm plant
  git_in "$1" rm -q "$2"
  git_in "$1" commit -qm removed
}

# Runs the history scan over repo $2 and asserts which rules matched.
#   $1 label   $2 repo   $3 expected RuleID, or ""   $4 --log-opts   $5 config (optional)
check_history() {
  local label="$1"
  local repo="$2"
  local want="$3"
  local log_opts="$4"
  local config="${5:-$repo/.gitleaks.toml}"
  local report="$probe_root/$label.json"
  gitleaks git "$repo" --config "$config" --no-banner --redact \
    --log-opts="$log_opts" --report-format json --report-path "$report" >/dev/null 2>&1 || true
  if [ ! -f "$report" ]; then
    echo "::error::history probe '$label': gitleaks wrote no report — it did not run as expected"
    fail=1
    return
  fi
  local got
  got="$(jq -r '[.[].RuleID] | unique | join(",")' "$report")"
  if [ -z "$want" ]; then
    if [ -n "$got" ]; then
      echo "::error::history probe '$label': expected no findings, got [$got]"
      fail=1
    else
      echo "ok: history probe '$label' found nothing, as it must"
    fi
    return
  fi
  case ",$got," in
    *",$want,"*) echo "ok: history probe '$label' matched rule '$want', as it must" ;;
    *) echo "::error::history probe '$label': expected rule '$want', got [${got:-none}]"
       fail=1 ;;
  esac
}

# A path .gitattributes marks -diff, holding a homelab-rule value. The attributes stay
# in the tree: git applies the checkout's attributes to every commit's diff.
new_repo nodiff
printf 'probe.json -diff\n' > "$probe_root/nodiff/.gitattributes"
git_in "$probe_root/nodiff" add .gitattributes
git_in "$probe_root/nodiff" commit -qm attrs
plant "$probe_root/nodiff" probe.json "$(printf 'SEARXNG_URL=http://10.10.%d.%d:8080' 1 42)"
check_history nodiff "$probe_root/nodiff" real-internal-ip "$history_log_opts"
check_history nodiff-without-text "$probe_root/nodiff" "" "${history_log_opts% --text}"

# A value that exists only in a hand-resolved merge conflict: neither parent holds it,
# so only `-m` makes git print the merge's diff. Removed afterwards, like the others.
new_repo merge
printf 'line\n' > "$probe_root/merge/conflict.txt"
git_in "$probe_root/merge" add conflict.txt
git_in "$probe_root/merge" commit -qm conflict-base
git_in "$probe_root/merge" checkout -qb side
printf 'side\n' > "$probe_root/merge/conflict.txt"
git_in "$probe_root/merge" commit -qam side
git_in "$probe_root/merge" checkout -q main
printf 'main\n' > "$probe_root/merge/conflict.txt"
git_in "$probe_root/merge" commit -qam main
# A conflict exits non-zero; `set -e` would abort here. The resolution is the plant.
git_in "$probe_root/merge" merge -q side >/dev/null 2>&1 || true
printf 'SEARXNG_URL=http://10.10.%d.%d:8080\n' 1 42 > "$probe_root/merge/conflict.txt"
git_in "$probe_root/merge" commit -qam resolved
git_in "$probe_root/merge" rm -q conflict.txt
git_in "$probe_root/merge" commit -qm removed
if [ "$(git -C "$probe_root/merge" rev-list --merges --count HEAD)" != 1 ]; then
  echo "::error::merge probe: the setup made no merge commit, so it proves nothing"
  fail=1
fi
check_history merge "$probe_root/merge" real-internal-ip "$history_log_opts"
check_history merge-without-m "$probe_root/merge" "" "${history_log_opts/ -m/}"

# The EasyList exemption: each value it names, read from .gitleaks.toml so none is
# written here. The rule only runs where one of its keywords appears, so the planted
# list carries one, as the real list does.
values="$(sed -nE "s/^ *'''\^([0-9a-f]{40})\\$''',?$/\1/p" .gitleaks.toml)"
if [ "$(printf '%s\n' "$values" | grep -c .)" != 2 ]; then
  echo "::error::expected 2 exempt EasyList values in .gitleaks.toml, found: $(printf '%s\n' "$values" | grep -c .)"
  fail=1
fi
i=0
for value in $values; do
  i=$((i + 1))
  new_repo "easylist-$i"
  plant "$probe_root/easylist-$i" list.txt "$(printf '! sourcegraph.com##.ad\n! Commit: %s' "$value")"
  check_history "easylist-$i-fresh-commit" "$probe_root/easylist-$i" \
    sourcegraph-access-token "$history_log_opts"
  # The other side: with this plant's commit listed in place of the first one, the
  # same value is excused. Without it, an exemption that never matched would pass.
  planted="$(git -C "$probe_root/easylist-$i" rev-parse HEAD~1)"
  listed="$(sed -nE 's/^ *"([0-9a-f]{40})",?$/\1/p' .gitleaks.toml | head -n 1)"
  sed "s/$listed/$planted/" .gitleaks.toml > "$probe_root/easylist-$i.toml"
  check_history "easylist-$i-listed-commit" "$probe_root/easylist-$i" "" \
    "$history_log_opts" "$probe_root/easylist-$i.toml"
done

if [ "$fail" != 0 ]; then
  echo "self-test failed: the scanner is not enforcing what this repo thinks it enforces" >&2
  exit 1
fi
echo "self-test: 2 custom rules and the private-key rule fired, control clean; the history"
echo "scan reads a -diff path and a merge resolution, and reports an exempt EasyList value"
echo "off its listed commits"
