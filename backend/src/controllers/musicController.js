const musicService = require('../services/musicService');

function sendError(res, context, err) {
  console.error(`[Controller] ${context} error:`, err.message);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error' });
}

// GET /api/moods
async function getMoods(req, res) {
  try {
    const moods = await musicService.getAllMoods();
    res.json(moods);
  } catch (err) {
    sendError(res, 'getMoods', err);
  }
}

// GET /api/moods/:code
async function getMoodByCode(req, res) {
  try {
    const mood = await musicService.getMoodByCode(req.params.code);
    if (!mood) return res.status(404).json({ error: 'Mood not found' });

    const playlists = await musicService.getPlaylistsByMood(mood.MOOD_ID);
    res.json({ ...mood, playlists });
  } catch (err) {
    sendError(res, 'getMoodByCode', err);
  }
}

// GET /api/playlists/:id
async function getPlaylist(req, res) {
  try {
    const playlist = await musicService.getPlaylistById(req.params.id);
    if (!playlist) return res.status(404).json({ error: 'Playlist not found' });
    res.json(playlist);
  } catch (err) {
    sendError(res, 'getPlaylist', err);
  }
}

// GET /api/playlists/:id/songs
async function getPlaylistSongs(req, res) {
  try {
    const playlist = await musicService.getPlaylistById(req.params.id);
    if (!playlist) return res.status(404).json({ error: 'Playlist not found' });
    const songs = await musicService.getPlaylistSongs(req.params.id);
    res.json(songs);
  } catch (err) {
    sendError(res, 'getPlaylistSongs', err);
  }
}

// POST /api/history
async function postHistory(req, res) {
  try {
    const { userId, songId } = req.body || {};
    if (!songId) {
      return res.status(400).json({ error: 'songId is required' });
    }
    const result = await musicService.addHistory(userId ?? null, songId);
    res.json(result);
  } catch (err) {
    sendError(res, 'postHistory', err);
  }
}

// POST /api/favorites
async function postFavorite(req, res) {
  try {
    const { userId, songId } = req.body || {};
    if (!userId || !songId) {
      return res.status(400).json({ error: 'userId and songId are required' });
    }
    const result = await musicService.addFavorite(userId, songId);
    res.json(result);
  } catch (err) {
    sendError(res, 'postFavorite', err);
  }
}

// DELETE /api/favorites/:songId
async function deleteFavorite(req, res) {
  try {
    const userId = req.body?.userId ?? req.query?.userId;
    if (!userId) {
      return res.status(400).json({ error: 'userId is required to remove a favorite' });
    }
    const result = await musicService.removeFavorite(userId, req.params.songId);
    res.json(result);
  } catch (err) {
    sendError(res, 'deleteFavorite', err);
  }
}

module.exports = {
  getMoods,
  getMoodByCode,
  getPlaylist,
  getPlaylistSongs,
  postHistory,
  postFavorite,
  deleteFavorite,
};
