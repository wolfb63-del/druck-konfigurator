'use strict';
/* Plattenauswahl nach Filament: js/plate-fit.js + js/orca-plates.js.
   Sollwerte kommen unabhängig aus den Orca-Systemprofilen (JSON mit Vererbung), nicht aus der erzeugten Datei.
   Fehlt die Orca-Installation (ORCA_PROFILES), werden die Quellen-Prüfungen übersprungen und das gemeldet. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const PROFILES = require('../tools/plattform').orcaProfiles();
const ctx = vm.createContext({ console });
for (const f of ['orca-plates', 'plate-fit']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx);
const K = vm.runInContext('({plateTemps, plateAllowed, ORCA_PLATE_TEMPS})', ctx);

let pass = 0, fail = 0, skipped = 0;
function check(name, ok, detail) { if (ok) pass++; else { fail++; console.log('FEHLER ' + name + (detail !== undefined ? ': ' + detail : '')); } }

// 1) Logik
const a = K.plateAllowed([35, 0, 55, 55]);
check('0 sperrt, Wert erlaubt', a.cool && !a.eng && a.hot && a.textured, JSON.stringify(a));
check('ohne Daten alles erlaubt', Object.values(K.plateAllowed(null)).every(Boolean));
check('-1 (fehlt im Profil) bleibt erlaubt', Object.values(K.plateAllowed([-1, -1, -1, -1])).every(Boolean));
check('unbekannter Typ → null', K.plateTemps('kobra_s1', 'GIBTSNICHT') === null);
check('Typ ohne Rücksicht auf Schreibweise', JSON.stringify(K.plateTemps('kobra_s1', 'pla')) === JSON.stringify(K.plateTemps('kobra_s1', 'PLA')));

// 2) Eigene Quelle: Orca-Profile lesen und mit der erzeugten Tabelle vergleichen
function loadFilament(vendor, name) {
  // Profile des eigenen Herstellers gehen vor (so löst Orca die Vererbung auf), sonst irgendein gleichnamiges
  const byName = {}, byVendor = {};
  for (const v of fs.readdirSync(PROFILES, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name)) {
    const dir = path.join(PROFILES, v, 'filament');
    if (!fs.existsSync(dir)) continue;
    (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else if (e.name.endsWith('.json')) { try { const j = JSON.parse(fs.readFileSync(p, 'utf8')); if (j.name) { j.__v = v; (byVendor[v] = byVendor[v] || {})[j.name] = j; if (!byName[j.name]) byName[j.name] = j; } } catch (x) { /* ignorieren */ } }
    } })(dir);
  }
  const res = (n, v) => { const j = (byVendor[v] || {})[n] || byName[n]; return j ? Object.assign({}, j.inherits ? res(j.inherits, j.__v) : {}, j) : null; };
  return res(name, vendor);
}
const first = v => Number(Array.isArray(v) ? v[0] : v);
const CASES = [
  ['kobra_s1', 'PLA', 'Anycubic PLA @Anycubic Kobra S1 0.4 nozzle', 'Anycubic'],
  ['kobra_s1', 'ABS', 'Anycubic ABS @Anycubic Kobra S1 0.4 nozzle', 'Anycubic'],
  ['kobra_s1', 'PETG', 'Anycubic PETG @Anycubic Kobra S1 0.4 nozzle', 'Anycubic'],
  ['snapmaker_u1', 'ABS', 'Snapmaker ABS @U1', 'Snapmaker'],
  ['snapmaker_u1', 'PLA', 'Snapmaker PLA @U1', 'Snapmaker']
];
if (!fs.existsSync(PROFILES)) { skipped = CASES.length; console.log('ÜBERSPRUNGEN: Orca-Profile nicht gefunden (' + PROFILES + ')'); }
else for (const [printer, type, fname, vendor] of CASES) {
  const f = loadFilament(vendor, fname);
  if (!f) { check(printer + ' ' + type + ': Profil gefunden', false, fname); continue; }
  const want = ['cool_plate_temp', 'eng_plate_temp', 'hot_plate_temp', 'textured_plate_temp'].map(k => { const n = first(f[k]); return Number.isFinite(n) ? n : -1; });
  const got = K.plateTemps(printer, type);
  check(printer + ' ' + type + ' stimmt mit Orca-Profil überein', JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got) + ' ≠ ' + JSON.stringify(want));
}

