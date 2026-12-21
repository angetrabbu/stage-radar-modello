#!/usr/bin/env bash
# Installa sul server di GitHub solo il programma dell'AI collegato.
# HA_CLAUDE / HA_CHATGPT: "true" se il segreto esiste (qui non arrivano i codici).
set -euo pipefail
if [ "${HA_CLAUDE:-}" = "true" ]; then
  npm install -g @anthropic-ai/claude-code --no-audit --no-fund
elif [ "${HA_CHATGPT:-}" = "true" ]; then
  # bubblewrap: la gabbia che limita i comandi di Codex. poppler-utils: legge il testo del CV.
  sudo apt-get update -qq
  sudo apt-get install -y -qq bubblewrap poppler-utils apparmor-profiles >/dev/null
  EXTRA=/usr/share/apparmor/extra-profiles/bwrap-userns-restrict
  if [ -f "$EXTRA" ] && [ ! -f /etc/apparmor.d/bwrap-userns-restrict ]; then
    sudo install -m 0644 "$EXTRA" /etc/apparmor.d/bwrap-userns-restrict
    sudo apparmor_parser -r /etc/apparmor.d/bwrap-userns-restrict || true
  fi
  if ! bwrap --unshare-user --unshare-net --ro-bind / / true 2>/dev/null; then
    sudo sysctl -q -w kernel.apparmor_restrict_unprivileged_userns=0
  fi
  # Versione fissa: i permessi di Codex sono ancora in beta e possono cambiare.
  npm install -g @openai/codex@0.179.0 --no-audit --no-fund
fi
