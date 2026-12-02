const db = require('../db');
const { FALLBACK_SONGS } = require('./songService');
const { normalizeMoodCode, parsePositiveInt } = require('../utils/validation');

/**
 * In-memory fallback data for when Oracle is not configured.
 * Mirrors the 8 canonical moods and 16 curated playlists from database/06_seed_moods.sql and 07_seed_playlists.sql.
 */
const FALLBACK_MOODS = [
  { MOOD_ID: 1, MOOD_CODE: 'SAD', MOOD_NAME: 'Sad', DESCRIPTION: 'A thoughtful soundtrack for quieter moments.' },
  { MOOD_ID: 2, MOOD_CODE: 'HAPPY', MOOD_NAME: 'Happy', DESCRIPTION: 'Music for brighter moments.' },
  { MOOD_ID: 3, MOOD_CODE: 'CALM', MOOD_NAME: 'Calm', DESCRIPTION: 'A peaceful soundtrack for a slower pace.' },
  { MOOD_ID: 4, MOOD_CODE: 'ROMANTIC', MOOD_NAME: 'Romantic', DESCRIPTION: 'Music for shared moments.' },
  { MOOD_ID: 5, MOOD_CODE: 'ENERGETIC', MOOD_NAME: 'Energetic', DESCRIPTION: 'Music to keep the moment moving.' },
  { MOOD_ID: 6, MOOD_CODE: 'CHILL', MOOD_NAME: 'Chill', DESCRIPTION: 'Easy listening for unhurried moments.' },
  { MOOD_ID: 7, MOOD_CODE: 'LONELY', MOOD_NAME: 'Lonely', DESCRIPTION: 'A quiet soundtrack for solitary moments.' },
  { MOOD_ID: 8, MOOD_CODE: 'ROAD_TRIP', MOOD_NAME: 'Road Trip', DESCRIPTION: 'Music for the journey ahead.' },
];

const FALLBACK_PLAYLISTS = [
  { PLAYLIST_ID: 1, MOOD_ID: 1, PLAYLIST_NAME: 'Rainy Night Reflections', DESCRIPTION: 'Gentle, contemplative melodies for rainy evenings.' },
  { PLAYLIST_ID: 2, MOOD_ID: 1, PLAYLIST_NAME: 'Quiet Hours', DESCRIPTION: 'Soft acoustics and minimal tones for deep reflection.' },
  { PLAYLIST_ID: 3, MOOD_ID: 2, PLAYLIST_NAME: 'Golden Hour', DESCRIPTION: 'Warm acoustic rhythms and uplifting sunshine vibes.' },
  { PLAYLIST_ID: 4, MOOD_ID: 2, PLAYLIST_NAME: 'Brighter Days', DESCRIPTION: 'Energetic feel-good tracks to celebrate life.' },
  { PLAYLIST_ID: 5, MOOD_ID: 3, PLAYLIST_NAME: 'Quiet Moments', DESCRIPTION: 'Peaceful ambience and restorative instrumental flow.' },
  { PLAYLIST_ID: 6, MOOD_ID: 3, PLAYLIST_NAME: 'Slow Evenings', DESCRIPTION: 'Soothing piano and strings to ease the day away.' },
  { PLAYLIST_ID: 7, MOOD_ID: 4, PLAYLIST_NAME: 'For Two', DESCRIPTION: 'Intimate melodies crafted for shared memories.' },
  { PLAYLIST_ID: 8, MOOD_ID: 4, PLAYLIST_NAME: 'Afterglow', DESCRIPTION: 'Warm candlelit chords and tender harmonies.' },
  { PLAYLIST_ID: 9, MOOD_ID: 5, PLAYLIST_NAME: 'Full Energy', DESCRIPTION: 'High-tempo driving beats to fuel your focus and workout.' },
  { PLAYLIST_ID: 10, MOOD_ID: 5, PLAYLIST_NAME: 'Keep Moving', DESCRIPTION: 'Dynamic rhythms and upbeat momentum for your day.' },
  { PLAYLIST_ID: 11, MOOD_ID: 6, PLAYLIST_NAME: 'Easy Listening', DESCRIPTION: 'Laid-back mellow beats for unwinding without haste.' },
  { PLAYLIST_ID: 12, MOOD_ID: 6, PLAYLIST_NAME: 'Slow Weekend', DESCRIPTION: 'Relaxed grooves and afternoon coffee vibes.' },
  { PLAYLIST_ID: 13, MOOD_ID: 7, PLAYLIST_NAME: 'After Midnight', DESCRIPTION: 'Nocturnal soundscapes for introspective thoughts.' },
  { PLAYLIST_ID: 14, MOOD_ID: 7, PLAYLIST_NAME: 'Between Thoughts', DESCRIPTION: 'Quiet instrumental echoes that keep you company.' },
  { PLAYLIST_ID: 15, MOOD_ID: 8, PLAYLIST_NAME: 'Open Road', DESCRIPTION: 'Sweeping highway tracks for open horizons.' },
  { PLAYLIST_ID: 16, MOOD_ID: 8, PLAYLIST_NAME: 'Long Way Home', DESCRIPTION: 'Nostalgic melodies for the journey across the sunset.' },
];

