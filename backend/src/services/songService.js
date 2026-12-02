const db = require('../db');
const {
  VALID_SOURCE_TYPES,
  normalizeMoodCode,
  parsePositiveInt,
} = require('../utils/validation');

/**
 * Swaram — Song Service
 *
 * Clean Relational Database queries using Oracle BASE TABLES only.
 * NO VIEWS — all queries use direct JOIN on base tables:
 *   SONGS, SONG_ARTISTS, ARTISTS, SONG_SOURCES, SONG_MOODS, MOODS, LANGUAGES, ALBUMS
 *
 * In-memory fallback when Oracle is unavailable (development convenience).
 */

const INITIAL_FALLBACK_SONGS = [
  {
    SONG_ID: 1, TITLE: 'Calm', ARTIST: 'Swaram', DURATION_SECONDS: 180,
    RELEASE_YEAR: 2026, LANGUAGE: 'Instrumental', LANGUAGE_CODE: 'INSTRUMENTAL',
    SOURCE_TYPE: 'DEFAULT', SOURCE_REFERENCE: '/songs/calm/calm.mp3', MOOD_CODE: 'CALM',
  },
  {
    SONG_ID: 2, TITLE: 'Chill', ARTIST: 'Swaram', DURATION_SECONDS: 215,
    RELEASE_YEAR: 2026, LANGUAGE: 'Instrumental', LANGUAGE_CODE: 'INSTRUMENTAL',
    SOURCE_TYPE: 'DEFAULT', SOURCE_REFERENCE: '/songs/chill/chill.mp3', MOOD_CODE: 'CHILL',
  },
  {
    SONG_ID: 3, TITLE: 'Energetic', ARTIST: 'Swaram', DURATION_SECONDS: 145,
    RELEASE_YEAR: 2026, LANGUAGE: 'Instrumental', LANGUAGE_CODE: 'INSTRUMENTAL',
    SOURCE_TYPE: 'DEFAULT', SOURCE_REFERENCE: '/songs/energetic/energetic.mp3', MOOD_CODE: 'ENERGETIC',
  },
  {
    SONG_ID: 4, TITLE: 'Energetic 2', ARTIST: 'Swaram', DURATION_SECONDS: 297,
    RELEASE_YEAR: 2026, LANGUAGE: 'Instrumental', LANGUAGE_CODE: 'INSTRUMENTAL',
    SOURCE_TYPE: 'DEFAULT', SOURCE_REFERENCE: '/songs/energetic/energetic-2.mp3', MOOD_CODE: 'ENERGETIC',
  },
  {
    SONG_ID: 5, TITLE: 'Happy', ARTIST: 'Swaram', DURATION_SECONDS: 270,
    RELEASE_YEAR: 2026, LANGUAGE: 'Instrumental', LANGUAGE_CODE: 'INSTRUMENTAL',
    SOURCE_TYPE: 'DEFAULT', SOURCE_REFERENCE: '/songs/happy/happy.mp3', MOOD_CODE: 'HAPPY',
  },
  {
    SONG_ID: 6, TITLE: 'Lonely', ARTIST: 'Swaram', DURATION_SECONDS: 245,
    RELEASE_YEAR: 2026, LANGUAGE: 'Instrumental', LANGUAGE_CODE: 'INSTRUMENTAL',
    SOURCE_TYPE: 'DEFAULT', SOURCE_REFERENCE: '/songs/lonely/lonely.mp3', MOOD_CODE: 'LONELY',
  },
  {
    SONG_ID: 7, TITLE: 'Road Trip', ARTIST: 'Swaram', DURATION_SECONDS: 362,
    RELEASE_YEAR: 2026, LANGUAGE: 'Instrumental', LANGUAGE_CODE: 'INSTRUMENTAL',
    SOURCE_TYPE: 'DEFAULT', SOURCE_REFERENCE: '/songs/road-trip/roadtrip.mp3', MOOD_CODE: 'ROAD_TRIP',
  },
  {
    SONG_ID: 8, TITLE: 'Sad', ARTIST: 'Swaram', DURATION_SECONDS: 277,
    RELEASE_YEAR: 2026, LANGUAGE: 'Instrumental', LANGUAGE_CODE: 'INSTRUMENTAL',
    SOURCE_TYPE: 'DEFAULT', SOURCE_REFERENCE: '/songs/sad/sad.mp3', MOOD_CODE: 'SAD',
  },
  {
    SONG_ID: 9, TITLE: 'Romantic', ARTIST: 'Swaram', DURATION_SECONDS: 303,
    RELEASE_YEAR: 2026, LANGUAGE: 'Instrumental', LANGUAGE_CODE: 'INSTRUMENTAL',
    SOURCE_TYPE: 'DEFAULT', SOURCE_REFERENCE: '/songs/romantic/romantic.mp3', MOOD_CODE: 'ROMANTIC',
  },
];

