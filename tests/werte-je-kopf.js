'use strict';
/* Geschwindigkeiten und Beschleunigungen je Druckkopf (gemeldet 2026-12-03): Beim U1 mit TPU in Slot 2 stand im
   G-Code outer_wall_speed = 15,200,200,200 – der exportierte Einzelwert galt nur für Kopf 1.
   Sollwerte aus der Konstruktion: Der U1 hat 4 Druckköpfe, der Kobra S1 einen. Das TPU-Datenblatt gibt 800 mm/s²
   Beschleunigung und 100 mm/s Leerfahrt vor; die Vorlage (templates/snapmaker_u1_0.4.3mf) hat support_speed "150"
   und default_acceleration "10000". Geschwindigkeiten: jeder Kopf wie der berechnete Wert des Teils. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const fflate = require('../vendor/fflate.min.js');

const ROOT = path.join(__dirname, '..');
const ctx = vm.createContext({ console, TextDecoder });
for (const f of ['util', 'data', 'stl', 'orient', 'holes', 'store', 'engine', 'orca-templates', 'colour-changes', 'export3mf', 'import'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const K = vm.runInContext('({makeGeom, compute, getMat, store, exportTemplate, build3mf, buildProjectSettings, build3mfFromProject, importModels})', ctx);

let pass = 0, fail = 0;
function check(name, ok, detail) { if (ok) pass++; else { fail++; console.log('FEHLER ' + name + (detail !== undefined ? ': ' + detail : '')); } }

const pos = [];
const v = [[0,0,0],[20,0,0],[20,20,0],[0,20,0],[0,0,20],[20,0,20],[20,20,20],[0,20,20]];
[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]].forEach(t => t.forEach(i => pos.push(...v[i])));
const geom = K.makeGeom('würfel', new Float32Array(pos));
const base = { nozD: '0.4', object: 'general', goal: 'balanced', load: 'medium', support: 'auto', supportLevel: 'balanced', thresh: '45' };
const compute = (printer, nozM, material) => K.compute({ ...base, printer, nozM, material }, geom, { getMat: K.getMat, settings: K.store.settings });
const settingsOf = zip => JSON.parse(fflate.strFromU8(zip['Metadata/project_settings.config']));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const four = x => Array(4).fill(String(x));

function checkTpu(label, s, r) {
  for (const [key, want] of [['default_acceleration', 800], ['outer_wall_acceleration', 800], ['inner_wall_acceleration', 800],
    ['internal_solid_infill_acceleration', 800], ['sparse_infill_acceleration', 800], ['top_surface_acceleration', 800], ['travel_speed', 100],
    ['outer_wall_speed', r.sp_outer], ['inner_wall_speed', r.sp_inner], ['sparse_infill_speed', r.sp_fill],
    ['internal_solid_infill_speed', r.sp_fill], ['top_surface_speed', r.top], ['gap_infill_speed', r.m.gap], ['initial_layer_speed', r.m.first]])
    check(label + ' ' + key, same(s[key], four(want)), JSON.stringify(s[key]) + ' statt 4 × ' + want);
  check(label + ' print_extruder_id', same(s.print_extruder_id, ['1', '2', '3', '4']), JSON.stringify(s.print_extruder_id));
  check(label + ' print_extruder_variant', same(s.print_extruder_variant, Array(4).fill('Direct Drive Standard')), JSON.stringify(s.print_extruder_variant));
  check(label + ' nicht berechneter Wert bleibt', s.support_speed === '150', JSON.stringify(s.support_speed));
}

// U1, TPU in Slot 2: neue 3MF und übernommene 3MF
const tpu = compute('snapmaker_u1', 'steel_stainless', 'tpu');
const tpl = K.exportTemplate('snapmaker_u1', '0.4');
const out = fflate.unzipSync(K.build3mf(tpl, tpu, geom, 1, fflate).bytes);
checkTpu('Neue 3MF', settingsOf(out), tpu);

const source = K.importModels([{ name: 'p.3mf', bytes: K.build3mf(tpl, tpu, geom, 0, fflate).bytes }], fflate);
const jobs = source.parts.map(p => ({ geom: K.makeGeom(p.name, p.pos), r: tpu, slot: 1, part: { objectId: p.objectId, instance: p.instance, plate: p.plate } }));
const again = K.build3mfFromProject(tpl, tpu, jobs, 1, fflate, null, source.threemf);
checkTpu('Übernommene 3MF', settingsOf(fflate.unzipSync(again.bytes)), tpu);

// Die Rechnung selbst bleibt bei Einzelwerten (Dialog, Objekt-Einstellungen)
check('buildProjectSettings liefert Einzelwerte', K.buildProjectSettings(tpl, tpu, 1).settings.travel_speed === '100');
check('Vorlage unverändert', tpl.settings.travel_speed !== '100' && !Array.isArray(tpl.settings.travel_speed));

// PLA gibt keine Beschleunigung vor: der Vorlagenwert bleibt unangetastet, die Geschwindigkeiten gelten je Kopf
const pla = compute('snapmaker_u1', 'steel_stainless', 'pla');
const sp = settingsOf(fflate.unzipSync(K.build3mf(tpl, pla, geom, 2, fflate).bytes));
check('PLA Beschleunigung aus der Vorlage', sp.default_acceleration === '10000', JSON.stringify(sp.default_acceleration));
check('PLA Außenwand je Kopf', same(sp.outer_wall_speed, four(pla.sp_outer)), JSON.stringify(sp.outer_wall_speed));

// Ein Druckkopf: alles bleibt Einzelwert
const kobra = compute('kobra_s1', 'steel_hardened', 'tpu');
const sk = settingsOf(fflate.unzipSync(K.build3mf(K.exportTemplate('kobra_s1', '0.4'), kobra, geom, 1, fflate).bytes));
check('Kobra S1 Einzelwerte', sk.travel_speed === '100' && sk.default_acceleration === '800' && same(sk.print_extruder_id, ['1']), JSON.stringify([sk.travel_speed, sk.default_acceleration, sk.print_extruder_id]));

console.log((fail ? 'FEHLER: ' + fail + ' von ' + (pass + fail) : 'OK: ' + pass + ' Prüfungen'));
process.exit(fail ? 1 : 0);
