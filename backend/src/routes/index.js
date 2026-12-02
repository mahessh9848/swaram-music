const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/musicController');
const songCtrl = require('../controllers/songController');

// Mood routes
router.get('/moods', ctrl.getMoods);
router.get('/moods/:code', ctrl.getMoodByCode);

// Playlist routes
router.get('/playlists/:id', ctrl.getPlaylist);
router.get('/playlists/:id/songs', ctrl.getPlaylistSongs);

// Song routes (Base tables only - no views)
router.get('/songs', songCtrl.listSongs);
router.get('/songs/mood/:moodCode', songCtrl.getSongsByMood);
router.get('/songs/:id', songCtrl.getSong);
router.post('/songs', songCtrl.createSong);
router.put('/songs/:id', songCtrl.updateSong);
router.delete('/songs/:id', songCtrl.deleteSong);
router.get('/languages', songCtrl.getLanguages);

// History & Favorites
router.post('/history', ctrl.postHistory);
router.post('/favorites', ctrl.postFavorite);
router.delete('/favorites/:songId', ctrl.deleteFavorite);

module.exports = router;
