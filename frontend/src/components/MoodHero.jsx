import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { MOODS } from '../data/moods';

/**
 * MoodHero — Zero-Flash Dual-Layer Crossfade Background Artwork.
 *
 * Architecture:
 * - Permanent dual-slot A/B layers: the outgoing layer stays 100% opaque until
 *   the incoming image has finished loading & decoding, then both crossfade
 *   with a subtle breathing scale and cubic-bezier easing.
 * - Monotonic transition ID prevents stale image loads from flashing during
 *   rapid mood switches.
 * - Background-preloads all mood artwork after initial mount for instant transitions.
 */
export default function MoodHero({ mood }) {
  const [slotA, setSlotA] = useState(mood);
  const [slotB, setSlotB] = useState(null);
  const [activeSlot, setActiveSlot] = useState('A');
  const [windowWidth, setWindowWidth] = useState(
    typeof window !== 'undefined' ? window.innerWidth : 1200
  );

  const activeSlotRef = useRef('A');
  const displayedMoodIdRef = useRef(mood.id);
  const transitionIdRef = useRef(0);

  // Track window resize for responsive focal points
  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize, { passive: true });
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Warm browser image cache for all moods during idle time
  useEffect(() => {
    if (typeof window === 'undefined' || typeof Image === 'undefined') return;
    const preloaded = [];
    const schedule = window.requestIdleCallback
      ? (cb) => window.requestIdleCallback(cb, { timeout: 1500 })
      : (cb) => window.setTimeout(cb, 300);
    const cancelSchedule = window.cancelIdleCallback
      ? (id) => window.cancelIdleCallback(id)
      : (id) => window.clearTimeout(id);

    const handle = schedule(() => {
      for (const m of MOODS) {
        if (m.background) {
          const img = new Image();
          img.src = m.background;
          preloaded.push(img);
        }
      }
    });

    return () => cancelSchedule(handle);
  }, []);

  const getObjectPosition = (posObj) => {
    if (!posObj) return 'center center';
    if (typeof posObj === 'string') return posObj;
    if (windowWidth < 640) return posObj.mobile || posObj.desktop || 'center center';
    if (windowWidth < 1024) return posObj.tablet || posObj.desktop || 'center center';
    return posObj.desktop || 'center center';
  };

  // Preload + decode incoming mood image, then swap active slot seamlessly
  useEffect(() => {
    if (mood.id === displayedMoodIdRef.current) return;

    const currentTransition = ++transitionIdRef.current;
    let isCancelled = false;

    const activateNextSlot = () => {
      if (isCancelled || currentTransition !== transitionIdRef.current) return;
      displayedMoodIdRef.current = mood.id;
      const nextSlot = activeSlotRef.current === 'A' ? 'B' : 'A';
      if (nextSlot === 'A') {
        setSlotA(mood);
      } else {
        setSlotB(mood);
      }
      activeSlotRef.current = nextSlot;
      setActiveSlot(nextSlot);
    };

    const img = new Image();
    img.src = mood.background;

    const handleReady = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(activateNextSlot, activateNextSlot);
      } else {
        activateNextSlot();
      }
    };

    if (img.complete && img.naturalWidth > 0) {
      handleReady();
    } else {
      img.onload = handleReady;
      img.onerror = activateNextSlot;
    }

    return () => {
      isCancelled = true;
    };
  }, [mood]);

  const isAActive = activeSlot === 'A';

  return (
    <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none" aria-hidden="true">
      {/* Layer A */}
      {slotA && (
        <motion.img
          key={`slotA-${slotA.id}`}
          src={slotA.background}
          alt=""
          initial={false}
          animate={{
            opacity: isAActive ? 1 : 0,
            scale: isAActive ? 1 : 1.03,
          }}
          transition={{
            opacity: { duration: 0.9, ease: [0.22, 1, 0.36, 1] },
            scale: { duration: 1.2, ease: [0.22, 1, 0.36, 1] },
          }}
          className="absolute inset-0 w-full h-full object-cover will-change-[opacity,transform]"
          style={{
            zIndex: isAActive ? 2 : 1,
            objectPosition: getObjectPosition(slotA.backgroundPosition),
          }}
          loading="eager"
          fetchPriority="high"
        />
      )}

      {/* Layer B */}
      {slotB && (
        <motion.img
          key={`slotB-${slotB.id}`}
          src={slotB.background}
          alt=""
          initial={{ opacity: 0, scale: 1.03 }}
          animate={{
            opacity: !isAActive ? 1 : 0,
            scale: !isAActive ? 1 : 1.03,
          }}
          transition={{
            opacity: { duration: 0.9, ease: [0.22, 1, 0.36, 1] },
            scale: { duration: 1.2, ease: [0.22, 1, 0.36, 1] },
          }}
          className="absolute inset-0 w-full h-full object-cover will-change-[opacity,transform]"
          style={{
            zIndex: !isAActive ? 2 : 1,
            objectPosition: getObjectPosition(slotB.backgroundPosition),
          }}
          loading="eager"
        />
      )}

      {/* Cinematic Vignette Overlay — preserves artwork contrast and text legibility */}
      <div
        className="absolute inset-0 z-10"
        style={{
          background: `
            linear-gradient(180deg, rgba(17,17,17,0.45) 0%, rgba(17,17,17,0.0) 25%, rgba(17,17,17,0.0) 50%, rgba(17,17,17,0.75) 100%),
            linear-gradient(90deg, rgba(17,17,17,0.2) 0%, rgba(17,17,17,0.0) 30%, rgba(17,17,17,0.0) 70%, rgba(17,17,17,0.2) 100%)
          `,
        }}
      />
    </div>
  );
}
