'use strict';
/* Seitlicher Zusatzlüfter je Filament (gemeldet 2026-12-03: TPU-Druck am U1 lief mit 70 % Seitenlüfter aus der Vorlage).
   Sollwerte als feste Zahlen: TPU, PETG, ABS, ASA 0 %. PLA bekommt den Wert nicht überschrieben, in den Vorlagen
   (templates/*.3mf) steht dort für Slot 1: U1 "70", Kobra S1 "60". */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const fflate = require('../vendor/fflate.min.js');

const ROOT = path.join(__dirname, '..');
const ctx = vm.createContext({ console, TextDecoder });
for (const f of ['util', 'data', 'stl', 'orient', 'holes', 'store', 'engine', 'orca-templates', 'colour-changes', 'export3mf'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const K = vm.runInContext('({makeGeom, compute, getMat, store, exportTemplate, build3mf})', ctx);

let pass = 0, fail = 0;
function check(name, ok, detail) { if (ok) pass++; else { fail++; console.log('FEHLER ' + name + (detail !== undefined ? ': ' + detail : '')); } }

const pos = [];
const v = [[0,0,0],[20,0,0],[20,20,0],[0,20,0],[0,0,20],[20,0,20],[20,20,20],[0,20,20]];
[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]].forEach(t => t.forEach(i => pos.push(...v[i])));
const geom = K.makeGeom('würfel', new Float32Array(pos));
const compute = (printer, material) => K.compute({ printer, material, nozD: '0.4', nozM: 'steel_hardened', object: 'general', goal: 'balanced', load: 'medium', support: 'auto', supportLevel: 'balanced', thresh: '45' }, geom, { getMat: K.getMat, settings: K.store.settings });
const settingsOf = bytes => JSON.parse(fflate.strFromU8(fflate.unzipSync(bytes)['Metadata/project_settings.config']));
const listed = (s, slot) => s.different_settings_to_system[1 + slot].split(';').includes('additional_cooling_fan_speed');

for (const [printer, plaValue] of [['snapmaker_u1', '70'], ['kobra_s1', '60']]) {
  const tpl = K.exportTemplate(printer, '0.4');
  for (const material of ['tpu', 'petg', 'petg_hs', 'petg_cf', 'abs', 'asa']) {
    const s = settingsOf(K.build3mf(tpl, compute(printer, material), geom, 1, fflate).bytes);
    check(printer + ' ' + material + ' Seitenlüfter aus', s.additional_cooling_fan_speed[1] === '0', JSON.stringify(s.additional_cooling_fan_speed));
    check(printer + ' ' + material + ' steht in der Änderungsliste', listed(s, 1));
  }
  const pla = settingsOf(K.build3mf(tpl, compute(printer, 'pla'), geom, 0, fflate).bytes);
  check(printer + ' PLA Wert der Vorlage', pla.additional_cooling_fan_speed[0] === plaValue && !listed(pla, 0), JSON.stringify(pla.additional_cooling_fan_speed));
  // Zwei Materialien: der PLA-Slot behält seinen Wert, der TPU-Slot bekommt 0
  const mix = settingsOf(K.build3mf(tpl, compute(printer, 'pla'), [{ geom }, { geom, r: compute(printer, 'tpu'), slot: 1 }], 0, fflate).bytes);
  check(printer + ' gemischt', mix.additional_cooling_fan_speed[0] === plaValue && mix.additional_cooling_fan_speed[1] === '0', JSON.stringify(mix.additional_cooling_fan_speed));
}

console.log((fail ? 'FEHLER: ' + fail + ' von ' + (pass + fail) : 'OK: ' + pass + ' Prüfungen'));
process.exit(fail ? 1 : 0);
