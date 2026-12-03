'use strict';
/* Regressionstest für js/cockpit-panels.js (Statusstreifen und Schubladen) mit minimaler DOM-Attrappe.
   Sollwerte stammen aus der Vorgabe (HIG-Abgleich), nicht aus der Ausgabe des Codes:
   - Reiter „Hinweise“ zählt nur, was in der Schublade steht (ohne Achtung)
   - Neue Achtung wechselt die Schublade nicht von selbst
   - Vor der ersten Zählung bleibt der Streifen leer (kein grünes „Keine Warnungen“)
   - Klick bei Achtung springt zu #danger, sonst zur Schublade „Hinweise“ */
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FEHL ' + m); } };

function el(id) {
  const e = {
    id: id || '', children: [], attrs: {}, dataset: {}, textContent: '', open: false, tabIndex: -2, listeners: {}, focused: false, scrolled: 0,
    classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); }, contains(c) { return this.s.has(c); }, toggle(c, f) { f ? this.s.add(c) : this.s.delete(c); } },
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; },
    hasAttribute(k) { return k in this.attrs; }, removeAttribute(k) { delete this.attrs[k]; if (k === 'tabindex') this.tabIndex = -2; },
    appendChild(c) { this.children.push(c); return c; },
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
    click() { (this.listeners.click || []).forEach(f => f({})); },
    focus() { this.focused = true; }, scrollIntoView() { this.scrolled++; }
  };
  return e;
}

const folds = [el(), el(), el('hintsFold'), el()];
folds[0].open = true; folds[2].open = true;
const byId = { drawerTabs: el('drawerTabs'), statusStrip: el('statusStrip'), statusLive: el('statusLive'), danger: el('danger') };
const body = el(); body.classList.add('cockpit');
global.document = {
  body,
  querySelectorAll: () => folds,
  getElementById: id => byId[id] || null,
  createElement: () => el()
};
global.window = global;
global.MutationObserver = function () { this.observe = () => {}; };
global.localStorage = { getItem: () => null, setItem: () => {} };

eval(fs.readFileSync(path.join(__dirname, '..', 'js', 'cockpit-panels.js'), 'utf8'));

const strip = byId.statusStrip, tabs = byId.drawerTabs.children;
ok(tabs.length === 4, 'vier Reiter');
ok(strip.textContent === '' && strip.dataset.level === 'none', 'vor der ersten Zählung kein Status im Streifen');
ok(byId.statusLive.textContent === '', 'vor der ersten Zählung keine Ansage');
ok(tabs[1].textContent === 'Slicer-Reihenfolge', 'Reiter heißt „Slicer-Reihenfolge“: ' + tabs[1].textContent);
ok(folds.every(f => f.tabIndex === 0), 'Panels sind per Tab erreichbar (tabindex 0)');

// 2 Achtung + 3 Hinweise: Streifen nennt beides, der Reiter nur die 3 Hinweise der Schublade
cockpitStatus(2, 3);
ok(strip.dataset.level === 'bad', 'Achtung färbt den Streifen rot');
ok(strip.textContent === '2 Achtung · 3 Hinweise', 'Streifen: ' + strip.textContent);
ok(tabs[0].textContent === 'Hinweise (3)', 'Reiter zählt nur Hinweise, nicht Achtung: ' + tabs[0].textContent);

// Neue Achtung (0 -> mehr) wechselt die Schublade nicht
tabs[2].click();
ok(tabs[2].attrs['aria-selected'] === 'true', 'Reiter „Stützen“ gewählt');
cockpitStatus(0, 1);
cockpitStatus(1, 1);
ok(tabs[2].attrs['aria-selected'] === 'true' && tabs[0].attrs['aria-selected'] === 'false', 'neue Achtung wechselt den Reiter nicht');

// Klick bei Achtung -> Sprung zu #danger, Schublade bleibt
strip.click();
ok(byId.danger.scrolled === 1 && byId.danger.focused, 'Klick bei Achtung scrollt zu #danger und setzt den Fokus');
ok(tabs[2].attrs['aria-selected'] === 'true', 'Klick bei Achtung ändert die Schublade nicht');

// Klick ohne Achtung -> Schublade „Hinweise“ zeigen, scrollen, Fokus auf Reiter
cockpitStatus(0, 2);
strip.click();
ok(tabs[0].attrs['aria-selected'] === 'true', 'Klick ohne Achtung wählt „Hinweise“');
ok(folds[2].scrolled === 1 && tabs[0].focused, 'Schublade wird ins Bild gescrollt, Fokus auf Reiter');

// Nur eine Schublade sichtbar
ok(folds.filter(f => !f.classList.contains('drawer-off')).length === 1 && !folds[2].classList.contains('drawer-off'), 'genau eine Schublade sichtbar');

// Ohne Warnungen: grün
cockpitStatus(0, 0);
ok(strip.dataset.level === 'ok' && strip.textContent === 'Keine Warnungen', 'ohne Meldungen: grün „Keine Warnungen“');
ok(tabs[0].textContent === 'Hinweise', 'Reiter ohne Zähler bei 0 Hinweisen');

console.log(`${pass}/${pass + fail} bestanden`);
process.exit(fail ? 1 : 0);
