'use strict';
/* Steile Überhänge (steepOverhang, compute) und zwei Export-Fehler vom 2026-12-01:
   OrcaSlicer schreibt <object id="2" auto_drop="1">, und „Überhang umkehren“ der Quelldatei ging verloren.
   Sollwerte aus der Konstruktion der Prüfkörper und den Regeln in den Kommentaren, nicht aus der Ausgabe. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const fflate = require('../vendor/fflate.min.js');

const ROOT = path.join(__dirname, '..');
const ctx = vm.createContext({ console, TextDecoder });
for (const f of ['util', 'data', 'stl', 'orient', 'holes', 'store', 'engine', 'orca-templates', 'colour-changes', 'export3mf', 'import'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const K = vm.runInContext('({steepOverhang, makeGeom, compute, getMat, store, importModels, exportTemplate, build3mf, build3mfFromProject})', ctx);

let pass = 0, fail = 0;
const check = (n, ok, d) => { if (ok) pass++; else { fail++; console.log('FEHLER ' + n + (d !== undefined ? ': ' + d : '')); } };

/* Pyramidenstumpf: Grundfläche 30×30, Höhe h, alle vier Seiten hängen um deg (von der Senkrechten) über.
   Seitenfläche je Seite = Trapez (30 + obere Kante)/2 × h/cos(deg). */
function frustum(deg, h = 12) {
  const b = 15, t = b + h * Math.tan(deg * Math.PI / 180);
  const ring = (r, z) => [[-r, -r, z], [r, -r, z], [r, r, z], [-r, r, z]];
  const lo = ring(b, 0), hi = ring(t, h), tris = [];
  const quad = (a, c, d, e) => tris.push([a, c, d], [a, d, e]);
  quad(lo[0], lo[3], lo[2], lo[1]);
  quad(hi[0], hi[1], hi[2], hi[3]);
  for (let i = 0; i < 4; i++) quad(lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]);
  return Float32Array.from(tris.flat(2));
}
const geom = deg => K.makeGeom('stumpf' + deg, frustum(deg));
const sideArea = (deg, h = 12) => 4 * (30 + h * Math.tan(deg * Math.PI / 180)) * h / Math.cos(deg * Math.PI / 180);

for (const [deg, hit] of [[45, false], [55, false], [60, false], [65, true], [75, true], [85, false]]) {
  const s = K.steepOverhang(geom(deg));
  check(deg + '°: Erkennung ' + hit, s.hit === hit, JSON.stringify(s));
}
const s65 = K.steepOverhang(geom(65));
check('65°: Fläche = vier Seiten', Math.abs(s65.area - sideArea(65)) < 1, s65.area + ' / ' + sideArea(65));
check('Mini-Teil unter 100 mm²: keine Erkennung', !K.steepOverhang(K.makeGeom('mini', frustum(65, 12).map(v => v * 0.1))).hit);
check('ohne Geometrie null', K.steepOverhang(null) === null);

const base = { printer: 'snapmaker_u1', nozD: '0.4', nozM: 'steel_hardened', material: 'pla_hs', object: 'general', goal: 'balanced', load: 'medium', support: 'auto', supportLevel: 'balanced', thresh: '45' };
const run = (over, g = geom(65)) => K.compute({ ...base, ...over }, g, { getMat: K.getMat, settings: K.store.settings });
let r = run({});
check('65° ausgewogen: Umkehr und 0,12 mm', r.overhangReverse === true && r.layer === 0.12 && r.firstLayer === 0.2, r.overhangReverse + ' ' + r.layer);
check('Deckschichten für 0,12 mm: mindestens 0,8 mm', r.t * 0.12 >= 0.8 - 1e-9, r.t);
check('Hinweis im Datenblatt', r.warn.some(w => /Steile Überhänge:/.test(w)));
r = run({ goal: 'fast' });
check('Schneller Druck: nur Umkehr', r.overhangReverse === true && r.layer === 0.24 && r.steepFine === false, r.layer);
r = run({ overhangMode: 'off' });
check('abgeschaltet', r.overhangReverse === false && r.layer === 0.2 && !r.warn.some(w => /Steile Überhänge:/.test(w)), r.layer);
r = run({}, geom(55));
check('55°: nichts', r.overhangReverse === false && r.layer === 0.2, r.layer);
r = run({ material: 'tpu' });
check('TPU: nichts', r.tpu === true && r.overhangReverse === false);
r = run({ nozD: '0.6' });
check('0,6er Düse: Umkehr, Schicht 0,30', r.overhangReverse === true && r.layer === 0.3, r.layer);
r = run({ fileLayer: { layer: 0.2, first: 0.2 } });
check('Schichthöhe der Datei bleibt', r.overhangReverse === true && r.layer === 0.2 && r.steepFine === false, r.layer);

