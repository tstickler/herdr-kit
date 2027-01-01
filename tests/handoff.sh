#!/bin/sh
# Checks herdr-handoff.sh's limits and roles with a stub hc. Run: sh tests/handoff.sh
set -u
hook="$(cd "$(dirname "$0")/.." && pwd)/shared/hooks/herdr-handoff.sh"
d=$(mktemp -d); trap 'rm -rf "$d"' EXIT
export HOME=$d HC_TERMINAL_ID=t1 PATH="$d:$PATH"
unset HERDR_HANDOFF_SOFT HERDR_HANDOFF_HARD HERDR_LEAD_HANDOFF_SOFT HERDR_LEAD_HANDOFF_HARD
printf '#!/bin/sh\n[ "$1" = get ] && cat "%s/info" || echo "$@" >> "%s/calls"\n' "$d" "$d" > "$d/hc"; chmod +x "$d/hc"
worker='{"parent":"t9","labels":{}}'; lead='{"parent":null,"labels":{"lead":"s1"}}'
fails=0

claude() { echo "{\"type\":\"assistant\",\"message\":{\"usage\":{\"input_tokens\":$1}}}" > "$d/log"; }
codex() { echo "{\"type\":\"event_msg\",\"payload\":{\"type\":\"token_count\",\"info\":{\"last_token_usage\":{\"input_tokens\":$1},\"model_context_window\":$2}}}" > "$d/log"; }
check() { # check <name> <info> <text the message must hold, or "" for no message>; fresh=1 forgets earlier messages
  [ "${fresh:-1}" = 1 ] && rm -rf "$d/.local"
  echo "$2" > "$d/info"
  out=$(echo "{\"transcript_path\":\"$d/log\",\"session_id\":\"s1\"}" | sh "$hook" | jq -r .hookSpecificOutput.additionalContext)
  if [ -z "$3" ]; then [ -z "$out" ]; else case $out in *"$3"*) ;; *) false ;; esac; fi ||
    { echo "FAIL: $1 -> '$out'"; fails=$((fails + 1)); }
}

claude 399999; check "worker below soft" "$worker" ""
claude 400000; check "worker soft" "$worker" "until your next stopping point"
fresh=0;       check "worker soft only once" "$worker" ""
claude 500000; check "worker hard after soft" "$worker" "hand off now"
               check "worker hard only once" "$worker" ""
fresh=1;       check "worker reports to its parent" "$worker" "hc send t9"
claude 499999; check "lead below soft" "$lead" ""
claude 500000; check "lead soft" "$lead" "Clearing your own session"
claude 600000; check "lead hard" "$lead" "hand off now"
claude 900000; check "ordinary session" '{"parent":null,"labels":{}}' ""
               check "lead label from an earlier session" '{"parent":null,"labels":{"lead":"s0"}}' ""
claude 1; check "new lead, small context" '{"parent":null,"labels":{"lead":"new"}}' ""
[ "$(cat "$d/calls")" = "label t1 lead=s1" ] || { echo "FAIL: new lead not claimed"; fails=$((fails + 1)); }
codex 400000 828400; check "Codex lead below soft" "$lead" ""
codex 500000 828400; check "Codex lead soft" "$lead" "Clearing your own session"
codex 155039 258400; check "small window below 60%" "$worker" ""
codex 155040 258400; check "small window at 60%" "$worker" "soft limit 155040, hard limit 206720"
codex 400000 828400; check "large window" "$worker" "soft limit 400000, hard limit 500000"

[ "$fails" -eq 0 ] && echo "ok" || exit 1
