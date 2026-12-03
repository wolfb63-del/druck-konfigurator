'use strict';
/* Prüft die Druckbarkeits-Ampel (js/ampel.js) ohne Browser. Alle Sollwerte sind von Hand aus den Gewichten
   gerechnet und hier ausgeschrieben (nicht aus der Ausgabe des Codes):
     Gewichte (Punkte von 100): Bett 55, Überhang 35, Auflage 25, Wand 30, Z-Schwäche 15, Hinweise 9, schlank 10
     Überhang: Anteil ≥ 3 %: Abzug min(35, round(Anteil × 220))
     Auflage: Verhältnis < 0,15: 12, < 0,05: 25
     Wand (mm): < 0,8: 30, < 1,2: 15, < 1,6: 6, sonst 0
     Z-Schwäche: 5 je Stelle, höchstens 15; Hinweise: 3 je Hinweis, höchstens 9; schlank: Höhe/Breite > 4: 10
     Score = 100 − Summe (≥ 0); Stufe rot unter 55 (oder zu groß fürs Bett), gelb unter 80, sonst grün
     Note = 1 + (100 − Score) / 25, auf 0,1, 1,0 bis 5,0.
   Die Gewichte selbst sind gesetzt, ohne unabhängige Quelle (Kommentar in ampel.js, Abschnitt im HANDBUCH);
   dieser Test prüft die Rechnung und die Einbindung, nicht ob die Note die Druckbarkeit richtig trifft. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

let pass = 0, fail = 0;
function check(name, ok, detail) { if (ok) pass++; else { fail++; console.log('FEHLER ' + name + (detail !== undefined ? ': ' + detail : '')); } }

const ctx = vm.createContext({ console });
vm.runInContext(read('js/ampel.js'), ctx, { filename: 'ampel.js' });
const A = vm.runInContext('({ampelBewerten, AMPEL_TEXTE, AMPEL_GEWICHT})', ctx);

// Würfel 20 mm: Fläche 6 · 400 = 2400, Auflage 400 von 400
const cube = { x: 20, y: 20, z: 20, total: 2400, bedArea: 400 };
const run = (o = {}) => A.ampelBewerten({ geom: { ...cube, ...(o.geom || {}) }, overhang: { ratio: o.ratio || 0, th: 45 }, fragility: o.fragility === undefined ? null : o.fragility, bed: o.bed || null, hinweise: o.hinweise || 0 });
const ids = r => r.reasons.map(x => x.id).join(',');

// 1) sauberer Würfel
let r = run();
check('Würfel: Score 100, Note 1,0, grün', r.score === 100 && r.note === 1 && r.level === 'gruen', JSON.stringify(r));
check('Würfel: einziger Grund "nichts"', ids(r) === 'nichts' && r.reasons[0].level === 'gruen', ids(r));
check('ohne Stabilitätsanalyse: fragilityMissing', r.fragilityMissing === true);
check('ohne Geometrie keine Ampel', A.ampelBewerten({ geom: null }) === null && A.ampelBewerten(null) === null);

// 2) Überhang: 20 % → min(35, 44) = 35 → Score 65, gelb, Note 1 + 35/25 = 2,4; Grund rot (35 ≥ 25)
r = run({ ratio: 0.2 });
check('Überhang 20 %: Score 65, gelb, Note 2,4', r.score === 65 && r.level === 'gelb' && r.note === 2.4, r.score + ' ' + r.level + ' ' + r.note);
check('Überhang 20 %: Grund rot, Werte 20 % ab 45°', r.reasons[0].id === 'ueberhang' && r.reasons[0].level === 'rot' && r.reasons[0].vars.pct[0] === 20 && r.reasons[0].vars.th[0] === 45);
// 5 % → round(11) = 11 → Score 89, grün, Note 1 + 11/25 = 1,44 → 1,4; Grund gelb (11 ≥ 8)
r = run({ ratio: 0.05 });
check('Überhang 5 %: Score 89, grün, Note 1,5 (1,44 aufgerundet), Grund gelb', r.score === 89 && r.level === 'gruen' && r.note === 1.5 && r.reasons[0].level === 'gelb', r.score + ' ' + r.note);
r = run({ ratio: 0.029 });
check('Überhang 2,9 %: unter der Schwelle, kein Abzug', r.score === 100, r.score);

// 3) Bett: 300 × 20 auf 250 × 250 → passt nicht (auch gedreht nicht) → 55, Score 45, rot erzwungen, Note 3,2
r = run({ geom: { x: 300, y: 20, bedArea: 6000 }, bed: [250, 250] });
check('zu groß: rot, Score 45, Note 3,2', r.level === 'rot' && r.score === 45 && r.note === 3.2 && r.reasons[0].id === 'passtNicht', r.score + ' ' + r.level + ' ' + r.note);
check('zu groß: Text nennt 300 × 20 und 250 × 250', r.reasons[0].vars.teil === '300 × 20' && r.reasons[0].vars.bett === '250 × 250', JSON.stringify(r.reasons[0].vars));
check('300 × 20 passt auf 350 × 200', run({ geom: { x: 300, y: 20, bedArea: 6000 }, bed: [350, 200] }).score === 100);
check('300 × 20 passt gedreht auf 200 × 350', run({ geom: { x: 300, y: 20, bedArea: 6000 }, bed: [200, 350] }).score === 100);
check('ohne Bett keine Prüfung', run({ geom: { x: 900, y: 900, bedArea: 810000 } }).score === 100);

// 4) Wand: Grenzen 0,8 / 1,2 / 1,6 (untere Grenze gehört zur besseren Stufe)
const wall = mm => run({ fragility: { minThick: mm, schwachstellen: [] } }).score;
check('Wand 0,5 → 30 → 70', wall(0.5) === 70, wall(0.5));
check('Wand 0,8 → 15 → 85', wall(0.8) === 85, wall(0.8));
check('Wand 1,0 → 15 → 85', wall(1.0) === 85, wall(1.0));
check('Wand 1,4 → 6 → 94', wall(1.4) === 94, wall(1.4));
check('Wand 1,6 → 0 → 100', wall(1.6) === 100, wall(1.6));
check('Wand null (nicht gemessen) → kein Abzug, Analyse gilt als vorhanden', run({ fragility: { minThick: null, schwachstellen: [] } }).score === 100 && run({ fragility: { minThick: null, schwachstellen: [] } }).fragilityMissing === false);

// 5) Z-Schwäche: 5 je Stelle, höchstens 15
const weak = n => run({ fragility: { minThick: null, schwachstellen: new Array(n).fill({ z: 1 }) } }).score;
check('1 Stelle → 95, 2 → 90, 3 → 85, 4 → 85 (Deckel)', weak(1) === 95 && weak(2) === 90 && weak(3) === 85 && weak(4) === 85, [weak(1), weak(2), weak(3), weak(4)].join(','));

// 6) Auflage: Verhältnis bedArea/400
const sup = a => run({ geom: { bedArea: a } }).score;
check('Auflage 60/400 = 0,15 → kein Abzug', sup(60) === 100, sup(60));
check('Auflage 59/400 → 12 → 88', sup(59) === 88, sup(59));
check('Auflage 20/400 = 0,05 → 12 → 88', sup(20) === 88, sup(20));
check('Auflage 19/400 → 25 → 75', sup(19) === 75, sup(19));

// 7) schlank: Höhe / kleineres Grundmaß > 4
check('10 × 10 × 40: genau 4 → kein Abzug', run({ geom: { x: 10, y: 10, z: 40, total: 1, bedArea: 100 } }).score === 100);
check('10 × 10 × 41 → 10 → 90', run({ geom: { x: 10, y: 10, z: 41, total: 1, bedArea: 100 } }).score === 90);

// 8) Hinweise: 3 je, höchstens 9
check('Hinweise 2 → 94, 3 → 91, 5 → 91', run({ hinweise: 2 }).score === 94 && run({ hinweise: 3 }).score === 91 && run({ hinweise: 5 }).score === 91);

// 9) Zusammenspiel: Wand 0,5 (30) + Überhang 20 % (35) → Score 35, rot, Note 1 + 65/25 = 3,6; Reihenfolge nach Abzug
r = run({ ratio: 0.2, fragility: { minThick: 0.5, schwachstellen: [] } });
check('Wand + Überhang: Score 35, rot, Note 3,6', r.score === 35 && r.level === 'rot' && r.note === 3.6, r.score + ' ' + r.note);
check('Gründe nach Abzug sortiert: Überhang (35) vor Wand (30)', ids(r) === 'ueberhang,wand', ids(r));

// 10) Mehr als drei Gründe: schlank 10 + Überhang 35 + Auflage 25 (1/100) + Wand 30 + Z 5 + Hinweise 6 = 111 → Score 0, Note 5,0
r = run({ geom: { x: 10, y: 10, z: 80, total: 1, bedArea: 1 }, ratio: 0.2, fragility: { minThick: 0.5, schwachstellen: [{ z: 1 }] }, hinweise: 2 });
check('Alles auf einmal: Score 0 (nicht negativ), Note 5,0, rot', r.score === 0 && r.note === 5 && r.level === 'rot', r.score + ' ' + r.note);
check('höchstens drei Gründe, die größten: Überhang, Wand, Auflage', ids(r) === 'ueberhang,wand,auflage', ids(r));

// 11) Stufengrenzen: Summe 45 → Score 55 → gelb (nicht rot), Note 2,8 · Summe 20 → 80 → grün, Note 1,8 · Summe 21 → 79 → gelb
r = run({ fragility: { minThick: 0.5, schwachstellen: new Array(3).fill({ z: 1 }) } });   // 30 + 15
check('Summe 45: Score 55 → gelb, Note 2,8', r.score === 55 && r.level === 'gelb' && r.note === 2.8, r.score + ' ' + r.level + ' ' + r.note);
r = run({ ratio: 0.05, hinweise: 3 });   // 11 + 9
check('Summe 20: Score 80 → grün, Note 1,8', r.score === 80 && r.level === 'gruen' && r.note === 1.8, r.score + ' ' + r.level + ' ' + r.note);
r = run({ ratio: 0.05, geom: { x: 10, y: 10, z: 50, total: 1, bedArea: 100 } });   // 11 + 10
check('Summe 21: Score 79 → gelb, Note 1,9 (1,84 aufgerundet, ≠ 1,8 von Score 80)', r.score === 79 && r.level === 'gelb' && r.note === 1.9, r.score + ' ' + r.level + ' ' + r.note);
r = run({ fragility: { minThick: 0.5, schwachstellen: new Array(3).fill({ z: 1 }) }, hinweise: 1 });   // 30 + 15 + 3 = 48 → 52
check('Summe 48: Score 52 → rot', r.score === 52 && r.level === 'rot', r.score + ' ' + r.level);

// 12) Einbindung: Skriptreihenfolge in index.html (ampel.js nach fragility.js, vor panel.js, genau einmal)
{
  const html = read('index.html'), src = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  const i = src.indexOf('js/ampel.js'), f = src.indexOf('js/fragility.js'), p = src.indexOf('js/panel.js');
  check('ampel.js genau einmal in index.html', src.filter(s => s === 'js/ampel.js').length === 1);
  check('Reihenfolge: fragility.js < ampel.js < panel.js', f >= 0 && i > f && p > i, [f, i, p].join(','));
}

// 13) Englische Texte: jede Satzvorlage hat einen Eintrag mit denselben Platzhaltern
{
  const mem = {};
  const c2 = vm.createContext({ console, document: { documentElement: {}, body: null, addEventListener: () => {}, getElementById: () => null },
    navigator: { language: 'de-DE' }, localStorage: { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } } });
  vm.runInContext(['i18n-en.js', 'i18n-en-ui.js'].map(f => read('js/' + f)).join('\n') + '\n;globalThis.EN = I18N_EN;', c2);
  const ph = s => (s.match(/\{\w+\}/g) || []).sort().join(',');
  const need = [...Object.values(A.AMPEL_TEXTE), 'Druckbarkeit', 'Gut druckbar', 'Mit Vorsicht', 'Kritisch', 'Note',
    'Note 1,0 (gut) bis 5,0 (kritisch) – Heuristik ohne Messquelle, nur als Hinweis.', 'Stabilität noch nicht eingerechnet – Wand und Z-Schwäche fehlen in der Note.',
    'Schwachstellen in Z', 'Schlank {h} (Höhe/Radius {s}, {n} mm Material darüber)', 'Beste Seiten aufs Bett', 'Lage {n}',
    'Auflage {c}', 'Höhe {h} mm', 'aktuell', 'Diese Seite aufs Bett legen'];
  for (const k of need) {
    const en = c2.EN[k];
    check('EN vorhanden und gleiche Platzhalter: ' + k.slice(0, 50), typeof en === 'string' && en !== k && ph(en) === ph(k), en);
  }
}


// 12) Prüfbefund N3: Teil mit Bettgröße plus Float32-Rauschen (256,00003 auf 256) passt noch; 0,5 mm zu groß passt nicht
r = run({ geom: { x: 256.00003, y: 100, bedArea: 20000 }, bed: [256, 256] });
check('256,00003 auf 256 mm Bett: passt (Toleranz 0,1 mm)', r.level === 'gruen' && !r.reasons.some(x => x.id === 'passtNicht'), JSON.stringify(r.reasons.map(x => x.id)));
r = run({ geom: { x: 256.5, y: 100, bedArea: 20000 }, bed: [256, 256] });
check('256,5 auf 256 mm Bett: passt nicht', r.level === 'rot' && r.reasons.some(x => x.id === 'passtNicht'), r.level);
// 13) Prüfbefund N2: Summe 30 + 15 + 6 = 51 → Score 49 → rot, Note 1 + 51/25 = 3,04 → aufgerundet 3,1 (größer als 2,8 der Gelb-Grenze)
r = run({ fragility: { minThick: 0.5, schwachstellen: new Array(3).fill({ z: 1 }) }, hinweise: 2 });  
check('Score 49: rot, Note 3,1', r.score === 49 && r.level === 'rot' && r.note === 3.1, r.score + ' ' + r.level + ' ' + r.note);

console.log(pass + '/' + (pass + fail) + ' bestanden');
process.exit(fail ? 1 : 0);
