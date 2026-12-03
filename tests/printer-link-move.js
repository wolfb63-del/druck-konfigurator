'use strict';
/* Test: fetchLiveSlots folgt einer geänderten Drucker-IP.
   Der Browser wird nachgestellt (location, fetch); Soll-Werte aus dem Szenario, nicht aus der Ausgabe des Codes.
   Aufruf: node tests/printer-link-move.js */
const fs = require('fs'), vm = require('vm'), path = require('path');
let fails = 0;
const check = (l, c, d) => { console.log((c ? 'ok   ' : 'FAIL ') + l + (c ? '' : ' - ' + d)); if (!c) fails++; };

const U1_STATUS = { result: { status: { print_task_config: { filament_type: ['PLA'], filament_color_rgba: ['FF0000FF'], filament_vendor: ['X'], filament_exist: [true] } } } };
function load(netz) {
  const calls = [];
  const ctx = {
    location: { protocol: 'http:' }, console, setTimeout, clearTimeout, AbortController, TypeError, ORCA_KIND: {},
    fetch: async url => {
      calls.push(url);
      const r = netz(url);
      if (r === 'down') throw new TypeError('network');
      return { ok: true, json: async () => r };
    }
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'printer-link.js'), 'utf8') + '\nthis.f = fetchLiveSlots;', ctx);
  return { f: ctx.f, calls };
}

(async () => {
  // Alte Adresse tot, Suche liefert neue Adresse -> Abfrage dort, moved=true
  let t = load(u => u.includes('/api/printers') ? { snapmaker_u1: '10.0.0.138' } : u.includes('10.0.0.100') ? 'down' : U1_STATUS);
  let r = await t.f('snapmaker_u1', '10.0.0.100');
  check('neue Adresse wird verwendet', r.host === '10.0.0.138' && r.moved === true, JSON.stringify([r.host, r.moved]));
  check('Slots kommen von der neuen Adresse', r.slots.length === 1 && r.slots[0].type === 'PLA');

  // Adresse stimmt -> keine Suche
  t = load(() => U1_STATUS);
  r = await t.f('snapmaker_u1', '10.0.0.138');
  check('funktionierende Adresse: keine Suche', !t.calls.some(u => u.includes('/api/printers')) && !r.moved);

  // Adresse tot, Suche findet nichts -> ursprünglicher Fehler
  t = load(u => u.includes('/api/printers') ? {} : 'down');
  let err = null; try { await t.f('snapmaker_u1', '10.0.0.100'); } catch (e) { err = e; }
  check('nichts gefunden: Fehler „nicht erreichbar“', err && /nicht erreichbar/.test(err.message), err && err.message);

  // Suche liefert dieselbe tote Adresse -> kein zweiter Versuch, Fehler bleibt
  t = load(u => u.includes('/api/printers') ? { snapmaker_u1: '10.0.0.100' } : 'down');
  err = null; try { await t.f('snapmaker_u1', '10.0.0.100'); } catch (e) { err = e; }
  check('gleiche Adresse gefunden: Fehler bleibt', !!err);

  // Server ohne Suche (404/Fehler) -> Fehler wie bisher
  t = load(u => { if (u.includes('/api/printers')) throw new Error('x'); return 'down'; });
  err = null; try { await t.f('snapmaker_u1', '10.0.0.100'); } catch (e) { err = e; }
  check('Suche nicht verfügbar: Fehler wie bisher', err && /nicht erreichbar/.test(err.message), err && err.message);
  process.exit(fails ? 1 : 0);
})();
