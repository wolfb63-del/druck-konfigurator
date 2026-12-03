'use strict';
/* Prüft den STEP-Import (js/step.js über importModels) mit der mitgelieferten Bibliothek vendor/occt-import-js.js
   und dem WASM aus vendor/occt-wasm.js. Sollwerte stammen aus der Konstruktion der Testdateien
   (tests/step-fixture.js: Quader mit bekannten Maßen in mm, Zoll und m), nicht aus der Ausgabe des Codes.
   Optional mit echten CAD-Dateien: STEP_TESTDATA=<Ordner test/testfiles aus dem npm-Paket occt-import-js>. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const fflate = require('../vendor/fflate.min.js');
const occtimportjs = require('../vendor/occt-import-js.js');
const { stepBoxes } = require('./step-fixture.js');

const ROOT = path.join(__dirname, '..');
const ctx = vm.createContext({ console, TextDecoder });
for (const f of ['util', 'stl', 'colour-changes', 'import', 'step'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const K = vm.runInContext('({importModels, makeGeom, stepParts})', ctx);

let pass = 0, fail = 0;
function check(name, ok, detail) { if (ok) pass++; else { fail++; console.log('FEHLER ' + name + (detail !== undefined ? ': ' + detail : '')); } }
const bytes = s => new Uint8Array(Buffer.from(s));
const dims = pos => { const g = K.makeGeom('x', pos); return [g.x, g.y, g.z].map(v => Math.round(v * 1000) / 1000).join('x'); };
// vorzeichenbehaftetes Volumen: Summe a·(b×c)/6 über alle Dreiecke (Satz von Gauß)
function vol(pos) {
  let v = 0;
  for (let i = 0; i < pos.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = pos.subarray(i, i + 9);
    v += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  return v;
}
const box = (x1, y1, z1, x0 = 0, y0 = 0, z0 = 0) => ({ x0, y0, z0, x1, y1, z1 });

const wasm = fs.readFileSync(path.join(ROOT, 'vendor', 'occt-wasm.js'), 'utf8');
const wasmBinary = Buffer.from(wasm.slice(wasm.indexOf('"') + 1, wasm.lastIndexOf('"')), 'base64');

occtimportjs({ wasmBinary }).then(occt => {
  const imp = (name, text, o = occt) => K.importModels([{ name, bytes: bytes(text) }], fflate, o);
  const err = f => { try { f(); return ''; } catch (e) { return e.message; } };

  // 1) Quader in mm: Maße und Volumen aus der Konstruktion (20 × 30 × 40 = 24000 mm³)
  let r = imp('quader.step', stepBoxes([box(20, 30, 40)], 'MM'));
  check('mm: ein Teil', r.parts.length === 1 && r.parts[0].name === 'quader.step', r.parts.length);
  check('mm: Maße 20x30x40', dims(r.parts[0].pos) === '20x30x40', dims(r.parts[0].pos));
  check('mm: Volumen 24000', Math.abs(vol(r.parts[0].pos) - 24000) < 0.01, vol(r.parts[0].pos));
  check('mm: 12 Dreiecke', r.parts[0].pos.length === 12 * 9, r.parts[0].pos.length / 9);
  check('mm: kein Windungshinweis', !r.notes.some(n => /gewunden/.test(n)), r.notes.join('|'));
  check('mm: Näherungshinweis', r.notes.some(n => /STEP in ein Dreiecksnetz/.test(n)), r.notes.join('|'));
  check('mm: Name des Modells', r.name === 'quader.step', r.name);

  // 2) Einheiten: 1 × 2 × 0,5 Zoll = 25,4 × 50,8 × 12,7 mm; 0,02 × 0,03 × 0,04 m = 20 × 30 × 40 mm
  r = imp('zoll.step', stepBoxes([box(1, 2, 0.5)], 'INCH'));
  check('Zoll → mm', dims(r.parts[0].pos) === '25.4x50.8x12.7', dims(r.parts[0].pos));
  r = imp('meter.step', stepBoxes([box(0.02, 0.03, 0.04)], 'M'));
  check('m → mm', dims(r.parts[0].pos) === '20x30x40', dims(r.parts[0].pos));

  // 3) Zwei Körper → zwei Teile mit Platzierung wie in der Datei (Abstand 50 mm bleibt)
  r = imp('zwei.step', stepBoxes([box(10, 10, 10), box(60, 20, 5, 50)], 'MM'));
  check('zwei Körper = 2 Teile', r.parts.length === 2, r.parts.length);
  const ds = r.parts.map(p => dims(p.pos)).sort().join(' ');
  check('zwei Körper Maße', ds === '10x10x10 10x20x5', ds);
  check('zwei Körper benannt', r.parts.every(p => /^zwei\.step · /.test(p.name)), r.parts.map(p => p.name).join('|'));
  const xs = r.parts.map(p => Math.min(...p.pos.filter((_, i) => i % 3 === 0))).sort((a, b) => a - b);
  check('zwei Körper Platzierung erhalten', Math.abs(xs[1] - xs[0] - 50) < 1e-3, xs.join(','));
  check('zwei Körper Gesamtvolumen 1000+1000', Math.abs(r.parts.reduce((s, p) => s + vol(p.pos), 0) - 2000) < 0.01);

  // 3b) Berührende Körper bleiben ein Teil (sonst landen sie im Slicer als getrennte Objekte):
  //     Würfel 0..10 und Quader 10..30 (teilen eine Fläche) = 1 Teil, Volumen 1000 + 2000; Würfel bei x=100 getrennt
  r = imp('baugruppe.step', stepBoxes([box(10, 10, 10), box(30, 10, 10, 10), box(110, 10, 10, 100)], 'MM'));
  check('berührend: 3 Körper → 2 Teile', r.parts.length === 2, r.parts.length);
  const vs = r.parts.map(p => Math.round(vol(p.pos))).sort((a, b) => a - b).join(' ');
  check('berührend: Volumen 1000 und 3000', vs === '1000 3000', vs);
  check('berührend: Maße des Verbunds 30x10x10', r.parts.some(p => dims(p.pos) === '30x10x10'));
  check('berührend: Hinweis', r.notes.some(n => /berühren oder überlappen/.test(n)), r.notes.join('|'));
  r = imp('ueberlapp.step', stepBoxes([box(20, 20, 10), box(30, 15, 10, 10, 5)], 'MM'));
  check('überlappend: 1 Teil', r.parts.length === 1 && r.parts[0].name === 'ueberlapp.step', r.parts.length);
  r = imp('nah.step', stepBoxes([box(10, 10, 10), box(30, 10, 10, 10.5)], 'MM'));
  check('0,5 mm Abstand: getrennt', r.parts.length === 2, r.parts.length);

  // 4) Endung .STP großgeschrieben; STL und STEP zusammen
  r = imp('GROSS.STP', stepBoxes([box(5, 5, 5)], 'MM'));
  check('.STP großgeschrieben', r.parts.length === 1 && dims(r.parts[0].pos) === '5x5x5');
  const stl = (() => {
    const b = Buffer.alloc(84 + 12 * 50); b.writeUInt32LE(12, 80);
    const v = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]];
    [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]
      .forEach((t, i) => t.flatMap(k => v[k]).forEach((c, j) => b.writeFloatLE(c * 10, 84 + i * 50 + 12 + j * 4)));
    return new Uint8Array(b);
  })();
  r = K.importModels([{ name: 'a.stl', bytes: stl }, { name: 'b.step', bytes: bytes(stepBoxes([box(5, 5, 5)])) }], fflate, occt);
  check('STL + STEP zusammen', r.parts.length === 2 && r.name === '2 Teile', r.parts.length + ' ' + r.name);

  // 5) Fehlerfälle
  check('ohne Lesemodul: klare Meldung', /STEP-Lesemodul/.test(err(() => imp('x.step', stepBoxes([box(1, 1, 1)]), null))));
  check('kaputte STEP: klare Meldung', /x\.step: STEP-Datei konnte nicht gelesen werden/.test(err(() => imp('x.step', 'das ist kein STEP'))));
  check('STEP ohne Körper', /keine Körper/.test(err(() => imp('x.step', stepBoxes([], 'MM')))));
  check('Hinweis nennt STEP', /nur STL, 3MF, STEP oder ZIP/.test(err(() => imp('x.txt', 'a'))));

  // 6) ZIP: STEP im ZIP wird nicht gelesen, die STL darin weiter
  const zip = fflate.zipSync({ 'a.stl': stl, 'b.step': bytes(stepBoxes([box(5, 5, 5)])) });
  r = K.importModels([{ name: 'p.zip', bytes: zip }], fflate, occt);
  check('ZIP: nur die STL', r.parts.length === 1 && /a\.stl/.test(r.parts[0].name), r.parts.map(p => p.name).join('|'));

  // 6b) ZIP nur mit STEP: Hinweis nennt, dass STEP in ZIP nicht gelesen wird
  r = (() => { try { return K.importModels([{ name: 'q.zip', bytes: fflate.zipSync({ 'b.step': bytes(stepBoxes([box(5, 5, 5)])) }) }, { name: 'a.stl', bytes: stl }], fflate, occt); } catch (e) { return e; } })();
  check('ZIP nur mit STEP: Hinweis', r.notes && r.notes.some(n => /STEP in einer ZIP wird nicht gelesen/.test(n)), r.message || r.notes);

  // 7) step.js mit Attrappe: Netz-Umwandlung, Namen, leere Netze, Windung
  const quad = {
    attributes: { position: { array: [0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0, 0, 0, 10, 10, 0, 10, 10, 10, 10, 0, 10, 10] } },
    index: { array: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7] }
  };
  const fake = { ReadStepFile: () => ({ success: true, meshes: [{ ...quad, name: 'Deckel' }, { ...quad, attributes: { position: { array: quad.attributes.position.array.map((v, i) => i % 3 === 0 ? v + 100 : v) } }, name: '' }, { attributes: quad.attributes, index: { array: [0, 1] } }] }) };
  const parts = K.stepParts('f.step', new Uint8Array(1), fake, []);
  check('Attrappe: leeres Netz übersprungen', parts.length === 2, parts.length);
  check('Attrappe: Namen', parts[0].name === 'f.step · Teil 1' && parts[1].name === 'f.step · Teil 2', parts.map(p => p.name).join('|'));
  const skipNotes = [];
  K.stepParts('s.step', new Uint8Array(1), fake, skipNotes);
  check('Attrappe: übersprungenes Netz wird gemeldet', skipNotes.some(n => /1 Körper ohne Dreiecke übersprungen/.test(n)), skipNotes.join('|'));
  check('Attrappe: Würfel 10³', dims(parts[0].pos) === '10x10x10' && Math.abs(vol(parts[0].pos) - 1000) < 1e-6, vol(parts[0].pos));
  const inward = { ...quad, index: { array: quad.index.array.map((v, i, a) => a[i - (i % 3) + [0, 2, 1][i % 3]]) } };
  const n2 = [];
  const p2 = K.stepParts('g.step', new Uint8Array(1), { ReadStepFile: () => ({ success: true, meshes: [inward] }) }, n2);
  check('Attrappe: nach innen gewundenes Netz wird gedreht', Math.abs(vol(p2[0].pos) - 1000) < 1e-6 && n2.some(n => /gewunden/.test(n)), vol(p2[0].pos));

  // 8) Optional: echte CAD-Dateien (gekrümmte Flächen, Baugruppe)
  const dir = process.env.STEP_TESTDATA;
  if (dir && fs.existsSync(dir)) {
    const real = f => K.importModels([{ name: path.basename(f), bytes: new Uint8Array(fs.readFileSync(path.join(dir, f))) }], fflate, occt);
    const t = Date.now();
    r = real('rounded-cube/rounded-cube.step');
    check('echt: abgerundeter Würfel 10x10x10', r.parts.length === 1 && dims(r.parts[0].pos) === '10x10x10', dims(r.parts[0].pos));
    const v = vol(r.parts[0].pos);
    check('echt: Volumen unter dem Vollwürfel, über 900', v > 900 && v < 1000, v);
    r = real('cax-if/as1_pe_203.stp');
    const raw = occt.ReadStepFile(new Uint8Array(fs.readFileSync(path.join(dir, 'cax-if/as1_pe_203.stp'))), null);
    check('echt: Baugruppe hat 18 Körper in der Datei', raw.meshes.length === 18, raw.meshes.length);
    check('echt: weniger Teile als Körper, mindestens eins', r.parts.length >= 1 && r.parts.length < 18, r.parts.length);
    const rawVol = raw.meshes.reduce((s, m) => s + vol(new Float32Array(m.index.array.length * 3).map((_, i) => m.attributes.position.array[m.index.array[Math.floor(i / 3)] * 3 + i % 3])), 0);
    check('echt: Gesamtvolumen bleibt beim Zusammenfassen gleich', Math.abs(r.parts.reduce((s, p) => s + vol(p.pos), 0) - rawVol) < 1e-3 * Math.abs(rawVol), rawVol);
    check('echt: alle Teile mit positivem Volumen', r.parts.every(p => vol(p.pos) > 0), r.parts.filter(p => vol(p.pos) <= 0).map(p => p.name).join('|'));
    console.log('Laufzeit echte Dateien: ' + (Date.now() - t) + ' ms');
  } else console.log('übersprungen: echte CAD-Dateien (STEP_TESTDATA=<Pfad zu test/testfiles> setzen)');

  console.log(pass + '/' + (pass + fail) + ' bestanden');
  process.exit(fail ? 1 : 0);
}).catch(e => { console.log('FEHLER Lesemodul: ' + e.message); process.exit(1); });
