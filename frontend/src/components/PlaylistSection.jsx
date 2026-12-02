import { motion, AnimatePresence } from 'framer-motion';
import { Heart, Plus } from 'lucide-react';
import SongCard from './SongCard';
import { getLanguageById } from '../data/languages';

/**
 * PlaylistSection — Section 3: Recommended for this mood + language.
 * Minimalist track list with refined padding and typography.
 * Displays dedicated empty state when a mood + language combination has no preset tracks.
 */
export default function PlaylistSection({ mood, language, player }) {
  const { playlist } = mood;
  const { currentSong, isPlaying, playFromIndex, playQueue, queue } = player;
  const langObj = getLanguageById(language);

  // Filter playlist songs by the selected language
  const matchingSongs = playlist.songs.filter(
    (song) => !song.language || song.language === language
  );

  const handlePlaySong = (index) => {
    const isSameQueue =
      queue.length === matchingSongs.length &&
      matchingSongs.length > 0 &&
      queue.every((s, idx) => s.id === matchingSongs[idx]?.id);
    if (!isSameQueue) {
      playQueue(matchingSongs, index);
    } else {
      playFromIndex(index);
    }
  };

  return (
    <section
      id="playlists"
      className="relative z-10 py-12 md:py-16 px-4 sm:px-6 lg:px-8 scroll-mt-16 transition-colors"
    >
      <span id="playlist" className="sr-only" />
      <div className="w-full max-w-5xl mx-auto">
        {/* Section Heading */}
        <AnimatePresence mode="wait">
          <motion.div
            key={`${mood.id}-${language}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="mb-8 md:mb-10">
              <div className="flex items-center gap-2 mb-1">
                <span
                  className="text-[10px] tracking-[0.2em] uppercase font-medium block"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Recommended for this mood
                </span>
                <span
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                  style={{
                    background: 'var(--hover-item)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  {langObj?.label || 'English'}
                </span>
              </div>
              <h2
                className="font-display text-2xl sm:text-3xl font-medium tracking-tight mb-1"
                style={{ color: 'var(--text-primary)' }}
              >
                {playlist.title}
              </h2>
              <p className="text-xs font-light" style={{ color: 'var(--text-muted)' }}>
                {matchingSongs.length > 0
                  ? `${matchingSongs.length} curated track${matchingSongs.length > 1 ? 's' : ''} · ${mood.name} atmosphere · ${langObj?.label || 'English'}`
                  : `Personalize your ${mood.name} atmosphere in ${langObj?.label || 'English'}`}
              </p>
            </div>

            {/* Song list or empty state */}
            {matchingSongs.length === 0 ? (
              <div
                className="p-8 sm:p-10 rounded-2xl text-center transition-colors"
                style={{
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center mx-auto mb-3"
                  style={{ background: 'var(--hover-item)', color: 'var(--text-muted)' }}
                >
                  <Heart size={18} strokeWidth={1.5} />
                </div>
                <p className="text-sm font-medium mb-1" style={{ color: 'var(--text-secondary)' }}>
                  No songs yet
                </p>
                <p className="text-xs font-light max-w-sm mx-auto mb-5" style={{ color: 'var(--text-muted)' }}>
                  Add music to build this playlist. Import an MP3 for {langObj?.label || 'this language'} to your library.
                </p>
                <a
                  href="#library"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium tracking-wide transition-all"
                  style={{
                    border: '1px solid var(--border-card)',
                    background: 'var(--active-item)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Plus size={14} />
                  Import MP3 to Library
                </a>
              </div>
            ) : (
              <div className="space-y-1">
                {matchingSongs.map((song, i) => (
                  <SongCard
                    key={song.id}
                    song={song}
                    index={i}
                    isCurrentSong={currentSong?.id === song.id}
                    isPlaying={isPlaying}
                    onPlay={handlePlaySong}
                  />
                ))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
