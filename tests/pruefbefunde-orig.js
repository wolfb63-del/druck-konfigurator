'use strict';
/* Regressionstests zu den vier Befunden der unabhängigen Prüfung (docs/VERGLEICH.md 6b, Nr. 1-4),
   zurückportiert in die Originalmodule: (1) NaN-Dreiecke und falsche 3MF-Indizes, (2) nach innen gewundene
   Teile, (3) Überhangwinkel exakt 45°, (4) Kugel-/Torus-Hohlräume sind kein Bohrloch.
   Sollwerte stammen aus der Konstruktion der Prüfkörper, nicht aus der Ausgabe des Codes.
   Gegenprobe: PRUEFBEFUNDE_JS=<Ordner> lädt util/stl/import/holes/... aus einem anderen js-Ordner (z. B. einer
   Kopie mit deaktivierter Korrektur) – die Tests des jeweiligen Befunds müssen dort fehlschlagen.
   Aufruf: node tests/pruefbefunde-orig.js */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const fflate = require('../vendor/fflate.min.js');

const JS = process.env.PRUEFBEFUNDE_JS || path.join(__dirname, '..', 'js');
const ctx = vm.createContext({ console, TextDecoder });
for (const f of ['util', 'stl', 'colour-changes', 'import', 'orient', 'holes'])
  vm.runInContext(fs.readFileSync(path.join(JS, f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const K = vm.runInContext('({importModels, makeGeom, analyze, findHoles})', ctx);

let pass = 0, fail = 0;
function check(name, ok, detail) { if (ok) pass++; else { fail++; console.log('FEHLER ' + name + (detail !== undefined ? ': ' + detail : '')); } }
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// ---------- Prüfkörper-Erzeuger (Dreiecke als [[x,y,z]×3], Windung nach außen) ----------
function box(x0, y0, z0, x1, y1, z1, inward) {
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return f.map(t => (inward ? [t[0], t[2], t[1]] : t).map(i => v[i]));
}
const flat = tris => Float32Array.from(tris.flat(2));
function stlBytes(tris) {
  const b = Buffer.alloc(84 + tris.length * 50); b.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => t.flat().forEach((c, j) => b.writeFloatLE(c, 84 + i * 50 + 12 + j * 4)));
  return new Uint8Array(b.buffer, b.byteOffset, b.length);
}
const imp = entries => K.importModels(entries, fflate);
const stl = (name, tris) => ({ name, bytes: stlBytes(tris) });
const u8 = s => fflate.strToU8(s);
function threeMF(meshes) {   // meshes: [{v:[[x,y,z]], t:[[a,b,c]]}] je ein Objekt und ein Build-Item
  const objs = meshes.map((m, i) => '<object id="' + (i + 1) + '" type="model"><mesh><vertices>' +
    m.v.map(p => '<vertex x="' + p[0] + '" y="' + p[1] + '" z="' + p[2] + '"/>').join('') + '</vertices><triangles>' +
    m.t.map(t => '<triangle v1="' + t[0] + '" v2="' + t[1] + '" v3="' + t[2] + '"/>').join('') + '</triangles></mesh></object>').join('');
  const items = meshes.map((m, i) => '<item objectid="' + (i + 1) + '"/>').join('');
  return fflate.zipSync({
    '_rels/.rels': u8('<Relationships><Relationship Target="/3D/3dmodel.model" Id="rel-1"/></Relationships>'),
    '3D/3dmodel.model': u8('<?xml version="1.0"?><model unit="millimeter"><resources>' + objs + '</resources><build>' + items + '</build></model>')
  });
}
const cubeMesh = (s, inward) => {
  const v = [[0, 0, 0], [s, 0, 0], [s, s, 0], [0, s, 0], [0, 0, s], [s, 0, s], [s, s, s], [0, s, s]];
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
  return { v, t: inward ? f.map(t => [t[0], t[2], t[1]]) : f };
};
const triCount = p => p.pos.length / 9;
const hasNote = (r, re) => r.notes.some(n => re.test(n));

// ---------- Befund 1: NaN/Unendlich-Dreiecke, falsche 3MF-Indizes ----------
{
  const nanTri = [[NaN, 0, 0], [1, 0, 0], [0, 1, 0]], infTri = [[0, 0, 0], [Infinity, 0, 0], [0, 1, 0]];
  const r = imp([stl('nan.stl', [...box(0, 0, 0, 20, 20, 20), nanTri, infTri])]);
  const p = r.parts[0];
  check('B1 STL: NaN/Infinity-Dreiecke verworfen (12 von 14 bleiben)', triCount(p) === 12, triCount(p));
  check('B1 STL: alle Koordinaten endlich', p.pos.every(Number.isFinite));
  check('B1 STL: Hinweis nennt 2 ungültige Dreiecke', hasNote(r, /2 ungültige/), r.notes.join('|'));
  const g = K.makeGeom(p.name, p.pos);
  check('B1 STL: total = 6 · 400 = 2400 (Würfel 20)', near(g.total, 2400, 1e-6), g.total);
  check('B1 STL: Bounding-Box endlich 20 × 20 × 20', g.x === 20 && g.y === 20 && g.z === 20, [g.x, g.y, g.z].join('x'));
  let msg = '';
  try { imp([stl('nur-nan.stl', [nanTri])]); } catch (e) { msg = e.message; }
  check('B1 STL: nur ungültige Dreiecke -> Fehlermeldung statt leerem Teil', /Keine gültigen Dreiecke/.test(msg), msg);
}
{
  const m = cubeMesh(20, false); m.t.push([0, 1, 999]);   // Index 999 liegt außerhalb der 8 Eckpunkte
  const r = imp([{ name: 'index.3mf', bytes: threeMF([m]) }]);
  const p = r.parts[0];
  check('B1 3MF: Dreieck mit Index außerhalb verworfen (12 bleiben)', triCount(p) === 12, triCount(p));
  check('B1 3MF: alle Koordinaten endlich', p.pos.every(Number.isFinite));
  check('B1 3MF: Hinweis nennt 1 ungültiges Dreieck', hasNote(r, /1 ungültige.*Eckpunktindex/), r.notes.join('|'));
  check('B1 3MF: total = 2400', near(K.makeGeom('x', p.pos).total, 2400, 1e-6), K.makeGeom('x', p.pos).total);
}

// ---------- Befund 2: nach innen gewundene Teile ----------
const sameTris = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
{
  const r = imp([stl('innen.stl', box(0, 0, 0, 20, 20, 20, true))]);
  const g = K.makeGeom('x', r.parts[0].pos), a = K.analyze(g, 45);
  check('B2 invertierter Würfel: Überhang 0 mm² (Sollwert: Würfel liegt flach auf dem Bett)', near(a.flagged, 0, 1e-6), a.flagged);
  check('B2 invertierter Würfel: Hinweis "gedreht"', hasNote(r, /gedreht/), r.notes.join('|'));
  check('B2 invertierter Würfel: Pos = korrekt gewundener Würfel', sameTris(r.parts[0].pos, flat(box(0, 0, 0, 20, 20, 20))));
}
{
  const r = imp([stl('aussen.stl', box(0, 0, 0, 20, 20, 20))]);
  check('B2 korrekter Würfel: unverändert, kein Hinweis', sameTris(r.parts[0].pos, flat(box(0, 0, 0, 20, 20, 20))) && !hasNote(r, /gedreht|innen/), r.notes.join('|'));
}
{
  // Hohlkörper: Außenschale nach außen, Innenschale nach innen (korrekt) -> Volumen 30³ − 24³ > 0, bleibt
  const hohl = [...box(0, 0, 0, 30, 30, 30), ...box(3, 3, 3, 27, 27, 27, true)];
  const r = imp([stl('hohl.stl', hohl)]);
  check('B2 Hohlkörper mit korrekter Innenschale: 1 Teil, unverändert, kein Hinweis',
    r.parts.length === 1 && sameTris(r.parts[0].pos, flat(hohl)) && !hasNote(r, /gedreht/), r.parts.length + ' ' + r.notes.join('|'));
  // alles invertiert (Außen nach innen, Innen nach außen) -> Gesamtvolumen negativ -> wird gedreht
  const hohlInv = [...box(0, 0, 0, 30, 30, 30, true), ...box(3, 3, 3, 27, 27, 27)];
  const r2 = imp([stl('hohl-inv.stl', hohlInv)]);
  check('B2 komplett invertierter Hohlkörper: gedreht, Ergebnis = korrekter Hohlkörper',
    r2.parts.length === 1 && sameTris(r2.parts[0].pos, flat(hohl)) && hasNote(r2, /gedreht/), r2.parts.length + ' ' + r2.notes.join('|'));
}
{
  // Zwei getrennte Körper in einer Datei: nur der invertierte wird gedreht (Entscheidung je Teil)
  const r = imp([stl('zwei.stl', [...box(0, 0, 0, 10, 10, 10), ...box(40, 0, 0, 50, 10, 10, true)])]);
  check('B2 je Teil: 2 Teile, Teil 1 unverändert, Teil 2 gedreht, genau ein Hinweis',
    r.parts.length === 2 && sameTris(r.parts[0].pos, flat(box(0, 0, 0, 10, 10, 10))) && sameTris(r.parts[1].pos, flat(box(40, 0, 0, 50, 10, 10))) &&
    r.notes.filter(n => /gedreht/.test(n)).length === 1, r.parts.length + ' ' + r.notes.join('|'));
}
{
  const r = imp([{ name: 'innen.3mf', bytes: threeMF([cubeMesh(20, true)]) }]);
  const a = K.analyze(K.makeGeom('x', r.parts[0].pos), 45);
  check('B2 3MF invertiert: Überhang 0, Hinweis', near(a.flagged, 0, 1e-6) && hasNote(r, /gedreht/), a.flagged + ' ' + r.notes.join('|'));
}
{
  // Flaches offenes Netz (Quadrat aus 2 Dreiecken): Volumen ~0, wird nicht angefasst
  const quad = [[[0, 0, 5], [10, 0, 5], [10, 10, 5]], [[0, 0, 5], [10, 10, 5], [0, 10, 5]]];
  const r = imp([stl('flaeche.stl', quad.map(t => t.slice().reverse()))]);
  check('B2 offenes Flächenstück bleibt unverändert, kein Hinweis', sameTris(r.parts[0].pos, flat(quad.map(t => t.slice().reverse()))) && !hasNote(r, /gedreht/), r.notes.join('|'));
}

// ---------- Befund 3: Überhangwinkel exakt 45° ----------
// Keil mit Querschnitt (0,0),(x1,z1),(0,z1) in XZ, Tiefe in Y; Hypotenuse zeigt nach unten, Winkel zur
// Senkrechten = atan(x1/z1) -> bei x1 = z1 exakt 45° (Sollwert aus der Konstruktion).
function keil(x1, z1, tiefe, dx, dy, dz) {
  const a = [0, 0, 0], b = [x1, 0, z1], c = [0, 0, z1], a2 = [0, tiefe, 0], b2 = [x1, tiefe, z1], c2 = [0, tiefe, z1];
  const tris = [[a, c, b], [a2, b2, c2], [a, b, b2], [a, b2, a2], [c, c2, b2], [c, b2, b], [a, a2, c2], [a, c2, c]];
  // Aufschreibung oben in (p, q, r), Umlaufsinn nach außen = (p, r, q)
  return tris.map(t => [t[0], t[2], t[1]].map(p => [p[0] + dx, p[1] + dy, p[2] + dz]));
}
{
  const faelle = [[0.1, 17.3, -4.1], [1, 17.3, -4.1], [3.7, 17.3, -4.1], [12.9, 17.3, -4.1], [37.3, 17.3, -4.1], [7.7, 0.3, 123.4], [5.3, -41.7, 9.9], [11.1, 3.3, 7.7]];
  const ueber = faelle.map(([s, dx, dy]) => K.analyze(K.makeGeom('k', flat(keil(10 * s, 10 * s, 20 * s, dx, dy, 0))), 45).flagged);
  check('B3 Keil exakt 45° (8 Maßstäbe/Lagen): kein Überhang', ueber.every(v => v === 0), ueber.join(','));
  /* Float32-Koordinaten: bei diesen Lagen liegt der ungerundete Winkel um 1e-6 … 5e-6° über 45
     (gefunden per Suche, Werte mit einer Nachkommastelle wie aus einem CAD-Export). */
  const knapp = [[26.7, -19, 15.9, 88.9], [28, -36.7, 28.7, 71.2], [24.3, -65.5, 7.3, 68.9], [21.9, 1.8, 13.9, 60.8]];
  const ueber2 = knapp.map(([w, dx, dy, dz]) => K.analyze(K.makeGeom('k', flat(keil(w, w, 20, dx, dy, dz))), 45).flagged);
  check('B3 Keil 45° mit Float32-Rauschen (4 Lagen, ungerundet bis 5e-6° darüber): kein Überhang', ueber2.every(v => v === 0), ueber2.join(','));
  const g = K.makeGeom('k', flat(keil(10, 9.99, 20, 0, 0, 0)));   // atan(10/9.99) = 45,0286°
  const soll = Math.hypot(10, 9.99) * 20;
  check('B3 Keil 45,03° zählt als Überhang, Fläche = Länge · Tiefe', near(K.analyze(g, 45).flagged, soll, 0.05), K.analyze(g, 45).flagged + ' soll ' + soll.toFixed(2));
  const g2 = K.makeGeom('k', flat(keil(10, 10.01, 20, 0, 0, 0)));   // 44,97° -> druckbar
  check('B3 Keil 44,97° kein Überhang', K.analyze(g2, 45).flagged === 0, K.analyze(g2, 45).flagged);
}

// ---------- Befund 4: Kugel-/Torus-Hohlräume sind kein Bohrloch ----------
function kugelHohlraum(R, cx, cy, cz, baender, segmente) {   // Normalen zeigen ins Zentrum (Hohlraum)
  const out = [];
  const pt = (b, s) => { const th = Math.PI * b / baender, ph = 2 * Math.PI * s / segmente; return [cx + R * Math.sin(th) * Math.cos(ph), cy + R * Math.sin(th) * Math.sin(ph), cz + R * Math.cos(th)]; };
  for (let b = 0; b < baender; b++) for (let s = 0; s < segmente; s++) {
    const p00 = pt(b, s), p01 = pt(b, s + 1), p10 = pt(b + 1, s), p11 = pt(b + 1, s + 1);
    out.push([p00, p01, p10], [p01, p11, p10]);
  }
  return out;
}
function torusHohlraum(R, r, cx, cy, cz, n, m) {   // Hohlraum in Torusform, Normalen zeigen in die Röhre
  const out = [], pt = (i, j) => { const u = 2 * Math.PI * i / n, v = 2 * Math.PI * j / m; return [cx + (R + r * Math.cos(v)) * Math.cos(u), cy + (R + r * Math.cos(v)) * Math.sin(u), cz + r * Math.sin(v)]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), d = pt(i, j + 1);
    out.push([a, c, b], [a, d, c]);
  }
  return out;
}
const loecher = tris => K.findHoles(K.makeGeom('t', flat(tris)));
const beschr = h => h.map(x => x.axis + ' Ø' + (2 * x.r).toFixed(1) + ' t' + x.depth.toFixed(2)).join(', ');
{
  const block = box(0, 0, 0, 60, 60, 40);
  for (const [R, bd] of [[4, 24], [8, 24], [12, 24], [4, 60], [8, 60], [12, 60], [8, 120], [8, 200], [12, 25], [8, 31], [10, 27]]) {
    const h = loecher([...block, ...kugelHohlraum(R, 30, 30, 20, bd, 48)]);
    check('B4 Kugelhohlraum R=' + R + ', ' + bd + ' Bänder: 0 Löcher', h.length === 0, beschr(h));
  }
  const ht = loecher([...block, ...torusHohlraum(14, 5, 30, 30, 20, 64, 24)]);
  check('B4 Torushohlraum (R 14, r 5): 0 Löcher', ht.length === 0, beschr(ht));
}
// Positivkontrollen: echte Löcher bleiben (Konstruktion: Platte 40 × 40 × 6, Loch Ø 5 bzw. Profil unten)
function plateRevolved(size, h, profile, cx, cy, n = 48) {   // profile: [[r, w]] aufsteigend in w, Normalen der Lochwand zur Achse
  const tris = [], half = size / 2;
  const sq = a => { const c = Math.cos(a), s = Math.sin(a), k = half / Math.max(Math.abs(c), Math.abs(s)); return [cx + k * c, cy + k * s]; };
  const ci = (a, r) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const rb = profile[0][0], rt = profile[profile.length - 1][0];
  for (let i = 0; i < n; i++) {
    const a = 2 * Math.PI * i / n, b = 2 * Math.PI * (i + 1) / n, [oa, ob] = [sq(a), sq(b)];
    tris.push([[...ci(a, rt), h], [...oa, h], [...ob, h]], [[...ci(a, rt), h], [...ob, h], [...ci(b, rt), h]]);
    tris.push([[...ci(a, rb), 0], [...ob, 0], [...oa, 0]], [[...ci(a, rb), 0], [...ci(b, rb), 0], [...ob, 0]]);
    tris.push([[...oa, 0], [...ob, 0], [...ob, h]], [[...oa, 0], [...ob, h], [...oa, h]]);
    for (let k = 0; k + 1 < profile.length; k++) {
      const [r0, w0] = profile[k], [r1, w1] = profile[k + 1];
      tris.push([[...ci(a, r0), w0], [...ci(b, r1), w1], [...ci(b, r0), w0]], [[...ci(a, r0), w0], [...ci(a, r1), w1], [...ci(b, r1), w1]]);
    }
  }
  return tris;
}
{
  let h = loecher(plateRevolved(40, 6, [[2.5, 0], [2.5, 6]], 20, 20));
  check('B4 Kontrolle: zylindrisches Loch Ø 5 bleibt', h.length === 1 && near(2 * h[0].r, 5, 0.1) && near(h[0].depth, 6, 1e-6), beschr(h));
  const t = Math.tan(2 * Math.PI / 180) * 6;   // 2° Auszugsschräge über 6 mm
  h = loecher(plateRevolved(40, 6, [[2.5, 0], [2.5 - t, 6]], 20, 20));
  check('B4 Kontrolle: Loch mit 2° Auszugsschräge bleibt', h.length === 1 && near(h[0].depth, 6, 1e-6), beschr(h));
  // beidseitig verrundeter Rand (Radius 1, 16 Segmente je Viertelkreis), Wand dazwischen zylindrisch
  const rho = 1, r0 = 2.5, prof = [];
  for (let k = 0; k <= 16; k++) { const th = Math.PI / 2 * k / 16; prof.push([r0 + rho * (1 - Math.sin(th)), rho * (1 - Math.cos(th))]); }
  for (let k = 16; k >= 0; k--) { const th = Math.PI / 2 * k / 16; prof.push([r0 + rho * (1 - Math.sin(th)), 6 - rho * (1 - Math.cos(th))]); }
  h = loecher(plateRevolved(40, 6, prof, 20, 20));
  check('B4 Kontrolle: Loch mit verrundetem Rand bleibt', h.length === 1 && near(2 * h[0].r, 5, 0.6), beschr(h));
}


// ---------- Nachtrag aus der zweiten Prüfung: H1 Sackloch mit rundem Grund, H2 Laufzeit flacher Löcher ----------
{
  // Sackloch r=3, Tiefe 10 in Block 40 × 40 × 20 (Oberseite w=20, Grund bei w=10). Soll: 1 Loch, r=3.
  const wall = [[3, 13], [3, 20]];
  for (const N of [4, 8, 16]) {
    const bowl = [];
    for (let k = 0; k <= N; k++) { const th = Math.PI / 2 * k / N; bowl.push([3 * Math.sin(th), 10 + 3 * (1 - Math.cos(th))]); }
    const h = loecher(plateRevolved(40, 20, [...bowl, ...wall.slice(0, 2).filter((p, i) => i > 0 || bowl[bowl.length - 1][1] < 13)], 20, 20, 48));
    check('H1 Sackloch r=3, Halbkugelgrund, ' + N + ' Ringe: 1 Loch r=3', h.length === 1 && near(h[0].r, 3, 0.15), beschr(h));
  }
  for (const N of [2, 4, 8]) {   // Bodenverrundung f=1 mm: Viertelkreis von (2,10) nach (3,11), Wand bis 20
    const prof = [[0, 10]];
    for (let k = 0; k <= N; k++) { const th = Math.PI / 2 * k / N; prof.push([2 + Math.sin(th), 10 + (1 - Math.cos(th))]); }
    prof.push([3, 20]);
    const h = loecher(plateRevolved(40, 20, prof, 20, 20, 48));
    check('H1 Sackloch r=3, Bodenverrundung 1 mm, ' + N + ' Ringe: 1 Loch r=3', h.length === 1 && near(h[0].r, 3, 0.15), beschr(h));
  }
  // H2: 400 flache Löcher (Platte 1 mm, Ø 8, Tiefe < 0,3·r) – früher O(Gruppen · n)
  const all = [];
  for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) all.push(...plateRevolved(10, 1, [[4, 0], [4, 1]], i * 12, j * 12, 32));
  const t0 = Date.now(), hh = loecher(all), dt = Date.now() - t0;
  check('H2 400 flache Löcher gefunden', hh.length === 400, hh.length);
  check('H2 Laufzeit für ' + all.length + ' Dreiecke < 5 s (war > 12 s)', dt < 5000, dt + ' ms');
}


