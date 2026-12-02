import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { UploadCloud, Music, Sparkles } from 'lucide-react';

/**
 * UniversalDropZone — Full-screen drag-and-drop listener and visual overlay.
 * Intercepts file drops anywhere across the entire browser window and passes
 * audio files to the handler.
 */
export default function UniversalDropZone({ onFilesDropped, language }) {
  const [isDragging, setIsDragging] = useState(false);
  const dragCounter = useRef(0);

  useEffect(() => {
    const handleDragEnter = (e) => {
      e.preventDefault();
      // Only trigger if files are being dragged
      if (e.dataTransfer && e.dataTransfer.types && Array.from(e.dataTransfer.types).includes('Files')) {
        dragCounter.current += 1;
        setIsDragging(true);
      }
    };

    const handleDragOver = (e) => {
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };

    const handleDragLeave = (e) => {
      e.preventDefault();
      dragCounter.current -= 1;
      if (dragCounter.current <= 0) {
        dragCounter.current = 0;
        setIsDragging(false);
      }
    };

    const handleDrop = (e) => {
      e.preventDefault();
      dragCounter.current = 0;
      setIsDragging(false);

      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        onFilesDropped(e.dataTransfer.files);
      }
    };

    // Attach to window to ensure universal coverage
    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);

    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, [onFilesDropped]);

  return (
    <AnimatePresence>
      {isDragging && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/80 backdrop-blur-xl pointer-events-none select-none"
        >
          {/* Glowing background aura */}
          <div className="absolute inset-0 bg-gradient-to-tr from-amber-500/15 via-purple-500/10 to-emerald-500/15 animate-pulse" />

          {/* Center drop container */}
          <motion.div
            initial={{ scale: 0.92, y: 15 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.92, y: 15 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="relative w-full max-w-lg rounded-3xl p-10 sm:p-12 text-center flex flex-col items-center justify-center border-2 border-dashed border-amber-400/80 bg-neutral-950/85 shadow-2xl shadow-amber-500/20"
          >
            {/* Animated floating icon */}
            <motion.div
              animate={{ y: [-4, 4, -4] }}
              transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
              className="w-20 h-20 rounded-2xl flex items-center justify-center mb-6 bg-gradient-to-tr from-amber-500/20 to-amber-400/10 border border-amber-400/40 text-amber-400 shadow-lg shadow-amber-500/20"
            >
              <UploadCloud size={40} strokeWidth={1.5} />
            </motion.div>

            {/* Main title */}
            <h2 className="font-display text-2xl sm:text-3xl font-medium tracking-tight text-white mb-2">
              Drop your music here
            </h2>

            {/* Subtitle */}
            <p className="text-xs sm:text-sm text-neutral-400 font-light max-w-sm mb-6 leading-relaxed">
              Release to instantly import MP3 files into your local library and sync with the database.
            </p>

            {/* Language badge & hint */}
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/10 border border-amber-400/30 text-amber-300 font-medium">
                <Music size={12} strokeWidth={2} />
                Language: {language || 'English'}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-neutral-300">
                <Sparkles size={12} strokeWidth={2} className="text-amber-400" />
                Supports .mp3
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