const FALLBACK_SONGS = INITIAL_FALLBACK_SONGS.map((s) => ({ ...s }));

function resetFallbackSongs() {
  FALLBACK_SONGS.length = 0;
  for (const s of INITIAL_FALLBACK_SONGS) {
    FALLBACK_SONGS.push({ ...s });
  }
}

// ── List all active songs ───────────────────────────────────────────
async function listSongs({ mood, language } = {}) {
  const normalizedMood = mood ? normalizeMoodCode(mood) : '';

  if (!db.isConnected()) {
    return filterFallback(FALLBACK_SONGS, normalizedMood, language);
  }

  let sql = `
    SELECT s.SONG_ID, s.TITLE, a.ARTIST_NAME AS ARTIST,
           s.DURATION_SECONDS, s.RELEASE_YEAR,
           COALESCE(l.LANGUAGE_NAME, s.LANGUAGE, 'Instrumental') AS LANGUAGE,
           COALESCE(l.LANGUAGE_CODE, UPPER(s.LANGUAGE), 'INSTRUMENTAL') AS LANGUAGE_CODE,
           s.ARTWORK_PATH, ss.SOURCE_TYPE, ss.SOURCE_REFERENCE
    FROM SONGS s
    LEFT JOIN LANGUAGES l ON s.LANGUAGE_ID = l.LANGUAGE_ID
    LEFT JOIN SONG_ARTISTS sa ON s.SONG_ID = sa.SONG_ID AND sa.ARTIST_ROLE = 'PRIMARY'
    LEFT JOIN ARTISTS a ON sa.ARTIST_ID = a.ARTIST_ID
    LEFT JOIN SONG_SOURCES ss ON s.SONG_ID = ss.SONG_ID AND ss.IS_PRIMARY = 'Y'
    WHERE s.IS_ACTIVE = 'Y' AND s.IS_DELETED = 0`;

  const binds = {};

  if (normalizedMood) {
    sql += `
      AND s.SONG_ID IN (
        SELECT sm.SONG_ID FROM SONG_MOODS sm
        JOIN MOODS m ON sm.MOOD_ID = m.MOOD_ID
        WHERE UPPER(m.MOOD_CODE) = UPPER(:mood)
      )`;
    binds.mood = normalizedMood;
  }

  if (language) {
    sql += `
      AND (
        UPPER(l.LANGUAGE_CODE) = UPPER(:language)
        OR UPPER(l.LANGUAGE_NAME) = UPPER(:language)
        OR UPPER(s.LANGUAGE) = UPPER(:language)
      )`;
    binds.language = language.trim();
  }

  sql += ` ORDER BY s.SONG_ID`;

  const result = await db.execute(sql, binds);
  return result.rows;
}