// Export: übernommene 3MF wie von OrcaSlicer gespeichert
const u8 = s => fflate.strToU8(s);
function sourceZip(projectSettings, extraObjectMeta = '') {
  const pos = frustum(45), n = pos.length / 3;
  const verts = Array.from({ length: n }, (_, i) => '<vertex x="' + pos[i * 3] + '" y="' + pos[i * 3 + 1] + '" z="' + pos[i * 3 + 2] + '"/>').join('');
  const tris = Array.from({ length: n / 3 }, (_, i) => '<triangle v1="' + i * 3 + '" v2="' + (i * 3 + 1) + '" v3="' + (i * 3 + 2) + '"/>').join('');
  return fflate.zipSync({
    '_rels/.rels': u8('<Relationships><Relationship Target="/3D/3dmodel.model" Id="rel-1"/></Relationships>'),
    '3D/3dmodel.model': u8('<?xml version="1.0"?><model unit="millimeter" xmlns:p="x"><resources><object id="2" type="model"><mesh><vertices>' + verts + '</vertices><triangles>' + tris +
      '</triangles></mesh></object></resources><build><item objectid="2" transform="1 0 0 0 1 0 0 0 1 135 135 0"/></build></model>'),
    'Metadata/model_settings.config': u8('<?xml version="1.0"?><config>\n  <object id="2" auto_drop="1">\n    <metadata key="name" value="Teil"/>\n    <metadata key="extruder" value="1"/>\n' + extraObjectMeta +
      '    <part id="1" subtype="normal_part">\n      <metadata key="name" value="Teil"/>\n    </part>\n  </object>\n  <plate>\n    <metadata key="plater_id" value="1"/>\n    <model_instance>\n      <metadata key="object_id" value="2"/>\n      <metadata key="instance_id" value="0"/>\n    </model_instance>\n  </plate>\n</config>'),
    'Metadata/project_settings.config': u8(JSON.stringify(projectSettings))
  });
}
function takeOver(zip, slot, input = {}, g) {
  const imp = K.importModels([{ name: 'p.3mf', bytes: zip }], fflate);
  const jobs = imp.parts.map(p => { const own = g || K.makeGeom(p.name, p.pos);
    return { geom: own, slot, part: { objectId: p.objectId, instance: p.instance, plate: p.plate }, r: run(input, own) }; });
  const res = K.build3mfFromProject(K.exportTemplate('snapmaker_u1', '0.4'), jobs[0].r, jobs, slot, fflate, null, imp.threemf);
  const z = fflate.unzipSync(res.bytes);
  return { res, settings: JSON.parse(fflate.strFromU8(z['Metadata/project_settings.config'])), ms: fflate.strFromU8(z['Metadata/model_settings.config']) };
}

let t = takeOver(sourceZip({ overhang_reverse: '1', overhang_reverse_internal_only: '0', overhang_reverse_threshold: '40%', detect_overhang_wall: '1' }), 3);
check('auto_drop: Slot 4 zugewiesen', /<object id="2" auto_drop="1">[\s\S]*?key="extruder" value="4"/.test(t.ms), t.ms.slice(0, 220));
check('auto_drop: kein Hinweis „keine Objekt-Einstellungen“', !t.res.notes.some(n => /keine Objekt-Einstellungen/.test(n)), t.res.notes.join('|'));
check('Quelle mit Umkehr: bleibt an, Schwelle bleibt', t.settings.overhang_reverse === '1' && t.settings.overhang_reverse_threshold === '40%', t.settings.overhang_reverse + ' ' + t.settings.overhang_reverse_threshold);
check('Quelle mit Umkehr: in different_settings_to_system', /(^|;)overhang_reverse(;|$)/.test(t.settings.different_settings_to_system[0]));
check('Quelle mit Umkehr: in der Änderungsliste', t.res.changes.some(c => c.key === 'overhang_reverse'));