const FALLBACK_PLAYLIST_SONG_MAP = {
  1: [8],
  2: [8, 6],
  3: [5],
  4: [5, 7],
  5: [1],
  6: [1, 2],
  7: [9],
  8: [9],
  9: [3, 4],
  10: [4, 3],
  11: [2],
  12: [2, 1],
  13: [6],
  14: [6, 8],
  15: [7],
  16: [7, 4],
};

// In-memory fallback stores for favorites & history when Oracle is disconnected
const fallbackFavorites = new Map(); // userId -> Set<songId>
const fallbackHistory = [];

function resetFallbackMusicState() {
  fallbackFavorites.clear();
  fallbackHistory.length = 0;
}

function makeHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * Get all active moods.
 */
async function getAllMoods() {
  if (!db.isConnected()) return FALLBACK_MOODS;
  const result = await db.execute(
    `SELECT MOOD_ID, MOOD_CODE, MOOD_NAME, DESCRIPTION, BACKGROUND_PATH, DISPLAY_ORDER
     FROM MOODS
     WHERE IS_ACTIVE = 'Y'
     ORDER BY DISPLAY_ORDER, MOOD_ID`
  );
  return result.rows;
}

/**
 * Get a mood by code (normalizes e.g. 'sad', 'roadTrip' -> 'ROAD_TRIP').
 */
async function getMoodByCode(code) {
  const normalizedCode = normalizeMoodCode(code);
  if (!normalizedCode) return null;

  if (!db.isConnected()) {
    return FALLBACK_MOODS.find((m) => m.MOOD_CODE === normalizedCode) || null;
  }

  const result = await db.execute(
    `SELECT MOOD_ID, MOOD_CODE, MOOD_NAME, DESCRIPTION, BACKGROUND_PATH, DISPLAY_ORDER
     FROM MOODS
     WHERE UPPER(MOOD_CODE) = :code AND IS_ACTIVE = 'Y'`,
    { code: normalizedCode }
  );
  return result.rows[0] || null;
}

/**
 * Get playlists for a mood ID.
 */
async function getPlaylistsByMood(moodId) {
  const numericMoodId = parsePositiveInt(moodId);
  if (!numericMoodId) return [];

  if (!db.isConnected()) {
    return FALLBACK_PLAYLISTS.filter((p) => p.MOOD_ID === numericMoodId);
  }

  const result = await db.execute(
    `SELECT PLAYLIST_ID, MOOD_ID, PLAYLIST_NAME, DESCRIPTION, COVER_PATH, IS_SYSTEM
     FROM PLAYLISTS
     WHERE MOOD_ID = :moodId AND IS_ACTIVE = 'Y'
     ORDER BY PLAYLIST_ID`,
    { moodId: numericMoodId }
  );
  return result.rows;
}

/**
 * Get a playlist by ID.
 */
async function getPlaylistById(id) {
  const numericId = parsePositiveInt(id);
  if (!numericId) throw makeHttpError(400, 'Invalid playlist ID');

  if (!db.isConnected()) {
    return FALLBACK_PLAYLISTS.find((p) => p.PLAYLIST_ID === numericId) || null;
  }

  const result = await db.execute(
    `SELECT PLAYLIST_ID, MOOD_ID, PLAYLIST_NAME, DESCRIPTION, COVER_PATH, IS_SYSTEM
     FROM PLAYLISTS
     WHERE PLAYLIST_ID = :id AND IS_ACTIVE = 'Y'`,
    { id: numericId }
  );
  return result.rows[0] || null;
}

/**
 * Get songs in a playlist using Oracle BASE TABLES only.
 */
