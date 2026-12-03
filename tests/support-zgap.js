'use strict';
/* Oberer Z-Abstand der Stützen: Schichthöhe, bei PETG + 0,05 mm für alle Drucker. Bis 2026-11-19 hatte die Kobra S1 + 0,10 mm
   (Druckvergleich 2026-11-05); der Echtdruck vom 2026-11-20 war mit 0,30 mm an der Unterseite sehr rau → zurück auf + 0,05 mm.
   PETG-Profil (sicher/ausgewogen): 4 obere Schnittstellenschichten, Abstand 0,20 mm; reduziert/minimal und PLA/TPU unverändert.
   Sollwerte stehen hier als Zahlen, nicht aus der Funktion abgeleitet. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ctx = vm.createContext({ console, TextDecoder });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'engine.js'), 'utf8'), ctx, { filename: 'engine.js' });
const z = vm.runInContext('supportZGap', ctx);
let fail = 0, n = 0;
const check = (name, ok, d) => { n++; if (!ok) { fail++; console.log('FEHLER ' + name + (d !== undefined ? ': ' + d : '')); } };
const j = o => JSON.stringify(o);
check('S1 PETG 0,2 → 0,25', z(0.2, 'petg', false, 'kobra_s1').top === 0.25, j(z(0.2, 'petg', false, 'kobra_s1')));
check('S1 PETG 0,2 unten ebenfalls 0,25', z(0.2, 'petg', false, 'kobra_s1').bottom === 0.25, j(z(0.2, 'petg', false, 'kobra_s1')));
check('S1 PETG 0,16 → 0,21', z(0.16, 'petg', false, 'kobra_s1').top === 0.21, j(z(0.16, 'petg', false, 'kobra_s1')));
check('U1 PETG 0,2 → 0,25', z(0.2, 'petg', false, 'snapmaker_u1').top === 0.25, j(z(0.2, 'petg', false, 'snapmaker_u1')));
check('Orca-/eigener Drucker PETG 0,2 → 0,25', z(0.2, 'petg', false, 'orca').top === 0.25 && z(0.2, 'petg', false, undefined).top === 0.25);
check('S1 PLA 0,2 unverändert 0,20', z(0.2, 'pla', false, 'kobra_s1').top === 0.2);
check('U1 PLA 0,2 unverändert 0,20', z(0.2, 'pla', false, 'snapmaker_u1').top === 0.2);
check('ABS 0,2 unverändert 0,20', z(0.2, 'abs', false, 'kobra_s1').top === 0.2, j(z(0.2, 'abs', false, 'kobra_s1')));
check('TPU 0,2: oben 0,20, unten mind. 0,25', z(0.2, 'tpu', true, 'kobra_s1').top === 0.2 && z(0.2, 'tpu', true, 'kobra_s1').bottom === 0.25, j(z(0.2, 'tpu', true, 'kobra_s1')));
const sp = vm.runInContext('supportProfile', ctx);
const P = (l, tpu, petg) => sp(l, tpu, petg);
check('PETG ausgewogen: 4 Schichten, 0,20 mm', P('balanced', false, true).iface === 4 && P('balanced', false, true).gap === '0,20 mm', j(P('balanced', false, true)));
check('PETG sicher: 4 Schichten, 0,20 mm', P('safe', false, true).iface === 4 && P('safe', false, true).gap === '0,20 mm', j(P('safe', false, true)));
check('PETG reduziert unverändert: 1 Schicht, 0,60 mm', P('reduced', false, true).iface === 1 && P('reduced', false, true).gap === '0,60 mm', j(P('reduced', false, true)));
check('PETG minimal unverändert: 1 Schicht, 0,60 mm', P('minimal', false, true).iface === 1 && P('minimal', false, true).gap === '0,60 mm', j(P('minimal', false, true)));
check('Nicht-PETG ausgewogen unverändert: 2 Schichten, 0,50 mm', P('balanced', false, false).iface === 2 && P('balanced', false, false).gap === '0,50 mm' && P('balanced').iface === 2, j(P('balanced', false, false)));
check('TPU sicher unverändert: 3 Schichten, 0,50 mm', P('safe', true, false).iface === 3 && P('safe', true, false).gap === '0,50 mm', j(P('safe', true, false)));
check('PETG: Winkel/XY unverändert (45°, 0,35 mm)', P('balanced', false, true).angle === 45 && P('balanced', false, true).xy === '0,35 mm');
console.log(fail ? 'FEHLER: ' + fail + ' von ' + n : 'OK: ' + n + ' Prüfungen');
process.exit(fail ? 1 : 0);
