import { useState, useCallback, useRef, useEffect } from 'react';
import { audioEngine } from '../player/audioEngine';

const FAVORITES_STORAGE_KEY = 'swaram_favorites';

function loadSavedFavorites() {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * usePlayer — manages real audio playback via the Swaram AudioEngine.
 *
 * Features:
 * - Atomic queue loading and playback without stale closures
 * - Real play/pause/skip/seek and reliable auto-advance
 * - Real volume and mute controls
 * - Event-driven time, duration, and buffering updates
 * - Per-song favorites persisted in localStorage
 */
export function usePlayer() {
  const [queue, setQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(80);
  const [favoriteIds, setFavoriteIds] = useState(loadSavedFavorites);
  const [isLoading, setIsLoading] = useState(false);

  const queueRef = useRef([]);
  const currentIndexRef = useRef(0);
  const isPlayingRef = useRef(false);
  const transitionTokenRef = useRef(0);

  const currentSong = queue[currentIndex] || null;
  const isFavorited = currentSong ? favoriteIds.includes(currentSong.id) : false;

  const activateTrack = useCallback((song, autoPlay) => {
    if (!song || !song.sourceUrl) {
      audioEngine.pause();
      audioEngine.loadTrack(null);
      setCurrentTime(0);
      setDuration(0);
      setIsLoading(false);
      isPlayingRef.current = false;
      setIsPlaying(false);
      return;
    }

    setCurrentTime(0);
    setDuration(song.duration || 0);
    const { changed, ready } = audioEngine.loadTrack(song);
    setIsLoading(changed && !ready);

    if (autoPlay) {
      isPlayingRef.current = true;
      setIsPlaying(true);
      audioEngine.play();
    } else {
      isPlayingRef.current = false;
      setIsPlaying(false);
    }
  }, []);

  // Subscribe to AudioEngine events once
  useEffect(() => {
    const unsubTime = audioEngine.on('timeupdate', (t) => setCurrentTime(t));
    const unsubDur = audioEngine.on('durationchange', (d) => setDuration(d));
    const unsubPlaying = audioEngine.on('playing', () => {
      isPlayingRef.current = true;
      setIsPlaying(true);
      setIsLoading(false);
    });
    const unsubPaused = audioEngine.on('paused', () => {
      isPlayingRef.current = false;
      setIsPlaying(false);
    });
    const unsubBuffering = audioEngine.on('buffering', (loading) => setIsLoading(loading));
    const unsubCanPlay = audioEngine.on('canplay', () => setIsLoading(false));
    const unsubError = audioEngine.on('error', () => {
      setIsLoading(false);
      isPlayingRef.current = false;
      setIsPlaying(false);
    });
    const unsubEnded = audioEngine.on('ended', () => {
      const activeQueue = queueRef.current;
      if (activeQueue.length <= 1) {
        isPlayingRef.current = false;
        setIsPlaying(false);
        return;
      }
      const nextIdx = (currentIndexRef.current + 1) % activeQueue.length;
      currentIndexRef.current = nextIdx;
      setCurrentIndex(nextIdx);
      activateTrack(activeQueue[nextIdx], true);
    });

    return () => {
      unsubTime();
      unsubDur();
      unsubPlaying();
      unsubPaused();
      unsubBuffering();
      unsubCanPlay();
      unsubError();
      unsubEnded();
    };
  }, [activateTrack]);

  const play = useCallback(() => {
    transitionTokenRef.current += 1;
    const song = queueRef.current[currentIndexRef.current];
    if (!song?.sourceUrl) return;
    const { changed, ready } = audioEngine.loadTrack(song);
    if (changed && !ready) {
      setIsLoading(true);
    }
    isPlayingRef.current = true;
    setIsPlaying(true);
    audioEngine.play();
  }, []);

  const pause = useCallback(() => {
    transitionTokenRef.current += 1;
    audioEngine.pause();
    isPlayingRef.current = false;
    setIsPlaying(false);
  }, []);

  const togglePlay = useCallback(() => {
    if (isPlayingRef.current) pause();
    else play();
  }, [play, pause]);

  const next = useCallback(() => {
    transitionTokenRef.current += 1;
    const activeQueue = queueRef.current;
    if (activeQueue.length === 0) return;
    const nextIdx = (currentIndexRef.current + 1) % activeQueue.length;
    currentIndexRef.current = nextIdx;
    setCurrentIndex(nextIdx);
    activateTrack(activeQueue[nextIdx], isPlayingRef.current);
  }, [activateTrack]);

  const previous = useCallback(() => {
    transitionTokenRef.current += 1;
    const activeQueue = queueRef.current;
    if (activeQueue.length === 0) return;
    if (audioEngine.getCurrentTime() > 3) {
      audioEngine.seek(0);
      setCurrentTime(0);
      return;
    }
    const prevIdx = (currentIndexRef.current - 1 + activeQueue.length) % activeQueue.length;
    currentIndexRef.current = prevIdx;
    setCurrentIndex(prevIdx);
    activateTrack(activeQueue[prevIdx], isPlayingRef.current);
  }, [activateTrack]);

  const seek = useCallback((timeInSeconds) => {
    if (isFinite(timeInSeconds)) {
      audioEngine.seek(timeInSeconds);
      setCurrentTime(timeInSeconds);
    }
  }, []);

  const setVolume = useCallback((val) => {
    setVolumeState(val);
    audioEngine.setVolume(val);
  }, []);

  const toggleMute = useCallback(() => {
    audioEngine.toggleMute();
    setVolumeState(audioEngine.isMuted ? 0 : audioEngine.volume);
  }, []);

  const toggleFavorite = useCallback(() => {
    const song = queueRef.current[currentIndexRef.current];
    if (!song?.id) return;
    setFavoriteIds((prev) => {
      const nextFavs = prev.includes(song.id)
        ? prev.filter((id) => id !== song.id)
        : [...prev, song.id];
      try {
        if (typeof window !== 'undefined') {
          localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(nextFavs));
        }
      } catch {
        // Ignore storage quota / privacy mode errors
      }
      return nextFavs;
    });
  }, []);

  const loadQueue = useCallback((songs, startIndex = 0) => {
    transitionTokenRef.current += 1;
    const nextQueue = Array.isArray(songs) ? songs : [];
    const safeIndex = nextQueue.length > 0
      ? Math.max(0, Math.min(startIndex, nextQueue.length - 1))
      : 0;
    queueRef.current = nextQueue;
    currentIndexRef.current = safeIndex;
    setQueue(nextQueue);
    setCurrentIndex(safeIndex);
    audioEngine.pause();
    activateTrack(nextQueue[safeIndex] || null, false);
  }, [activateTrack]);

  const playQueue = useCallback((songs, startIndex = 0) => {
    transitionTokenRef.current += 1;
    const nextQueue = Array.isArray(songs) ? songs : [];
    const safeIndex = nextQueue.length > 0
      ? Math.max(0, Math.min(startIndex, nextQueue.length - 1))
      : 0;
    queueRef.current = nextQueue;
    currentIndexRef.current = safeIndex;
    setQueue(nextQueue);
    setCurrentIndex(safeIndex);
    activateTrack(nextQueue[safeIndex] || null, true);
  }, [activateTrack]);

  /**
   * Smoothly transition to a new queue (e.g. switching moods):
   * - If currently playing, fades out the current track, loads the new track, and fades in.
   * - If paused, loads the new queue silently without forcing autoplay.
   */
  const transitionQueue = useCallback(async (songs, startIndex = 0) => {
    const token = ++transitionTokenRef.current;
    const nextQueue = Array.isArray(songs) ? songs : [];
    const safeIndex = nextQueue.length > 0
      ? Math.max(0, Math.min(startIndex, nextQueue.length - 1))
      : 0;
    const targetSong = nextQueue[safeIndex] || null;
    const wasPlaying = isPlayingRef.current;

    queueRef.current = nextQueue;
    currentIndexRef.current = safeIndex;
    setQueue(nextQueue);
    setCurrentIndex(safeIndex);

    if (!wasPlaying) {
      activateTrack(targetSong, false);
      return;
    }

    const { cancelled } = await audioEngine.fadeOutAndPause(280);
    if (cancelled || token !== transitionTokenRef.current) return;

    if (!targetSong?.sourceUrl) {
      audioEngine.loadTrack(null);
      setCurrentTime(0);
      setDuration(0);
      setIsLoading(false);
      isPlayingRef.current = false;
      setIsPlaying(false);
      return;
    }

    setCurrentTime(0);
    setDuration(targetSong.duration || 0);
    const { changed, ready } = audioEngine.loadTrack(targetSong);
    setIsLoading(changed && !ready);
    isPlayingRef.current = true;
    setIsPlaying(true);
    await audioEngine.fadeInPlay(420);
  }, [activateTrack]);

  const playFromIndex = useCallback((index) => {
    transitionTokenRef.current += 1;
    const activeQueue = queueRef.current;
    if (index >= 0 && index < activeQueue.length) {
      currentIndexRef.current = index;
      setCurrentIndex(index);
      activateTrack(activeQueue[index], true);
    }
  }, [activateTrack]);

  const renameSongInQueue = useCallback((trackId, newTitle) => {
    const updated = queueRef.current.map((s) =>
      s.id === trackId ? { ...s, title: newTitle } : s
    );
    queueRef.current = updated;
    setQueue(updated);
  }, []);

  const removeSongFromQueue = useCallback((trackId) => {
    const activeQueue = queueRef.current;
    const idx = activeQueue.findIndex((s) => s.id === trackId);
    if (idx === -1) return;

    const nextQueue = activeQueue.filter((s) => s.id !== trackId);
    const prevIndex = currentIndexRef.current;
    const wasPlaying = isPlayingRef.current;

    if (nextQueue.length === 0) {
      loadQueue([], 0);
      return;
    }

    if (idx === prevIndex) {
      const nextIdx = Math.min(idx, nextQueue.length - 1);
      queueRef.current = nextQueue;
      currentIndexRef.current = nextIdx;
      setQueue(nextQueue);
      setCurrentIndex(nextIdx);
      activateTrack(nextQueue[nextIdx], wasPlaying);
    } else {
      const adjustedIdx = idx < prevIndex ? prevIndex - 1 : prevIndex;
      queueRef.current = nextQueue;
      currentIndexRef.current = adjustedIdx;
      setQueue(nextQueue);
      setCurrentIndex(adjustedIdx);
    }
  }, [activateTrack, loadQueue]);

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return {
    currentSong,
    queue,
    currentIndex,
    isPlaying,
    isLoading,
    currentTime,
    duration,
    progress,
    volume,
    isFavorited,
    favoriteIds,
    play,
    pause,
    togglePlay,
    next,
    previous,
    seek,
    setVolume,
    toggleMute,
    toggleFavorite,
    loadQueue,
    playQueue,
    transitionQueue,
    playFromIndex,
    renameSongInQueue,
    removeSongFromQueue,
  };
}