// 2b) Zweite, von Orca selbst gespeicherte Quelle: die Vorlagen (templates/*.3mf) enthalten die Plattentemperaturen der
//     Slot-Filamente mit unveränderten System-Presets – ohne Orca-Installation prüfbar.
{
  const tctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'orca-templates.js'), 'utf8'), tctx);
  const TPL = vm.runInContext('ORCA_TEMPLATES', tctx);
  const RE = { kobra_s1: /^Anycubic (.+) @Anycubic Kobra S1 0\.4 nozzle$/, snapmaker_u1: /^Snapmaker (.+) @U1$/ };
  for (const [printer, re] of Object.entries(RE)) {
    const st = TPL[printer]['0.4'].settings;
    st.filament_settings_id.forEach((id, i) => {
      const m = re.exec(id);
      if (!m) return;   // eigene Kopien (z. B. „- Kopieren“) sind verändert
      const got = ['cool_plate_temp', 'eng_plate_temp', 'hot_plate_temp', 'textured_plate_temp'].map(k => first(st[k][i]));
      const tab = K.ORCA_PLATE_TEMPS[printer][m[1].toUpperCase()];
      if (!tab) { skipped++; console.log('ÜBERSPRUNGEN: ' + printer + ' Slot ' + (i + 1) + ' „' + m[1] + '“ steht nicht in ORCA_PLATE_TEMPS'); return; }   // Preset der eigenen Vorlage ohne Tabelleneintrag (z. B. Breakaway, PLA Basic)
      check(printer + ' ' + m[1] + ' (Slot ' + (i + 1) + ') stimmt mit der in Orca gespeicherten Vorlage überein', JSON.stringify(tab) === JSON.stringify(got), JSON.stringify(tab) + ' ≠ ' + JSON.stringify(got));
    });
  }
}

// 3) Bekannte Folgerungen (aus den Profilen oben, hier nur die Auswahllogik dahinter)
const pla = K.plateAllowed(K.plateTemps('kobra_s1', 'PLA'));
check('Kobra S1: PLA nicht auf Engineering', !pla.eng && pla.cool && pla.hot && pla.textured, JSON.stringify(pla));
const abs = K.plateAllowed(K.plateTemps('snapmaker_u1', 'ABS'));
check('U1: ABS nur auf High Temp (Profil: andere Platten 0)', !abs.cool && !abs.eng && abs.hot && !abs.textured, JSON.stringify(abs));
const absU1 = K.plateAllowed(K.plateTemps('snapmaker_u1', 'ABS'), 'snapmaker_u1');
check('U1: keine Ausnahme von der Profil-Sperre', !absU1.cool && !absU1.eng && absU1.hot && !absU1.textured, JSON.stringify(absU1));

// 4) Drucker aus den Orca-Profilen (PRINTERS.orca): Daten kommen aus ORCA_PRINTER_DATA statt aus der erzeugten Tabelle
if (fs.existsSync(path.join(ROOT, 'js', 'orca-printers', 'anycubic.js'))) {
  const c2 = vm.createContext({ ORCA_PRINTER_DATA: {} });
  for (const f of ['orca-printers/anycubic', 'orca-plates', 'plate-fit']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), c2);
  const o = vm.runInContext("plateTemps('orca', 'PLA', {vendor: 'Anycubic', name: 'Anycubic Kobra S1 0.4 nozzle'})", c2);
  const fp = fs.existsSync(PROFILES) ? loadFilament('Anycubic', 'Anycubic PLA @Anycubic Kobra S1 0.4 nozzle') : null;
  if (fp) {   // unabhängiger Sollwert aus dem Profil-JSON, nicht aus der erzeugten Tabelle
    const want = ['cool_plate_temp', 'eng_plate_temp', 'hot_plate_temp', 'textured_plate_temp'].map(k => { const n = first(fp[k]); return Number.isFinite(n) ? n : -1; });
    check('Orca-Drucker: PLA-Temperaturen stimmen mit dem Orca-Profil', JSON.stringify(o) === JSON.stringify(want), JSON.stringify(o) + ' ≠ ' + JSON.stringify(want));
  } else { skipped++; console.log('ÜBERSPRUNGEN: Orca-Profil für den Orca-Drucker-Test nicht gefunden'); }
  // Snapmaker U1 als Orca-Drucker: Orca ordnet dem Typ PLA dort das Stützmaterial „Breakaway Support For PLA“ zu
  // (siehe orca-printers/snapmaker.js) – das wird nicht als Sperre verwendet; ABS entspricht dem Profil „Snapmaker ABS @U1“.
  const u1p = vm.runInContext("plateTemps('orca', 'PLA', {vendor: 'Snapmaker', name: 'Snapmaker U1 (0.4 nozzle)'})", c2);
  check('Orca-Drucker U1: PLA ist dort Stützmaterial → keine Sperre', u1p === null, JSON.stringify(u1p));
  const u1a = vm.runInContext("plateTemps('orca', 'ABS', {vendor: 'Snapmaker', name: 'Snapmaker U1 (0.4 nozzle)'})", c2);
  check('Orca-Drucker U1: ABS wie Profil Snapmaker ABS @U1', JSON.stringify(u1a) === JSON.stringify(K.plateTemps('snapmaker_u1', 'ABS')), JSON.stringify(u1a));
  check('Orca-Drucker ohne Daten → null (alles erlaubt)', vm.runInContext("plateTemps('orca', 'PLA', {vendor: 'Gibtsnicht', name: 'x'})", c2) === null);
}

console.log((fail ? 'FEHLER: ' + fail + ' von ' + (pass + fail) : 'OK: ' + pass + ' Prüfungen') + (skipped ? ' (' + skipped + ' übersprungen)' : ''));
process.exit(fail ? 1 : 0);
