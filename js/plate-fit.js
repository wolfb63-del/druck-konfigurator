'use strict';
/* Welche Druckplatte passt zum Filament? Quelle sind die Plattentemperaturen der Orca-Systemprofile des
   gewählten Druckers: 0 heißt dort „für dieses Filament nicht vorgesehen“. Fehlt ein Wert (oder gibt es keine
   Profildaten, z. B. bei eigenen Druckern), bleibt die Platte erlaubt. Kein DOM, testbar in Node. */
const PLATE_ORDER = ['cool', 'eng', 'hot', 'textured'];   // Reihenfolge wie in ORCA_PLATE_TEMPS

/* Temperaturen [Cool, Engineering, High Temp, Textured] des Filamenttyps (z. B. 'PETG') oder null.
   orca: PRINTERS.orca.orca ({vendor, name}) für Drucker aus den Orca-Profilen. */
function plateTemps(printerId, type, orca) {
  const T = String(type || '').toUpperCase();
  if (printerId === 'orca' && orca && typeof ORCA_PLATE_BY_PRINTER !== 'undefined') {
    // Vorberechnet mit Vererbung im eigenen Hersteller (tools/build-orca-plates.js); Stützmaterial ist ausgenommen
    const sig = ORCA_PLATE_SIGS[ORCA_PLATE_BY_PRINTER[orca.vendor + '|' + orca.name]];
    const part = sig && sig.split(';').find(x => x.slice(0, x.indexOf(':')) === T);
    if (part) return part.slice(part.indexOf(':') + 1).split(',').map(Number);
    if (sig) return null;
  }
  if (printerId === 'orca' && orca && typeof ORCA_PRINTER_DATA !== 'undefined') {
    const data = ORCA_PRINTER_DATA[orca.vendor], p = data && data.printers[orca.name];
    const f = p && data.filaments[p.filaments && p.filaments[T]];
    if (!f) return null;
    const first = v => (Array.isArray(v) ? v[0] : v);
    return ['cool_plate_temp', 'eng_plate_temp', 'hot_plate_temp', 'textured_plate_temp'].map(k => { const n = Number(first(f[k])); return Number.isFinite(n) ? n : -1; });
  }
  return (typeof ORCA_PLATE_TEMPS !== 'undefined' && (ORCA_PLATE_TEMPS[printerId] || {})[T]) || null;
}

// → { cool: true|false, eng: …, hot: …, textured: … }  (false = laut Profil nicht vorgesehen)
/* Bekannte Grenze: Platten von Drittanbietern, die in den Orca-Profilen nicht vorkommen, kennt die Sperre nicht. */
function plateAllowed(temps) {
  const o = {};
  PLATE_ORDER.forEach((k, i) => { o[k] = !temps || temps[i] !== 0; });
  return o;
}

/* Betttemperatur der gewählten Platte aus dem Orca-Profil (°C) oder null, wenn sie dort nicht angegeben ist.
   plateType: 'cool' | 'eng' | 'hot' | 'textured'. Ohne Wert gilt der Datenblattwert des Materials. */
function plateBedTemp(printerId, type, orca, plateType) {
  const i = PLATE_ORDER.indexOf(plateType), t = plateTemps(printerId, type, orca);
  return i >= 0 && t && t[i] > 0 ? t[i] : null;
}
