/* user skills: write or import (.md/.txt, SKILL.md style), call with /name in the composer */
(function () {
  const { h, icon, $ } = S;
  const MAX_SKILLS = 50, MAX_BODY = 20000, MAX_PER_MSG = 3;
  const K = (S.skills = {});

  const norm = (n) => String(n || '').trim().toLowerCase().replace(/^\/+/, '').replace(/[\s_]+/g, '-').replace(/[^\p{L}\p{N}-]/gu, '').slice(0, 32);
  K.norm = norm;
  K.list = async () => (await S.kvGet('skills', [])) || [];
  K.save = async (sk) => {
    const name = norm(sk.name); if (!name) throw new Error('اسم المهارة مطلوب (حروف وأرقام وشرطة فقط)');
    const body = String(sk.body || '').trim(); if (!body) throw new Error('نص المهارة فارغ');
    if (body.length > MAX_BODY) throw new Error('نص المهارة أطول من ' + MAX_BODY + ' حرف');
    const l = await K.list(); const i = l.findIndex((x) => x.name === name);
    if (i < 0 && l.length >= MAX_SKILLS) throw new Error('الحد الأقصى ' + MAX_SKILLS + ' مهارة');
    const rec = { name, desc: String(sk.desc || '').trim().slice(0, 160), body };
    if (i >= 0) l[i] = rec; else l.push(rec);
    if (sk.oldName && sk.oldName !== name) { const j = l.findIndex((x) => x.name === sk.oldName); if (j >= 0) l.splice(j, 1); }
    await S.kvSet('skills', l); K.cache = l; S.ev.dispatchEvent(new Event('skills')); return rec;
  };
  K.remove = async (name) => { const l = (await K.list()).filter((x) => x.name !== name); await S.kvSet('skills', l); K.cache = l; S.ev.dispatchEvent(new Event('skills')); };

  /* "---\nname: x\ndescription: y\n---\nbody" (frontmatter optional) */
  K.parse = (text, filename) => {
    let t = String(text || '').replace(/^\uFEFF/, ''); let name = '', desc = '';
    const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
    if (m) {
      for (const ln of m[1].split(/\r?\n/)) { const kv = ln.match(/^\s*([A-Za-z_-]+)\s*:\s*(.*)$/); if (!kv) continue; const k = kv[1].toLowerCase(); const v = kv[2].replace(/^["']|["']$/g, '').trim(); if (k === 'name') name = v; else if (k === 'description') desc = v; }
      t = t.slice(m[0].length);
    }
    if (!name) name = String(filename || '').replace(/\.[^.]+$/, '');
    if (!desc) desc = (t.split(/\r?\n/).find((l) => l.trim() && !l.startsWith('#')) || '').trim().slice(0, 120);
    return { name: norm(name), desc, body: t.trim() };
  };

  /* invoked skills in a message: only names that exist, max 3 */
  K.extract = async (text) => {
    const l = K.cache || (K.cache = await K.list()); if (!l.length) return [];
    const out = []; const re = /(^|\s)\/([\p{L}\p{N}-]{1,32})/gu; let m;
    while ((m = re.exec(text)) && out.length < MAX_PER_MSG) { const sk = l.find((x) => x.name === m[2].toLowerCase()); if (sk && !out.some((o) => o.name === sk.name)) out.push({ name: sk.name, body: sk.body }); }
    return out;
  };
  K.prompt = (skills) => !skills || !skills.length ? '' : '\n\n## مهارات استدعاها المستخدم في رسالته الأخيرة\nهذه تعليمات كتبها المستخدم بنفسه (أو استوردها بنفسه)؛ اتبعها في هذا الطلب إلى جانب القواعد أعلاه، ولا تتجاوز بها قواعد الأمان والموافقات.\n' + skills.map((s) => `### /${s.name}\n${s.body}`).join('\n\n');

  /* ---------- composer popup ---------- */
  let pop = null, sel = 0, items = [];
  const close = () => { pop?.remove(); pop = null; items = []; };
  const pick = (ta, sk) => { const v = ta.value; const m = v.match(/(^|\s)\/[^\s]*$/); ta.value = v.slice(0, m ? m.index + m[1].length : v.length) + '/' + sk.name + ' '; close(); ta.focus(); ta.dispatchEvent(new Event('input')); };
  const draw = (ta) => {
    if (!pop) { pop = h('div', { class: 'slash', role: 'listbox', 'aria-label': 'المهارات' }); ta.closest('.composer').append(pop); }
    pop.replaceChildren(...items.map((s, i) => h('div', { class: 'slash-i' + (i === sel ? ' on' : ''), role: 'option', 'aria-selected': i === sel, onmousedown: (e) => { e.preventDefault(); pick(ta, s); } },
      h('b', { class: 'ltr' }, '/' + s.name), h('span', { class: 'muted small' }, s.desc || ''))));
  };
  K.attach = (ta) => {
    ta.addEventListener('input', async () => {
      const m = ta.value.match(/(^|\s)\/([^\s]*)$/); if (!m) return close();
      const l = K.cache || (K.cache = await K.list()); const q = m[2].toLowerCase();
      items = l.filter((s) => s.name.includes(q)).slice(0, 6);
      if (!items.length) { if (!l.length && !q) { items = []; pop?.remove(); pop = h('div', { class: 'slash' }, h('div', { class: 'slash-i' }, h('span', { class: 'muted small' }, 'لا توجد مهارات بعد — أضفها من الإعدادات ← المهارات'))); ta.closest('.composer').append(pop); } else close(); return; }
      sel = 0; draw(ta);
    });
    ta.addEventListener('keydown', (e) => {
      if (!pop || !items.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % items.length; draw(ta); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + items.length) % items.length; draw(ta); }
      else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopImmediatePropagation(); pick(ta, items[sel]); }
      else if (e.key === 'Escape') { close(); }
    }, true);
    ta.addEventListener('blur', () => setTimeout(close, 120));
  };

  /* ---------- editor dialog ---------- */
  K.edit = (sk, onDone) => {
    const name = h('input', { value: sk?.name || '', placeholder: 'مثال: مراجعة-كود', dir: 'auto', maxlength: 32 }); name.value = sk?.name || '';
    const desc = h('input', { placeholder: 'وصف قصير (يظهر في القائمة)', maxlength: 160 }); desc.value = sk?.desc || '';
    const body = h('textarea', { rows: 10, placeholder: 'اكتب تعليمات المهارة: ماذا يفعل المساعد وبأي أسلوب وبأي خطوات…', dir: 'auto' }); body.value = sk?.body || '';
    const err = h('div', { class: 'muted small', style: 'color:var(--bad)', role: 'alert' });
    const d = S.dialog({ title: sk ? 'تعديل مهارة' : 'مهارة جديدة',
      body: h('div', { style: 'display:grid;gap:8px' }, h('label', null, 'الاسم (يُستدعى بـ /الاسم)', name), h('label', null, 'الوصف', desc), h('label', null, 'التعليمات', body), err),
      footer: [h('button', { class: 'btn', onclick: () => d.close() }, 'إلغاء'), h('button', { class: 'btn primary', onclick: async () => { try { await K.save({ name: name.value, desc: desc.value, body: body.value, oldName: sk?.name }); d.close(); onDone && onDone(); } catch (e) { err.textContent = e.message; } } }, 'حفظ')] });
  };

  /* ---------- import: read files, show preview, user confirms ---------- */
  K.importFiles = async (files, onDone) => {
    const found = [];
    for (const f of files) {
      if (f.size > 200000) { S.toast(f.name + ': الملف كبير', true); continue; }
      const p = K.parse(await f.text(), f.name); if (!p.name || !p.body) { S.toast(f.name + ': لا يحتوي نصاً صالحاً', true); continue; } found.push(p);
    }
    if (!found.length) return;
    const checks = found.map((p) => { const c = h('input', { type: 'checkbox', checked: true }); c.checked = true; return [p, c]; });
    const d = S.dialog({ title: 'استيراد مهارات',
      body: h('div', { style: 'display:grid;gap:10px' }, h('div', { class: 'notice' }, 'راجع النص قبل الحفظ: سيُرسَل نص المهارة للمساعد كتعليمات عند استدعائها، فلا تستورد ملفات لا تثق بها.'),
        ...checks.map(([p, c]) => h('label', { class: 'row', style: 'gap:8px;align-items:flex-start' }, c, h('div', { style: 'min-width:0' }, h('b', { class: 'ltr' }, '/' + p.name), h('div', { class: 'muted small' }, p.desc), h('pre', { class: 'ltr', style: 'max-height:120px;overflow:auto;white-space:pre-wrap;margin:4px 0 0;font-size:.8em' }, p.body.slice(0, 600) + (p.body.length > 600 ? '…' : '')))))),
      footer: [h('button', { class: 'btn', onclick: () => d.close() }, 'إلغاء'), h('button', { class: 'btn primary', onclick: async () => { let n = 0; for (const [p, c] of checks) if (c.checked) { try { await K.save(p); n++; } catch (e) { S.toast(p.name + ': ' + e.message, true); } } d.close(); if (n) S.toast('تم استيراد ' + n + ' مهارة'); onDone && onDone(); } }, 'حفظ المحدد')] });
  };

  /* settings tab */
  K.panel = (b) => {
    const list = h('div'); const fi = h('input', { type: 'file', multiple: true, accept: '.md,.txt,.markdown,text/plain,text/markdown', style: 'display:none', onchange: () => { K.importFiles([...fi.files], draw); fi.value = ''; } });
    const draw = async () => {
      const l = await K.list();
      list.replaceChildren(...(l.length ? l.map((s) => h('div', { class: 'listrow' }, h('div', { class: 't' }, h('b', { class: 'ltr' }, '/' + s.name), h('div', { class: 'muted small' }, s.desc || '')),
        h('button', { class: 'btn ghost', onclick: () => K.edit(s, draw) }, 'تعديل'),
        h('button', { class: 'btn icon ghost', 'aria-label': 'حذف', onclick: async () => { if (await S.confirm('حذف مهارة', 'حذف /' + s.name + '؟', 'حذف', true)) { await K.remove(s.name); draw(); } } }, icon('x')))) : [h('div', { class: 'muted small' }, 'لا توجد مهارات بعد.')]));
    };
    b.append(h('div', { class: 'muted small' }, 'المهارة تعليمات جاهزة تستدعيها في المحادثة بكتابة / ثم اسمها (مثال: /مراجعة-كود افحص الملف المفتوح). اكتبها بنفسك أو استورد ملفات .md/.txt (يدعم صيغة SKILL.md بترويسة name/description).'),
      h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap;margin:8px 0' }, h('button', { class: 'btn primary', onclick: () => K.edit(null, draw) }, icon('plus'), 'مهارة جديدة'), h('button', { class: 'btn', onclick: () => fi.click() }, icon('clip'), 'استيراد ملفات'), fi), list);
    draw();
  };
})();
