#!/bin/bash
# Startet den Druck-Konfigurator unter macOS (Doppelklick im Finder oder Aufruf im Terminal).
# Lokaler Webserver, nur auf diesem Mac erreichbar; nötig für die Live-Abfrage der Filament-Belegung.
# Fenster schließen oder Strg+C = Server beenden.
# Aufruf im Terminal: "./Konfigurator starten.command" [PORT]
# Muss mit der Bash 3.2 von macOS laufen.

PORT="${1:-8765}"
URL="http://127.0.0.1:$PORT/index.html"

# Meldung stehen lassen, bis sie gelesen ist (nur wenn jemand davor sitzt).
abbruch() {
  echo
  echo "$1"
  if [ -t 0 ]; then read -r -p "Eingabetaste zum Beenden … "; fi
  exit 1
}

# Läuft auf dem Port schon dieser Konfigurator?
laeuft() {
  curl -s --max-time 2 "$URL" 2>/dev/null | grep -q '<title>Druck-Konfigurator</title>'
}

cd "$(dirname "$0")" || abbruch "Projektordner nicht gefunden."
[ -f tools/serve.py ] || abbruch "tools/serve.py fehlt. Das Startskript muss im Projektordner neben index.html liegen."

case "$PORT" in
  *[!0-9]*) abbruch "Ungültiger Port: $PORT" ;;
esac

if laeuft; then
  echo "Konfigurator läuft bereits."
  open "$URL" || echo "Bitte im Browser öffnen: $URL"
  exit 0
fi

if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  abbruch "Port $PORT ist von einem anderen Programm belegt. Dieses beenden oder im Terminal einen anderen Port angeben: \"./Konfigurator starten.command\" 8766"
fi

# python3 tatsächlich ausführen: /usr/bin/python3 existiert auch ohne installiertes Python (nur Platzhalter).
python3 -c 'import sys; sys.exit(sys.version_info < (3, 8))' 2>/dev/null ||
  abbruch "Python 3.8 oder neuer wurde nicht gefunden. Installation: https://www.python.org/downloads/macos/"

echo "Druck-Konfigurator wird gestartet: $URL"
echo "Dieses Fenster offen lassen. Strg+C beendet den Server."

# Browser erst öffnen, wenn der Server antwortet. $$ ist nach "exec" die PID des Servers.
(
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do
    sleep 0.5
    kill -0 $$ 2>/dev/null || exit 0
    if laeuft; then
      open "$URL" || echo "Bitte im Browser öffnen: $URL"
      exit 0
    fi
  done
  echo "Der Server antwortet nicht. Bitte im Browser öffnen: $URL"
) &

exec python3 tools/serve.py "$PORT"
