'use strict';
/* Druckbarkeits-Ampel: eine Note von 1,0 (gut) bis 5,0 (kritisch) und bis zu drei Hauptgründe.
   Kein DOM – tests/ampel.js prüft das in Node; panel.js zeigt das Ergebnis an.

   HEURISTIK OHNE UNABHÄNGIGE QUELLE: Die Gewichte unten (AMPEL_GEWICHT, Schwellen, Stufengrenzen) sind
   gesetzt, nicht an gedruckten Teilen oder einer Messreihe kalibriert. Sie stammen aus der Neufassung des
   Tools und fassen vorhandene Analysen (Überhang, Auflage, Wandstärke, Schlankheit in Z, Hinweise) zu
   einer Zahl zusammen. Die Note taugt zum Sortieren und als Warnhilfe – nicht als Qualitätsurteil und nicht
   als Vorhersage, ob ein Druck gelingt. Es gibt keine Messquelle, gegen die sie geprüft werden könnte.
   Bekannte Grenzen:
   - Die Abzüge addieren sich ohne Wechselwirkung (ein Teil mit Überhang UND dünner Wand ist nicht „doppelt
     so schlimm“ im physikalischen Sinn, nur in der Summe der Punkte).
   - Wandstärke-Schwellen sind absolute Millimeter (0,8 / 1,2 / 1,6 mm), gedacht für 0,4er-Düsen.
   - „Passt aufs Bett“ vergleicht nur X/Y (auch um 90° gedreht), nicht die Höhe, und nimmt den Fall „zu groß“
     als rot erzwungen.
   - Fehlt die Stabilitätsanalyse (noch nicht gerechnet), fließen Wand und Z-Schwäche nicht ein; die Note ist
     dann nur eine Untergrenze der Probleme.
   Eingaben (alle aus vorhandenen Modulen, nichts wird hier neu gemessen):
     geom       { x, y, z, total, bedArea }        – makeGeom() in stl.js
     overhang   { ratio, th }                      – analyze() in stl.js (Anteil Überhang an der Oberfläche)
     fragility  analyzeFragility()-Ergebnis | null – minThick, schwachstellen[]
     bed        [Breite, Tiefe] in mm | null       – Druckbett
     hinweise   Anzahl der Hinweise im Datenblatt (Achtung-/Warnzeilen)
   Die Gründe tragen deutsche Satzvorlagen mit {Platzhaltern} (Schlüssel für js/i18n-en-ui.js) und Werte;
   ein Wert [Zahl, Nachkommastellen] wird von der Anzeige im Zahlenformat der Sprache gesetzt. */

const AMPEL_GEWICHT = { // Obergrenzen der Abzüge, Punkte von 100
  passt: 55, ueberhang: 35, auflage: 25, wand: 30, zSchwach: 15, hinweise: 9, schlank: 10
};
const AMPEL_UEBERHANG_AB = 0.03;      // Anteil Überhangfläche, ab dem es zählt
const AMPEL_UEBERHANG_FAKTOR = 220;   // Abzug = Anteil × 220, höchstens AMPEL_GEWICHT.ueberhang
const AMPEL_AUFLAGE_WARN = 0.15;      // Auflagefläche / Grundfläche darunter: Kippgefahr
const AMPEL_AUFLAGE_KRIT = 0.05;      // darunter: voller Abzug, sonst AMPEL_AUFLAGE_MITTEL
const AMPEL_AUFLAGE_MITTEL = 12;
const AMPEL_WAND = [[0.8, 30], [1.2, 15], [1.6, 6]];   // [dünnste Wand unter … mm, Abzug]; darüber 0
const AMPEL_ZSCHWACH_JE = 5;          // Abzug je Schwachstelle, höchstens AMPEL_GEWICHT.zSchwach
const AMPEL_SCHLANK_AB = 4;           // Höhe / kleinere Grundmaß darüber: sehr schlank
const AMPEL_HINWEIS_JE = 3;           // Abzug je Hinweis, höchstens AMPEL_GEWICHT.hinweise
const AMPEL_BETT_TOL = 0.1;           // mm Toleranz beim Bettvergleich
const AMPEL_GELB_UNTER = 80;          // Score darunter: gelb
const AMPEL_ROT_UNTER = 55;           // Score darunter: rot
const AMPEL_GRUND_ROT = 25;           // Abzug eines einzelnen Grundes ab hier rot, ab AMPEL_GRUND_GELB gelb
const AMPEL_GRUND_GELB = 8;
const AMPEL_MAX_GRUENDE = 3;

