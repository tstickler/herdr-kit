#!/bin/sh
# Checks setup_herdr's acli gating. Run: sh tests/herdr-setup.sh
set -u
repo="$(cd "$(dirname "$0")/.." && pwd)"
t=$(mktemp -d); trap 'rm -rf "$t"' EXIT
export HOME=$t/home; K=$t/kit; mkdir -p "$HOME/.config/herdr-app" "$t/bin" "$K"
cp -R "$repo/herdr" "$K/herdr"
# Stand-in for the sprint mod when it isn't in this checkout yet.
[ -d "$K/herdr/mods/sprint" ] || { mkdir "$K/herdr/mods/sprint"; echo '{}' > "$K/herdr/mods/sprint/mod.json"; }
app=$HOME/.config/herdr-app fails=0
fail() { echo "FAIL: $1"; fails=$((fails + 1)); }
. "$K/herdr/setup.sh"
# A PATH with the basics but no acli.
for c in sh cp rm mv mkdir date cat find sort xargs cksum basename dirname; do ln -sf "$(command -v $c)" "$t/bin/$c"; done
P=$t/bin

PATH=$P setup_herdr >/dev/null || fail "setup_herdr exited nonzero"
[ -d "$app/mods/changes-worktrees" ] || fail "changes-worktrees missing without acli"
[ ! -e "$app/mods/sprint" ] || fail "sprint installed without acli"
[ ! -e "$app/layouts/main-work.json" ] || fail "main-work installed without acli"
[ -e "$app/layouts/main-worktrees.json" ] || fail "main-worktrees missing"

printf '#!/bin/sh\n' > "$t/bin/acli"; /bin/chmod +x "$t/bin/acli"
PATH=$P setup_herdr >/dev/null || fail "setup_herdr exited nonzero"
[ -d "$app/mods/sprint" ] || fail "sprint missing with acli"
[ -e "$app/layouts/main-work.json" ] || fail "main-work missing with acli"

echo '{"mine":true}' > "$app/layouts/main-work.json"
PATH=$P setup_herdr >/dev/null || fail "setup_herdr exited nonzero"
[ "$(cat "$app/layouts/main-work.json")" = '{"mine":true}' ] || fail "main-work overwritten"

[ "$fails" -eq 0 ] && echo "ok: herdr setup" || exit 1
