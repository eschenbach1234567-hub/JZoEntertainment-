/* Fähigkeiten von Jarvis – werden vom lokalen Modus UND vom KI-Gehirn benutzt. */
var Skills = (function () {
  var WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  var MO = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  function two(n) { return (n < 10 ? '0' : '') + n; }
  function timeStr(d) { d = d || new Date(); return d.getHours() + ':' + two(d.getMinutes()); }
  function dateStr(d) { d = d || new Date(); return WD[d.getDay()] + ', ' + d.getDate() + '. ' + MO[d.getMonth()] + ' ' + d.getFullYear(); }

  var APPS = {
    jam: { name: 'JZo Jam Studio', url: '../app/' },
    video: { name: 'JZo Video AI', url: '../video/' },
    kamera: { name: 'M1993 Kamera', url: '../kamera/' },
    world: { name: 'JZo World', url: '../game/' },
    website: { name: 'JZo Entertainment Website', url: '../' },
    admin: { name: 'Admin-Bereich der Website', url: 'https://jzoenterteinmentweb.netlify.app/admin/' },
    instagram: { name: 'Instagram', url: 'https://www.instagram.com/jzoentertainment' },
    youtube: { name: 'YouTube', url: 'https://www.youtube.com/@JZoEntertainment' },
    maps: { name: 'Karten', url: 'https://maps.apple.com/' }
  };

  /* ---------- Wetter (Open-Meteo, kostenlos, ohne Schlüssel) ---------- */
  var WMO = {
    0: ['klar', '☀️'], 1: ['überwiegend klar', '🌤️'], 2: ['teilweise bewölkt', '⛅'], 3: ['bedeckt', '☁️'],
    45: ['neblig', '🌫️'], 48: ['Reifnebel', '🌫️'], 51: ['leichter Nieselregen', '🌦️'], 53: ['Nieselregen', '🌦️'], 55: ['starker Nieselregen', '🌧️'],
    56: ['gefrierender Niesel', '🌧️'], 57: ['gefrierender Niesel', '🌧️'], 61: ['leichter Regen', '🌦️'], 63: ['Regen', '🌧️'], 65: ['starker Regen', '🌧️'],
    66: ['gefrierender Regen', '🌧️'], 67: ['gefrierender Regen', '🌧️'], 71: ['leichter Schneefall', '🌨️'], 73: ['Schneefall', '🌨️'], 75: ['starker Schneefall', '❄️'],
    77: ['Schneegriesel', '🌨️'], 80: ['leichte Schauer', '🌦️'], 81: ['Schauer', '🌧️'], 82: ['heftige Schauer', '⛈️'],
    85: ['Schneeschauer', '🌨️'], 86: ['starke Schneeschauer', '❄️'], 95: ['Gewitter', '⛈️'], 96: ['Gewitter mit Hagel', '⛈️'], 99: ['schweres Gewitter mit Hagel', '⛈️']
  };
  function wmo(c) { return WMO[c] || ['unbekannt', '🌡️']; }
  function getJSON(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }
  function geoPos() {
    return new Promise(function (res, rej) {
      if (!navigator.geolocation) return rej(new Error('kein GPS'));
      navigator.geolocation.getCurrentPosition(function (p) { res({ lat: p.coords.latitude, lon: p.coords.longitude, name: 'deinem Standort' }); },
        function (e) { rej(e); }, { timeout: 8000, maximumAge: 30 * 60e3 });
    });
  }
  function geocode(q) {
    return getJSON('https://geocoding-api.open-meteo.com/v1/search?count=1&language=de&format=json&name=' + encodeURIComponent(q))
      .then(function (j) {
        if (!j.results || !j.results.length) throw new Error('Ort „' + q + '“ nicht gefunden');
        var r = j.results[0]; return { lat: r.latitude, lon: r.longitude, name: r.name };
      });
  }
  var lastWeather = null;
  function weather(place) {
    var city = (place || Store.settings().city || '').trim();
    var loc = city ? geocode(city) : geoPos().catch(function () { return geocode('Eschenbach'); });
    return loc.then(function (L) {
      return getJSON('https://api.open-meteo.com/v1/forecast?latitude=' + L.lat + '&longitude=' + L.lon +
        '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m,precipitation' +
        '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=auto&forecast_days=4')
        .then(function (j) {
          var c = j.current, d = j.daily;
          var out = {
            ort: L.name, temperatur: Math.round(c.temperature_2m), gefuehlt: Math.round(c.apparent_temperature),
            zustand: wmo(c.weather_code)[0], icon: wmo(c.weather_code)[1], wind_kmh: Math.round(c.wind_speed_10m),
            luftfeuchte: c.relative_humidity_2m,
            tage: d.time.map(function (t, i) {
              return { datum: t, tag: i === 0 ? 'Heute' : WD[new Date(t + 'T12:00').getDay()].slice(0, 2), max: Math.round(d.temperature_2m_max[i]), min: Math.round(d.temperature_2m_min[i]),
                zustand: wmo(d.weather_code[i])[0], icon: wmo(d.weather_code[i])[1], regen_prozent: d.precipitation_probability_max ? d.precipitation_probability_max[i] : null };
            }),
            sonnenaufgang: d.sunrise && d.sunrise[0] ? d.sunrise[0].slice(11) : null,
            sonnenuntergang: d.sunset && d.sunset[0] ? d.sunset[0].slice(11) : null
          };
          lastWeather = out; emit('weather', out);
          return out;
        });
    });
  }
  function weatherText(w) {
    var h = w.tage[0];
    return 'In ' + w.ort + ' hat es gerade ' + w.temperatur + ' Grad, ' + w.zustand +
      (Math.abs(w.gefuehlt - w.temperatur) >= 3 ? ', gefühlt ' + w.gefuehlt + ' Grad' : '') +
      '. Heute zwischen ' + h.min + ' und ' + h.max + ' Grad' +
      (h.regen_prozent != null ? ', Regenrisiko ' + h.regen_prozent + ' Prozent' : '') + '.';
  }

  /* ---------- Timer & Erinnerungen ---------- */
  var listeners = {};
  function on(ev, f) { (listeners[ev] = listeners[ev] || []).push(f); }
  function emit(ev, a) { (listeners[ev] || []).forEach(function (f) { try { f(a); } catch (e) { console.error(e); } }); }
  var handles = {};
  function arm(t) {
    var ms = t.due - Date.now();
    clearTimeout(handles[t.id]);
    handles[t.id] = setTimeout(function () { fire(t.id); }, Math.max(0, Math.min(ms, 2147483000)));
  }
  function fire(id) {
    var list = Store.timers(), t = list.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    if (t.due - Date.now() > 1000) return arm(t);
    Store.saveTimers(list.filter(function (x) { return x.id !== id; }));
    emit('timers'); emit('alarm', t);
  }
  function addTimer(seconds, label, kind) {
    seconds = Math.max(1, Math.round(Number(seconds) || 0));
    var t = { id: Store.uid(), kind: kind || 'timer', label: label || (kind === 'reminder' ? 'Erinnerung' : 'Timer'), due: Date.now() + seconds * 1000, len: seconds };
    var list = Store.timers(); list.push(t); Store.saveTimers(list); arm(t); emit('timers');
    return t;
  }
  function addReminderAt(date, text) {
    var s = (date.getTime() - Date.now()) / 1000;
    if (s < 1) s = 1;
    return addTimer(s, text, 'reminder');
  }
  function cancelTimer(q) {
    var list = Store.timers(), keep = [], gone = [];
    list.forEach(function (t) {
      var hit = !q || q === 'alle' || t.id === q || t.label.toLowerCase().indexOf(String(q).toLowerCase()) >= 0;
      (hit ? gone : keep).push(t);
    });
    gone.forEach(function (t) { clearTimeout(handles[t.id]); });
    Store.saveTimers(keep); emit('timers');
    return gone;
  }
  function restore() { Store.timers().forEach(arm); }
  function dur(s) {
    s = Math.round(s); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60, p = [];
    if (h) p.push(h + (h === 1 ? ' Stunde' : ' Stunden'));
    if (m) p.push(m + (m === 1 ? ' Minute' : ' Minuten'));
    if (x && !h) p.push(x + (x === 1 ? ' Sekunde' : ' Sekunden'));
    return p.join(' und ') || '0 Sekunden';
  }

  /* ---------- Wikipedia ---------- */
  function wikipedia(q) {
    return getJSON('https://de.wikipedia.org/w/api.php?action=opensearch&limit=1&namespace=0&format=json&origin=*&search=' + encodeURIComponent(q))
      .then(function (j) {
        var title = j[1] && j[1][0]; if (!title) throw new Error('Nichts gefunden zu „' + q + '“');
        return getJSON('https://de.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_')));
      }).then(function (s) {
        return { titel: s.title, text: s.extract, link: s.content_urls && s.content_urls.desktop ? s.content_urls.desktop.page : null };
      });
  }

  /* ---------- Rechnen ---------- */
  function calc(expr) {
    var e = String(expr).toLowerCase()
      .replace(/wieviel|wie viel|was ist|was sind|was ergibt|rechne|ergibt|bitte|\?|=/g, ' ')
      .replace(/(\d),(\d)/g, '$1.$2')
      .replace(/quadratwurzel aus|wurzel aus|wurzel von|wurzel/g, ' sqrt ')
      .replace(/hoch/g, '^').replace(/mal|x|×|\*/g, '*').replace(/geteilt durch|durch|÷|:/g, '/')
      .replace(/plus|und/g, '+').replace(/minus|weniger/g, '-').replace(/prozent von/g, '/100*').replace(/prozent|%/g, '/100')
      .replace(/klammer auf/g, '(').replace(/klammer zu/g, ')').replace(/\s+/g, '');
    if (!/^[0-9.+\-*/^()sqrt]+$/.test(e) || !/\d/.test(e)) throw new Error('Das kann ich nicht ausrechnen.');
    // eigener kleiner Rechner (kein eval)
    var i = 0;
    function peek() { return e[i]; }
    function num() {
      if (e.substr(i, 4) === 'sqrt') { i += 4; return Math.sqrt(factor()); }
      var m = e.slice(i).match(/^\d+(\.\d+)?/); if (!m) throw new Error('Rechenfehler');
      i += m[0].length; return parseFloat(m[0]);
    }
    function factor() {
      if (peek() === '-') { i++; return -factor(); }
      if (peek() === '+') { i++; return factor(); }
      var v;
      if (peek() === '(') { i++; v = expr2(); if (peek() === ')') i++; } else v = num();
      if (peek() === '^') { i++; v = Math.pow(v, factor()); }
      return v;
    }
    function term() { var v = factor(); while (peek() === '*' || peek() === '/') { var o = e[i++], r = factor(); v = o === '*' ? v * r : v / r; } return v; }
    function expr2() { var v = term(); while (peek() === '+' || peek() === '-') { var o = e[i++], r = term(); v = o === '+' ? v + r : v - r; } return v; }
    var v = expr2();
    if (i < e.length || !isFinite(v)) throw new Error('Das kann ich nicht ausrechnen.');
    return Math.round(v * 1e8) / 1e8;
  }
  function fmtNum(n) { return String(n).replace('.', ','); }

  return {
    APPS: APPS, on: on, timeStr: timeStr, dateStr: dateStr, dur: dur, WD: WD,
    weather: weather, weatherText: weatherText, lastWeather: function () { return lastWeather; },
    addTimer: addTimer, addReminderAt: addReminderAt, cancelTimer: cancelTimer, restoreTimers: restore,
    wikipedia: wikipedia, calc: calc, fmtNum: fmtNum
  };
})();
