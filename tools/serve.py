"""Lokaler Webserver für den Druck-Konfigurator (nur 127.0.0.1).

Wie `python -m http.server`, schickt aber "Cache-Control: no-store": Sonst mischt der Browser nach
einem Update alte und neue Skripte (beobachtet 2026-09-26: alte engine.js + neue panel.js → Fehler).
Aufruf: python tools/serve.py [PORT]
"""
import functools
import http.server
import json
import os
import sys
import threading
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import printer_scan  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


_scan_lock = threading.Lock()
_scan_cache = {"at": 0.0, "data": {}}
SCAN_CACHE_S = 30  # mehrere gleichzeitige Anfragen teilen sich einen Suchlauf


def scan_printers():
    with _scan_lock:
        if time.time() - _scan_cache["at"] > SCAN_CACHE_S:
            _scan_cache["data"] = printer_scan.find_printers()
            _scan_cache["at"] = time.time()
        return _scan_cache["data"]


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path.split("?")[0] == "/api/printers":
            try:
                body = json.dumps(scan_printers()).encode()
                self.send_response(200)
            except Exception as err:  # noqa: BLE001 - Fehler als Antwort melden, Server läuft weiter
                body = json.dumps({"error": str(err)}).encode()
                self.send_response(500)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    handler = functools.partial(NoCacheHandler, directory=ROOT)
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        print(f"Druck-Konfigurator unter http://127.0.0.1:{port}/ – Fenster offen lassen.")
        server.serve_forever()


if __name__ == "__main__":
    main()
