/* settings dialog with tabs + account sheet */
(function () {
  const { h, icon } = S;
  const row = (label, ctrl, hint) => h('div', { class: 'field' }, h('label', null, label), ctrl, hint ? h('div', { class: 'muted small' }, hint) : null);
  const sel = (key, opts, cast) => { const s = h('select', null, ...opts.map(([v, t]) => h('option', { value: v, selected: String(S.set[key]) === String(v) }, t))); s.onchange = () => S.setPref(key, cast ? cast(s.value) : s.value); return s; };
  const chk = (key, text) => { const c = h('input', { type: 'checkbox', checked: !!S.set[key] }); c.onchange = () => S.setPref(key, c.checked); return h('label', { class: 'row', style: 'gap:8px;align-items:center' }, c, text); };
  const txt = (key, ph, area) => { const i = h(area ? 'textarea' : 'input', { value: S.set[key] || '', placeholder: ph, rows: area ? 4 : undefined }); i.value = S.set[key] || ''; i.onchange = () => S.setPref(key, i.value.trim()); return i; };

  const tabs = {
    'حسابي': (b) => {
      b.append(h('div', { class: 'listrow' }, icon('user'), h('div', { class: 't' }, h('b', null, S.me?.username || '—'), h('div', { class: 'muted small' }, 'تدير حسابك (الاسم وكلمة المرور) من تطبيق shmsw. الرقم التسلسلي وكلمة سر الربط في «الأجهزة المرتبطة».'))));
      b.append(h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap;margin-top:10px' }, h('button', { class: 'btn danger', onclick: async () => { await S.signOut(); location.reload(); } }, 'تسجيل الخروج')));
      const q = S.chat.quota; if (q) { const l = q.limits || {}, u = q.used || {}; b.append(h('div', { class: 'notice', style: 'margin-top:12px' }, `الباقة: ${q.plan?.name || '—'} · اليوم: ${S.fmt(u.daily_tokens || 0)}${l.daily_tokens ? ' / ' + S.fmt(l.daily_tokens) : ''} توكن · الشهر: ${S.fmt(u.monthly_tokens || 0)}${l.monthly_tokens ? ' / ' + S.fmt(l.monthly_tokens) : ''}`)); }
    },
    'المظهر': (b) => {
      b.append(row('السمة', sel('theme', [['system', 'حسب الجهاز'], ['light', 'فاتحة'], ['dark', 'داكنة']])),
        row('حجم الخط في الواجهة', sel('fontScale', [[0.9, 'صغير'], [1, 'عادي'], [1.12, 'كبير'], [1.25, 'كبير جداً']], Number)),
        row('حجم خط المحرر', sel('editorFont', [[12, '12'], [13, '13'], [14, '14'], [16, '16'], [18, '18']], Number)),
        chk('minimap', 'إظهار الخريطة المصغّرة في المحرر'), chk('wrap', 'التفاف الأسطر الطويلة'));
    },
    'المساعد': (b) => {
      b.append(row('كيف ينادونك؟', txt('callName', 'مثال: يا هندسة')), row('شخصية المساعد / تعليمات دائمة', txt('persona', 'مثال: اشرح بالمصري وببساطة، واستخدم TypeScript دائماً', true)),
        row('طول الردود', sel('replyLen', [['short', 'قصيرة'], ['normal', 'متوازنة'], ['long', 'مفصّلة']])),
        row('الموافقة على أدوات المساعد', sel('approve', [[0, 'اسألني قبل كل تعديل'], [1, 'عدّل الملفات مباشرة (مع زر تراجع) واسألني عن الباقي'], [2, 'نفّذ كل شيء تلقائياً (إلا بعد قراءة محتوى من الإنترنت)']], Number)),
        h('div', { class: 'notice' }, 'ما يصل إلى النموذج يمر عبر خادم shmsw. أوقف المشاركة التالية إن لم تُرد إرسال كودك:'),
        chk('shareFile', 'مشاركة الملف المفتوح والتحديد مع المساعد'), chk('shareTree', 'مشاركة قائمة أسماء الملفات مع المساعد'));
    },
    'الصوت': (b) => {
      b.append(row('مصدر الصوت (تعرّف ونطق)', sel('voiceMode', [['browser', 'صوت جوجل في المتصفح (Chrome/Edge) — مجاني'], ['auto', 'الخادم أولاً ثم المتصفح']])), chk('speak', 'قراءة ردود المساعد بصوت عالٍ'),
        h('div', { class: 'muted small' }, 'الصوت على الخادم يضبطه المشرف من لوحة الإدارة › الصوت. لو تعطّل ينتقل الموقع تلقائياً لصوت المتصفح.'),
        h('button', { class: 'btn', onclick: () => S.voice.speak('أهلاً، أنا شمسو كود. هذا صوتي بالإعدادات الحالية.') }, icon('speaker'), 'تجربة الصوت'));
    },
    'المهارات': (b) => S.skills.panel(b),
    'الذاكرة': (b) => {
      const list = h('div'); b.append(h('div', { class: 'muted small' }, 'معلومات يحفظها المساعد عنك لتُستخدم في كل المحادثات. تُحفظ في متصفحك فقط.'), list);
      const draw = async () => { const m = await S.tools.memory(); list.replaceChildren(...(m.length ? m.map((x) => h('div', { class: 'listrow' }, h('div', { class: 't' }, x.t), h('button', { class: 'btn icon ghost', title: 'حذف', onclick: async () => { await S.kvSet('memory', m.filter((y) => y.id !== x.id)); draw(); } }, icon('trash')))) : [h('p', { class: 'muted' }, 'الذاكرة فارغة.')])); }; draw();
      const add = h('input', { placeholder: 'أضف معلومة يدوياً…' }); add.addEventListener('keydown', async (e) => { if (e.key === 'Enter' && add.value.trim()) { const m = await S.tools.memory(); m.push({ id: S.uid(), t: add.value.trim().slice(0, 300), d: Date.now() }); await S.kvSet('memory', m); add.value = ''; draw(); } }); b.append(add);
    },
    'البيانات': (b) => {
      b.append(h('div', { class: 'notice' }, 'مشاريعك وملفاتك ومحادثاتك محفوظة في متصفحك (IndexedDB) ولا تُرفع لأي خادم. المحادثة مع النموذج فقط تمر عبر الخادم.'),
        h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap;margin-top:10px' },
          h('button', { class: 'btn', onclick: () => S.ws.exportZip() }, icon('download'), 'تصدير المشروع الحالي ZIP'),
          h('button', { class: 'btn danger', onclick: async () => { if (await S.confirm('حذف المحادثات', 'حذف كل سجل المحادثات؟', 'حذف', true)) { await S.db.clear('chats'); S.chat.chat = null; S.chat.mountMsgs(); S.toast('تم الحذف'); } } }, 'مسح سجل المحادثات'),
          h('button', { class: 'btn danger', onclick: async () => { if (await S.confirm('مسح كل شيء', 'حذف كل المشاريع والمحادثات والذاكرة والإعدادات من هذا المتصفح؟', 'مسح الكل', true)) { for (const s of ['files', 'projects', 'chats', 'kv']) await S.db.clear(s); localStorage.clear(); location.reload(); } } }, 'مسح كل بياناتي المحلية')));
    },
  };
  S.openSettings = (start) => {
    const body = h('div', { style: 'display:grid;gap:12px;min-height:260px' }); const bar = h('div', { class: 'stabs' }); let cur = start || 'حسابي';
    const draw = () => { bar.replaceChildren(...Object.keys(tabs).map((k) => h('button', { class: 'stab' + (k === cur ? ' on' : ''), onclick: () => { cur = k; draw(); } }, k))); body.replaceChildren(); tabs[cur](body); };
    const d = S.dialog({ title: 'الإعدادات', body: h('div', null, bar, h('div', { style: 'padding-top:12px' }, body)), footer: [h('button', { class: 'btn primary', onclick: () => d.close() }, 'تم')] }); draw();
  };
  S.accountSheet = () => {
    const f = {}; const mk = (k, label, attrs) => { f[k] = h('input', { dir: 'ltr', ...attrs }); return h('div', { class: 'field' }, h('label', null, label), f[k]); };
    const err = h('div', { class: 'notice bad', hidden: true }); const save = h('button', { class: 'btn primary' }, 'حفظ');
    const d = S.dialog({ title: 'حسابي', body: h('div', { style: 'display:grid;gap:10px' }, mk('name', 'اسم المستخدم', { type: 'text', value: S.me?.username || '', autocomplete: 'username' }), mk('new', 'كلمة مرور جديدة (اتركها فارغة لو لن تغيّرها)', { type: 'password', autocomplete: 'new-password' }), mk('cur', 'كلمة المرور الحالية (مطلوبة)', { type: 'password', autocomplete: 'current-password' }), err), footer: [save, h('button', { class: 'btn', onclick: () => d.close() }, 'إلغاء')] });
    save.onclick = async () => {
      err.hidden = true; const body = { action: 'update', current_password: f.cur.value }; const nm = f.name.value.trim();
      if (nm && nm !== S.me?.username) body.new_username = nm; if (f.new.value) body.new_password = f.new.value;
      if (!body.new_username && !body.new_password) { err.textContent = 'لم تغيّر شيئاً.'; err.hidden = false; return; }
      save.disabled = true;
      try { await S.authCall(body, await S.token()); if (body.new_username) { S.me.username = nm; S.ev.dispatchEvent(new Event('me')); } S.toast('تم حفظ حسابك'); d.close(); } catch (e) { err.textContent = S.errMsg(e); err.hidden = false; save.disabled = false; }
    };
  };
})();
