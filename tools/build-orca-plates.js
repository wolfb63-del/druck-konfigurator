'use strict';
/* Erzeugt js/orca-plates.js: Plattentemperaturen (Cool, Engineering, High Temp, Textured PEI) der System-Filamentprofile
   für die beiden eingebauten Drucker. 0 heißt in Orca: Platte für dieses Filament nicht vorgesehen.
   Aufruf: node tools/build-orca-plates.js   (ORCA_PROFILES=<Pfad> optional)
   Filamenttyp → Profil wie in build-orca-templates.js: erst das Preset des Druckers (Dateiname passt zum Muster),
   sonst das Profil, das Orca dem Drucker für den Typ zuordnet (js/orca-printers/*.js). Stützmaterial wird ignoriert. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const ORCA_PROFILES = require('./plattform').orcaProfiles();
const SOURCES = {
  kobra_s1: { vendor: 'Anycubic', file: 'anycubic.js', printer: 'Anycubic Kobra S1 0.4 nozzle', re: /^Anycubic (.+) @Anycubic Kobra S1 0\.4 nozzle$/ },
  snapmaker_u1: { vendor: 'Snapmaker', file: 'snapmaker.js', printer: 'Snapmaker U1 (0.4 nozzle)', re: /^Snapmaker (.+) @U1$/ }
};
const KEYS = ['cool_plate_temp', 'eng_plate_temp', 'hot_plate_temp', 'textured_plate_temp'];
const first = v => (Array.isArray(v) ? v[0] : v);
const SUPPORT = /support|breakaway/i;
let duplicates = 0;

const idx = {};          // Profilname → JSON (alle Hersteller, erster Treffer; Vererbung kann über Ordner gehen)
const byVendor = {};     // Hersteller → Profilname → JSON: Profile des eigenen Herstellers gehen bei gleichen Namen vor
for (const v of fs.readdirSync(ORCA_PROFILES, { withFileTypes: true }).filter(d => d.isDirectory())) {
  (function walk(d) {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.json')) { try { const j = JSON.parse(fs.readFileSync(p, 'utf8')); if (j.name) { j.__v = v.name; (byVendor[v.name] = byVendor[v.name] || {})[j.name] = j; if (idx[j.name]) duplicates++; else idx[j.name] = j; } } catch (x) { /* ignorieren */ } }
    }
  })(path.join(ORCA_PROFILES, v.name, 'filament'));
}
const resolve = (n, vendor, depth = 0) => {
  const j = ((byVendor[vendor] || {})[n]) || idx[n];
  return j && depth < 10 ? Object.assign({}, j.inherits ? resolve(j.inherits, j.__v, depth + 1) : {}, j) : null;
};
const temps = (name, vendor) => {
  const f = resolve(name, vendor);
  if (!f) return null;
  const t = KEYS.map(k => { const n = Number(first(f[k])); return Number.isFinite(n) ? n : -1; });   // -1 = Feld fehlt
  return t.some(n => n >= 0) ? t : null;
};

const out = {};
for (const [id, s] of Object.entries(SOURCES)) {
  const ctx = vm.createContext({ ORCA_PRINTER_DATA: {} });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'orca-printers', s.file), 'utf8'), ctx);
  const data = ctx.ORCA_PRINTER_DATA[s.vendor], p = data && data.printers[s.printer];
  if (!p) { console.error('Drucker nicht gefunden: ' + s.printer); process.exit(1); }
  out[id] = {};
  for (const name of Object.keys(idx)) {                       // 1) Preset des Druckers (Typ = Name zwischen Hersteller und „@“)
    const m = s.re.exec(name);
    if (!m || SUPPORT.test(name)) continue;
    const t = temps(name, s.vendor);
    if (t && !out[id][m[1].toUpperCase()]) out[id][m[1].toUpperCase()] = t;
  }
  for (const [type, fname] of Object.entries(p.filaments)) {   // 2) Zuordnung von Orca für Typen ohne Preset
    const T = type.toUpperCase();
    if (out[id][T] || SUPPORT.test(fname)) continue;
    const t = temps(fname, s.vendor);
    if (t) out[id][T] = t;
  }
}
// Alle Orca-Drucker (js/orca-printers/*.js): Profil, das Orca dem Drucker je Filamenttyp zuordnet, Vererbung im eigenen
// Hersteller zuerst aufgeloest. Gleiche Tabellen werden zusammengefasst (Signatur -> Index).
const sigs = [], sigIndex = new Map(), byPrinter = {};
for (const f of fs.readdirSync(path.join(ROOT, 'js', 'orca-printers')).filter(f => f.endsWith('.js') && f !== 'index.js' && f !== 'custom.js')) {
  const c = vm.createContext({ ORCA_PRINTER_DATA: {} });
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'orca-printers', f), 'utf8'), c);
  for (const [vendor, d] of Object.entries(c.ORCA_PRINTER_DATA)) {
    for (const [pname, pr] of Object.entries(d.printers)) {
      const parts = [];
      for (const [type, fname] of Object.entries(pr.filaments || {}).sort()) {
        if (SUPPORT.test(fname) || SUPPORT.test(type)) continue;
        const t = temps(fname, vendor);
        if (t) parts.push(type.toUpperCase() + ':' + t.join(','));
      }
      if (!parts.length) continue;
      const sig = parts.join(';');
      if (!sigIndex.has(sig)) { sigIndex.set(sig, sigs.length); sigs.push(sig); }
      byPrinter[vendor + '|' + pname] = sigIndex.get(sig);
    }
  }
}
const orcaVersion = (() => { try { return JSON.parse(fs.readFileSync(path.join(ORCA_PROFILES, 'OrcaFilamentLibrary.json'), 'utf8')).version || '?'; } catch (e) { return '?'; } })();
if (duplicates) console.warn('Hinweis: ' + duplicates + ' doppelte Profilnamen, es gilt jeweils der zuerst gefundene (Ordnerreihenfolge).');
fs.writeFileSync(path.join(ROOT, 'js', 'orca-plates.js'), "'use strict';\n/* ERZEUGT von tools/build-orca-plates.js aus den Orca-Systemprofilen – nicht von Hand bearbeiten.\n   Orca-Profile " + orcaVersion + ", erzeugt " + new Date().toISOString().slice(0, 10) + ".\n   Je Drucker und Filamenttyp: [Cool, Engineering, High Temp, Textured PEI] in °C; 0 = Platte nicht vorgesehen, -1 = im Profil nicht angegeben. */\nconst ORCA_PLATE_TEMPS = " + JSON.stringify(out) + ';\n' +
  '/* Alle Orca-Drucker: "Hersteller|Druckername" -> Index in ORCA_PLATE_SIGS (Typ:Cool,Eng,HighTemp,Textured;...). */\n' +
  'const ORCA_PLATE_SIGS = ' + JSON.stringify(sigs) + ';\nconst ORCA_PLATE_BY_PRINTER = ' + JSON.stringify(byPrinter) + ';\n');
console.log('Orca-Drucker:', Object.keys(byPrinter).length, 'Signaturen:', sigs.length);
console.log('js/orca-plates.js:', Object.keys(out).map(k => k + ' ' + Object.keys(out[k]).length + ' Typen: ' + Object.keys(out[k]).join(', ')).join('\n'));