// ── Get a single song by ID ─────────────────────────────────────────
async function getSongById(songId) {
  const numericId = parsePositiveInt(songId);
  if (!numericId) {
    const err = new Error('Invalid song ID');
    err.status = 400;
    throw err;
  }

  if (!db.isConnected()) {
    return FALLBACK_SONGS.find((s) => s.SONG_ID === numericId) || null;
  }

  const result = await db.execute(
    `SELECT s.SONG_ID, s.TITLE, a.ARTIST_NAME AS ARTIST,
            s.DURATION_SECONDS, s.RELEASE_YEAR,
            COALESCE(l.LANGUAGE_NAME, s.LANGUAGE, 'Instrumental') AS LANGUAGE,
            COALESCE(l.LANGUAGE_CODE, UPPER(s.LANGUAGE), 'INSTRUMENTAL') AS LANGUAGE_CODE,
            s.ARTWORK_PATH, ss.SOURCE_TYPE, ss.SOURCE_REFERENCE
     FROM SONGS s
     LEFT JOIN LANGUAGES l ON s.LANGUAGE_ID = l.LANGUAGE_ID
     LEFT JOIN SONG_ARTISTS sa ON s.SONG_ID = sa.SONG_ID AND sa.ARTIST_ROLE = 'PRIMARY'
     LEFT JOIN ARTISTS a ON sa.ARTIST_ID = a.ARTIST_ID
     LEFT JOIN SONG_SOURCES ss ON s.SONG_ID = ss.SONG_ID AND ss.IS_PRIMARY = 'Y'
     WHERE s.SONG_ID = :songId AND s.IS_ACTIVE = 'Y' AND s.IS_DELETED = 0`,
    { songId: numericId }
  );
  return result.rows[0] || null;
}

// ── Get songs for a specific mood (by mood code) ────────────────────
async function getSongsByMood(moodCode) {
  const normalizedMood = normalizeMoodCode(moodCode);
  if (!normalizedMood) return [];

  if (!db.isConnected()) {
    return FALLBACK_SONGS.filter(
      (s) => s.MOOD_CODE && normalizeMoodCode(s.MOOD_CODE) === normalizedMood
    );
  }

  const result = await db.execute(
    `SELECT s.SONG_ID, s.TITLE, a.ARTIST_NAME AS ARTIST,
            s.DURATION_SECONDS, s.RELEASE_YEAR,
            COALESCE(l.LANGUAGE_NAME, s.LANGUAGE, 'Instrumental') AS LANGUAGE,
            COALESCE(l.LANGUAGE_CODE, UPPER(s.LANGUAGE), 'INSTRUMENTAL') AS LANGUAGE_CODE,
            s.ARTWORK_PATH, ss.SOURCE_TYPE, ss.SOURCE_REFERENCE, sm.RELEVANCE
     FROM SONGS s
     JOIN SONG_MOODS sm ON s.SONG_ID = sm.SONG_ID
     JOIN MOODS m ON sm.MOOD_ID = m.MOOD_ID
     LEFT JOIN LANGUAGES l ON s.LANGUAGE_ID = l.LANGUAGE_ID
     LEFT JOIN SONG_ARTISTS sa ON s.SONG_ID = sa.SONG_ID AND sa.ARTIST_ROLE = 'PRIMARY'
     LEFT JOIN ARTISTS a ON sa.ARTIST_ID = a.ARTIST_ID
     LEFT JOIN SONG_SOURCES ss ON s.SONG_ID = ss.SONG_ID AND ss.IS_PRIMARY = 'Y'
     WHERE UPPER(m.MOOD_CODE) = UPPER(:moodCode) AND s.IS_ACTIVE = 'Y' AND s.IS_DELETED = 0
     ORDER BY sm.RELEVANCE DESC, s.TITLE`,
    { moodCode: normalizedMood }
  );
  return result.rows;
}

