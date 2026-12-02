import { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Upload, Play, Trash2, Loader2, AlertCircle, MoreHorizontal, Pencil } from 'lucide-react';
import { deleteImportedTrack, renameImportedTrack, revokeTrackUrl } from '../storage/musicStorage';
import { updateSong as apiUpdateSong, deleteSong as apiDeleteSong } from '../services/api';
import { importAudioFiles } from '../services/musicImporter';

/**
 * MusicLibrary — Section for managing and playing locally imported MP3 files.
 * Persisted in IndexedDB and synchronized with Oracle DB / backend.
 * Supports: drag & drop import, file picker, delete, rename with modal, three-dot context menu.
 */
export default function MusicLibrary({ localTracks, setLocalTracks, player, language, mood = null }) {
  const [isImporting, setIsImporting] = useState(false);
  const [isSectionDragActive, setIsSectionDragActive] = useState(false);
  const [songToDelete, setSongToDelete] = useState(null);
  const [songToRename, setSongToRename] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState('');
  const [isSavingRename, setIsSavingRename] = useState(false);
  const [openMenuId, setOpenMenuId] = useState(null);
  const fileInputRef = useRef(null);

  const { currentSong, isPlaying, playFromIndex, playQueue, removeSongFromQueue, queue } = player;

  // ─── Import ────────────────────────────────────────────────────────
  const processFiles = async (files) => {
    if (!files || files.length === 0) return;
    setIsImporting(true);
    try {
      const newSaved = await importAudioFiles(files, { language: language || 'ENGLISH', mood });
      if (newSaved.length > 0) {
        setLocalTracks((prev) => [...prev, ...newSaved]);
      }
    } catch (err) {
      console.error('[MusicLibrary] Error importing files:', err);
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFileChange = async (e) => {
    await processFiles(e.target.files);
  };

  const handleSectionDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsSectionDragActive(false);
    if (e.dataTransfer && e.dataTransfer.files) {
      await processFiles(e.dataTransfer.files);
    }
  };

  // ─── Playback ─────────────────────────────────────────────────────
  const handlePlayLocalSong = (index) => {
    const isLocalQueue =
      queue.length === localTracks.length &&
      localTracks.length > 0 &&
      queue.every((s, idx) => s.id === localTracks[idx]?.id);
    if (!isLocalQueue) {
      playQueue(localTracks, index);
    } else {
      playFromIndex(index);
    }
  };

  // ─── Delete ───────────────────────────────────────────────────────
  const requestDelete = (e, song) => {
    e.stopPropagation();
    setOpenMenuId(null);
    setSongToDelete(song);
  };

  const confirmDelete = async () => {
    if (!songToDelete) return;
    const trackId = songToDelete.id;
    const dbSongId = songToDelete.dbSongId;

    // Remove from active player queue and release Blob Object URL
    removeSongFromQueue(trackId);
    revokeTrackUrl(songToDelete);

    // Delete locally from IndexedDB
    await deleteImportedTrack(trackId);
    setLocalTracks((prev) => prev.filter((t) => t.id !== trackId));

    // Delete from backend database if synced
    if (dbSongId) {
      try {
        await apiDeleteSong(dbSongId);
      } catch (err) {
        console.warn('[MusicLibrary] Backend delete sync failed:', err.message);
      }
    }

    setSongToDelete(null);
  };

  const cancelDelete = () => setSongToDelete(null);

  // ─── Rename ───────────────────────────────────────────────────────
  const openRename = (e, song) => {
    e.stopPropagation();
    setOpenMenuId(null);
    setSongToRename(song);
    setRenameValue(song.title);
    setRenameError('');
  };

  const handleRenameChange = (e) => {
    setRenameValue(e.target.value);
    if (renameError) setRenameError('');
  };

  const confirmRename = async () => {
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenameError('Enter a song title.');
      return;
    }
    if (trimmed === songToRename.title) {
      setSongToRename(null);
      return;
    }

    setIsSavingRename(true);
    try {
      // Update IndexedDB
      await renameImportedTrack(songToRename.id, trimmed);
      
      // Update local state
      setLocalTracks((prev) =>
        prev.map((t) => (t.id === songToRename.id ? { ...t, title: trimmed } : t))
      );
      // Update player queue if currently loaded
      player.renameSongInQueue(songToRename.id, trimmed);

      // Update backend database if synced
      if (songToRename.dbSongId) {
        try {
          await apiUpdateSong(songToRename.dbSongId, { title: trimmed });
        } catch (dbErr) {
          console.warn('[MusicLibrary] Backend rename sync failed:', dbErr.message);
        }
      }
    } catch (err) {
      console.error('[MusicLibrary] Rename failed:', err);
    } finally {
      setIsSavingRename(false);
      setSongToRename(null);
    }
  };

  const cancelRename = () => {
    setSongToRename(null);
    setRenameError('');
  };

  // ─── Three-dot menu toggle ────────────────────────────────────────
  const toggleMenu = (e, songId) => {
    e.stopPropagation();
    setOpenMenuId((prev) => (prev === songId ? null : songId));
  };

  // ─── Utilities ────────────────────────────────────────────────────
  const formatDuration = (seconds) => {
    if (!seconds || isNaN(seconds)) return '--:--';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <section
      id="library"
      className="relative z-10 py-12 md:py-16 px-4 sm:px-6 lg:px-8 scroll-mt-16 transition-colors"
      style={{ borderTop: '1px solid var(--border-subtle)' }}
      onClick={() => openMenuId && setOpenMenuId(null)}
    >
      <div className="w-full max-w-5xl mx-auto">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <span
              className="text-[10px] tracking-[0.2em] uppercase font-medium block mb-1"
              style={{ color: 'var(--text-muted)' }}
            >
              Your Library
            </span>
            <h2
              className="font-display text-2xl sm:text-3xl font-medium tracking-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              Imported Songs
            </h2>
          </div>

          {/* Import MP3 Button */}
          <div>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".mp3,audio/mpeg"
              multiple
              className="hidden"
              id="mp3-file-input"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isImporting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium tracking-wide transition-all duration-200"
              style={{
                border: '1px solid var(--border-card)',
                background: 'var(--active-item)',
                color: 'var(--text-primary)',
              }}
            >
              {isImporting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  Importing...
                </>
              ) : (
                <>
                  <Upload size={14} strokeWidth={1.5} />
                  Import MP3
                </>
              )}
            </button>
          </div>
        </div>

        {/* Songs List / Empty State */}
        {localTracks.length === 0 ? (
          <div
            onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setIsSectionDragActive(true); }}
            onDragLeave={() => setIsSectionDragActive(false)}
            onDrop={handleSectionDrop}
            className={`p-8 sm:p-12 rounded-2xl text-center transition-all duration-200 border-2 ${
              isSectionDragActive ? 'border-dashed border-amber-400/80 bg-amber-400/5 scale-[1.01]' : 'border-dashed'
            }`}
            style={{
              background: isSectionDragActive ? 'var(--hover-item)' : 'var(--bg-surface-elevated)',
              borderColor: isSectionDragActive ? 'var(--accent-btn)' : 'var(--border-subtle)',
            }}
          >
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center mx-auto mb-3.5 transition-transform"
              style={{ background: 'var(--hover-item)', color: 'var(--text-primary)' }}
            >
              <Upload size={20} strokeWidth={1.5} className={isSectionDragActive ? 'text-amber-400 animate-bounce' : ''} />
            </div>
            <p className="text-sm font-medium mb-1" style={{ color: 'var(--text-primary)' }}>
              {isSectionDragActive ? 'Drop your MP3 files here' : 'Drag & drop MP3 files or import'}
            </p>
            <p className="text-xs font-light max-w-sm mx-auto mb-5" style={{ color: 'var(--text-muted)' }}>
              Drop audio files anywhere on the screen or click below to build your custom playlist.
            </p>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium tracking-wide transition-all shadow-sm"
              style={{
                border: '1px solid var(--border-card)',
                background: 'var(--active-item)',
                color: 'var(--text-primary)',
              }}
            >
              <Upload size={13} strokeWidth={1.5} />
              Choose Files
            </button>
          </div>
        ) : (
          <div className="space-y-1">
            <AnimatePresence>
              {localTracks.map((song, i) => {
                const isCurrentSong = currentSong?.id === song.id;
                const isCurrentlyPlaying = isCurrentSong && isPlaying;
                const isMenuOpen = openMenuId === song.id;

                return (
                  <motion.div
                    key={song.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.25 }}
                    className="relative w-full flex items-center gap-3 sm:gap-4 px-3.5 py-2.5 rounded-lg transition-all duration-200 text-left group cursor-pointer"
                    style={{
                      background: isCurrentSong ? 'var(--active-item)' : 'transparent',
                      border: isCurrentSong ? '1px solid var(--active-ring)' : '1px solid transparent',
                    }}
                    onClick={() => handlePlayLocalSong(i)}
                  >
                    {/* Index / Play / Equalizer */}
                    <div className="w-7 h-7 flex items-center justify-center shrink-0">
                      {isCurrentlyPlaying ? (
                        <div className="flex items-end gap-[2px] h-3.5">
                          <span
                            className="w-[2.5px] rounded-full animate-[equalizer_0.8s_ease-in-out_infinite]"
                            style={{ height: '60%', background: 'var(--accent-btn)' }}
                          />
                          <span
                            className="w-[2.5px] rounded-full animate-[equalizer_0.6s_ease-in-out_infinite_0.2s]"
                            style={{ height: '100%', background: 'var(--accent-btn)' }}
                          />
                          <span
                            className="w-[2.5px] rounded-full animate-[equalizer_0.7s_ease-in-out_infinite_0.1s]"
                            style={{ height: '40%', background: 'var(--accent-btn)' }}
                          />
                        </div>
                      ) : (
                        <>
                          <span
                            className="text-xs font-medium group-hover:hidden"
                            style={{ color: isCurrentSong ? 'var(--text-primary)' : 'var(--text-muted)' }}
                          >
                            {String(i + 1).padStart(2, '0')}
                          </span>
                          <Play
                            size={13}
                            strokeWidth={2}
                            className="hidden group-hover:block ml-0.5"
                            style={{ color: 'var(--text-primary)' }}
                          />
                        </>
                      )}
                    </div>

                    {/* Track info */}
                    <div className="flex-1 min-w-0">
                      <p
                        className="text-xs sm:text-sm font-medium truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {song.title}
                      </p>
                      <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {song.artist}
                      </p>
                    </div>

                    {/* Duration */}
                    <span className="text-xs tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {formatDuration(song.duration)}
                    </span>

                    {/* Three-dot menu button */}
                    <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={(e) => toggleMenu(e, song.id)}
                        title="Song options"
                        className="p-1.5 rounded-md transition-all opacity-0 group-hover:opacity-60 hover:!opacity-100"
                        style={{ color: 'var(--text-muted)' }}
                        aria-label="Song options"
                      >
                        <MoreHorizontal size={14} strokeWidth={1.5} />
                      </button>

                      {/* Dropdown menu */}
                      <AnimatePresence>
                        {isMenuOpen && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.95, y: -4 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.95, y: -4 }}
                            transition={{ duration: 0.12 }}
                            className="absolute right-0 top-full mt-1 w-36 rounded-xl py-1 z-30 shadow-xl backdrop-blur-xl"
                            style={{
                              background: 'var(--modal-bg)',
                              border: '1px solid var(--modal-border)',
                            }}
                          >
                            <button
                              onClick={() => { handlePlayLocalSong(i); setOpenMenuId(null); }}
                              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium transition-colors text-left"
                              style={{ color: 'var(--text-primary)' }}
                              onMouseEnter={(e) => e.currentTarget.style.background = 'var(--hover-item)'}
                              onMouseLeave={(e) => e.currentTarget.style.background = ''}
                            >
                              <Play size={12} strokeWidth={2} />
                              Play
                            </button>
                            <button
                              onClick={(e) => openRename(e, song)}
                              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium transition-colors text-left"
                              style={{ color: 'var(--text-primary)' }}
                              onMouseEnter={(e) => e.currentTarget.style.background = 'var(--hover-item)'}
                              onMouseLeave={(e) => e.currentTarget.style.background = ''}
                            >
                              <Pencil size={12} strokeWidth={1.5} />
                              Rename
                            </button>
                            <div
                              className="my-1 mx-2"
                              style={{ height: '1px', background: 'var(--border-subtle)' }}
                            />
                            <button
                              onClick={(e) => requestDelete(e, song)}
                              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium transition-colors text-left text-red-500 hover:text-red-400"
                              onMouseEnter={(e) => e.currentTarget.style.background = 'var(--hover-item)'}
                              onMouseLeave={(e) => e.currentTarget.style.background = ''}
                            >
                              <Trash2 size={12} strokeWidth={1.5} />
                              Delete
                            </button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* ─── Rename Modal ─────────────────────────────────────────────── */}
      <AnimatePresence>
        {songToRename && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={cancelRename}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.18 }}
              className="relative w-full max-w-sm rounded-2xl p-6 shadow-2xl backdrop-blur-xl z-10"
              style={{
                background: 'var(--modal-bg)',
                border: '1px solid var(--modal-border)',
                color: 'var(--text-primary)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal header */}
              <div className="flex items-center gap-2.5 mb-4">
                <Pencil size={15} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                <h3 className="font-display text-base font-medium">Rename song</h3>
              </div>

              {/* Input */}
              <input
                type="text"
                value={renameValue}
                onChange={handleRenameChange}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') confirmRename();
                  if (e.key === 'Escape') cancelRename();
                }}
                autoFocus
                className="w-full px-3.5 py-2.5 rounded-xl text-sm font-medium outline-none transition-all mb-1"
                style={{
                  background: 'var(--modal-input)',
                  border: renameError
                    ? '1px solid rgba(239,68,68,0.6)'
                    : '1px solid var(--modal-border)',
                  color: 'var(--text-primary)',
                }}
                placeholder="Song title"
                maxLength={120}
              />

              {/* Validation */}
              <div className="h-4 mb-4">
                {renameError && (
                  <p className="text-[11px] text-red-400">{renameError}</p>
                )}
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={cancelRename}
                  className="px-4 py-2 rounded-xl text-xs font-medium transition-colors"
                  style={{
                    background: 'var(--hover-item)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmRename}
                  disabled={isSavingRename}
                  className="px-4 py-2 rounded-xl text-xs font-medium transition-all disabled:opacity-50"
                  style={{
                    background: 'var(--accent-btn)',
                    color: 'var(--accent-btn-text)',
                  }}
                >
                  {isSavingRename ? 'Saving…' : 'Save'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ─── Delete Confirmation Dialog ───────────────────────────────── */}
      <AnimatePresence>
        {songToDelete && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={cancelDelete}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.2 }}
              className="relative w-full max-w-sm rounded-2xl p-6 shadow-2xl backdrop-blur-xl z-10"
              style={{
                background: 'var(--modal-bg)',
                border: '1px solid var(--modal-border)',
                color: 'var(--text-primary)',
              }}
            >
              <div className="flex items-center gap-3 mb-3 text-red-500">
                <AlertCircle size={20} />
                <h3 className="font-display text-lg font-medium">Remove this song?</h3>
              </div>
              <p className="text-xs font-light mb-6" style={{ color: 'var(--text-secondary)' }}>
                Are you sure you want to remove &ldquo;<span className="font-medium" style={{ color: 'var(--text-primary)' }}>{songToDelete.title}</span>&rdquo; from your library?
              </p>
              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={cancelDelete}
                  className="px-4 py-2 rounded-xl text-xs font-medium transition-colors"
                  style={{
                    background: 'var(--hover-item)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDelete}
                  className="px-4 py-2 rounded-xl text-xs font-medium bg-red-500 hover:bg-red-600 text-white transition-colors"
                >
                  Remove
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}
