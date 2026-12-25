/* Speicher – alles liegt nur auf diesem Gerät (localStorage). */
var Store = (function () {
  var P = 'jzo-jarvis-';
  function get(k, def) {
    try { var v = localStorage.getItem(P + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
  }
  function set(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) {} }
  function del(k) { try { localStorage.removeItem(P + k); } catch (e) {} }

  var DEFAULTS = {
    model: 'claude-opus-5-6', effort: 'low', web: true,
    name: 'Sir', voice: '', rate: 1.0, speak: true, wake: false, sfx: true, city: '',
    tts: 'device', elVoice: 'onwK4e9ZLuTAKqWW03F9', elModel: 'eleven_multilingual_v2',
    autonomy: 'ask', vadPause: 900, vadSens: 1, autoConvo: false, bargeIn: true
  };
  function settings() {
    var s = get('settings', {}), out = {};
    for (var k in DEFAULTS) out[k] = (k in s) ? s[k] : DEFAULTS[k];
    return out;
  }
  function saveSetting(k, v) { var s = get('settings', {}); s[k] = v; set('settings', s); }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  return {
    get: get, set: set, del: del, uid: uid,
    settings: settings, saveSetting: saveSetting,
    apiKey: function () { return get('key', ''); },
    setApiKey: function (k) { if (k) set('key', k); else del('key'); },

    elevenKey: function () { return get('elkey', ''); },
    setElevenKey: function (k) { if (k) set('elkey', k); else del('elkey'); },
    /* Konnektoren (MCP-Server): [{id, name, url, token, on}] – Tokens nur auf diesem Gerät */
    mcp: function () { return get('mcp', []); },
    saveMcp: function (l) { set('mcp', l); },

    notes: function () { return get('notes', []); },
    addNote: function (text) { var n = get('notes', []); var item = { id: uid(), text: text, at: Date.now() }; n.push(item); set('notes', n); return item; },
    delNote: function (id) { set('notes', get('notes', []).filter(function (x) { return x.id !== id; })); },
    clearNotes: function () { set('notes', []); },

    timers: function () { return get('timers', []); },
    saveTimers: function (t) { set('timers', t); },

    memory: function () { return get('memory', []); },
    addMemory: function (fact) { var m = get('memory', []); m.push({ id: uid(), text: fact, at: Date.now() }); set('memory', m); },
    delMemory: function (id) { set('memory', get('memory', []).filter(function (x) { return x.id !== id; })); },
    clearMemory: function () { set('memory', []); },

    /* Gesprächsverlauf: bleibt bis zu 6 Stunden erhalten, danach beginnt ein neues Gespräch. */
    chat: function () {
      var c = get('chat', null);
      if (!c || Date.now() - c.at > 6 * 3600e3) return null;
      return c;
    },
    saveChat: function (c) { c.at = Date.now(); set('chat', c); },
    clearChat: function () { del('chat'); }
  };
})();
