/* core: DOM helpers, Supabase client, storage (IndexedDB + localStorage), settings, account */
(function () {
  const cfg = window.SHMSW_CONFIG;
  const S = (window.S = { cfg, ev: new EventTarget(), tools: {}, ui: {} });

  /* ---- DOM ---- */
  S.$ = (s, r = document) => r.querySelector(s);
  S.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  function append(el, kids) {
    for (const k of kids.flat(Infinity)) { if (k == null || k === false) continue; el.append(k instanceof Node ? k : document.createTextNode(String(k))); }
  }
  S.h = function h(tag, attrs, ...kids) {
    const el = document.createElement(tag); let value;
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v; else if (k === 'value') value = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
    }
    append(el, kids); if (value !== undefined) el.value = value; return el;
  };
  S.ev = new EventTarget();
  const NS = 'http://www.w3.org/2000/svg';
  S.svg = (tag, attrs, ...kids) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v); append(el, kids); return el; };
  const ICONS = {
    send: 'M22 2 11 13 M22 2l-7 20-4-9-9-4z', stop: 'M6 6h12v12H6z', plus: 'M12 5v14 M5 12h14', x: 'M18 6 6 18 M6 6l12 12', mic: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3z M19 11a7 7 0 0 1-14 0 M12 18v4',
    file: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5', folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    play: 'M6 4l14 8-14 8z', trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13', edit: 'M4 20h4L19 9l-4-4L4 16z', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
    clock: 'M12 7v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z', chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.4A8 8 0 1 1 21 12z', code: 'M8 7l-5 5 5 5 M16 7l5 5-5 5 M14 4l-4 16', upload: 'M12 16V4 M7 9l5-5 5 5 M4 20h16', download: 'M12 4v12 M7 11l5 5 5-5 M4 20h16',
    copy: 'M9 9h10v12H9z M5 15V3h10', check: 'M5 13l4 4L19 7', undo: 'M9 14 4 9l5-5 M4 9h11a5 5 0 0 1 0 10h-3', chevron: 'M9 6l6 6-6 6', speaker: 'M11 5 6 9H3v6h3l5 4z M16 9a4 4 0 0 1 0 6 M19 6a8 8 0 0 1 0 12', clip: 'M21 12l-9 9a5 5 0 0 1-7-7l9-9a3 3 0 0 1 4 4l-9 9a1 1 0 0 1-2-2l8-8',
    menu: 'M4 6h16 M4 12h16 M4 18h16', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0', zip: 'M6 2h8l4 4v16H6z M10 6h2 M10 10h2 M10 14h2', bolt: 'M13 2 4 14h7l-1 8 9-12h-7z', search: 'M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16z M21 21l-4.3-4.3',
  };
  S.icon = (name) => S.svg('svg', { class: 'i', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, S.svg('path', { d: ICONS[name] || ICONS.file }));
  S.logo = (size = 32) => S.svg('svg', { viewBox: '0 0 1000 1000', width: size, height: size, 'aria-hidden': 'true' },
    S.svg('rect', { width: 1000, height: 1000, rx: 223, fill: '#0D1C45' }), S.svg('rect', { x: 274, y: 400.3, width: 99.7, height: 200.1, rx: 49.8, fill: '#2D92D8' }),
    S.svg('rect', { x: 452.7, y: 244.8, width: 99.8, height: 511.7, rx: 49.9, fill: '#FFFFFF' }), S.svg('rect', { x: 630.8, y: 336.1, width: 100.4, height: 329.7, rx: 50.2, fill: '#F37A29' }));
  S.toast = (msg, bad) => { const t = S.h('div', { class: 'toast' + (bad ? ' bad' : '') }, msg); S.$('#toasts').append(t); setTimeout(() => t.remove(), bad ? 6000 : 2800); };
  S.fmt = (n) => new Intl.NumberFormat('en-US').format(Math.round(Number(n) || 0));
  S.uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  S.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  S.esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /* generic modal: S.dialog({title, body(Node), footer([Node]), wide}) -> {close} */
  S.dialog = function ({ title, body, footer, onClose }) {
    const dlg = S.h('dialog', null, S.h('div', { class: 'dlg' },
      S.h('div', { class: 'dlg-h' }, S.h('h2', null, title), S.h('button', { class: 'btn icon ghost', 'aria-label': 'إغلاق', onclick: () => dlg.close() }, S.icon('x'))),
      S.h('div', { class: 'dlg-b' }, body), footer && S.h('div', { class: 'dlg-f' }, footer)));
    dlg.addEventListener('close', () => { dlg.remove(); onClose && onClose(); });
    document.body.append(dlg); dlg.showModal();
    return { el: dlg, close: () => dlg.close() };
  };
  S.confirm = (title, text, okLabel = 'تأكيد', danger = false) => new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    const d = S.dialog({ title, body: S.h('p', null, text), onClose: () => fin(false),
      footer: [S.h('button', { class: 'btn', onclick: () => d.close() }, 'إلغاء'), S.h('button', { class: 'btn ' + (danger ? 'accent' : 'primary'), onclick: () => { fin(true); d.close(); } }, okLabel)] });
  });
  S.prompt = (title, label, value = '') => new Promise((res) => {
    let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
    const inp = S.h('input', { type: 'text', value, dir: 'ltr' });
    const ok = () => { fin(inp.value.trim() || null); d.close(); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); });
    const d = S.dialog({ title, body: S.h('div', { class: 'field' }, S.h('label', null, label), inp), onClose: () => fin(null),
      footer: [S.h('button', { class: 'btn', onclick: () => d.close() }, 'إلغاء'), S.h('button', { class: 'btn primary', onclick: ok }, 'موافق')] });
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
  });

  /* ---- Supabase ---- */
  S.sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  S.token = async () => { const { data } = await S.sb.auth.getSession(); return data?.session?.access_token || null; };
  const ERR = [[/invalid.*(login|credential)/i, 'اسم المستخدم أو كلمة المرور غير صحيحة'], [/jwt|session/i, 'انتهت الجلسة، سجّل الدخول من جديد'], [/failed to fetch|networkerror|load failed/i, 'تعذّر الاتصال بالإنترنت']];
  S.errMsg = (e) => { const m = (e && (e.message || e.error_description)) || String(e); for (const [re, t] of ERR) if (re.test(m)) return t; return m; };
  S.authCall = async (body, token) => {
    const headers = { 'content-type': 'application/json', apikey: cfg.supabaseKey }; if (token) headers.authorization = `Bearer ${token}`;
    const res = await fetch(`${cfg.supabaseUrl}/functions/v1/shmsw-admin-auth`, { method: 'POST', headers, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({})); if (!res.ok) throw new Error(j?.error?.message || `خطأ ${res.status}`); return j;
  };
  S.fn = async (name, body, signal) => {
    const t = await S.token();
    const res = await fetch(`${cfg.supabaseUrl}/functions/v1/${name}`, { method: 'POST', signal, headers: { 'content-type': 'application/json', apikey: cfg.supabaseKey, authorization: `Bearer ${t}` }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({})); if (!res.ok) { const e = new Error(j?.error?.message || `خطأ ${res.status}`); e.code = j?.error?.code; throw e; } return j;
  };

  /* ---- local settings ---- */
  const DEF = { theme: 'system', fontScale: 1, editorFont: 14, minimap: false, wrap: true, persona: '', callName: '', replyLen: 'normal', approve: 1, speak: false, shareFile: true, shareTree: true, model: '', voiceMode: 'browser', autosave: true };
  const loadSet = () => { try { return { ...DEF, ...JSON.parse(localStorage.getItem('shc_settings') || '{}') }; } catch { return { ...DEF }; } };
  S.set = loadSet();
  S.setPref = (k, v) => { S.set[k] = v; try { localStorage.setItem('shc_settings', JSON.stringify(S.set)); } catch {} S.ev.dispatchEvent(new CustomEvent('pref', { detail: k })); };
  S.applyLook = () => {
    const r = document.documentElement;
    if (S.set.theme === 'system') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', S.set.theme);
    r.style.setProperty('--fs', Math.round(15 * S.set.fontScale) + 'px');
  };
  S.isDark = () => S.set.theme === 'dark' || (S.set.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);

  /* ---- IndexedDB ---- */
  const dbp = new Promise((res, rej) => {
    const r = indexedDB.open('shmsw-code', 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('files', { keyPath: 'k' }).createIndex('pid', 'pid'); d.createObjectStore('projects', { keyPath: 'id' }); d.createObjectStore('chats', { keyPath: 'id' }); d.createObjectStore('kv', { keyPath: 'k' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = async (store, mode, fn) => { const d = await dbp; return new Promise((res, rej) => { const t = d.transaction(store, mode); const out = fn(t.objectStore(store)); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); };
  S.db = {
    put: (store, v) => tx(store, 'readwrite', (s) => s.put(v)),
    del: (store, k) => tx(store, 'readwrite', (s) => s.delete(k)),
    get: (store, k) => tx(store, 'readonly', (s) => s.get(k)),
    all: (store) => tx(store, 'readonly', (s) => s.getAll()),
    byPid: async (pid) => { const d = await dbp; return new Promise((res, rej) => { const r = d.transaction('files').objectStore('files').index('pid').getAll(pid); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
    clear: (store) => tx(store, 'readwrite', (s) => s.clear()),
  };
  S.kvGet = async (k, d) => (await S.db.get('kv', k))?.v ?? d;
  S.kvSet = (k, v) => S.db.put('kv', { k, v });

  /* ---- account ---- */
  S.me = null;
  S.signOut = async () => { await S.sb.auth.signOut(); };
})();
