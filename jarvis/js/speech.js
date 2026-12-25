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

  /* Text bis zum letzten Satzende abschneiden (höchstens max Zeichen) */
  function takeSentences(max, all) {
    var t = pending;
    if (all) { var cut = t; if (cut.length > max) { var b = lastBoundary(cut.slice(0, max)); cut = b > 0 ? cut.slice(0, b) : cut.slice(0, max); } pending = t.slice(cut.length); return cut; }
    var b2 = lastBoundary(t.slice(0, max));
    if (b2 <= 0) return '';
    pending = t.slice(b2); return t.slice(0, b2);
  }
  function lastBoundary(t) {
    var re = /[.!?…](?=\s|$)|[:;](?=\s)/g, m, last = -1;
    while ((m = re.exec(t))) last = m.index + 1;
    return last;
  }

  function startSpeaking() { if (!speaking) { speaking = true; emit('speakstart'); } }
  function endIfIdle() {
    if (!busy && !pending.trim() && !streaming && speaking && !el.queue.length) { speaking = false; emit('speakend'); }
  }

  /* Nächsten Abschnitt sprechen */
  function pump() {
    if (busy) return;
    var first = !speaking;
    var text = takeSentences(first ? 220 : 420, !streaming);
    text = clean(text);
    if (!text) { if (!streaming && pending.trim()) { text = clean(pending); pending = ''; } }
    if (!text) { endIfIdle(); return; }
    startSpeaking();
    if (S().tts === 'eleven' && Store.elevenKey()) elSpeak(text);
    else devSpeak(text);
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
    u.rate = S().rate || 1; u.pitch = 0.95;
    u.onstart = function () { emit('utter', text); };
    u.onend = u.onerror = function () {
      clearInterval(keepAlive);
      if (my !== gen) return;
      busy = false; pump();
    };
    synth.speak(u);
    // Chrome bricht lange Sätze nach ~15 s ab – kleiner Trick dagegen
    clearInterval(keepAlive);
    if (v && /google/i.test(v.name)) keepAlive = setInterval(function () { if (synth.speaking) { synth.pause(); synth.resume(); } }, 12000);
  }

  /* ---------- ElevenLabs (Premium-Stimme, eigener Schlüssel) ---------- */
  var el = { audio: null, queue: [], prev: '' };
  function elAudio() {
    if (!el.audio) { el.audio = new Audio(); el.audio.preload = 'auto'; }
    return el.audio;
  }
  function elFetch(text, prev) {
    var s = S();
    return fetch('https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(s.elVoice || 'onwK4e9ZLuTAKqWW03F9') + '?output_format=mp3_44100_128', {
      method: 'POST',
      headers: { 'xi-api-key': Store.elevenKey(), 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({
        text: text, model_id: s.elModel || 'eleven_multilingual_v2', language_code: /multilingual_v2/.test(s.elModel) ? undefined : 'de',
        previous_text: prev || undefined,
        voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true, speed: Math.max(0.7, Math.min(1.2, s.rate || 1)) }
      })
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error('ElevenLabs ' + r.status + ': ' + t.slice(0, 160)); });
      return r.blob();
    });
  }
  function elSpeak(text) {
    busy = true;
    var my = gen;
    var job = elFetch(text, el.prev); el.prev = text;
    job.then(function (blob) {
      if (my !== gen) return;
      var a = elAudio(), url = URL.createObjectURL(blob);
      a.src = url; a.playbackRate = 1;
      emit('utter', text);
      a.onended = a.onerror = function () { URL.revokeObjectURL(url); if (my !== gen) return; busy = false; pump(); };
      var p = a.play(); if (p && p.catch) p.catch(function () { busy = false; devSpeak(text); });
      // während dieses Stück läuft, das nächste schon vorbereiten
    }, function (e) {
      if (my !== gen) return;
      emit('ttserror', e.message);
      devSpeak(text); // Notfall: Gerätestimme
    });
  }

  /* ---------- öffentliche Sprechfunktionen ---------- */
  function say(text) {
    if (!S().speak || !text) return;
    pending += (pending && !/\s$/.test(pending) ? ' ' : '') + text;
    pump();
  }
  function begin() { streaming = true; }
  function feed(delta) {
    if (!S().speak) return;
    pending += delta;
    if (!busy) pump();
  }
  function flush() { streaming = false; if (!busy) pump(); else endIfIdle(); }
  function stop() {
    gen++; pending = ''; streaming = false; busy = false; el.prev = '';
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
    // iOS: Audio-Element im Fingertipp einmal starten, damit es später abspielen darf
    try { var a = elAudio(); a.src = silentWav(); a.volume = 0; var p = a.play(); if (p && p.then) p.then(function () { a.pause(); a.volume = 1; }, function () { a.volume = 1; }); } catch (e) {}
  }
  function testEleven() {
    return elFetch('Guten Tag. Alle Systeme sind bereit.', '').then(function (blob) {
      var a = elAudio(); a.src = URL.createObjectURL(blob); return a.play();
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
