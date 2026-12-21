#!/usr/bin/env bash
# Prova accesso-chatgpt.sh con un finto "gh": nessun segreto vero. Lo avvia controllo.yml.
set -euo pipefail
QUI="$(cd "$(dirname "$0")" && pwd)"; T="$(mktemp -d)"; mkdir "$T/bin"
cat > "$T/bin/gh" <<'GH'
#!/usr/bin/env bash
if [ "$1" = api ]; then echo "$FAKE_UPD"; else cat > "$SALVATO"; fi
GH
chmod +x "$T/bin/gh"
export PATH="$T/bin:$PATH" SALVATO="$T/salvato" GITHUB_REPOSITORY=x/y CODEX_HOME="$T/h" GH_TOKEN=finto
prova() { # nome, contenuto dopo la ricerca, data del segreto, salvataggio atteso (si/no)
  rm -rf "$T/h" "$T/salvato"
  CODEX_AUTH_JSON='{"tokens":{"refresh_token":"vecchio"}}' bash "$QUI/accesso-chatgpt.sh" apri
  [ -z "$2" ] || printf '%s' "$2" > "$T/h/auth.json"
  FAKE_UPD="$3" bash "$QUI/accesso-chatgpt.sh" salva
  if [ -f "$T/salvato" ]; then R=si; else R=no; fi
  [ "$R" = "$4" ] && echo "ok $1" || { echo "ERRORE $1: salvato=$R"; exit 1; }
}
NUOVO='{"tokens":{"refresh_token":"nuovo"}}'
prova "accesso invariato" "" 1000 no
prova "accesso rinnovato" "$NUOVO" 1000 si
[ "$(cat "$T/salvato")" = "$NUOVO" ] || { echo "ERRORE contenuto diverso"; exit 1; }
prova "AI cambiato nel frattempo" "$NUOVO" 9999999999 no
prova "file rovinato" '{"tokens":' 1000 no
