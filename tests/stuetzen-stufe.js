'use strict';
/* Prüft die Stützen-Stufe (analyze in js/stl.js): eine fast waagerechte Decke darf nie als "few"
   (Stützen meist nicht nötig) durchgehen, auch wenn die Überhangfläche unter 100 mm² bleibt.
   Anlass: Hacken_V1.stl liegend – 277 mm² Überhang, davon 148 mm² Decke, Empfehlung "Meist nicht nötig". */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const ctx = vm.createContext({ console, TextDecoder });
for (const f of ['util', 'stl'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const K = vm.runInContext('({makeGeom, analyze})', ctx);

let pass = 0, fail = 0;
function check(name, ok, detail) { if (ok) pass++; else { fail++; console.log('FEHLER ' + name + (detail !== undefined ? ': ' + detail : '')); } }

function boxTris(x0, y0, z0, x1, y1, z1) {
  const v = [[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]];
  return [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]].map(t => t.map(i => v[i]));
}
const flat = tris => Float32Array.from(tris.flat(2));

// Pilz: Stiel 4×4×10 auf dem Bett, Hut (Seite h) 2 mm dick darauf. Decke unter dem Hut = h² − 16 (aus der Konstruktion).
function pilz(h) {
  const o = (h - 4) / 2;
  return K.makeGeom('pilz', flat([...boxTris(o, o, 0, o + 4, o + 4, 10), ...boxTris(0, 0, 10, h, h, 12)]));
}

const nahe = (a, b, tol) => Math.abs(a - b) <= tol;

// 12×12-Hut: Decke 128 mm² (> 50), Überhang insgesamt unter 300 mm² → muss "needed" sein
const gross = K.analyze(pilz(12), 45);
check('Hut 12×12: Decke ≈ 128 mm²', nahe(gross.ceiling, 128, 2), gross.ceiling);
check('Hut 12×12: Überhang < 300 mm², trotzdem "needed"', gross.flagged < 300 && gross.level === 'needed', JSON.stringify(gross));

// Konsole: Block 20×20×10 auf dem Bett, seitlich ein Regal (Tiefe 5, Breite w) bei z = 6…8.
// Freie Decke unter dem Regal = 5 · w (aus der Konstruktion, keine verdeckte Fläche).
const regal = w => K.makeGeom('regal', flat([...boxTris(0, 0, 0, 20, 20, 10), ...boxTris(20, 0, 6, 25, w, 8)]));
const knapp = K.analyze(regal(9), 45);
check('Regal 5×9: Decke ≈ 45 mm²', nahe(knapp.ceiling, 45, 1), knapp.ceiling);
check('Regal 5×9: Decke unter der Grenze, bleibt "few"', knapp.level === 'few', JSON.stringify(knapp));
const genau = K.analyze(regal(10), 45);
check('Regal 5×10: Decke genau 50 mm² = Grenze, "needed"', nahe(genau.ceiling, 50, 0.5) && genau.level === 'needed', JSON.stringify(genau));
const drueber = K.analyze(regal(12), 45);
check('Regal 5×12: Decke ≈ 60 mm², "needed"', nahe(drueber.ceiling, 60, 1) && drueber.level === 'needed', JSON.stringify(drueber));

// Ohne Überhang bleibt es bei "none"
const quader = K.analyze(K.makeGeom('q', flat(boxTris(0, 0, 0, 20, 20, 20))), 45);
check('Quader: "none"', quader.level === 'none', JSON.stringify(quader));

// Waagerechter Zylinderarm (Radius R, Länge L) am Stamm 20×20×25 – wie der Haken. Bogen ±45° um die Unterseite
// überhängt über 45°: Fläche = R · (π/2) · L, davon fast waagerecht (±9,9°) nur R · 0,345 · L (aus der Konstruktion).
function arm(R, L, seg = 360, B = 20) {
  const t = [], y0 = 10, z0 = 15;
  const p = (x, k) => [x, y0 + R * Math.cos(2 * Math.PI * k / seg), z0 + R * Math.sin(2 * Math.PI * k / seg)];
  for (let k = 0; k < seg; k++) {
    t.push([p(20, k), p(20 + L, k), p(20 + L, k + 1)], [p(20, k), p(20 + L, k + 1), p(20, k + 1)]);
  }
  return K.makeGeom('arm', flat([...boxTris(0, 0, 0, 20, B, 25), ...t]));
}
const grossArm = K.analyze(arm(5, 14), 45);
check('Zylinderarm R5 L14: Überhang ≈ 110 mm², Decke unter 50', nahe(grossArm.flagged, 5 * Math.PI / 2 * 14, 4) && grossArm.ceiling < 50, JSON.stringify(grossArm));
check('Zylinderarm R5 L14: über 100 mm² = "needed"', grossArm.level === 'needed', grossArm.level);
const kleinArm = K.analyze(arm(3, 10), 45);
check('Zylinderarm R3 L10: Überhang ≈ 47 mm² bleibt "few"', nahe(kleinArm.flagged, 3 * Math.PI / 2 * 10, 3) && kleinArm.level === 'few', JSON.stringify(kleinArm));

// Grenze 100 mm²: knapp darunter "few", knapp darüber "needed" (R·π/2·L: 4,5·12 = 84,8 / 5,5·12 = 103,7)
const knappUnter = K.analyze(arm(4.5, 12), 45);
check('Zylinderarm R4,5 L12: Überhang ≈ 85 mm² = "few"', nahe(knappUnter.flagged, 4.5 * Math.PI / 2 * 12, 3) && knappUnter.level === 'few', JSON.stringify(knappUnter));
const knappUeber = K.analyze(arm(5.5, 12), 45);
check('Zylinderarm R5,5 L12: Überhang ≈ 104 mm² = "needed"', nahe(knappUeber.flagged, 5.5 * Math.PI / 2 * 12, 3) && knappUeber.level === 'needed', JSON.stringify(knappUeber));
// 3-%-Seite: Stamm 20×60×25 hat ≈ 6.400 mm² Oberfläche (3 % ≈ 192 mm²); Arm R5 L14 (≈110 mm²) bleibt dort "few"
const gStamm = arm(5, 14, 360, 60), grossStamm = K.analyze(gStamm, 45);
check('großer Stamm: Überhang ≈ 110 mm² < 3 % der Oberfläche = "few"', nahe(grossStamm.flagged, 5 * Math.PI / 2 * 14, 4) && gStamm.total * 0.03 > 150 && grossStamm.level === 'few', JSON.stringify(grossStamm) + ' total ' + gStamm.total);

console.log(pass + '/' + (pass + fail) + ' bestanden');
process.exit(fail ? 1 : 0);
