'use strict';
/* Befunde des Prüf-Agenten vom 2026-12-03 (Export). Sollwerte aus Konstruktion und Datenblatt als feste Zahlen:
   1 Stützen: „nur kritische Bereiche“ aus (mit „an“ erzeugte Orca am 70°-Keil keine Stütze).
   2 Schwellenwinkel: Datenblatt zählt von der Senkrechten, Orca von der Waagerechten → Stufen safe/balanced/reduced/minimal
     = 45/45/50/55° senkrecht = 45/45/40/35 in der Datei.
   3 Erste-Schicht-Füllung wie Datenblatt „Füllung erste Schicht“: TPU max(15, 20) = 20.
   4 Fremde Geschwindigkeiten an Objekt und Teil einer übernommenen 3MF verschwinden.
   5 Gemischt: U1-Kopf mit TPU bekommt 800 mm/s² und 100 mm/s, die PLA-Köpfe behalten die Vorlage ("10000").
   6 TPU: Mindestschichtzeit eingeschaltet.
   7 TPU: Überhänge 15/12/10, Brücken 15/20. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const fflate = require('../vendor/fflate.min.js');

const ROOT = path.join(__dirname, '..');
const ctx = vm.createContext({ console, TextDecoder });
for (const f of ['util', 'data', 'stl', 'orient', 'holes', 'store', 'engine', 'orca-templates', 'colour-changes', 'export3mf', 'import'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const K = vm.runInContext('({makeGeom, compute, getMat, store, exportTemplate, build3mf, build3mfFromProject, importModels, supportChanges})', ctx);

let pass = 0, fail = 0;
function check(name, ok, detail) { if (ok) pass++; else { fail++; console.log('FEHLER ' + name + (detail !== undefined ? ': ' + detail : '')); } }

const pos = [];
const v = [[0,0,0],[20,0,0],[20,20,0],[0,20,0],[0,0,20],[20,0,20],[20,20,20],[0,20,20]];
[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]].forEach(t => t.forEach(i => pos.push(...v[i])));
const geom = K.makeGeom('würfel', new Float32Array(pos));
const compute = (printer, material, extra = {}) => K.compute({ printer, material, nozD: '0.4', nozM: 'steel_hardened', object: 'general', goal: 'balanced', load: 'medium', support: 'allow', supportLevel: 'balanced', thresh: '45', ...extra }, geom, { getMat: K.getMat, settings: K.store.settings });
const u1 = K.exportTemplate('snapmaker_u1', '0.4'), kobra = K.exportTemplate('kobra_s1', '0.4');
const read = (bytes, name) => fflate.strFromU8(fflate.unzipSync(bytes)[name]);
const settingsOf = bytes => JSON.parse(read(bytes, 'Metadata/project_settings.config'));
const tpu = compute('snapmaker_u1', 'tpu'), pla = compute('snapmaker_u1', 'pla');

// 1 + 2
for (const [level, want] of [['safe', 45], ['balanced', 45], ['reduced', 40], ['minimal', 35]]) {
  const m = new Map(K.supportChanges({ ...compute('snapmaker_u1', 'pla', { supportLevel: level }), supOn: true }).map(x => [x[1], x[2]]));
  check('Schwellenwinkel ' + level, Number(m.get('support_threshold_angle')) === want, m.get('support_threshold_angle') + ' statt ' + want);
  check('nur kritische Bereiche aus ' + level, Number(m.get('support_critical_regions_only')) === 0);
}
// 3, 6, 7
const s = settingsOf(K.build3mf(u1, tpu, geom, 1, fflate).bytes);
for (const [key, want] of [['initial_layer_infill_speed', '20'], ['overhang_2_4_speed', '15'], ['overhang_3_4_speed', '12'], ['overhang_4_4_speed', '10'], ['bridge_speed', '15'], ['internal_bridge_speed', '20']])
  check('TPU je Kopf ' + key, JSON.stringify(s[key]) === JSON.stringify(Array(4).fill(want)), JSON.stringify(s[key]));
check('TPU Mindestschichtzeit', s.slow_down_for_layer_cooling[1] === '1' && s.different_settings_to_system[2].includes('slow_down_for_layer_cooling'));
const sp = settingsOf(K.build3mf(u1, pla, geom, 0, fflate).bytes);
check('PLA ohne TPU-Brückenwerte', sp.bridge_speed === '50', JSON.stringify(sp.bridge_speed));
// 5: PLA Hauptteil Slot 1, TPU-Teil Slot 2
const mix = settingsOf(K.build3mf(u1, pla, [{ geom }, { geom, r: tpu, slot: 1 }], 0, fflate).bytes);
for (const [key, head0, head1] of [['default_acceleration', '10000', '800'], ['bridge_speed', '50', '15'], ['travel_speed', String(pla.m.travel), '100']]) {
  check('gemischt ' + key, Array.isArray(mix[key]) && mix[key][0] === head0 && mix[key][1] === head1 && mix[key][2] === head0, JSON.stringify(mix[key]));
  check('gemischt ' + key + ' gelistet', mix.different_settings_to_system[0].split(';').includes(key));
}
// 5 am Kobra (ein Kopf): TPU Hauptteil, PLA-Teil bekommt am Objekt die Vorlagenbeschleunigung zurück
const kt = compute('kobra_s1', 'tpu'), kp = compute('kobra_s1', 'pla');
const km = read(K.build3mf(kobra, kt, [{ geom }, { geom, r: kp, slot: 1 }], 0, fflate).bytes, 'Metadata/model_settings.config');
check('Kobra PLA-Teil Beschleunigung zurück', km.includes('key="default_acceleration" value="' + kobra.settings.default_acceleration + '"'));
// 4: fremde Werte an Objekt und Teil
const src = fflate.unzipSync(K.build3mf(u1, pla, geom, 0, fflate).bytes);
src['Metadata/model_settings.config'] = fflate.strToU8(fflate.strFromU8(src['Metadata/model_settings.config'])
  .replace(/(<object id="[^"]+">\n)/, '$1    <metadata key="outer_wall_acceleration" value="12000"/>\n    <metadata key="travel_jerk" value="99"/>\n')
  .replace(/(<part id="[^"]+" subtype="normal_part">\n)/, '$1      <metadata key="outer_wall_speed" value="300"/>\n'));
const imp = K.importModels([{ name: 'p.3mf', bytes: fflate.zipSync(src) }], fflate);
const jobs = imp.parts.map(p => ({ geom: K.makeGeom(p.name, p.pos), r: tpu, slot: 1, part: { objectId: p.objectId, instance: p.instance, plate: p.plate } }));
const res = K.build3mfFromProject(u1, tpu, jobs, 1, fflate, null, imp.threemf);
const ms = read(res.bytes, 'Metadata/model_settings.config');
check('fremde Beschleunigung entfernt', !ms.includes('12000') && !ms.includes('travel_jerk'));
check('fremder Teilwert entfernt', !ms.includes('value="300"'));
check('Hinweis genannt', res.notes.some(n => n.includes('outer_wall_speed')), res.notes.join(' | '));
check('Extruder bleibt', ms.includes('key="extruder" value="2"'));

console.log((fail ? 'FEHLER: ' + fail + ' von ' + (pass + fail) : 'OK: ' + pass + ' Prüfungen'));
process.exit(fail ? 1 : 0);
