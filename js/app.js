/* bootstrap: gate (login / signup), shell layout, panels */
(function () {
  const { h, icon, $ } = S; const ws = S.ws; const app = $('#app');
  S.applyLook(); S.ev.addEventListener('pref', (e) => { if (['theme', 'fontScale'].includes(e.detail)) S.applyLook(); ws.applyEditorPrefs(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => ws.applyEditorPrefs());

  /* ---------- gate: serial number + link password from the shmsw app ---------- */
  const gate = () => {
    const art = h('div', { class: 'gate-art' }, h('div', { class: 'wave', 'aria-hidden': 'true' }, ...Array.from({ length: 21 }, (_, i) => { const x = 0.25 + 0.7 * Math.abs(Math.sin(i * 0.55)); return h('span', { style: `--i:${i};--h:${x.toFixed(2)};--h2:${Math.max(0.15, 1 - x).toFixed(2)}` }); })),
      h('div', { style: 'position:absolute;bottom:22px;color:#9fb0d8;font-size:.85em' }, 'from KMTAa'));
    const err = h('div', { class: 'notice bad', role: 'alert', hidden: true }); const submit = h('button', { class: 'btn primary', type: 'submit' }, 'دخول');
    const serial = h('input', { id: 'sn', type: 'text', inputmode: 'numeric', dir: 'ltr', required: true, autocomplete: 'off', placeholder: '0000-0000-0000', maxlength: 14 });
    const secret = h('input', { id: 'sk', type: 'password', dir: 'ltr', required: true, autocomplete: 'off', placeholder: 'XXXX-XXXX-XXXX-XXXX', maxlength: 19 });
    serial.oninput = () => { const d = serial.value.replace(/\D/g, '').slice(0, 12); serial.value = d.replace(/(\d{4})(?=\d)/g, '$1-'); };
    const form = h('form', { style: 'display:grid;gap:12px' }, h('div', { class: 'field' }, h('label', { for: 'sn' }, 'الرقم التسلسلي'), serial), h('div', { class: 'field' }, h('label', { for: 'sk' }, 'كلمة سر الربط'), secret), err, submit);
    form.onsubmit = async (e) => {
      e.preventDefault(); err.hidden = true; submit.disabled = true;
      try {
        const res = await fetch(`${SHMSW_CONFIG.supabaseUrl}/functions/v1/shmsw-link-login`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: SHMSW_CONFIG.supabaseKey }, body: JSON.stringify({ serial: serial.value, secret: secret.value }) });
        const j = await res.json().catch(() => ({})); if (!res.ok) throw new Error(j?.error?.message || 'خطأ ' + res.status);
        const { error } = await S.sb.auth.setSession({ access_token: j.session.access_token, refresh_token: j.session.refresh_token }); if (error) throw error;
      } catch (ex) { err.textContent = S.errMsg(ex); err.hidden = false; submit.disabled = false; }
    };
    const steps = h('ol', { class: 'muted', style: 'margin:0;padding-inline-start:20px;line-height:1.9' }, h('li', null, 'افتح ', h('a', { href: 'https://shmsw.vercel.app', target: '_blank', rel: 'noopener' }, 'shmsw.vercel.app'), ' ونزّل تطبيق shmsw.'), h('li', null, 'سجّل دخولك من التطبيق.'), h('li', null, 'من «الأجهزة المرتبطة» في التطبيق خذ الرقم التسلسلي وكلمة سر الربط.'));
    app.replaceChildren(h('div', { class: 'gate' }, h('div', { class: 'gate-card' }, h('div', { class: 'brand' }, S.logo(44), h('span', { style: 'font-size:1.3em' }, 'shmsw ', h('small', null, 'code'))), h('h1', null, 'ادخل بحسابك'), steps, form), art)); serial.focus();
  };

  /* ---------- shell ---------- */
  const shell = async () => {
    const mainEl = h('div', { class: 'main', 'data-pane': 'editor' });
    const projSel = h('select', { 'aria-label': 'المشروع' }); const drawProj = () => projSel.replaceChildren(...ws.projects.map((p) => h('option', { value: p.id, selected: p.id === ws.pid }, p.name)));
    projSel.onchange = () => ws.switchProject(projSel.value);
    const tree = h('div', { class: 'tree scroll' }); const tabsEl = h('div', { class: 'tabs' });
    const upl = h('input', { type: 'file', multiple: true, style: 'display:none', onchange: async () => { try { const n = await ws.importFiles([...upl.files]); S.toast(`تم استيراد ${n} ملف`); } catch (e) { S.toast(S.errMsg(e), true); } upl.value = ''; } });
    const filesCol = h('section', { class: 'col', id: 'c-files' },
      h('div', { class: 'col-head' }, h('h2', null, 'الملفات'),
        h('button', { class: 'btn icon ghost', title: 'ملف جديد', onclick: async () => { const n = await S.prompt('ملف جديد', 'اسم الملف أو المسار (مثل src/app.js)'); if (n) try { await ws.write(n, ''); ws.open(n); } catch (e) { S.toast(S.errMsg(e), true); } } }, icon('plus')),
        h('button', { class: 'btn icon ghost', title: 'مجلد جديد', onclick: async () => { const n = await S.prompt('مجلد جديد', 'اسم المجلد'); if (n) try { await ws.mkdir(n); ws.expanded.add(n); } catch (e) { S.toast(S.errMsg(e), true); } } }, icon('folder')),
        h('button', { class: 'btn icon ghost', title: 'رفع ملفات أو ZIP', onclick: () => upl.click() }, icon('upload')), upl,
        h('button', { class: 'btn icon ghost', title: 'تصدير ZIP', onclick: () => ws.exportZip() }, icon('download'))),
      h('div', { class: 'proj' }, projSel,
        h('button', { class: 'btn icon ghost', title: 'مشروع جديد', onclick: async () => { const n = await S.prompt('مشروع جديد', 'اسم المشروع'); if (n) { const id = await ws.newProject(n, false); await ws.switchProject(id); } } }, icon('plus')),
        h('button', { class: 'btn icon ghost', title: 'إعادة تسمية المشروع', onclick: async () => { const p = ws.projects.find((x) => x.id === ws.pid); const n = await S.prompt('اسم المشروع', 'الاسم', p.name); if (n) ws.renameProject(ws.pid, n); } }, icon('edit')),
        h('button', { class: 'btn icon ghost', title: 'حذف المشروع', onclick: async () => { if (await S.confirm('حذف المشروع', 'حذف المشروع وكل ملفاته؟', 'حذف', true)) ws.deleteProject(ws.pid); } }, icon('trash'))), tree);

    /* editor column */
    const monacoEl = h('div', { id: 'monaco' }); const empty = h('div', { class: 'empty' }, h('div', null, h('div', { class: 'logo' }, S.logo(56)), 'افتح ملفاً من القائمة أو اطلب من المساعد إنشاء مشروع.'));
    const panelBody = h('div', { style: 'flex:1;min-height:0;display:flex;flex-direction:column' }); let panel = 'preview';
    const ifr = h('iframe', { sandbox: 'allow-scripts allow-forms allow-modals allow-popups', title: 'معاينة' });
    const outEl = h('pre', { class: 'out' }); const probEl = h('div', { class: 'out', style: 'font-family:inherit;direction:rtl;text-align:right' });
    const ptabs = h('div', { class: 'tabs' }); const showPanel = (p) => { panel = p; drawPanel(); };
    const drawPanel = () => {
      const m = ws.markers(); ptabs.replaceChildren(...[['preview', 'المعاينة'], ['out', 'المخرجات'], ['prob', 'المشاكل' + (m.length ? ` (${m.length})` : '')]].map(([k, t]) => h('div', { class: 'tab' + (panel === k ? ' on' : ''), onclick: () => showPanel(k) }, t)));
      panelBody.replaceChildren(panel === 'preview' ? ifr : panel === 'out' ? outEl : probEl);
      if (panel === 'out') { outEl.replaceChildren(...ws.logs.map((l) => h('div', { class: l.kind }, l.text))); outEl.scrollTop = 1e9; if (!ws.logs.length) outEl.textContent = '(لا مخرجات بعد. شغّل ملف JS أو HTML)'; }
      if (panel === 'prob') probEl.replaceChildren(...(m.length ? m.map((x) => h('div', { class: 'listrow', style: 'cursor:pointer', onclick: () => { ws.open(x.path); ws.editor.revealLineInCenter(x.line); ws.editor.setPosition({ lineNumber: x.line, column: x.col }); } }, h('span', { class: 'pill' }, x.sev), h('span', { class: 't ltr' }, `${x.path}:${x.line} ${x.msg}`))) : [h('div', { class: 'muted' }, 'لا توجد مشاكل ✓')]));
    };
    S.ev.addEventListener('ws:markers', () => { if (panel === 'prob' || true) drawPanel(); });
    S.ev.addEventListener('ws:log', () => { if (panel === 'out') drawPanel(); });
    S.ev.addEventListener('ws:preview', () => { try { ifr.srcdoc = ws.buildPreview(ws.preview); } catch (e) { ws.log('e', e.message); } showPanel('preview'); });
    S.ev.addEventListener('ws:panel', (e) => showPanel(e.detail));
    const bottom = h('div', { class: 'bottom' }, ptabs, panelBody);
    const edCol = h('section', { class: 'col', id: 'c-editor' },
      h('div', { class: 'col-head', style: 'padding:0' }, tabsEl, h('button', { class: 'btn sm primary', style: 'margin:4px 6px', title: 'تشغيل (Ctrl+Enter)', onclick: () => ws.run() }, icon('play'), 'تشغيل'),
        h('button', { class: 'btn icon ghost', title: 'تنسيق الكود', onclick: () => ws.editor?.getAction('editor.action.formatDocument')?.run() }, icon('code')),
        h('button', { class: 'btn icon ghost', title: 'الإعدادات', onclick: () => S.openSettings() }, icon('gear'))),
      h('div', { class: 'editor-wrap' }, monacoEl, empty), bottom);
    const chatCol = h('section', { class: 'col', id: 'c-chat' });
    mainEl.append(filesCol, edCol, chatCol);

    /* topbar + mobile nav */
    const me = h('button', { class: 'btn ghost sm', title: 'حسابي', onclick: () => S.openSettings('حسابي') }, icon('user'), S.me?.username || '');
    S.ev.addEventListener('me', () => { me.lastChild.textContent = S.me.username; });
    const top = h('header', { class: 'topbar' }, h('div', { class: 'brand' }, S.logo(30), h('span', null, 'shmsw ', h('small', null, 'code'))), h('div', { class: 'sp' }), me);
    const nav = h('nav', { class: 'mnav' }, ...[['files', 'الملفات', 'folder'], ['editor', 'المحرر', 'code'], ['chat', 'المساعد', 'chat']].map(([k, t, ic]) => h('button', { 'data-p': k, onclick: () => { mainEl.dataset.pane = k; nav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.p === k)); } }, icon(ic), t)));
    nav.querySelector('[data-p=editor]').classList.add('on');
    app.replaceChildren(h('div', { class: 'shell' }, top, mainEl, nav));

    S.chat.mount(chatCol); S.voice.mount($('#mic-slot'));
    const upd = () => { ws.renderTabs(tabsEl); empty.style.display = ws.cur && !ws.files.get(ws.cur)?.bin ? 'none' : ''; ws.renderTree(tree); S.chat.renderChips(); };
    ['ws:open', 'ws:tree', 'ws:reload'].forEach((n) => S.ev.addEventListener(n, () => { drawProj(); upd(); }));
    S.ev.addEventListener('ws:dirty', () => {});
    drawProj(); drawPanel();
    await ws.initEditor(monacoEl).catch((e) => S.toast('تعذّر تحميل المحرر: ' + e.message, true));
    await ws.init(); upd();
    ws.logs = []; S.ev.dispatchEvent(new Event('ws:open'));
  };

  /* ---------- boot ---------- */
  let booted = false;
  const onSession = async (session) => {
    if (!session) { booted = false; return gate(); }
    if (booted) return; booted = true;
    const { data: prof } = await S.sb.from('profiles').select('id, username, role').eq('id', session.user.id).maybeSingle();
    S.me = prof || { username: session.user.email || '' }; await shell();
  };
  S.sb.auth.onAuthStateChange((ev, session) => { if (ev === 'SIGNED_OUT') onSession(null); else if (session && !booted) setTimeout(() => onSession(session), 0); });
  S.sb.auth.getSession().then(({ data }) => onSession(data.session));
  if ('serviceWorker' in navigator) {}
})();
