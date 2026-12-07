import test from 'node:test';
import assert from 'node:assert/strict';
import { playlistOf } from '../.github/scripts/pl.mjs';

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
