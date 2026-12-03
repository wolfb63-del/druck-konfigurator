"""Test der Druckersuche (tools/printer_scan.py) ohne Netz: Erkennung am Objektinhalt, Zuordnung je IP.
Aufruf: python tests/printer-scan.py"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools"))
import printer_scan as ps  # noqa: E402

fails = 0


def check(label, cond, detail=""):
    global fails
    print(("ok   " if cond else "FAIL ") + label + ("" if cond else f" - {detail}"))
    fails += 0 if cond else 1


U1 = ["extruder", "extruder1", "extruder2", "extruder3", "heater_bed"]
S1 = ["extruder", "heater_bed", "fan_generic box_fan"]
check("U1 wird an extruder1 erkannt", ps.classify(U1) == "snapmaker_u1")
check("Kobra S1 wird an box_fan erkannt", ps.classify(S1) == "kobra_s1")
check("fremdes Moonraker-Gerät wird nicht zugeordnet", ps.classify(["extruder", "heater_bed"]) is None)
check("leere Liste -> None", ps.classify([]) is None and ps.classify(None) is None)

# Netz nachgestellt: .138 = U1, .137 = S1, .50 = fremdes Gerät, .99 = Port offen aber keine Antwort
lists = {"10.0.0.138": U1, "10.0.0.137": S1, "10.0.0.50": ["extruder"]}
opened = set(lists) | {"10.0.0.99"}


def objlist(ip):
    if ip not in lists:
        raise OSError("keine Antwort")
    return lists[ip]


found = ps.find_printers("10.0.0", port_open=lambda ip: ip in opened, object_list=objlist)
check("Suchlauf ordnet beide Drucker ihrer neuen IP zu", found == {"snapmaker_u1": "10.0.0.138", "kobra_s1": "10.0.0.137"}, str(found))
check("nichts gefunden -> leeres Ergebnis", ps.find_printers("10.0.0", port_open=lambda ip: False, object_list=objlist) == {})
sys.exit(1 if fails else 0)
