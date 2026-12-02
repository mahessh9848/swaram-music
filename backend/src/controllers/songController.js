const songService = require('../services/songService');

/**
 * Swaram — Song Controller
 *
 * REST handlers for Song CRUD operations.
 * Routes: GET /api/songs, GET /api/songs/:id, POST /api/songs,
 *         PUT /api/songs/:id, DELETE /api/songs/:id,
 *         GET /api/songs/mood/:moodCode, GET /api/languages
 */

// GET /api/songs?mood=X&language=Y
async function listSongs(req, res) {
  try {
    const { mood, language } = req.query;
    const songs = await songService.listSongs({ mood, language });
    res.json(songs);
  } catch (err) {
    console.error('[songController] listSongs error:', err.message);
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error' });
  }
}

// GET /api/songs/:id
async function getSong(req, res) {
  try {
    const song = await songService.getSongById(req.params.id);
    if (!song) return res.status(404).json({ error: 'Song not found' });
    res.json(song);
  } catch (err) {
    console.error('[songController] getSong error:', err.message);
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error' });
  }
}

// GET /api/songs/mood/:moodCode
async function getSongsByMood(req, res) {
  try {
    const songs = await songService.getSongsByMood(req.params.moodCode);
    res.json(songs);
  } catch (err) {
    console.error('[songController] getSongsByMood error:', err.message);
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error' });
  }
}

// POST /api/songs
async function createSong(req, res) {
  try {
    const { title, artist, duration, language, sourceType, sourceReference, moodCode } = req.body || {};
    if (typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'title is required' });
    }
    const result = await songService.createSong({
      title,
      artist,
      duration,
      language,
      sourceType,
      sourceReference,
      moodCode,
    });
    if (result.success) {
      res.status(201).json(result);
    } else {
      res.status(result.status || 400).json({ error: result.message || 'Failed to create song' });
    }
  } catch (err) {
    console.error('[songController] createSong error:', err.message);
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error' });
  }
}

// PUT /api/songs/:id
async function updateSong(req, res) {
  try {
    const { title, language } = req.body || {};
    const result = await songService.updateSong(req.params.id, { title, language });
    if (result.success) {
      res.json(result);
    } else {
      res.status(result.status || 400).json({ error: result.message || 'Failed to update song' });
    }
  } catch (err) {
    console.error('[songController] updateSong error:', err.message);
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error' });
  }
}

// DELETE /api/songs/:id
async function deleteSong(req, res) {
  try {
    const result = await songService.deleteSong(req.params.id);
    if (result.success) {
      res.json(result);
    } else {
      res.status(result.status || 400).json({ error: result.message || 'Failed to delete song' });
    }
  } catch (err) {
    console.error('[songController] deleteSong error:', err.message);
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error' });
  }
}

// GET /api/languages
async function getLanguages(req, res) {
  try {
    const languages = await songService.getLanguages();
    res.json(languages);
  } catch (err) {
    console.error('[songController] getLanguages error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
}

module.exports = {
  listSongs,
  getSong,
  getSongsByMood,
  createSong,
  updateSong,
  deleteSong,
  getLanguages,
};
