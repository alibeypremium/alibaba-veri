import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fxToSyn, profileFromSyn, isVideoThumb, pickMp4, parse, picOf, unent, noTco, norm, fullText, profileOf, LIST, INSTANCES } from '../.github/scripts/tw.mjs';

const xml = fs.readFileSync(new URL('./fixtures/tw-list.rss', import.meta.url), 'utf8');

test('tw: RSS ayrıştırılır, yeniden eskiye sıralanır, bozuk kayıt atlanır', () => {
  const it = parse(xml);
  assert.equal(it.length, 3);
  assert.deepEqual(it.map((x) => x.id), ['2122269243089793343', '2122290933093851163', '2122228173530083786']);   // 12:00, 11:29, 10:00
  assert.ok(Date.parse(it[0].d) >= Date.parse(it[1].d) && Date.parse(it[1].d) >= Date.parse(it[2].d));
});

test('tw: varlıklar çözülür; RT/yanıt ön ekleri türe çevrilir; bağlantı x.com\'a çevrilir; görsel pbs.twimg.com olur', () => {
  const by = Object.fromEntries(parse(xml).map((x) => [x.id, x]));
  const a = by['2122290933093851163'];
  assert.equal(a.t, 'SON DAKİKA: Gemi battı & 12 mürettebat kayıp (İHA)');
  assert.equal(a.u, '@pusholder');
  assert.equal(a.k, 'tweet');
  assert.equal(a.l, 'https://x.com/pusholder/status/2122290933093851163');
  assert.equal(a.d, '2026-11-16T11:29:23.000Z');
  assert.equal(a.img, 'https://pbs.twimg.com/media/Gabc123.jpg');
  const rt = by['2122228173530083786'];
  assert.deepEqual([rt.k, rt.t], ['rt', 'Türkiye neden daha az otomobil üretiyor?']);
  const rp = by['2122269243089793343'];
  assert.deepEqual([rp.k, rp.t], ['reply', 'Yazılımı buradan indirebilirsiniz https://gitlab.com/x/y']);
  assert.equal(rp.img, undefined);
});

test('tw: picOf yalnızca bilinen X görsel yollarını kabul eder', () => {
  assert.equal(picOf('<img src="https://n.example/pic/media%2FAB_c-1.png%3Fname%3Dsmall">'), 'https://pbs.twimg.com/media/AB_c-1.png');
  assert.equal(picOf('<img src="https://n.example/pic/ext_tw_video_thumb%2F1%2Fpu%2Fimg%2Fx.jpg">'), 'https://pbs.twimg.com/ext_tw_video_thumb/1/pu/img/x.jpg');
  assert.equal(picOf('<img src="https://pbs.twimg.com/media/AbC_1-x.jpg?format=jpg&amp;name=small">'), 'https://pbs.twimg.com/media/AbC_1-x.jpg');
  assert.equal(picOf('<img src="https://pbs.twimg.com/profile_images/1/a.jpg">'), '', 'avatar kabul edilmez');
  assert.equal(picOf('<img src="https://n.example/pic/evil%2F..%2Fx.jpg">'), '');
  assert.equal(picOf('<img src="https://baska.example/x.jpg">'), '');
  assert.equal(picOf('metin'), '');
});

test('tw: varlık çözücü ve ayarlar', () => {
  assert.equal(unent('a &amp; b &lt;c&gt; &#39;d&#39; &#x131;'), "a & b <c> 'd' ı");
  assert.equal(LIST, '2122284620062294403');
  assert.ok(INSTANCES.length >= 3 && INSTANCES.every((h) => /^[\w.-]+$/.test(h)));
});

test('tw: t.co bağlantıları (örnek adresiyle yeniden yazılmış olanlar dahil) metinden silinir; yalnızca bağlantılı ve görselsiz tweet atlanır', () => {
  assert.equal(noTco('Haber metni https://t.co/AbC123xyz'), 'Haber metni');
  assert.equal(noTco('Önce https://xitter.gq/t.co/n4hQIhEt97 sonra devam'), 'Önce sonra devam');
  assert.equal(noTco('Başka bağlantı https://gitlab.com/x/y kalır'), 'Başka bağlantı https://gitlab.com/x/y kalır');
  const item = (id, title, img) => '<item><title>' + title + '</title><dc:creator>@a</dc:creator><description><![CDATA[<p>x</p>' + (img ? '<img src="' + img + '">' : '') + ']]></description><pubDate>Mon, 16 Nov 2026 12:00:00 GMT</pubDate><guid>' + id + '</guid><link>https://x.test/a/status/' + id + '</link></item>';
  const out = parse('<rss><channel>' + item('2122000000000000001', 'https://t.co/aaaa', 'https://pbs.twimg.com/media/Zz.jpg') + item('2122000000000000002', 'https://t.co/bbbb', '') + item('2122000000000000003', 'Metin https://t.co/cccc', '') + '</channel></rss>');
  assert.deepEqual(out.map((x) => [x.id.slice(-1), x.t]), [['1', ''], ['3', 'Metin']]);
});