// ── Create a new song ───────────────────────────────────────────────
async function createSong({ title, artist, duration, language, sourceType, sourceReference, moodCode }) {
  const trimmedTitle = typeof title === 'string' ? title.trim() : '';
  if (!trimmedTitle || trimmedTitle.length > 150) {
    return { success: false, status: 400, message: 'title must be a non-empty string (max 150 characters)' };
  }

  const numericDuration = duration === undefined || duration === null ? 0 : Number(duration);
  if (!Number.isFinite(numericDuration) || numericDuration < 0) {
    return { success: false, status: 400, message: 'duration must be a non-negative finite number' };
  }
  const safeDuration = Math.round(numericDuration);

  const safeSourceType = sourceType ? String(sourceType).trim().toUpperCase() : 'LOCAL_MP3';
  if (!VALID_SOURCE_TYPES.has(safeSourceType)) {
    return { success: false, status: 400, message: `Invalid sourceType: ${sourceType}` };
  }

  const safeArtist = typeof artist === 'string' && artist.trim() ? artist.trim() : 'Swaram';
  const safeLanguage = typeof language === 'string' && language.trim() ? language.trim() : 'Instrumental';
  const normalizedMood = moodCode ? normalizeMoodCode(moodCode) : '';

  if (!db.isConnected()) {
    const nextId = FALLBACK_SONGS.length > 0 ? Math.max(...FALLBACK_SONGS.map((s) => s.SONG_ID)) + 1 : 1;
    const newSong = {
      SONG_ID: nextId,
      TITLE: trimmedTitle,
      ARTIST: safeArtist,
      DURATION_SECONDS: safeDuration,
      RELEASE_YEAR: 2026,
      LANGUAGE: safeLanguage,
      LANGUAGE_CODE: safeLanguage.toUpperCase(),
      SOURCE_TYPE: safeSourceType,
      SOURCE_REFERENCE: sourceReference || `local_${nextId}`,
      MOOD_CODE: normalizedMood || 'CALM',
    };
    FALLBACK_SONGS.push(newSong);
    return {
      success: true,
      songId: nextId,
      title: trimmedTitle,
      artist: newSong.ARTIST,
      duration: newSong.DURATION_SECONDS,
      language: newSong.LANGUAGE,
    };
  }

  return db.withTransaction(async (tx) => {
    const songIdResult = await tx.execute('SELECT SEQ_SONGS.NEXTVAL AS ID FROM DUAL');
    const songId = songIdResult.rows[0].ID;

    const sourceIdResult = await tx.execute('SELECT SEQ_SONG_SOURCES.NEXTVAL AS ID FROM DUAL');
    const sourceId = sourceIdResult.rows[0].ID;

    let languageId = null;
    const langResult = await tx.execute(
      `SELECT LANGUAGE_ID FROM LANGUAGES WHERE UPPER(LANGUAGE_CODE) = UPPER(:lang) OR UPPER(LANGUAGE_NAME) = UPPER(:lang)`,
      { lang: safeLanguage }
    );
    if (langResult.rows.length > 0) {
      languageId = langResult.rows[0].LANGUAGE_ID;
    }

    await tx.execute(
      `INSERT INTO SONGS (SONG_ID, TITLE, DURATION_SECONDS, LANGUAGE_ID, LANGUAGE, IS_ACTIVE, IS_DELETED, UPLOADED_BY)
       VALUES (:songId, :title, :duration, :languageId, :language, 'Y', 0, 1)`,
      {
        songId,
        title: trimmedTitle,
        duration: safeDuration,
        languageId,
        language: safeLanguage,
      }
    );

    let artistId;
    const existingArtist = await tx.execute(
      `SELECT ARTIST_ID FROM ARTISTS WHERE UPPER(ARTIST_NAME) = UPPER(:name)`,
      { name: safeArtist }
    );
    if (existingArtist.rows.length > 0) {
      artistId = existingArtist.rows[0].ARTIST_ID;
    } else {
      const newArtistId = await tx.execute('SELECT SEQ_ARTISTS.NEXTVAL AS ID FROM DUAL');
      artistId = newArtistId.rows[0].ID;
      await tx.execute(
        `INSERT INTO ARTISTS (ARTIST_ID, ARTIST_NAME) VALUES (:artistId, :name)`,
        { artistId, name: safeArtist }
      );
    }

    await tx.execute(
      `INSERT INTO SONG_ARTISTS (SONG_ID, ARTIST_ID, ARTIST_ROLE)
       VALUES (:songId, :artistId, 'PRIMARY')`,
      { songId, artistId }
    );

    await tx.execute(
      `INSERT INTO SONG_SOURCES (SOURCE_ID, SONG_ID, SOURCE_TYPE, SOURCE_REFERENCE, IS_PRIMARY)
       VALUES (:sourceId, :songId, :sourceType, :sourceReference, 'Y')`,
      {
        sourceId,
        songId,
        sourceType: safeSourceType,
        sourceReference: sourceReference || `local_${songId}`,
      }
    );

    if (normalizedMood) {
      const moodResult = await tx.execute(
        `SELECT MOOD_ID FROM MOODS WHERE UPPER(MOOD_CODE) = UPPER(:moodCode)`,
        { moodCode: normalizedMood }
      );
      if (moodResult.rows.length > 0) {
        await tx.execute(
          `INSERT INTO SONG_MOODS (SONG_ID, MOOD_ID, RELEVANCE)
           VALUES (:songId, :moodId, 1.00)`,
          { songId, moodId: moodResult.rows[0].MOOD_ID }
        );
      }
    }

    return {
      success: true,
      songId,
      title: trimmedTitle,
      artist: safeArtist,
      duration: safeDuration,
      language: safeLanguage,
    };
  });
}

