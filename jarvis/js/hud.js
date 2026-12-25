/* HUD-Grafik: Hintergrund, Arc-Reaktor und Töne. */
var HUD = (function () {
  var state = 'idle', level = 0, target = 0, t0 = performance.now();
  var COLORS = {
    idle: [111, 243, 255], listen: [65, 255, 154], think: [255, 179, 71], speak: [111, 243, 255], error: [255, 92, 92]
  };
  var col = COLORS.idle.slice();

  function setState(s) { state = s; }
  function pulse(v) { target = Math.max(target, v); }

  /* ---------- Hintergrund ---------- */
  var bg = document.getElementById('bg'), bctx = bg.getContext('2d');
  var dots = [];
  function sizeBg() {
    var d = Math.min(window.devicePixelRatio || 1, 2);
    bg.width = innerWidth * d; bg.height = innerHeight * d;
    bctx.setTransform(d, 0, 0, d, 0, 0);
    dots = [];
    var n = Math.round(innerWidth * innerHeight / 14000);
    for (var i = 0; i < n; i++) dots.push({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, v: 0.1 + Math.random() * 0.35, r: Math.random() * 1.4 + 0.3 });
  }
  addEventListener('resize', sizeBg); sizeBg();

  function drawBg(t) {
    var w = innerWidth, h = innerHeight;
    var g = bctx.createRadialGradient(w / 2, h * 0.32, 10, w / 2, h * 0.32, Math.max(w, h) * 0.8);
    g.addColorStop(0, 'rgba(8,48,78,1)'); g.addColorStop(1, 'rgba(2,7,13,1)');
    bctx.fillStyle = g; bctx.fillRect(0, 0, w, h);
    // Gitter
    bctx.strokeStyle = 'rgba(111,243,255,0.045)'; bctx.lineWidth = 1;
    var s = 46, off = (t * 0.008) % s;
    bctx.beginPath();
    for (var x = -s + off; x < w; x += s) { bctx.moveTo(x, 0); bctx.lineTo(x, h); }
    for (var y = -s + off; y < h; y += s) { bctx.moveTo(0, y); bctx.lineTo(w, y); }
    bctx.stroke();
    // Partikel
    bctx.fillStyle = 'rgba(111,243,255,0.35)';
    dots.forEach(function (d) {
      d.y -= d.v; if (d.y < -4) { d.y = h + 4; d.x = Math.random() * w; }
      bctx.beginPath(); bctx.arc(d.x, d.y, d.r, 0, 6.283); bctx.fill();
    });
    // Scanlinie
    var sy = (t * 0.05) % (h + 200) - 100;
    var sg = bctx.createLinearGradient(0, sy - 60, 0, sy);
    sg.addColorStop(0, 'rgba(111,243,255,0)'); sg.addColorStop(1, 'rgba(111,243,255,0.05)');
    bctx.fillStyle = sg; bctx.fillRect(0, sy - 60, w, 60);
  }

  /* ---------- Reaktor ---------- */
  var rc = document.getElementById('reactor-canvas'), rctx = rc.getContext('2d');
  function rgba(a) { return 'rgba(' + (col[0] | 0) + ',' + (col[1] | 0) + ',' + (col[2] | 0) + ',' + a + ')'; }
  function arc(r, a0, a1, w, alpha) {
    rctx.beginPath(); rctx.arc(300, 300, r, a0, a1); rctx.lineWidth = w; rctx.strokeStyle = rgba(alpha); rctx.stroke();
  }
  function drawReactor(t) {
    var c = COLORS[state] || COLORS.idle;
    for (var i = 0; i < 3; i++) col[i] += (c[i] - col[i]) * 0.08;
    // Pegel
    if (state === 'speak') target = Math.max(target, 0.35 + 0.35 * Math.abs(Math.sin(t / 90)) * Math.random());
    if (state === 'think') target = Math.max(target, 0.25 + 0.15 * Math.sin(t / 160));
    if (state === 'listen') target = Math.max(target, 0.2 + 0.1 * Math.random());
    level += (target - level) * 0.25; target *= 0.9;

    rctx.clearRect(0, 0, 600, 600);
    var sec = t / 1000;
    // Glühen
    var glow = rctx.createRadialGradient(300, 300, 20, 300, 300, 290);
    glow.addColorStop(0, rgba(0.55 + level * 0.4)); glow.addColorStop(0.25, rgba(0.18 + level * 0.2)); glow.addColorStop(1, rgba(0));
    rctx.fillStyle = glow; rctx.beginPath(); rctx.arc(300, 300, 290, 0, 6.283); rctx.fill();

    // äußere Ringe mit Segmenten
    var rot = sec * (state === 'think' ? 1.6 : 0.35);
    for (var k = 0; k < 24; k++) {
      var a = rot + k * Math.PI / 12;
      arc(262, a, a + 0.2, 6, 0.55);
    }
    arc(276, 0, 6.283, 1, 0.35);
    var rot2 = -sec * (state === 'think' ? 2.4 : 0.6);
    arc(238, rot2, rot2 + 1.9, 3, 0.8); arc(238, rot2 + 3.14, rot2 + 5.0, 3, 0.8);
    arc(222, 0, 6.283, 1, 0.25);

    // Audio-Balken
    var bars = 64;
    for (var b = 0; b < bars; b++) {
      var ang = b / bars * 6.283 - Math.PI / 2;
      var wob = Math.sin(sec * 7 + b * 0.7) * 0.5 + Math.sin(sec * 3.3 + b * 1.9) * 0.5;
      var len = 8 + (level * 50) * (0.55 + 0.45 * wob);
      var r0 = 170, r1 = r0 + len;
      rctx.beginPath();
      rctx.moveTo(300 + Math.cos(ang) * r0, 300 + Math.sin(ang) * r0);
      rctx.lineTo(300 + Math.cos(ang) * r1, 300 + Math.sin(ang) * r1);
      rctx.lineWidth = 4; rctx.strokeStyle = rgba(0.45 + level * 0.5); rctx.stroke();
    }

    // Kern: Dreiecks-Struktur wie der Mark-VI-Reaktor
    arc(150, 0, 6.283, 3, 0.9);
    for (var s = 0; s < 10; s++) {
      var a2 = s * 0.6283 + sec * 0.15;
      rctx.save(); rctx.translate(300, 300); rctx.rotate(a2);
      rctx.fillStyle = rgba(0.25 + level * 0.3);
      rctx.fillRect(108, -9, 34, 18);
      rctx.restore();
    }
    var tri = 1 + level * 0.12;
    rctx.save(); rctx.translate(300, 300); rctx.rotate(-sec * 0.2); rctx.scale(tri, tri);
    rctx.beginPath();
    for (var p = 0; p < 3; p++) { var ap = p * 2.094 - Math.PI / 2; rctx.lineTo(Math.cos(ap) * 92, Math.sin(ap) * 92); }
    rctx.closePath(); rctx.lineWidth = 7; rctx.strokeStyle = rgba(0.95); rctx.stroke();
    rctx.restore();
    var core = rctx.createRadialGradient(300, 300, 0, 300, 300, 70);
    core.addColorStop(0, 'rgba(255,255,255,' + (0.95) + ')');
    core.addColorStop(0.35, rgba(0.85)); core.addColorStop(1, rgba(0));
    rctx.fillStyle = core; rctx.beginPath(); rctx.arc(300, 300, 70 + level * 18, 0, 6.283); rctx.fill();
  }

  function frame(t) {
    drawBg(t); drawReactor(t);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* ---------- Töne ---------- */
  var ac = null;
  function audio() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function beep(freqs, dur, vol, type) {
    if (!Store.settings().sfx) return;
    var a = audio(); if (!a) return;
    var now = a.currentTime;
    freqs.forEach(function (f, i) {
      var o = a.createOscillator(), g = a.createGain();
      o.type = type || 'sine'; o.frequency.value = f;
      var st = now + i * dur * 0.8;
      g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(vol || 0.06, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
      o.connect(g).connect(a.destination); o.start(st); o.stop(st + dur + 0.02);
    });
  }
  var sfx = {
    boot: function () { beep([220, 330, 440, 660, 880], 0.14, 0.05, 'triangle'); },
    listen: function () { beep([880, 1320], 0.08, 0.05); },
    done: function () { beep([1320, 880], 0.07, 0.04); },
    alarm: function () { beep([988, 740, 988, 740, 988, 740], 0.22, 0.12, 'square'); },
    err: function () { beep([300, 200], 0.15, 0.06, 'sawtooth'); }
  };

  return { setState: setState, pulse: pulse, sfx: sfx, unlockAudio: audio };
})();
