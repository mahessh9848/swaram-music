import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '..');
const publicDir = path.join(frontendRoot, 'public');

// Setup lightweight globals for browser modules imported in Node
class FakeAudio {
  constructor() {
    this.src = '';
    this.preload = 'metadata';
    this.currentTime = 0;
    this.duration = 0;
    this.volume = 1;
    this.readyState = 0;
    this.ended = false;
    this.paused = true;
    this._listeners = new Map();
    this._attrs = new Map();
  }
  addEventListener(event, cb) {
    if (!this._listeners.has(event)) this._listeners.set(event, []);
    this._listeners.get(event).push(cb);
  }
  dispatch(event) {
    for (const cb of this._listeners.get(event) || []) cb({});
  }
  setAttribute(k, v) {
    this._attrs.set(k, v);
  }
  getAttribute(k) {
    if (k === 'src') return this.src || null;
    return this._attrs.get(k) || null;
  }
  removeAttribute(k) {
    if (k === 'src') this.src = '';
    this._attrs.delete(k);
  }
  load() {
    this.loadCount = (this.loadCount || 0) + 1;
  }
  async play() {
    this.paused = false;
    this.ended = false;
    this.dispatch('playing');
  }
  pause() {
    this.paused = true;
    this.dispatch('pause');
  }
}

globalThis.Audio = FakeAudio;
globalThis.window = {
  location: { href: 'http://localhost:5173/' },
};

const { AudioEngine } = await import('../src/player/audioEngine.js');
const { MOODS } = await import('../src/data/moods.js');
const { parseFileName, revokeTrackUrl } = await import('../src/storage/musicStorage.js');
const { removeFavorite } = await import('../src/services/api.js');
const { importAudioFiles } = await import('../src/services/musicImporter.js');