t = takeOver(sourceZip({ overhang_reverse: '0' }), 0);
check('flaches Teil, Quelle ohne Umkehr: bleibt aus', t.settings.overhang_reverse === '0', t.settings.overhang_reverse);

t = takeOver(sourceZip({ overhang_reverse: '0' }, '    <metadata key="overhang_reverse" value="1"/>\n'), 0);
check('Objektwert der Quelle bleibt', /key="overhang_reverse" value="1"/.test(t.ms), t.ms.slice(0, 300));

t = takeOver(sourceZip({ overhang_reverse: '0' }), 0, {}, geom(65));
check('steiles Teil: Umkehr und 0,12 mm im Export', t.settings.overhang_reverse === '1' && t.settings.layer_height === '0.12', t.settings.overhang_reverse + ' ' + t.settings.layer_height);
check('steiles Teil: Schlüssel gemerkt', /(^|;)overhang_reverse(;|$)/.test(t.settings.different_settings_to_system[0]));

for (const printer of ['kobra_s1', 'snapmaker_u1']) {
  const g = geom(65), rr = run({ printer }, g);
  const files = fflate.unzipSync(K.build3mf(K.exportTemplate(printer, '0.4'), rr, [{ geom: g }], 0, fflate, null).bytes);
  const st = JSON.parse(fflate.strFromU8(files['Metadata/project_settings.config']));
  check(printer + ' neue 3MF: Umkehr an', st.overhang_reverse === '1' && st.detect_overhang_wall === '1', st.overhang_reverse);
}

// ---------- Befunde der Prüfung 2026-12-01 ----------

/* Mehrere Objekte in einer übernommenen 3MF. objects: [{id, meta}], jobs bekommen die angegebene Geometrie und Eingaben. */
function takeOverMany(projectSettings, specs) {
  const mesh = id => {
    const pos = frustum(0), n = pos.length / 3;
    return '<object id="' + id + '" type="model"><mesh><vertices>' + Array.from({ length: n }, (_, i) => '<vertex x="' + pos[i * 3] + '" y="' + pos[i * 3 + 1] + '" z="' + pos[i * 3 + 2] + '"/>').join('') +
      '</vertices><triangles>' + Array.from({ length: n / 3 }, (_, i) => '<triangle v1="' + i * 3 + '" v2="' + (i * 3 + 1) + '" v3="' + (i * 3 + 2) + '"/>').join('') + '</triangles></mesh></object>';
  };
  const zip = fflate.zipSync({
    '_rels/.rels': u8('<Relationships><Relationship Target="/3D/3dmodel.model" Id="rel-1"/></Relationships>'),
    '3D/3dmodel.model': u8('<?xml version="1.0"?><model unit="millimeter" xmlns:p="x"><resources>' + specs.map(s => mesh(s.id)).join('') + '</resources><build>' +
      specs.map((s, i) => '<item objectid="' + s.id + '" transform="1 0 0 0 1 0 0 0 1 ' + (60 + 80 * i) + ' 135 0"/>').join('') + '</build></model>'),
    'Metadata/model_settings.config': u8('<?xml version="1.0"?><config>' + specs.map(s => '<object id="' + s.id + '" auto_drop="1">\n<metadata key="name" value="T' + s.id + '"/>\n<metadata key="extruder" value="1"/>\n' + (s.meta || '') +
      '<part id="' + s.id + '" subtype="normal_part"></part></object>').join('') + '<plate><metadata key="plater_id" value="1"/>' +
      specs.map(s => '<model_instance><metadata key="object_id" value="' + s.id + '"/><metadata key="instance_id" value="0"/></model_instance>').join('') + '</plate></config>'),
    'Metadata/project_settings.config': u8(JSON.stringify(projectSettings))
  });
  const imp = K.importModels([{ name: 'p.3mf', bytes: zip }], fflate);
  const jobs = imp.parts.map((p, i) => ({ geom: specs[i].geom, slot: 0, part: { objectId: p.objectId, instance: p.instance, plate: p.plate }, r: run(specs[i].input || {}, specs[i].geom) }));
  const res = K.build3mfFromProject(K.exportTemplate('snapmaker_u1', '0.4'), jobs[0].r, jobs, 0, fflate, null, imp.threemf);
  const z = fflate.unzipSync(res.bytes), ms = fflate.strFromU8(z['Metadata/model_settings.config']);
  const settings = JSON.parse(fflate.strFromU8(z['Metadata/project_settings.config']));
  // wirksamer Wert eines Objekts: eigener Eintrag, sonst global
  const eff = (id, key) => {
    const head = new RegExp('<object id="' + id + '"[^>]*>[\\s\\S]*?(?=<part\\b)').exec(ms)[0];
    const own = new RegExp('key="' + key + '" value="([^"]*)"').exec(head);
    return own ? own[1] : String(settings[key]);
  };
  return { res, settings, eff };
}
const off = { overhang_reverse: '0', detect_overhang_wall: '1' };
const steep = () => geom(65), flat = () => geom(0);

