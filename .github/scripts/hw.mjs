// Hot Wheels (Mercedes-Benz ve BMW) listesi: orangetrackdiecast.com "master list" sayfalarından hw.json üretir.
//   hw.json : { t, y: { "2027": [{n, u, i, c, s}], "2026": [...] } }   n=ad, u=bağlantı (varsa), i=görsel, c=kategori (Premium…), s=seri
//   hwc.json: Koleksiyon sitesindeki Track paneli için; Mercedes-Benz, BMW ve Tesla, TÜM hatlar. Aynı şema + b (M|B|T).
// Kullanım: node .github/scripts/hw.mjs out
// Marka süzgecini değiştirmek için BRAND'i, yıl eklemek için YEARS'ı düzenle.
import * as cheerio from 'cheerio';
import fs from 'node:fs';
import path from 'node:path';

export const YEARS = ['2027', '2026'];
export const BRAND = /\b(mercedes|bmw)\b/i;
export const BRAND_ALL = /\b(mercedes|bmw|tesla|unimog)\b|\bAMG\b/i;   // Koleksiyon sitesi: Tesla da dahil
export const ANY_CAT = /./;
export const brandOf = (n) => (/tesla/i.test(n) ? 'T' : /bmw/i.test(n) ? 'B' : 'M');
export const CATS = /^(premium|ultra premium|extensions)$/i;   // yalnızca bu kategoriler (Silver Series, yıldönümü vb. alınmaz)
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const src = (y) => 'https://orangetrackdiecast.com/' + y + '-hot-wheels-master-list-of-all-lines/';

const sp = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const cleanSub = (s) => sp(s).replace(/\s*\(\s*[A-Z]\s*\)\s*$/, '').replace(/\*+$/, '').trim();   // "Power Trip (R)" → "Power Trip"
const catOf = (s) => sp(s).split('/').pop().trim();                                              // "Mattel Creations / Ultra Premium" → "Ultra Premium"
const imgOf = ($, el) => {
  const im = $(el).find('img').first(), s = im.attr('src') || im.attr('data-orig-file') || '';
  return /^https:\/\/orangetrackdiecast\.com\/wp-content\/uploads\//.test(s) ? s.split('?')[0] : '';
};
const linkOf = ($, el) => {
  const h = $(el).find('a[href]').first().attr('href') || '';
  return /^https?:\/\//.test(h) ? h : '';
};

// "Yeni" rozeti için zaman damgaları (yalnızca hwc.json): s0 = araç ilk görüldüğünde, i0 = görseli ilk geldiğinde (ms).
// Önceki dosyada hiç bulunmayan araç = yeni (s0=şimdi). Önceki dosya yoksa ya da eski biçimdeyse (damga yok) mevcutlar "eski" sayılır (0).
export function stamp(list, prev, now) {
  const key = (x) => x.n + '|' + x.s + '|' + x.c;
  const old = new Map((prev || []).map((x) => [key(x), x]));
  const first = !prev || !prev.length;
  return list.map((x) => {
    const p = old.get(key(x));
    const o = { ...x };
    if (p) {
      o.s0 = p.s0 || 0;
      o.i0 = p.i0 || (x.i && !p.i && p.s0 !== undefined ? now : 0);
    } else {
      o.s0 = first ? 0 : now;
      o.i0 = 0;
    }
    return o;
  });
}

export function parse(html, { brand = BRAND, cats = CATS } = {}) {
  const $ = cheerio.load(html);
  const out = [], seen = new Set();
  let cat = '', line = '', sub = '';
  const add = (n, u, i, c, s) => {
    n = sp(n).replace(/\*+$/, '').trim();
    if (!n || !brand.test(n) || !cats.test(c)) return;
    const k = n + '|' + s;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ n, u: /^https:\/\/collabs\.shop\//.test(u) ? '' : u, i, c, s });   // collabs.shop kısa bağlantıları kalkmış/404 veriyor (Chrome'da doğrulandı)
  };
  $('article').first().find('h1,h2,h3,table,.wp-block-media-text').each((_, el) => {
    const t = el.tagName;
    if (t === 'h2') { cat = catOf($(el).text()); line = ''; sub = ''; return; }
    if (t === 'h1') { const x = sp($(el).text()); if (!/master list/i.test(x)) { line = x; sub = ''; } return; }
    if (t === 'h3') { sub = cleanSub($(el).text()); return; }
    if (t === 'table') {
      const rows = $(el).find('tr').toArray();
      if (!rows.length) return;
      const cells = (r) => $(r).children('th,td').toArray();
      const head = cells(rows[0]).map((c) => sp($(c).text()));
      const hasHead = head.some((x) => /^(#|casting|product)$/i.test(x));
      let ci = head.findIndex((x) => /^(casting|product)$/i.test(x));
      if (ci < 0) ci = head.findIndex((x) => x && !/^\d+(\/\d+)?$/.test(x));
      for (const r of rows.slice(hasHead ? 1 : 0)) {
        const c = cells(r)[ci];
        if (!c) continue;
        add($(c).find('strong').first().text() || $(c).find('a').first().text() || $(c).text(), linkOf($, c), imgOf($, r), cat, [line, sub].filter(Boolean).join(' · '));
      }
      return;
    }
    // Paket blokları (2'li, takım taşıyıcı, display set): resim solda, başlık + araç listesi sağda
    const title = sp($(el).find('h4').first().text());
    const s = [line, title].filter(Boolean).join(' · ');
    $(el).find('li').each((__, li) => add($(li).text(), linkOf($, li), imgOf($, el), cat, s));
  });
  return out;
}

async function get(u) {
  const r = await fetch(u, { headers: { 'user-agent': UA, 'accept-language': 'en' }, signal: AbortSignal.timeout(40000), redirect: 'follow' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.text();
}

if (process.argv[1] && process.argv[1].endsWith('hw.mjs')) {
  const dir = process.argv[2] || 'out';
  const read = (f) => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')).y || {}; } catch { return {}; } };
  const prev = { 'hw.json': read('hw.json'), 'hwc.json': read('hwc.json') };
  const y = {}, yc = {}, durum = {};
  for (const yr of YEARS) {
    try {
      const html = await get(src(yr));
      const list = parse(html);
      if (!list.length) throw new Error('hiç araç bulunamadı');
      y[yr] = list;
      yc[yr] = stamp(parse(html, { brand: BRAND_ALL, cats: ANY_CAT }).map((x) => ({ ...x, b: brandOf(x.n) })), prev['hwc.json'][yr], Date.now());
      durum[yr] = { tamam: true, arac: yc[yr].length };
      console.log(yr + ': hw ' + list.length + ' araç, hwc ' + yc[yr].length + ' araç');
    } catch (e) {
      console.error(yr + ': ' + e.message);
      durum[yr] = { tamam: false, hata: String(e.message).slice(0, 120) };
      if (prev['hw.json'][yr]) y[yr] = prev['hw.json'][yr];   // başarısız olan yıl eski veriyle kalsın
      if (prev['hwc.json'][yr]) yc[yr] = prev['hwc.json'][yr];
    }
  }
  if (!Object.keys(y).length) { console.error('veri alınamadı'); process.exit(1); }
  fs.mkdirSync(dir, { recursive: true });
  const t = Date.now();
  fs.writeFileSync(path.join(dir, 'hw-durum.json'), JSON.stringify({ t, yillar: durum }));   // panel okur
  fs.writeFileSync(path.join(dir, 'hw.json'), JSON.stringify({ t, y }));
  if (Object.keys(yc).length) fs.writeFileSync(path.join(dir, 'hwc.json'), JSON.stringify({ t, y: yc }));
}
