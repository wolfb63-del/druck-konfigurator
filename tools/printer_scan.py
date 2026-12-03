"""Sucht die Drucker im Heimnetz (nur lesend) – für den Konfigurator, wenn sich eine Drucker-IP geändert hat.

Prüft das eigene /24-Netz auf offenen Moonraker-Port 7125 und erkennt den Drucker am Inhalt der Objektliste
(gleiche Kennzeichen wie die Live-Abfrage in js/printer-link.js):
  Snapmaker U1  -> Objekt "extruder1" (vier Werkzeugköpfe)
  Kobra S1      -> Objekt "fan_generic box_fan"
Es werden ausschließlich GET-Anfragen gesendet, nie Steuerbefehle.
"""
import concurrent.futures
import json
import socket
import urllib.request

PORT = 7125


def classify(objects):
    """Objektliste (Moonraker /printer/objects/list) -> Konfigurator-Drucker-ID oder None."""
    objs = set(objects or [])
    if "extruder1" in objs:
        return "snapmaker_u1"
    if "fan_generic box_fan" in objs:
        return "kobra_s1"
    return None


def own_subnet():
    """Die ersten drei Stellen der eigenen LAN-Adresse (es wird kein Paket gesendet)."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 9))
        return ".".join(s.getsockname()[0].split(".")[:3])
    finally:
        s.close()


def _port_open(ip):
    try:
        with socket.create_connection((ip, PORT), timeout=0.8):
            return True
    except OSError:
        return False


def _object_list(ip):
    with urllib.request.urlopen(f"http://{ip}:{PORT}/printer/objects/list", timeout=4) as r:
        return json.load(r)["result"]["objects"]


def find_printers(subnet=None, port_open=_port_open, object_list=_object_list):
    """{id: ip} aller erkannten Drucker. Funktionen sind austauschbar, damit der Test kein Netz braucht."""
    net = subnet or own_subnet()
    hosts = [f"{net}.{i}" for i in range(2, 255)]
    with concurrent.futures.ThreadPoolExecutor(max_workers=64) as ex:
        opened = [h for h, ok in zip(hosts, ex.map(port_open, hosts)) if ok]
    found = {}
    for ip in opened:
        try:
            kind = classify(object_list(ip))
        except (OSError, ValueError, KeyError):
            continue
        if kind:
            found[kind] = ip
    return found