// Befund 1: steiles Teil zuerst – flach, „Aus“ und TPU erben die globale Umkehr nicht
let m = takeOverMany(off, [{ id: 2, geom: steep() }, { id: 3, geom: flat() }, { id: 4, geom: steep(), input: { overhangMode: 'off' } }, { id: 5, geom: steep(), input: { material: 'tpu' } }]);
check('B1: steiles Teil an', m.eff(2, 'overhang_reverse') === '1');
for (const [id, name] of [[3, 'flach'], [4, 'Schalter aus'], [5, 'TPU']]) check('B1: ' + name + ' aus', m.eff(id, 'overhang_reverse') === '0', m.eff(id, 'overhang_reverse'));
m = takeOverMany({ overhang_reverse: '1' }, [{ id: 2, geom: steep() }, { id: 3, geom: flat() }]);
check('B1: Umkehr aus der Datei gilt weiter für alle', m.eff(3, 'overhang_reverse') === '1', m.eff(3, 'overhang_reverse'));

// Befund 2 und 8: Plattenschicht 0,12 in jeder Reihenfolge, Deck mindestens 0,8 mm, Boden mindestens 0,6 mm
for (const order of [[steep, flat], [flat, steep]]) {
  const name = order[0] === steep ? 'steil zuerst' : 'flach zuerst';
  m = takeOverMany(off, order.map((g, i) => ({ id: 2 + i, geom: g() })));
  check('B8 ' + name + ': Platte 0,12', m.settings.layer_height === '0.12', m.settings.layer_height);
  for (const id of [2, 3]) {
    const t = +m.eff(id, 'top_shell_layers') * 0.12, b = +m.eff(id, 'bottom_shell_layers') * 0.12;
    check('B2 ' + name + ' Objekt ' + id + ': Schalen dick genug', t >= 0.8 - 1e-9 && b >= 0.6 - 1e-9, t.toFixed(2) + '/' + b.toFixed(2));
  }
}
check('B8: Hinweis zur Plattenschicht', m.res.notes.some(n => /gilt für alle Teile \(steile Überhänge\)/.test(n)), m.res.notes.join('|'));

