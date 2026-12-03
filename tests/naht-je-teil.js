'use strict';
/* Schrägnaht, Absatz-Glättung und Stützen-Haftung gelten je Teil (Prüfbefund 2026-12-03): Setzt das Hauptteil sie
   global, muss ein Teil, das sie nicht haben soll, am Objekt wieder den Vorlagenwert bekommen.
   Sollwerte aus den mitgelieferten Vorlagen (templates/*.3mf): seam_slope_type "none", seam_gap "10%", infill_wall_overlap "15%",
   ensure_vertical_shell_thickness "ensure_all", tree_support_auto_brim "1", support_interface_speed "80". */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const fflate = require('../vendor/fflate.min.js');

const ROOT = path.join(__dirname, '..');
const ctx = vm.createContext({ console, TextDecoder });
for (const f of ['util', 'data', 'stl', 'orient', 'holes', 'store', 'engine', 'orca-templates', 'orca-plates', 'plate-fit', 'colour-changes', 'export3mf'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
const K = vm.runInContext('({makeGeom, compute, getMat, store, exportTemplate, build3mf})', ctx);

let pass = 0, fail = 0;
function check(name, ok, detail) { if (ok) pass++; else { fail++; console.log('FEHLER ' + name + (detail !== undefined ? ': ' + detail : '')); } }

const pos = [];
const v = [[0,0,0],[20,0,0],[20,20,0],[0,20,0],[0,0,20],[20,0,20],[20,20,20],[0,20,20]];
[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]].forEach(t => t.forEach(i => pos.push(...v[i])));
const geom = K.makeGeom('würfel', new Float32Array(pos));
const base = { nozD: '0.4', nozM: 'steel_hardened', material: 'pla', object: 'general', goal: 'balanced', load: 'medium', support: 'auto', supportLevel: 'balanced', thresh: '45' };
const KEYS = ['seam_slope_type', 'seam_gap', 'infill_wall_overlap', 'ensure_vertical_shell_thickness', 'tree_support_auto_brim', 'support_interface_speed'];

// Objekt-Einstellungen des zweiten Teils aus model_settings.config
function second(printer, change) {
  const main = { ...K.compute({ ...base, printer }, geom, { getMat: K.getMat, settings: K.store.settings }), supOn: true, inf: 15 };
  const part = change(main, printer);
  const res = K.build3mf(K.exportTemplate(printer, '0.4'), main, [{ geom, slot: 0, r: main }, { geom: { ...geom, name: 'zweit' }, slot: 1, r: part }], 0, fflate, null);
  const z = fflate.unzipSync(res.bytes);
  const global = JSON.parse(fflate.strFromU8(z['Metadata/project_settings.config']));
  const objects = fflate.strFromU8(z['Metadata/model_settings.config']).split('<object ').slice(1);
  const head = objects[1].split('<part')[0];
  const own = {};
  for (const k of KEYS) { const at = head.indexOf('key="' + k + '" value="'); if (at >= 0) own[k] = head.slice(at + k.length + 14).split('"')[0]; }
  return { global, own };
}

for (const printer of ['kobra_s1', 'snapmaker_u1']) {
  const tag = printer + ': ';
  let x = second(printer, (main, p) => ({ ...K.compute({ ...base, printer: p, material: 'tpu' }, geom, { getMat: K.getMat, settings: K.store.settings }), supOn: true }));
  check(tag + 'Hauptteil PLA setzt global Schrägnaht und Glättung', x.global.seam_slope_type === 'external' && x.global.infill_wall_overlap === '25%', x.global.seam_slope_type);
  check(tag + 'TPU-Teil: Schrägnaht am Objekt aus', x.own.seam_slope_type === 'none', x.own.seam_slope_type);
  check(tag + 'TPU-Teil: Nahtspalt wie Vorlage', x.own.seam_gap === '10%', x.own.seam_gap);
  check(tag + 'TPU-Teil: Stützen-Brim wie Vorlage', x.own.tree_support_auto_brim === '1', x.own.tree_support_auto_brim);
  check(tag + 'TPU-Teil: Schnittstellen-Geschwindigkeit wie Vorlage', x.own.support_interface_speed === '80', x.own.support_interface_speed);

  x = second(printer, main => ({ ...main, scarfOpt: false }));
  check(tag + 'Schalter Schrägnaht aus: Objekt "none"', x.own.seam_slope_type === 'none', x.own.seam_slope_type);
  check(tag + 'Schalter Schrägnaht aus: Nahtspalt wie Vorlage', x.own.seam_gap === '10%', x.own.seam_gap);
  check(tag + 'Schalter Schrägnaht aus: Glättung bleibt global', x.own.infill_wall_overlap === undefined, x.own.infill_wall_overlap);

  x = second(printer, main => ({ ...main, stepOpt: false }));
  check(tag + 'Schalter Absatz aus: Überlappung wie Vorlage', x.own.infill_wall_overlap === '15%', x.own.infill_wall_overlap);
  check(tag + 'Schalter Absatz aus: Schalendicke wie Vorlage', x.own.ensure_vertical_shell_thickness === 'ensure_all', x.own.ensure_vertical_shell_thickness);
  check(tag + 'Schalter Absatz aus: Schrägnaht bleibt global', x.own.seam_slope_type === undefined, x.own.seam_slope_type);

  x = second(printer, main => ({ ...main, inf: 100 }));
  check(tag + 'Füllung 100 %: Überlappung wie Vorlage', x.own.infill_wall_overlap === '15%', x.own.infill_wall_overlap);

  x = second(printer, main => ({ ...main }));
  check(tag + 'gleiches Teil: keine Gegenwerte', Object.keys(x.own).length === 0, JSON.stringify(x.own));
}

console.log(fail ? 'FEHLER: ' + fail + ' von ' + (pass + fail) : 'OK: ' + pass + ' Prüfungen');
process.exit(fail ? 1 : 0);
