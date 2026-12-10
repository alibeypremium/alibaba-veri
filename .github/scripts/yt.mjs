// TV sekmesindeki embed: kanallarının o anki canlı yayın video kimliğini bulur, yt.json üretir.
// Kanallar config/tv-embeds.json'dan okunur (ana sitedeki public/js/tv.js embed:'...' kimlikleriyle aynı tutulmalı). Kanal kimliği (UC…) bir kez bulunup yt.json içinde saklanır.
import fs from 'node:fs';
import path from 'node:path';

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const ID = /^[\w-]{11}$/;

export function channelOf(html) { const m = String(html).match(/"(?:externalChannelId|channelId)":"(UC[\w-]{22})"/); return m ? m[1] : ''; }
// Canlı mı ve hangi video? /channel/UC…/live sayfasında currentVideoEndpoint o anki videoyu, ilk "isLive" alanı canlı olup olmadığını verir
// (canonical adresi JS ile dolduğu için güvenilmez).
export function liveOf(html) {
  const h = String(html);
  // Planlanmış (henüz başlamamış) yayın da "isLive":true taşır; oynatıcı yanıtındaki durum LIVE_STREAM_OFFLINE ise canlı sayılmaz
  // ("isUpcoming" kullanılmaz: önerilen videolarda da geçebilir)
  if (/"playabilityStatus":\{"status":"LIVE_STREAM_OFFLINE"/.test(h)) return '';
  const m = h.match(/"currentVideoEndpoint":.{0,400}?"url":"\/watch\?v=([\w-]{11})/);
  if (m) { const f = h.match(/"isLive":(true|false)/); return f && f[1] === 'true' ? m[1] : ''; }
  const c = h.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/);
  return c && /"isLiveNow":true|"isLive":true/.test(h) ? c[1] : '';
}
// Lite: /live sayfasından canlı video, anlık izleyici sayısı ve kanal resmi. API anahtarı gerekmez.
export function liveInfo(html) {
  const h = String(html), id = liveOf(h);
  const a = h.match(/"avatar":\{"thumbnails":\[\{"url":"(https:[^"]+)"/) || h.match(/<meta property="og:image" content="(https:\/\/yt3\.[^"]+)"/);
  const n = id ? h.match(/"videoViewCountRenderer":\{"viewCount":\{"runs":\[[^\]]*\]\},"isLive":true.{0,200}?"originalViewCount":"(\d+)"/) || h.match(/"originalViewCount":"(\d+)"/) : null;
  return { id: ID.test(id) ? id : '', viewers: n ? +n[1] : null, avatar: a ? a[1].replace(/\\u0026/g, '&') : '' };
}
// Kanal resmi: kanalın kendi sayfasında (/channel/UC…) hep bulunur; canlı sayfasında bazen yoktur
export function avatarOf(html) {
  const h = String(html);
  const m = h.match(/<meta property="og:image" content="(https:\/\/yt3\.[^"]+)"/) || h.match(/<link itemprop="thumbnailUrl" href="(https:\/\/yt3\.[^"]+)"/) || h.match(/"avatar":\{"thumbnails":\[\{"url":"(https:[^"]+)"/);
  return m ? m[1].replace(/\\u0026/g, '&') : '';
}
async function page(u) {
  const r = await fetch(u, { headers: { 'user-agent': UA, 'accept-language': 'tr-TR,tr;q=0.9', cookie: 'CONSENT=YES+cb; SOCS=CAI' }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}

if (process.argv[1] && process.argv[1].endsWith('yt.mjs')) {
  const outFile = process.argv[2] || 'yt.json';
  const embeds = JSON.parse(fs.readFileSync(new URL('../../config/tv-embeds.json', import.meta.url), 'utf8'));
  let prev = { ch: {} };
  try { const r = await fetch('https://raw.githubusercontent.com/' + (process.env.GITHUB_REPOSITORY || 'alibeypremium/alibaba-terminal') + '/veri-yt/yt.json', { signal: AbortSignal.timeout(10000) }); if (r.ok) prev = await r.json(); } catch {}
  const v = {}, ch = { ...(prev.ch || {}) };
  for (const base of embeds) {
    try {
      if (!ch[base]) { ch[base] = channelOf(await page('https://www.youtube.com/watch?v=' + base)); }
      let id = '';
      if (ch[base]) { const h = await page('https://www.youtube.com/channel/' + ch[base] + '/live'); id = liveOf(h); }
      if (id && ID.test(id)) v[base] = id;
      console.log(base, ch[base] || '?', '→', v[base] || 'canlı yayın bulunamadı (sabit kimlik kullanılır)');
    } catch (e) { console.error(base + ': ' + e.message); }
  }
  // Lite sürüm: kişisel YouTube kanal listesinin (config/yt-channels.json) şu an canlı olanları → lv[UC…] = video kimliği
  const lv = {}, av = { ...(prev.av || {}) }, vw = {};
  try {
    const mine = JSON.parse(fs.readFileSync(new URL('../../config/yt-channels.json', import.meta.url), 'utf8'));
    for (const c of mine) {
      try {
        if (!/^UC[\w-]{22}$/.test(c.id)) continue;
        const info = liveInfo(await page('https://www.youtube.com/channel/' + c.id + '/live'));
        if (info.avatar) av[c.id] = info.avatar;
        else if (!av[c.id]) { try { const a = avatarOf(await page('https://www.youtube.com/channel/' + c.id)); if (a) av[c.id] = a; } catch (e) { console.error(c.id + ' resim: ' + e.message); } }
        if (info.id) { lv[c.id] = info.id; if (info.viewers != null) vw[c.id] = info.viewers; }
        console.log(c.id, c.name, '→', info.id ? info.id + ' · ' + info.viewers + ' izleyen' : 'canlı değil');
      } catch (e) { console.error(c.id + ': ' + e.message); }
    }
  } catch (e) { console.error('yt-channels.json: ' + e.message); }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify({ t: Date.now(), v, ch, lv, av, vw }));
}
