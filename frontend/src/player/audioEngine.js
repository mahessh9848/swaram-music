/**
 * AudioEngine — Clean, resilient HTML5 Audio abstraction for Swaram.
 *
 * Provides a unified API for:
 * - Playback control (play, pause, seek)
 * - Volume and mute management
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
    this.isMuted = false;
    this.previousVolume = 80;

    if (this.audio) {
      this._bindNativeEvents();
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

  async play() {
    if (!this.audio || !this.audio.getAttribute('src')) return;
    try {
      await this.audio.play();
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.warn('[AudioEngine] Play request prevented by policy:', err.message);
      }
    }
  }

  pause() {
    if (!this.audio) return;
    this.audio.pause();
  }

  seek(seconds) {
    if (this.audio && this.audio.getAttribute('src') && isFinite(seconds)) {
      this.audio.currentTime = Math.max(0, seconds);
    }
  }

  setVolume(percent) {
    const clamped = Math.max(0, Math.min(100, percent));
    if (this.audio) {
      this.audio.volume = clamped / 100;
    }
    if (clamped > 0) {
      this.previousVolume = clamped;
      this.isMuted = false;
    } else {
      this.isMuted = true;
    }
    this.emit('volumechange', clamped);
  }

  toggleMute() {
    const currentVol = this.audio ? this.audio.volume : (this.isMuted ? 0 : 1);
    if (this.isMuted || currentVol === 0) {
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
    if (this.audio) {
      this.audio.pause();
      this.audio.removeAttribute('src');
    }
    this.listeners.clear();
  }
}

// Export singleton instance
export const audioEngine = new AudioEngine();
