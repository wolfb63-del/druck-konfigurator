'use strict';
/* Erzeugt Testkörper für den Testdruck der Optionen „Schrägnaht“ und „Absatz am Übergang Füllung → Wände“
   als binäre STL (Anleitung: Testdruck im Handbuch, Abschnitt 12):
     node tools/make-testkoerper-naht.js [zielordner]     (Standard: testdaten/)
   naht-zylinder.stl  Zylinder Ø 30 × 40 (glatte Wand: hier greift die Schrägnaht)
   naht-wuerfel.stl   Würfel 30 × 30 × 30 (scharfe Kanten: hier greift sie nicht)
   uebergang-pilz.stl Block 30 × 30 × 15, darauf Hals Ø 10 × 20 (nur Wände über der Füllung); der Hals
                      ragt 1 mm in den Block, damit der Slicer beide Körper verschmilzt.
   Mit 15 % Füllung drucken, bei 100 % ist die Absatz-Glättung aus. */
const fs = require('fs');
const path = require('path');

const SEG = 64;
function box(x0, y0, z0, x1, y1, z1) {
  const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  return [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].map(t => t.map(i => v[i]));
}
function cylinder(cx, cy, r, z0, z1) {
  const tris = [];
  for (let i = 0; i < SEG; i++) {
    const a = 2 * Math.PI * i / SEG, b = 2 * Math.PI * (i + 1) / SEG;
    const pa = [cx + r * Math.cos(a), cy + r * Math.sin(a)], pb = [cx + r * Math.cos(b), cy + r * Math.sin(b)];
    tris.push([[cx, cy, z1], [...pa, z1], [...pb, z1]], [[cx, cy, z0], [...pb, z0], [...pa, z0]]);
    tris.push([[...pa, z0], [...pb, z0], [...pb, z1]], [[...pa, z0], [...pb, z1], [...pa, z1]]);
  }
  return tris;
}
// Volumen aus dem Netz (Summe vorzeichenbehafteter Tetraeder), zur Kontrolle gegen die Konstruktion
function volume(tris) {
  return tris.reduce((s, [a, b, c]) => s + (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6, 0);
}
function writeStl(file, name, tris) {
  const buf = Buffer.alloc(84 + tris.length * 50);
  buf.write(name, 0, 'ascii');
  buf.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => t.flat().forEach((c, j) => buf.writeFloatLE(c, 84 + i * 50 + 12 + j * 4)));
  fs.writeFileSync(file, buf);
  console.log(file + ': ' + tris.length + ' Dreiecke, ' + volume(tris).toFixed(1) + ' mm³');
}

const dir = process.argv[2] || path.join(__dirname, '..', 'testdaten');
fs.mkdirSync(dir, { recursive: true });
writeStl(path.join(dir, 'naht-zylinder.stl'), 'Naht-Zylinder', cylinder(0, 0, 15, 0, 40));
writeStl(path.join(dir, 'naht-wuerfel.stl'), 'Naht-Wuerfel', box(0, 0, 0, 30, 30, 30));
writeStl(path.join(dir, 'uebergang-pilz.stl'), 'Uebergang-Pilz', [...box(0, 0, 0, 30, 30, 15), ...cylinder(15, 15, 5, 14, 35)]);
