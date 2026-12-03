'use strict';
/* Stützen-Analyse: schräge Flächen (bis 70°) ganz im untersten Millimeter zählen nicht als Überhang.
   Anlass (2026-12-03): Handyhülle mit verrundeter Unterkante wurde als „Stützen nötig“ gemeldet, das Original
   druckt ohne Stützen. Sollwerte aus der Konstruktion der Prüfkörper, nicht aus der Ausgabe. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const ctx = vm.createContext({ console, TextDecoder });
for (const f of ['util', 'stl', 'orient'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const K = vm.runInContext('({analyze, makeGeom, scoreOrientation, evaluateOrientations, IDENTITY3})', ctx);

let pass = 0, fail = 0;
const check = (n, ok, d) => { if (ok) pass++; else { fail++; console.log('FEHLER ' + n + (d !== undefined ? ': ' + d : '')); } };

const A = 30, H = 10;
/* Quadratischer Körper aus Ringen [Seitenlänge, Höhe], von unten nach oben, mit Boden und Deckel. */
function body(rings, dz = 0) {
  const ring = ([s, z]) => [[-s / 2, -s / 2, z + dz], [s / 2, -s / 2, z + dz], [s / 2, s / 2, z + dz], [-s / 2, s / 2, z + dz]];
  const R = rings.map(ring), tris = [];
  const quad = (a, b, c, d) => tris.push([a, b, c], [a, c, d]);
  const lo = R[0], hi = R[R.length - 1];
  quad(lo[0], lo[3], lo[2], lo[1]);
  quad(hi[0], hi[1], hi[2], hi[3]);
  for (let k = 0; k + 1 < R.length; k++)
    for (let i = 0; i < 4; i++) quad(R[k][i], R[k][(i + 1) % 4], R[k + 1][(i + 1) % 4], R[k + 1][i]);
  return K.makeGeom('pruefkoerper', Float32Array.from(tris.flat(2)));
}
/* Fase ab Höhe z0, Höhe h, Auskragung d je Seite; Fläche = vier Trapeze */
const chamfer = (h, d, z0 = 0, dz = 0) => body((z0 ? [[A, 0]] : []).concat([[A, z0], [A + 2 * d, z0 + h], [A + 2 * d, H]]), dz);
const slope = (h, d) => 4 * (A + d) * Math.hypot(h, d);
const tan = deg => Math.tan(deg * Math.PI / 180);
const near = (a, b) => Math.abs(a - b) < 0.5;
const show = r => JSON.stringify(r);

// 60°-Fase, 0,8 mm hoch, auf dem Bett: ca. 201 mm² – zählt nicht
let r = K.analyze(chamfer(0.8, 0.8 * tan(60)), 45);
check('0,8-mm-Fase am Bett: kein Überhang', r.flagged === 0 && r.level === 'none', show(r));
// Grenze: Oberkante genau 1,0 mm zählt nicht, 1,05 mm zählt
r = K.analyze(chamfer(1, tan(60)), 45);
check('Oberkante genau 1 mm: zählt nicht', r.flagged === 0, show(r));
r = K.analyze(chamfer(1.05, 1.05 * tan(60)), 45);
check('Oberkante 1,05 mm: zählt voll', near(r.flagged, slope(1.05, 1.05 * tan(60))), r.flagged + ' / ' + slope(1.05, 1.05 * tan(60)));
// Hohe 60°-Fase ab Bett: zählt voll
r = K.analyze(chamfer(3, 3 * tan(60)), 45);
check('3-mm-Fase am Bett: zählt voll, Stützen nötig', near(r.flagged, slope(3, 3 * tan(60))) && r.level === 'needed', show(r));
// Dieselbe kleine Fase in 5 mm Höhe: zählt
r = K.analyze(chamfer(0.8, 0.8 * tan(60), 5), 45);
check('0,8-mm-Fase in 5 mm Höhe: zählt', near(r.flagged, slope(0.8, 0.8 * tan(60))), r.flagged + ' / ' + slope(0.8, 0.8 * tan(60)));
// Fast waagerechte Decke (84,3°) im untersten Millimeter: zählt weiter
r = K.analyze(chamfer(0.8, 8), 45);
check('84°-Fläche am Bett: zählt als Decke', near(r.flagged, slope(0.8, 8)) && near(r.ceiling, slope(0.8, 8)) && r.level === 'needed', show(r));
// 75°-Fase im untersten Millimeter: über der 70°-Grenze, zählt
r = K.analyze(chamfer(0.8, 0.8 * tan(75)), 45);
check('75°-Fase am Bett: zählt', near(r.flagged, slope(0.8, 0.8 * tan(75))), r.flagged + ' / ' + slope(0.8, 0.8 * tan(75)));
// Grenze 1 mm auch bei krummer z-Lage (Float32-Rundung)
r = K.analyze(chamfer(1, tan(60), 0, 0.1), 45);
check('Oberkante genau 1 mm, Modell ab z = 0,1: zählt nicht', r.flagged === 0, show(r));
// Bett = tiefster Punkt, nicht z = 0
r = K.analyze(chamfer(0.8, 0.8 * tan(60), 0, -6.05), 45);
check('verschobenes Modell (z ab −6,05): kein Überhang', r.flagged === 0, show(r));