// ---------- M2: offene Flächenstücke (Relief/Mulde, Normalen korrekt nach oben) dürfen nicht gedreht werden ----------
{
  const N = 20, pts = [], z = (x, y) => -10 * Math.exp(-((x - 20) ** 2 + (y - 20) ** 2) / 80), tris = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x0 = i * 2, x1 = x0 + 2, y0 = j * 2, y1 = y0 + 2;
    const p00 = [x0, y0, z(x0, y0)], p10 = [x1, y0, z(x1, y0)], p11 = [x1, y1, z(x1, y1)], p01 = [x0, y1, z(x0, y1)];
    tris.push([p00, p10, p11], [p00, p11, p01]);
  }
  const r = imp([stl('mulde.stl', tris)]);
  check('M2 offene Mulde (Normalen oben) bleibt ungedreht, kein Hinweis', !hasNote(r, /gedreht/), r.notes.join('|'));
  const inv = imp([stl('mulde-innen.stl', tris.map(t => [t[0], t[2], t[1]]))]);
  check('M2 offenes Stück mit Normalen unten wird ebenfalls nicht geraten (kein Hinweis)', !hasNote(inv, /gedreht/), inv.notes.join('|'));
  const w = imp([stl('wuerfel-innen.stl', box(0, 0, 0, 20, 20, 20, true))]);
  check('M2 Kontrolle: geschlossener invertierter Würfel wird gedreht', hasNote(w, /gedreht/), w.notes.join('|'));
}

console.log(pass + '/' + (pass + fail) + ' bestanden' + (process.env.PRUEFBEFUNDE_JS ? ' (js-Ordner: ' + JS + ')' : ''));
process.exit(fail ? 1 : 0);
