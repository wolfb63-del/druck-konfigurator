'use strict';
/* Cockpit, Schritt 2: Statusstreifen und Schubladen im Ergebnis.
   - Statusstreifen: eine Zeile mit Zähler (Achtung / Hinweise), Farbe nach Schwere. Klick bei Achtung springt zur Achtung-Box
     (#danger steht immer sichtbar über den Schubladen), sonst öffnet er die Schublade „Hinweise“ und scrollt sie ins Bild.
     Die Schublade wechselt nie von selbst: der Streifen zeigt den Stand passiv, die Live-Region sagt Änderungen an.
   - Der Zähler im Reiter „Hinweise“ zählt nur, was in der Schublade steht (ohne Achtung). Vor der ersten Berechnung bleibt der Streifen leer.
   - Schubladen: statt vier Listen untereinander ein Reiter-Streifen, es ist immer nur eine Liste sichtbar.
   Nur im Cockpit (body.cockpit, js/dock.js); sonst bleiben die Klappbereiche wie gewohnt. Die Zahlen liefert panel.js
   über window.cockpitStatus(achtung, hinweise). */
(function () {
  const KEY = 'druckKonfigurator.drawer';
  const folds = [...document.querySelectorAll('.result details.fold')];
  const bar = document.getElementById('drawerTabs'), strip = document.getElementById('statusStrip');
  if (folds.length !== 4 || !bar || !strip) return;
  const T = s => typeof tr === 'function' ? tr(s) : s;
  const TF = (s, v) => typeof trf === 'function' ? trf(s, v) : s.replace(/\{(\w+)\}/g, (m, k) => v && k in v ? v[k] : m);
  // DOM-Reihenfolge der Klappbereiche: Slicer-Reihenfolge, Stützparameter, Hinweise, OrcaSlicer-Import
  const defs = [
    { el: folds[2], label: 'Hinweise' }, { el: folds[0], label: 'Slicer-Reihenfolge' },
    { el: folds[1], label: 'Stützen' }, { el: folds[3], label: 'JSON-Import' }
  ];
  let sel = 0, state = null;   // state bleibt null, bis panel.js die erste Zählung liefert
  try { const v = +localStorage.getItem(KEY); if (v >= 0 && v < defs.length) sel = v; } catch (e) { /* nur Komfort */ }

  const buttons = defs.map((d, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('role', 'tab'); b.id = 'drawerTab' + i;
    d.el.setAttribute('role', 'tabpanel'); d.el.setAttribute('aria-labelledby', b.id); if (!d.el.id) d.el.id = 'drawerPanel' + i;
    b.setAttribute('aria-controls', d.el.id);
    b.addEventListener('click', () => select(i));
    b.addEventListener('keydown', e => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const n = e.key === 'Home' ? 0 : e.key === 'End' ? defs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : defs.length - 1)) % defs.length;
      select(n); buttons[n].focus();
    });
    bar.appendChild(b);
    return b;
  });

  function inCockpit() { return document.body.classList.contains('cockpit'); }

  function select(i) {
    sel = i;
    try { localStorage.setItem(KEY, String(i)); } catch (e) { /* nur Komfort */ }
    render();
  }

  const reduceMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  function reveal(el) { if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' }); }

  // Klick auf den Streifen: Achtung liegt außerhalb der Schubladen, deshalb dorthin springen; sonst Schublade „Hinweise“ zeigen
  function openFromStrip() {
    const danger = document.getElementById('danger');
    if (state && state.danger > 0 && danger) {
      if (!danger.hasAttribute('tabindex')) danger.tabIndex = -1;
      reveal(danger); danger.focus({ preventScroll: true });
      return;
    }
    select(0); reveal(defs[0].el); buttons[0].focus({ preventScroll: true });
  }

  function render() {
    const cp = inCockpit();
    defs.forEach((d, i) => {
      if (cp) {
        if (d.el.dataset.wasOpen === undefined) d.el.dataset.wasOpen = d.el.open ? '1' : '0';
        d.el.open = true;
        d.el.classList.toggle('drawer-off', i !== sel);
        d.el.tabIndex = 0;   // Panel ohne bedienbare Elemente soll per Tab erreichbar sein (WAI-ARIA Tabs)
      } else {
        d.el.classList.remove('drawer-off');
        d.el.removeAttribute('tabindex');
        if (d.el.dataset.wasOpen !== undefined) { d.el.open = d.el.dataset.wasOpen === '1'; delete d.el.dataset.wasOpen; }
      }
    });
    buttons.forEach((b, i) => {
      const n = i === 0 && state ? state.warn : 0;
      b.textContent = T(defs[i].label) + (n ? ' (' + n + ')' : '');
      b.setAttribute('aria-selected', String(i === sel));
      b.tabIndex = i === sel ? 0 : -1;
    });
    if (!state) { strip.dataset.level = 'none'; strip.textContent = ''; return; }
    strip.dataset.level = state.danger ? 'bad' : state.warn ? 'warn' : 'ok';
    strip.textContent = state.danger
      ? TF('{n} Achtung', { n: state.danger }) + (state.warn ? ' · ' + TF('{n} Hinweise', { n: state.warn }) : '')
      : state.warn ? TF('{n} Hinweise', { n: state.warn }) : T('Keine Warnungen');
    strip.title = T(state.danger ? 'Springt zur Achtung-Meldung' : 'Zeigt die Schublade „Hinweise“');
    // Ansage nur bei geändertem Text (nicht bei jeder Eingabe)
    const live = document.getElementById('statusLive');
    if (live && live.textContent !== strip.textContent) live.textContent = strip.textContent;
  }

  strip.addEventListener('click', openFromStrip);
  window.cockpitStatus = function (danger, warn) {
    state = { danger: danger | 0, warn: warn | 0 };
    render();
  };
  new MutationObserver(render).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  render();
})();
