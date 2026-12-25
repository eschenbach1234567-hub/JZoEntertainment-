/* Freier Sprachmodus (wie ein Telefongespräch):
   Mikrofon bleibt offen, eine Sprach-Erkennung auf dem Gerät merkt, wann gesprochen wird
   und wann eine Pause kommt. Jeder fertige Satz wird an ElevenLabs „Speech to Text“
   geschickt (genauer als die iPhone-Erkennung) und dann an Jarvis übergeben.
   Während Jarvis spricht, kann man ihm ins Wort fallen (lauter sprechen). */
var Voice = (function () {
  var ctx = null, stream = null, src = null, proc = null, running = false;
  var listeners = {};
  function on(ev, f) { (listeners[ev] = listeners[ev] || []).push(f); }
  function emit(ev, a) { (listeners[ev] || []).forEach(function (f) { try { f(a); } catch (e) { console.error(e); } }); }

  var noise = 0.006, speaking = false, voiced = 0, silentMs = 0, speechMs = 0, bargeMs = 0;
  var pre = [], chunks = [], rate = 48000, paused = false;
  var FRAME = 2048, PRE_FRAMES = 8;

  function opts() {
    var s = Store.settings();
    return { pause: s.vadPause || 900, sens: s.vadSens || 1 };
  }

  function start() {
    if (running) return Promise.resolve();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error('Dieses Gerät erlaubt keinen Mikrofonzugriff im Browser.'));
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) {}
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
      .then(function (st) {
        stream = st;
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') ctx.resume();
        rate = ctx.sampleRate;
        src = ctx.createMediaStreamSource(stream);
        proc = ctx.createScriptProcessor(FRAME, 1, 1);
        proc.onaudioprocess = onFrame;
        src.connect(proc);
        var mute = ctx.createGain(); mute.gain.value = 0; proc.connect(mute); mute.connect(ctx.destination);
        running = true; reset(); emit('state', 'listen');
      });
  }
  function stop() {
    running = false;
    try { if (proc) { proc.disconnect(); proc.onaudioprocess = null; } if (src) src.disconnect(); } catch (e) {}
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
    if (ctx) { try { ctx.close(); } catch (e) {} }
    ctx = stream = src = proc = null;
    try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch (e) {}
    emit('state', 'off');
  }
  function reset() { speaking = false; voiced = 0; silentMs = 0; speechMs = 0; bargeMs = 0; chunks = []; }

  function onFrame(e) {
    if (!running) return;
    var d = e.inputBuffer.getChannelData(0), sum = 0;
    for (var i = 0; i < d.length; i++) sum += d[i] * d[i];
    var rms = Math.sqrt(sum / d.length), ms = d.length / rate * 1000, o = opts();
    var copy = new Float32Array(d);
    var thr = Math.max(noise * 3.2, 0.012) / o.sens;
    emit('level', Math.min(1, rms / 0.12));

    // Jarvis spricht gerade → nur auf deutliches Dazwischenreden reagieren
    if (Speech.isSpeaking()) {
      if (Store.settings().bargeIn === false) { pushPre(copy); return; }
      if (rms > Math.max(thr * 2.6, 0.045)) { bargeMs += ms; if (bargeMs > 260) { bargeMs = 0; emit('barge'); speaking = true; chunks = pre.slice(); voiced = 2; silentMs = 0; speechMs = 0; } }
      else bargeMs = Math.max(0, bargeMs - ms);
      if (!speaking) { pushPre(copy); return; }
    }
    if (paused && !speaking) { pushPre(copy); return; }

    if (!speaking) {
      if (rms > thr) { if (++voiced >= 2) { speaking = true; chunks = pre.slice(); silentMs = 0; speechMs = 0; emit('state', 'hear'); } }
      else { voiced = 0; noise = noise * 0.96 + rms * 0.04; }
      pushPre(copy);
      if (!speaking) return;
    }
    chunks.push(copy); speechMs += ms;
    if (rms < thr * 0.75) silentMs += ms; else silentMs = 0;
    if (silentMs >= o.pause || speechMs > 30000) {
      var parts = chunks; reset();
      if (speechMs - silentMs > 300 || parts.length * ms - o.pause > 350) finish(parts);
      else emit('state', 'listen');
    }
  }
  function pushPre(f) { pre.push(f); if (pre.length > PRE_FRAMES) pre.shift(); }

  /* Aufnahme → 16-kHz-WAV → ElevenLabs Speech-to-Text */
  function finish(parts) {
    var len = 0; parts.forEach(function (p) { len += p.length; });
    var all = new Float32Array(len), o = 0;
    parts.forEach(function (p) { all.set(p, o); o += p.length; });
    var wav = toWav(all, rate, 16000);
    emit('state', 'transcribe');
    var fd = new FormData();
    fd.append('model_id', 'scribe_v1');
    fd.append('tag_audio_events', 'false');
    fd.append('file', new Blob([wav], { type: 'audio/wav' }), 'sprache.wav');
    fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': Store.elevenKey() }, body: fd })
      .then(function (r) {
        if (!r.ok) return r.text().then(function (t) { throw new Error('Spracherkennung (ElevenLabs) Fehler ' + r.status + (r.status === 401 ? ': Schlüssel hat keine Berechtigung für „Speech to Text“' : '') + ' ' + t.slice(0, 100)); });
        return r.json();
      })
      .then(function (j) {
        var t = String(j.text || '').replace(/\((?:[^)]{0,30})\)|\[(?:[^\]]{0,30})\]/g, ' ').replace(/\s+/g, ' ').trim();
        if (t.replace(/[^a-zA-ZäöüÄÖÜß0-9]/g, '').length < 2) { emit('state', 'listen'); return; }
        emit('text', t);
      }, function (e) { emit('error', e.message); emit('state', 'listen'); });
  }
  function toWav(data, from, to) {
    var ratio = from / to, n = Math.floor(data.length / ratio), out = new Int16Array(n);
    for (var i = 0; i < n; i++) {
      var a = Math.floor(i * ratio), b = Math.min(data.length, Math.floor((i + 1) * ratio)), s = 0;
      for (var k = a; k < b; k++) s += data[k];
      var v = s / Math.max(1, b - a); v = Math.max(-1, Math.min(1, v * 1.4));
      out[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
    }
    var buf = new ArrayBuffer(44 + n * 2), dv = new DataView(buf);
    function w(o, s) { for (var i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); }
    w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, to, true); dv.setUint32(28, to * 2, true);
    dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 2, true);
    new Int16Array(buf, 44).set(out);
    return buf;
  }

  return {
    on: on, start: start, stop: stop,
    isRunning: function () { return running; },
    pause: function (p) { paused = !!p; if (p && !speaking) reset(); },
    available: function () { return !!Store.elevenKey() && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); },
    _finishForTest: finish
  };
})();
