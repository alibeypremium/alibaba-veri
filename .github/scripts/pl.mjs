// Lite "Cartoons TV": config/cartoons.json'daki YouTube oynatma listelerinin video kimliklerini ve adlarını çeker → pl.json
// Çıktı: {t, p:{<liste kimliği>:{n:<liste adı>, v:[[<video kimliği>,<ad>],…]}}}  (Lite her açışta rastgele bir listeden rastgele video seçer)
// Sitedeki public/lite/lite.js CARTOON_PL listesi (yedek: liste gömme) ile aynı kimlikler tutulmalı.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const VID = /^[\w-]{11}$/;
const PL = /^PL[\w-]{16,40}$/;
const MAX = 100;

function initialData(html) {
  const m = String(html).match(/var ytInitialData\s*=\s*(\{.*?\});\s*<\/script>/s);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch (e) { return null; }
}
function walk(o, f) {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) { for (const x of o) walk(x, f); return; }
  f(o);
  for (const k in o) walk(o[k], f);
}
const txt = t => t ? (t.simpleText || (t.runs || []).map(r => r.text).join('')) : '';

// Oynatma listesi sayfasından {n, v:[[id,ad],…]}
export function playlistOf(html) {
  const data = initialData(html), v = [], seen = new Set();
  let n = '';
  if (data) {
    walk(data, o => {
      if (o.playlistVideoRenderer) {
        const r = o.playlistVideoRenderer;
        if (VID.test(r.videoId || '') && !seen.has(r.videoId) && r.isPlayable !== false) { seen.add(r.videoId); v.push([r.videoId, txt(r.title).slice(0, 120)]); }
      }
      if (!n && o.playlistHeaderRenderer) n = txt(o.playlistHeaderRenderer.title);
      // yeni YouTube düzeni: liste öğeleri lockupViewModel
      const l = o.lockupViewModel;
      if (l && VID.test(l.contentId || '') && /VIDEO/.test(l.contentType || 'VIDEO') && !seen.has(l.contentId)) {
        seen.add(l.contentId);
        const m = l.metadata && l.metadata.lockupMetadataViewModel;
        v.push([l.contentId, String((m && m.title && m.title.content) || '').slice(0, 120)]);
      }
    });
  }
  if (!n) { const t = String(html).match(/<title>([^<]*?)(?: - YouTube)?<\/title>/); if (t) n = t[1].replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"'); }
  if (!v.length) {   // yedek: yalnızca kimlikler
    for (const m of String(html).matchAll(/"playlistVideoRenderer":\{"videoId":"([\w-]{11})"/g)) if (!seen.has(m[1])) { seen.add(m[1]); v.push([m[1], '']); }
  }
  return { n: n.slice(0, 120), v: v.slice(0, MAX) };
}
// Gömmeye kapalı videolar oEmbed'de 401 verir; Lite'ta "video değişiyor/oynamıyor" yapmasın diye elenir.
export async function embeddable(id, fetcher = fetch) {
  try {
    const r = await fetcher('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id), { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(10000) });
    if (r.status === 401 || r.status === 403 || r.status === 404) return false;
    return r.ok ? true : null;   // null: bilinmiyor (geçici hata)
  } catch (e) { return null; }
}
export async function filterEmbeddable(list, known = {}, fetcher = fetch, conc = 8) {
  const out = new Array(list.length);
  let i = 0;
  await Promise.all(Array.from({ length: conc }, async () => {
    while (i < list.length) {
      const k = i++, id = list[k][0];
      const v = known[id] !== undefined ? known[id] : await embeddable(id, fetcher);
      out[k] = v;
      known[id] = v;
    }
  }));
  return list.filter((_, k) => out[k] !== false);   // bilinmeyenler (null) kalır
}
async function page(u) {
  const r = await fetch(u, { headers: { 'user-agent': UA, 'accept-language': 'tr-TR,tr;q=0.9', cookie: 'CONSENT=YES+cb; SOCS=CAI' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}
async function prevOf() {
  try {
    const r = await fetch('https://raw.githubusercontent.com/' + (process.env.GITHUB_REPOSITORY || 'alibeypremium/alibaba-veri') + '/veri-pl/pl.json?t=' + Date.now(), { signal: AbortSignal.timeout(10000) });
    return r.ok ? await r.json() : {};
  } catch (e) { return {}; }
}
async function main(out) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const cfg = JSON.parse(fs.readFileSync(path.join(here, '..', '..', 'config', 'cartoons.json'), 'utf8'));
  const prev = await prevOf(), p = {}, known = {};
  for (const id of cfg.playlists.filter(x => PL.test(x))) {
    try {
      const html = await page('https://www.youtube.com/playlist?list=' + id), r = playlistOf(html);
      if (r.v.length) {
        const before = r.v.length;
        r.v = await filterEmbeddable(r.v, known);
        console.log(id, 'gömülebilir:', r.v.length + '/' + before);
        p[id] = r;
      }
      else throw new Error('video yok (sayfa ' + html.length + ' bayt; ytInitialData=' + /ytInitialData/.test(html) + ' playlistVideoRenderer=' + /playlistVideoRenderer/.test(html) + ' lockupViewModel=' + /lockupViewModel/.test(html) + ' consent=' + /consent\.youtube/.test(html) + ' baslik=' + ((html.match(/<title>([^<]*)/) || [])[1] || '') + ')');
      console.log(id, r.v.length, 'video', r.n);
    } catch (e) {
      console.error(id + ': ' + e.message);
      if (prev.p && prev.p[id]) p[id] = prev.p[id];   // hata olursa önceki liste kalır
    }
  }
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ t: Date.now(), p }));
  if (!Object.keys(p).length) { console.error('hiç liste alınamadı'); process.exit(1); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv[2] || 'out/pl.json');
