'use strict';
/* Vorschau neben den Werten: Auf breiten Fenstern (ab 1400 px) wandert die 3D-Ansicht (#stage) in die dritte Spalte,
   über das Datenblatt. Ein Schalter in der Tab-Leiste, Vorgabe aus; die Wahl bleibt im Browser gespeichert.
   Der Viewer bleibt derselbe (Canvas wird nur umgehängt, ResizeObserver passt die Größe an). Solange die Vorschau
   daneben steht, führt „3D-Ansicht“ (auch aus dem Programm, z. B. Lage-Karten) zurück auf die Einstellungen-Seite.
   Cockpit (Schalter daneben, ab 1700 × 700 px): alles auf einer Seite ohne Seitenscrollen – Auswahl links, Vorschau über
   dem Modell in der Mitte, Ergebnis rechts; das Layout steht in css/ui-gemeinsam.css unter body.cockpit. */
(function () {
  const KEY = 'druckKonfigurator.dock', KEY_CP = 'druckKonfigurator.cockpit';
  const mq = window.matchMedia('(min-width: 1400px)'), mqCp = window.matchMedia('(min-width: 1700px) and (min-height: 700px)');
  const stage = document.getElementById('stage'), view3d = document.getElementById('view3d');
  const dock = document.getElementById('previewDock'), body = document.getElementById('dockBody');
  const tgl = document.getElementById('dockToggle'), tglCp = document.getElementById('cockpitToggle');
  const sheet = document.querySelector('.sheet'), article = document.querySelector('.sheet > .result');
  if (!stage || !view3d || !dock || !body || !tgl || !tglCp || !sheet || !article) return;
  let want = false, cockpit = false;
  try { want = localStorage.getItem(KEY) === '1'; cockpit = localStorage.getItem(KEY_CP) === '1'; } catch (e) { /* nur Komfort */ }

  const origSetTab = window.setTab;
  window.setTab = function (name) {
    if (name === '3d' && document.body.classList.contains('dock-on')) { origSetTab('settings'); return; }
    origSetTab(name);
  };

  function apply() {
    const cp = cockpit && mqCp.matches, on = (want && mq.matches) || cp;
    document.body.classList.toggle('dock-on', on);
    document.body.classList.toggle('cockpit', cp);
    dock.classList.toggle('hidden', !on);
    tgl.setAttribute('aria-pressed', String(want && mq.matches && !cp));
    tgl.classList.toggle('active', want && mq.matches && !cp);
    tglCp.setAttribute('aria-pressed', String(cp));
    tglCp.classList.toggle('active', cp);
    // Im Cockpit ist die Vorschau ein eigener Rasterbereich der Seite, sonst der Kopf der Ergebnisspalte
    if (cp) { if (dock.parentElement !== sheet) sheet.appendChild(dock); }
    else if (dock.parentElement !== article) article.insertBefore(dock, article.firstChild);
    (on ? body : view3d).appendChild(stage);
    if (on && document.body.dataset.tab === '3d') origSetTab('settings');
  }
  const save = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch (e) { /* nur Komfort */ } };
  tgl.addEventListener('click', () => { want = !(want && !cockpit); cockpit = false; save(KEY, want); save(KEY_CP, false); apply(); });
  tglCp.addEventListener('click', () => { cockpit = !cockpit; save(KEY_CP, cockpit); apply(); });
  if (mq.addEventListener) { mq.addEventListener('change', apply); mqCp.addEventListener('change', apply); }
  apply();
})();
