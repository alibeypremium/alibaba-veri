import test from 'node:test';
import assert from 'node:assert/strict';
import { playlistOf, embeddable, filterEmbeddable } from '../.github/scripts/pl.mjs';

const page = d => '<html><script>var ytInitialData = ' + JSON.stringify(d) + ';</script></html>';

test('playlistOf: video kimlikleri, adlar, liste adı; oynatılamayanlar ve tekrarlar atlanır', () => {
  const html = page({
    header: { playlistHeaderRenderer: { title: { simpleText: 'Çizgi Film' } } },
    contents: [
      { playlistVideoRenderer: { videoId: 'AAAAAAAAAAA', title: { runs: [{ text: 'Bölüm 1' }] }, isPlayable: true } },
      { playlistVideoRenderer: { videoId: 'BBBBBBBBBBB', title: { simpleText: 'Bölüm 2' } } },
      { playlistVideoRenderer: { videoId: 'CCCCCCCCCCC', title: { simpleText: 'Silinmiş' }, isPlayable: false } },
      { playlistVideoRenderer: { videoId: 'AAAAAAAAAAA', title: { simpleText: 'Tekrar' } } },
      { playlistVideoRenderer: { videoId: 'kısa', title: { simpleText: 'Geçersiz' } } }
    ]
  });
  assert.deepEqual(playlistOf(html), { n: 'Çizgi Film', v: [['AAAAAAAAAAA', 'Bölüm 1'], ['BBBBBBBBBBB', 'Bölüm 2']] });
});

test('playlistOf: ytInitialData okunamazsa kimlikler yedek düzenle alınır; boş sayfa boş döner', () => {
  const r = playlistOf('<html>"playlistVideoRenderer":{"videoId":"DDDDDDDDDDD","x":1} "playlistVideoRenderer":{"videoId":"EEEEEEEEEEE"}</html>');
  assert.deepEqual(r.v, [['DDDDDDDDDDD', ''], ['EEEEEEEEEEE', '']]);
  assert.deepEqual(playlistOf('<html></html>'), { n: '', v: [] });
});

test('playlistOf: yeni YouTube düzeni (lockupViewModel), liste adı <title> içinden', () => {
  const html = '<title>Afacan &#39;Louie - YouTube</title>' + page({ items: [
    { lockupViewModel: { contentId: 'FFFFFFFFFFF', contentType: 'LOCKUP_CONTENT_TYPE_VIDEO', metadata: { lockupMetadataViewModel: { title: { content: 'Bölüm 1' } } } } },
    { lockupViewModel: { contentId: 'PLxxxxxxxxxxxxxxxxxx', contentType: 'LOCKUP_CONTENT_TYPE_PLAYLIST' } },
    { lockupViewModel: { contentId: 'GGGGGGGGGGG', contentType: 'LOCKUP_CONTENT_TYPE_VIDEO' } }
  ] });
  assert.deepEqual(playlistOf(html), { n: "Afacan 'Louie", v: [['FFFFFFFFFFF', 'Bölüm 1'], ['GGGGGGGGGGG', '']] });
});

test('embeddable/filterEmbeddable: gömmeye kapalı (401/404) elenir, geçici hata ve çalışanlar kalır', async () => {
  const st = { AAAAAAAAAAA: 200, BBBBBBBBBBB: 401, CCCCCCCCCCC: 404, DDDDDDDDDDD: 500 };
  const fake = async u => { const id = decodeURIComponent(u).match(/v=([\w-]{11})/)[1]; return { status: st[id], ok: st[id] === 200 }; };
  assert.equal(await embeddable('AAAAAAAAAAA', fake), true);
  assert.equal(await embeddable('BBBBBBBBBBB', fake), false);
  assert.equal(await embeddable('DDDDDDDDDDD', fake), null);
  const list = Object.keys(st).map(i => [i, 'x']);
  const known = {};
  assert.deepEqual((await filterEmbeddable(list, known, fake)).map(x => x[0]), ['AAAAAAAAAAA', 'DDDDDDDDDDD']);
  assert.equal(known.BBBBBBBBBBB, false);
});
