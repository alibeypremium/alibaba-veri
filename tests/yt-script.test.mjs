import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { channelOf, liveOf } from '../.github/scripts/yt.mjs';

test('yt.mjs: tv.js\'teki embed kimlikleri okunur, kanal ve canlı yayın sayfadan ayıklanır', () => {
  const ids = JSON.parse(fs.readFileSync(new URL('../config/tv-embeds.json', import.meta.url), 'utf8'));
  assert.ok(ids.length >= 7 && ids.includes('pqq5c6k70kk') && ids.every((i) => i.length === 11));
  assert.equal(channelOf('x"channelId":"UCaO-M1dXacMwtyg0Pvovk4w"y'), 'UCaO-M1dXacMwtyg0Pvovk4w');
  assert.equal(liveOf('<link rel="canonical" href="https://www.youtube.com/watch?v=abcdefghijk"> "isLiveNow":true'), 'abcdefghijk');
  assert.equal(liveOf('<link rel="canonical" href="https://www.youtube.com/watch?v=abcdefghijk"> "isLiveNow":false'), '');
  assert.equal(liveOf('"currentVideoEndpoint":{"commandMetadata":{"webCommandMetadata":{"url":"/watch?v=abcdefghijk"}}} "isLive":true'), 'abcdefghijk');
  assert.equal(liveOf('"currentVideoEndpoint":{"commandMetadata":{"webCommandMetadata":{"url":"/watch?v=abcdefghijk"}}} "isLive":false "isLive":true'), '');
  assert.equal(liveOf('{"videoDetails":{"videoId":"abcdefghijk","isLiveContent":true}}'), '');
  assert.equal(liveOf('<link rel="canonical" href="https://www.youtube.com/channel/UCaO-M1dXacMwtyg0Pvovk4w">'), '');
});

import { liveInfo, avatarOf } from '../.github/scripts/yt.mjs';
test('liveInfo: canlı id, izleyici ve kanal resmi', () => {
  const h = '<link rel="canonical" href="https://www.youtube.com/watch?v=abcdefghijk"> "isLiveNow":true "avatar":{"thumbnails":[{"url":"https://yt3.ggpht.com/x=s88"}]} "videoViewCountRenderer":{"viewCount":{"runs":[{"text":"a"}]},"isLive":true,"originalViewCount":"110"}';
  assert.deepEqual(liveInfo(h), { id: 'abcdefghijk', viewers: 110, avatar: 'https://yt3.ggpht.com/x=s88' });
  assert.equal(liveInfo('<meta property="og:image" content="https://yt3.googleusercontent.com/a"> "isLiveNow":false').viewers, null);
});

test('avatarOf: kanal sayfasından resim (og:image, itemprop, avatar)', () => {
  assert.equal(avatarOf('<meta property="og:image" content="https://yt3.googleusercontent.com/a=s900">'), 'https://yt3.googleusercontent.com/a=s900');
  assert.equal(avatarOf('<link itemprop="thumbnailUrl" href="https://yt3.ggpht.com/b">'), 'https://yt3.ggpht.com/b');
  assert.equal(avatarOf('"avatar":{"thumbnails":[{"url":"https://yt3.ggpht.com/c\\u0026x"'), 'https://yt3.ggpht.com/c&x');
  assert.equal(avatarOf('<html></html>'), '');
});

test('liveOf: planlanmış (başlamamış) yayın canlı sayılmaz', () => {
  const h = '"currentVideoEndpoint":{"commandMetadata":{"webCommandMetadata":{"url":"/watch?v=BfcPku_WMxo"}}} "isLive":true "isUpcoming":true "playabilityStatus":{"status":"LIVE_STREAM_OFFLINE","reason":"2 saat sonra"}';
  assert.equal(liveOf(h), '');
  assert.equal(liveOf(h.replace('LIVE_STREAM_OFFLINE', 'OK')), 'BfcPku_WMxo');
});