async function getPlaylistSongs(playlistId) {
  const numericId = parsePositiveInt(playlistId);
  if (!numericId) throw makeHttpError(400, 'Invalid playlist ID');

  if (!db.isConnected()) {
    const songIds = FALLBACK_PLAYLIST_SONG_MAP[numericId] || [];
    return songIds
      .map((songId, index) => {
        const song = FALLBACK_SONGS.find((s) => s.SONG_ID === songId);
        if (!song) return null;
        return {
          ...song,
          TRACK_NUMBER: index + 1,
        };
      })
      .filter(Boolean);
  }

  const result = await db.execute(
    `SELECT s.SONG_ID, s.TITLE,
            NVL(a.ARTIST_NAME, 'Swaram') AS ARTIST,
            s.DURATION_SECONDS,
            COALESCE(l.LANGUAGE_NAME, s.LANGUAGE, 'Instrumental') AS LANGUAGE,
            COALESCE(l.LANGUAGE_CODE, UPPER(s.LANGUAGE), 'INSTRUMENTAL') AS LANGUAGE_CODE,
            s.ARTWORK_PATH,
            ss.SOURCE_TYPE, ss.SOURCE_REFERENCE,
            ps.TRACK_NUMBER
     FROM PLAYLIST_SONGS ps
     JOIN SONGS s ON ps.SONG_ID = s.SONG_ID
     LEFT JOIN LANGUAGES l ON s.LANGUAGE_ID = l.LANGUAGE_ID
     LEFT JOIN SONG_ARTISTS sa ON s.SONG_ID = sa.SONG_ID AND sa.ARTIST_ROLE = 'PRIMARY'
     LEFT JOIN ARTISTS a ON sa.ARTIST_ID = a.ARTIST_ID
     LEFT JOIN SONG_SOURCES ss ON s.SONG_ID = ss.SONG_ID AND ss.IS_PRIMARY = 'Y'
     WHERE ps.PLAYLIST_ID = :playlistId
       AND s.IS_ACTIVE = 'Y'
       AND s.IS_DELETED = 0
     ORDER BY ps.TRACK_NUMBER`,
    { playlistId: numericId }
  );
  return result.rows;
}

/**
 * Record listening history.
 */
async function addHistory(userId, songId) {
  const numericSongId = parsePositiveInt(songId);
  if (!numericSongId) throw makeHttpError(400, 'Invalid songId');

  const numericUserId = userId === null || userId === undefined ? null : parsePositiveInt(userId);
  if (userId !== null && userId !== undefined && !numericUserId) {
    throw makeHttpError(400, 'Invalid userId');
  }

  if (!db.isConnected()) {
    const entry = {
      HISTORY_ID: fallbackHistory.length + 1,
      USER_ID: numericUserId,
      SONG_ID: numericSongId,
      STARTED_AT: new Date().toISOString(),
    };
    fallbackHistory.push(entry);
    return { success: true, historyId: entry.HISTORY_ID };
  }

  await db.execute(
    'INSERT INTO LISTENING_HISTORY (USER_ID, SONG_ID) VALUES (:userId, :songId)',
    { userId: numericUserId, songId: numericSongId }
  );
  return { success: true };
}

/**
 * Add a favorite idempotently for a specific user.
 */
async function addFavorite(userId, songId) {
  const numericUserId = parsePositiveInt(userId);
  const numericSongId = parsePositiveInt(songId);
  if (!numericUserId || !numericSongId) {
    throw makeHttpError(400, 'Valid positive userId and songId are required');
  }

  if (!db.isConnected()) {
    if (!fallbackFavorites.has(numericUserId)) {
      fallbackFavorites.set(numericUserId, new Set());
    }
    fallbackFavorites.get(numericUserId).add(numericSongId);
    return { success: true, userId: numericUserId, songId: numericSongId };
  }

  await db.execute(
    `MERGE INTO FAVORITES f
     USING (SELECT :userId AS u_id, :songId AS s_id FROM DUAL) src
     ON (f.USER_ID = src.u_id AND f.SONG_ID = src.s_id)
     WHEN MATCHED THEN
       UPDATE SET f.ADDED_AT = SYSTIMESTAMP
     WHEN NOT MATCHED THEN
       INSERT (USER_ID, SONG_ID, ADDED_AT)
       VALUES (src.u_id, src.s_id, SYSTIMESTAMP)`,
    { userId: numericUserId, songId: numericSongId }
  );
  return { success: true, userId: numericUserId, songId: numericSongId };
}

/**
 * Remove a favorite scoped strictly to (userId, songId).
 */
async function removeFavorite(userId, songId) {
  const numericUserId = parsePositiveInt(userId);
  const numericSongId = parsePositiveInt(songId);
  if (!numericUserId || !numericSongId) {
    throw makeHttpError(400, 'Valid positive userId and songId are required');
  }

  if (!db.isConnected()) {
    const userFavs = fallbackFavorites.get(numericUserId);
    const deleted = userFavs ? userFavs.delete(numericSongId) : false;
    return { success: true, deleted, userId: numericUserId, songId: numericSongId };
  }

  const result = await db.execute(
    'DELETE FROM FAVORITES WHERE USER_ID = :userId AND SONG_ID = :songId',
    { userId: numericUserId, songId: numericSongId }
  );
  return {
    success: true,
    deleted: (result.rowsAffected || 0) > 0,
    userId: numericUserId,
    songId: numericSongId,
  };
}

function getFallbackFavorites(userId) {
  const numericUserId = parsePositiveInt(userId);
  if (!numericUserId) return [];
  return Array.from(fallbackFavorites.get(numericUserId) || []);
}

module.exports = {
  FALLBACK_MOODS,
  FALLBACK_PLAYLISTS,
  getAllMoods,
  getMoodByCode,
  getPlaylistsByMood,
  getPlaylistById,
  getPlaylistSongs,
  addHistory,
  addFavorite,
  removeFavorite,
  getFallbackFavorites,
  resetFallbackMusicState,
};