test('tw: kullanıcı RSS\'inden görünen ad ve profil resmi alınır; yalnızca X profil resmi adresi kabul edilir', () => {
  const rss = (title, url) => '<rss><channel><title>' + title + '</title><link>x</link><image><title>' + title + '</title><link>x</link><url>' + url + '</url></image><item><title>t</title></item></channel></rss>';
  assert.deepEqual(profileOf(rss('Boşuna Tıklama / @bosunatiklama', 'https://pbs.twimg.com/profile_images/1882143207280029696/vEb6yfNF_400x400.jpg')), { n: 'Boşuna Tıklama', a: 'https://pbs.twimg.com/profile_images/1882143207280029696/vEb6yfNF_bigger.jpg' });
  assert.deepEqual(profileOf(rss('Ad &amp; Soyad / @x', 'https://evil.example/a.jpg')), { n: 'Ad & Soyad', a: '' });
  assert.equal(profileOf('<rss><channel></channel></rss>'), null);
});

test('tw: satır sonları korunur; kesilmiş (…) başlık yerine açıklamadaki tam metin alınır; "RT @x (by @y):" biçimi RT sayılır', () => {
  assert.equal(norm('a  b \n\n\n\n c\t d'), 'a b\n\nc d');
  assert.equal(fullText('<p>Satır bir<br>\n<br>\nSatır iki &amp; üç <a href="x">bağ</a></p><hr/>'), 'Satır bir\n\nSatır iki & üç bağ');
  const item = (title, desc, id) => '<item><title>' + title + '</title><dc:creator>@a</dc:creator><description><![CDATA[' + desc + ']]></description><pubDate>Mon, 16 Nov 2026 12:00:00 GMT</pubDate><guid>' + id + '</guid><link>https://x.test/a/status/' + id + '</link></item>';
  const out = parse('<rss><channel>' + item('Uzun bir tweet başlangıcı burada devam ediyor ve sonra…', '<p>Uzun bir tweet başlangıcı burada devam ediyor ve sonra<br>devamı tam metinde yer alıyor.</p>', '2122000000000000001')
    + item('RT @kaynak (by @a): Paylaşılan haber', '<p>Paylaşılan haber</p>', '2122000000000000002')
    + item('Kısa tweet…', '<p>Tamamen başka bir metin</p>', '2122000000000000003') + '</channel></rss>');
  const by = Object.fromEntries(out.map((x) => [x.id.slice(-1), x]));
  assert.equal(by['1'].t, 'Uzun bir tweet başlangıcı burada devam ediyor ve sonra\ndevamı tam metinde yer alıyor.');
  assert.deepEqual([by['2'].k, by['2'].t], ['rt', 'Paylaşılan haber']);
  assert.equal(by['3'].t, 'Kısa tweet…', 'açıklama başlıkla örtüşmüyorsa başlık kalır');
});

test('parse: çoklu görsel (imgs) ve alıntı tweet (q)', () => {
  const item = (id, title, desc) => `<item><title>${title}</title><dc:creator>@ali</dc:creator><description><![CDATA[${desc}]]></description><pubDate>Mon, 16 Nov 2026 11:00:00 GMT</pubDate><guid>${id}</guid><link>https://nitter.example/ali/status/${id}#m</link></item>`;
  const xml = '<rss><channel><title>x</title>' +
    item('2000000000000000001', 'Üç görsel', '<p>Üç görsel</p><img src="https://nitter.example/pic/orig/media%2FA1.jpg"><img src="https://nitter.example/pic/orig/media%2FA2.jpg"><img src="https://nitter.example/pic/orig/media%2FA1.jpg"><img src="https://evil.example/x.jpg">') +
    item('2000000000000000002', 'Alıntıladım', '<p>Alıntıladım</p><blockquote><b>Haber Ajansı (@haberajansi)</b><p>İç tweet metni https://t.co/abc</p><br><img src="https://nitter.example/pic/orig/media%2FQ1.jpg"><a href="https://nitter.example/haberajansi/status/1999999999999999999#m">https://nitter.example/haberajansi/status/1999999999999999999#m</a></blockquote>') +
    item('2000000000000000003', 'Tek', '<p>Tek</p><img src="https://nitter.example/pic/orig/media%2FS1.jpg">') +
    '</channel></rss>';
  const r = Object.fromEntries(parse(xml).map((x) => [x.id, x]));
  assert.deepEqual(r['2000000000000000001'].imgs, ['https://pbs.twimg.com/media/A1.jpg', 'https://pbs.twimg.com/media/A2.jpg']);
  assert.equal(r['2000000000000000001'].img, 'https://pbs.twimg.com/media/A1.jpg');
  assert.equal(r['2000000000000000003'].imgs, undefined, 'tek görselde imgs yok');
  const q = r['2000000000000000002'].q;
  assert.equal(q.u, '@haberajansi'); assert.equal(q.n, 'Haber Ajansı');
  assert.equal(q.t, 'İç tweet metni');
  assert.equal(q.l, 'https://x.com/haberajansi/status/1999999999999999999');
  assert.equal(q.img, 'https://pbs.twimg.com/media/Q1.jpg');
  assert.equal(r['2000000000000000002'].img, undefined, 'alıntıdaki görsel ana tweet görseli sayılmaz');
});

