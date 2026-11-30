#!/bin/sh
# Checks herdr-pick-workers against made-up usage. Run: sh tests/pick-workers.sh
set -u
pick="$(cd "$(dirname "$0")/.." && pwd)/shared/bin/herdr-pick-workers"
f=$(mktemp); h=$(mktemp -d); trap 'rm -rf "$f" "$h"' EXIT
# A HOME without harnesses.json, so no local "paused" flag leaks in.
export HOME=$h
later=$(( $(date +%s) + 3600 )); past=$(( $(date +%s) - 60 )); fails=0

# usage <claude 5h> <codex 5h> <agy 5h>: weekly is 1% everywhere; "null" leaves a provider unknown.
usage() {
  ps() { [ "$1" = null ] && echo null || echo "{\"primary\":{\"used_percent\":$1,\"resets_at\":$later},\"secondary\":{\"used_percent\":1,\"resets_at\":$later}}"; }
  c=null; [ "$1" = null ] || c="{\"five_hour\":$1,\"seven_day\":1,\"five_hour_resets_at\":$later,\"seven_day_resets_at\":$later}"
  echo "{\"claude\":$c,\"codex\":$(ps "$2"),\"antigravity\":$(ps "$3")}" > "$f"
}
check() { # check <expected provider> <args...>
  want=$1; shift
  got=$(HERDR_USAGE_JSON=$f sh "$pick" "$@" 2>/dev/null | cut -f1)
  [ "$got" = "$want" ] || { echo "FAIL: $* -> '$got', want '$want' ($(cat "$f"))"; fails=$((fails + 1)); }
}

usage 10 30 20;    check claude writer; check antigravity reader --writer claude
usage 10 90 20;    check antigravity reader --writer claude
usage 10 90 95;    check claude reader --writer claude
usage 90 30 20;    check antigravity writer; check codex reader --writer antigravity
usage 92 90 95;    check codex writer; check codex reader --writer cc
usage 90 90 95;    check claude writer
usage 10 null 20;  check antigravity reader --writer claude
usage null null null; check claude writer; check codex reader --writer claude
usage 10 30 20;    check codex reader --writer claude --skip agy; check claude reader --writer claude --skip cx,agy
usage 10 30 20;    check "" reader --writer claude --skip cc,cx,agy
HERDR_USAGE_JSON=$f sh "$pick" writer --skip cc,cx,agy >/dev/null 2>&1; [ $? -eq 1 ] || { echo "FAIL: all skipped should exit 1"; fails=$((fails + 1)); }
# A 5h window past its reset counts as 0%.
echo "{\"codex\":{\"primary\":{\"used_percent\":99,\"resets_at\":$past},\"secondary\":{\"used_percent\":1,\"resets_at\":$later}},\"antigravity\":{\"primary\":{\"used_percent\":20,\"resets_at\":$later}}}" > "$f"
check codex reader --writer claude
echo 'not json' > "$f"; check claude writer; check codex reader --writer claude
# A paused harness is never picked, even with the most room.
mkdir -p "$h/.config/herdr-kit"; echo '{"antigravity":{"paused":true}}' > "$h/.config/herdr-kit/harnesses.json"
usage 90 30 20;    check codex writer; check codex reader --writer claude

[ "$fails" -eq 0 ] && echo "ok: herdr-pick-workers" || exit 1