/* Befund 4: Kasten 80×60 mit Bodenrundung r = 3. Winkelbereich 60–80° liegt bei z ≤ 3·(1 − cos 30°) = 0,4 mm. */
function roundedBottom(r = 3, h = 20, steps = 18) {
  const rings = [];
  for (let i = 0; i <= steps; i++) {
    const p = Math.PI / 2 * i / steps, grow = r * Math.sin(p) - r, z = r - r * Math.cos(p);
    rings.push([[-40 - grow, -30 - grow, z], [40 + grow, -30 - grow, z], [40 + grow, 30 + grow, z], [-40 - grow, 30 + grow, z]]);
  }
  rings.push(rings[steps].map(v => [v[0], v[1], h]));
  const tris = [], quad = (a, b, c, d) => tris.push([a, b, c], [a, c, d]);
  quad(rings[0][0], rings[0][3], rings[0][2], rings[0][1]);
  const top = rings[rings.length - 1];
  quad(top[0], top[1], top[2], top[3]);
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < 4; i++) quad(rings[k][i], rings[k][(i + 1) % 4], rings[k + 1][(i + 1) % 4], rings[k + 1][i]);
  return K.makeGeom('rundung', Float32Array.from(tris.flat(2)));
}
const s4 = K.steepOverhang(roundedBottom());
check('B4: verrundete Unterkante zählt nicht', !s4.hit, JSON.stringify(s4));

// Befund 5: mehrfarbiges Objekt – zweites Teil steil reicht
{
  const g = steep(), jobs = [flat(), g].map((x, i) => ({ geom: x, slot: i, part: { objectId: '2', partId: String(i + 1), instance: 0, plate: 1 }, r: run({}, x) }));
  const zip = fflate.unzipSync(sourceZip(off));
  zip['Metadata/model_settings.config'] = u8('<?xml version="1.0"?><config><object id="2" auto_drop="1">\n<metadata key="name" value="Bunt"/>\n<metadata key="extruder" value="1"/>\n<part id="1" subtype="normal_part"></part><part id="2" subtype="normal_part"></part></object></config>');
  const res = K.build3mfFromProject(K.exportTemplate('snapmaker_u1', '0.4'), jobs[0].r, jobs, 0, fflate, null, { zip, settings: off, plates: [], colourChanges: [] });
  const ms = fflate.strFromU8(fflate.unzipSync(res.bytes)['Metadata/model_settings.config']);
  check('B5: Objekt mit steilem zweiten Teil bekommt die Umkehr', /<object id="2"[^>]*>(?:(?!<part)[\s\S])*key="overhang_reverse" value="1"/.test(ms), ms.slice(0, 400));
}

// Befund 6: Objektwerte der Quelldatei bleiben, in beiden Richtungen
const val = v => '<metadata key="overhang_reverse" value="' + v + '"/>\n';
m = takeOverMany(off, [{ id: 2, geom: steep() }, { id: 3, geom: flat(), meta: val(1) }, { id: 4, geom: steep(), meta: val(0) }]);
check('B6: Objektwert 1 der Datei bleibt am flachen Teil', m.eff(3, 'overhang_reverse') === '1');
check('B6: Objektwert 0 der Datei bleibt am steilen Teil', m.eff(4, 'overhang_reverse') === '0');

// Befund 7: Stützen-Z-Abstand wie ohne Verfeinerung (PLA bei 0,2 mm: 0,2; PETG: 0,25)
check('B7: PLA Z-Abstand 0,2', run({}).supZ.top === 0.2, run({}).supZ.top);
check('B7: PETG Z-Abstand 0,25', run({ material: 'petg' }).supZ.top === 0.25, run({ material: 'petg' }).supZ.top);

// Quelle mit Umkehr, aber ohne Wanderkennung: Erkennung bleibt an, sonst wirkt die Umkehr nicht
t = takeOver(sourceZip({ overhang_reverse: '1', detect_overhang_wall: '0' }), 0);
check('Erkennung nicht abgeschaltet', t.settings.detect_overhang_wall === '1', t.settings.detect_overhang_wall);
r = run({ object: 'multicolor' });
check('Mehrfarbig: Umkehr, aber keine feinere Schicht', r.overhangReverse === true && r.layer === 0.2, r.layer);

