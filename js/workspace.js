/* workspace: virtual file system (IndexedDB), explorer, Monaco editor with tabs, preview and sandboxed JS runner */
(function () {
  const { h, icon } = S;
  const ws = (S.ws = { pid: null, projects: [], files: new Map(), dirs: new Set(), tabs: [], cur: null, models: new Map(), expanded: new Set(['']), history: [], editor: null, monaco: null, sel: '' });

  /* ---------- paths ---------- */
  ws.norm = (p) => {
    let s = String(p || '').trim().replace(/\\/g, '/').replace(/^\.?\/+/, '').replace(/\/+$/, '').replace(/\/{2,}/g, '/');
    if (!s || s.split('/').some((x) => x === '..' || x === '.' || x === '')) throw new Error('مسار غير صالح: ' + p);
    if (s.length > 200) throw new Error('المسار طويل');
    return s;
  };
  const dirOf = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
  const baseOf = (p) => p.slice(p.lastIndexOf('/') + 1);
  const extOf = (p) => (baseOf(p).includes('.') ? baseOf(p).split('.').pop().toLowerCase() : '');
  const IMG = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp']);
  ws.isBin = (p) => IMG.has(extOf(p));
  ws.baseOf = baseOf; ws.dirOf = dirOf; ws.extOf = extOf;
  const LANG = { js: 'javascript', mjs: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript', json: 'json', html: 'html', htm: 'html', css: 'css', scss: 'scss', md: 'markdown', py: 'python', java: 'java', kt: 'kotlin', c: 'c', h: 'c', cpp: 'cpp', cs: 'csharp', go: 'go', rs: 'rust', rb: 'ruby', php: 'php', sh: 'shell', bash: 'shell', sql: 'sql', yml: 'yaml', yaml: 'yaml', xml: 'xml', svg: 'xml', swift: 'swift', lua: 'lua', txt: 'plaintext', toml: 'ini', ini: 'ini', dart: 'dart' };
  ws.langOf = (p) => LANG[extOf(p)] || 'plaintext';

  /* ---------- projects ---------- */
  const STARTER = {
    'index.html': '<!doctype html>\n<html lang="ar" dir="rtl">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>مشروعي</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <h1>أهلاً من shmsw code</h1>\n  <button id="btn">اضغط</button>\n  <p id="out"></p>\n  <script src="script.js"></script>\n</body>\n</html>\n',
    'style.css': 'body { font-family: system-ui, sans-serif; text-align: center; padding: 40px; background: #0d1c45; color: #fff; }\nbutton { background: #f37a29; color: #fff; border: 0; border-radius: 10px; padding: 10px 22px; font-size: 1rem; cursor: pointer; }\n',
    'script.js': "let n = 0;\ndocument.getElementById('btn').addEventListener('click', () => {\n  n++;\n  document.getElementById('out').textContent = 'ضغطت ' + n + ' مرة';\n  console.log('click', n);\n});\n",
  };
  ws.init = async () => {
    ws.projects = await S.db.all('projects');
    if (!ws.projects.length) { const id = await ws.newProject('مشروعي الأول', true); ws.pid = id; }
    const last = localStorage.getItem('shc_pid');
    ws.pid = ws.projects.find((p) => p.id === last)?.id || ws.projects[0].id;
    await ws.load();
  };
  ws.newProject = async (name, starter) => {
    const p = { id: S.uid(), name: name || 'مشروع جديد', created: Date.now() };
    await S.db.put('projects', p); ws.projects = await S.db.all('projects');
    if (starter) for (const [k, v] of Object.entries(STARTER)) await S.db.put('files', { k: p.id + '/' + k, pid: p.id, path: k, content: v, dir: false, t: Date.now() });
    return p.id;
  };
  ws.load = async () => {
    localStorage.setItem('shc_pid', ws.pid);
    for (const m of ws.models.values()) m.dispose();
    ws.models.clear(); ws.tabs = []; ws.cur = null; ws.files.clear(); ws.dirs.clear(); ws.history = [];
    for (const r of await S.db.byPid(ws.pid)) { if (r.dir) ws.dirs.add(r.path); else ws.files.set(r.path, { content: r.content, bin: !!r.bin }); }
    const first = ws.files.has('index.html') ? 'index.html' : [...ws.files.keys()].sort()[0];
    S.ev.dispatchEvent(new Event('ws:reload'));
    if (first && !ws.isBin(first)) ws.open(first);
  };
  ws.switchProject = async (id) => { ws.pid = id; await ws.load(); };
  ws.deleteProject = async (id) => {
    for (const r of await S.db.byPid(id)) await S.db.del('files', r.k);
    await S.db.del('projects', id); ws.projects = await S.db.all('projects');
    if (!ws.projects.length) await ws.newProject('مشروعي الأول', true), (ws.projects = await S.db.all('projects'));
    if (ws.pid === id) { ws.pid = ws.projects[0].id; await ws.load(); } else S.ev.dispatchEvent(new Event('ws:tree'));
  };
  ws.renameProject = async (id, name) => { const p = ws.projects.find((x) => x.id === id); p.name = name; await S.db.put('projects', p); S.ev.dispatchEvent(new Event('ws:tree')); };

  /* ---------- files ---------- */
  const persist = (path) => { const f = ws.files.get(path); return S.db.put('files', { k: ws.pid + '/' + path, pid: ws.pid, path, content: f.content, bin: f.bin || undefined, dir: false, t: Date.now() }); };
  const ensureDirs = async (path) => { let d = dirOf(path); while (d) { if (!ws.dirs.has(d)) { ws.dirs.add(d); await S.db.put('files', { k: ws.pid + '/' + d, pid: ws.pid, path: d, dir: true, t: Date.now() }); } d = dirOf(d); } };
  ws.exists = (p) => ws.files.has(p);
  ws.read = (p) => { const f = ws.files.get(ws.norm(p)); if (!f) throw new Error('الملف غير موجود: ' + p); return f.content; };
  ws.write = async (p, content, opt = {}) => {
    const path = ws.norm(p); const old = ws.files.get(path);
    if (ws.dirs.has(path)) throw new Error('هذا مجلد وليس ملفاً');
    if (String(content).length > 2_000_000) throw new Error('الملف أكبر من 2MB');
    await ensureDirs(path);
    ws.files.set(path, { content, bin: opt.bin || ws.isBin(path) && String(content).startsWith('data:') });
    await persist(path);
    const m = ws.models.get(path);
    if (m && !opt.fromEditor && m.getValue() !== content) m.pushEditOperations([], [{ range: m.getFullModelRange(), text: content }], () => null);
    S.ev.dispatchEvent(new Event('ws:tree'));
    return old ? old.content : null;
  };
  ws.remove = async (p) => {
    const path = ws.norm(p); const removed = [];
    if (ws.dirs.has(path) || [...ws.files.keys()].some((k) => k.startsWith(path + '/'))) {
      for (const k of [...ws.files.keys()]) if (k.startsWith(path + '/')) { removed.push([k, ws.files.get(k).content]); await ws.remove(k); }
      for (const d of [...ws.dirs]) if (d === path || d.startsWith(path + '/')) { ws.dirs.delete(d); await S.db.del('files', ws.pid + '/' + d); }
      S.ev.dispatchEvent(new Event('ws:tree')); return removed;
    }
    if (!ws.files.has(path)) throw new Error('غير موجود: ' + p);
    removed.push([path, ws.files.get(path).content]);
    ws.files.delete(path); await S.db.del('files', ws.pid + '/' + path);
    ws.closeTab(path); S.ev.dispatchEvent(new Event('ws:tree')); return removed;
  };
  ws.move = async (from, to) => {
    const a = ws.norm(from), b = ws.norm(to);
    if (ws.files.has(b) || ws.dirs.has(b)) throw new Error('الاسم الجديد مستخدم');
    if (ws.files.has(a)) { const c = ws.files.get(a); await ws.write(b, c.content, { bin: c.bin }); await ws.remove(a); return; }
    if (ws.dirs.has(a) || [...ws.files.keys()].some((k) => k.startsWith(a + '/'))) {
      for (const k of [...ws.files.keys()]) if (k.startsWith(a + '/')) { const c = ws.files.get(k); await ws.write(b + k.slice(a.length), c.content, { bin: c.bin }); }
      await ws.remove(a); await ws.mkdir(b); return;
    }
    throw new Error('غير موجود: ' + from);
  };
  ws.mkdir = async (p) => { const path = ws.norm(p); if (ws.files.has(path)) throw new Error('يوجد ملف بهذا الاسم'); await ensureDirs(path + '/x'); S.ev.dispatchEvent(new Event('ws:tree')); };
  ws.paths = () => [...ws.files.keys()].sort((a, b) => a.localeCompare(b));
  ws.search = (q, max = 40) => {
    const out = []; const needle = q.toLowerCase();
    for (const [p, f] of ws.files) {
      if (f.bin) continue;
      f.content.split('\n').forEach((line, i) => { if (out.length < max && line.toLowerCase().includes(needle)) out.push(`${p}:${i + 1}: ${line.trim().slice(0, 160)}`); });
    }
    return out;
  };
  ws.record = (label, changes) => { ws.history.push({ id: S.uid(), label, changes, t: Date.now() }); if (ws.history.length > 50) ws.history.shift(); };
  ws.undo = async (id) => {
    const i = ws.history.findIndex((x) => x.id === id); if (i < 0) return false;
    const [e] = ws.history.splice(i, 1);
    for (const c of [...e.changes].reverse()) { if (c.before === null) { if (ws.files.has(c.path)) await ws.remove(c.path); } else await ws.write(c.path, c.before); }
    return true;
  };

  /* ---------- zip ---------- */
  ws.exportZip = async () => {
    const z = new JSZip();
    for (const [p, f] of ws.files) { if (f.bin && f.content.startsWith('data:')) z.file(p, f.content.split(',')[1], { base64: true }); else z.file(p, f.content); }
    const blob = await z.generateAsync({ type: 'blob' });
    const a = h('a', { href: URL.createObjectURL(blob), download: (ws.projects.find((p) => p.id === ws.pid)?.name || 'project') + '.zip' }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };
  const readFile = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onerror = () => rej(r.error); if (IMG.has(extOf(file.name))) { r.onload = () => res({ bin: true, content: r.result }); r.readAsDataURL(file); } else { r.onload = () => res({ bin: false, content: r.result }); r.readAsText(file); } });
  ws.importFiles = async (files, base = '') => {
    let n = 0;
    for (const f of files) {
      if (/\.zip$/i.test(f.name)) {
        const z = await JSZip.loadAsync(f);
        for (const [name, e] of Object.entries(z.files)) {
          if (e.dir || /(^|\/)(node_modules|\.git)\//.test(name) || name.includes('..')) continue;
          const bin = IMG.has(extOf(name)); const content = bin ? 'data:image/' + extOf(name) + ';base64,' + (await e.async('base64')) : await e.async('string');
          if (!bin && content.includes('\u0000')) continue;
          await ws.write((base ? base + '/' : '') + name, content, { bin }); n++;
        }
      } else { const r = await readFile(f); if (!r.bin && r.content.includes('\u0000')) continue; await ws.write((base ? base + '/' : '') + f.name, r.content, { bin: r.bin }); n++; }
    }
    return n;
  };

  /* ---------- explorer ---------- */
  function buildTree() {
    const root = { dirs: {}, files: [] };
    const dir = (path) => path.split('/').reduce((n, part) => (n.dirs[part] = n.dirs[part] || { dirs: {}, files: [] }), root);
    for (const d of ws.dirs) dir(d);
    for (const p of ws.paths()) dir(dirOf(p) || '__root__') && 0;
    for (const p of ws.paths()) { const d = dirOf(p); (d ? dir(d) : root).files.push(p); }
    delete root.dirs['__root__']; return root;
  }
  const fileIcon = (p) => icon(ws.isBin(p) ? 'file' : extOf(p) === 'zip' ? 'zip' : 'code');
  ws.renderTree = (host) => {
    host.replaceChildren();
    const walk = (node, path, depth) => {
      for (const name of Object.keys(node.dirs).sort()) {
        const full = path ? path + '/' + name : name; const open = ws.expanded.has(full);
        const row = h('div', { class: 'node', style: `padding-inline-start:${8 + depth * 14}px`, onclick: () => { open ? ws.expanded.delete(full) : ws.expanded.add(full); ws.renderTree(host); } },
          icon('folder'), h('span', { class: 'nm' }, (open ? '▾ ' : '▸ ') + name),
          h('span', { class: 'acts' },
            h('button', { title: 'ملف جديد هنا', onclick: async (e) => { e.stopPropagation(); const n = await S.prompt('ملف جديد', 'اسم الملف', ''); if (n) { await ws.write(full + '/' + n, ''); ws.open(full + '/' + n); } } }, icon('plus')),
            h('button', { title: 'إعادة تسمية', onclick: async (e) => { e.stopPropagation(); const n = await S.prompt('إعادة تسمية', 'الاسم الجديد (المسار الكامل)', full); if (n && n !== full) try { await ws.move(full, n); } catch (er) { S.toast(S.errMsg(er), true); } } }, icon('edit')),
            h('button', { title: 'حذف', onclick: async (e) => { e.stopPropagation(); if (await S.confirm('حذف المجلد', `حذف «${full}» وكل ما فيه؟`, 'حذف', true)) await ws.remove(full); } }, icon('trash'))));
        host.append(row); if (open) walk(node.dirs[name], full, depth + 1);
      }
      for (const p of node.files) {
        host.append(h('div', { class: 'node' + (ws.cur === p ? ' sel' : ''), style: `padding-inline-start:${8 + depth * 14}px`, onclick: () => ws.open(p) }, fileIcon(p), h('span', { class: 'nm' }, baseOf(p)),
          h('span', { class: 'acts' },
            h('button', { title: 'إعادة تسمية', onclick: async (e) => { e.stopPropagation(); const n = await S.prompt('إعادة تسمية', 'الاسم الجديد (المسار الكامل)', p); if (n && n !== p) try { await ws.move(p, n); } catch (er) { S.toast(S.errMsg(er), true); } } }, icon('edit')),
            h('button', { title: 'حذف', onclick: async (e) => { e.stopPropagation(); if (await S.confirm('حذف الملف', `حذف «${p}»؟`, 'حذف', true)) await ws.remove(p); } }, icon('trash')))));
      }
    };
    const t = buildTree(); walk(t, '', 0);
    if (!ws.files.size && !ws.dirs.size) host.append(h('div', { class: 'empty small' }, 'المشروع فارغ. أنشئ ملفاً أو اطلب من المساعد.'));
  };

  /* ---------- editor (Monaco = the VS Code editor) ---------- */
  ws.initEditor = (el) => new Promise((resolve, reject) => {
    const base = new URL('vs', location.href).href;
    window.MonacoEnvironment = { getWorkerUrl: () => 'data:text/javascript;charset=utf-8,' + encodeURIComponent(`self.MonacoEnvironment={baseUrl:'${new URL('./', location.href).href}'};importScripts('${base}/base/worker/workerMain.js');`) };
    require.config({ paths: { vs: base } });
    require(['vs/editor/editor.main'], () => {
      const monaco = (ws.monaco = window.monaco);
      monaco.editor.defineTheme('shmsw-dark', { base: 'vs-dark', inherit: true, rules: [], colors: { 'editor.background': '#0b1330', 'editorLineNumber.foreground': '#51618f', 'editor.lineHighlightBackground': '#14214d', 'editorCursor.foreground': '#f37a29', 'editor.selectionBackground': '#264a8a88' } });
      monaco.editor.defineTheme('shmsw-light', { base: 'vs', inherit: true, rules: [], colors: { 'editor.background': '#ffffff', 'editorCursor.foreground': '#c4500c' } });
      ws.editor = monaco.editor.create(el, { model: null, theme: S.isDark() ? 'shmsw-dark' : 'shmsw-light', automaticLayout: true, fontSize: S.set.editorFont, fontFamily: 'IBM Plex Mono, Menlo, Consolas, monospace', minimap: { enabled: S.set.minimap }, wordWrap: S.set.wrap ? 'on' : 'off', scrollBeyondLastLine: false, smoothScrolling: true, cursorSmoothCaretAnimation: 'on', bracketPairColorization: { enabled: true }, padding: { top: 10 }, tabSize: 2, renderWhitespace: 'selection' });
      ws.editor.onDidChangeCursorSelection(() => { const s = ws.editor.getSelection(); ws.sel = s && !s.isEmpty() ? ws.editor.getModel().getValueInRange(s) : ''; });
      ws.editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => { S.toast('تم الحفظ تلقائياً ✓'); });
      ws.editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => ws.run());
      monaco.editor.onDidChangeMarkers(() => S.ev.dispatchEvent(new Event('ws:markers')));
      resolve();
    }, reject);
  });
  ws.applyEditorPrefs = () => { if (!ws.editor) return; ws.monaco.editor.setTheme(S.isDark() ? 'shmsw-dark' : 'shmsw-light'); ws.editor.updateOptions({ fontSize: S.set.editorFont, minimap: { enabled: S.set.minimap }, wordWrap: S.set.wrap ? 'on' : 'off' }); };
  let saveTimer = {};
  ws.open = (p) => {
    const path = ws.norm(p); const f = ws.files.get(path); if (!f) return;
    if (!ws.tabs.includes(path)) ws.tabs.push(path);
    ws.cur = path;
    if (!f.bin && ws.editor) {
      let m = ws.models.get(path);
      if (!m) {
        m = ws.monaco.editor.createModel(f.content, ws.langOf(path), ws.monaco.Uri.parse('file:///' + ws.pid + '/' + path));
        m.onDidChangeContent(() => { const cur = ws.files.get(path); if (!cur) return; cur.content = m.getValue(); clearTimeout(saveTimer[path]); saveTimer[path] = setTimeout(() => { if (ws.files.has(path)) persist(path); S.ev.dispatchEvent(new Event('ws:dirty')); }, 400); S.ev.dispatchEvent(new Event('ws:dirty')); });
        ws.models.set(path, m);
      }
      ws.editor.setModel(m);
    }
    S.ev.dispatchEvent(new Event('ws:open'));
  };
  ws.closeTab = (p) => {
    const i = ws.tabs.indexOf(p); if (i < 0) return; ws.tabs.splice(i, 1);
    const m = ws.models.get(p); if (m) { m.dispose(); ws.models.delete(p); }
    if (ws.cur === p) { ws.cur = ws.tabs[Math.min(i, ws.tabs.length - 1)] || null; if (ws.cur) ws.open(ws.cur); else if (ws.editor) ws.editor.setModel(null); }
    S.ev.dispatchEvent(new Event('ws:open'));
  };
  ws.renderTabs = (host) => {
    host.replaceChildren(...ws.tabs.map((p) => h('div', { class: 'tab' + (p === ws.cur ? ' on' : ''), onclick: () => ws.open(p), title: p }, baseOf(p), h('button', { class: 'x', 'aria-label': 'إغلاق', onclick: (e) => { e.stopPropagation(); ws.closeTab(p); } }, '×'))));
  };
  ws.markers = () => {
    if (!ws.monaco) return [];
    return ws.monaco.editor.getModelMarkers({}).filter((m) => m.severity >= 4).map((m) => ({ path: m.resource.path.replace(/^\/[^/]+\//, ''), line: m.startLineNumber, col: m.startColumn, sev: m.severity === 8 ? 'خطأ' : 'تحذير', msg: m.message }));
  };

  /* ---------- output / preview / sandboxed runner ---------- */
  ws.logs = [];
  ws.log = (kind, text) => { ws.logs.push({ kind, text: String(text).slice(0, 2000) }); if (ws.logs.length > 300) ws.logs.shift(); S.ev.dispatchEvent(new Event('ws:log')); };
  const BRIDGE = `<script>(function(){var P=function(k,a){try{parent.postMessage({shc:1,kind:k,text:Array.prototype.map.call(a,function(x){try{return typeof x==='string'?x:JSON.stringify(x)}catch(e){return String(x)}}).join(' ')},'*')}catch(e){}};['log','info','warn','error'].forEach(function(k){var o=console[k];console[k]=function(){P(k,arguments);o.apply(console,arguments)}});window.addEventListener('error',function(e){P('error',[e.message+' ('+(e.filename||'').split('/').pop()+':'+e.lineno+')'])});window.addEventListener('unhandledrejection',function(e){P('error',['Unhandled: '+(e.reason&&e.reason.message||e.reason)])});})();<\/script>`;
  const relTo = (base, ref) => { if (/^(https?:|data:|blob:|\/\/|#|mailto:)/i.test(ref)) return null; const parts = (base ? base.split('/') : []); for (const seg of ref.split('?')[0].split('#')[0].split('/')) { if (seg === '..') parts.pop(); else if (seg && seg !== '.') parts.push(seg); } return parts.join('/'); };
  ws.buildPreview = (entry) => {
    const base = dirOf(entry); let html = ws.read(entry);
    const get = (ref) => { const p = relTo(base, ref); return p && ws.files.has(p) ? { p, f: ws.files.get(p) } : null; };
    html = html.replace(/<link\b[^>]*?href=["']([^"']+)["'][^>]*>/gi, (m, href) => { if (!/stylesheet/i.test(m)) return m; const r = get(href); return r ? `<style>${r.f.content}</style>` : m; });
    html = html.replace(/<script\b([^>]*?)src=["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (m, a, src, b) => { const r = get(src); return r ? `<script${a}${b}>${r.f.content.replace(/<\/script/gi, '<\\/script')}<\/script>` : m; });
    html = html.replace(/(<img\b[^>]*?src=["'])([^"']+)(["'])/gi, (m, a, src, c) => { const r = get(src); if (!r) return m; return r.f.bin ? a + r.f.content + c : m; });
    return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + BRIDGE) : BRIDGE + html;
  };
  ws.runJS = (code, timeout = 10000) => new Promise((resolve) => {
    const logs = []; const ifr = h('iframe', { sandbox: 'allow-scripts', style: 'display:none' });
    const done = (r) => { window.removeEventListener('message', on); clearTimeout(t); ifr.remove(); resolve({ logs, ...r }); };
    const on = (e) => {
      if (e.source !== ifr.contentWindow || !e.data || !e.data.shcrun) return;
      if (e.data.kind === 'log') logs.push(e.data.text); else if (e.data.kind === 'done') done({ ok: true, result: e.data.text }); else if (e.data.kind === 'fail') done({ ok: false, error: e.data.text });
    };
    window.addEventListener('message', on);
    const t = setTimeout(() => done({ ok: false, error: 'انتهت المهلة (' + timeout / 1000 + ' ثوانٍ): ربما حلقة لا تنتهي' }), timeout);
    ifr.srcdoc = `<script>(function(){var s=function(k,t){parent.postMessage({shcrun:1,kind:k,text:t},'*')};var f=function(a){return Array.prototype.map.call(a,function(x){try{return typeof x==='string'?x:JSON.stringify(x)}catch(e){return String(x)}}).join(' ')};['log','info','warn','error'].forEach(function(k){console[k]=function(){s('log',(k==='log'?'':k+': ')+f(arguments))}});var AF=Object.getPrototypeOf(async function(){}).constructor;try{new AF(${JSON.stringify(code)})().then(function(r){s('done',r===undefined?'':f([r]))},function(e){s('fail',String(e&&e.stack||e))})}catch(e){s('fail',String(e))}})();<\/script>`;
    document.body.append(ifr);
  });
  ws.run = async () => {
    const p = ws.cur; if (!p) return S.toast('افتح ملفاً أولاً', true);
    const ext = extOf(p);
    if (ext === 'html' || ext === 'htm') { ws.preview = p; ws.logs = []; S.ev.dispatchEvent(new Event('ws:preview')); return; }
    if (ext === 'js' || ext === 'mjs') {
      ws.log('m', '▶ ' + p); const r = await ws.runJS(ws.read(p));
      r.logs.forEach((l) => ws.log(l.startsWith('error') ? 'e' : l.startsWith('warn') ? 'w' : '', l));
      if (!r.ok) ws.log('e', r.error); else if (r.result) ws.log('m', '⇢ ' + r.result);
      S.ev.dispatchEvent(new CustomEvent('ws:panel', { detail: 'out' })); return;
    }
    S.toast('التشغيل يدعم HTML وJavaScript فقط', true);
  };
  window.addEventListener('message', (e) => { if (e.data && e.data.shc) ws.log(e.data.kind === 'error' ? 'e' : e.data.kind === 'warn' ? 'w' : '', e.data.text); });
})();
