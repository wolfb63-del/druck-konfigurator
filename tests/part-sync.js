'use strict';
/* Prüft „Alle Teile gleich“ (js/part-settings.js): savePartFromForm schreibt bei eingeschaltetem Schalter die
   Auswahl in alle Teile, sonst nur ins gewählte; der Slot bleibt je Teil. DOM und update() sind durch
   einfache Attrappen ersetzt. Sollwerte stammen aus dem Ablauf (welcher Wert wurde von Hand gesetzt). */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FIELDS = ['material', 'object', 'goal', 'load', 'support', 'supportLevel'];
const els = {};
const el = id => els[id] || (els[id] = { id, value: '', checked: false, options: [], listeners: {}, classList: { toggle() {} }, addEventListener(t, f) { this.listeners[t] = f; } });
const ctx = vm.createContext({ console, $: el, project: null, esc: s => s, getMat: () => ({}), update: () => ctx.savePartFromForm(), currentInput: () => ({}) });
for (const f of ['part-settings', 'holes-ui'])
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
ctx.renderHoles = () => {};   // Anzeige ersetzt; geprüft wird nur, welche Teile ihre Löcher bekommen

let pass = 0, fail = 0;
function check(name, ok, detail) { if (ok) pass++; else { fail++; console.log('FEHLER ' + name + (detail !== undefined ? ': ' + detail : '')); } }
const setForm = v => FIELDS.forEach(id => { el(id).value = v[id] !== undefined ? v[id] : el(id).value; });
const mk = n => ({ parts: Array.from({ length: n }, (_, i) => ({ name: 'T' + i, slot: i, input: Object.fromEntries(FIELDS.map(f => [f, 'start'])) })), selected: 0 });

// 1) Aus: nur das gewählte Teil bekommt die Änderung (bisheriges Verhalten)
ctx.project = mk(3);
setForm({ object: 'holder' });
ctx.savePartFromForm();
check('aus: gewähltes Teil geändert', ctx.project.parts[0].input.object === 'holder');
check('aus: andere Teile unverändert', ctx.project.parts[1].input.object === 'start' && ctx.project.parts[2].input.object === 'start');

// 2) Einschalten: Werte des gewählten Teils gehen an alle (Schalter ruft update → savePartFromForm)
ctx.project = mk(3);
ctx.project.parts[2].input.object = 'thin';   // vorher einzeln geändert
setForm({ object: 'precision', material: 'petg' });
el('partSync').checked = true;
el('partSync').listeners.change();
check('an: Projekt merkt den Schalter', ctx.project.syncAll === true);
check('an: alle Teile haben die Objektart', ctx.project.parts.every(p => p.input.object === 'precision'), ctx.project.parts.map(p => p.input.object).join(','));
check('an: alle Teile haben das Filament', ctx.project.parts.every(p => p.input.material === 'petg'));
check('an: Einzelwert wurde überschrieben (vom Einschalten gewollt)', ctx.project.parts[2].input.object === 'precision');

// 3) An: spätere Änderung gilt für alle, auch wenn ein anderes Teil gewählt ist
ctx.project.selected = 1;
setForm({ object: 'watertight' });
ctx.savePartFromForm();
check('an: Änderung bei Teil 2 gilt für alle', ctx.project.parts.every(p => p.input.object === 'watertight'), ctx.project.parts.map(p => p.input.object).join(','));

// 4) Teile haben getrennte Objekte (keine gemeinsame Referenz)
ctx.project.parts[0].input.object = 'x';
check('an: input-Objekte sind unabhängig', ctx.project.parts[1].input.object === 'watertight');

// 5) Slot bleibt je Teil
check('an: Slots unverändert', ctx.project.parts.map(p => p.slot).join(',') === '0,1,2');

// 6) Ausschalten: ab jetzt wieder nur das gewählte Teil
el('partSync').checked = false;
el('partSync').listeners.change();
setForm({ object: 'general' });
ctx.project.selected = 2;
ctx.savePartFromForm();
check('aus: nur Teil 3 geändert', ctx.project.parts[2].input.object === 'general' && ctx.project.parts[0].input.object !== 'general' && ctx.project.parts[1].input.object === 'watertight',
  ctx.project.parts.map(p => p.input.object).join(','));

// 7) Löcher: „Alle an/aus“ gilt bei eingeschaltetem Schalter für alle Teile (Teil i hat i+1 erkannte Löcher)
const mkHoles = (sync) => { const pr = mk(3); pr.syncAll = sync; pr.parts.forEach((p, i) => { p.geom = {}; p.holeGeom = p.geom; p.holeCands = Array.from({ length: i + 2 }, (_, k) => ({ id: k + 1 })); p.holes = []; }); return pr; };
ctx.project = mkHoles(false);
el('holeAll').listeners.click();
check('Löcher, Schalter aus: nur gewähltes Teil', ctx.project.parts.map(p => p.holes.length).join(',') === '2,0,0', ctx.project.parts.map(p => p.holes.length).join(','));
ctx.project = mkHoles(true);
el('holeAll').listeners.click();
check('Löcher, Schalter an: alle Löcher aller Teile', ctx.project.parts.map(p => p.holes.length).join(',') === '2,3,4', ctx.project.parts.map(p => p.holes.length).join(','));
el('holeAll').listeners.click();
check('Löcher, Schalter an: zweiter Klick nimmt alle weg', ctx.project.parts.every(p => p.holes.length === 0));
ctx.project.parts[1].holes = ctx.project.parts[1].holeCands.slice();   // anderes Teil gewählt und schon voll
ctx.project.selected = 1;
el('holeAll').listeners.click();
check('Löcher: Stand des gewählten Teils entscheidet (voll → alle weg)', ctx.project.parts.every(p => p.holes.length === 0), ctx.project.parts.map(p => p.holes.length).join(','));

// 8) Neues Projekt hat den Schalter nicht
ctx.project = mk(2);
check('neues Projekt: Schalter aus', !ctx.project.syncAll);

console.log(pass + '/' + (pass + fail) + ' bestanden');
process.exit(fail ? 1 : 0);
