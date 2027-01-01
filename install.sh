#!/bin/sh
# Links this kit into place, so a `git pull` here updates every machine. Safe to re-run.
# A real file already in the way is moved aside to <file>.pre-herdr-kit, never deleted.
set -eu
K=$(cd "$(dirname "$0")" && pwd -P)

command -v jq >/dev/null || { echo "Install jq first: brew install jq"; exit 1; }
command -v hc >/dev/null || echo "Warning: hc is not on PATH. Add ~/.local/bin to PATH in ~/.zshrc."

link() {
  mkdir -p "$(dirname "$2")"
  if [ -L "$2" ] && [ "$(readlink "$2")" = "$1" ]; then echo "ok: $2"; return; fi
  if [ -e "$2" ] || [ -L "$2" ]; then mv "$2" "$2.pre-herdr-kit"; echo "moved aside: $2.pre-herdr-kit"; fi
  ln -s "$1" "$2"; echo "linked: $2"
}

link "$K/shared/commands" "$HOME/.config/herdr-kit/commands"
link "$K/harnesses.json" "$HOME/.config/herdr-kit/harnesses.json"
link "$K/shared/bin/herdr-notes" "$HOME/.local/bin/herdr-notes"
link "$K/shared/bin/herdr-resolve-workers" "$HOME/.local/bin/herdr-resolve-workers"
link "$K/shared/bin/herdr-pick-workers" "$HOME/.local/bin/herdr-pick-workers"
link "$K/shared/bin/herdr-clear-lead" "$HOME/.local/bin/herdr-clear-lead"

# Your Herdr look. Anything already set on this machine wins.
h="$HOME/.config/herdr-app/settings.json"
mkdir -p "$(dirname "$h")"
[ -f "$h" ] || echo '{}' > "$h"
jq -s '.[0] * .[1]' "$K/shared/herdr-settings.json" "$h" > "$h.tmp" && mv "$h.tmp" "$h"
echo "ok: $h"

# Keep the usual agent names in Herdr's app menu and honor customized launches.
register_launcher() {
  command -v "$1" >/dev/null 2>&1 || return 0
  programs="$HOME/.config/herdr-app/programs.json"
  [ -f "$programs" ] || echo '{}' > "$programs"
  jq --arg harness "$1" --arg launcher "$HOME/.local/bin/herdr-$1" '
    .programs[$harness].run //= [$launcher]
  ' "$programs" > "$programs.tmp"
  mv "$programs.tmp" "$programs"
}

. "$K/claude/setup.sh"
. "$K/codex/setup.sh"
. "$K/antigravity/setup.sh"
. "$K/herdr/setup.sh"
setup_claude
setup_codex
setup_antigravity
setup_herdr

# Use the same names when typing into Herdr's interactive shells.
link "$K/shell-launchers.sh" "$HOME/.config/herdr-kit/shell-launchers.sh"
configure_shell() {
  if [ -f "$1" ] && grep -qF '# Herdr Kit launchers' "$1"; then return; fi
  mkdir -p "$(dirname "$1")"
  cat >> "$1" <<'EOF'

# Herdr Kit launchers
if [ -n "${BASH_VERSION:-}${ZSH_VERSION:-}" ] && [ -n "${HC_TERMINAL_ID:-}" ] &&
    [ -r "$HOME/.config/herdr-kit/shell-launchers.sh" ]; then
  . "$HOME/.config/herdr-kit/shell-launchers.sh"
fi
EOF
  echo "ok: $1"
}
login_shell=${SHELL:-}
case ${login_shell##*/} in
  zsh) configure_shell "${ZDOTDIR:-$HOME}/.zshrc" ;;
  bash)
    configure_shell "$HOME/.bashrc"
    login_profile="$HOME/.bash_profile"
    if [ ! -e "$login_profile" ]; then
      if [ -e "$HOME/.bash_login" ]; then login_profile="$HOME/.bash_login"
      elif [ -e "$HOME/.profile" ]; then login_profile="$HOME/.profile"
      fi
    fi
    configure_shell "$login_profile"
    ;;
esac

echo "Done. Project notes go in <project>/.claude/herdr/<role>.md; see README.md."
