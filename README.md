# Einrichtungsplaner

Ein Zimmer planen, Wandfarben bei Tageslicht und Lampenlicht ansehen und Möbel stellen, **bevor gestrichen und geschleppt wird**.

Kostenlos und Open Source. Kein Konto, keine Installation, kein Tracking: Alles läuft im Browser.

![Foto-Modus: Nachmittagssonne auf einer zweifarbigen Wand](docs/foto.jpg)

![3D-Ansicht des Beispielzimmers](docs/3d.jpg)

*(English summary below.)*

## Benutzen

- **Online:** <https://enkidutechno.github.io/einrichtungsplaner/>
- **Offline:** Repository herunterladen (Code › Download ZIP), entpacken, `index.html` doppelklicken. Alles funktioniert ohne Internet.

Zum Ausprobieren: **Datei › Projekt öffnen** und [`docs/beispiel.einrichtung.json`](docs/beispiel.einrichtung.json) wählen.

## Was es kann

**Raum.** Rechteck, L-Form, Pultdach, Dachgeschoss oder eigener Umriss. Ecken im Grundriss ziehen oder Wandlängen eintippen, Dachschrägen, Raumhöhe und Boden. Fenster (auch in tiefen, schrägen Nischen), Erker, Dachfenster in der Schräge, Oberlichter, Türen, Durchgänge und Nischen. Räume aus dem [Room Acoustics Planner](https://github.com/EnkiduTechno/room-acoustics-planner) lassen sich übernehmen.

**Wandfarben.** Jede Wand, die Decke, Laibungen und Möbel bekommen ihre eigene Farbe, per Klick oder mit dem Pinsel in der 3D-Ansicht. Die Ansicht **Wand gestalten** zeigt eine Wand frontal und kann mehrere Farben pro Wand: halbe Höhe, Sockel, Diagonale (45° oder jeder andere Winkel), Farbfeld hinter einem Möbel, Rundbogen, Kreis, Streifen, Rahmen um Fenster und Türen, Farbverlauf, Bänder an der Deckenkante. Eigene Kombinationen lassen sich als Vorlage speichern. Dazu kommen eine Mengenberechnung (Fläche, Anstriche, Liter, Kreppband) mit Einkaufsliste und eine Musterkarte, die eine Farbe unter verschiedenem Licht nebeneinander zeigt.

**Licht.** Sonnenstand nach Ort, Datum und Uhrzeit, Ausrichtung des Raums, Wetter (Sonne, wolkig, bedeckt) und wie viel Licht das Glas durchlässt. Lampen mit Lumen, Lichtfarbe in Kelvin oder LED-Farbe, ein- und ausschaltbar und frei platzierbar. Lichtszenen merken sich, welche Lampen wie leuchten („Abends gemütlich“, „Arbeiten“).
- **Wie das Auge / Wie ein Foto:** Das Auge gewöhnt sich an die Lichtfarbe, eine weiße Wand wirkt unter einer Glühbirne warm, aber nicht orange. „Wie ein Foto“ zeigt den Farbstich ohne diese Gewöhnung.
- **Lichtkarte:** im Grundriss, wohin die Sonne gerade fällt oder wie viele Sonnenstunden ein Platz am gewählten Tag bekommt.
- **Foto:** eine genaue Lichtberechnung (Path Tracing) mit indirektem Licht, aus der Innenansicht. Dauert auf einem Laptop etwa eine halbe Minute.

**Möbel.** IKEA PAX (Breiten 50, 75 und 100 cm, Tiefen 35 und 58 cm, Höhen 201 und 236 cm, Dreh- oder Schiebetüren, Fronten, Böden, Kleiderstangen, Schubladen, Körbe), ALEX 132×58, KALLAX, BILLY, MALM, HEMNES, LACK und MOSSLANDA, Betten 90, 140 und 160 cm mit Matratze, Sofas, Tische, Stühle, Teppiche, Vorhänge, Kissen, Spiegel, Heizkörper und beliebige Blöcke. Bilder in jeder Größe, auch mit eigenem Foto, und eine Galeriewand, die die Bilder einer Wand ordentlich anordnet. Pflanzen mit ihrem Lichtbedarf: Der Planer sagt, ob der Platz hell genug ist.

**Prüfen.** Platz vor Schränken, Schubladen und Schreibtisch, Türen, die gegen Möbel schlagen, Möbel unter der Dachschräge und ob sich ein PAX bei der Raumhöhe überhaupt aufrichten lässt.

**Varianten und Ansichten.** Ideen als Varianten speichern und mit einem Vorher/Nachher-Schieber unter demselben Licht vergleichen. Auf Augenhöhe durch den Raum gehen (ziehen schaut, Pfeiltasten oder WASD gehen) und Blickwinkel speichern.

### Tasten

`R` drehen · Pfeiltasten schieben (Shift ×10) · `Entf` löschen · `⌘/Strg D` duplizieren · `L` sperren · `⌘/Strg Z` rückgängig · `Esc` Malen beenden

## Speichern und teilen

- Alles wird automatisch im Browser gespeichert.
- **Datei › Projekt speichern** lädt eine `.einrichtung.json` herunter. Öffnen mit **Datei › Projekt öffnen** oder per Drag-and-drop auf die Seite.
- **Datei › Link zum Teilen kopieren** packt den Raum komprimiert in den Link (hinter das `#`, das nie an einen Server geht). Eigene Fotos in Bildern bleiben dabei weg.
- **Datei › Grundriss als Bild speichern** speichert ein PNG.

## Eigene Farbpaletten

Der Planer bringt nur eine allgemeine Grundpalette mit. Farbkarten lassen sich als Datei importieren (Farben-Tab › Palette importieren); sie bleiben nur in deinem Browser.

JSON:

```json
{ "name": "Meine Farben", "colors": [ { "name": "Salbei", "hex": "#9ca88c", "code": "S-12", "group": "Grüntöne" } ] }
```

oder CSV/TSV mit einer Spalte für den Namen und einer für den Hex-Wert (Komma, Semikolon oder Tab, Kopfzeile optional):

```
Name;Hex
Salbei;#9ca88c
```

## Wie genau ist das?

Licht und Farben sind physikalisch angenähert: Sonnenstand (NOAA), Himmelslicht je nach Himmelsrichtung und Wetter, Lampen in Lumen und Kelvin, Licht, das die Wände zurückwerfen, und die Gewöhnung des Auges an die Lichtfarbe (CAT16).

- **Gut für:** Farben gegeneinander abwägen, sehen, wie eine Wand morgens und abends wirkt, Möbel stellen, Platz prüfen.
- **Grenzen:** Ein Bildschirm ist keine Wand. Helligkeit und Einstellung des Bildschirms verändern, wie eine Farbe wirkt. Farbwerte aus Hex-Codes sind Näherungen der echten Farbe. Die Lichtkarte berücksichtigt keine Schatten von Möbeln und Fensterlaibungen.
- **Foto-Modus:** rechnet bis zu vier Lichtreflexionen und glättet das Rauschen mit einem kantenerhaltenden Filter. Lampen, die neben hellem Tageslicht weniger als 3 % beitragen, bleiben im Foto weg.
- **Möbelmaße:** aus öffentlichen Produktseiten, Stand November 2026; Einträge mit „Maße ca.“ sind ungefähr. Vor dem Kauf nachmessen.

Die Auswahl damit eingrenzen und mit einer Probedose an der echten Wand entscheiden.

## Datenschutz

Keine Analyse, keine Cookies, kein Konto, keine Uploads. Der Raum bleibt im Speicher deines Browsers und in den Dateien, die du speicherst. Die Seite lädt nichts von fremden Servern. (Wer sie selbst hostet: Der Webhoster sieht übliche Zugriffsprotokolle.)

## Nicht verbunden mit IKEA oder Farbherstellern

Produktnamen beschreiben nur Größe und Form der nachgebauten Möbel. Der Planer ist kein Produkt von IKEA oder einem Farbhersteller und wird von ihnen weder unterstützt noch geprüft.

## Entwicklung

Reines HTML, CSS und JavaScript, kein Build-Schritt, nichts zu installieren.

| Datei | Aufgabe |
|---|---|
| `js/geom.js`, `js/design.js` | Grundriss, Schrägen, Öffnungen, Wandgestaltung |
| `js/sun.js`, `js/lightmodel.js`, `js/lightmap.js`, `js/color.js`, `js/spectral.js` | Sonne, Licht, Farbe und Augengewöhnung |
| `js/catalog.js`, `js/pax.js`, `js/furniture3d.js` | Möbel, PAX-Regeln, 3D-Modelle |
| `js/project.js`, `js/palettes.js`, `js/variants.js` | Projektformat, Prüfung fremder Dateien, Teilen, Paletten, Varianten |
| `js/scene3d.js`, `js/view3d.js`, `js/denoise.js` | 3D-Szene, Darstellung, Foto-Modus |
| `js/app.js`, `js/plan.js`, `js/panels.js`, `js/colors.js`, `js/lightbar.js`, `js/wallview.js`, `js/compare.js` | Oberfläche |

Tests mit Node 20 oder neuer:

```bash
node --test tests/*.test.js
```

Lokal starten (optional, `index.html` direkt öffnen geht auch):

```bash
python3 -m http.server 8000
```

Mitgeliefert in `vendor/`: [three.js](https://threejs.org) r170 und [three-gpu-pathtracer](https://github.com/gkjohnson/three-gpu-pathtracer) 0.0.23 mit [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) 0.8.3, alle unter MIT-Lizenz (siehe `vendor/*-LICENSE.txt`).

## In English

A free, open-source room planner that runs entirely in the browser (German interface). Shape a room with sloped ceilings and deep window recesses, paint each wall, including two-tone walls, diagonals, stripes and arches, and see the colours under real daylight (sun position by place, date and time, weather) and lamps (lumens, colour temperature, LED colours), with or without the eye's adaptation to the light colour. Place IKEA furniture (configurable PAX wardrobes, ALEX, KALLAX and more), beds with mattresses, pictures in any size, plants that tell you whether a spot is bright enough, and lamps. Compare saved variants side by side, walk through the room at eye height, and render a path-traced photo. No accounts, no tracking, no uploads. Not affiliated with IKEA or any paint maker.

## Lizenz

[MIT](LICENSE): benutzen, verändern, weitergeben.
