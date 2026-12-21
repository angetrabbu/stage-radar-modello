#!/usr/bin/env bash
# Accesso ChatGPT (abbonamento) sul server di GitHub, come da guida OpenAI "Maintain Codex
# account auth in CI/CD": si ripristina auth.json, si usa Codex, si salva il file rinnovato.
#   accesso-chatgpt.sh apri     prima della ricerca (CODEX_AUTH_JSON)
#   accesso-chatgpt.sh salva    dopo la ricerca (GH_TOKEN = chiave GitHub dell'app)
set -euo pipefail
AUTH="$CODEX_HOME/auth.json"
SEED="$CODEX_HOME/seed"
case "$1" in
  apri)
    [ -n "${CODEX_AUTH_JSON:-}" ] || exit 0
    mkdir -p "$CODEX_HOME"; chmod 700 "$CODEX_HOME"
    printf '%s' "$CODEX_AUTH_JSON" > "$AUTH"; chmod 600 "$AUTH"
    # I codici dentro il file vanno nascosti nei registri anche singolarmente.
    jq -r '.tokens // {} | .[] | strings | select(length > 20)' "$AUTH" 2>/dev/null | sed 's/^/::add-mask::/' || true
    sha256sum "$AUTH" | cut -d' ' -f1 > "$SEED"
    date -u +%s > "$SEED.ora"
    ;;
  salva)
    [ -f "$AUTH" ] && [ -f "$SEED" ] || exit 0
    jq -r '.tokens // {} | .[] | strings | select(length > 20)' "$AUTH" 2>/dev/null | sed 's/^/::add-mask::/' || true
    [ "$(sha256sum "$AUTH" | cut -d' ' -f1)" != "$(cat "$SEED")" ] || { echo "Accesso ChatGPT invariato."; exit 0; }
    jq -e '(.tokens.refresh_token // "") != ""' "$AUTH" >/dev/null || { echo "::warning::auth.json non valido: non lo salvo."; exit 0; }
    [ -n "${GH_TOKEN:-}" ] || { echo "::warning::Manca la chiave GitHub: ricollega ChatGPT dall'app."; exit 1; }
    # Se nel frattempo l'AI è stato cambiato o scollegato dall'app, non sovrascriverlo.
    QUANDO=$(gh api "repos/$GITHUB_REPOSITORY/actions/secrets/CODEX_AUTH_JSON" --jq '.updated_at | fromdateiso8601')
    [ "$QUANDO" -le "$(cat "$SEED.ora")" ] || { echo "AI cambiato durante la ricerca: non sovrascrivo."; exit 0; }
    gh secret set CODEX_AUTH_JSON --repo "$GITHUB_REPOSITORY" < "$AUTH"
    echo "Accesso ChatGPT rinnovato e salvato."
    ;;
esac
