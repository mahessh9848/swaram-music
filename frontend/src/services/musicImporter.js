import { saveImportedTrack, updateTrackDbId } from '../storage/musicStorage.js';
import { createSong as apiCreateSong } from './api.js';

/**
 * importAudioFiles — Universal importer for .mp3 / audio files.
 * Saves each file to IndexedDB with audio metadata & duration,
 * then attempts to sync the record to the backend Oracle database.
 *
 * @param {FileList|File[]} files - dropped or selected files
 * @param {Object} options
 * @param {string} [options.language='ENGLISH'] - language tag for the import
 * @param {string} [options.mood=null] - optional mood code
 * @returns {Promise<Array>} list of newly saved track objects
 */
function normalizeMoodCode(mood) {
  if (typeof mood !== 'string' || !mood.trim()) return null;
  return mood
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[-\s]+/g, '_')
    .toUpperCase();
}

export async function importAudioFiles(files, { language = 'ENGLISH', mood = null } = {}) {
  const fileArray = Array.from(files || []).filter(
    (f) =>
      f &&
      f.size > 0 &&
      (f.type === 'audio/mpeg' || f.type.startsWith('audio/') || f.name.toLowerCase().endsWith('.mp3'))
  );

  if (fileArray.length === 0) return [];

  const newTracks = [];
  const normalizedMood = normalizeMoodCode(mood);

  for (const file of fileArray) {
    try {
      const track = await saveImportedTrack(file, {
        language: language || 'ENGLISH',
        mood: mood || null,
      });

      // Synchronize with backend database if available
      try {
        const apiRes = await apiCreateSong({
          title: track.title,
          artist: track.artist,
          duration: track.duration,
          language: track.language,
          sourceType: 'LOCAL_MP3',
          sourceReference: track.id,
          moodCode: normalizedMood,
        });

        if (apiRes && apiRes.songId) {
          track.dbSongId = apiRes.songId;
          await updateTrackDbId(track.id, apiRes.songId);
        }
      } catch (dbErr) {
        console.warn('[musicImporter] Backend DB sync skipped/failed (offline/fallback):', dbErr.message);
      }

      newTracks.push(track);
    } catch (err) {
      console.error('[musicImporter] Failed to import file:', file.name, err);
    }
  }

  return newTracks;
}