// ---------- Nachprüfung 2026-12-01: wann die Platte nicht feiner wird ----------
for (const [name, main, other] of [['Hauptteil Schnell', { goal: 'fast' }, {}], ['Hauptteil mehrfarbig', { object: 'multicolor' }, {}], ['TPU-Teil im Projekt', {}, { material: 'tpu' }]]) {
  const specs = [{ id: 2, geom: flat(), input: main }, { id: 3, geom: steep() }, { id: 4, geom: flat(), input: other }];
  m = takeOverMany(off, specs);
  check(name + ': Schicht nicht gesenkt', m.settings.layer_height !== '0.12', m.settings.layer_height);
  check(name + ': Hinweis', m.res.notes.some(n => /Die Schichthöhe bleibt/.test(n)), m.res.notes.join('|'));
}
// Ohne steile Überhänge bleiben die Schalen der anderen Teile, wie das Tool sie je Teil rechnet
m = takeOverMany(off, [{ id: 2, geom: flat() }, { id: 3, geom: flat(), input: { goal: 'fast' } }]);
const fastOwn = run({ goal: 'fast' }, flat());
check('ohne Überhang: Schalen unverändert', +m.eff(3, 'top_shell_layers') === fastOwn.t && +m.eff(3, 'bottom_shell_layers') === fastOwn.b,
  m.eff(3, 'top_shell_layers') + '/' + m.eff(3, 'bottom_shell_layers') + ' erwartet ' + fastOwn.t + '/' + fastOwn.b);