// Satzvorlagen der Gründe (deutsch = Quelle; englisch in js/i18n-en-ui.js, geprüft in tests/ampel.js)
const AMPEL_TEXTE = {
  passtNicht: 'Teil ({teil} mm) passt nicht aufs Bett ({bett} mm).',
  ueberhang: '{pct} % der Oberfläche hängen über (ab {th}°).',
  auflage: 'Kleine Auflagefläche ({pct} % der Grundfläche), Kippgefahr.',
  wand: 'Dünnste Wand nur {mm} mm.',
  zSchwach: '{n} schwache Stelle(n) in Z, Bruchgefahr zwischen den Schichten.',
  schlank: 'Sehr schlank (Höhe {v}× Breite).',
  hinweise: '{n} Hinweis(e) im Datenblatt.',
  nichts: 'Keine Auffälligkeiten gefunden.'
};

function ampelPasstAufsBett(geom, bed) {
  if (!bed || bed.length < 2 || !(bed[0] > 0) || !(bed[1] > 0)) return true;
  // Toleranz AMPEL_BETT_TOL: ein Teil von exakt Bettgröße darf nicht am Float32-Rauschen scheitern (Prüfbefund N3)
  const t = AMPEL_BETT_TOL;
  return (geom.x <= bed[0] + t && geom.y <= bed[1] + t) || (geom.y <= bed[0] + t && geom.x <= bed[1] + t);
}

/** @returns {{score:number, note:number, level:'gruen'|'gelb'|'rot', reasons:Array, fragilityMissing:boolean}|null} */
function ampelBewerten(c) {
  const g = c && c.geom;
  if (!g || !(g.total > 0)) return null;
  const reasons = [];
  let forceRed = false;
  const add = (id, vars, penalty) => { if (penalty > 0) reasons.push({ id, tpl: AMPEL_TEXTE[id], vars, penalty }); };

  if (!ampelPasstAufsBett(g, c.bed)) {
    forceRed = true;
    add('passtNicht', { teil: Math.round(g.x) + ' × ' + Math.round(g.y), bett: Math.round(c.bed[0]) + ' × ' + Math.round(c.bed[1]) }, AMPEL_GEWICHT.passt);
  }
  const u = c.overhang ? c.overhang.ratio : 0;
  if (u >= AMPEL_UEBERHANG_AB) {
    add('ueberhang', { pct: [u * 100, 0], th: [c.overhang.th, 0] }, Math.min(AMPEL_GEWICHT.ueberhang, Math.round(u * AMPEL_UEBERHANG_FAKTOR)));
  }
  const foot = g.x * g.y;
  if (foot > 0) {
    const r = g.bedArea / foot;
    if (r < AMPEL_AUFLAGE_WARN) add('auflage', { pct: [r * 100, 0] }, r < AMPEL_AUFLAGE_KRIT ? AMPEL_GEWICHT.auflage : AMPEL_AUFLAGE_MITTEL);
  }
  const f = c.fragility;
  if (f && typeof f.minThick === 'number' && isFinite(f.minThick)) {
    const row = AMPEL_WAND.find(w => f.minThick < w[0]);
    if (row) add('wand', { mm: [f.minThick, 1] }, row[1]);
  }
  const nWeak = f && f.schwachstellen ? f.schwachstellen.length : 0;
  if (nWeak) add('zSchwach', { n: [nWeak, 0] }, Math.min(AMPEL_GEWICHT.zSchwach, AMPEL_ZSCHWACH_JE * nWeak));
  const m = Math.min(g.x, g.y);
  if (m > 0 && g.z / m > AMPEL_SCHLANK_AB) add('schlank', { v: [g.z / m, 1] }, AMPEL_GEWICHT.schlank);
  const h = c.hinweise || 0;
  if (h > 0) add('hinweise', { n: [h, 0] }, Math.min(AMPEL_GEWICHT.hinweise, AMPEL_HINWEIS_JE * h));

  let sum = 0;
  reasons.forEach(x => { sum += x.penalty; });
  const score = Math.max(0, 100 - sum);
  const level = forceRed || score < AMPEL_ROT_UNTER ? 'rot' : score < AMPEL_GELB_UNTER ? 'gelb' : 'gruen';
  // Aufgerundet auf 0,1: Score 80 (grün) und 79 (gelb) zeigen sonst beide 1,8 (Prüfbefund N2). Die Epsilon-Korrektur
  // verhindert, dass exakte Werte wie 2,4 durch Gleitkomma auf 2,5 springen.
  const note = Math.ceil(Math.min(5, Math.max(1, 1 + (100 - score) / 25)) * 10 - 1e-9) / 10;
  const top = reasons.slice().sort((a, b) => b.penalty - a.penalty).slice(0, AMPEL_MAX_GRUENDE).map(x => ({
    ...x, level: x.penalty >= AMPEL_GRUND_ROT ? 'rot' : x.penalty >= AMPEL_GRUND_GELB ? 'gelb' : 'gruen'
  }));
  if (!top.length) top.push({ id: 'nichts', tpl: AMPEL_TEXTE.nichts, vars: {}, penalty: 0, level: 'gruen' });
  return { score, note, level, reasons: top, fragilityMissing: !f };
}
