# JZo Entertainment – Projektkontext

Diese Datei ist das Gedächtnis für dieses Projekt. Jede Claude-Sitzung,
die in diesem Repository arbeitet, liest sie automatisch. Wenn Jan
zurückkommt und sagt "wie war das nochmal mit..." – hier steht's.

## Wer & was

**Kunde:** Jan Zoller, Eschenbach. Nebenberufliche Selbstständigkeit im
Bereich Foto/Video (siehe `data/contact.json` für Kontaktdaten).
**Projekt:** Website für "JZo Entertainment" (Schreibweise: **JZo**,
kleines o – nicht JZO), gebaut aus den Inhalten eines Firmenflyers.
**Ton mit dem Kunden:** Jan ist technisch wenig versiert (kein
Programmierhintergrund, braucht sehr konkrete Schritt-für-Schritt-
Anleitungen, idealerweise mit Bildern/Screenshots). Immer einfache
Sprache, keine Fachbegriffe ohne Erklärung. Er nimmt das Projekt sehr
ernst ("professionelles Business, kein Spaß-Projekt") – Zuverlässigkeit
und "es muss einfach funktionieren" sind ihm wichtiger als Tempo.

## Live-Adressen

- **Öffentlicher Website-Link (zum Teilen, z. B. Instagram-Bio):**
  https://eschenbach1234567-hub.github.io/JZoEntertainment-/
- **Admin-Bereich (Redaktionssystem, Decap CMS):**
  https://jzoenterteinmentweb.netlify.app/admin/
  (Login: Jans eigene E-Mail + selbst gesetztes Passwort, verwaltet
  über Netlify Identity – nicht Jans Netlify.com-Account-Passwort!)
- **GitHub-Repository:**
  https://github.com/eschenbach1234567-hub/JZoEntertainment-
  (Branch: **main** – Default-Branch wurde einmal versehentlich auf
  einen fremden Branch gestellt, das ist inzwischen korrigiert)

## Was gebaut wurde (chronologisch, grob)

1. Statische Mehrseiten-Website (Home, Über mich, Dienstleistungen,
   Events, Blog, Kontakt, Impressum, Datenschutz) aus Flyer-Inhalten.
2. Impressum + Datenschutzerklärung, so DSGVO/DDG-konform wie ohne
   Steuerdaten möglich (siehe "Offene Punkte" unten).
3. Logo: **Original-Datei vom Kunden verwendet** (nicht von Claude neu
   gestaltet – ein früherer Rekonstruktionsversuch wurde vom Kunden
   ausdrücklich abgelehnt, "eins zu eins" war die Vorgabe). Datei liegt
   unter `assets/img/logo.png` (Original) und
   `assets/img/logo-transparent.png` (freigestellt, wird auf der
   Website verwendet, damit kein schwarzer Kasten sichtbar ist).
4. GitHub Pages als Hosting eingerichtet.
5. Preise ergänzt (`data/prices.json`): 75 €/Std. + 0,40 €/km Anfahrt,
   VHS/Digital8-Digitalisierung je 10–15 € pro Kassette.
6. Kontaktdaten zentralisiert (`data/contact.json`) statt in jeder
   Seite einzeln hardcodiert.
7. Admin-Bereich mit Decap CMS (`admin/`) + Netlify (Identity + Git
   Gateway) eingerichtet, damit Jan Preise/Kontakt/Blog/Termine über
   Formulare pflegen kann, ohne Code zu sehen. Dafür wurden
   `data/*.js` zu `data/*.json` umgebaut (Decap braucht strukturierte
   Dateien) und `assets/js/main.js` lädt sie per `fetch()`.
8. PDF-Handbuch für Jan erstellt (Schritt-für-Schritt, mit Screenshots)
   – wurde ihm direkt als Datei geschickt, liegt nicht im Repo.
9. Instagram-Post-Grafik im Website-Design erstellt (Claude-Design-
   Canvas-Artifact, nicht im Repo).
10. PWA/"Zum Home-Bildschirm hinzufügen" eingerichtet (Manifest,
    Apple-Touch-Icons, Meta-Tags auf allen 8 Seiten) – von Jan auf
    iPhone (Safari) und Mac (Dock) erfolgreich getestet. Bebilderte
    PDF-Anleitung dafür an Jan geschickt, nicht im Repo.