// Der Dialog muss dieselbe Plattenschicht rechnen wie die Datei
const ui = fs.readFileSync(path.join(ROOT, 'js', 'export-ui.js'), 'utf8');
check('Dialog rechnet mit plateLayer', /function renderExportDialog\(\)\{[\s\S]{0,600}plateLayer\(raw\.r,raw\.jobs\)/.test(ui));

// ---------- Dritte Prüfung 2026-12-01 ----------
/* Gesperrte Verfeinerung: Das steile Teil ist für 0,12 mm ausgelegt (7 Deck- = 0,84 mm, 5 Bodenschichten = 0,60 mm).
   Auf der dickeren Platte gleiche Dicke, aufgerundet: bei 0,20 mm 5/3, bei 0,24 mm 4/3 Schichten. */
const own = run({}, steep());
check('Auslegung bei 0,12 mm: 7/5', own.t === 7 && own.b === 5, own.t + '/' + own.b);
for (const [name, main, other, lh, t3, b3] of [
  ['Hauptteil Schnell', { goal: 'fast' }, {}, '0.24', 4, 3], ['Hauptteil mehrfarbig', { object: 'multicolor' }, {}, '0.2', 5, 3],
  ['TPU-Teil im Projekt', {}, { material: 'tpu' }, '0.2', 5, 3]]) {
  m = takeOverMany(off, [{ id: 2, geom: flat(), input: main }, { id: 3, geom: steep() }, { id: 4, geom: flat(), input: other }]);
  check(name + ': Plattenschicht ' + lh, m.settings.layer_height === lh, m.settings.layer_height);
  check(name + ': Schalen des steilen Teils ' + t3 + '/' + b3, +m.eff(3, 'top_shell_layers') === t3 && +m.eff(3, 'bottom_shell_layers') === b3,
    m.eff(3, 'top_shell_layers') + '/' + m.eff(3, 'bottom_shell_layers'));
}

/* Dialog wirklich ausführen (Oberfläche als Attrappe): Die Teiletabelle darf kein „Aus“ melden, das die Datei nicht hat. */
const els = {};
const el = () => ({ innerHTML: '', textContent: '', value: '', classList: { toggle() {}, add() {}, remove() {} }, addEventListener() {}, setAttribute() {}, style: {} });
ctx.$ = id => els[id] || (els[id] = el());
ctx.document = { querySelector: () => null, querySelectorAll: () => [], getElementById: id => ctx.$(id), addEventListener() {}, documentElement: el() };
ctx.feederProblem = () => false; ctx.slotMatchesKind = () => true; ctx.printerHost = () => null;
ctx.project = null; ctx.lastResult = null; ctx.ACTIONS = {}; ctx.fflate = fflate;
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'export-ui.js'), 'utf8'), ctx, { filename: 'export-ui.js' });
// specs: [{geom, objectId, input}] → Zeilen der Teiletabelle (Text im title je Teil) und Änderungsliste
function dialog(sourceSettings, specs, ms = '') {
  const jobs = specs.map((s, i) => { s.geom.name = 'T' + i; return { geom: s.geom, slot: null, part: { objectId: s.objectId, instance: 0, plate: 1 }, r: run(s.input || {}, s.geom) }; });
  ctx.__plan = { jobs, slot: 0, r: jobs[0].r, usesDefault: true };
  ctx.__project = sourceSettings ? { threemf: { settings: sourceSettings, zip: { 'Metadata/model_settings.config': u8(ms) } } } : { threemf: null };
  vm.runInContext('globalThis.exportPlan=()=>__plan; lastResult=__plan.r; project=__project; renderExportDialog()', ctx);
  return { rows: [...els.partPlanTable.innerHTML.matchAll(/<td title="([^"]*)">/g)].map(x => x[1]), changes: els.changesList.innerHTML };
}
const aus = row => /Überhang umkehren: 0/.test(row);
let d = dialog(off, [{ geom: steep(), objectId: '2' }, { geom: flat(), objectId: '3' }]);
check('Dialog: flaches Teil zeigt „Aus“, wenn nur das steile umkehrt', d.rows.length === 2 && !aus(d.rows[0]) && aus(d.rows[1]), d.rows.join(' | '));
d = dialog({ overhang_reverse: '1' }, [{ geom: steep(), objectId: '2' }, { geom: flat(), objectId: '3' }]);
check('Dialog: Umkehr aus der Datei gilt für alle, kein „Aus“', d.rows.length === 2 && !d.rows.some(aus), d.rows.join(' | '));
d = dialog({ overhang_reverse: '1' }, [{ geom: flat(), objectId: '2' }, { geom: flat(), objectId: '3' }]);
check('Dialog: übernommene Umkehr steht in der Änderungsliste', /overhang_reverse<\/small>[\s\S]*?<b>1<\/b>/.test(d.changes) && /aus der Datei/.test(d.changes));
d = dialog(off, [{ geom: steep(), objectId: '2' }, { geom: flat(), objectId: '2' }]);
check('Dialog: mehrfarbiges Objekt mit steilem Teil, kein „Aus“', d.rows.length === 2 && !d.rows.some(aus), d.rows.join(' | '));

// ---------- Vierte Prüfung 2026-12-01 ----------
/* Mehrere STL-Teile haben objectId null: Das sind getrennte Teile, die Datei verknüpft sie nicht. */
const stl = g => ({ geom: g, objectId: null });
const an = row => /Überhang umkehren: 1/.test(row);
d = dialog(null, [stl(steep()), stl(flat())]);
check('STL steil, flach: flaches Teil „Aus“', d.rows.length === 2 && !aus(d.rows[0]) && aus(d.rows[1]), d.rows.join(' | '));
d = dialog(null, [stl(flat()), stl(steep())]);
check('STL flach, steil: nur das steile Teil „an“', d.rows.length === 2 && !an(d.rows[0]) && an(d.rows[1]), d.rows.join(' | '));
d = dialog(null, [stl(flat()), stl(steep()), { ...stl(flat()), input: { overhangMode: 'off' } }]);
check('STL flach, steil, „Aus“: nur das steile Teil „an“', d.rows.length === 3 && !an(d.rows[0]) && an(d.rows[1]) && !an(d.rows[2]), d.rows.join(' | '));
/* Objektwert der Quelldatei: Er bleibt in der Datei stehen, also darf der Dialog kein „Aus“ melden. */
d = dialog(off, [{ geom: steep(), objectId: '2' }, { geom: flat(), objectId: '3' }],
  '<config><object id="2" auto_drop="1"><part id="1"></part></object><object id="3" auto_drop="1">' + val(1) + '<part id="1"></part></object></config>');
check('Dialog: Objektwert der Datei, kein „Aus“', d.rows.length === 2 && !aus(d.rows[1]), d.rows.join(' | '));

console.log(pass + '/' + (pass + fail) + ' bestanden');
process.exit(fail ? 1 : 0);
