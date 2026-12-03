'use strict';
/* Zuführung: Die ACE der Kobra S1 führt kein TPU zu, TPU geht nur über den manuellen Slot (Vorgabe des Nutzers).
   Prüft nur die Regel (feederProblem in js/data.js); die Anzeige im Datenblatt und im Export-Dialog prüft der Browser. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ctx = vm.createContext({ console });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'data.js'), 'utf8'), ctx);
const K = vm.runInContext('({PRINTERS, feederProblem, MAT: typeof MATERIALS !== "undefined" ? MATERIALS : null})', ctx);
let pass = 0, fail = 0;
const check = (n, ok, d) => { if (ok) pass++; else { fail++; console.log('FEHLER ' + n + (d !== undefined ? ': ' + d : '')); } };
check('Kobra S1 + TPU: Problem', K.feederProblem(K.PRINTERS.kobra_s1, 'tpu') === true);
for (const k of ['pla', 'petg', 'abs', 'asa']) check('Kobra S1 + ' + k + ': kein Problem', K.feederProblem(K.PRINTERS.kobra_s1, k) === false);
check('Snapmaker U1 + TPU: kein Problem (Werkzeugwechsler, jeder Kopf mit eigenem Antrieb)', K.feederProblem(K.PRINTERS.snapmaker_u1, 'tpu') === false);
check('Orca-Drucker ohne Angabe: kein Problem', K.feederProblem({ id: 'orca' }, 'tpu') === false);
check('ohne Drucker: kein Problem', K.feederProblem(null, 'tpu') === false);
console.log(fail ? 'FEHLER: ' + fail + ' von ' + (pass + fail) : 'OK: ' + pass + ' Prüfungen');
process.exit(fail ? 1 : 0);