// Lage-Bewertung (orient.js) rechnet wie das Datenblatt
const support = g => { const s = K.scoreOrientation(g.pos, 45); return s.onBed + s.onPart; };
check('Lage: 0,8-mm-Fase am Bett: keine Stützfläche', support(chamfer(0.8, 0.8 * tan(60))) === 0, support(chamfer(0.8, 0.8 * tan(60))));
check('Lage: Oberkante genau 1 mm ab z = 0,1: keine Stützfläche', support(chamfer(1, tan(60), 0, 0.1)) === 0);
check('Lage: verschobenes Modell: keine Stützfläche', support(chamfer(0.8, 0.8 * tan(60), 0, -6.05)) === 0);
for (const [name, h, d, z0] of [['3-mm-Fase', 3, 3 * tan(60), 0], ['75°-Fase am Bett', 0.8, 0.8 * tan(75), 0], ['Fase in 5 mm Höhe', 0.8, 0.8 * tan(60), 5]]) {
  const v = support(chamfer(h, d, z0));
  check('Lage: ' + name + ' zählt voll', Math.abs(v - slope(h, d)) < 1, v + ' / ' + slope(h, d));
}
// Platte 100×100×10 mit 0,9-mm-Fase am Bett: vorher Vorschlag „umdrehen“, obwohl nichts zu stützen ist
const plate = body([[100, 0], [100 + 1.8 * tan(60), 0.9], [100 + 1.8 * tan(60), 10]]);
const ev = K.evaluateOrientations(plate.pos, K.IDENTITY3, 45);
check('Lage: Platte mit Unterkantenfase bekommt keinen Vorschlag', ev.suggestion === null, JSON.stringify(ev.suggestion));

/* Netze über 20 000 Dreiecke: Die Lage-Bewertung vereinfacht sie; aktuelle und angezeigte Lagen müssen trotzdem vom
   Originalnetz stammen. Quader aus Ringen, jede Seite in m Streifen geteilt. */
function fine(rings, w, d, m) {
  const ring = ([grow, z]) => {
    const x = w / 2 + grow, y = d / 2 + grow, c = [[-x, -y], [x, -y], [x, y], [-x, y]], pts = [];
    for (let i = 0; i < 4; i++) for (let k = 0; k < m; k++) pts.push([c[i][0] + (c[(i + 1) % 4][0] - c[i][0]) * k / m, c[i][1] + (c[(i + 1) % 4][1] - c[i][1]) * k / m, z]);
    return pts;
  };
  const R = rings.map(ring), n = 4 * m, tris = [];
  for (let k = 0; k + 1 < R.length; k++)
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; tris.push([R[k][i], R[k][j], R[k + 1][j]], [R[k][i], R[k + 1][j], R[k + 1][i]]); }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tris.push([[0, 0, rings[0][1]], R[0][j], R[0][i]], [[0, 0, rings[rings.length - 1][1]], R[R.length - 1][i], R[R.length - 1][j]]);
  }
  return K.makeGeom('fein', Float32Array.from(tris.flat(2)));
}
// Unterkante mit R = 2: über 45° nur bis 2·(1 − cos 45°) = 0,59 mm Höhe → nichts zu stützen
const arc = Array.from({ length: 25 }, (_, k) => { const p = k / 24 * Math.PI / 2; return [2 * (Math.sin(p) - 1), 2 * (1 - Math.cos(p))]; });
const round = fine(arc.concat([[0, 12]]), 80, 160, 110);
check('Prüfkörper über 20 000 Dreiecke', round.n > 20000, round.n);
check('fein gerundet: Datenblatt ohne Überhang', K.analyze(round, 45).flagged === 0, show(K.analyze(round, 45)));
let big = K.evaluateOrientations(round.pos, K.IDENTITY3, 45);
check('fein gerundet: Lage-Box ohne Stützfläche und ohne Vorschlag', big.current.onBed + big.current.onPart === 0 && big.suggestion === null,
  JSON.stringify([big.current.onBed, big.current.onPart, !!big.suggestion]));
/* 3-mm-Fase 60° an 200 × 200 in 30 Stufen zu 0,1 mm: die unteren zehn liegen im untersten Millimeter und zählen nicht,
   es bleiben die vier Trapeze von z = 1 bis 3 (Schräglänge 4 mm, mittlere Breite bei z = 2). */
const d3 = 3 * tan(60), wide = fine(Array.from({ length: 31 }, (_, k) => [d3 * (k / 30 - 1), 3 * k / 30]).concat([[0, 20]]), 200, 200, 90);
const exp = 4 * (200 - 2 * d3 + 2 * 2 * tan(60)) * 4;
check('fein gefast: Datenblatt nennt die Fläche ab 1 mm', Math.abs(K.analyze(wide, 45).flagged - exp) < 1, K.analyze(wide, 45).flagged + ' / ' + exp);
big = K.evaluateOrientations(wide.pos, K.IDENTITY3, 45);
const got = big.current.onBed + big.current.onPart;
check('fein gefast: Lage-Box nennt dieselbe Fläche, Vorschlag vorhanden', wide.n > 20000 && Math.abs(got - exp) < exp * 0.01 && !!big.suggestion, got + ' / ' + exp);

console.log(fail ? 'FEHLER: ' + fail + ' von ' + (pass + fail) : pass + '/' + (pass + fail) + ' bestanden');
process.exit(fail ? 1 : 0);
