const test = require('node:test');
const assert = require('node:assert/strict');

const db = require('../src/db');
const musicService = require('../src/services/musicService');
const songService = require('../src/services/songService');
const { normalizeMoodCode, parsePositiveInt } = require('../src/utils/validation');

test('validation helpers normalize mood codes and parse positive ints', () => {
  assert.equal(normalizeMoodCode('roadTrip'), 'ROAD_TRIP');
  assert.equal(normalizeMoodCode('road-trip'), 'ROAD_TRIP');
  assert.equal(normalizeMoodCode('  sad '), 'SAD');
  assert.equal(normalizeMoodCode(''), '');

  assert.equal(parsePositiveInt('12'), 12);
  assert.equal(parsePositiveInt(7), 7);
  assert.equal(parsePositiveInt('0'), null);
  assert.equal(parsePositiveInt('-5'), null);
  assert.equal(parsePositiveInt('abc'), null);
  assert.equal(parsePositiveInt('1.5'), null);
});

test('musicService.getPlaylistSongs uses valid Oracle base-table columns when connected', async () => {
  const originalIsConnected = db.isConnected;
  const originalExecute = db.execute;
  const calls = [];

  db.isConnected = () => true;
  db.execute = async (sql, binds) => {
    calls.push({ sql, binds });
    return {
      rows: [
        {
          SONG_ID: 9,
          TITLE: 'Romantic',
          ARTIST: 'Swaram',
          DURATION_SECONDS: 303,
          SOURCE_TYPE: 'DEFAULT',
          SOURCE_REFERENCE: '/songs/romantic/romantic.mp3',
          TRACK_NUMBER: 1,
        },
      ],
    };
  };

  try {
    const rows = await musicService.getPlaylistSongs(7);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].TITLE, 'Romantic');
    assert.equal(calls.length, 1);

    const { sql, binds } = calls[0];
    assert.deepEqual(binds, { playlistId: 7 });
    assert.match(sql, /DURATION_SECONDS/);
    assert.match(sql, /SOURCE_REFERENCE/);
    assert.match(sql, /TRACK_NUMBER/);
    assert.match(sql, /ARTIST_NAME/);
    assert.doesNotMatch(sql, /\bs\.artist\b/i);
    assert.doesNotMatch(sql, /\bs\.duration\b/i);
    assert.doesNotMatch(sql, /source_url/i);
    assert.doesNotMatch(sql, /sort_order/i);
  } finally {
    db.isConnected = originalIsConnected;
    db.execute = originalExecute;
  }
});

test('musicService.removeFavorite scopes DELETE by both userId and songId', async () => {
  const originalIsConnected = db.isConnected;
  const originalExecute = db.execute;
  const calls = [];

  db.isConnected = () => true;
  db.execute = async (sql, binds) => {
    calls.push({ sql, binds });
    return { rowsAffected: 1 };
  };

  try {
    const res = await musicService.removeFavorite(2, 8);
    assert.equal(res.success, true);
    assert.equal(res.deleted, true);
    assert.equal(calls.length, 1);
    assert.match(calls[0].sql, /WHERE\s+USER_ID\s*=\s*:userId\s+AND\s+SONG_ID\s*=\s*:songId/i);
    assert.deepEqual(calls[0].binds, { userId: 2, songId: 8 });
  } finally {
    db.isConnected = originalIsConnected;
    db.execute = originalExecute;
  }
});

test('musicService.addFavorite uses idempotent MERGE', async () => {
  const originalIsConnected = db.isConnected;
  const originalExecute = db.execute;
  const calls = [];

  db.isConnected = () => true;
  db.execute = async (sql, binds) => {
    calls.push({ sql, binds });
    return { rowsAffected: 1 };
  };

  try {
    const res = await musicService.addFavorite(2, 8);
    assert.equal(res.success, true);
    assert.match(calls[0].sql, /MERGE\s+INTO\s+FAVORITES/i);
    assert.deepEqual(calls[0].binds, { userId: 2, songId: 8 });
  } finally {
    db.isConnected = originalIsConnected;
    db.execute = originalExecute;
  }
});

test('songService.updateSong updates LANGUAGE_ID and detects missing rows', async () => {
  const originalIsConnected = db.isConnected;
  const originalWithTx = db.withTransaction;

  db.isConnected = () => true;

  try {
    // 1. Updates both LANGUAGE and LANGUAGE_ID
    const executed = [];
    db.withTransaction = async (fn) => {
      return fn({
        execute: async (sql, binds) => {
          executed.push({ sql, binds });
          if (/FROM LANGUAGES/i.test(sql)) {
            return { rows: [{ LANGUAGE_ID: 1 }] };
          }
          if (/UPDATE SONGS/i.test(sql)) {
            return { rowsAffected: 1 };
          }
          return { rows: [] };
        },
      });
    };

    const ok = await songService.updateSong(8, { title: 'New Sad', language: 'Telugu' });
    assert.equal(ok.success, true);
    const updateCall = executed.find((c) => /UPDATE SONGS/i.test(c.sql));
    assert.ok(updateCall);
    assert.match(updateCall.sql, /LANGUAGE_ID\s*=\s*:languageId/);
    assert.equal(updateCall.binds.languageId, 1);

    // 2. Returns notFound when rowsAffected is 0
    db.withTransaction = async (fn) => {
      return fn({
        execute: async () => ({ rowsAffected: 0 }),
      });
    };
    const missing = await songService.updateSong(999, { title: 'Missing' });
    assert.equal(missing.success, false);
    assert.equal(missing.notFound, true);
    assert.equal(missing.status, 404);
  } finally {
    db.isConnected = originalIsConnected;
    db.withTransaction = originalWithTx;
  }
});

test('songService.createSong normalizes roadTrip moodCode and resolves artist inside transaction', async () => {
  const originalIsConnected = db.isConnected;
  const originalWithTx = db.withTransaction;

  db.isConnected = () => true;
  const executed = [];
  db.withTransaction = async (fn) => {
    return fn({
      execute: async (sql, binds) => {
        executed.push({ sql, binds });
        if (/SEQ_SONGS\.NEXTVAL/i.test(sql)) return { rows: [{ ID: 101 }] };
        if (/SEQ_SONG_SOURCES\.NEXTVAL/i.test(sql)) return { rows: [{ ID: 201 }] };
        if (/FROM LANGUAGES/i.test(sql)) return { rows: [{ LANGUAGE_ID: 3 }] };
        if (/FROM ARTISTS/i.test(sql)) return { rows: [{ ARTIST_ID: 1 }] };
        if (/FROM MOODS/i.test(sql)) return { rows: [{ MOOD_ID: 8 }] };
        return { rowsAffected: 1 };
      },
    });
  };

  try {
    const res = await songService.createSong({
      title: 'Highway Breeze',
      artist: 'Swaram',
      duration: 185,
      language: 'ENGLISH',
      moodCode: 'roadTrip',
    });
    assert.equal(res.success, true);
    assert.equal(res.songId, 101);
    const moodLookup = executed.find((c) => /FROM MOODS/i.test(c.sql));
    assert.equal(moodLookup.binds.moodCode, 'ROAD_TRIP');
  } finally {
    db.isConnected = originalIsConnected;
    db.withTransaction = originalWithTx;
  }
});
