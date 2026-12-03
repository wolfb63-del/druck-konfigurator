#!/usr/bin/env bash
# Startet den Druck-Konfigurator über einen lokalen Webserver (nur auf diesem Rechner erreichbar).
# Nötig für die Live-Abfrage der Filament-Belegung. Terminal schließen oder Strg+C = Server beenden.
set -e
PORT="${1:-8765}"
cd "$(dirname "$(readlink -f "$0")")"
command -v python3 >/dev/null || { echo "python3 nicht gefunden (sudo apt install python3)"; exit 1; }
URL="http://127.0.0.1:$PORT/index.html"
if (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then
  echo "Konfigurator läuft bereits."; xdg-open "$URL" >/dev/null 2>&1 || true; exit 0
fi
(sleep 1; xdg-open "$URL" >/dev/null 2>&1 || echo "Bitte im Browser öffnen: $URL") &
exec python3 tools/serve.py "$PORT"
