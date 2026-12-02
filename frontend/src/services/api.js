const API_BASE = import.meta.env?.VITE_API_BASE || 'http://localhost:3001/api';

/**
 * Fetch all moods.
 */
export async function fetchMoods() {
  const res = await fetch(`${API_BASE}/moods`);
  if (!res.ok) throw new Error('Failed to fetch moods');
  return res.json();
}

/**
 * Fetch a specific mood by code (e.g. 'sad').
 */
export async function fetchMoodByCode(code) {
  const res = await fetch(`${API_BASE}/moods/${code}`);
  if (!res.ok) throw new Error(`Failed to fetch mood: ${code}`);
  return res.json();
}

/**
 * Fetch a playlist by ID.
 */
export async function fetchPlaylist(id) {
  const res = await fetch(`${API_BASE}/playlists/${id}`);
  if (!res.ok) throw new Error(`Failed to fetch playlist: ${id}`);
  return res.json();
}

/**
 * Fetch songs within a playlist.
 */
export async function fetchPlaylistSongs(id) {
  const res = await fetch(`${API_BASE}/playlists/${id}/songs`);
  if (!res.ok) throw new Error(`Failed to fetch songs for playlist: ${id}`);
  return res.json();
}

/**
 * Post a listening history entry.
 */
export async function postHistory(userId, songId) {
  const res = await fetch(`${API_BASE}/history`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, songId }),
  });
  if (!res.ok) throw new Error('Failed to record history');
  return res.json();
}

/**
 * Add a song to favorites.
 */
export async function addFavorite(userId, songId) {
  const res = await fetch(`${API_BASE}/favorites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, songId }),
  });
  if (!res.ok) throw new Error('Failed to add favorite');
  return res.json();
}

/**
 * Remove a song from favorites for a specific user.
 */
export async function removeFavorite(userId, songId) {
  const res = await fetch(
    `${API_BASE}/favorites/${songId}?userId=${encodeURIComponent(userId)}`,
    { method: 'DELETE' }
  );
  if (!res.ok) throw new Error('Failed to remove favorite');
  return res.json();
}

/**
 * Fetch songs (optionally filtered by mood or language).
 */
export async function fetchSongs({ mood, language } = {}) {
  const params = new URLSearchParams();
  if (mood) params.append('mood', mood);
  if (language) params.append('language', language);
  const query = params.toString() ? `?${params.toString()}` : '';
  const res = await fetch(`${API_BASE}/songs${query}`);
  if (!res.ok) throw new Error('Failed to fetch songs');
  return res.json();
}

/**
 * Fetch a single song by ID.
 */
export async function fetchSongById(songId) {
  const res = await fetch(`${API_BASE}/songs/${songId}`);
  if (!res.ok) throw new Error(`Failed to fetch song ${songId}`);
  return res.json();
}

/**
 * Fetch songs for a specific mood code.
 */
export async function fetchSongsByMood(moodCode) {
  const res = await fetch(`${API_BASE}/songs/mood/${moodCode}`);
  if (!res.ok) throw new Error(`Failed to fetch songs for mood ${moodCode}`);
  return res.json();
}

/**
 * Create a new song in the backend database.
 */
export async function createSong(songData) {
  const res = await fetch(`${API_BASE}/songs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(songData),
  });
  if (!res.ok) throw new Error('Failed to create song');
  return res.json();
}

/**
 * Update (rename/edit) an existing song.
 */
export async function updateSong(songId, data) {
  const res = await fetch(`${API_BASE}/songs/${songId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error(`Failed to update song ${songId}`);
  return res.json();
}

/**
 * Delete a song from the backend database.
 */
export async function deleteSong(songId) {
  const res = await fetch(`${API_BASE}/songs/${songId}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error(`Failed to delete song ${songId}`);
  return res.json();
}

/**
 * Fetch available languages from the database.
 */
export async function fetchLanguages() {
  const res = await fetch(`${API_BASE}/languages`);
  if (!res.ok) throw new Error('Failed to fetch languages');
  return res.json();
}
