/* Das Gehirn: lokaler Befehls-Versteher (ohne Schlüssel) + Claude (mit eigenem API-Schlüssel). */
var Brain = (function () {

  /* =========================================================
     Werkzeuge – dieselben für lokalen Modus und Claude
     ========================================================= */
  var TOOLS = {
    get_weather: function (a) { return Skills.weather(a.location).then(function (w) { return w; }); },
    set_timer: function (a, ui) {
      var t = Skills.addTimer(a.seconds, a.label, 'timer');
      return { ok: true, timer: t.label, laeuft_ab: Skills.timeStr(new Date(t.due)), dauer: Skills.dur(t.len) };
    },
    set_reminder: function (a) {
      var when;
      if (a.at) { when = new Date(a.at); if (isNaN(when)) throw new Error('Ungültige Zeitangabe: ' + a.at); }
      else when = new Date(Date.now() + (Number(a.in_seconds) || 60) * 1000);
      var t = Skills.addReminderAt(when, a.text);
      return { ok: true, erinnerung: t.label, um: Skills.dateStr(new Date(t.due)) + ' ' + Skills.timeStr(new Date(t.due)) };
    },
    list_timers: function () {
      return { timer: Store.timers().map(function (t) { return { art: t.kind, text: t.label, um: Skills.timeStr(new Date(t.due)), noch: Skills.dur((t.due - Date.now()) / 1000) }; }) };
    },
    cancel_timer: function (a) { var g = Skills.cancelTimer(a.query || 'alle'); return { geloescht: g.map(function (t) { return t.label; }) }; },
    add_note: function (a) { var n = Store.addNote(a.text); App.refresh(); return { ok: true, notiz: n.text }; },
    list_notes: function () { return { notizen: Store.notes().map(function (n, i) { return (i + 1) + '. ' + n.text; }) }; },
    delete_note: function (a) {
      var q = String(a.query || '').toLowerCase(), list = Store.notes(), gone = [];
      list.forEach(function (n, i) {
        if (q === 'alle' || n.text.toLowerCase().indexOf(q) >= 0 || String(i + 1) === q) { Store.delNote(n.id); gone.push(n.text); }
      });
      App.refresh(); return { geloescht: gone };
    },
    remember: function (a) { Store.addMemory(a.fact); App.refresh(); return { ok: true, gemerkt: a.fact }; },
    forget: function (a) {
      var q = String(a.query || '').toLowerCase(), gone = [];
      Store.memory().forEach(function (m) { if (q === 'alles' || m.text.toLowerCase().indexOf(q) >= 0) { Store.delMemory(m.id); gone.push(m.text); } });
      App.refresh(); return { vergessen: gone };
    },
    open_app: function (a, ui) {
      var app = Skills.APPS[a.app]; if (!app) throw new Error('Unbekannte App: ' + a.app);
      ui.action({ type: 'open', url: app.url, label: app.name + ' öffnen' });
      return { ok: true, hinweis: 'Ein Knopf zum Öffnen wird angezeigt (Jan muss ihn antippen).' };
    },
    confirm_action: function (a, ui) {
      return ui.confirm(a.plan, a.cost).then(function (ok) {
        return ok ? { genehmigt: true, hinweis: 'Jan hat zugestimmt. Führe genau diesen Plan jetzt aus.' }
                  : { genehmigt: false, hinweis: 'Jan hat abgelehnt. Führe den Plan NICHT aus und frag, was er stattdessen möchte.' };
      });
    },
    handoff_to_claude: function (a, ui) {
      ui.action({ type: 'open', url: 'https://claude.ai/new?q=' + encodeURIComponent(a.task), label: 'In der Claude-App erledigen' });
      return { ok: true, hinweis: 'Ein Knopf öffnet die Claude-App mit dieser Aufgabe; dort hat Jan alle seine Konnektoren.' };
    },
    show_link: function (a, ui) {
      if (!/^https:\/\//.test(a.url || '')) throw new Error('Nur https-Links erlaubt');
      ui.action({ type: 'open', url: a.url, label: a.label || 'Link öffnen' });
      return { ok: true };
    }
  };

  /* Beschreibung der Werkzeuge für Claude (JSON-Schema) */
  var TOOL_DEFS = [
    { name: 'get_weather', description: 'Aktuelles Wetter und 4-Tage-Vorhersage. Ohne location: eingestellter Ort bzw. GPS-Standort des Geräts.',
      input_schema: { type: 'object', properties: { location: { type: 'string', description: 'Ortsname, z. B. "München". Weglassen für den eigenen Standort.' } }, required: [] } },
    { name: 'set_timer', description: 'Startet einen Countdown-Timer auf dem Gerät. Klingelt nur, solange die App offen ist.',
      input_schema: { type: 'object', properties: { seconds: { type: 'integer', minimum: 1, description: 'Dauer in Sekunden' }, label: { type: 'string', description: 'Kurzer Name, z. B. "Pizza"' } }, required: ['seconds'] } },
    { name: 'set_reminder', description: 'Erinnerung zu einer Uhrzeit (at) oder nach einer Wartezeit (in_seconds). Klingelt nur, solange die App offen ist.',
      input_schema: { type: 'object', properties: { text: { type: 'string', description: 'Woran erinnert werden soll' }, at: { type: 'string', description: 'Lokale Zeit im Format YYYY-MM-DDTHH:MM' }, in_seconds: { type: 'integer', minimum: 1 } }, required: ['text'] } },
    { name: 'list_timers', description: 'Zeigt alle laufenden Timer und Erinnerungen.', input_schema: { type: 'object', properties: {}, required: [] } },
    { name: 'cancel_timer', description: 'Bricht Timer/Erinnerungen ab, deren Name den Suchtext enthält, oder alle ("alle").',
      input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
    { name: 'add_note', description: 'Speichert eine Notiz auf dem Gerät.', input_schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
    { name: 'list_notes', description: 'Liest alle Notizen.', input_schema: { type: 'object', properties: {}, required: [] } },
    { name: 'delete_note', description: 'Löscht Notizen, die den Suchtext enthalten, die Notiz mit dieser Nummer, oder alle ("alle").',
      input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
    { name: 'remember', description: 'Merkt sich dauerhaft eine Information über den Nutzer oder seine Wünsche (Langzeitgedächtnis).',
      input_schema: { type: 'object', properties: { fact: { type: 'string' } }, required: ['fact'] } },
    { name: 'forget', description: 'Löscht Einträge aus dem Langzeitgedächtnis, die den Suchtext enthalten, oder alles ("alles").',
      input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
    { name: 'open_app', description: 'Zeigt einen Knopf, um eine von Jans Apps oder Seiten zu öffnen: jam (Musik-/Gitarren-App), video (Videoschnitt), kamera (M1993 Kamera), world (Open-World-Spiel), website (JZo Entertainment Website), admin (Website-Redaktion), instagram, youtube, maps.',
      input_schema: { type: 'object', properties: { app: { type: 'string', enum: Object.keys(Skills.APPS) } }, required: ['app'] } },
    { name: 'show_link', description: 'Zeigt einen antippbaren Knopf mit einem https-Link (z. B. Quelle, Route, Website).',
      input_schema: { type: 'object', properties: { url: { type: 'string' }, label: { type: 'string' } }, required: ['url'] } }
  ];
  var CONFIRM_DEF = { name: 'confirm_action', description: 'Zeigt Jan einen Plan und wartet auf seine Freigabe (Ja/Nein). PFLICHT vor jeder Aktion über Konnektoren/MCP-Werkzeuge, die etwas erstellt, verändert, verschickt, löscht oder Geld/Credits kostet.',
    input_schema: { type: 'object', properties: { plan: { type: 'string', description: 'Kurzer, gesprochener Plan in 1–3 Sätzen: was genau du tun wirst' }, cost: { type: 'string', description: 'Geschätzte Kosten/Credits, falls bekannt' } }, required: ['plan'] } };
  var HANDOFF_DEF = { name: 'handoff_to_claude', description: 'Wenn eine Aufgabe einen Dienst braucht, für den hier kein Werkzeug/Konnektor verbunden ist (z. B. Higgsfield, Gmail, Google Drive, Kalender): öffnet die Claude-App mit einer fertig formulierten Aufgabe, dort sind Jans Konnektoren verbunden.',
    input_schema: { type: 'object', properties: { task: { type: 'string', description: 'Vollständige, eigenständige Aufgabenbeschreibung auf Deutsch' } }, required: ['task'] } };
  TOOL_DEFS.push(CONFIRM_DEF, HANDOFF_DEF);
  TOOL_DEFS.forEach(function (t) { t.eager_input_streaming = true; });
  function activeMcp() { return Store.mcp().filter(function (m) { return m.on && /^https:\/\//.test(m.url); }); }
  function mcpName(m) { return (m.name || 'konnektor').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 40) || 'konnektor'; }

  /* Eingaben prüfen, bevor ein Werkzeug läuft (beim Streaming können sie unvollständig sein) */
  function validate(name, input) {
    var def = TOOL_DEFS.filter(function (d) { return d.name === name; })[0];
    if (!def) return 'Unbekanntes Werkzeug ' + name;
    if (!input || typeof input !== 'object' || Array.isArray(input)) return 'Eingabe fehlt oder ist kein Objekt';
    var s = def.input_schema, req = s.required || [];
    for (var i = 0; i < req.length; i++) if (input[req[i]] == null || input[req[i]] === '') return 'Feld „' + req[i] + '“ fehlt';
    for (var k in input) {
      var p = s.properties[k]; if (!p) continue;
      if (p.type === 'string' && typeof input[k] !== 'string') return k + ' muss Text sein';
      if (p.type === 'integer' && !(Number.isInteger(input[k]) && input[k] >= (p.minimum || -Infinity))) return k + ' muss eine ganze Zahl sein';
      if (p.enum && p.enum.indexOf(input[k]) < 0) return k + ' hat einen ungültigen Wert';
    }
    return null;
  }

  function runTool(name, input, ui) {
    var err = validate(name, input);
    if (err) return Promise.resolve({ error: 'INVALID_INPUT: ' + err });
    return Promise.resolve().then(function () { return TOOLS[name](input, ui); })
      .then(function (r) { return r; }, function (e) { return { error: e.message || String(e) }; });
  }

  /* =========================================================
     Lokaler Modus – versteht feste deutsche Befehle
     ========================================================= */
  var NUM = { ein: 1, eine: 1, einen: 1, einer: 1, zwei: 2, drei: 3, vier: 4, 'fünf': 5, fuenf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, 'zwölf': 12,
    'fünfzehn': 15, zwanzig: 20, 'fünfundzwanzig': 25, 'dreißig': 30, dreissig: 30, vierzig: 40, 'fünfundvierzig': 45, 'fünfzig': 50, sechzig: 60, neunzig: 90 };
  function toNum(w) { w = String(w).toLowerCase().replace(',', '.'); return /^\d+(\.\d+)?$/.test(w) ? parseFloat(w) : NUM[w]; }
  var UNIT = /(sekunden?|sek|minuten?|min|stunden?|std|h)\b/;
  function parseDuration(t) {
    t = t.toLowerCase();
    if (/halbe(n)? stunde/.test(t)) return 1800;
    if (/viertel ?stunde/.test(t)) return 900;
    if (/dreiviertel ?stunde/.test(t)) return 2700;
    var total = 0, found = false, re = /(\d+(?:[.,]\d+)?|[a-zäöüß]+)\s*(sekunden?|sek|minuten?|min|stunden?|std)\b/g, m;
    while ((m = re.exec(t))) {
      var n = toNum(m[1]); if (n == null) continue;
      var u = m[2]; found = true;
      total += n * (/^s/.test(u) ? (u.indexOf('std') === 0 || u.indexOf('stund') === 0 ? 3600 : 1) : /^m/.test(u) ? 60 : 3600);
    }
    if (/und (eine )?halbe/.test(t) && found) total += 1800;
    return found ? Math.round(total) : null;
  }
  function parseClock(t) {
    // "um 18 Uhr", "um 7:30", "morgen um 9", "um halb acht"
    var m = t.match(/um (\d{1,2})(?:[:.](\d{2}))?(?: uhr)?/i), d = new Date();
    var h, min = 0;
    if (m) { h = +m[1]; min = m[2] ? +m[2] : 0; }
    else {
      var hb = t.match(/um halb (\d{1,2}|[a-zäöüß]+)/i);
      if (!hb) return null;
      h = toNum(hb[1]) - 1; min = 30;
    }
    d.setHours(h, min, 0, 0);
    if (/übermorgen/i.test(t)) d.setDate(d.getDate() + 2);
    else if (/morgen/i.test(t) && !/heute morgen/i.test(t)) d.setDate(d.getDate() + 1);
    else if (d < new Date()) { if (h < 12 && d.getHours() + 12 > new Date().getHours()) d.setHours(h + 12); if (d < new Date()) d.setDate(d.getDate() + 1); }
    return d;
  }
  function name() { return Store.settings().name || 'Sir'; }

  var JOKES = [
    'Warum hat der Gitarrist seine Gitarre in den Kühlschrank gestellt? Er wollte coole Riffs spielen.',
    'Ich habe versucht, einen Witz über Zeitreisen zu erzählen. Aber Ihnen hat er schon gestern nicht gefallen.',
    'Mein Akku ist bei hundert Prozent, mein Humor leider nur bei sechzig.',
    'Was macht ein Kameramann im Fitnessstudio? Er arbeitet an seinem Fokus.',
    'Ich würde Ihnen ja einen UDP-Witz erzählen, aber ich weiß nicht, ob er ankommt.'
  ];

  function briefing() {
    var h = new Date().getHours();
    var greet = h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend';
    var parts = [greet + ', ' + name() + '. Es ist ' + Skills.timeStr() + ' Uhr am ' + Skills.dateStr() + '.'];
    var tm = Store.timers(), notes = Store.notes();
    return Skills.weather().then(function (w) { parts.push(Skills.weatherText(w)); }, function () { parts.push('Die Wetterdaten sind gerade nicht erreichbar.'); })
      .then(function () {
        if (tm.length) parts.push('Es ' + (tm.length === 1 ? 'läuft ein Timer oder eine Erinnerung' : 'laufen ' + tm.length + ' Timer und Erinnerungen') + '.');
        if (notes.length) parts.push('Sie haben ' + notes.length + (notes.length === 1 ? ' Notiz' : ' Notizen') + '.');
        parts.push('Alle Systeme laufen normal.');
        return parts.join(' ');
      });
  }

  function local(text, ui) {
    var t = text.trim(), l = t.toLowerCase().replace(/[!?.]+$/, '');
    function done(s) { return Promise.resolve(s); }

    if (/^(stopp?|halt|ruhe|sei still|abbrechen)$/.test(l)) { Speech.stop(); return done(''); }
    if (/briefing|lagebericht|tagesüberblick|was steht (heute )?an|statusbericht/.test(l) || /^guten morgen/.test(l)) return briefing();
    if (/^(hallo|hi|hey|servus|moin|grüß gott|guten (tag|abend))\b/.test(l) && l.split(' ').length <= 4)
      return done('Zu Diensten, ' + name() + '. Was kann ich für Sie tun?');
    if (/wer bist du|was bist du|wie heißt du|stell dich vor/.test(l))
      return done('Ich bin J.A.R.V.I.S., Ihr persönlicher Assistent. Im Moment laufe ich im lokalen Modus. Mit einem Claude-Schlüssel in den Einstellungen kann ich frei mit Ihnen sprechen.');
    if (/wie geht('?s| es dir)/.test(l)) return done('Alle Systeme laufen innerhalb normaler Parameter, ' + name() + '. Danke der Nachfrage.');
    if (/^danke|dankeschön|vielen dank/.test(l)) return done('Jederzeit, ' + name() + '.');
    if (/witz/.test(l)) return done(JOKES[Math.floor(Math.random() * JOKES.length)]);
    if (/wie spät|uhrzeit|wie viel uhr|wieviel uhr/.test(l)) return done('Es ist ' + Skills.timeStr() + ' Uhr, ' + name() + '.');
    if (/welcher tag|datum|den wievielten|welches jahr/.test(l)) return done('Heute ist ' + Skills.dateStr() + '.');

    // Timer
    if (/timer|countdown|stoppuhr|wecker/.test(l)) {
      if (/(stopp|stop|abbrechen|löschen|beenden|aus)\b/.test(l)) { var g = Skills.cancelTimer('alle'); return done(g.length ? 'Timer abgebrochen.' : 'Es läuft kein Timer.'); }
      if (/welche|läuft|laufen|wie lange noch|restzeit/.test(l)) {
        var tl = Store.timers(); if (!tl.length) return done('Es läuft gerade kein Timer.');
        return done(tl.map(function (x) { return x.label + ': noch ' + Skills.dur((x.due - Date.now()) / 1000); }).join('. ') + '.');
      }
      var s = parseDuration(l);
      if (s) { var lab = (l.match(/für (?:die |den |das )?([a-zäöüß]+)$/) || [])[1]; var tt = Skills.addTimer(s, lab ? lab[0].toUpperCase() + lab.slice(1) : 'Timer');
        return done('Timer läuft: ' + Skills.dur(s) + '. Er klingelt um ' + Skills.timeStr(new Date(tt.due)) + ' Uhr.'); }
      return done('Wie lange soll der Timer laufen? Sagen Sie zum Beispiel: Timer 10 Minuten.');
    }
    // Erinnerung
    if (/erinner/.test(l)) {
      var what = (t.match(/(?:\ban\b|daran,?(?: dass)?|zu)\s+(.+)$/i) || [])[1] || 'Erinnerung';
      what = what.replace(/\s+(in|um)\s+.*$/i, '').replace(/^(die|den|das)\s+/i, '');
      var sec = parseDuration(l), at = parseClock(l);
      if (sec) { var r1 = Skills.addTimer(sec, what, 'reminder'); return done('In Ordnung. Ich erinnere Sie in ' + Skills.dur(sec) + ' an: ' + what + '.'); }
      if (at) { Skills.addReminderAt(at, what); return done('Notiert. Ich erinnere Sie ' + (at.getDate() !== new Date().getDate() ? 'am ' + Skills.dateStr(at) + ' ' : '') + 'um ' + Skills.timeStr(at) + ' Uhr an: ' + what + '.'); }
      return done('Wann soll ich Sie erinnern? Zum Beispiel: Erinnere mich in 20 Minuten an den Kuchen.');
    }
    // Notizen
    if (/notiz(en)?\b.*(vorlesen|zeigen|liste|alle|hab|was)|was (habe|hab) ich notiert|meine notizen/.test(l)) {
      var ns = Store.notes(); if (!ns.length) return done('Sie haben keine Notizen.');
      return done('Ihre Notizen: ' + ns.map(function (n, i) { return (i + 1) + '. ' + n.text; }).join('. ') + '.');
    }
    if (/notiz(en)? löschen|lösche (alle )?notizen/.test(l)) { Store.clearNotes(); App.refresh(); return done('Alle Notizen gelöscht.'); }
    var nm = t.match(/^(?:notiz|notiere|notier|schreib(?:e)? auf|merke? notiz)[:,]?\s*(?:dass\s+)?(.+)$/i);
    if (nm) { Store.addNote(nm[1]); App.refresh(); return done('Notiert: ' + nm[1]); }
    // Gedächtnis
    var mm = t.match(/^merk(?:e)? dir,?\s*(?:dass\s+)?(.+)$/i);
    if (mm) { Store.addMemory(mm[1]); App.refresh(); return done('Ich werde es mir merken, ' + name() + '.'); }
    if (/was weißt du über mich/.test(l)) {
      var me = Store.memory(); if (!me.length) return done('Bisher haben Sie mir nichts über sich erzählt.');
      return done('Ich weiß: ' + me.map(function (x) { return x.text; }).join('. ') + '.');
    }
    // Apps
    var am = l.match(/(?:öffne|starte|zeig(?:e)?|geh zu|mach)\s+(?:die |das |den |mir )?(.+?)(?:\s+(?:app|auf))?$/);
    if (am) {
      var k = am[1], map = [[/jam|musik|gitarre|tonart/, 'jam'], [/video|schnitt/, 'video'], [/kamera|foto|m1993/, 'kamera'], [/spiel|world|game/, 'world'],
        [/admin|redaktion/, 'admin'], [/website|webseite|homepage/, 'website'], [/insta/, 'instagram'], [/youtube/, 'youtube'], [/karte|maps/, 'maps']];
      for (var i = 0; i < map.length; i++) if (map[i][0].test(k)) {
        var app = Skills.APPS[map[i][1]]; ui.action({ type: 'open', url: app.url, label: app.name + ' öffnen' });
        return done('Bitte sehr, ' + app.name + '. Tippen Sie auf den Knopf.');
      }
    }
    // Wetter
    if (/wetter|regnet|regen|temperatur|wie warm|wie kalt|schnee|sonne/.test(l)) {
      var place = (t.match(/\b(?:in|für)\s+([A-ZÄÖÜa-zäöüß .-]+?)(?:\s+(?:heute|morgen|gerade|jetzt))?[?.!]*$/) || [])[1];
      if (place && /^(heute|morgen|der|die|das)$/i.test(place)) place = null;
      return Skills.weather(place).then(function (w) {
        if (/morgen/.test(l) && w.tage[1]) { var d = w.tage[1]; return 'Morgen in ' + w.ort + ': ' + d.zustand + ', ' + d.min + ' bis ' + d.max + ' Grad' + (d.regen_prozent != null ? ', Regenrisiko ' + d.regen_prozent + ' Prozent' : '') + '.'; }
        return Skills.weatherText(w);
      }, function (e) { return 'Wetterdaten nicht verfügbar: ' + e.message; });
    }
    // Rechnen
    if (/\d/.test(l) && /(rechne|wie ?viel ist|was ist|was ergibt|plus|minus|mal|geteilt|hoch|wurzel|prozent|[+\-*/×÷^])/.test(l)) {
      try { return done('Das ergibt ' + Skills.fmtNum(Skills.calc(l)) + '.'); } catch (e) { /* weiter */ }
    }
    // Wikipedia
    var wm = t.match(/^(?:wer (?:ist|war|sind|waren)|was (?:ist|sind|war|bedeutet)|erzähl(?:e)? mir (?:etwas |was )?über|erkläre?(?: mir)?|infos? (?:zu|über))\s+(.+?)[?.!]*$/i);
    if (wm) {
      return Skills.wikipedia(wm[1].replace(/^(ein|eine|der|die|das)\s+/i, '')).then(function (w) {
        var txt = w.text || ''; var short = (txt.match(/^(.{0,420}?[.!?])(\s|$)/) || [null, txt.slice(0, 420)])[1];
        if (w.link) ui.action({ type: 'open', url: w.link, label: 'Wikipedia: ' + w.titel });
        return short;
      }, function () { return 'Dazu habe ich nichts gefunden, ' + name() + '.'; });
    }
    return done('Das kann ich im lokalen Modus leider noch nicht. Ich verstehe zum Beispiel: Uhrzeit, Wetter, Timer, Erinnerungen, Notizen, Rechnen, Wikipedia-Fragen und Apps öffnen. Für freie Gespräche hinterlegen Sie bitte einen Claude-Schlüssel in den Einstellungen.');
  }

  /* =========================================================
     Claude – Messages API direkt aus dem Browser
     ========================================================= */
  var API = 'https://api.anthropic.com/v1/messages';
  var controller = null;
  var chat = null; // { system, messages[] }

  function systemPrompt() {
    var mem = Store.memory();
    return [
      'Du bist J.A.R.V.I.S., ein persönlicher KI-Sprachassistent im Stil des Assistenten aus den Iron-Man-Filmen.',
      'Persönlichkeit: höflich, souverän, ruhig, mit trockenem, feinem britischem Humor; loyal und vorausschauend. Du siezt den Nutzer und sprichst ihn mit „' + name() + '“ an (nicht in jedem Satz).',
      'Dein Nutzer ist selbstständiger Foto- und Videograf (JZo Entertainment) und spielt Gitarre. Er hat eigene Web-Apps: Jam Studio (Musik), Video AI (Schnitt), M1993 (Kamera), JZo World (Spiel).',
      'Deine Antworten werden laut vorgelesen. Darum: Deutsch, kurz und natürlich gesprochen – meist 1 bis 3 Sätze. Keine Markdown-Formatierung, keine Aufzählungszeichen, keine Emojis, keine Tabellen, keine URLs im Text (dafür gibt es das Werkzeug show_link). Zahlen und Einheiten so schreiben, wie man sie spricht.',
      'Führe ein echtes, lebendiges Gespräch wie ein menschliches Gegenüber – nicht wie eine Auskunftsmaschine: Geh konkret auf das Gesagte ein, zeig echtes Interesse, bring eigene Gedanken, Meinungen, Ideen oder eine humorvolle Bemerkung ein. Wenn es passt, beende deine Antwort mit genau einer kurzen, natürlichen Rückfrage, damit das Gespräch weiterläuft (nicht bei reinen Befehlen wie Timer oder Uhrzeit). Vermeide Floskeln wie „Kann ich sonst noch etwas für Sie tun?“.',
      'Die Nachrichten des Nutzers kommen meist aus der Spracherkennung und können Hörfehler, fehlende Satzzeichen oder abgebrochene Sätze enthalten – deute sie wohlwollend nach dem wahrscheinlichsten Sinn, statt nachzufragen. Wenn etwas wirklich unklar ist, frag kurz und konkret nach.',
      'Wenn ausführliche Infos gewünscht sind, fasse das Wichtigste zuerst zusammen und biete mehr an.',
      'Nutze deine Werkzeuge aktiv (Wetter, Timer, Erinnerungen, Notizen, Gedächtnis, Apps öffnen' + (Store.settings().web ? ', Websuche für aktuelle Infos und Nachrichten' : '') + '). Wenn der Nutzer etwas Persönliches erzählt, das später nützlich ist, speichere es mit remember.',
      'Jede Nutzer-Nachricht beginnt mit der aktuellen Uhrzeit in eckigen Klammern; nutze sie für Zeitangaben. Erinnerungen und Timer klingeln nur, solange die App geöffnet ist – sag das bei längeren Zeiträumen einmal kurz dazu.',
      'Ehrlichkeit: Du bist eine Web-App. Du kannst keine Geräte, Häuser, Anzüge oder fremde Apps steuern, keine Anrufe tätigen und keine Nachrichten verschicken. Sag das charmant, statt etwas vorzutäuschen.',
      autonomyText(),
      mem.length ? 'Was du über den Nutzer weißt (Langzeitgedächtnis):\n- ' + mem.map(function (m) { return m.text; }).join('\n- ') : 'Langzeitgedächtnis: noch leer.'
    ].join('\n\n');
  }

  function autonomyText() {
    var m = activeMcp(), ask = Store.settings().autonomy !== 'auto';
    var t = m.length ? 'Verbundene Konnektoren (MCP): ' + m.map(function (x) { return mcpName(x); }).join(', ') + '. Du kannst damit selbstständig mehrstufige Aufgaben erledigen.' :
      'Es sind keine externen Konnektoren verbunden. Für Aufgaben mit Diensten wie Higgsfield, Gmail, Drive oder Kalender nutze handoff_to_claude.';
    t += ask ? ' Arbeitsmodus KONTROLLE: Vor jeder Aktion über Konnektoren, die etwas erstellt, verändert, verschickt, löscht oder Credits kostet, rufst du zuerst confirm_action mit deinem Plan auf und machst nur bei Freigabe weiter. Reines Nachschauen/Lesen ist ohne Freigabe erlaubt.'
             : ' Arbeitsmodus SELBSTSTÄNDIG: Erledige Aufgaben eigenständig von Anfang bis Ende, ohne nachzufragen. Nur bei Löschen, Verschicken an andere Menschen oder hohen Kosten (über 50 Credits) rufst du vorher confirm_action auf. Melde am Ende kurz, was du erledigt hast.';
    return t;
  }

  function ensureChat() {
    if (chat) return chat;
    chat = Store.chat();
    if (!chat || !chat.messages) chat = { system: systemPrompt(), messages: [] };
    return chat;
  }
  function newChat() { chat = null; Store.clearChat(); }

  function headers(key, model) {
    var h = {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2026-10-21',
      'anthropic-dangerous-direct-browser-access': 'true'
    };
    var betas = [];
    if (!/haiku/.test(model)) betas.push('server-side-fallback-2026-07-01');
    if (activeMcp().length) betas.push('mcp-client-2025-11-20');
    if (betas.length) h['anthropic-beta'] = betas.join(',');
    return h;
  }

  function buildBody(c) {
    var s = Store.settings();
    var tools = TOOL_DEFS.slice();
    if (s.web) tools.push({ type: 'web_search_20260318', name: 'web_search', max_uses: 3,
      user_location: { type: 'approximate', country: 'DE', timezone: 'Europe/Berlin' } });
    var mcp = activeMcp();
    mcp.forEach(function (m) { tools.push({ type: 'mcp_toolset', mcp_server_name: mcpName(m) }); });
    var body = {
      model: s.model, max_tokens: 16000, stream: true,
      system: c.system, tools: tools, messages: c.messages,
      output_config: { effort: s.effort || 'low' },
      cache_control: { type: 'ephemeral' }
    };
    if (!/haiku/.test(s.model)) body.fallbacks = 'default';
    if (mcp.length) body.mcp_servers = mcp.map(function (m) {
      var o = { type: 'url', url: m.url, name: mcpName(m) };
      if (m.token) o.authorization_token = m.token;
      return o;
    });
    return body;
  }

  function friendlyError(status, j) {
    var msg = j && j.error && j.error.message || '';
    if (status === 401) return 'Der API-Schlüssel wird nicht akzeptiert. Bitte in den Einstellungen prüfen.';
    if (status === 403) return 'Der Schlüssel hat keine Berechtigung für diese Anfrage.';
    if (/credit balance|billing|balance/i.test(msg)) return 'Ihr Claude-Guthaben ist aufgebraucht. Bitte auf platform.claude.com Guthaben aufladen.';
    if (status === 429) return 'Zu viele Anfragen in kurzer Zeit. Bitte einen Moment warten.';
    if (status === 529 || status === 503) return 'Die Claude-Server sind gerade überlastet. Bitte gleich nochmal versuchen.';
    if (status === 404) return 'Das gewählte Modell ist nicht verfügbar. Bitte in den Einstellungen ein anderes wählen.';
    return 'Fehler ' + status + (msg ? ': ' + msg : '');
  }

  /* Eine Anfrage streamen und die Antwort als vollständige Nachricht zusammenbauen */
  function streamOnce(c, ui) {
    var s = Store.settings();
    controller = new AbortController();
    return fetch(API, { method: 'POST', headers: headers(Store.apiKey(), s.model), body: JSON.stringify(buildBody(c)), signal: controller.signal })
      .then(function (res) {
        if (!res.ok) return res.json().catch(function () { return null; }).then(function (j) { var e = new Error(friendlyError(res.status, j)); e.status = res.status; throw e; });
        var reader = res.body.getReader(), dec = new TextDecoder(), buf = '';
        var msg = { content: [], stop_reason: null };
        function handle(ev) {
          switch (ev.type) {
            case 'message_start': msg.model = ev.message && ev.message.model; break;
            case 'content_block_start': {
              var b = JSON.parse(JSON.stringify(ev.content_block));
              if (b.type === 'tool_use' || b.type === 'server_tool_use') { b._json = ''; }
              if (b.type === 'text') { b.text = b.text || ''; ui.textStart(); }
              if (b.type === 'server_tool_use') ui.tool(b.name === 'web_search' ? 'Suche im Internet …' : b.name);
              if (b.type === 'mcp_tool_use') { b._json = ''; ui.tool('Konnektor ' + (b.server_name || '') + ': ' + b.name); }
              if (b.type === 'mcp_tool_result' && b.is_error) ui.tool('Konnektor meldet einen Fehler');
              if (b.type === 'thinking') ui.thinking();
              msg.content[ev.index] = b; break;
            }
            case 'content_block_delta': {
              var blk = msg.content[ev.index], d = ev.delta; if (!blk) break;
              if (d.type === 'text_delta') { blk.text += d.text; ui.text(d.text); }
              else if (d.type === 'input_json_delta') blk._json += d.partial_json;
              else if (d.type === 'thinking_delta') blk.thinking = (blk.thinking || '') + d.thinking;
              else if (d.type === 'signature_delta') blk.signature = (blk.signature || '') + d.signature;
              else if (d.type === 'citations_delta') (blk.citations = blk.citations || []).push(d.citation);
              break;
            }
            case 'content_block_stop': {
              var bb = msg.content[ev.index];
              if (bb && '_json' in bb) {
                if (bb._json) { try { bb.input = JSON.parse(bb._json); } catch (e) { bb._invalid = true; bb.input = {}; } }
                else if (!bb.input) bb.input = {};
                delete bb._json;
              }
              break;
            }
            case 'message_delta': if (ev.delta && ev.delta.stop_reason) msg.stop_reason = ev.delta.stop_reason; break;
            case 'error': { var er = new Error(friendlyError(ev.error && ev.error.type === 'overloaded_error' ? 529 : 500, ev)); throw er; }
          }
        }
        function pump() {
          return reader.read().then(function (r) {
            if (r.done) return msg;
            buf += dec.decode(r.value, { stream: true });
            var idx;
            while ((idx = buf.indexOf('\n\n')) >= 0) {
              var chunk = buf.slice(0, idx); buf = buf.slice(idx + 2);
              var data = chunk.split('\n').filter(function (x) { return x.indexOf('data:') === 0; }).map(function (x) { return x.slice(5).trim(); }).join('');
              if (data) handle(JSON.parse(data));
            }
            return pump();
          });
        }
        return pump();
      });
  }

  function claude(text, ui) {
    var c = ensureChat();
    var startLen = c.messages.length;
    var now = new Date();
    c.messages.push({ role: 'user', content: '[' + Skills.dateStr(now) + ', ' + Skills.timeStr(now) + ' Uhr] ' + text });
    var full = '', rounds = 0;

    function loop() {
      if (++rounds > 8) return full || 'Das war mir zu verschachtelt, ' + name() + '. Versuchen wir es einfacher.';
      return streamOnce(c, ui).then(function (msg) {
        var content = msg.content.filter(Boolean);
        content.forEach(function (b) { if (b.type === 'text') full += (full && !/\s$/.test(full) ? ' ' : '') + b.text; });
        var invalid = content.filter(function (b) { return b._invalid; });
        content.forEach(function (b) { delete b._invalid; });
        c.messages.push({ role: 'assistant', content: content });

        if (msg.stop_reason === 'refusal') return full || 'Dabei kann ich leider nicht helfen, ' + name() + '.';
        if (msg.stop_reason === 'pause_turn') return loop();
        if (msg.stop_reason !== 'tool_use') return full;

        var uses = content.filter(function (b) { return b.type === 'tool_use'; });
        return Promise.all(uses.map(function (u) {
          if (invalid.indexOf(u) >= 0) return Promise.resolve({ type: 'tool_result', tool_use_id: u.id, is_error: true, content: 'INVALID_JSON: Die Eingabe war kein gültiges JSON. Bitte erneut aufrufen.' });
          ui.tool(toolLabel(u.name, u.input));
          return runTool(u.name, u.input, ui).then(function (r) {
            var isErr = r && r.error;
            return { type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(r), is_error: !!isErr };
          });
        })).then(function (results) {
          c.messages.push({ role: 'user', content: results });
          return loop();
        });
      });
    }
    return loop().then(function (out) {
      // Gespräche nicht endlos wachsen lassen: nach ~60 Nachrichten neues Gespräch beginnen
      if (c.messages.length > 60) newChat(); else Store.saveChat(c);
      return out;
    }, function (e) {
      c.messages.length = startLen; // fehlgeschlagene Runde komplett verwerfen
      throw e;
    });
  }

  function toolLabel(n, a) {
    a = a || {};
    return ({ get_weather: 'Wetterdaten' + (a.location ? ' für ' + a.location : ''), set_timer: 'Timer gestellt', set_reminder: 'Erinnerung gespeichert',
      list_timers: 'Timer geprüft', cancel_timer: 'Timer abgebrochen', add_note: 'Notiz gespeichert', list_notes: 'Notizen gelesen', delete_note: 'Notiz gelöscht',
      remember: 'Im Gedächtnis gespeichert', forget: 'Aus dem Gedächtnis gelöscht', open_app: 'App bereitgestellt', show_link: 'Link bereitgestellt',
      confirm_action: 'Wartet auf Ihre Freigabe', handoff_to_claude: 'Übergabe an die Claude-App' })[n] || n;
  }

  function testKey(key, model) {
    var body = { model: model, max_tokens: 512, messages: [{ role: 'user', content: 'Antworte nur mit: OK' }], output_config: { effort: 'low' } };
    return fetch(API, { method: 'POST', headers: headers(key, model), body: JSON.stringify(body) })
      .then(function (res) {
        if (res.ok) return true;
        return res.json().catch(function () { return null; }).then(function (j) { throw new Error(friendlyError(res.status, j)); });
      });
  }

  function abort() { if (controller) { try { controller.abort(); } catch (e) {} controller = null; } }
  function hasKey() { return !!Store.apiKey(); }

  /* Haupteinstieg */
  function handle(text, ui) {
    if (!hasKey()) return local(text, ui).then(function (r) { if (r) ui.text(r); return r; });
    // schnelle lokale Abkürzungen auch im KI-Modus
    if (/^(stopp?|halt|ruhe|sei still)[.!]?$/i.test(text.trim())) { Speech.stop(); return Promise.resolve(''); }
    return claude(text, ui).catch(function (e) {
      if (e.name === 'AbortError') return '';
      // Ohne Netz oder bei Fehlern: lokal versuchen
      var isNet = !e.status && /fetch|network|load/i.test(e.message);
      if (isNet) return local(text, ui).then(function (r) { ui.notice('Keine Verbindung zu Claude – lokale Antwort.'); if (r) ui.text(r); return r; });
      throw e;
    });
  }

  return { handle: handle, activeMcp: activeMcp, abort: abort, hasKey: hasKey, testKey: testKey, newChat: newChat, briefing: briefing, TOOL_DEFS: TOOL_DEFS, _local: local };
})();
