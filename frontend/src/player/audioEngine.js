/**
 * AudioEngine — Clean, resilient HTML5 Audio abstraction for Swaram.
 *
 * Provides a unified API for:
 * - Playback control (play, pause, seek)
 * - Volume, mute, and smooth gain fading for mood transitions
 * - Event bus (timeupdate, durationchange, ended, waiting, playing, error)
 * - Safe handling of browser auto-play policies and interruption states
 */

function resolveUrl(url) {
  if (!url) return '';
  try {
    const base = typeof window !== 'undefined' && window.location ? window.location.href : 'http://localhost/';
    return new URL(url, base).href;
  } catch {
    return String(url);
  }
}

export class AudioEngine {
  constructor() {
    this.audio = typeof Audio !== 'undefined' ? new Audio() : null;
    if (this.audio) {
      this.audio.preload = 'metadata';
    }
    this.listeners = new Map();
    this.currentTrack = null;
    this.volume = 80;
    this.isMuted = false;
    this.previousVolume = 80;
    this._fadeMultiplier = 1;
    this._activeFadeCancel = null;

    if (this.audio) {
      this._applyVolume();
      this._bindNativeEvents();
    }
  }

  _applyVolume() {
    if (!this.audio) return;
    const effective = (this.volume / 100) * this._fadeMultiplier;
    this.audio.volume = Math.max(0, Math.min(1, effective));
  }

  _cancelFade() {
    if (this._activeFadeCancel) {
      this._activeFadeCancel();
      this._activeFadeCancel = null;
    }
  }

