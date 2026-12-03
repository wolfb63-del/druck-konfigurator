'use strict';
/* Erzeugt den Stützen-Prüfdruck als 3MF (nur der obere Z-Abstand der Stütze ändert sich von Teil zu Teil):
     node tools/make-stuetzentest.js [ziel.3mf] [drucker-id] [z-offset-mm]   (Standard: testdaten/stuetzentest-U1-PETG.3mf, snapmaker_u1;
   z. B. node tools/make-stuetzentest.js testdaten/stuetzentest-KobraS1-PETG.3mf kobra_s1)
   Vier gleiche Teile: Fuß 14 × 14 × 1,5, Pfosten 10 × 10 bis 20 mm Höhe, waagerechter Zylinderarm Ø 8 mm,
   16 mm lang bei z = 12 – der Arm braucht eine Stütze vom Bett, wie beim Haken. Jedes Teil bekommt als
   Objekt-Einstellung einen anderen oberen und unteren Z-Abstand. Alle Werte sind Testwerte (unbestätigt):
   welcher Abstand sich am leichtesten lösen lässt, zeigt erst der Druck. Material/Düse: Variablen unten. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const fflate = require('../vendor/fflate.min.js');

const ROOT = path.join(__dirname, '..');
const Z_OFFSET = process.argv[4] || '';   // mm, leer = Wert der Vorlage (0)
const PRINTER = process.argv[3] || 'snapmaker_u1', MATERIAL = 'petg', NOZZLE = '0.4';
const Z_ABSTAENDE = [0.20, 0.25, 0.30, 0.35];   // mm; 0,25 = bisheriger PETG-Standard des Tools (0,20 + 0,05)

const ctx = vm.createContext({ console, TextDecoder });
for (const f of ['util', 'data', 'stl', 'orient', 'holes', 'store', 'engine', 'orca-templates', 'colour-changes', 'export3mf'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const K = vm.runInContext('({makeGeom, compute, getMat, store, exportTemplate, withZOffset, build3mf})', ctx);

function box(x0, y0, z0, x1, y1, z1) {
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  return [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].map(t => t.map(i => v[i]));
}
// Zylinder entlang X: Achse bei (y0, z0), Radius R, von x0 bis x1, Normalen nach außen
function zylinderX(x0, x1, y0, z0, R, seg = 64) {
  const t = [], p = (x, k) => [x, y0 + R * Math.cos(2 * Math.PI * k / seg), z0 + R * Math.sin(2 * Math.PI * k / seg)];
  for (let k = 0; k < seg; k++) {
    t.push([p(x0, k), p(x1, k + 1), p(x1, k)], [p(x0, k), p(x0, k + 1), p(x1, k + 1)]);
    t.push([[x0, y0, z0], p(x0, k + 1), p(x0, k)], [[x1, y0, z0], p(x1, k), p(x1, k + 1)]);
  }
  return t;
}
const teil = name => K.makeGeom(name, Float32Array.from([
  ...box(0, 0, 0, 14, 14, 1.5), ...box(2, 2, 1.5, 12, 12, 20), ...zylinderX(12, 28, 7, 12, 4)
].flat(2)));

const base = { printer: PRINTER, nozD: NOZZLE, nozM: 'steel_stainless', material: MATERIAL, object: 'general', goal: 'balanced',
  load: 'medium', support: 'allow', supportLevel: 'balanced', thresh: '45' };
const parts = Z_ABSTAENDE.map(z => {
  const geom = teil('Stuetzen-Test Z ' + z.toFixed(2).replace('.', ',') + ' mm');
  const r = K.compute(base, geom, { getMat: K.getMat, settings: K.store.settings });
  if (!r.supOn) throw Error('Stützen nicht aktiv für ' + geom.name + ' (' + r.sup + ')');
  r.supZ = { top: z, bottom: z };
  return { geom, r };
});
const res = K.build3mf(K.withZOffset(K.exportTemplate(PRINTER, NOZZLE), Z_OFFSET), parts[0].r, parts, 0, fflate, null);
const ziel = process.argv[2] || path.join(ROOT, 'testdaten', 'stuetzentest-U1-PETG.3mf');
fs.mkdirSync(path.dirname(ziel), { recursive: true });
fs.writeFileSync(ziel, res.bytes);
console.log(ziel + ' (' + res.bytes.length + ' Byte, ' + res.plateCount + ' Platte)');
console.log('Je Teil abweichende Objektwerte:', JSON.stringify(res.objectChanges.map(o => [o.name, o.changes.map(c => c.key + '=' + c.value)])));
