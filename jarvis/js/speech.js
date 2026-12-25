/* Sprache: Vorlesen (Gerätestimme oder ElevenLabs) und Zuhören (Web Speech API).
   Für flüssiges Sprechen werden Sätze zu größeren Abschnitten gebündelt: Der erste Satz
   startet sofort, alles, was währenddessen ankommt, wird danach am Stück gesprochen. */
var Speech = (function () {
  var synth = window.speechSynthesis || null;
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  var voices = [], speaking = false, pending = '', streaming = false, busy = false, gen = 0;
  var listeners = {};
  function emit(ev, a) { (listeners[ev] || []).forEach(function (f) { try { f(a); } catch (e) { console.error(e); } }); }
  function on(ev, f) { (listeners[ev] = listeners[ev] || []).push(f); }
  function S() { return Store.settings(); }

  /* ---------- Gerätestimmen ---------- */
  var PREFER = ['premium', 'erweitert', 'enhanced', 'natural', 'neural', 'online'];
  var NAMES = ['markus', 'yannick', 'martin', 'conrad', 'killian', 'florian', 'viktor', 'helena', 'anna', 'google deutsch'];
  function score(v) {
    var n = v.name.toLowerCase(), sc = 0;
    PREFER.forEach(function (p) { if (n.indexOf(p) >= 0) sc += 10; });
    NAMES.forEach(function (p, i) { if (n.indexOf(p) >= 0) sc += 9 - i * 0.5; });
    if (!v.localService) sc += 1;
    return sc;
  }
  function loadVoices() {
    if (!synth) return;
    voices = synth.getVoices().filter(function (v) { return /^de/i.test(v.lang); })
      .sort(function (a, b) { return score(b) - score(a); });
    emit('voices', voices);
  }
  if (synth) {
    loadVoices();
    if ('onvoiceschanged' in synth) synth.onvoiceschanged = loadVoices;
    setTimeout(loadVoices, 400); setTimeout(loadVoices, 1500);
  }
  function pickVoice() {
    var want = S().voice;
    if (want) for (var i = 0; i < voices.length; i++) if (voices[i].voiceURI === want || voices[i].name === want) return voices[i];
    return voices[0] || null;
  }

  function clean(t) {
    return String(t)
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/\[(.*?)\]\(.*?\)/g, '$1')
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[*_#>`~|]/g, '')
      .replace(/°C/g, ' Grad').replace(/°/g, ' Grad')
      .replace(/\s+/g, ' ').trim();
  }

  /* Bis zum letzten Satzende (höchstens max Zeichen) aus pending herausnehmen */
  function lastBoundary(t) {
    var re = /[.!?…](?=\s|$)|[:;](?=\s)/g, m, last = -1;
    while ((m = re.exec(t))) last = m.index + 1;
    return last;
  }
  function take(max, force) {
    var t = pending; if (!t.trim()) return '';
    if (t.length <= max && force) { pending = ''; return t; }
    var b = lastBoundary(t.slice(0, max));
    if (b <= 0) { if (!force) return ''; b = t.lastIndexOf(' ', max); if (b <= 0) b = Math.min(max, t.length); }
    pending = t.slice(b); return t.slice(0, b);
  }

  function useEleven() { return S().tts === 'eleven' && !!Store.elevenKey(); }
  function startSpeaking() { if (!speaking) { speaking = true; emit('speakstart'); } }
  function endIfIdle() {
    if (speaking && !busy && !streaming && !pending.trim() && !el.jobs.length && !el.playing) { speaking = false; emit('speakend'); }
  }

  function pump() {
    if (useEleven()) return elSchedule();
    // Gerätestimme: erst sprechen, wenn die Antwort komplett ist – dann am Stück,
    // ohne Pausen zwischen einzelnen Sätzen (das klang vorher abgehackt).
    if (busy || streaming) return;
    var text = clean(take(1200, true));
    if (!text) { endIfIdle(); return; }
    startSpeaking(); devSpeak(text);
  }

  /* ---------- Gerätestimme ---------- */
  var keepAlive = null;
  function devSpeak(text) {
    if (!synth) { busy = false; pending = ''; endIfIdle(); return; }
    busy = true;
    var my = gen;
    var u = new SpeechSynthesisUtterance(text);
    var v = pickVoice(); if (v) u.voice = v;
    u.lang = (v && v.lang) || 'de-DE';
    u.rate = S().rate || 1; u.pitch = 1;
    u.onstart = function () { emit('utter', text); };
    u.onboundary = function () { emit('boundary'); };
    u.onend = u.onerror = function () {
      clearInterval(keepAlive);
      if (my !== gen) return;
      busy = false; pump(); endIfIdle();
    };
    synth.speak(u);
    clearInterval(keepAlive);
    if (v && /google/i.test(v.name)) keepAlive = setInterval(function () { if (synth.speaking) { synth.pause(); synth.resume(); } }, 12000);
  }

  /* ---------- ElevenLabs (Premium-Stimme) ----------
     Der erste Satz wird sofort vertont, alles Weitere wird schon im Hintergrund
     geladen, während der erste Teil läuft – so entsteht keine Lücke. */
  var el = { audio: null, jobs: [], playing: false, prev: '', first: true };
  function elAudio() {
    if (!el.audio) { el.audio = new Audio(); el.audio.preload = 'auto'; }
    return el.audio;
  }
  function elFetch(text, prev) {
    var s = S();
    var body = {
      text: text, model_id: s.elModel || 'eleven_multilingual_v2',
      voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.2, use_speaker_boost: true, speed: Math.max(0.7, Math.min(1.2, s.rate || 1)) }
    };
    if (prev) body.previous_text = prev;
    if (!/multilingual_v2/.test(body.model_id)) body.language_code = 'de';
    return fetch('https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(s.elVoice || 'onwK4e9ZLuTAKqWW03F9') + '?output_format=mp3_44100_128', {
      method: 'POST',
      headers: { 'xi-api-key': Store.elevenKey(), 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) {
        var m = t; try { var j = JSON.parse(t); m = (j.detail && (j.detail.message || j.detail.status)) || t; } catch (e) {}
        throw new Error((r.status === 401 ? 'Schlüssel ungültig' : r.status === 402 || /quota|credits/i.test(m) ? 'Guthaben aufgebraucht' : 'Fehler ' + r.status) + ' – ' + String(m).slice(0, 120));
      });
      return r.blob();
    });
  }
  function elSchedule() {
    var my = gen;
    while (true) {
      var text;
      if (el.first) text = take(260, !streaming);           // erster Satz: sofort
      else if (!streaming) text = take(900, true);            // Rest am Stück
      else text = pending.length > 320 ? take(700, false) : ''; // lange Antworten: in großen Stücken
      text = clean(text);
      if (!text) break;
      el.first = false;
      var job = { text: text, p: elFetch(text, el.prev) };
      job.p.catch(function () {});
      el.prev = text;
      el.jobs.push(job);
      startSpeaking();
    }
    elPlayNext(my);
    endIfIdle();
  }
  function elPlayNext(my) {
    if (el.playing || !el.jobs.length) return;
    var job = el.jobs.shift(); el.playing = true;
    job.p.then(function (blob) {
      if (my !== gen) return;
      var a = elAudio(), url = URL.createObjectURL(blob);
      a.src = url; a.volume = 1;
      emit('utter', job.text);
      var pulse = setInterval(function () { emit('boundary'); }, 180);
      a.onended = a.onerror = function () {
        clearInterval(pulse); URL.revokeObjectURL(url);
        if (my !== gen) return;
        el.playing = false; elPlayNext(my); endIfIdle();
      };
      var p = a.play();
      if (p && p.catch) p.catch(function () { clearInterval(pulse); el.playing = false; busy = false; devSpeak(job.text); });
    }, function (e) {
      if (my !== gen) return;
      el.playing = false;
      emit('ttserror', e.message);
      devSpeak(job.text); // Notfall: Gerätestimme
    });
  }

  /* ---------- öffentliche Sprechfunktionen ---------- */
  function say(text) {
    if (!S().speak || !text) return;
    pending += (pending && !/\s$/.test(pending) ? ' ' : '') + text;
    pump();
  }
  function begin() { streaming = true; el.first = true; el.prev = ''; }
  function feed(delta) {
    if (!S().speak) return;
    pending += delta;
    pump();
  }
  function flush() { streaming = false; pump(); endIfIdle(); }
  function stop() {
    gen++; pending = ''; streaming = false; busy = false;
    el.jobs = []; el.playing = false; el.prev = ''; el.first = true;
    clearInterval(keepAlive);
    if (synth) synth.cancel();
    if (el.audio) { try { el.audio.pause(); } catch (e) {} }
    if (speaking) { speaking = false; emit('speakend'); }
  }
  function silentWav() {
    var n = 800, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    function w(o, str) { for (var i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); }
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 16000, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }
  function unlock() {
    if (synth) { try { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); } catch (e) {} }
    try { var a = elAudio(); a.src = silentWav(); a.volume = 0; var p = a.play(); if (p && p.then) p.then(function () { a.pause(); a.volume = 1; }, function () { a.volume = 1; }); } catch (e) {}
  }
  function testEleven(voice) {
    var s = S();
    return elFetch('Guten Tag, Sir. Ich bin J.A.R.V.I.S. Alle Systeme laufen innerhalb normaler Parameter. Wie kann ich Ihnen heute helfen?', '').then(function (blob) {
      var a = elAudio(); a.src = URL.createObjectURL(blob); a.volume = 1; return a.play();
    });
  }

  /* ---------- Zuhören ---------- */
  var rec = null, listening = false, wakeMode = false, wantWake = false, awaitingCommand = false, manual = false;
  function makeRec(continuous) {
    var r = new SR();
    r.lang = 'de-DE'; r.interimResults = true; r.continuous = continuous; r.maxAlternatives = 1;
    return r;
  }
  function listenOnce() {
    if (!SR) { emit('error', 'nosupport'); return; }
    stopRec(); stop();
    manual = true;
    rec = makeRec(false);
    var finalText = '';
    rec.onstart = function () { listening = true; emit('listenstart'); };
    rec.onresult = function (e) {
      var interim = '';
      for (var i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript;
        else interim += e.results[i][0].transcript;
      }
      emit('interim', (finalText + ' ' + interim).trim());
    };
    rec.onerror = function (e) { emit('error', e.error || 'error'); };
    rec.onend = function () {
      listening = false; manual = false; rec = null;
      emit('listenend');
      var t = finalText.trim();
      if (t) emit('command', t);
      if (wantWake) setTimeout(startWake, 400);
    };
    try { rec.start(); } catch (e) { emit('error', 'start'); }
  }
  function startWake() {
    if (!SR || !wantWake || manual || speaking || listening) return;
    wakeMode = true;
    rec = makeRec(true);
    rec.onstart = function () { listening = true; emit('wakestart'); };
    rec.onresult = function (e) {
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var txt = e.results[i][0].transcript.trim();
        if (!e.results[i].isFinal) {
          if (awaitingCommand || /jarvis|jervis|scharvis/i.test(txt)) emit('interim', txt);
          continue;
        }
        var m = txt.match(/^(.*?)(jarvis|jervis|dscharvis|tscharvis|charvis)[,.!?\s]*(.*)$/i);
        if (awaitingCommand) { awaitingCommand = false; if (txt) emit('command', txt); }
        else if (m) {
          var cmd = m[3].trim();
          if (cmd.length > 1) emit('command', cmd);
          else { awaitingCommand = true; emit('wake'); }
        }
      }
    };
    rec.onerror = function (e) {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { wantWake = false; emit('error', e.error); }
    };
    rec.onend = function () {
      listening = false; wakeMode = false; rec = null; emit('wakeend');
      if (wantWake && !speaking && !manual) setTimeout(startWake, 600);
    };
    try { rec.start(); } catch (e) {}
  }
  function stopRec() {
    if (rec) { try { rec.onend = null; rec.abort(); } catch (e) {} rec = null; }
    if (listening) { listening = false; emit(wakeMode ? 'wakeend' : 'listenend'); }
    wakeMode = false; manual = false;
  }
  function setWake(onOff) {
    wantWake = !!onOff && !!SR;
    if (wantWake) startWake(); else if (wakeMode) stopRec();
  }
  on('speakstart', function () { if (wakeMode) stopRec(); });
  on('speakend', function () { if (wantWake) setTimeout(startWake, 500); });

  return {
    on: on, say: say, begin: begin, feed: feed, flush: flush, stop: stop, unlock: unlock, testEleven: testEleven,
    voices: function () { return voices; }, pickVoice: pickVoice,
    isSpeaking: function () { return speaking; }, isListening: function () { return listening && !wakeMode; },
    canListen: function () { return !!SR; }, canSpeak: function () { return !!synth; },
    listenOnce: listenOnce, cancelListen: stopRec, setWake: setWake,
    expectCommand: function () { awaitingCommand = true; }
  };
})();