test('video: küçük resim tanınır, mp4 seçimi (≤1,5 Mbps en yükseği; HLS ve yabancı adres atılır)', () => {
  assert.ok(isVideoThumb('https://pbs.twimg.com/amplify_video_thumb/1/img/a.jpg'));
  assert.ok(isVideoThumb('https://pbs.twimg.com/tweet_video_thumb/a.jpg'));
  assert.ok(!isVideoThumb('https://pbs.twimg.com/media/a.jpg'));
  const v = (bitrate, url, content_type = 'video/mp4') => ({ bitrate, url, content_type });
  const j = { mediaDetails: [{ video_info: { variants: [
    v(0, 'https://video.twimg.com/a/pl/x.m3u8', 'application/x-mpegURL'),
    v(432000, 'https://video.twimg.com/a/320.mp4'), v(1280000, 'https://video.twimg.com/a/720.mp4'), v(8768000, 'https://video.twimg.com/a/1080.mp4'),
    v(900000, 'https://evil.example/x.mp4')] } }] };
  assert.equal(pickMp4(j), 'https://video.twimg.com/a/720.mp4');
  assert.equal(pickMp4({ mediaDetails: [{ video_info: { variants: [v(8768000, 'https://video.twimg.com/a/1080.mp4'), v(5e6, 'https://video.twimg.com/a/540.mp4')] } }] }), 'https://video.twimg.com/a/540.mp4', 'hepsi büyükse en düşük');
  assert.equal(pickMp4({ mediaDetails: [{ type: 'photo' }] }), '');
  assert.equal(pickMp4(null), '');
});

test('profil yedeği: tweet-result "user" alanından ad ve büyük profil resmi', () => {
  const j = { user: { name: '  Multiplayer  TV ', screen_name: 'Multiplayer_TV', profile_image_url_https: 'https://pbs.twimg.com/profile_images/123/abc_normal.jpg' } };
  assert.deepEqual(profileFromSyn(j), { n: 'Multiplayer TV', a: 'https://pbs.twimg.com/profile_images/123/abc_bigger.jpg' });
  assert.deepEqual(profileFromSyn({ user: { name: 'X', profile_image_url_https: 'https://evil.example/a.jpg' } }), { n: 'X', a: '' });
  assert.equal(profileFromSyn({}), null);
  assert.equal(profileFromSyn(null), null);
});

test('popüler havuzu: 24 saatten eski düşer, beğeni korunur, art arda hatada durur', async () => {
  const { mergePop, popDue, fillLikes } = await import('../.github/scripts/tw.mjs');
  const now = Date.now(), at = (h) => new Date(now - h * 36e5).toISOString();
  const pool = mergePop([{ id: '1', d: at(2), fav: 50, ct: now }, { id: '2', d: at(30), fav: 999 }], [{ id: '1', d: at(2), t: 'x' }, { id: '3', d: at(1) }], now);
  assert.deepEqual(pool.map((x) => x.id), ['3', '1']);
  assert.equal(pool[1].fav, 50);
  assert.deepEqual(popDue(pool, now).map((x) => x.id), ['3']);
  assert.equal(await fillLikes(pool, async () => ({ favorite_count: 7 }), 0), 1);
  assert.equal(pool[0].fav, 7);
  let calls = 0;
  await fillLikes(Array.from({ length: 9 }, (_, i) => ({ id: String(i) })), async () => { calls++; throw new Error('429'); }, 0);
  assert.equal(calls, 5);
});

test('fxtwitter yanıtından mp4 seçilir (syndication 403 verince yedek)', () => {
  const v = (b, u, t = 'video/mp4') => ({ url: u, bitrate: b, content_type: t });
  const j = { tweet: { media: { all: [{ type: 'photo' }, { type: 'video', variants: [v(0, 'https://video.twimg.com/a/pl/x.m3u8?tag=29', 'application/x-mpegURL'), v(432000, 'https://video.twimg.com/a/320.mp4?tag=29'), v(1280000, 'https://video.twimg.com/a/720.mp4?tag=29'), v(8768000, 'https://video.twimg.com/a/1080.mp4?tag=29')] }] } } };
  assert.equal(pickMp4(fxToSyn(j)), 'https://video.twimg.com/a/720.mp4?tag=29');
  assert.equal(pickMp4(fxToSyn({})), '');
});
