'use strict';
/* Druckplatte im 3MF-Export: Plattentyp (curr_bed_type) und Temperaturfeld der gewählten Platte.
   Sollwerte aus der Vorlage (templates/*.3mf, Kobra S1 (neutrale Vorlage): curr_bed_type "High Temp Plate")
   und aus dem Datenblatt des Materials (r.m.bed), nicht aus der Ausgabe des Codes abgeleitet. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const fflate = require('../vendor/fflate.min.js');

const ROOT = path.join(__dirname, '..');
const ctx = vm.createContext({ console, TextDecoder });
for (const f of ['util', 'data', 'stl', 'orient', 'holes', 'store', 'engine', 'orca-templates', 'orca-plates', 'plate-fit', 'colour-changes', 'export3mf'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const K = vm.runInContext('({makeGeom, compute, getMat, store, exportTemplate, build3mf, buildProjectSettings, slotPlan})', ctx);

let pass = 0, fail = 0;
function check(name, ok, detail) { if (ok) pass++; else { fail++; console.log('FEHLER ' + name + (detail !== undefined ? ': ' + detail : '')); } }

// Würfel 20 mm als STL-Dreiecke
const pos = [];
const v = [[0,0,0],[20,0,0],[20,20,0],[0,20,0],[0,0,20],[20,0,20],[20,20,20],[0,20,20]];
[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]].forEach(t => t.forEach(i => pos.push(...v[i])));
const geom = K.makeGeom('würfel', new Float32Array(pos));
const base = { printer: 'kobra_s1', nozD: '0.4', nozM: 'steel_hardened', material: 'petg', object: 'general', goal: 'balanced', load: 'medium', support: 'auto', supportLevel: 'balanced', thresh: '45' };

function exportWith(plate, snapshot) {
  const r = K.compute(base, geom, { getMat: K.getMat, settings: K.store.settings });
  if (plate) r.plateType = plate;
  const tpl = K.exportTemplate('kobra_s1', '0.4');
  const res = K.build3mf(tpl, r, [{ geom }], 0, fflate, null);
  const s = JSON.parse(fflate.strFromU8(fflate.unzipSync(res.bytes)['Metadata/project_settings.config']));
  return { r, s, res };
}

const bedWanted = String(K.compute(base, geom, { getMat: K.getMat, settings: K.store.settings }).m.bed);

// 1) Ohne Auswahl: wie bisher – Plattentyp der Vorlage, Temperatur in allen vier Feldern
let a = exportWith('');
check('ohne Auswahl: Plattentyp aus Vorlage', a.s.curr_bed_type === 'High Temp Plate', a.s.curr_bed_type);
['hot_plate_temp', 'textured_plate_temp', 'cool_plate_temp', 'eng_plate_temp'].forEach(k =>
  check('ohne Auswahl: ' + k, a.s[k][0] === bedWanted, a.s[k][0]));
check('ohne Auswahl: keine Plattenänderung gemeldet', !a.res.changes.some(c => c.key === 'curr_bed_type'));

// 2) Cool Plate: Typ gesetzt, nur cool_plate_temp (+ erste Schicht) bekommt den Datenblattwert, die anderen bleiben wie in der Vorlage
const tplS = K.exportTemplate('kobra_s1', '0.4').settings;
a = exportWith('cool');
check('cool: Plattentyp', a.s.curr_bed_type === 'Cool Plate', a.s.curr_bed_type);
// Orca-Profil „Anycubic PETG @Anycubic Kobra S1 0.4 nozzle“: cool 55, eng 0, hot 70, textured 70 (Sollwerte, in tests/plattenwahl.js gegen die Profile geprüft)
check('cool: cool_plate_temp aus dem Profil', a.s.cool_plate_temp[0] === '55', a.s.cool_plate_temp[0]);
check('cool: cool_plate_temp_initial_layer', a.s.cool_plate_temp_initial_layer[0] === '55');
check('cool: hot_plate_temp unverändert', a.s.hot_plate_temp[0] === tplS.hot_plate_temp[0], a.s.hot_plate_temp[0]);
check('cool: textured_plate_temp unverändert', a.s.textured_plate_temp[0] === tplS.textured_plate_temp[0]);
check('cool: Änderung gemeldet', a.res.changes.some(c => c.key === 'curr_bed_type' && c.before === 'High Temp Plate' && c.after === 'Cool Plate'));

// 3) Die anderen drei Typen: Name und Feld
// Temperatur: Profilwert > 0, sonst (Profil 0 = nicht vorgesehen) Datenblattwert des Materials
for (const [id, name, key, want] of [['textured', 'Textured PEI Plate', 'textured_plate_temp', '70'], ['hot', 'High Temp Plate', 'hot_plate_temp', '70'], ['eng', 'Engineering Plate', 'eng_plate_temp', bedWanted]]) {
  a = exportWith(id);
  check(id + ': Plattentyp', a.s.curr_bed_type === name, a.s.curr_bed_type);
  check(id + ': Temperatur', a.s[key][0] === want && a.s[key + '_initial_layer'][0] === want, a.s[key][0] + ' ≠ ' + want);
}

// 4) Unbekannter Wert wird ignoriert (wie keine Auswahl)
a = exportWith('quatsch');
check('unbekannter Typ: Vorlage bleibt', a.s.curr_bed_type === 'High Temp Plate' && a.s.cool_plate_temp[0] === bedWanted);

// 5) Vorlage ohne curr_bed_type: Schlüssel wird gesetzt und als Änderung gemeldet (Export weicht nicht still ab)
{
  const r = K.compute(base, geom, { getMat: K.getMat, settings: K.store.settings });
  r.plateType = 'textured';
  const tpl = K.exportTemplate('kobra_s1', '0.4');
  const copy = { ...tpl, settings: JSON.parse(JSON.stringify(tpl.settings)) };
  delete copy.settings.curr_bed_type;
  const out = K.buildProjectSettings(copy, r, 0, null, []);
  check('ohne Schlüssel in der Vorlage: gesetzt', out.settings.curr_bed_type === 'Textured PEI Plate', out.settings.curr_bed_type);
  const c = out.changes.find(x => x.key === 'curr_bed_type');
  check('ohne Schlüssel: Änderung gemeldet', !!c && c.before === '(fehlt in der Vorlage)' && c.after === 'Textured PEI Plate', JSON.stringify(c));
}

// 6) r.plateType ist die einzige Quelle: eine Zahl (Plattennummer) oder ein globaler Zustand ändert nichts
a = exportWith('');
const rz = K.compute(base, geom, { getMat: K.getMat, settings: K.store.settings });
rz.plateType = 1;
const tplZ = K.exportTemplate('kobra_s1', '0.4');
const sz = JSON.parse(fflate.strFromU8(fflate.unzipSync(K.build3mf(tplZ, rz, [{ geom }], 0, fflate, null).bytes)['Metadata/project_settings.config']));
check('Zahl als plateType wird ignoriert', sz.curr_bed_type === 'High Temp Plate' && sz.cool_plate_temp[0] === bedWanted, sz.curr_bed_type);

// 7) Mehrslot: Zusatzteil mit ABS auf Cool Plate (Kobra S1: Cool 90, aber U1: Cool 0). Sollwert aus dem Orca-Profil des U1: ABS cool_plate_temp = 0
{
  const u1 = { ...base, printer: 'snapmaker_u1', material: 'pla' };
  const rMain = K.compute(u1, geom, { getMat: K.getMat, settings: K.store.settings });
  const rAbs = K.compute({ ...u1, material: 'abs' }, geom, { getMat: K.getMat, settings: K.store.settings });
  rMain.plateType = 'cool'; rAbs.plateType = 'cool';
  const planC = K.slotPlan([{ geom, slot: 0, r: rMain }, { geom: { ...geom, name: 'abs-teil' }, slot: 1, r: rAbs }], rMain, 0);
  check('Mehrslot: ABS auf Cool Plate (U1, Profil 0) wird gemeldet', planC.notes.some(n => /Druckplatte Cool Plate.*nicht vorgesehen/.test(n)), JSON.stringify(planC.notes));
  rMain.plateType = 'eng'; rAbs.plateType = 'eng';
  const plan = K.slotPlan([{ geom, slot: 0, r: rMain }, { geom: { ...geom, name: 'abs-teil' }, slot: 1, r: rAbs }], rMain, 0);
  check('Mehrslot: ABS auf Engineering Plate (U1) wird gemeldet', plan.notes.some(n => /Druckplatte Engineering Plate.*nicht vorgesehen/.test(n)), JSON.stringify(plan.notes));
  rMain.plateType = 'hot'; rAbs.plateType = 'hot';
  const plan2 = K.slotPlan([{ geom, slot: 0, r: rMain }, { geom: { ...geom, name: 'abs-teil' }, slot: 1, r: rAbs }], rMain, 0);
  check('Mehrslot: High Temp ist für beide erlaubt (Profil U1: PLA 55, ABS 110), kein Hinweis', !plan2.notes.some(n => /Druckplatte/.test(n)), JSON.stringify(plan2.notes));
}

// 8) Plattentyp „Textured Cool Plate“ (z. B. in selbst gespeicherten Vorlagen): Orca führt dafür ein eigenes
//    Temperaturfeld textured_cool_plate_temp. Ohne Auswahl muss dort die Betttemperatur des Slots
//    stehen, sonst druckt z. B. PETG mit 40 °C Bett (beobachtet 2026-11-05, U1: M190 S40). Sollwert: Datenblattwert r.m.bed.
{
  for (const [printer, material, slot] of [['snapmaker_u1', 'petg', 2], ['kobra_s1', 'petg', 0]]) {
    const r = K.compute({ ...base, printer, material }, geom, { getMat: K.getMat, settings: K.store.settings });
    const tpl = K.exportTemplate(printer, '0.4');
    const res = K.build3mf(tpl, r, [{ geom, slot, r, part: {} }], slot, fflate, null);
    const s = JSON.parse(fflate.strFromU8(fflate.unzipSync(res.bytes)['Metadata/project_settings.config']));
    const want = String(r.m.bed);
    const wantBed = printer === 'snapmaker_u1' ? 'Textured PEI Plate' : 'High Temp Plate';   // Plattentyp der mitgelieferten Vorlage
    check(printer + ': Vorlage hat ' + wantBed, s.curr_bed_type === wantBed, s.curr_bed_type);
    check(printer + ': textured_cool_plate_temp Slot ' + (slot + 1) + ' = Datenblatt (' + want + ')', s.textured_cool_plate_temp[slot] === want, s.textured_cool_plate_temp[slot]);
    check(printer + ': textured_cool_plate_temp_initial_layer Slot ' + (slot + 1), s.textured_cool_plate_temp_initial_layer[slot] === want, s.textured_cool_plate_temp_initial_layer[slot]);
    check(printer + ': andere Slots von textured_cool_plate_temp unverändert', s.textured_cool_plate_temp.every((v, i) => i === slot || v === tpl.settings.textured_cool_plate_temp[i]));
  }
}

console.log(fail ? 'FEHLER: ' + fail + ' von ' + (pass + fail) : 'OK: ' + pass + ' Prüfungen');
process.exit(fail ? 1 : 0);
