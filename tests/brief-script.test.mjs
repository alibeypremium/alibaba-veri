import { test } from 'node:test';
import assert from 'node:assert/strict';
import { input, parse, summarize } from '../.github/scripts/brief.mjs';

test('brifing özeti: en çok beğenilen başta, bilinmeyen numara atlanır, anahtar yalnızca başlıkta', async () => {
  const d = new Date().toISOString();
  const { text, refs } = input([{ u: '@a', t: 'bir', d, fav: 1 }, { u: '@b', t: 'iki', d, fav: 9 }, { u: '@c', t: 'eski', d: '2020-01-01T00:00:00Z', fav: 99 }]);
  assert.equal(text, '[1] @b: iki\n[2] @a: bir');
  const items = parse('1,2 | Spor | Maç oynandı.\n7 | Dünya | yok', refs);
  assert.deepEqual(items.map((x) => [x.sec, x.src, x.fav]), [['Spor', ['@b', '@a'], 9]]);
  let seen;
  const out = await summarize('x', 'gizli', async (url, o) => { seen = { url, o }; return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'tamam' }] } }] }) }; });
  assert.equal(out, 'tamam');
  assert.ok(!seen.url.includes('gizli') && seen.o.headers['x-goog-api-key'] === 'gizli');
});