test('All MOODS backgrounds and audio sourceUrls exist on disk in frontend/public', () => {
  assert.equal(MOODS.length, 8);
  for (const mood of MOODS) {
    const bgPath = path.join(publicDir, mood.background.replace(/^\//, ''));
    assert.ok(fs.existsSync(bgPath), `Missing background asset: ${bgPath}`);
    assert.ok(mood.playlist.songs.length > 0, `Mood ${mood.id} should have at least 1 song`);

    for (const song of mood.playlist.songs) {
      const audioPath = path.join(publicDir, song.sourceUrl.replace(/^\//, ''));
      assert.ok(fs.existsSync(audioPath), `Missing audio asset: ${audioPath}`);
      const stat = fs.statSync(audioPath);
      assert.ok(stat.size > 0, `Audio asset is empty: ${audioPath}`);
    }
  }
});

test('AudioEngine.loadTrack compares resolved URLs without false endsWith matches', () => {
  const engine = new AudioEngine();
  const first = engine.loadTrack({ id: 's1', sourceUrl: '/songs/sad/sad.mp3' });
  assert.deepEqual(first, { changed: true, ready: false });

  // Same resolved URL with readyState >= 3 does not reload or stick loading
  engine.audio.readyState = 4;
  const same = engine.loadTrack({ id: 's1', sourceUrl: '/songs/sad/sad.mp3' });
  assert.deepEqual(same, { changed: false, ready: true });

  // Different path sharing the same filename must be treated as changed
  const different = engine.loadTrack({ id: 's2', sourceUrl: '/sad.mp3' });
  assert.deepEqual(different, { changed: true, ready: false });
});

test('AudioEngine suppresses paused event when audio naturally ended', () => {
  const engine = new AudioEngine();
  const events = [];
  engine.on('paused', () => events.push('paused'));
  engine.on('ended', () => events.push('ended'));

  engine.loadTrack({ id: 's1', sourceUrl: '/songs/sad/sad.mp3' });
  // Simulate browser pause event firing when ended === true
  engine.audio.ended = true;
  engine.audio.dispatch('pause');
  engine.audio.dispatch('ended');
  assert.deepEqual(events, ['ended']);

  // Manual pause emits paused
  engine.audio.ended = false;
  engine.pause();
  assert.deepEqual(events, ['ended', 'paused']);
});

test('parseFileName and revokeTrackUrl handle filenames and blob URLs safely', () => {
  assert.deepEqual(parseFileName('A.R. Rahman - Whispers of Rain.mp3'), {
    artist: 'A.R. Rahman',
    title: 'Whispers of Rain',
  });
  assert.deepEqual(parseFileName('midnight_melody.mp3'), {
    artist: 'Local Artist',
    title: 'midnight_melody',
  });

  const revoked = [];
  const originalRevoke = URL.revokeObjectURL;
  URL.revokeObjectURL = (url) => revoked.push(url);
  try {
    revokeTrackUrl({ sourceUrl: 'blob:http://localhost:5173/1234' });
    revokeTrackUrl({ sourceUrl: '/songs/sad/sad.mp3' });
    assert.deepEqual(revoked, ['blob:http://localhost:5173/1234']);
  } finally {
    URL.revokeObjectURL = originalRevoke;
  }
});

test('api.removeFavorite scopes DELETE request with userId query parameter', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return {
      ok: true,
      json: async () => ({ success: true, deleted: true }),
    };
  };

  try {
    const res = await removeFavorite(2, 8);
    assert.equal(res.success, true);
    assert.equal(calls.length, 1);
    assert.match(calls[0].url, /\/api\/favorites\/8\?userId=2$/);
    assert.equal(calls[0].init.method, 'DELETE');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('importAudioFiles filters invalid/0-byte files and normalizes moodCode for backend sync', async () => {
  const storeData = new Map();
  const originalIndexedDB = globalThis.window.indexedDB;
  const originalDocument = globalThis.document;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  const originalFetch = globalThis.fetch;

  const syncedPayloads = [];

  globalThis.window.indexedDB = {
    open() {
      const req = {};
      queueMicrotask(() => {
        req.result = {
          objectStoreNames: { contains: () => true },
          transaction: () => ({
            objectStore: () => ({
              put(rec) {
                storeData.set(rec.id, rec);
                const putReq = {};
                queueMicrotask(() => {
                  if (putReq.onsuccess) putReq.onsuccess();
                });
                return putReq;
              },
              get(id) {
                const getReq = {};
                queueMicrotask(() => {
                  getReq.result = storeData.get(id);
                  if (getReq.onsuccess) getReq.onsuccess();
                });
                return getReq;
              },
            }),
          }),
        };
        if (req.onsuccess) req.onsuccess();
      });
      return req;
    },
  };

  globalThis.document = {
    createElement() {
      const el = {
        preload: '',
        src: '',
        duration: 123,
        remove() {},
      };
      setTimeout(() => el.onloadedmetadata && el.onloadedmetadata(), 0);
      return el;
    },
  };

  URL.createObjectURL = () => 'blob:http://localhost:5173/mock-track';
  URL.revokeObjectURL = () => {};
  globalThis.fetch = async (url, init) => {
    syncedPayloads.push({ url, body: JSON.parse(init.body) });
    return { ok: true, json: async () => ({ success: true, songId: 77 }) };
  };

  try {
    const validFile = { name: 'Ilaiyaraaja - Breeze.mp3', type: 'audio/mpeg', size: 1024 };
    const emptyFile = { name: 'empty.mp3', type: 'audio/mpeg', size: 0 };
    const textFile = { name: 'notes.txt', type: 'text/plain', size: 500 };

    const imported = await importAudioFiles([validFile, emptyFile, textFile], {
      language: 'TELUGU',
      mood: 'roadTrip',
    });

    assert.equal(imported.length, 1);
    assert.equal(imported[0].title, 'Breeze');
    assert.equal(imported[0].artist, 'Ilaiyaraaja');
    assert.equal(imported[0].dbSongId, 77);
    assert.equal(syncedPayloads.length, 1);
    assert.equal(syncedPayloads[0].body.moodCode, 'ROAD_TRIP');
    assert.equal(syncedPayloads[0].body.language, 'TELUGU');
  } finally {
    globalThis.window.indexedDB = originalIndexedDB;
    globalThis.document = originalDocument;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    globalThis.fetch = originalFetch;
  }
});

test('AudioEngine smooth fadeOutAndPause and fadeInPlay preserve user volume and cancel cleanly', async () => {
  const engine = new AudioEngine();
  engine.setVolume(60);
  engine.loadTrack({ id: 'sad_1', sourceUrl: '/songs/sad/sad.mp3' });
  await engine.play();

  assert.equal(engine.audio.paused, false);
  assert.ok(Math.abs(engine.audio.volume - 0.6) < 0.01);

  // Start a fade-out and interrupt it before completion
  const firstFade = engine.fadeOutAndPause(120);
  await new Promise((r) => setTimeout(r, 20));
  const secondFade = engine.fadeInPlay(40);

  const [firstRes, secondRes] = await Promise.all([firstFade, secondFade]);
  assert.equal(firstRes.cancelled, true);
  assert.equal(secondRes.cancelled, false);
  // User volume remains 60% after fade completes
  assert.equal(engine.volume, 60);
  assert.ok(Math.abs(engine.audio.volume - 0.6) < 0.01);

  // Full fadeOutAndPause pauses and resets internal multiplier for next track
  const outRes = await engine.fadeOutAndPause(30);
  assert.equal(outRes.cancelled, false);
  assert.equal(engine.audio.paused, true);
  assert.equal(engine.volume, 60);
});

test('index.css does not define unlayered universal margin/padding reset that overrides Tailwind v4 utilities', () => {
  const cssPath = path.join(frontendRoot, 'src', 'index.css');
  const css = fs.readFileSync(cssPath, 'utf8');
  assert.match(css, /@layer base\s*\{/);
  // Ensure there is no top-level unlayered `* { margin: 0; padding: 0; ... }` before `@layer base`
  const beforeLayer = css.split('@layer base')[0];
  assert.doesNotMatch(beforeLayer, /\*\s*\{[^}]*(margin|padding)\s*:\s*0/);
});
