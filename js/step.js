'use strict';
/* STEP-Import (.step/.stp): wandelt die exakte CAD-Geometrie mit occt-import-js (vendor/) in Dreiecksnetze.
   Kein DOM-Zugriff – tests/step.js prüft das in Node. Das Laden der Bibliothek im Browser steht in app.js.
   Jeder Körper (Solid) der Datei wird ein Teil; Baugruppen-Platzierungen sind schon eingerechnet.
   Einheit: Millimeter (occt-import-js rechnet m/cm/in der Datei um; Grundlage ist die Einheit in der STEP-Datei).
   Bekannte Grenze: Doppelte Körper (dieselbe Geometrie zweimal an gleicher Stelle) und überlappende Körper werden
   zusammengefasst, aber nicht verschmolzen oder entdoppelt; im Slicer können dort Doppelwände entstehen.
   Bekannte Grenze: Das Netz ist eine Näherung (Abweichung ca. 0,1 % der mittleren Modellgröße,
   Voreinstellung der Bibliothek); sehr feine, gekrümmte Details können gröber ausfallen als in der CAD-Datei. */

// Indiziertes Netz → flaches Dreiecksarray [x,y,z, x,y,z, x,y,z, …]
function flatTriangles(mesh) {
  const p = mesh.attributes.position.array, idx = mesh.index.array;
  const out = new Float32Array(idx.length * 3);
  for (let i = 0; i < idx.length; i++) {
    out[i * 3] = p[idx[i] * 3]; out[i * 3 + 1] = p[idx[i] * 3 + 1]; out[i * 3 + 2] = p[idx[i] * 3 + 2];
  }
  return out;
}

// occt: Ergebnis von occtimportjs() (Objekt mit ReadStepFile). Liefert [{name, pos}] und ergänzt notes.
function stepParts(fileName, bytes, occt, notes = []) {
  const base = fileName.replace(/^.*[\/]/, '');
  if (!occt) throw Error(base + ': das STEP-Lesemodul ist nicht geladen');
  const res = occt.ReadStepFile(bytes, null);
  if (!res || !res.success) throw Error(base + ': STEP-Datei konnte nicht gelesen werden');
  const meshes = res.meshes.filter(m => m.index && m.index.array.length >= 9);
  if (!meshes.length) throw Error(base + ': die STEP-Datei enthält keine Körper');
  const bodies = [];
  meshes.forEach((m, i) => {
    const label = base + ' · ' + (m.name ? m.name : 'Teil ' + (i + 1));
    const q = sanitizePart(flatTriangles(m), label, notes);   // Windung je Körper, vor dem Zusammenfassen
    if (q) bodies.push(q);
  });
  const skipped = res.meshes.length - meshes.length;
  if (skipped) notes.push(base + ': ' + skipped + ' Körper ohne Dreiecke übersprungen.');
  if (!bodies.length) throw Error(base + ': die STEP-Datei enthält keine gültigen Körper');
  const groups = mergeTouchingBodies(bodies);
  if (groups.length < bodies.length)
    notes.push(base + ': ' + bodies.length + ' Körper, davon berühren oder überlappen sich einige und bleiben ein Teil → ' + groups.length + ' Teil(e).');
  notes.push(base + ': STEP in ein Dreiecksnetz umgewandelt (Näherung, Abweichung ca. 0,1 % der Modellgröße).');
  return groups.map((pos, i) => ({ name: groups.length > 1 ? base + ' · Teil ' + (i + 1) : base, pos }));
}

/* Körper, deren Hüllquader sich berühren oder überlappen, bleiben ein Teil – wie bei STL (splitBodies in import.js).
   Sonst landen die Körper einer Baugruppe als getrennte Objekte im Slicer und sind dort nicht als ein Bauteil
   druckbar. Getrennt bleibt nur, was auch auf dem Bett getrennt liegt. Reihenfolge: von vorne links nach hinten rechts.
   Grenze: Der Hüllquader ist grob – zwei ineinander verschachtelte, sich nicht berührende Körper gelten als ein Teil. */
function mergeTouchingBodies(list) {
  const box = pos => {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i++) { const a = i % 3; if (pos[i] < mn[a]) mn[a] = pos[i]; if (pos[i] > mx[a]) mx[a] = pos[i]; }
    return { mn, mx };
  };
  let items = list.map(pos => ({ chunks: [pos], ...box(pos) }));
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < items.length && !merged; i++) for (let j = i + 1; j < items.length; j++) {
      if (!boxesTouch(items[i], items[j])) continue;
      const A = items[i], B = items[j];
      A.chunks.push(...B.chunks);
      for (let k = 0; k < 3; k++) { A.mn[k] = Math.min(A.mn[k], B.mn[k]); A.mx[k] = Math.max(A.mx[k], B.mx[k]); }
      items.splice(j, 1); merged = true; break;
    }
  }
  items.sort((a, b) => (a.mn[1] - b.mn[1]) || (a.mn[0] - b.mn[0]));
  return items.map(it => {
    const out = new Float32Array(it.chunks.reduce((s, c) => s + c.length, 0));
    let o = 0;
    for (const c of it.chunks) { out.set(c, o); o += c.length; }
    return out;
  });
}