11. Bild-Feld für Blogbeiträge im Admin-Bereich ergänzt (`admin/config.yml`,
    Collection "blog") – Jan kann jetzt beim Schreiben eines Blogposts
    optional ein Bild hochladen, das oben in der Beitragskarte erscheint.
12. Dienstleistungen ins CMS geholt: waren bisher fest im HTML (Home-Teaser
    UND Dienstleistungen-Seite je eigene Kopie). Jetzt zentral in
    `data/services.json` (Titel, Beschreibung, Symbol aus fester Auswahl,
    optionaler Preis-Hinweis), neue CMS-Collection "Dienstleistungen" –
    Jan kann Leistungen bearbeiten, neue hinzufügen, welche löschen.
    Home und Dienstleistungen-Seite zeigen dieselben Einträge (ein
    Bearbeiten wirkt sich auf beide Seiten aus). Die eigentliche
    Preistabelle (`data/prices.json`, Collection "Preise") ist davon
    unabhängig geblieben – der optionale Preis-Hinweis auf der
    Leistungskarte muss bei Preisänderungen von Jan separat mit-
    aktualisiert werden (bewusst so gebaut, kein automatischer Abgleich).
13. Restliche Seitentexte ebenfalls ins CMS geholt (Jan wollte "alles"
    bearbeiten können): neue Collection "Seiteninhalte" mit Home
    (`data/home.json`), Über mich (`data/ueber-mich.json`), Kontakt-Seite
    (`data/kontakt-seite.json`), Impressum (`data/impressum.json`) und
    Datenschutz (`data/datenschutz.json`). Dienstleistungen-/Events-/
    Blog-Seitenüberschriften wurden direkt in die jeweils bestehende
    Collection mit-integriert. Impressum/Datenschutz nutzen ein
    Markdown-Rich-Text-Feld (Decap zeigt Jan dafür einen Word-ähnlichen
    Editor mit Fett/Kursiv/Überschrift/Liste-Knöpfen, kein rohes
    Markdown zu tippen); gerendert wird per marked.js von cdnjs
    (`impressum.html`/`datenschutz.html` laden das Skript), mit
    eingebautem Klartext-Fallback in `main.js`, falls das Skript mal
    nicht lädt. Damit kann Jan jetzt z. B. auch selbst eine USt-ID
    im Impressum ergänzen, falls zutreffend.
    NICHT ins CMS übernommen (bewusst, gilt als Seitenstruktur/UI, nicht
    als Inhalt): Navigationspunkte, Fußzeile/Copyright, Knopf-Beschriftungen
    außer dem E-Mail-Knopf auf der Kontaktseite. Falls Jan auch das ändern
    will: einfach ansprechen, ist mit dem gleichen Muster machbar.
    WICHTIG für künftige IDs: main.js läuft unverändert auf jeder Seite
    und lädt dabei ALLE data/*.json-Dateien, nicht nur die zur aktuellen
    Seite passenden. Darum müssen alle `id`-Attribute, die per JS befüllt
    werden, seitenübergreifend eindeutig sein (z. B. "dienst-heading" statt
    generisch "page-heading") – sonst überschreiben sich gleichnamige
    Felder verschiedener Seiten gegenseitig, je nachdem welcher fetch
    zuerst fertig ist (ist beim Bau dieses Punkts passiert, gefixt).

14. **JZo Jam Studio** (`app/`) – Jans persönliche Musik-App (er spielt
    Gitarre), Link: https://eschenbach1234567-hub.github.io/JZoEntertainment-/app/
    Eigenständige PWA (eigenes Manifest/Icon/Service-Worker, nicht auf der
    Website verlinkt, `noindex`). Kein App Store, keine Server-Kosten – alles
    läuft im iPhone-Browser. Funktionen: Aufnahme per Mikrofon (wird SOFORT
    automatisch gespeichert, damit keine Idee verloren geht – das war Jans
    Kernproblem), Analyse von Tonart + Modus (alle 7 Kirchentonarten),
    Tempo/BPM, Taktart (Vermutung 3/4 vs 4/4), Akkordfolge und Einzeltönen
    (Melodie als Tab); Live-"Jam"-Modus (hört Jamtrack mit, zeigt Tonart
    laufend + Verlauf); Skalen als Griffbrett + Tabulatur in Lagen (3 bzw.
    2 Töne pro Saite); leitereigene Akkorde mit Griffbildern, Progressions-
    Vorschläge, eigene Progression bauen/abspielen (Karplus-Strong-
    Gitarrensound); Ideen-Bibliothek in IndexedDB (nur auf dem Gerät!) mit
    Teilen/Export als WAV + Text. Einstellung Notennamen B/H.
    Code: `app/js/theory.js` (Musiktheorie), `app/js/dsp.js` (Analyse,
    reines JS, läuft im Web Worker), `app/js/app.js` (Oberfläche),
    `app/js/storage.js`. Erkennung ist heuristisch (Chroma + Vorlagen;
    Grundton über Bass + Startakkord) – mit synthetischen Gitarren-
    Aufnahmen getestet, mit echtem Instrument noch nicht. Bei Änderungen
    an App-Dateien `CACHE`-Version in `app/sw.js` hochzählen.
    Erweiterung (v1.1): 30 Gitarrenstimmungen (`TUNINGS` in theory.js:
    Standard E/Eb/D/C#/C/B, 7-Saiter Standard/Drop A/A-Standard, Drop D/C#/
    C/B, Double Drop D, Open D/E/G/A/C/F/B, Open Dm/Em/Gm/Am/Cm, DADGAD,
    Open Csus2, Open C6, Open G6) – Auswahl gilt global (Skalen, Akkorde,
    Tonarten, Einstellungen); Aufnahmen merken sich ihre Stimmung für den
    Melodie-Tab. Standard-artige Stimmungen nutzen bekannte Griffe
    (verschoben, 7. Saite stumm), alle anderen einen automatischen
    Griff-Finder (`searchVoicing`). Neuer Reiter "Tonarten": Übersicht
    aller 12 Grundtöne × alle Modi/Skalen, Antippen → komplettes Blatt
    (Griffbrett, alle Lagen als Tab, Drei-/Vierklänge mit Griffbildern,
    Progressionen) inkl. "Als PDF / Drucken" (Print-CSS) und Text-Teilen.

15. **JZo Video AI** (`video/`) – Jans Videoschnitt-App ("Yotso" in seiner
    Nachricht = Diktierfehler für "JZo"), Link:
    https://eschenbach1234567-hub.github.io/JZoEntertainment-/video/
    Eigenständige PWA wie die Jam-App (eigenes Manifest/Icon/SW, `noindex`,
    nicht auf der Website verlinkt), helles Design, läuft auf iPhone und Mac
    (Safari → „Zum Dock hinzufügen“). Alles lokal im Browser, Medien +
    Projekte in IndexedDB (`jzo-video`). Reiter: Medien, Schnitt (Timeline
    mit Abspielkopf in der Mitte, Spuren T/V1/A1, Trimmen per Griffe,
    Teilen, Tempo, Undo/Redo), Farbe (DaVinci-artig: bis 6 serielle Nodes
    hinzufügen/auswählen/löschen/aus, Lift/Gamma/Gain/Offset-Räder,
    Grundkorrektur, Looks, Grade kopieren/auf alle, Waveform), Effekte
    (Glitch/Looks/Zooms per WebGL-Shader, 20 Übergänge, Partikel wie Feuer/
    Feuer in der Hand/Blitze/Schnee, Emoji-Sticker, Texte; Kacheln antippen
    oder auf Clip/ins Bild ziehen), KI, Export (Echtzeit-Aufnahme per
    MediaRecorder, mp4 in Safari, dann Teilen/Sichern).
    KI ehrlich gesagt: der „KI-Assistent“ ist ein regelbasierter deutscher
    Befehls-Interpreter auf dem Gerät (`video/js/ai.js`), keine echte LLM.
    Higgsfield/Kling 4.0/Seedance 2.5 sind NICHT per API verbunden (bräuchte
    Server/Proxy + API-Schlüssel + Kosten) – stattdessen Übergabe-Ablauf:
    Clip sichern → Prompt kopieren & Anbieter-Website öffnen → Ergebnis
    zurück importieren (ersetzt markierten Clip). „Feuer in der Hand“ lokal
    = Partikel-Effekt mit Keyframes (Jan zieht ihn an mehreren Stellen auf
    die Hand), keine automatische Handverfolgung.
    Erweiterbar über Admin: CMS-Collection „Video-App“ →
    `video/data/library.json` (Effekt-Pakete aus eingebauten Effekten,
    eigene Übergänge, Farb-Looks, Sticker-Bilder in
    `assets/img/video-sticker/`, KI-Modell-Liste, KI-Prompt-Vorlagen).
    Komplett neue Effekt-*Arten* brauchen Code (`video/js/library.js` +
    Shader in `render.js`). Bei Änderungen `CACHE` in `video/sw.js`
    hochzählen. Code: `library.js`, `render.js` (WebGL 2 Pässe + 2D-
    Overlays/Partikel), `store.js`, `ai.js`, `app.js`.
    Mögliche nächste Schritte: echte API-Anbindung Higgsfield/Kling über
    kleinen Server (Netlify Function), echte Handverfolgung (MediaPipe).
    Update v2 (Jan: „Bedienung wie DaVinci Resolve, nicht Premiere“):
    Seiten heißen wie in Resolve (Media/Edit/Effects/Color/Fairlight/Deliver
    + KI). Ab 980 px Breite (Mac) Resolve-Layout: links Effects Library/
    Media Pool/LUTs, Mitte Viewer, rechts Inspector, unten Timeline mit
    wanderndem Playhead, Timecode HH:MM:SS:FF, Spurköpfen (Auge/Ton),
    Werkzeugleiste (A Auswahl, B Klinge, N Einrasten, Marker). Color-Seite:
    Nodes+Parade rechts, LUTs links, Räder+Regler unten. Handy behält mittige
    Abspiellinie (Wischen = spulen). Resolve-Tastenkürzel in `onKey` (app.js),
    Übersicht per ⌨️-Knopf (`KEYS`): J/K/L, I/O, M, ⌘B, ⌘T/⇧T, ⌥V, D, R, X,
    ⇧2–⇧8 Seiten, ⌥S Node, ⌘D Node aus, ⇧D Bypass usw. ⌘T wird in normalem
    Safari-Tab von Safari abgefangen → ⇧T als Alternative.
    Formate: iPhone HEVC/.mov, MP4, M4V, QuickTime, HEIC (HEIC/HEVC nur in
    Safari lesbar); erstes Video setzt Projektformat (Hochkant → 9:16).
    Bibliothek: 77 Clip-Effekte (57 Shader in 7 Resolve-artigen Kategorien
    + 20 Bewegungen), 38 Übergänge, 29 Partikel, 88 Sticker, 12 Titelstile,
    7 Generatoren, 28 Looks, 20 Pakete, 26 KI-Vorlagen, Suche. Shader-
    Effektplätze werden automatisch vergeben (4 pro vec4, wegen iPhone-
    Uniform-Limit 64 – bei neuen Shader-Effekten Limit im Blick behalten).
    Design hell (Standard) oder dunkel wie Resolve (⚙️).

16. **JZo Entertainment M1993** (kurz „M1993“ unter dem Home-Symbol; früher „JZo M“, auf Jans Wunsch umbenannt – „Jutsu Entertainment“ in seiner Nachricht = Diktierfehler für JZo; Ordner bleibt `kamera/`) – Jans Messsucher-Kamera-App im Stil Leica M10/M11
    (Jan ist großer Fan der Leica-Looks), Link:
    https://eschenbach1234567-hub.github.io/JZoEntertainment-/kamera/
    Eigenständige PWA wie Jam/Video (eigenes Manifest/Icon/SW, `noindex`, nicht
    verlinkt), dunkles Kameragehäuse-Design. MARKE: Name „Leica“, roter Punkt und
    Original-Look-Namen bewusst NICHT verwendet (Markenrecht) – Looks sind eigene
    Nachbauten mit eigenen Namen (Standard, Lebendig, Natürlich, Chrom, Chrom
    Kontrast, Klassik, Zeitgeist, Kino, S/W Natur, S/W Kontrast, Selen, Sepia,
    Blau, Film 400) in `kamera/js/looks.js`. Mit Jan vorab geklärt (er war
    einverstanden): nur JPEG (kein RAW/DNG), ~12 MP aus dem Kamerastream reichen,
    Zeit/ISO nur simuliert (Safari erlaubt keine echte Belichtungssteuerung) –
    Zeit A + ISO x = nur mehr Rauschen, beides manuell = Helligkeit relativ zu
    ISO 200 · 1/125 s. Funktionen: Wählräder (Look/Zeit/ISO/EV/WB/Leuchtrahmen
    28–135 mm/Format 3:2 usw.), Leuchtrahmen anzeigen ODER zuschneiden, Linsen-
    wahl (0,5×/1×/Tele/Selfie über enumerateDevices-Labels; Brennweiten im Menü
    einstellbar), Fokus-Peaking, Histogramm, Gitter, Wasserwaage + automatische
    Hoch/Quer-Drehung (deviceorientation, iOS fragt beim „Einschalten“),
    Selbstauslöser 2/12 s, Auslösegeräusch (WebAudio), L/M/S-Auflösung.
    Fotos SOFORT in IndexedDB (`jzo-kamera`) – je Foto Original OHNE Look +
    fertiges JPEG (mit EXIF-Datum) → „Entwickeln“ = Look nachträglich ändern,
    Drehen, Vorher (gedrückt halten). Import aus Fotos-App (HEIC in Safari).
    Teilen/Sichern einzeln oder mehrere (Share-Sheet → „Bild sichern“).
    **KI-Auflösung** (Jans Wunsch „AI Resolution“): ESRGAN/RDN-Modelle von
    UpscalerJS (MIT, `kamera/models/`, slim x2/x4 + medium x2) mit TensorFlow.js
    4.22 (`kamera/vendor/tf.min.js`), beides SELBST gehostet (CDNs waren hier
    gesperrt, und so geht's offline) – läuft auf dem Gerät per WebGL, kein
    Server. Weil iPhone-Canvas max ~16,7 MP: Original → KI in Kacheln (128 px +
    14 px Rand) → Streifen mit Look per WebGL entwickeln → eigener streamender
    JPEG-Encoder (`js/jpeg.js`, aus jpeg-js/Adobe-BSD angepasst, 4:2:0) → so
    gehen bis 64 MP (Obergrenze im Menü, Standard 48). Ergebnis als `big` am
    Foto. Getestet nur in Chromium mit Software-WebGL + Fake-Kamera; auf echtem
    iPhone noch nicht (Tempo dort unbekannt, geschätzt 1–10 Min.).
    Code: `looks.js`, `gl.js` (Shader, ein Durchgang), `jpeg.js` (+EXIF),
    `ai.js`, `store.js`, `app.js`. Bei Änderungen `CACHE` in `kamera/sw.js`
    hochzählen (KI-Dateien haben eigenen Cache `AI_CACHE`).

17. **JZo World** (`game/`) – Jans Open-World-Spiel ("wie GTA, aber freies
    Fahren/Fliegen, kaum Missionen"), Link:
    https://eschenbach1234567-hub.github.io/JZoEntertainment-/game/
    Eigenständige PWA wie Jam-/Video-App (eigenes Manifest/Icon/SW, `noindex`,
    nicht verlinkt). WICHTIG rechtlich: GTA-Städte/Namen (Vice City, Liberty
    City, San Andreas …) dürfen NICHT nachgebaut werden – Jan wurde das erklärt,
    stattdessen 4 eigene Welten im gleichen Stil: Neon Bay (80er/Miami-Gefühl),
    Steel Harbor (Wolkenkratzer-Insel/NY-Gefühl, Hängebrücken), Sierra Sol
    (Küste+Wüste+Berge/Kalifornien, Militärbasis), Alpenhorn (Alpental mit
    Fliegerhorst). Autos haben erfundene Namen (Vortex Furia, Bolide W16,
    Mammut H1 Militär = Humvee-Stil usw.), Flugzeuge heißen nach Typ (F-14,
    F/A-18, F-16, C-130, MiG-21; zivil umbenannt: "Privatflieger 182",
    "Business-Jet CX", "Langstrecken-Jet G-V"). Jans Spielfigur ist aus seinem
    Foto nachgebaut (dunkle kurze Haare, eckige Brille, Schnurrbart+Kinnbart,
    grauer Zip-Hoodie mit weißen Kordeln) – stilisiert 3D, Foto nur als
    Profilbild im HUD (`game/img/jan-avatar.jpg`, auch App-Icon).
    Technik: Three.js r170 lokal in `game/js/vendor/` (kein CDN), Import-Map.
    `world.js` (Gelände-Raster = zugleich Kollision, Städte prozedural,
    Gebäude als InstancedMesh mit Fenster-Shader, Flughäfen, Brücken, Bäume,
    Verkehr), `vehicles.js` (Fahrzeugliste + Auto-/Flugphysik), `models.js`
    (Figur/Autos/Flugzeuge aus Grundformen), `env.js` (Himmel, Tageszeit,
    Wasser-Shader), `fx.js` (Partikel, Spuren, synthetischer Ton), `input.js`
    (frei belegbare Tasten, 2 Plätze je Aktion, Touch, Gamecontroller),
    `main.js` (Menüs/Kamera/HUD). Grafikstufen Ultra/Hoch/Mittel/Niedrig
    (Auto: Mac=Hoch, iPhone=Mittel). Fahrzeuge kann man in jede Stadt
    mitnehmen ("Stadt wechseln" → Flugzeug startet im Landeanflug).
    Ehrlich kommuniziert: Grafik ist gut für Browser, aber nicht GTA-5/6-Niveau.
    Bei Änderungen `CACHE` in `game/sw.js` hochzählen.

18. **J.A.R.V.I.S.** (`jarvis/`) – Jans Sprachassistent im Iron-Man-Stil, Link:
    https://eschenbach1234567-hub.github.io/JZoEntertainment-/jarvis/
    Eigenständige PWA wie die anderen Apps (eigenes Manifest/Icon/SW, `noindex`,
    nicht verlinkt), blaues Arc-Reaktor-HUD, Boot-Sequenz, siezt Jan mit „Sir“
    (Anrede einstellbar). Namen/Logos von Marvel NICHT verwendet, nur der Stil.
    Zwei Modi: **lokal** (ohne Schlüssel; fester deutscher Befehls-Versteher in
    `brain.js` → Uhrzeit, Wetter über Open-Meteo, Timer/Erinnerungen, Notizen,
    Gedächtnis, Rechnen, Wikipedia, Apps öffnen) und **KI** (Claude Messages API
    direkt aus dem Browser mit Jans EIGENEM API-Schlüssel, nur im localStorage;
    Header `anthropic-dangerous-direct-browser-access`, Version 2026-10-21,
    Streaming + eigene Werkzeuge mit `eager_input_streaming` + Websuche,
    `fallbacks: "default"`; Modell wählbar Opus 5.6 Standard/Sonnet 5.6/Haiku 5.5).
    Gesprächsverlauf wird nur angehängt (nie umgeschrieben, wegen Thinking-Blöcken),
    nach 60 Nachrichten/6 h neues Gespräch.
    Stimme: Gerätestimme (Sätze werden für flüssiges Sprechen gebündelt) oder
    Premium ElevenLabs (eigener Schlüssel, Stimme „Daniel“ Standard). Jan wollte
    ausdrücklich eine flüssige, nicht abgehackte Stimme.
    Selbstständigkeit: Modus „Kontrolle“ (Werkzeug `confirm_action` → Freigabe-
    Fenster, Ja/Nein per Tipp oder Stimme) oder „Selbstständig“. Konnektoren =
    Remote-MCP-Server (URL + Token) über den MCP-Connector der API
    (Beta `mcp-client-2025-11-20`). Jans claude.ai-Konnektoren (Higgsfield usw.)
    lassen sich NICHT per API-Schlüssel nutzen → Werkzeug `handoff_to_claude`
    öffnet die Claude-App mit fertiger Aufgabe. Higgsfield direkt: nur, wenn der
    Anbieter eine MCP-Adresse mit Token/API-Schlüssel anbietet (nicht geprüft).
    Spracherkennung per Web Speech API (iPhone im Home-Bildschirm-Modus evtl.
    eingeschränkt → Diktier-Taste der Tastatur). Timer klingeln nur bei offener App.
    Code: `store.js`, `speech.js`, `hud.js`, `skills.js`, `brain.js`, `app.js`.
    Getestet mit simuliertem Claude-Stream; mit echtem Schlüssel/iPhone noch nicht.
    Bei Änderungen `CACHE` in `jarvis/sw.js` hochzählen.
    Update v1.1 (Jan: „zu einseitig“, „Stimme abgehackt/zu Standard“):
    Gesprächsmodus-Knopf (nach jeder Antwort automatisch wieder zuhören, endet
    nach 2× Stille oder „danke, das war's“), Reaktor antippen während er spricht
    = unterbrechen + sofort zuhören, System-Prompt auf echtes Gespräch mit
    Rückfrage getrimmt. Gerätestimme spricht jetzt die ganze Antwort in EINEM
    Stück (keine Satz-Pausen mehr). ElevenLabs: erster Satz sofort, Rest wird
    während der Wiedergabe vorgeladen (lückenlos, `previous_text` für Betonung);
    ElevenLabs ist in den Einstellungen jetzt als erste/empfohlene Option mit
    Anleitung. Getestet mit simulierten APIs, nicht auf echtem iPhone.
    Update v1.2 (Jan: „nahtlos wie im Claude-Voice-Mode, ohne Knopfdrücken“):
    `js/voice.js` = freier Sprachmodus: Mikrofon bleibt offen (getUserMedia mit
    Echo-Unterdrückung, `navigator.audioSession = play-and-record`), eigene
    Sprach-Pausen-Erkennung (Lautstärke + adaptiver Rauschpegel, 300 ms Vorlauf),
    fertige Äußerung → 16-kHz-WAV → ElevenLabs Speech-to-Text (`scribe_v1`,
    derselbe xi-api-key) → Jarvis. Ins-Wort-Fallen (laut sprechen während er
    redet, abschaltbar). Einstellungen: Pausenlänge 0,6/0,9/1,4 s,
    Empfindlichkeit, „Gesprächsmodus beim Start“. Ohne ElevenLabs-Schlüssel
    fällt der Gesprächsmodus auf die alte Web-Speech-Schleife zurück.
    Claude-Voice-Mode-Stimme gibt es nicht als API → ähnliche ElevenLabs-Stimme.
    Getestet in Chromium mit Fake-Mikrofon + simulierten APIs; iPhone offen
    (mögliche Stolperfalle: Lautstärke/Echo ohne Kopfhörer).

## Wichtige Eigenheiten / nicht "reparieren"

- **E-Mail-Adresse `jzoentertainment@outlook.com`** – richtig ist die
  Schreibweise mit "-tainment". Die frühere Fassung "jzoentertainmet" war
  ein Tippfehler und wurde am 24.12.2026 auf Jans ausdrücklichen Wunsch
  überall korrigiert.
- **Schreibweise "JZo"** (kleines o) ist die korrekte Markenschreibweise
  laut Instagram-Handle @JZoEntertainment, obwohl das Grafik-Logo selbst
  "JZO" in Versalien zeigt (normale Logo-Typografie). Website-Fließtext
  nutzt konsequent "JZo Entertainment".
- Instagram/YouTube-Links (`data/contact.json`) sind **geraten**
  (`instagram.com/jzoentertainment`, `youtube.com/@JZoEntertainment`)
  basierend auf dem Handle im Flyer – nie verifiziert. Bei Gelegenheit
  mit Jan bestätigen.

## Offene Punkte

- Umsatzsteuer-ID / Kleinunternehmerregelung (§ 19 UStG) fehlt im
  Impressum – Jan muss sagen, ob zutreffend.
- Eigene Domain (z. B. jzoentertainment.de) wurde einmal versucht,
  dann bewusst zurückgestellt ("lassen wir erstmal") – aktueller Link
  ist der GitHub-Pages-Link, siehe oben. Falls Jan später doch eine
  Domain kauft: DNS-Anleitung liegt als Muster in der Konversation vor
  (CNAME auf `eschenbach1234567-hub.github.io` bzw. A-Records auf
  GitHub-Pages-IPs), muss aber neu für Netlify+Domain durchdacht werden.
- Preise für Videoschnitt, Drohnenaufnahmen und Contentberatung stehen
  noch auf "auf Anfrage" (`data/prices.json`, Feld `other`) – Jan
  wollte die später selbst ergänzen, sobald er sich festgelegt hat.
- Jan wollte "alle Bereiche der Website bearbeiten können" – erledigt,
  siehe Punkt 13 oben. Alle Fließtexte/Überschriften sind jetzt im CMS
  pflegbar. Bewusst draußen gelassen: Navigation, Footer/Copyright,
  Knopf-Texte (außer Kontakt-E-Mail-Knopf) – gilt als Seitenstruktur.

## Wie weitermachen

- Für alles, was Jan über den Admin-Bereich selbst ändern kann (Preise,
  Kontakt, Blog, Termine, Bilder), braucht es meist keine Code-Änderung
  mehr – er macht das jetzt selbst über `/admin/`.
- Für alles andere (Design, neue Seiten/Funktionen, Struktur-Änderungen)
  ganz normal Code ändern, committen, direkt auf `main` pushen (kein
  PR-Workflow vereinbart) und kurz Bescheid geben, was sich geändert hat.
- Jan kommuniziert oft per Spracheingabe (Tippfehler/unklare Sätze in
  seinen Nachrichten sind meist Diktier-Fehler, nicht Absicht) – bei
  Unklarheit lieber kurz nachfragen oder die wahrscheinlichste Deutung
  wählen und das transparent machen, statt lange zu rätseln.
