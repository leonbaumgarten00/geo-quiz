// ---------- Konto und Cloud-Synchronisierung (Supabase) ----------
// Optional: Ohne Anmeldung bleibt alles wie bisher nur im Browser (localStorage). Mit Anmeldung werden alle
// Einträge gq.* (Fortschritt, Bestwerte, Einstellungen) in der Tabelle public.progress gespeichert, eine Zeile je Schlüssel.
// Einrichtung: siehe SUPABASE.md. Solange CLOUD.url leer ist, erscheint der Konto-Bereich nicht.
const CLOUD = {
  url: 'https://sllcqxfwtlnzjbewoxps.supabase.co',          // Project URL, z. B. https://abcdefghijkl.supabase.co
  key: 'sb_publishable_Tpy21d1CrkOW_hT3nJjlIQ_PK6Au5PT',          // Publishable key (sb_publishable_…) oder anon public key; darf öffentlich im Code stehen
  google: false,    // true, sobald der Google-Anbieter in Supabase eingerichtet ist
  code: false       // true, wenn die Login-E-Mail auch den Code {{ .Token }} enthält (nur mit eigenem SMTP änderbar)
};

window.Cloud = (() => {
  const {store, t, lang} = window.GQ;
  const on = !!(CLOUD.url && CLOUD.key);
  const LOCAL_ONLY = new Set(['gq._ts', 'gq.factMin']);   // gerätebezogen, wird nicht abgeglichen
  const synced = k => k.startsWith('gq.') && !LOCAL_ONLY.has(k);
  let sb = null, user = null, timer = 0, busy = null, again = false, lastSync = 0, status = '', loading = null;

  // Bibliothek erst laden, wenn sie gebraucht wird (angemeldet, Rückkehr vom Login-Link oder Klick auf Anmelden)
  const hasSession = () => Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k));
  const fromLink = () => /access_token=|error_description=/.test(location.hash) || /[?&]code=/.test(location.search);
  function load() {
    if (!loading) loading = new Promise((ok, fail) => {
      const s = document.createElement('script'); s.src = 'vendor/supabase.js?v=2.120.0'; s.onload = ok; s.onerror = fail; document.head.appendChild(s);
    }).then(() => {
      sb = supabase.createClient(CLOUD.url, CLOUD.key, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true}});
      sb.auth.onAuthStateChange((ev, session) => {
        const was = user && user.id; user = session ? session.user : null;
        render();
        if (user && user.id !== was) setTimeout(sync, 0);   // nicht im Callback selbst auf Supabase warten
      });
      return sb;
    });
    return loading;
  }

  // ---------- Zusammenführen ----------
  const ts = () => store.get('gq._ts') || {};
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // Wiederholen: je Region gilt der zuletzt geänderte Eintrag; alte Einträge ohne Zeitstempel: späteres Fälligkeitsdatum
  function mergeSrs(a, b) {
    const out = {...a};
    for (const [id, e] of Object.entries(b || {})) {
      const o = out[id];
      if (!o || (e[2] || 0) > (o[2] || 0) || (e[2] || 0) === (o[2] || 0) && e[1] > o[1]) out[id] = e;
    }
    return out;
  }
  // Bestwerte: der bessere Lauf (wie in finish() in app.js)
  const better = (a, b) => !a ? b : !b ? a : b.score > a.score || b.score === a.score && b.time < a.time ? b : a;
  function merge(k, l, r) {   // l, r: {v, t}
    if (k.startsWith('gq.srs.')) return {v: mergeSrs(l.v, r.v), t: Math.max(l.t, r.t)};
    if (k.startsWith('gq.best.')) return {v: better(l.v, r.v), t: Math.max(l.t, r.t)};
    return r.t > l.t ? r : l;   // Einstellungen: die neuere Wahl gilt
  }

  // ---------- Abgleich: alles holen, zusammenführen, Abweichungen hochladen ----------
  async function sync() {
    if (!sb || !user) return;
    if (busy) { again = true; return busy; }
    busy = (async () => {
      setStatus('syncing');
      try {
        const {data, error} = await sb.from('progress').select('key,value,ts');
        if (error) throw error;
        const remote = new Map(data.map(r => [r.key, {v: r.value, t: Number(r.ts)}]));
        const m = ts(), up = [];
        let changedLocal = false;
        const keys = new Set([...remote.keys(), ...Object.keys(localStorage).filter(synced)]);
        // Zwischen Lesen und Schreiben von localStorage wird nicht gewartet, damit keine Antwort verloren geht
        for (const k of keys) {
          if (!synced(k)) continue;
          const lv = store.get(k), l = lv === null ? null : {v: lv, t: m[k] || 0}, r = remote.get(k);
          const res = !l ? r : !r ? l : merge(k, l, r);
          if (!l || !same(res.v, l.v)) { localStorage.setItem(k, JSON.stringify(res.v)); m[k] = res.t; changedLocal = true; }
          if (!r || !same(res.v, r.v)) up.push({user_id: user.id, key: k, value: res.v, ts: res.t || Date.now()});
        }
        localStorage.setItem('gq._ts', JSON.stringify(m));
        if (changedLocal) GQ.reloadFromStore();
        for (let i = 0; i < up.length; i += 200) {
          const {error: e2} = await sb.from('progress').upsert(up.slice(i, i + 200), {onConflict: 'user_id,key'});
          if (e2) throw e2;
        }
        lastSync = Date.now(); setStatus('ok');
      } catch (e) {
        console.error('Cloud-Sync', e); setStatus(navigator.onLine ? 'error' : 'offline');
      }
    })();
    await busy; busy = null;
    if (again) { again = false; return sync(); }
  }
  function changed(k) {
    if (!user || !synced(k)) return;
    clearTimeout(timer); timer = setTimeout(sync, 3000);
  }
  function flush() { if (timer) { clearTimeout(timer); timer = 0; sync(); } }

  // ---------- Anmelden ----------
  const redirect = () => location.origin + location.pathname;
  async function sendLink(email) {
    await load();
    const {error} = await sb.auth.signInWithOtp({email, options: {emailRedirectTo: redirect()}});
    if (error) throw error;
  }
  async function verifyCode(email, token) {
    await load();
    const {error} = await sb.auth.verifyOtp({email, token, type: 'email'});
    if (error) throw error;
  }
  async function google() { await load(); await sb.auth.signInWithOAuth({provider: 'google', options: {redirectTo: redirect()}}); }
  async function signOut() { await flush(); await sync(); await sb.auth.signOut(); user = null; render(); }

  // ---------- Oberfläche (Bereich „Konto“ in den Einstellungen) ----------
  const $ = id => document.getElementById(id);
  let sentTo = '';
  function setStatus(s) { status = s; render(); }
  function msg(text, bad) { const el = $('acMsg'); el.textContent = text || ''; el.classList.toggle('bad', !!bad); }
  function render() {
    if (!on) return;
    $('account').hidden = false;
    $('acOut').hidden = !!user; $('acIn').hidden = !user;
    $('acGoogle').hidden = !CLOUD.google;
    $('acCode').hidden = !(sentTo && CLOUD.code);
    if (user) {
      $('acWho').textContent = t('acWho', {e: user.email || ''});
      const tm = lastSync ? new Date(lastSync).toLocaleTimeString(lang() === 'de' ? 'de-DE' : 'en-GB', {hour: '2-digit', minute: '2-digit'}) : '';
      $('acState').textContent = status === 'syncing' ? t('acSyncing') : status === 'error' ? t('acErr') : status === 'offline' ? t('acOffline') : tm ? t('acSynced', {t: tm}) : '';
      $('acState').classList.toggle('bad', status === 'error');
    }
  }
  function init() {
    if (!on) return;
    const busyBtn = async (b, fn) => { b.disabled = true; try { await fn(); } catch (e) { console.error(e); msg(t('acFail', {m: e.message || e}), true); } finally { b.disabled = false; } };
    const send = () => {
      const email = $('acEmail').value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { msg(t('acBadMail'), true); $('acEmail').focus(); return; }
      busyBtn($('acSend'), async () => { await sendLink(email); sentTo = email; msg(t(CLOUD.code ? 'acSentCode' : 'acSent', {e: email})); render(); $('acToken').focus(); });
    };
    const code = () => {
      const tok = $('acToken').value.replace(/\s/g, '');
      if (!/^\d{6,10}$/.test(tok)) { msg(t('acBadCode'), true); return; }
      busyBtn($('acVerify'), async () => { await verifyCode(sentTo, tok); sentTo = ''; $('acToken').value = ''; msg(''); render(); });
    };
    $('acSend').onclick = send;
    $('acVerify').onclick = code;
    // Enter im Feld: senden bzw. bestätigen statt die Einstellungen zu schließen
    $('acEmail').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); send(); } });
    $('acToken').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); code(); } });
    $('acGoogle').onclick = () => busyBtn($('acGoogle'), google);
    $('acLogout').onclick = () => busyBtn($('acLogout'), signOut);
    $('acSyncNow').onclick = () => busyBtn($('acSyncNow'), sync);
    // Beim Verlassen hochladen, beim Zurückkehren abgleichen (z. B. nach dem Üben am anderen Gerät)
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); else if (user && Date.now() - lastSync > 30000) sync(); });
    addEventListener('online', () => { if (user) sync(); });
    render();
    if (hasSession() || fromLink()) load().catch(e => console.error('Supabase laden', e));
  }
  return {on, init, changed, sync, render};
})();
Cloud.init();
