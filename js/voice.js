/* voice: cloud STT/TTS through shmsw-stt/shmsw-tts first, browser SpeechRecognition/speechSynthesis as fallback */
(function () {
  const { h, icon, $ } = S; const V = (S.voice = { rec: false, stage: '', failedAt: { stt: 0, tts: 0 }, lastErr: '' });
  const SKIP = 90000;
  const stage = (t) => { V.stage = t; const ta = $('#cin'); if (ta) ta.placeholder = t || 'اكتب رسالتك…'; const hn = $('#vbubble .vb-hint'); if (hn) hn.textContent = t || 'أسمعك… تكلّم الآن (اضغط للإيقاف)'; };

  /* ---- record 16 kHz mono WAV with simple silence detection ---- */
  const record = async (maxSec, onState) => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    const AC = window.AudioContext || window.webkitAudioContext; const ac = new AC(); const src = ac.createMediaStreamSource(stream);
    const proc = ac.createScriptProcessor(4096, 1, 1); const chunks = []; let heard = false, quiet = 0, total = 0; V.stopFn = null;
    return new Promise((resolve) => {
      let finished = false; const fin = (cancel) => { if (finished) return; finished = true; proc.disconnect(); src.disconnect(); stream.getTracks().forEach((t) => t.stop()); const rate = ac.sampleRate; ac.close(); resolve(cancel ? null : { chunks, rate, heard }); };
      V.stopFn = fin; const limit = setTimeout(() => fin(false), maxSec * 1000);
      proc.onaudioprocess = (e) => {
        const d = new Float32Array(e.inputBuffer.getChannelData(0)); chunks.push(d); total += d.length;
        let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; const rms = Math.sqrt(s / d.length);
        if (rms > 0.02) { heard = true; quiet = 0; } else quiet += d.length / ac.sampleRate;
        onState && onState(rms);
        if ((heard && quiet > 1.4) || (!heard && quiet > 7)) { clearTimeout(limit); fin(false); }
      };
      src.connect(proc); proc.connect(ac.destination);
    });
  };
  const toWav = ({ chunks, rate }) => {
    const n = chunks.reduce((a, c) => a + c.length, 0); const all = new Float32Array(n); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
    const ratio = rate / 16000; const len = Math.floor(n / ratio); const pcm = new Int16Array(len);
    for (let i = 0; i < len; i++) { const a = all[Math.floor(i * ratio)] || 0; pcm[i] = Math.max(-1, Math.min(1, a)) * 0x7fff; }
    const buf = new ArrayBuffer(44 + len * 2); const v = new DataView(buf); const w = (p, s) => [...s].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0)));
    w(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, len * 2, true);
    new Int16Array(buf, 44).set(pcm); return new Uint8Array(buf);
  };
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };

  const cloudOk = (k) => !V.failedAt[k] || Date.now() - V.failedAt[k] > SKIP;
  const BR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const browserListen = () => new Promise((resolve, reject) => {
    if (!BR) return reject(new Error('متصفحك لا يدعم التعرّف على الكلام. استخدم Chrome أو اضبط نموذج الصوت من لوحة الإدارة.' + (V.lastErr ? ' (سبب تعذّر الخادم: ' + V.lastErr + ')' : '')));
    const r = new BR(); r.lang = 'ar-EG'; r.interimResults = true; r.continuous = false; let fin = '';
    V.stopFn = () => r.stop();
    r.onresult = (e) => { let t = ''; for (const x of e.results) t += x[0].transcript; fin = t; const ta = $('#cin'); if (ta) ta.value = t; };
    r.onerror = (e) => reject(new Error(e.error === 'not-allowed' ? 'المتصفح لا يسمح بالميكروفون لهذا الموقع. فعّله من إعدادات الموقع.' : 'تعذّر التعرّف على الكلام (' + e.error + ')'));
    r.onend = () => resolve(fin); r.start();
  });

  /* ---- listen: live text goes into the message box, then it auto-sends ---- */
  V.listen = async () => {
    if (V.rec) { V.stopFn && V.stopFn(false); return; }
    if (S.chat.busy) return; V.rec = true; V.paint();
    try {
      let text = '';
      if (S.set.voiceMode !== 'browser' && cloudOk('stt')) {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('الميكروفون يحتاج اتصالاً آمناً (https).');
        stage('🎤 أسمعك… تكلّم الآن'); const rec = await record(20, (rms) => { V.level(rms * 12); });
        if (rec && rec.heard) {
          stage('⏳ جاري تحويل كلامك إلى نص…');
          try { const r = await S.fn('shmsw-stt', { audio_b64: b64(toWav(rec)), mime: 'audio/wav', lang: 'ar' }); text = (r.text || '').trim(); V.lastErr = ''; }
          catch (e) { V.failedAt.stt = Date.now(); V.lastErr = e.message; text = await browserListen(); }
        } else if (rec) throw new Error('لم أسمع صوتاً. تأكد من الميكروفون وحاول مرة أخرى.');
      } else { stage('🎤 أسمعك… تكلّم الآن'); text = await browserListen(); }
      text = (text || '').trim();
      if (text) { const ta = $('#cin'); ta.value = text; stage(''); await S.sleep(700); if (ta.value.trim() === text) S.chat.send(); }
    } catch (e) { S.toast(S.errMsg(e), true); }
    finally { V.rec = false; V.stopFn = null; stage(''); V.paint(); }
  };

  /* ---- speak ---- */
  let audio = null;
  const plain = (t) => t.replace(/```[\s\S]*?```/g, ' (كود) ').replace(/[`*#>_]/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').slice(0, 1200);
  V.stopSpeak = () => { if (audio) { audio.pause(); audio = null; } speechSynthesis.cancel(); };
  V.speak = async (text) => {
    V.stopSpeak(); text = plain(text); if (!text.trim()) return;
    if (S.set.voiceMode !== 'browser' && cloudOk('tts')) {
      try { const r = await S.fn('shmsw-tts', { text }); audio = new Audio('data:' + (r.mime || 'audio/mpeg') + ';base64,' + r.audio_b64); await audio.play(); return; }
      catch (e) { V.failedAt.tts = Date.now(); }
    }
    if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(text); u.lang = 'ar-EG'; const vs = speechSynthesis.getVoices();
      u.voice = vs.find((x) => /google.*(arab|عرب)|ar-EG/i.test(x.name + ' ' + x.lang)) || vs.find((x) => /^ar/i.test(x.lang)) || null; u.rate = 1; speechSynthesis.speak(u);
    }
  };

  V.paint = () => {
    const b = $('#mic-btn'); if (b) { b.classList.toggle('accent', V.rec); b.title = V.rec ? 'إيقاف التسجيل' : 'تحدّث'; }
    let vb = $('#vbubble');
    if (V.rec && !vb) {
      vb = h('div', { id: 'vbubble', role: 'button', tabindex: 0, 'aria-label': 'إيقاف الاستماع', onclick: () => V.listen() }, h('div', { class: 'vb-core' }, h('i', { class: 'b1' }), h('i', { class: 'b2' }), h('i', { class: 'b3' })), h('div', { class: 'vb-hint' }, 'أسمعك… تكلّم الآن (اضغط للإيقاف)'));
      vb.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') V.listen(); }); document.body.append(vb);
    } else if (!V.rec && vb) vb.remove();
    if (vb) vb.querySelector('.vb-hint').textContent = V.stage || 'أسمعك… تكلّم الآن (اضغط للإيقاف)';
  };
  V.level = (x) => { const vb = $('#vbubble'); if (vb) vb.style.setProperty('--lv', Math.min(1, x).toFixed(2)); };
  V.mount = (slot) => { slot.replaceChildren(h('button', { class: 'btn icon ghost', id: 'mic-btn', 'aria-label': 'تحدّث', onclick: V.listen }, icon('mic'))); };
})();
