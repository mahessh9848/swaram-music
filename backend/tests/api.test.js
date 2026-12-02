const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../src/app');
const songService = require('../src/services/songService');
const musicService = require('../src/services/musicService');

let server;
let baseUrl;

test.before(async () => {
  songService.resetFallbackSongs();
  musicService.resetFallbackMusicState();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test.beforeEach(() => {
  songService.resetFallbackSongs();
  musicService.resetFallbackMusicState();
});

async function request(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const body = await res.json();
  return { status: res.status, body };
}

test('GET /health returns service status', async () => {
  const { status, body } = await request('/health');
  assert.equal(status, 200);
  assert.deepEqual(body, { status: 'ok', service: 'swaram-api' });
});

test('Mood and playlist endpoints return all 8 moods and normalized mood codes', async () => {
  const moodsRes = await request('/api/moods');
  assert.equal(moodsRes.status, 200);
  assert.equal(moodsRes.body.length, 8);

  const roadTripRes = await request('/api/moods/roadTrip');
  assert.equal(roadTripRes.status, 200);
  assert.equal(roadTripRes.body.MOOD_CODE, 'ROAD_TRIP');
  assert.equal(roadTripRes.body.playlists.length, 2);

  const missingMood = await request('/api/moods/nonexistent');
  assert.equal(missingMood.status, 404);

  const romanticSongs = await request('/api/playlists/7/songs');
  assert.equal(romanticSongs.status, 200);
  assert.equal(romanticSongs.body.length, 1);
  assert.equal(romanticSongs.body[0].SOURCE_REFERENCE, '/songs/romantic/romantic.mp3');

  const badPlaylist = await request('/api/playlists/abc');
  assert.equal(badPlaylist.status, 400);
});

test('Song CRUD and validation endpoints handle valid and invalid inputs accurately', async () => {
  const listRes = await request('/api/songs');
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.length, 9);
  for (const song of listRes.body) {
    assert.match(song.SOURCE_REFERENCE, /^\/songs\//);
  }

  const moodFilterRes = await request('/api/songs?mood=roadTrip');
  assert.equal(moodFilterRes.status, 200);
  assert.equal(moodFilterRes.body.length, 1);
  assert.equal(moodFilterRes.body[0].TITLE, 'Road Trip');

  const badId = await request('/api/songs/not-a-number');
  assert.equal(badId.status, 400);

  const missingId = await request('/api/songs/9999');
  assert.equal(missingId.status, 404);

  const blankTitle = await request('/api/songs', {
    method: 'POST',
    body: JSON.stringify({ title: '   ' }),
  });
  assert.equal(blankTitle.status, 400);

  const negDuration = await request('/api/songs', {
    method: 'POST',
    body: JSON.stringify({ title: 'Test', duration: -10 }),
  });
  assert.equal(negDuration.status, 400);

  const badSourceType = await request('/api/songs', {
    method: 'POST',
    body: JSON.stringify({ title: 'Test', sourceType: 'INVALID_TYPE' }),
  });
  assert.equal(badSourceType.status, 400);

  const created = await request('/api/songs', {
    method: 'POST',
    body: JSON.stringify({
      title: 'Midnight Raga',
      artist: 'Demo',
      duration: 210,
      language: 'TELUGU',
      moodCode: 'roadTrip',
    }),
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.success, true);

  const updated = await request(`/api/songs/${created.body.songId}`, {
    method: 'PUT',
    body: JSON.stringify({ title: 'Midnight Raga v2', language: 'HINDI' }),
  });
  assert.equal(updated.status, 200);

  const updateMissing = await request('/api/songs/9999', {
    method: 'PUT',
    body: JSON.stringify({ title: 'Nope' }),
  });
  assert.equal(updateMissing.status, 404);

  const deleted = await request(`/api/songs/${created.body.songId}`, { method: 'DELETE' });
  assert.equal(deleted.status, 200);
  assert.equal(deleted.body.deleted, true);

  const deleteAgain = await request(`/api/songs/${created.body.songId}`, { method: 'DELETE' });
  assert.equal(deleteAgain.status, 404);
});

test('Favorites deletion requires userId and only deletes that user favorite', async () => {
  await request('/api/favorites', {
    method: 'POST',
    body: JSON.stringify({ userId: 1, songId: 8 }),
  });
  await request('/api/favorites', {
    method: 'POST',
    body: JSON.stringify({ userId: 2, songId: 8 }),
  });

  // Duplicate favorite is idempotent
  const dup = await request('/api/favorites', {
    method: 'POST',
    body: JSON.stringify({ userId: 1, songId: 8 }),
  });
  assert.equal(dup.status, 200);

  // Missing userId is rejected
  const unscopedDelete = await request('/api/favorites/8', { method: 'DELETE' });
  assert.equal(unscopedDelete.status, 400);

  // Scoped delete removes user 1 only
  const scopedDelete = await request('/api/favorites/8?userId=1', { method: 'DELETE' });
  assert.equal(scopedDelete.status, 200);
  assert.equal(scopedDelete.body.deleted, true);
  assert.deepEqual(musicService.getFallbackFavorites(1), []);
  assert.deepEqual(musicService.getFallbackFavorites(2), [8]);
});
