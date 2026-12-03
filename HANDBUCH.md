# Druck-Konfigurator – Handbuch

Der Druck-Konfigurator berechnet passende Startwerte für den **Anycubic Kobra S1 (Combo)** und den **Snapmaker U1** und schreibt sie direkt in eine Projektdatei für **OrcaSlicer**. Du lädst ein Modell, das Tool prüft Maße und Überhänge, schlägt die beste Lage auf dem Bett vor und liefert eine 3MF-Datei, die in Orca sofort mit den richtigen Werten öffnet.

Alles läuft lokal in deinem Browser. Es werden keine Modelle oder Daten ins Internet geschickt.

> **Hinweis:** Alle Werte sind Startwerte ohne Gewähr. Filamente unterscheiden sich je nach Hersteller und Charge – die Angaben auf der Rolle haben Vorrang. Die Slicer-Vorschau immer prüfen. Nutzung auf eigene Verantwortung – den vollständigen **Haftungsausschluss** findest du in der [README](README.md#haftungsausschluss) und im Tool unter **? → Haftungsausschluss**.

---

## Inhalt

1. [Installation und Start](#1-installation-und-start)
2. [Die Oberfläche](#2-die-oberfläche)
3. [Modell laden](#3-modell-laden)
4. [Mehrere Teile](#4-mehrere-teile)
5. [Lage auf dem Bett](#5-lage-auf-dem-bett)
6. [Einstellungen und Datenblatt](#6-einstellungen-und-datenblatt)
7. [Eigene Filamentwerte und Profile](#7-eigene-filamentwerte-und-profile)
8. [Drucker-Verbindung (Filament-Belegung live)](#8-drucker-verbindung-filament-belegung-live)
9. [3MF für OrcaSlicer speichern](#9-3mf-für-orcaslicer-speichern)
10. [Makerworld-Projekte umstellen](#10-makerworld-projekte-umstellen)
11. [3D-Ansicht](#11-3d-ansicht)
12. [Grenzen und bekannte Einschränkungen](#12-grenzen-und-bekannte-einschränkungen)
13. [Probleme lösen](#13-probleme-lösen)

---

## 1. Installation und Start

**Online:** https://wolfb63-del.github.io/druck-konfigurator/ – ohne Download, auch auf Mac, Linux und Tablet. Die Live-Abfrage vom Drucker geht dort nicht; „Belegung eintragen“ schon. Eigene Filamentwerte speichert der Browser getrennt von der heruntergeladenen Version.

**Voraussetzungen:** Windows, macOS oder Linux mit einem aktuellen Browser (Chrome, Edge, Firefox oder Safari) und OrcaSlicer. Getestet ist Windows mit Chrome; auf Mac und Linux sollte es genauso laufen. **Keine Installation nötig.** Nur wer die Filament-Belegung live vom Drucker lesen will (Rinkhals/Moonraker), braucht zusätzlich [Python](https://www.python.org) (Version 3.8 oder neuer).

1. Das Projekt als ZIP herunterladen (auf GitHub: **Code → Download ZIP**) und in einen Ordner entpacken, z. B. `C:\Druck-Konfigurator`.
2. Starten – zwei Möglichkeiten:
   - **Normal:** Doppelklick auf **`index.html`**. Alles funktioniert; die Filament-Belegung trägst du einmal im Export-Dialog ein (siehe [Kapitel 9](#9-3mf-für-orcaslicer-speichern)).
   - **Mit Live-Abfrage** (nur Rinkhals/Moonraker, braucht Python): unter Windows Doppelklick auf **`Konfigurator starten.cmd`**; unter macOS Doppelklick auf **`Konfigurator starten.command`**; unter Linux im Projektordner `./konfigurator-starten.sh` ausführen (beide öffnen den Browser selbst, Port 8765; alternativ `python3 tools/serve.py` und `http://127.0.0.1:8765` öffnen). Es öffnet sich ein schwarzes Fenster bzw. das Terminal (lokaler Webserver) und der Browser mit dem Tool. Das Fenster offen lassen, solange du das Tool benutzt. Der Server ist nur auf deinem PC erreichbar. Direkt geöffnet (`index.html`) blockiert der Browser die Antworten der Drucker.
     - **macOS, erster Start:** Blockiert der Mac die heruntergeladene Datei, unter **Systemeinstellungen → Datenschutz & Sicherheit** auf **Dennoch öffnen** klicken. Meldet er fehlende Zugriffsrechte, einmal im Terminal im Projektordner `chmod +x "Konfigurator starten.command"` ausführen.

> Deine eigenen Filamentwerte speichert der Browser getrennt je Startart. Bleib deshalb bei einer Startart – oder übertrage die Werte über **Profile → Profile exportieren/importieren**.

---

## 2. Die Oberfläche

![Übersicht](docs/img/uebersicht.png)

- **Schritt-Leiste:** ① Drucker → ② Modell laden → ③ Für OrcaSlicer speichern. Der aktuelle Schritt ist hervorgehoben, erledigte haben einen Haken; ein Klick führt zum Schritt. Schritt 1 gilt erst als erledigt, wenn du einmal einen Drucker angeklickt hast – auch den schon markierten. Unter den Auswahlfeldern stehen kurze Hilfen für Einsteiger.
- **Sprache:** Der Knopf **EN/DE** in der Kopfzeile schaltet die Oberfläche auf Englisch bzw. zurück; ohne eigene Wahl richtet sie sich nach der Browsersprache. Die Datenblatt-Begriffe heißen auf Englisch wie im englischen OrcaSlicer. Dieses Handbuch gibt es nur auf Deutsch.
- **Fußzeile:** Haftungsausschluss, **Datenschutz**, **Kontakt** (E-Mail-Adresse bw.3d.druck@gmail.com mit **Kopieren**-Knopf) und der Link zu **Facebook**.
- **Kopfzeile:** Drucker umschalten (**Kobra S1** / **U1** / **Anderer Drucker …**), Düsengröße und Düsenmaterial.
- **Ansicht:** im Menü **Ansicht** in der Kopfzeile wählbar. Der Knopf mit Mond bzw. Sonne daneben schaltet jede Ansicht **hell oder dunkel**; ohne eigene Wahl folgt die Seite der Einstellung von Windows bzw. Browser. **Verbesserte Lesbarkeit:** kräftigere Kontraste und Feldränder, gut sichtbarer Tastatur-Fokus, keine Schrift unter 12 px, größere „?“-Punkte. **Schlicht:** reduzierte, helle Gestaltung nach Apple-Prinzipien mit denselben Verbesserungen. **Retro 2000:** schwarzes Gerätedesign der Jahrtausendwende mit grüner LED-Beschriftung, immer dunkel (der Hell/Dunkel-Knopf ändert dort nichts), gedruckt wird hell. In allen drei neuen Stufen zeigt die Kopfzeile das Logo „BW 3D-Druck“. Während Lage und Stabilität berechnet werden, läuft unter dem Hinweistext ein Fortschrittsbalken. **Original** (Standard): die bisherige Oberfläche. Die Wahl merkt sich der Browser.
- **Vorschlag bei „Objekt“:** Die automatische Wahl ist nur ein Vorschlag aus der Form des Modells. Die Karte darunter nennt den Grund und die damit festgelegten Werte (Wandlinien, Deck- und Bodenschichten, Füllung). **Passt so** übernimmt die Wahl, **Stattdessen: …** wählt die zweitbeste, **Anders wählen** öffnet die Liste. **Unsicherer Vorschlag** (Warnfarbe) heißt: mehrere Merkmale passen oder der Messwert liegt nah an der Erkennungsgrenze – die Wahl besonders prüfen.
- **Vorschau neben den Werten** und **Cockpit** (Schalter neben den Reitern, nur auf großen Fenstern): *Vorschau neben den Werten* legt die 3D-Ansicht über das Datenblatt. *Cockpit* (ab 1700 × 700 Pixel) bringt alles auf eine Seite ohne Seitenscrollen: vier Spalten – Auswahl, Modell (Teile, Ampel, Lage, Löcher, Stabilität), kompakte 3D-Vorschau und Ergebnis mit dem Export-Kasten oben. Im Ergebnis zeigt ein **Statusstreifen** die Zahl der Achtungen und Hinweise (Klick springt bei Achtung zur Achtung-Meldung, sonst öffnet er die Schublade „Hinweise“; die Schublade wechselt nie von selbst), die Detail-Listen (Hinweise, Slicer-Reihenfolge, Stützparameter, JSON-Import) liegen in **Schubladen** mit Reitern. Hilfetexte unter den Feldern entfallen dort; lange Listen scrollen in ihrer Spalte. Die Wahl bleibt im Browser gespeichert; ohne Schalter bleibt alles wie gewohnt.

### Anderer Drucker

Über **Anderer Drucker …** wählst du aus rund 990 Druckern von 63 Herstellern – dieselbe Liste wie in OrcaSlicer. Hersteller wählen, Namen eintippen (z. B. „Ender“, „MK4“, „P1S“), Drucker mit passender Düse anklicken.

![Druckerauswahl](docs/img/drucker.png)

- **Geschwindigkeiten, Beschleunigung und Volumenstrom** höchstens so hoch wie im OrcaSlicer-Profil des Druckers – ein langsamer Drucker bleibt bei seinen Werten, TPU trotzdem langsam.
- **Temperaturen und Materialwerte** stammen aus den Tests am Kobra S1 und gelten hier als allgemeine Startwerte.
- Die **3MF** enthält Druckerprofil, Prozessprofil und passende Filamentprofile des Herstellers aus OrcaSlicer; Orca lädt beim Öffnen genau diese Profile.
- Heizt der Start-G-Code eines Herstellerprofils fest auf eine Temperatur (bei rund 20 Profilen, z. B. LONGER LK10), warnt das Datenblatt – Orca würde sonst mit dieser festen Temperatur drucken.
- Kobra S1 und U1 nutzen weiterhin deine eigenen Orca-Vorlagen und die Live-Abfrage.

**Drucker nicht dabei?** In der Auswahl direkt unter dem Suchfeld auf **Eigenes Orca-Profil verwenden** klicken. Das Tool liest dann dein eigenes OrcaSlicer-Profil ein:

1. In OrcaSlicer deinen Drucker anlegen bzw. auswählen (Hersteller-Profil oder eigene Werte für Bett, Düse, Firmware).
2. Ein **neues, leeres Projekt** mit diesem Drucker – es muss kein Modell geladen sein.
3. **Datei → Projekt speichern unter …** als .3mf.
4. Diese Datei im Dialog auswählen. Der Drucker erscheint oben als **Eigener** und bleibt im Browser gespeichert.

Alle so angelegten Drucker stehen danach in der Auswahl unter **★ Eigene Drucker** ganz oben in der Herstellerliste – dort wieder auswählen oder über **Entfernen** löschen.

**Keine Makerworld-Datei verwenden:** Eine Datei von Makerworld enthält das Druckerprofil des Designers (meist ein Bambu-Drucker), nicht den auf der Seite gewählten Drucker. Das Tool erkennt solche Dateien und lehnt sie hier ab – Makerworld-Dateien über **Modell öffnen** laden und oben deinen Drucker wählen.

Einschränkung: Filamentprofile werden nicht nach Materialtyp (PLA/PETG/…) gewechselt – jeder Slot behält das Profil, das beim Speichern in Orca eingestellt war. Nach dem Export in Orca ggf. das passende Filamentprofil je Slot wählen. Temperaturen und Geschwindigkeiten aus dem Datenblatt landen trotzdem in der 3MF.

- **Menüs:**
  - **Datei** – Modell öffnen, Modell entfernen
  - **Profile** – Filamentwerte anpassen, neues Filament, eigene Profile, Import/Export, Düsen-Umrechnung, Drucker-Verbindung
  - **Export** – 3MF für OrcaSlicer, Filament-/Process-JSON, Drucken/PDF, als Text kopieren
  - **?** – Kurzhilfe
- **Registerkarten:** **Einstellungen** (Auswahl und Datenblatt) und **3D-Ansicht**.
- Neben vielen Werten steht ein **?** – mit der Maus darauf zeigen (oder antippen) für eine Erklärung.

---

## 3. Modell laden

Über **Datei → Modell öffnen** oder einfach per Drag & Drop ins Fenster. Möglich sind:

| Datei | Was passiert |
|---|---|
| **STL** | Wird eingelesen; stecken mehrere getrennte Körper darin, werden sie als einzelne Teile erkannt. |
| **STEP** (.step, .stp) | CAD-Datei: sich berührende oder überlappende Körper bleiben ein Teil (eine Baugruppe wird so ein druckbares Bauteil), nur getrennt liegende Körper werden einzelne Teile; die Einheit der Datei (mm, Zoll, m) wird in Millimeter umgerechnet. Das Programmteil dafür (ca. 7,6 MB) wird erst beim ersten STEP geladen, das dauert einen Moment. Das Netz ist eine Näherung (Abweichung ca. 0,1 % der Modellgröße). Farben aus der Datei werden nicht übernommen; STEP in einer ZIP wird nicht gelesen. |
| **mehrere STLs** | Alle zusammen als ein Projekt mit Teileliste. |
| **3MF** | Projekte aus OrcaSlicer, Bambu Studio oder Makerworld: Objekte, Platten und Slot-Zuweisung werden übernommen (Modifier und Hilfskörper werden nicht als Teil gezählt). Einfache 3MF ohne diese Projektdaten (z. B. aus Cura, PrusaSlicer oder einem CAD-Programm) werden wie eine STL behandelt: nur die Form, mit Lage-Tasten; eine Bemalung aus PrusaSlicer geht dabei verloren. |
| **ZIP** (z. B. von Makerworld) | Wird entpackt. Liegt genau eine 3MF darin, wird diese verwendet, sonst alle STLs. |

Körper, die sich berühren oder überlappen, bleiben ein Teil – z. B. Hohlkörper oder unverschmolzene Exporte aus Tinkercad.

---

## 4. Mehrere Teile

Bei mehreren Teilen erscheint in der Modellkarte eine **Teileliste**. Jede Zeile zeigt Name, Maße, Slot, ob das Teil Stützen braucht und darunter die **Stabilität** (stabil / schwach / kritisch, dazu die dünnste Wand und „Z“ bei einer schlanken Stelle in Z; Details beim Darüberfahren). Die Stabilität wird nach dem Laden Teil für Teil im Hintergrund berechnet („Stabilität …“) – nur Hinweis, siehe 3D-Ansicht.

- **Anklicken wählt ein Teil.** Das Formular links, das Datenblatt und die 3D-Ansicht gelten dann für dieses Teil – oben im Formular steht **„Einstellungen für Teil“** mit dem Namen.
- Jedes Teil merkt sich **eigenes Filament, Objektart, Priorität, Belastung, Support und Stützreduzierung**.
- Mit dem Schalter **„Alle Teile gleich“** gelten Filament, Objektart, Priorität, Belastung, Support und Stützreduzierung für alle Teile (praktisch, wenn du mit dem Vorschlag der Objekt-Erkennung nicht einverstanden bist). Beim Einschalten werden die Werte des gewählten Teils für alle übernommen, vorher einzeln geänderte Werte gehen dabei verloren. Der Slot bleibt je Teil. Bei den Bohrlöchern gilt dann **„Alle an/aus (alle Teile)“** für die Löcher aller Teile; die einzelnen Häkchen bleiben je Teil.
- Über **Slot** kannst du jedem Teil einen eigenen Filament-Slot geben. „Wie beim Export gewählt“ bedeutet: Das Teil bekommt den Standard-Slot aus dem Export-Dialog.

---

## 5. Lage auf dem Bett

![Modellkarte mit Lage-Vorschlag](docs/img/modell.png)

Unter **Lage auf dem Bett** bewertet das Tool, wie viele Stützen die aktuelle Lage braucht und wie viel Auflagefläche das Teil hat. Es prüft die großen ebenen Flächen des Teils als mögliche Auflage und schlägt eine bessere Lage vor, wenn sie deutlich weniger Stützen braucht.

- Stützen, die **auf dem Teil selbst** oder in Löchern stehen, zählen dreifach: Sie gehen schwerer ab und hinterlassen Spuren.
- Sehr wenig Auflagefläche (Kippgefahr) wird ebenfalls berücksichtigt.
- **Übernehmen** dreht das Teil in die vorgeschlagene Lage.
- **Fläche aufs Bett …** – wechselt in die 3D-Ansicht; die Fläche anklicken, die unten liegen soll (Esc bricht ab).
- **↻ X / ↻ Y / ↻ Z** – um 90° drehen. **Original** – Lage aus der Datei.
- Wird ein Teil, das als **kritisch** eingestuft ist, durch den Vorschlag in Z schwächer (eine schmale Stelle stünde aufrecht), steht unter dem Vorschlag ein gelber Hinweis **„Achtung Stabilität“**. Dann weniger Stützen gegen Festigkeit abwägen. Das ist nur eine Näherung. Der Hinweis erscheint beim Einzelvorschlag, nicht bei „Alle Teile nach Vorschlag ausrichten“.
- Bei mehreren Teilen: **Alle Teile nach Vorschlag ausrichten**.
- **Beste Seiten aufs Bett:** Unter dem Vorschlag zeigen drei **Lage-Karten** die drei am besten bewerteten Seiten – je mit Stützmenge, Auflagefläche und Höhe; die aktuelle Lage ist als „aktuell“ markiert. Ein Klick auf eine Karte dreht das Teil in diese Lage (wie **Übernehmen**). Die Karten sind nur eine andere Darstellung derselben Bewertung (Stützen Bett/Teil, Auflage, Höhe) und teilen deren Grenzen; bei 3MF-Projekten fehlen sie, weil die Lage dort bleibt.
- Unter der Modell-Karte zeigt eine **kleine 3D-Vorschau** das gewählte Teil in seiner aktuellen Lage – rot eingefärbte Flächen hängen steiler über als der Grenzwinkel (verrundete Unterkanten zählen für die Stützen-Empfehlung nicht). Ziehen dreht die Ansicht, das Mausrad zoomt.

Bei 3MF-Projekten bleibt die Lage des Designers erhalten; Drehen ist dort gesperrt.

### Bohrlöcher verstärken

Unter **Bohrlöcher verstärken** listet das Tool die runden Löcher des gewählten Teils auf – senkrecht und waagerecht, mit Durchmesser, Tiefe und Lage. Nichts wird automatisch geändert: Setze ein **Häkchen** bei den Löchern, die Last tragen (z. B. Schraubenlöcher). Beim 3MF-Export bekommt jedes angehakte Loch in Orca einen **Modifikator**: einen Ring von 3 mm rund um das Loch mit **100 % Füllung**. Dort ist das Teil dann massiv und verteilt die Last der Schraube besser. Bei Projekten mit mehreren Teilen wählt **Alle Löcher aller Teile an/aus** alle erkannten Löcher aller Teile auf einmal (nochmal klicken = alle ab); die Zeile darunter zählt, wie viele angehakt sind.

- Nach einer Drehung wird neu erkannt, die Häkchen werden zurückgesetzt.
- Funktioniert bei STL-Teilen und bei 3MF-Projekten (Orca, Bambu Studio, Makerworld). Bei 3MF-Projekten kommt der Modifikator in die übernommene Datei; Lage, Platten und Farben des Designers bleiben. Steht ein Objekt mehrfach auf dem Bett, gilt der Modifikator für alle Kopien.
- In Orca erscheint der Modifikator unter dem Objekt als „Verstärkung Loch …“ (mit Durchmesser und Lage) und lässt sich dort anpassen oder löschen. Wird die Datei erneut übernommen, erkennt das Tool vorhandene Verstärkungen an Durchmesser und Lage und legt sie nicht doppelt an.
- Bekannte Grenze: Das Tool prüft nur die Einheit des Hauptmodells (mm). Eine 3MF, deren Objekt-Dateien eine andere Einheit haben, könnte die Verstärkung versetzt platzieren – Orca und Bambu Studio schreiben immer mm.

### Stabilität (Hinweis)

Unter **Stabilität** bewertet das Tool das gewählte Teil, auch wenn das Projekt nur ein Teil hat: **stabil**, **schwach** oder **kritisch**, mit dünnster Wand bzw. der Stelle, die in Z schwach ist. Bei schwachen oder kritischen Teilen folgen Vorschläge, etwa die Wand im Modell zu verstärken, eine liegende Lage zu wählen oder mehr Wände bzw. mehr Füllung zu verwenden. Dieselbe Bewertung steht im Datenblatt unter den Hinweisen.

Das ist eine **Näherung aus der Geometrie, keine Festigkeitsberechnung**. Das Tool ändert keine Druckwerte und auch nicht den 3MF-Export. Was du übernehmen willst, stellst du selbst in OrcaSlicer ein. Farbkarte und Grenzen: siehe 3D-Ansicht (Abschnitt 11) und Abschnitt 12.


**Schwachstellen in Z:** Unter der Bewertung listet das Tool die schmalen Stellen auf, an denen das Teil zwischen den Schichten brechen könnte – je Stelle die Höhe über dem Bett, die Schlankheit (Höhe des Materials darüber geteilt durch den Trägheitsradius des Querschnitts) und das Material darüber. Aufeinanderfolgende Scheiben derselben Stelle werden zu einer Stelle zusammengefasst, es bleiben höchstens zehn (die schlankesten). In der 3D-Ansicht **Stabilität** liegt um jede Stelle ein gelber Ring in ihrer Höhe. Grenzen: Bewertet wird nur der Querschnitt, nicht die Last; „schlank“ heißt nicht „bricht“. Strukturen dünner als der Scheibenabstand (0,2 mm) können durchfallen (siehe Kopfkommentar von js/fragility.js).

**Sehr detailreiche Modelle:** Rechnet die automatische Bewertung länger als etwa 4 Sekunden, bricht das Tool sie ab, damit die Seite nicht hängt. Modelle mit mehr als 300.000 Dreiecken werden gar nicht erst automatisch bewertet. In der Teileliste steht dann **„Stabilität: per Klick“**, in der Modell-Karte startet **Jetzt berechnen** die vollständige Bewertung (kann einige Sekunden dauern).
---

### Druckbarkeits-Ampel (Heuristik)

Oben in der Modell-Karte fasst die **Druckbarkeit** die vorhandenen Prüfungen zu einer **Note von 1,0 (gut) bis 5,0 (kritisch)** zusammen, mit der Ampelfarbe (**Gut druckbar** / **Mit Vorsicht** / **Kritisch**) und bis zu **drei Hauptgründen**. Eingerechnet werden: Überhang (Anteil der Oberfläche), kleine Auflagefläche, dünnste Wand, Schwachstellen in Z, sehr schlanke Form, Hinweise im Datenblatt und – nur wenn das Bett bekannt ist – ob das Teil überhaupt aufs Bett passt (dann immer „Kritisch“).

**Das ist eine gesetzte Heuristik ohne unabhängige Quelle.** Die Gewichte (Abzüge in Punkten von 100, Stufengrenzen bei 80 und 55 Punkten, Note = 1 + Abzug / 25) stammen nicht aus einer Messreihe an gedruckten Teilen und sind an keiner Referenz kalibriert; sie sind in js/ampel.js ausgeschrieben und dort kommentiert. Die Note taugt zum Vergleichen und als Warnhilfe, sie sagt **nicht**, ob ein Druck gelingt, und sie ersetzt weder die Schichtvorschau in OrcaSlicer noch einen Probedruck. Weitere Grenzen:

- Die Abzüge werden einfach addiert; Wechselwirkungen zwischen den Gründen sind nicht modelliert.
- Die Wandstärke-Schwellen (0,8 / 1,2 / 1,6 mm) sind feste Millimeterwerte für 0,4er-Düsen.
- „Passt aufs Bett“ vergleicht nur Breite und Tiefe (auch um 90° gedreht), nicht die Höhe.
- Solange die Stabilität noch nicht berechnet ist (bei sehr detailreichen Modellen nur auf Klick), fehlen Wand und Z-Schwäche in der Note; ein Hinweis darunter sagt das.
- Die Ampel ändert keine Druckwerte und nicht den Export.

## 6. Einstellungen und Datenblatt

Links wählst du **Filament, Objektart, Priorität, Belastung, Support** und **Stützreduzierung**. Rechts steht das **Datenblatt** mit den wichtigsten Werten (Temperaturen, Schichthöhe, Geschwindigkeiten, Wände, Füllung, Stützen, Brim) und aufklappbar:

- **Einstellungen in Slicer-Reihenfolge** – alle Werte in der Reihenfolge der Slicer-Registerkarten
- **Stützparameter** – alle Stützwerte (Abstände, Schnittstelle, Baum-Parameter)
- **Hinweise** – Warnungen, z. B. zu Material und Düse
- **OrcaSlicer-Import (JSON)** – Alternative zum 3MF-Export

**Wasserdicht / Behälter:** Diese Objektart setzt mindestens 4 Wandlinien, 5 Deck- und 6 Bodenschichten, 5 °C mehr Düsentemperatur, eine langsamere Außenwand und in Orca „Lückenfüllung überall“. Die Hinweise nennen weitere Tipps (Vasenmodus für einfache Gefäße, Epoxid-Beschichtung). Nicht für Trinkwasser oder Lebensmittel – nach dem Druck mit Wasser testen.

**Objekt-Erkennung:** Beim Laden eines Modells schlägt das Tool die Objektart vor und sagt, warum („Erkannt: … – …“). Sie ist nur eine Vorauswahl: Sobald du das Feld selbst änderst, bleibt deine Wahl, bis du ein neues Modell lädst. Erkannt wird nur, was die Form oder Datei zuverlässig verrät:

- **Farbwechsel nach Höhe in der Datei:** flache Platte (höchstens 6 mm dick, mindestens 8-mal so breit wie dick) mit mindestens 5 Wechseln → **Lithophane / HueForge (Bildplatte)**, sonst **Mehrfarbig / Gravur**,
- **Teile in mehreren Slots** → Mehrfarbig / Gravur (beide Datei-Signale nur bei Projekten mit **einem** Teil; bei mehreren Teilen entscheidet nur die Form des gewählten Teils),
- **deutliche Überhänge** (mindestens 10 % der Oberfläche über dem Schwellenwinkel) → Viele Überhänge / Freiform,
- **dünne Wand** (mittlere Wanddicke höchstens 2,2 mm, Körper über 6 mm Höhe und hohl – Vollstäbe und Klingen zählen nicht) → Dünnwandiges Gehäuse.

Halterung, Präzisionsteil, wasserdicht, Funktionsteil und die TPU-Arten sagt die Form nicht; die wählst du selbst. Grenzen: Bei offenen Netzen (z. B. ein Rohr ohne Deckel) fehlt der Vorschlag, hohle Handyhüllen in Druckausrichtung werden als dünnwandig erkannt (die TPU-Arten wählst du selbst, dann schlägt das Tool nichts vor), und „HueForge“ und „Gravur“ unterscheidet das Tool nur nach der Form – beide drucken mit feinen Schichten und Farbwechseln.

**Lithophane / HueForge (Bildplatte):** eigene Objektart für Farbschichten-Platten (HueForge). Schichthöhe 0,08 mm, erste Schicht 0,16 mm, Füllung 100 % mit Linien, obere/untere Schichten für die feine Schichthöhe umgerechnet (Werte laut HueForge-Anleitungen, nicht an deinem Drucker geprüft). Die Farbwechsel setzt du in OrcaSlicer oder bringst sie in einer 3MF aus HueForge mit; dann übernimmt das Tool deren Schichthöhen und Wechsel (Abschnitt „Makerworld-Projekte umstellen“). Beim Einzeldüsen-Druck den Reinigungsturm in Orca ausschalten.

**Schichthöhen aus der Datei:** Hat eine 3MF Farbwechsel nach Höhe, zeigt das Datenblatt dieselben Schichthöhen, die der Export schreibt (die der Datei), und sagt es.

**Stützen:** Das Tool empfiehlt Baumstützen, wenn das Teil relevante Überhänge hat. Der Abstand zwischen Stütze und Teil entspricht einer Schichthöhe (bei PETG 0,05 mm mehr, weil es stärker haftet) – so halten die Stützen sicher und lassen sich trotzdem lösen. Bei PETG (Stufen „sicher“ und „ausgewogen“) setzt das Tool außerdem 4 obere Schnittstellenschichten mit 0,20 mm Schnittstellenabstand, damit die Unterseite glatter wird. *Bekannte Grenze:* Diese PETG-Werte sind ein Startwert nach einem rauen Echtdruck am Kobra S1 (0,30 mm Abstand, 2 Schichten, 0,50 mm Abstand) und allgemeiner PETG-Empfehlung, noch nicht per Druckvergleich bestätigt. Löst sich die Stütze danach zu schwer, den Z-Abstand im Slicer um 0,05 mm erhöhen.

**Düsen-Umrechnung:** Für 0,2/0,25/0,6/0,8 mm und andere Düsenmaterialien rechnet das Tool die Werte um. Der 3MF-Export ist derzeit nur mit der **0,4-mm-Düse** möglich.

**Druckplatte:** Neben der Düse wählst du die Platte (glatt/Cool Plate, Textured PEI, High Temp, Engineering). Der Export setzt den Plattentyp im Projekt und die Betttemperatur für diese Platte; ohne Auswahl bleibt der Typ aus deiner Vorlage. Dazu gibt es Hinweise zur Kombination mit dem Material (z. B. PETG auf glatter PEI: Klebestift). Das sind Erfahrungswerte, keine Messung. Platten, die laut OrcaSlicer-Profil deines Druckers für das Filament nicht vorgesehen sind, sind gesperrt (Beispiel: PLA auf der Engineering Plate). Mit gewählter Platte nimmt das Programm die Betttemperatur aus dem Orca-Profil deines Druckers (die Zeile „Heizbett“ nennt die Quelle); die Platte wird je Drucker gemerkt.

**TPU an der Kobra S1:** Die ACE kann kein TPU zuführen. Das Programm meldet das bei TPU als Achtung und im Export-Dialog: Die TPU-Spule gehört an den manuellen Slot (externer Spulenhalter), nicht in einen ACE-Slot.

---

## 7. Eigene Filamentwerte und Profile

- **Werte anpassen** (unter der Filament-Auswahl oder im Menü **Profile**): eigene Temperatur, Geschwindigkeit, Lüfter usw. speichern. Alle Empfehlungen rechnen danach mit deinen Werten.
- **Neues Filament:** zusätzliches Profil, z. B. für eine bestimmte Marke.
- **Nach Hersteller wählen:** unter dem Feld „Filament“. Hersteller und Material wählen (nur PLA, PETG, ABS, ASA, TPU, auch als PLA-CF/PETG-CF – dafür kennt das Tool Werte), das Tool legt daraus ein eigenes Filament „Hersteller Material“ an und wählt es aus. Es ist das Standardprofil des Typs mit den Temperaturen der Datenbank (Düse und Bett, Herstellerangabe aus der SpoolmanDB, ungeprüft); Volumenstrom, Geschwindigkeiten und Rückzug bleiben die des Standardprofils und sind **nicht** für diese Marke getestet. Ein schon vorhandenes Profil mit gleichem Namen wird nur gewählt, nie überschrieben. Die Temperatur ist der häufigste Wert der Datenbank für dieses Material, bei Herstellern mit stark streuenden Angaben also nur ein Anhalt – bei Bedarf unter „Werte anpassen“ korrigieren. PA, PC und Sonderfilamente fehlen hier, weil das Tool dafür keine Rechenwerte hat.
- **Profile exportieren/importieren:** eigene Werte als Datei sichern oder auf einen anderen PC übertragen.

---

## 8. Drucker-Verbindung (Filament-Belegung live)

> **Nur mit Klipper/Moonraker.** Mit der Werksfirmware geht das bei keinem der beiden Drucker – dann stattdessen die Belegung im Export-Dialog unter „Belegung eintragen“ von Hand angeben (siehe [Kapitel 9](#9-3mf-für-orcaslicer-speichern)).

Unter **Profile → Drucker-Verbindung** trägst du die IP-Adressen deiner Drucker im Heimnetz ein und testest die Verbindung. Das Tool fragt dann beim Export die **tatsächliche Filament-Belegung** (Typ und Farbe je Slot) ab.

**Voraussetzung: Moonraker.** Das bringt bei beiden Druckern eine Fremd-Firmware mit – nicht vom Hersteller, Installation und Nutzung auf eigene Verantwortung, Anleitung jeweils beim Projekt selbst:

- **Anycubic Kobra S1:** [Rinkhals](https://jbatonnet.github.io/Rinkhals/)
- **Snapmaker U1:** [Extended Firmware von paxx12](https://github.com/paxx12-snapmaker-u1/SnapmakerU1-Extended-Firmware)

Weiteres:

- Das Tool **liest nur** – es sendet keine Befehle an den Drucker.
- Läuft der Drucker ohne Moonraker (Werksfirmware), bleibt die Belegung aus deiner Orca-Vorlage – oder trage sie unter „Belegung eintragen“ selbst ein.
- Antwortet der Drucker trotz Moonraker nicht, wird ebenfalls die Vorlage verwendet.

---

## 9. 3MF für OrcaSlicer speichern

![Export-Dialog](docs/img/export.png)

Der Knopf **„3MF für OrcaSlicer speichern“** direkt oben im Datenblatt (oder **Export → 3MF für OrcaSlicer …** im Menü) öffnet den Dialog:

1. **Belegung prüfen** – was steckt in welchem Slot? **Belegung eintragen** öffnet je Slot eine Auswahl für Filamenttyp und Farbe; das bleibt gespeichert, bis du es änderst (z. B. nach einem Spulenwechsel). **Eingabe löschen** entfernt sie wieder. Unter jedem Slot hilft **Aus Liste wählen**: Hersteller, dann Material, dann Farbe – das Tool trägt Typ und Farbe ein, beides bleibt änderbar. Die Liste (SpoolmanDB, rund 4.700 Filamente mit 1,75 mm von 67 Herstellern) ist nicht vollständig; fehlt dein Filament, wähle Typ und Farbe von Hand. Bei mehrfarbigen Filamenten (z. B. „Pink & Blue“) übernimmt das Tool nur die erste Farbe. Materialien, die das Tool nicht kennt (z. B. Holz, PVB), rechnen wie PLA – das steht dann dabei. Die Temperaturen in der Liste sind Herstellerangaben aus der Datenbank (ungeprüft, oft leer; bei Bereichen die Mitte) und werden nur angezeigt, nicht berechnet. Ohne Eingabe oder Live-Abfrage zeigt das Tool nur die Slot-Nummern – welches Filament wo steckt, weißt du selbst am besten. Mit Rinkhals/Moonraker holt **Vom Drucker laden** die Belegung automatisch.
2. **Slot wählen** – bei einem Teil der Slot, bei mehreren der Standard-Slot für Teile ohne eigenen Slot. Bringen die Teile schon Slots mit (z. B. aus einer Makerworld-3MF), wählst du zusätzlich: **Alle Teile in den gewählten Slot** oder **Slots je Teil beibehalten** – bei einfarbigen Projekten ist Ersteres voreingestellt.
   **Z-Offset:** Das Feld darunter trägt deinen Z-Offset in die 3MF ein (z. B. 0,25 mm). Der Wert gilt je Drucker und bleibt im Browser gespeichert; leer lassen = Wert aus der Orca-Vorlage.
   **Reinigungslinie:** Mit dem Schalter darunter hängt der Export eine Linie zum Reinigen der Düse an den Start-G-Code (zwei Bahnen à 100 mm am Bettrand, vor dem eigentlichen Druck). Die Seite wählst du selbst oder lässt **Auto** die Seite mit dem meisten Platz neben dem Objekt nehmen; Brim und Skirt rechnet das Tool ein. Grenzen: Der Start-G-Code ist je Drucker und Nutzer verschieden; zieht er schon eine Linie (z. B. beim Snapmaker U1), entsteht sie doppelt – dann den Schalter aus lassen. Das Tool erkennt eine vorhandene Linie nicht. Verschiebst du Teile später in Orca, gilt die Platzprüfung nicht mehr; das Extrusionsvolumen ist eine übliche Näherung, kein Messwert. Bei Mehrfarbdruck rechnet das Tool den Prime-Tower mit (Tiefe geschätzt, 60 mm). Ohne Linie bleiben Drucker mit rundem/Delta-Bett, mit Sperrbereichen oder mit unbekanntem Extrusionsmodus in der Vorlage – der Dialog sagt es dann. Am Ende gibt es keinen Rückzug, damit am Druckbeginn kein Filament fehlt. Standardmäßig aus.
3. Bei mehreren Teilen zeigt die Tabelle **Teil · Slot · Filament · eigene Werte**. Passt das Filament eines Teils nicht zum Slot, hilft **„Filament … passend zur Belegung wählen“**.
4. **Was geändert wird** – alle Werte, die gegenüber deiner Orca-Vorlage geändert werden.
5. **3MF speichern** – die Datei landet in deinem Download-Ordner, z. B. `modell_KobraS1_Slot2.3mf`.
6. Die Datei in OrcaSlicer über **Datei → Projekt öffnen** laden (nicht „Importieren“) und dort slicen – bei Rückfrage „Projekt-Einstellungen übernehmen“ wählen.

In der Datei stehen: Druckerprofil aus der Vorlage, die berechneten Filament- und Prozesswerte (auch Lüfter in der ersten Schicht und Z-Hop je Filament sowie die Beschleunigung, wenn das Datenblatt eine vorgibt). Der **Rückzug** bleibt beim Orca-Standard: Er hängt von Filament, Temperatur und Extruder ab, und das Orca-Filamentprofil des Slots bringt passende Werte mit, die Stützen, je Teil der Slot und abweichende Werte als **Objekt-Einstellung**. Mehrere Teile werden nebeneinander aufs Bett gelegt; passt nicht alles, kommt eine weitere Platte dazu.

> **Seitenlüfter:** Bei TPU, PETG, ABS und ASA schreibt das Tool 0 %, bei PLA bleibt der Wert des Orca-Profils. *Bekannte Grenze:* allgemeiner Startwert, nicht gemessen. Zeigt PETG danach schlechte Überhänge oder Brücken, den Lüfter in Orca leicht anheben.

> **Drucker mit mehreren Druckköpfen (z. B. Snapmaker U1):** Geschwindigkeiten und Beschleunigungen schreibt das Tool für jeden Kopf mit denselben Werten. Bei verschiedenen Materialien bekommt der U1 Leerfahrt und erste Schicht je Kopf; Beschleunigung, Brücken und Überhänge gelten je Teil. *Bekannte Grenzen:* Bei Druckern mit einem Kopf gelten Leerfahrt und erste Schicht des Hauptteils für alle Teile. Teilen sich verschiedene Materialien einen Slot, gilt das erste. Die Leerfahrt-Beschleunigung (und damit der Reinigungsturm) bleibt beim Orca-Profil. Geprüft mit der Orca-CLI 2.5.3, nicht in der Oberfläche.

> **Stützen:** „Nur kritische Bereiche“ schreibt das Tool als **aus**, weil OrcaSlicer 2.5.3 sonst an schrägen Überhängen keine Stützen erzeugt. Der Schwellenwinkel wird auf Orcas Zählweise (von der Waagerechten) umgerechnet. Prüfe vor dem Druck in der Schichtvorschau, ob die Stützen da sind.

> Die **Schichthöhe** gilt in Orca für die ganze Platte. Empfiehlt das Tool für einzelne Teile eine andere, steht das als Hinweis im Dialog.

---

## 10. Makerworld-Projekte umstellen

Viele Makerworld-3MFs sind für Bambu-Drucker eingestellt. Lädst du so eine Datei, zeigt die Modellkarte „Ursprünglich für: …“. Beim Export:

- **bleiben erhalten:** Geometrie, Lage, Platten, Farbzuweisung und Bemalung des Designers,
- **werden ersetzt:** alle Drucker-, Filament- und Prozesseinstellungen durch dein S1- bzw. U1-Profil mit den berechneten Werten,
- **jede Platte** wird auf die Bettmitte deines Druckers gerückt.

Ist eine Platte größer als dein Bett, erscheint ein Hinweis.

**Farbwechsel nach Höhe (z. B. mehrfarbige Gravur):** Wechselt die Datei ab bestimmten Höhen den Extruder (Orca/Bambu „Farbwechsel pro Schicht“, Typ Werkzeugwechsel), behält das Tool die **Schichthöhen der Datei** (erste Schicht und Schichthöhe, z. B. 0,16 / 0,08 mm) und die **Slots der Datei**: Extruder 1–4 bleiben Slot 1–4, mit den Farben des Designers, solange keine Belegung vom Drucker oder von Hand vorliegt. Die Option „Alle Teile in den gewählten Slot“ ist dann gesperrt, weil sie die Gravurfarben mischen würde. Obere und untere Schichten werden auf die feinere Schichthöhe umgerechnet (gleiche Dicke), der Druck dauert dadurch länger als mit der Tool-Schichthöhe. Grenzen: Erkannt werden nur Werkzeugwechsel (Typ 2); Wechsel per M600/AMS im Einzel-Extruder-Modus (Typ 0) nicht – solche Dateien bekommen wie bisher die Schichthöhe des Tools. Liegt ein Wechsel nicht auf einer Schichtgrenze, warnt das Tool; wie Orca ihn dann behandelt, ist nicht geprüft. Bei mehreren Platten mit widersprüchlichen Farben für denselben Extruder bleibt die Slotfarbe der Vorlage.

---

## 11. 3D-Ansicht

![3D-Ansicht](docs/img/ansicht3d.png)

- Maus: **links ziehen** drehen, **rechts ziehen** verschieben, **Rad** zoomen.
- **Überhangwinkel** (unten): Flächen steiler als dieser Winkel werden rot markiert; grau = liegt auf dem Bett.
- **Überhang | Stabilität** (unten links): schaltet die Einfärbung um. *Stabilität* zeigt grün = stabil, gelb = dünne Wand (unter 4 Linienbreiten der gewählten Düse, bei 0,4 mm ≈ 1,7 mm) oder schlanke Stelle in Z, rot = kritisch (unter 2 Linienbreiten oder sehr schlank in Z – Bruchgefahr zwischen den Schichten). Darunter steht eine Kurzbewertung des Teils. Nur Hinweis: an den Druckeinstellungen ändert sich nichts. Große Teile brauchen beim ersten Einschalten einige Sekunden.
- **Wireframe**, **Achsen**, **Schnitt** (Schnittebene je Achse verschieben), **Messen** (zwei Punkte anklicken).
- **Fläche aufs Bett**, **↻ X**, **↻ Y** – wie in der Modellkarte.
- **Mehrere Teile:** Oben links unter der Modellinfo mit **◀ / ▶** oder der Auswahlliste zwischen den Teilen wechseln – dieselbe Auswahl wie in der Teileliste der Einstellungen.

---

## 12. Grenzen und bekannte Einschränkungen

- Getestet sind die Werte am **Kobra S1** mit PLA High Speed und TPU. Die **U1-Werte** sind übernommen und noch nicht am U1 gegengetestet – vorsichtig beginnen.
- **Schrägnaht, Absatz-Glättung, Stütz-Brim** (Export): Der Export setzt die Orca-Schlüssel `seam_slope_*`, `infill_wall_overlap`, `ensure_vertical_shell_thickness`, `slow_down_layer_time` und `tree_support_brim_width`. Schrägnaht und Absatz-Glättung schaltest du im Hauptformular (Felder „Schrägnaht“ und „Absatz glätten“, je Teil) oder als Vorgabe je Filament im Editor („Naht und Übergänge“) ab; die Schrägnaht ist bei TPU aus und wirkt nicht an scharfen Kanten. Die Absatz-Glättung (nur bei Füllung unter 100 %) ist eine Heuristik: Sie mildert den Absatz durch verschiedene Dichte und Abkühlung, beseitigt ihn nicht sicher. Die Werte sind nicht mit der Orca-CLI und nicht im Druck geprüft – erst an einem Testdruck bestätigen.
- **Je Teil:** Soll ein Teil Schrägnaht, Absatz-Glättung oder Stützen-Haftung nicht bekommen (TPU, Schalter aus, Füllung 100 %), schreibt der Export an dieses Objekt den Wert der Vorlage.
- **Testdruck für Schrägnaht und Absatz-Glättung:** `node tools/make-testkoerper-naht.js` erzeugt in `testdaten/` den Zylinder (`naht-zylinder.stl`), den Würfel (`naht-wuerfel.stl`) und den Pilz (`uebergang-pilz.stl`, Füllung 15 %). Jeden Körper einmal mit und einmal ohne die Option („Schrägnaht“ bzw. „Absatz glätten“ im Formular) drucken und die Naht bzw. die Stelle über dem Block vergleichen.
- **Steile Überhänge** (Feld im Hauptformular, je Teil): Bei „Automatisch“ prüft der Konfigurator Flächen über 60° (von der Senkrechten, bis 80°; ab 100 mm² und 1 % der Oberfläche). Dann ist „Überhang umkehren“ an, bei 0,4er Düse zusätzlich 0,12 mm Schichthöhe (nicht bei „Schneller Druck“ oder Schichthöhen aus der Datei; nie bei TPU und HueForge). Die Schichthöhe gilt in Orca für die ganze Platte: Braucht ein Teil die feine Schicht, bekommen alle Teile 0,12 mm (Deck- und Bodenschichten werden auf gleiche Dicke umgerechnet; Hinweis im Export-Dialog) – nicht, wenn das Hauptteil auf „Schneller Druck“ steht oder ein TPU- oder Mehrfarb-Teil im Projekt ist. Ist das Hauptteil selbst steil, gilt seine Schicht für alle. Teile ohne steilen Überhang, TPU-Teile und Teile mit „Aus“ bekommen die Umkehr als Objekt-Einstellung abgeschaltet. Ein mehrfarbiges Teil bekommt selbst nur die Umkehr, keine feinere Schicht (die Schicht eines steilen Hauptteils gilt trotzdem auch dafür). Der Stützen-Z-Abstand bleibt wie ohne Verfeinerung. Werte der Quelldatei (global oder am Objekt) bleiben stehen, auch solche aus einem eigenen früheren Export – dort hilft nur das Abschalten in Orca; die Änderungsliste im Dialog nennt eine übernommene Umkehr „aus der Datei“. Hat ein Objekt in der Quelldatei einen eigenen Wert, führt die Teiletabelle dafür keine Änderung auf. Grenzen: Dreiecke ganz im untersten Millimeter zählen nicht; Decken waagerechter Bohrungen, Kugeln (ab etwa 32 mm) und liegende Zylinder (bei 50 mm Länge ab etwa 20 mm) zählen mit, mehrere kleine Stellen werden addiert; die Mindestflächen sind gesetzt, nicht gemessen. Gedruckt verglichen ist nur die Umkehr (U1, PLA, 65°, je ein Druck: Unterseite gleichmäßiger, Kante weiter hochgebogen), **0,12 mm noch nicht**. Eine in der Quelldatei eingeschaltete Umkehr bleibt auch bei „Aus“ erhalten.
- **STEP** wird in ein Dreiecksnetz umgewandelt (Näherung); sehr feine gekrümmte Details können gröber ausfallen als in der CAD-Datei. Farben aus STEP und STEP in ZIP-Dateien werden nicht übernommen.
- 3MF-Export nur mit **0,4-mm-Düse** (dafür gibt es die Orca-Vorlagen).
- Bohrlöcher werden nur erkannt, wenn sie rund sind und entlang einer Achse des Teils verlaufen (bis etwa 3° Neigung). Schräge Löcher, Sechskant-Aussparungen für Muttern und Senkungen erscheinen nicht in der Liste.
- Die Überhang-Erkennung ist eine Geometrie-Näherung. Schräge Flächen bis 70°, die ganz im untersten Millimeter liegen (verrundete oder gefaste Unterkanten), zählen für die Stützen-Empfehlung nicht; im Modell bleiben sie eingefärbt. *Grenzen:* Eine 70°-Schräge von 1 mm Höhe kragt bis ca. 2,7 mm aus und wird nicht gemeldet; größere Rundungen (bei Schwelle 45° ab ca. 3,4 mm Radius) zählen weiter teilweise. Der Lage-Vorschlag rechnet genauso. Bei Netzen über 20 000 Dreiecken wählt er die engeren Lagen auf einem vereinfachten Netz aus und rechnet nur die angezeigten am Original nach; eine gute Lage kann dabei übersehen werden. Bei beschädigten Netzen (verdrehte Flächen) kann ein Überhang übersehen werden. Ab 100 mm² Überhang (oder 3 % der Oberfläche, je nachdem, was größer ist) gilt „Stützen nötig“; dieser Wert ist ein Erfahrungswert und nicht an vielen Modellen gemessen, in Einzelfällen kann das Tool zu früh oder zu spät melden. Eine fast waagerechte, freie Decke (über 80°) ab 50 mm² gilt immer als „Stützen nötig“, auch wenn der Überhang insgesamt klein ist; sehr kurze Brücken, die der Drucker noch überbrückt, werden dadurch ebenfalls gemeldet. Im Zweifel die Slicer-Vorschau prüfen.
- Die **Stabilitäts-Analyse** ist eine Heuristik (Wandstärke und Schlankheit in Z), keine Festigkeitsrechnung – Bestätigung bringt nur ein Testdruck. Bekannte Lücken:
  - Steht ein Teilstück im Loch eines anderen (z. B. Stift in einem Rohr), kann die Höhe des Materials darüber zu hoch geschätzt werden; die Stelle wirkt dann schwächer, als sie ist.
  - Sehr dünne waagerechte Strukturen (dünner als 0,2 mm, bei hohen Teilen etwas mehr) werden bei der Prüfung in Z übersehen. Als dünne Wand werden sie trotzdem markiert.

---

## 13. Probleme lösen

| Problem | Lösung |
|---|---|
| Fehlermeldung beim Laden nach einem Update, z. B. „… is not defined“ | Der Browser hat alte Dateien gespeichert. Einmal **Strg + F5** drücken. |
| „Drucker antwortet nicht“ | IP prüfen (Profile → Drucker-Verbindung → Testen), Drucker eingeschaltet und im selben Netz? Das Tool muss über `Konfigurator starten.cmd` (macOS: `Konfigurator starten.command`, Linux: `konfigurator-starten.sh`) laufen. Der Kobra S1 antwortet manchmal langsam – **Vom Drucker laden** erneut klicken. |
| „Python wurde nicht gefunden“ | Python installieren (beim Setup „Add python.exe to PATH“ anhaken) oder `index.html` direkt öffnen. |
| Menüpunkt „3MF für OrcaSlicer“ ist grau | Zuerst ein Modell laden und die 0,4-mm-Düse wählen. |
| Werte in Orca weichen ab | Die 3MF über **Datei → Projekt öffnen** laden (nicht als Modell importieren – dann übernimmt Orca nur die Geometrie). |
| Eigene Filamentwerte sind weg | Werte hängen am Browser und an der Startart (Doppelklick vs. `Konfigurator starten.cmd`). Über **Profile exportieren/importieren** übertragen. |

---

*Druck-Konfigurator · Lizenz: CC BY-NC 4.0 (nur nicht-kommerziell) · Änderungen siehe [CHANGELOG.md](CHANGELOG.md)*