  _bindNativeEvents() {
    this.audio.addEventListener('timeupdate', () => {
      this.emit('timeupdate', this.audio.currentTime);
    });

    this.audio.addEventListener('durationchange', () => {
      if (this.audio.duration && isFinite(this.audio.duration)) {
        this.emit('durationchange', this.audio.duration);
      }
    });

    this.audio.addEventListener('loadedmetadata', () => {
      if (this.audio.duration && isFinite(this.audio.duration)) {
        this.emit('durationchange', this.audio.duration);
      }
    });

    this.audio.addEventListener('canplay', () => {
      this.emit('canplay');
    });

    this.audio.addEventListener('waiting', () => {
      this.emit('buffering', true);
    });

    this.audio.addEventListener('playing', () => {
      this.emit('buffering', false);
      this.emit('playing');
    });

    this.audio.addEventListener('pause', () => {
      // Do not emit paused when the track naturally reached its end so auto-advance can continue
      if (!this.audio.ended) {
        this.emit('paused');
      }
    });

    this.audio.addEventListener('ended', () => {
      this.emit('ended');
    });

    this.audio.addEventListener('error', (e) => {
      this.emit('buffering', false);
      const currentHref = typeof window !== 'undefined' && window.location ? window.location.href : '';
      if (this.audio.src && !this.audio.src.endsWith('/') && this.audio.src !== currentHref) {
        console.warn('[AudioEngine] Playback error for URL:', this.audio.src);
      }
      this.emit('error', e);
    });
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);
    return () => this.off(event, callback);
  }

  off(event, callback) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).delete(callback);
    }
  }

  emit(event, ...args) {
    if (this.listeners.has(event)) {
      for (const cb of this.listeners.get(event)) {
        try {
          cb(...args);
        } catch (err) {
          console.error(`[AudioEngine] Listener error on '${event}':`, err);
        }
      }
    }
  }

  loadTrack(track) {
    this.currentTrack = track || null;
    if (!this.audio) {
      return { changed: false, ready: false };
    }
    if (track?.sourceUrl) {
      const currentResolved = resolveUrl(this.audio.getAttribute('src') ? this.audio.src : '');
      const targetResolved = resolveUrl(track.sourceUrl);
      if (currentResolved !== targetResolved) {
        this.audio.src = track.sourceUrl;
        this.audio.load();
        return { changed: true, ready: false };
      }
      return { changed: false, ready: this.audio.readyState >= 3 };
    }
    this.audio.removeAttribute('src');
    this.audio.load();
    return { changed: true, ready: false };
  }

  async play({ resetFade = true } = {}) {
    if (!this.audio || !this.audio.getAttribute('src')) return;
    if (resetFade) {
      this._cancelFade();
      this._fadeMultiplier = 1;
      this._applyVolume();
    }
    try {
      await this.audio.play();
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.warn('[AudioEngine] Play request prevented by policy:', err.message);
      }
    }
  }

  pause() {
    this._cancelFade();
    this._fadeMultiplier = 1;
    this._applyVolume();
    if (!this.audio) return;
    this.audio.pause();
  }

  /**
   * Smoothly ramp the transient fade multiplier (0..1) without altering user volume.
   * Resolves with `{ cancelled: boolean }`.
   */
  fadeGain(fromGain, toGain, durationMs = 350) {
    this._cancelFade();

    const startGain = Math.max(0, Math.min(1, fromGain));
    const endGain = Math.max(0, Math.min(1, toGain));

    if (!this.audio || durationMs <= 0 || startGain === endGain) {
      this._fadeMultiplier = endGain;
      this._applyVolume();
      return Promise.resolve({ cancelled: false });
    }

    this._fadeMultiplier = startGain;
    this._applyVolume();

    return new Promise((resolve) => {
      let cancelled = false;
      let handle = null;
      const useRaf = typeof requestAnimationFrame === 'function';
      const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
      const startTime = now();

      const cleanup = () => {
        if (handle !== null) {
          if (useRaf && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(handle);
          } else {
            clearTimeout(handle);
          }
          handle = null;
        }
      };

      this._activeFadeCancel = () => {
        if (cancelled) return;
        cancelled = true;
        cleanup();
        resolve({ cancelled: true });
      };

      const step = () => {
        if (cancelled) return;
        const elapsed = now() - startTime;
        const t = Math.min(1, elapsed / durationMs);
        // Smooth easeInOutQuad curve
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        this._fadeMultiplier = startGain + (endGain - startGain) * eased;
        this._applyVolume();

        if (t >= 1) {
          this._activeFadeCancel = null;
          resolve({ cancelled: false });
          return;
        }

        handle = useRaf ? requestAnimationFrame(step) : setTimeout(step, 16);
      };

      handle = useRaf ? requestAnimationFrame(step) : setTimeout(step, 16);
    });
  }

  async fadeOutAndPause(durationMs = 300) {
    if (!this.audio || this.audio.paused || !this.audio.getAttribute('src')) {
      this.pause();
      return { cancelled: false };
    }
    const { cancelled } = await this.fadeGain(this._fadeMultiplier, 0, durationMs);
    if (!cancelled) {
      this.audio.pause();
      this._fadeMultiplier = 1;
      this._applyVolume();
    }
    return { cancelled };
  }

  async fadeInPlay(durationMs = 420) {
    if (!this.audio || !this.audio.getAttribute('src')) {
      return { cancelled: false };
    }
    this._cancelFade();
    this._fadeMultiplier = 0;
    this._applyVolume();
    await this.play({ resetFade: false });
    return this.fadeGain(0, 1, durationMs);
  }

  seek(seconds) {
    if (this.audio && this.audio.getAttribute('src') && isFinite(seconds)) {
      this.audio.currentTime = Math.max(0, seconds);
    }
  }

  setVolume(percent) {
    const clamped = Math.max(0, Math.min(100, percent));
    this.volume = clamped;
    this._applyVolume();
    if (clamped > 0) {
      this.previousVolume = clamped;
      this.isMuted = false;
    } else {
      this.isMuted = true;
    }
    this.emit('volumechange', clamped);
  }

  toggleMute() {
    if (this.isMuted || this.volume === 0) {
      this.setVolume(this.previousVolume || 80);
    } else {
      this.setVolume(0);
    }
  }

  getCurrentTime() {
    return this.audio ? this.audio.currentTime : 0;
  }

  getDuration() {
    return this.audio && this.audio.duration && isFinite(this.audio.duration) ? this.audio.duration : 0;
  }

  destroy() {
    this._cancelFade();
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute('src');
    }
    this.listeners.clear();
  }
}

// Export singleton instance
export const audioEngine = new AudioEngine();