// ── Update (rename / edit) a song ───────────────────────────────────
async function updateSong(songId, { title, language }) {
  const numericId = parsePositiveInt(songId);
  if (!numericId) {
    return { success: false, status: 400, message: 'Invalid song ID' };
  }

  let trimmedTitle;
  if (title !== undefined) {
    trimmedTitle = typeof title === 'string' ? title.trim() : '';
    if (!trimmedTitle || trimmedTitle.length > 150) {
      return { success: false, status: 400, message: 'title must be a non-empty string (max 150 characters)' };
    }
  }

  let trimmedLanguage;
  if (language !== undefined) {
    trimmedLanguage = typeof language === 'string' ? language.trim() : '';
    if (!trimmedLanguage || trimmedLanguage.length > 50) {
      return { success: false, status: 400, message: 'language must be a non-empty string (max 50 characters)' };
    }
  }

  if (trimmedTitle === undefined && trimmedLanguage === undefined) {
    return { success: false, status: 400, message: 'No updatable fields provided' };
  }

  if (!db.isConnected()) {
    const song = FALLBACK_SONGS.find((s) => s.SONG_ID === numericId);
    if (!song) {
      return { success: false, status: 404, notFound: true, message: 'Song not found' };
    }
    if (trimmedTitle !== undefined) song.TITLE = trimmedTitle;
    if (trimmedLanguage !== undefined) {
      song.LANGUAGE = trimmedLanguage;
      song.LANGUAGE_CODE = trimmedLanguage.toUpperCase();
    }
    return { success: true, songId: numericId };
  }

  return db.withTransaction(async (tx) => {
    const setClauses = [];
    const binds = { songId: numericId };

    if (trimmedTitle !== undefined) {
      setClauses.push('TITLE = :title');
      binds.title = trimmedTitle;
    }

    if (trimmedLanguage !== undefined) {
      let languageId = null;
      const langResult = await tx.execute(
        `SELECT LANGUAGE_ID FROM LANGUAGES WHERE UPPER(LANGUAGE_CODE) = UPPER(:lang) OR UPPER(LANGUAGE_NAME) = UPPER(:lang)`,
        { lang: trimmedLanguage }
      );
      if (langResult.rows.length > 0) {
        languageId = langResult.rows[0].LANGUAGE_ID;
      }
      setClauses.push('LANGUAGE = :language');
      setClauses.push('LANGUAGE_ID = :languageId');
      binds.language = trimmedLanguage;
      binds.languageId = languageId;
    }

    const result = await tx.execute(
      `UPDATE SONGS SET ${setClauses.join(', ')} WHERE SONG_ID = :songId AND IS_DELETED = 0`,
      binds
    );

    if (!result.rowsAffected) {
      return { success: false, status: 404, notFound: true, message: 'Song not found' };
    }

    return { success: true, songId: numericId };
  });
}

