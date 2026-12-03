'use strict';
/* Schrägnaht, Absatz-Glättung und Stützen-Haftung im Export (seamAndTransitionChanges, supportChanges).
   Sollwerte aus den Regeln im Kommentar von js/export3mf.js, nicht aus der Ausgabe. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ctx = vm.createContext({ console, Math, Number, String, Object, Array });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'export3mf.js'), 'utf8')
  .replace(/^const /gm, 'var ').replace(/^'use strict';/, ''), ctx);
const K = vm.runInContext('({seamAndTransitionChanges, supportChanges})', ctx);
const lowerNumSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'engine.js'), 'utf8').match(/^const lowerNum=.*$/m)[0].replace('const ', 'var ');
vm.runInContext(lowerNumSrc, ctx);
let pass = 0, fail = 0;
const check = (n, ok, d) => { if (ok) pass++; else { fail++; console.log('FEHLER ' + n + (d !== undefined ? ': ' + d : '')); } };
const get = (list, key) => (list.find(c => c[1] === key) || [])[2];
const base = { m: {}, tpu: false, seam: 'Hinten', inf: 15, o: 'functional' };

let c = K.seamAndTransitionChanges(base);
check('PLA: Schrägnaht an', get(c, 'seam_slope_type') === 'external');
check('PLA: nur glatte Wände', get(c, 'seam_slope_conditional') === 1);
check('PLA: Nahtspalt 0', get(c, 'seam_gap') === '0%');
check('PLA 15 %: Übergang glätten', get(c, 'infill_wall_overlap') === '25%' && get(c, 'ensure_vertical_shell_thickness') === 'ensure_moderate');
check('Mindestschichtzeit ist Filamentwert', (c.find(x => x[1] === 'slow_down_layer_time') || [])[3] === true);

c = K.seamAndTransitionChanges({ ...base, tpu: true });
check('TPU: keine Schrägnaht', get(c, 'seam_slope_type') === undefined);
c = K.seamAndTransitionChanges({ ...base, m: { scarf: false } });
check('scarf=false: aus', get(c, 'seam_slope_type') === undefined);
c = K.seamAndTransitionChanges({ ...base, inf: 100 });
check('Füllung 100 %: kein Übergang', get(c, 'infill_wall_overlap') === undefined);
c = K.seamAndTransitionChanges({ ...base, m: { stepSmooth: false } });
check('stepSmooth=false: aus', get(c, 'infill_wall_overlap') === undefined && get(c, 'seam_slope_type') === 'external');
c = K.seamAndTransitionChanges({ ...base, o: 'watertight' });
check('dicht: ensure_all bleibt beim Export, hier nichts', get(c, 'ensure_vertical_shell_thickness') === undefined);

c = K.seamAndTransitionChanges({ ...base, scarfOpt: false });
check('Formularschalter Schrägnaht aus: keine Schrägnaht, Übergang bleibt', get(c, 'seam_slope_type') === undefined && get(c, 'infill_wall_overlap') === '25%');
c = K.seamAndTransitionChanges({ ...base, stepOpt: false });
check('Formularschalter Absatz aus: kein Übergang, Schrägnaht bleibt', get(c, 'infill_wall_overlap') === undefined && get(c, 'seam_slope_type') === 'external');

const sp = { angle: 40, small: 'Ein', xy: '0,35', iface: 2, gap: '0,5', density: '15 %', branch: '1' };
const sup = { sp, tpu: false, sp_outer: 120, supZ: { top: 0.2, bottom: 0.2 } };
let s = K.supportChanges(sup);
check('Stützen: Brim 4 mm am Fuß', get(s, 'tree_support_brim_width') === '4' && get(s, 'tree_support_auto_brim') === 0);
check('Stützen: Schnittstelle höchstens 40 mm/s', get(s, 'support_interface_speed') === '40');
s = K.supportChanges({ ...sup, sp_outer: 25 });
check('Stützen: Schnittstelle nie schneller als Außenwand', get(s, 'support_interface_speed') === '25');
s = K.supportChanges({ ...sup, tpu: true });
check('TPU: Stützen unverändert (kein Brim-Zusatz)', get(s, 'tree_support_brim_width') === undefined);
console.log(fail ? 'FEHLER: ' + fail + ' von ' + (pass + fail) : 'OK: ' + pass + ' Prüfungen');
process.exit(fail ? 1 : 0);
