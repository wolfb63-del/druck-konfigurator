# Schnittstellen (verbindlich für alle Module)

Regeln: kein Build, keine ES-Module, per `<script src>` und in Node (`module.exports` nur wenn vorhanden).
Rechenkern ohne DOM. Jedes Modul ist ein globales Objekt (`var X = (function(){...})()`), Node-Tests laden es per `require('../js/x.js')`.
Abhängigkeit im Node-Kontext: `typeof Y !== 'undefined' ? Y : require('./y.js')`.
Einheiten: mm, Grad, Gramm, Sekunden. Z ist oben. Dreiecke: `Float32Array`, 9 Werte je Dreieck.

## Vorhanden
- `Util`: `clamp, round, dreieck(t,i)`
- `Stl`: `parse(buf) -> Float32Array`, `analyse(tris,{grenzeGrad,bettToleranz}) -> {dreiecke,bbox,gesamtFlaeche,ueberhangFlaeche,bettFlaeche,maxUeberhangGrad,winkel}`

## Agent KERN (Dateien: js/import.js, js/orient.js, js/holes.js, js/fragility.js, js/data.js, js/engine.js, js/object-detect.js + tests/*.js)
- `Importer.lese(name, bytes) -> {name, parts:[{name, tris:Float32Array}], threemf:null|{...}, notes:[string]}`
  STL (ein/mehrere Körper trennen per Verschweißen), 3MF (fflate `unzipSync`, Orca/Bambu-Meshes), ZIP (enthaltene STL/3MF).
- `Orient.bewerte(tris) -> [{name, flaeche(mm2), stuetzenAufTeil, stuetzenVomBett, auflage, punkte, normale:[x,y,z]}]` sortiert beste zuerst; `Orient.drehe(tris, normale) -> Float32Array` (Seite nach unten, auf z=0 gesetzt).
- `Holes.finde(tris) -> [{achse:'x'|'y'|'z', mitte:[x,y,z], durchmesser, tiefe}]`
- `Fragility.analysiere(tris) -> {minWand, duennFlaeche, zSchwaeche:[{z,traegheitsradius}], hinweise:[string]}`
- `Data`: `FILAMENTE` (PLA, PLA High Speed, PETG, ABS, ASA, TPU, ...: {id,name,typ,duese:[min,max],bett,...}), `STUFEN=['Qualität','Ausgewogen','Schnell']`, `OBJEKTARTEN`, `PRIORITAETEN`, `BELASTUNGEN`.
- `Engine.datenblatt({filament, objektart, prioritaet, belastung, stufe, analyse, drucker:{maxSpeed,maxAccel,duese}}) -> {temperaturDuese, temperaturBett, schichthoehe, wandSchleifen, fuellung, fuellmuster, geschwindigkeit:{aussen,innen,fuellung}, beschleunigung, stuetzen:{noetig,typ,winkel}, brim, hinweise:[string]}`
- `ObjectDetect.erkenne(tris) -> {art, grund}`

## Agent EXPORT (Dateien: js/export3mf.js, js/printers.js, js/store.js, js/purge.js, tests/export-*.js)
- `Printers.liste() -> [{id,name,hersteller,bett:[x,y,z],duese,maxSpeed,maxAccel}]`; Quelle: aus `C:\Program Files\OrcaSlicer\resources\profiles` per Skript `tools/build-orca-printers.js` erzeugte Datei `js/orca-printers.js` (globale Variable `ORCA_PRINTERS`, kompakt). Fehlt OrcaSlicer, Rückfall auf kleine feste Liste inkl. Kobra S1 und Snapmaker U1.
- `Export3mf.baue({name, parts:[{name,tris,settings}], drucker, datenblatt, filamentSlots}) -> Uint8Array` gültiges 3MF (OrcaSlicer-lesbar: `3D/3dmodel.model`, `Metadata/project_settings.config` JSON, `Metadata/model_settings.config`), ZIP via fflate `zipSync`.
- `Export3mf.makerworldUmstellen(bytes, drucker) -> Uint8Array` Bambu-Druckerwerte entfernen, Platten/Farben behalten.
- `Store.lade(key, std) / Store.speichere(key, wert)` mit try/catch und Speicher-Fallback.
- `Purge.linie(drucker, laenge) -> {gcode, platzbedarf}`

## Agent UI (Dateien: index.html, css/*.css, js/viewer.js, js/app.js, js/panel.js, js/i18n.js)
Nutzt nur die obigen Schnittstellen (`typeof X` prüfen, Stubs wenn Modul fehlt). Aufgaben: Design, 3D-Viewer mit
Überhang-Einfärbung (aus `Stl.analyse().winkel`), Drag&Drop, Teileliste, Datenblatt, Export-Knopf, Haftungsausschluss
beim ersten Start (localStorage mit try/catch), Deutsch/Englisch, hell/dunkel, Schritt-Leiste, funktioniert über file://.
