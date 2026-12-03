'use strict';
/* Orca 2.5 speichert Filamentwerte je Düsenvariante (Kobra S1: 6 Einträge je Filament, U1: 2). Der Export muss die
   Werte eines Slots an die Position der Variante „Direct Drive Standard“ schreiben, nicht an Position = Slot-Nummer.
   Sollpositionen stammen aus den von Orca gespeicherten Dateien und den daraus erzeugten G-Codes (2026-11-05):
   Kobra Slot 3 → Eintrag 12 (G-Code nutzte dort 255 °C), U1 Slot 3 → Eintrag 4 (G-Code nutzte 235 °C).
   Sollwerte der Werte: r.nozzle / r.m.flow aus dem Datenblatt, nicht aus der Ausgabe des Codes. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const fflate = require('../vendor/fflate.min.js');

const ROOT = path.join(__dirname, '..');
const ctx = vm.createContext({ console, TextDecoder });
for (const f of ['util', 'data', 'stl', 'orient', 'holes', 'store', 'engine', 'orca-templates', 'orca-plates', 'plate-fit', 'colour-changes', 'export3mf'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const K = vm.runInContext('({makeGeom, compute, getMat, store, exportTemplate, build3mf})', ctx);

let pass = 0, fail = 0;
function check(name, ok, detail) { if (ok) pass++; else { fail++; console.log('FEHLER ' + name + (detail !== undefined ? ': ' + detail : '')); } }

const pos = [];
const v = [[0,0,0],[20,0,0],[20,20,0],[0,20,0],[0,0,20],[20,0,20],[20,20,20],[0,20,20]];
[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]].forEach(t => t.forEach(i => pos.push(...v[i])));
const geom = K.makeGeom('würfel', new Float32Array(pos));
const base = { nozD: '0.4', nozM: 'steel_hardened', material: 'petg', object: 'general', goal: 'balanced', load: 'medium', support: 'auto', supportLevel: 'balanced', thresh: '45' };

/* Die mitgelieferten Vorlagen haben einen Eintrag je Slot. Das Orca-2.5-Layout wird daraus nachgebaut:
   stride Einträge je Filament, „Direct Drive Standard“ als erste Variante, die übrigen mit eigener Markierung. */
const VARIANT_KEYS = ['nozzle_temperature', 'nozzle_temperature_initial_layer', 'filament_flow_ratio', 'fan_min_speed', 'fan_max_speed', 'filament_max_volumetric_speed', 'pressure_advance'];
function withVariants(tpl, stride) {
  const settings = JSON.parse(JSON.stringify(tpl.settings));
  const spread = (arr, make) => arr.flatMap((x, f) => Array.from({ length: stride }, (_, v) => make(x, f, v)));
  for (const key of VARIANT_KEYS) settings[key] = spread(settings[key], (x, f, v) => v ? 'v' + f + '-' + v : x);
  settings.filament_extruder_variant = spread(settings.filament_settings_id, (x, f, v) => v ? 'Variante ' + v : 'Direct Drive Standard');
  settings.printer_extruder_variant = ['Direct Drive Standard'];
  return { ...tpl, settings };
}

// [Drucker, Slot (0-basiert), Einträge je Filament, erwartete Position]
for (const [printer, slot, stride, at] of [['kobra_s1', 2, 6, 12], ['snapmaker_u1', 2, 2, 4], ['kobra_s1', 0, 6, 0], ['snapmaker_u1', 3, 2, 6], ['kobra_s1', 2, 1, 2], ['snapmaker_u1', 3, 1, 3]]) {
  const r = K.compute({ ...base, printer }, geom, { getMat: K.getMat, settings: K.store.settings });
  const shipped = K.exportTemplate(printer, '0.4');
  const tpl = stride > 1 ? withVariants(shipped, stride) : shipped;
  const res = K.build3mf(tpl, r, [{ geom, slot, r, part: {} }], slot, fflate, null);
  const s = JSON.parse(fflate.strFromU8(fflate.unzipSync(res.bytes)['Metadata/project_settings.config']));
  const t = tpl.settings, tag = printer + ' Slot ' + (slot + 1) + ': ';
  check(tag + 'Vorlage hat ' + stride + ' Einträge je Filament', t.nozzle_temperature.length === 4 * stride, t.nozzle_temperature.length);
  check(tag + 'Düse an Position ' + at, s.nozzle_temperature[at] === String(r.nozzle), s.nozzle_temperature[at] + ' ≠ ' + r.nozzle);
  check(tag + 'Düse erste Schicht an Position ' + at, s.nozzle_temperature_initial_layer[at] === String(r.nozzle), s.nozzle_temperature_initial_layer[at]);
  check(tag + 'Fluss an Position ' + at, Number(s.filament_flow_ratio[at]) === Number(r.m.flow), s.filament_flow_ratio[at] + ' ≠ ' + r.m.flow);
  // alle übrigen Einträge bleiben wie in der Vorlage (auch die falsche Position „= Slot-Nummer“)
  for (const key of VARIANT_KEYS)
    check(tag + key + ': übrige Einträge unverändert', s[key].every((x, i) => i === at || x === t[key][i]), key);
  check(tag + 'Länge der Listen unverändert', s.nozzle_temperature.length === t.nozzle_temperature.length);
  // Schlüssel mit einem Eintrag je Slot bleiben bei Position = Slot
  check(tag + 'Filamenttyp an Position = Slot', s.filament_type[slot] === 'PETG', s.filament_type[slot]);
}

console.log(fail ? 'FEHLER: ' + fail + ' von ' + (pass + fail) : 'OK: ' + pass + ' Prüfungen');
process.exit(fail ? 1 : 0);