// ── Delete a song ───────────────────────────────────────────────────
async function deleteSong(songId) {
  const numericId = parsePositiveInt(songId);
  if (!numericId) {
    return { success: false, status: 400, message: 'Invalid song ID' };
  }

  if (!db.isConnected()) {
    const idx = FALLBACK_SONGS.findIndex((s) => s.SONG_ID === numericId);
    if (idx === -1) {
      return { success: false, status: 404, notFound: true, deleted: false, songId: numericId, message: 'Song not found' };
    }
    FALLBACK_SONGS.splice(idx, 1);
    return { success: true, deleted: true, songId: numericId };
  }

  return db.withTransaction(async (tx) => {
    await tx.execute('DELETE FROM SONG_MOODS WHERE SONG_ID = :songId', { songId: numericId });
    await tx.execute('DELETE FROM SONG_ARTISTS WHERE SONG_ID = :songId', { songId: numericId });
    await tx.execute('DELETE FROM SONG_SOURCES WHERE SONG_ID = :songId', { songId: numericId });
    await tx.execute('DELETE FROM PLAYLIST_SONGS WHERE SONG_ID = :songId', { songId: numericId });
    await tx.execute('DELETE FROM USER_PLAYLIST_SONGS WHERE SONG_ID = :songId', { songId: numericId });
    await tx.execute('DELETE FROM FAVORITES WHERE SONG_ID = :songId', { songId: numericId });
    await tx.execute('DELETE FROM LISTENING_HISTORY WHERE SONG_ID = :songId', { songId: numericId });

    const result = await tx.execute(
      'DELETE FROM SONGS WHERE SONG_ID = :songId',
      { songId: numericId }
    );

    if (!result.rowsAffected) {
      return { success: false, status: 404, notFound: true, deleted: false, songId: numericId, message: 'Song not found' };
    }

    return {
      success: true,
      deleted: true,
      songId: numericId,
    };
  });
}

// ── Get distinct languages from LANGUAGES table ─────────────────────
async function getLanguages() {
  const fallbackLanguages = [
    { id: 'TELUGU', label: 'Telugu' },
    { id: 'HINDI', label: 'Hindi' },
    { id: 'ENGLISH', label: 'English' },
    { id: 'INSTRUMENTAL', label: 'Instrumental' },
  ];

  if (!db.isConnected()) return fallbackLanguages;

  try {
    const result = await db.execute(
      `SELECT LANGUAGE_CODE AS ID, LANGUAGE_NAME AS LABEL
       FROM LANGUAGES
       WHERE IS_ACTIVE = 'Y'
       ORDER BY DISPLAY_ORDER`
    );
    return result.rows.length > 0 ? result.rows : fallbackLanguages;
  } catch (err) {
    console.warn('[songService] getLanguages DB error, falling back to DISTINCT SONGS:', err.message);
    try {
      const fallbackResult = await db.execute(
        `SELECT DISTINCT UPPER(LANGUAGE) AS ID, LANGUAGE AS LABEL
         FROM SONGS
         WHERE IS_ACTIVE = 'Y' AND LANGUAGE IS NOT NULL
         ORDER BY LANGUAGE`
      );
      return fallbackResult.rows.length > 0 ? fallbackResult.rows : fallbackLanguages;
    } catch (_) {
      return fallbackLanguages;
    }
  }
}

// ── Helper: filter fallback data ────────────────────────────────────
function filterFallback(songs, mood, language) {
  let result = [...songs];
  if (mood) {
    const normalizedMood = normalizeMoodCode(mood);
    result = result.filter(
      (s) => s.MOOD_CODE && normalizeMoodCode(s.MOOD_CODE) === normalizedMood
    );
  }
  if (language) {
    const normalizedLang = language.trim().toUpperCase();
    result = result.filter(
      (s) =>
        (s.LANGUAGE && s.LANGUAGE.toUpperCase() === normalizedLang) ||
        (s.LANGUAGE_CODE && s.LANGUAGE_CODE.toUpperCase() === normalizedLang)
    );
  }
  return result;
}

module.exports = {
  FALLBACK_SONGS,
  resetFallbackSongs,
  listSongs,
  getSongById,
  getSongsByMood,
  createSong,
  updateSong,
  deleteSong,
  getLanguages,
};
