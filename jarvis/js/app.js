/* Oberfläche: verbindet HUD, Sprache, Fähigkeiten und Gehirn. */
var App = (function () {
  var VERSION = '1.2.0';
  var $ = function (id) { return document.getElementById(id); };
  var busy = false, pendingConfirm = null, convo = false, misses = 0, heardFlag = false;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function status(t) { $('status').textContent = t; }
  function scroll() { var l = $('log'); l.scrollTop = l.scrollHeight; }
  function addMsg(cls, text) {
    var d = document.createElement('div'); d.className = 'msg ' + cls;
    var span = document.createElement('span'); span.className = 'body'; span.textContent = text || '';
    d.appendChild(span); $('log').appendChild(d); scroll();
    while ($('log').children.length > 80) $('log').removeChild($('log').firstChild);
    return d;
  }

  /* ---------- Uhr & Panels ---------- */
  function tick() {
    var d = new Date();
    $('clock-time').textContent = Skills.timeStr(d).padStart(5, '0');
    $('clock-date').textContent = Skills.dateStr(d);
    renderTimers();
  }
  function renderTimers() {
    var l = Store.timers(), ul = $('timer-list');
    if (!l.length) { ul.innerHTML = '<li class="muted">Keine</li>'; return; }
    ul.innerHTML = l.sort(function (a, b) { return a.due - b.due; }).map(function (t) {
      var s = Math.max(0, Math.round((t.due - Date.now()) / 1000));
      var rest = s >= 3600 ? Math.floor(s / 3600) + ':' + String(Math.floor(s % 3600 / 60)).padStart(2, '0') + ' h' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      return '<li><span>' + (t.kind === 'reminder' ? '🔔 ' : '⏱ ') + esc(t.label) + '</span><span class="t">' + (t.kind === 'reminder' && s > 3600 ? Skills.timeStr(new Date(t.due)) : rest) + '</span><button class="x" data-tid="' + t.id + '" aria-label="Löschen">✕</button></li>';
    }).join('');
  }
  function renderNotes() {
    var n = Store.notes(), ul = $('note-list');
    ul.innerHTML = n.length ? n.map(function (x) { return '<li><span>' + esc(x.text) + '</span><button class="x" data-nid="' + x.id + '" aria-label="Löschen">✕</button></li>'; }).join('') : '<li class="muted">Keine</li>';
    var m = Store.memory();
    $('mem-list').innerHTML = m.length ? m.map(function (x) { return '<li><span>' + esc(x.text) + '</span><button class="x" data-mid="' + x.id + '" aria-label="Vergessen">✕</button></li>'; }).join('') : '<li class="muted">Noch nichts gespeichert</li>';
    var c = Store.mcp();
    $('mcp-list').innerHTML = c.length ? c.map(function (x) { return '<li><label class="check" style="margin:0"><input type="checkbox" data-mcpon="' + x.id + '"' + (x.on ? ' checked' : '') + '> ' + esc(x.name) + '</label><button class="x" data-mcpdel="' + x.id + '" aria-label="Entfernen">✕</button></li>'; }).join('') : '<li class="muted">Keine verbunden</li>';
  }
  function renderWeather(w) {
    $('w-box').innerHTML = '<div class="wx"><span class="ico">' + w.icon + '</span><span class="big">' + w.temperatur + '°</span><span>' + esc(w.ort) + '<br><small class="muted">' + esc(w.zustand) + ' · Wind ' + w.wind_kmh + ' km/h</small></span></div>' +
      '<div class="wx-days">' + w.tage.map(function (d) { return '<div>' + d.tag + '<br>' + d.icon + '<br>' + d.max + '° / ' + d.min + '°</div>'; }).join('') + '</div>';
  }
  function renderSys() {
    var s = Store.settings(), mcp = Brain.activeMcp().length;
    var items = [
      [Speech.canListen(), 'Spracherkennung' + (Speech.canListen() ? '' : ' (nicht verfügbar – Tastatur-Diktat nutzen)')],
      [Speech.canSpeak() || s.tts === 'eleven', 'Stimme: ' + (s.tts === 'eleven' && Store.elevenKey() ? 'ElevenLabs Premium' : 'Gerät')],
      [Brain.hasKey(), Brain.hasKey() ? 'KI-Gehirn: Claude' : 'KI-Gehirn: aus (lokaler Modus)'],
      [Brain.hasKey() && s.web, 'Websuche'],
      [mcp > 0, mcp ? mcp + ' Konnektor' + (mcp > 1 ? 'en' : '') : 'Keine Konnektoren'],
      [true, 'Arbeitsmodus: ' + (s.autonomy === 'auto' ? 'selbstständig' : 'mit Kontrolle')],
      [true, 'Gedächtnis: ' + Store.memory().length + (Store.memory().length === 1 ? ' Eintrag' : ' Einträge')]
    ];
    $('sys-list').innerHTML = items.map(function (i) { return '<li class="' + (i[0] ? 'on' : 'warn') + '">' + esc(i[1]) + '</li>'; }).join('');
    $('mode-label').textContent = Brain.hasKey() ? 'KI-Modus · ' + ({ 'claude-opus-5-6': 'Opus', 'claude-sonnet-5-6': 'Sonnet', 'claude-haiku-5-5': 'Haiku' }[s.model] || s.model) : 'Lokaler Modus';
  }
  function refresh() { renderNotes(); renderTimers(); renderSys(); }

  /* ---------- Freigabe (Kontroll-Modus) ---------- */
  function confirmPlan(plan, cost) {
    return new Promise(function (resolve) {
      $('confirm-plan').textContent = plan;
      $('confirm-cost').textContent = cost ? 'Kosten: ' + cost : '';
      $('confirm').classList.remove('hidden');
      HUD.setState('think'); status('Wartet auf Freigabe');
      pendingConfirm = function (ok) {
        pendingConfirm = null; $('confirm').classList.add('hidden');
        HUD.sfx[ok ? 'done' : 'err'](); status(ok ? 'Wird ausgeführt …' : 'Abgebrochen');
        resolve(ok);
      };
      Speech.flush();
      Speech.say('Ich würde Folgendes tun: ' + plan + ' Soll ich?');
      if (Speech.canListen()) {
        var once = function () { if (pendingConfirm && !Speech.isSpeaking()) Speech.listenOnce(); };
        var wait = setInterval(function () { if (!pendingConfirm) return clearInterval(wait); if (!Speech.isSpeaking()) { clearInterval(wait); once(); } }, 300);
      }
    });
  }

  /* ---------- Befehl verarbeiten ---------- */
  function process(text) {
    text = String(text || '').trim(); if (!text) return;
    if (pendingConfirm) {
      if (/^(ja|jo|jap|klar|mach|los|okay|ok|genehmigt|ausführen|bestätigt|gerne|bitte)/i.test(text)) return pendingConfirm(true);
      if (/(nein|nö|stopp|stop|abbrechen|nicht|lass)/i.test(text)) return pendingConfirm(false);
    }
    if (busy) { Brain.abort(); Speech.stop(); }
    busy = true;
    addMsg('user', text);
    var el = null, body = null, got = false;
    function ensureEl() { if (!el) { el = addMsg('jarvis', ''); body = el.querySelector('.body'); } return el; }
    HUD.setState('think'); status('Verarbeite …');
    Speech.begin();
    var ui = {
      textStart: function () {},
      text: function (d) {
        ensureEl(); if (got && body.textContent && !/\s$/.test(body.textContent) && !/^\s/.test(d) && d.length > 20) d = ' ' + d;
        got = true; body.textContent += d; scroll(); Speech.feed(d); HUD.setState('speak'); status('Spricht');
      },
      thinking: function () { status('Denkt nach …'); },
      tool: function (label) { ensureEl(); var s = document.createElement('span'); s.className = 'tool'; s.textContent = '◈ ' + label; el.appendChild(s); status(label); scroll(); },
      action: function (a) {
        ensureEl();
        if (a.type === 'open') {
          var link = document.createElement('a'); link.className = 'act'; link.href = a.url; link.textContent = '↗ ' + a.label;
          if (/^https?:/.test(a.url)) { link.target = '_blank'; link.rel = 'noopener'; }
          el.appendChild(link); scroll();
        }
      },
      notice: function (t) { addMsg('sys', t); },
      confirm: confirmPlan
    };
    Brain.handle(text, ui).then(function (out) {
      if (!got && out) ui.text(out);
      if (!got && el && !el.querySelector('.tool,.act')) el.remove();
      Speech.flush(); HUD.sfx.done();
    }, function (e) {
      console.error(e);
      var m = e && e.message ? e.message : String(e);
      addMsg('jarvis err', m); Speech.flush(); Speech.say(m); HUD.setState('error'); HUD.sfx.err();
      setTimeout(function () { if (!Speech.isSpeaking()) HUD.setState('idle'); }, 1500);
    }).then(function () {
      busy = false;
      if (!Speech.isSpeaking()) { HUD.setState('idle'); status('Bereit'); }
      refresh();
      setTimeout(function () { if (!Speech.isSpeaking()) maybeListen(); }, 600);
    });
  }

  if (!$('convo-btn')) { // falls eine ältere Seite aus dem Zwischenspeicher kommt
    var cb = document.createElement('button'); cb.id = 'convo-btn'; cb.className = 'convo'; cb.type = 'button'; cb.textContent = '🎙 Gesprächsmodus';
    document.querySelector('.core').appendChild(cb);
  }
  /* ---------- Gesprächsmodus: nach jeder Antwort automatisch wieder zuhören ---------- */
  function setConvo(on) {
    var want = !!on && (Voice.available() || Speech.canListen()); misses = 0;
    if (want && Voice.available()) {
      convo = true; HUD.unlockAudio(); Speech.cancelListen();
      Voice.start().then(function () { addMsg('sys', 'Freier Sprachmodus an – einfach sprechen. Zum Beenden: „Danke, das war\'s“ oder Knopf antippen.'); }, function (e) {
        convo = false; convoUi(); addMsg('sys', 'Mikrofon nicht verfügbar: ' + (e && e.message || e) + ' – bitte in den Safari-Einstellungen das Mikrofon erlauben.');
      });
    } else if (want) {
      convo = true; HUD.unlockAudio(); if (Speech.isSpeaking()) Speech.stop(); maybeListen(50);
    } else {
      convo = false; if (Voice.isRunning()) Voice.stop(); Speech.cancelListen();
      if (!busy) { HUD.setState('idle'); status('Bereit'); }
    }
    convoUi();
  }
  function convoUi() {
    $('convo-btn').classList.toggle('on', convo);
    $('convo-btn').setAttribute('aria-pressed', convo);
    $('convo-btn').textContent = convo ? '● Gespräch läuft – zum Beenden tippen' : '🎙 Gesprächsmodus';
  }
  function maybeListen(delay) {
    if (!convo || Voice.isRunning()) return;
    setTimeout(function () {
      if (convo && !busy && !Speech.isSpeaking() && !Speech.isListening() && !pendingConfirm) Speech.listenOnce();
    }, delay == null ? 350 : delay);
  }
  $('convo-btn').onclick = function () { setConvo(!convo); };
  if (!Speech.canListen() && !Voice.available()) $('convo-btn').classList.add('hidden');

  /* Freier Sprachmodus (Voice) → Oberfläche */
  Voice.on('state', function (st) {
    if (!convo) return;
    if (st === 'hear') { HUD.setState('listen'); status('Ich höre …'); }
    else if (st === 'transcribe') { HUD.setState('think'); status('Verstehe …'); }
    else if (st === 'listen' && !busy && !Speech.isSpeaking()) { HUD.setState('listen'); status('Hört zu – einfach sprechen'); }
  });
  Voice.on('level', function (l) { if (!Speech.isSpeaking() && l > 0.08) HUD.pulse(l); });
  Voice.on('barge', function () { Speech.stop(); if (busy) Brain.abort(); HUD.setState('listen'); status('Ich höre …'); });
  Voice.on('text', function (t) { heard(t); });
  Voice.on('error', function (m) { addMsg('sys', m); });

  /* ---------- Sprache → HUD ---------- */
  Speech.on('listenstart', function () { heardFlag = false; });
  Speech.on('listenend', function () {
    setTimeout(function () {
      if (!convo || Voice.isRunning() || heardFlag || busy || pendingConfirm) return;
      if (++misses >= 2) { setConvo(false); addMsg('sys', 'Gesprächsmodus beendet (nichts mehr gehört).'); return; }
      maybeListen(200);
    }, 80);
  });
  Speech.on('listenstart', function () { HUD.setState('listen'); status('Ich höre …'); HUD.sfx.listen(); $('reactor-label').textContent = 'Zuhören'; });
  Speech.on('listenend', function () { $('reactor-label').textContent = 'Antippen'; if (!busy) { HUD.setState('idle'); status('Bereit'); } $('live').textContent = ''; });
  Speech.on('interim', function (t) { $('live').textContent = t; HUD.pulse(0.6); });
  Speech.on('command', function (t) { heardFlag = true; heard(t); });
  function heard(t) {
    misses = 0; $('live').textContent = '';
    if (convo && /^(danke,? das war'?s|das war'?s|gespräch beenden|ende|tschüss|bis später|stopp gespräch)\b/i.test(t.trim())) {
      setConvo(false); addMsg('user', t); var bye = 'Sehr gern, ' + (Store.settings().name || 'Sir') + '. Ich bin da, wenn Sie mich brauchen.'; addMsg('jarvis', bye); Speech.say(bye); return;
    }
    process(t);
  }
  Speech.on('wake', function () { HUD.sfx.listen(); Speech.say('Ja, ' + (Store.settings().name || 'Sir') + '?'); setTimeout(function () { Speech.expectCommand(); }, 50); });
  Speech.on('wakestart', function () { if (!busy) status('Wartet auf „Jarvis“'); });
  Speech.on('speakstart', function () { HUD.setState('speak'); status('Spricht'); $('reactor-label').textContent = 'Stopp'; });
  Speech.on('speakend', function () { $('reactor-label').textContent = 'Antippen'; if (!busy) { HUD.setState('idle'); if (convo && Voice.isRunning()) { HUD.setState('listen'); status('Hört zu – einfach sprechen'); } else status(convo ? 'Sie sind dran …' : 'Bereit'); } maybeListen(); });
  Speech.on('boundary', function () { HUD.pulse(0.8); });
  Speech.on('utter', function () { HUD.pulse(0.9); });
  Speech.on('ttserror', function (m) { addMsg('sys', 'Premium-Stimme nicht erreichbar, nutze Gerätestimme. (' + m + ')'); });
  Speech.on('error', function (e) {
    var map = { 'not-allowed': 'Mikrofon nicht erlaubt. Bitte in den Safari-Einstellungen das Mikrofon für diese Seite erlauben.',
      'service-not-allowed': 'Spracherkennung ist hier nicht erlaubt. Tipp: Auf dem iPhone die Diktier-Taste der Tastatur benutzen.',
      'no-speech': 'Ich habe nichts gehört.', 'nosupport': 'Dieser Browser kann keine Spracherkennung. Bitte die Diktier-Taste der Tastatur verwenden.',
      'network': 'Spracherkennung braucht Internet.', 'audio-capture': 'Kein Mikrofon gefunden.' };
    if (e === 'aborted') return;
    if (e === 'no-speech' && convo) return;
    status(map[e] ? 'Hinweis' : 'Fehler'); if (map[e]) addMsg('sys', map[e]);
  });

  /* ---------- Alarm ---------- */
  Skills.on('timers', renderTimers);
  Skills.on('weather', renderWeather);
  Skills.on('alarm', function (t) {
    HUD.sfx.alarm(); setTimeout(HUD.sfx.alarm, 1500);
    if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 300]);
    var n = Store.settings().name || 'Sir';
    var txt = t.kind === 'reminder' ? n + ', Sie wollten erinnert werden: ' + t.label + '.' : n + ', Ihr Timer ' + (t.label !== 'Timer' ? t.label + ' ' : '') + 'ist abgelaufen.';
    addMsg('jarvis', '⏰ ' + txt); setTimeout(function () { Speech.say(txt); }, 600);
    try { if (window.Notification && Notification.permission === 'granted') new Notification('J.A.R.V.I.S.', { body: txt, icon: 'img/icon-192.png' }); } catch (e) {}
  });

  /* ---------- Bedienung ---------- */
  $('reactor').addEventListener('click', function () {
    HUD.unlockAudio();
    if (pendingConfirm) { if (Speech.canListen()) Speech.listenOnce(); return; }
    if (Speech.isSpeaking()) { Speech.stop(); if (busy) Brain.abort(); if (Speech.canListen()) setTimeout(function () { Speech.listenOnce(); }, 150); return; }
    if (Speech.isListening()) { Speech.cancelListen(); return; }
    if (Speech.canListen()) Speech.listenOnce();
    else { $('input').focus(); addMsg('sys', 'Tipp: Auf der Tastatur das Mikrofon-Symbol antippen und sprechen.'); }
  });
  $('input-form').addEventListener('submit', function (e) {
    e.preventDefault(); var v = $('input').value; $('input').value = ''; $('input').blur(); process(v);
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-tid],[data-nid],[data-mid],[data-mcpdel]'); if (!b) return;
    if (b.dataset.tid) Skills.cancelTimer(b.dataset.tid);
    if (b.dataset.nid) Store.delNote(b.dataset.nid);
    if (b.dataset.mid) Store.delMemory(b.dataset.mid);
    if (b.dataset.mcpdel) { Store.saveMcp(Store.mcp().filter(function (x) { return x.id !== b.dataset.mcpdel; })); Brain.newChat(); }
    refresh();
  });
  document.addEventListener('change', function (e) {
    var id = e.target.dataset && e.target.dataset.mcpon; if (!id) return;
    Store.saveMcp(Store.mcp().map(function (x) { if (x.id === id) x.on = e.target.checked; return x; })); Brain.newChat(); refresh();
  });
  $('confirm-yes').onclick = function () { if (pendingConfirm) pendingConfirm(true); };
  $('confirm-no').onclick = function () { if (pendingConfirm) pendingConfirm(false); };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { Speech.stop(); Brain.abort(); }
    if (e.code === 'Space' && document.activeElement === document.body) { e.preventDefault(); $('reactor').click(); }
  });

  /* ---------- Einstellungen ---------- */
  function fillVoices() {
    var sel = $('set-voice'), cur = Store.settings().voice, vs = Speech.voices();
    sel.innerHTML = '<option value="">Automatisch (beste verfügbare)</option>' + vs.map(function (v) {
      var good = /premium|erweitert|enhanced|natural|neural/i.test(v.name);
      return '<option value="' + esc(v.voiceURI) + '">' + (good ? '⭐ ' : '') + esc(v.name) + (v.localService ? '' : ' (online)') + '</option>';
    }).join('');
    sel.value = cur || '';
  }
  Speech.on('voices', fillVoices);
  function openSettings() {
    var s = Store.settings();
    $('set-key').value = Store.apiKey(); $('set-model').value = s.model; $('set-effort').value = s.effort; $('set-web').checked = s.web;
    $('set-name').value = s.name; $('set-rate').value = s.rate; $('set-speak').checked = s.speak; $('set-wake').checked = s.wake; $('set-sfx').checked = s.sfx;
    $('set-city').value = s.city; $('set-autonomy').value = s.autonomy; $('set-tts').value = s.tts; $('set-elkey').value = Store.elevenKey();
    var known = ['onwK4e9ZLuTAKqWW03F9', 'JBFqnCBsd6RMkjVDRZzb', 'nPczCjzI2devNBz1zQrb'];
    if (known.indexOf(s.elVoice) >= 0) $('set-elvoice').value = s.elVoice; else { $('set-elvoice').value = 'custom'; $('set-elcustom').value = s.elVoice; }
    $('set-elmodel').value = s.elModel;
    $('set-vadpause').value = String(s.vadPause); $('set-vadsens').value = String(s.vadSens); $('set-autoconvo').checked = s.autoConvo; $('set-barge').checked = s.bargeIn !== false;
    fillVoices(); ttsVis(); renderNotes();
    $('key-status').textContent = ''; $('sheet').classList.remove('hidden');
  }
  function ttsVis() {
    var el = $('set-tts').value === 'eleven';
    $('eleven-box').classList.toggle('hidden', !el);
    $('elcustom-wrap').classList.toggle('hidden', $('set-elvoice').value !== 'custom');
  }
  $('settings-btn').onclick = openSettings;
  $('sheet-close').onclick = function () { $('sheet').classList.add('hidden'); refresh(); };
  $('sheet').addEventListener('click', function (e) { if (e.target === $('sheet')) $('sheet-close').onclick(); });
  function bind(id, key, prop, resetChat, after) {
    $(id).addEventListener('change', function () {
      var v = $(id)[prop || 'value']; if (key === 'rate' || key === 'vadPause' || key === 'vadSens') v = parseFloat(v);
      Store.saveSetting(key, v); if (resetChat) Brain.newChat(); if (after) after(v); renderSys();
    });
  }
  bind('set-model', 'model', 0, true); bind('set-effort', 'effort'); bind('set-web', 'web', 'checked', true);
  bind('set-name', 'name', 0, true); bind('set-voice', 'voice'); bind('set-rate', 'rate'); bind('set-speak', 'speak', 'checked');
  bind('set-wake', 'wake', 'checked', false, function (v) { Speech.setWake(v); });
  bind('set-sfx', 'sfx', 'checked'); bind('set-city', 'city'); bind('set-autonomy', 'autonomy', 0, true);
  bind('set-tts', 'tts', 0, false, ttsVis);
  bind('set-vadpause', 'vadPause', 0, false); bind('set-vadsens', 'vadSens', 0, false);
  bind('set-autoconvo', 'autoConvo', 'checked'); bind('set-barge', 'bargeIn', 'checked'); bind('set-elmodel', 'elModel');
  $('set-elvoice').addEventListener('change', function () { ttsVis(); if (this.value !== 'custom') Store.saveSetting('elVoice', this.value); });
  $('set-elcustom').addEventListener('change', function () { if (this.value.trim()) Store.saveSetting('elVoice', this.value.trim()); });
  $('set-elkey').addEventListener('change', function () { Store.setElevenKey(this.value.trim()); renderSys(); });
  $('set-key').addEventListener('change', function () { Store.setApiKey(this.value.trim()); Brain.newChat(); renderSys(); });
  $('key-test').onclick = function () {
    var k = $('set-key').value.trim(); Store.setApiKey(k);
    if (!k) { $('key-status').textContent = 'Bitte zuerst einen Schlüssel einfügen.'; return; }
    $('key-status').className = 'hint'; $('key-status').textContent = 'Teste …';
    Brain.testKey(k, $('set-model').value).then(function () {
      $('key-status').className = 'hint ok'; $('key-status').textContent = '✓ Schlüssel funktioniert. Jarvis nutzt jetzt Claude.'; renderSys();
    }, function (e) { $('key-status').className = 'hint bad'; $('key-status').textContent = '✕ ' + (e.message === 'Failed to fetch' ? 'Keine Verbindung zu Claude.' : e.message); });
  };
  $('key-del').onclick = function () { Store.setApiKey(''); $('set-key').value = ''; Brain.newChat(); renderSys(); $('key-status').textContent = 'Schlüssel gelöscht.'; };
  $('voice-test').onclick = function () {
    Speech.unlock(); Speech.stop();
    if ($('set-tts').value === 'eleven' && Store.elevenKey()) {
      Speech.testEleven().catch(function (e) { $('key-status').textContent = ''; alert('Premium-Stimme: ' + e.message); });
    } else Speech.say('Guten Tag, ' + (Store.settings().name || 'Sir') + '. Ich bin J.A.R.V.I.S. Alle Systeme laufen innerhalb normaler Parameter, und die Rhythmik meiner Stimme sollte angenehm flüssig klingen.');
  };
  $('mcp-add').onclick = function () {
    var name = $('mcp-name').value.trim(), url = $('mcp-url').value.trim(), tok = $('mcp-token').value.trim();
    if (!name || !/^https:\/\//.test(url)) { alert('Bitte Name und eine Adresse mit https:// eingeben.'); return; }
    var l = Store.mcp(); l.push({ id: Store.uid(), name: name, url: url, token: tok, on: true }); Store.saveMcp(l);
    $('mcp-name').value = $('mcp-url').value = $('mcp-token').value = '';
    Brain.newChat(); refresh();
  };
  $('chat-new').onclick = function () { Brain.newChat(); addMsg('sys', 'Neues Gespräch begonnen.'); };
  $('mem-clear').onclick = function () { if (confirm('Wirklich alles vergessen?')) { Store.clearMemory(); Brain.newChat(); refresh(); } };

  /* ---------- Start ---------- */
  var BOOT = ['Initialisiere Kernsysteme …', 'Lade Sprachmodul (de-DE) …', 'Kalibriere Arc-Reaktor-Anzeige …', 'Verbinde Wetterdienst …', 'Prüfe KI-Gehirn …', 'Alle Systeme online.'];
  function boot() {
    Speech.unlock(); HUD.unlockAudio(); HUD.sfx.boot();
    $('boot-btn').disabled = true;
    var i = 0, pre = $('boot-lines');
    var iv = setInterval(function () {
      pre.textContent += '> ' + BOOT[i] + (i === 4 ? (Brain.hasKey() ? ' Claude bereit' : ' lokaler Modus') : '') + '\n';
      if (++i >= BOOT.length) {
        clearInterval(iv);
        setTimeout(function () {
          $('boot').classList.add('off');
          var h = new Date().getHours(), n = Store.settings().name || 'Sir';
          var g = (h < 5 ? 'Noch wach, ' : h < 11 ? 'Guten Morgen, ' : h < 18 ? 'Guten Tag, ' : 'Guten Abend, ') + n + '. ';
          var msg = g + 'Alle Systeme sind online. ' + (Brain.hasKey() ? 'Womit kann ich dienen?' : 'Ich laufe im lokalen Modus. Für volle Intelligenz hinterlegen Sie bitte einen Claude-Schlüssel in den Einstellungen.');
          addMsg('jarvis', msg); Speech.say(msg);
          if (Store.settings().autoConvo) setTimeout(function () { setConvo(true); }, 300);
          else if (Store.settings().wake) Speech.setWake(true);
          if (window.Notification && Notification.permission === 'default') { try { Notification.requestPermission(); } catch (e) {} }
        }, 450);
      }
    }, 260);
  }
  $('boot-btn').onclick = boot;

  $('ver').textContent = VERSION;
  Skills.restoreTimers();
  Skills.weather().catch(function () { $('w-box').textContent = 'Wetter nicht verfügbar'; });
  tick(); setInterval(tick, 1000);
  refresh();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});

  return { refresh: refresh, process: process, VERSION: VERSION };
})();
