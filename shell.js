/* Door of the web version. Everything (texts, faces, puzzles, code) is encrypted; the password opens it on the phone itself. Nothing is sent anywhere.
   It works without a service worker (browsers inside other apps have none); with one, it also works offline. */
'use strict';
(async () => {
  const $ = q => document.querySelector(q), msg = t => { $('#msg').textContent = t }, bar = x => { $('#barra').hidden = false; $('#barra i').style.width = (x * 100).toFixed(1) + '%' };
  const store = { get: k => { try { return localStorage.getItem(k) } catch (e) { return null } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) { /* private mode */ } }, del: k => { try { localStorage.removeItem(k) } catch (e) { /* private mode */ } } };
  const b64 = u => btoa(String.fromCharCode(...u)), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), CACHE = 'murdoku-dades';
  let enter = null, queued = false; $('#entra').onsubmit = e => { e.preventDefault(); if (enter) enter(); else { queued = true; msg('Un moment…') } };  // somebody may press the button before the rest is ready
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const cache = await (async () => { try { return await caches.open(CACHE) } catch (e) { return null } })();
  if (!window.crypto || !crypto.subtle) { $('#entra').hidden = true; return msg('Aquest navegador no pot obrir-la. Prova-ho amb Safari o Chrome.') }
  // what is published now; without internet, what was published last time
  let meta = null; try { const r = await fetch('meta.json', { cache: 'no-store' }); if (r.ok) { meta = await r.json(); store.set('mdk-meta', JSON.stringify(meta)) } } catch (e) { /* offline */ }
  if (!meta) meta = JSON.parse(store.get('mdk-meta') || 'null');
  const wipe = async () => { store.del('mdk-clau'); store.del('mdk-meta'); try { for (const k of await caches.keys()) if (k.startsWith('murdoku')) await caches.delete(k); for (const r of await navigator.serviceWorker.getRegistrations()) if (r.scope === new URL('./', location.href).href) await r.unregister() } catch (e) { /* nothing kept */ } };
  if (!meta) { $('#entra').hidden = true; return msg('Ara mateix no hi ha connexió. Torna-ho a provar d’aquí a una estona.') }
  if (meta.tancat) { await wipe(); $('#entra').hidden = true; return msg('Aquesta partida ja s’ha acabat. Gràcies per jugar-hi!') }
  if (ios && !standalone) $('#ios').hidden = false;
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  const plain = s => s.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();  // capitals, accents, spaces and hyphens do not matter
  const derive = async pw => new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: un64(meta.salt), iterations: meta.it }, await crypto.subtle.importKey('raw', new TextEncoder().encode(plain(pw)), 'PBKDF2', false, ['deriveBits']), 256));
  const part = async (i, step) => {
    const url = `d/${meta.v}-${i}.bin`; let r = null; try { r = cache && await cache.match(url) } catch (e) { /* no cache */ } if (r) return new Uint8Array(await r.arrayBuffer());
    for (let k = 0; ; k++) try {
      r = await fetch(url); if (!r.ok) throw new Error(r.status); const out = new Uint8Array(meta.parts[i]); let n = 0;
      if (r.body && r.body.getReader) { const rd = r.body.getReader(); for (; ;) { const { done, value } = await rd.read(); if (done) break; out.set(value, n); n += value.length; step && step(value.length) } } else { const a = new Uint8Array(await r.arrayBuffer()); out.set(a); n = a.length; step && step(n) }
      if (n !== out.length) throw new Error('short'); try { cache && await cache.put(url, new Response(out.slice(), { headers: { 'Content-Type': 'application/octet-stream' } })) } catch (e) { /* no room: it will be downloaded again */ } return out
    } catch (e) { if (k > 2) throw new Error('xarxa'); await new Promise(f => setTimeout(f, 800 * (k + 1))) }
  };
  const open = async (key, u) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12) }, key, u.subarray(12)));
  const start = async raw => {
    const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']), total = meta.parts.reduce((a, b) => a + b, 0); let got = 0, dir;
    const first = await part(0); try { dir = JSON.parse(new TextDecoder().decode(await open(key, first))) } catch (e) { throw new Error('clau') } got = first.length;
    store.set('mdk-clau', JSON.stringify({ s: meta.salt, k: b64(raw) })); $('#entra').hidden = true; msg('Preparant els sospitosos…'); bar(got / total);
    const blobs = []; for (let i = 1; i < meta.parts.length; i++) { let seen = 0; const u = await part(i, n => { seen += n; bar((got + seen) / total) }); blobs.push(await open(key, u)); got += u.length; bar(got / total) }
    const text = {}, A = window.ASSETS = {}; for (const [name, p, from, len, type] of dir) { const u = blobs[p].subarray(from, from + len); if (/^text/.test(type)) text[name] = new TextDecoder().decode(u); else A[name] = URL.createObjectURL(new Blob([u], { type })) } blobs.length = 0;
    try { if (cache) for (const k of await cache.keys()) if (!k.url.includes(`/d/${meta.v}-`)) await cache.delete(k); if (navigator.storage && navigator.storage.persist) navigator.storage.persist() } catch (e) { /* not important */ }
    const css = document.createElement('style'); css.textContent = text['app.css'].replace(/url\(([^)]+)\)/g, (m, u) => A[u] ? `url(${A[u]})` : m) + '\nhtml{touch-action:manipulation;-webkit-text-size-adjust:100%;overscroll-behavior-x:none}body{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}'; document.head.append(css);
    const run = s => { const e = document.createElement('script'); e.textContent = s; document.body.append(e) }; run(text['data.js'].replace(/href=\\"([^"\\]+)\\"/g, (m, u) => A[u] ? `href=\\"${A[u]}\\"` : m)); $('#porta').remove(); document.querySelector('#porta-css').remove(); run(text['app.js']);
    // the back gesture of the phone goes to the previous screen of the app, like the button on Android
    const arm = () => { if (!(history.state && history.state.mdk)) history.pushState({ mdk: 1 }, '') }; addEventListener('popstate', () => { if (window.__back && __back()) arm() }); addEventListener('click', arm, true); document.documentElement.dataset.llest = 1
  };
  const fail = e => { msg(e.message === 'clau' ? 'No és aquesta. Torna-hi!' : e.message === 'xarxa' ? 'La connexió s’ha tallat. Torna-ho a provar.' : 'Alguna cosa ha fallat: ' + e.message); $('#entra').hidden = false; $('#barra').hidden = true; $('#entra button').disabled = false };
  enter = async () => { if (!plain($('#clau').value)) return msg(''); $('#entra button').disabled = true; $('#clau').blur(); msg('Un moment…'); try { await start(await derive($('#clau').value)) } catch (x) { fail(x) } };
  const old = JSON.parse(store.get('mdk-clau') || 'null'); if (old && old.s === meta.salt) { $('#entra').hidden = true; try { await start(un64(old.k)) } catch (x) { if (x.message === 'clau') { store.del('mdk-clau'); msg('') ; $('#entra').hidden = false } else fail(x) } } else if (queued) enter();
})();
