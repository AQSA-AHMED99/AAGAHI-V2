import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowUp } from 'lucide-react';

export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export function PageTransition({
  viewKey,
  children,
}: {
  viewKey: string;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={viewKey}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.2, ease: EASE_OUT }}
        className="w-full"
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

export function StaggerReveal({
  children,
  delay = 0,
  className = '',
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay, ease: EASE_OUT }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function ScrollProgressAndTop({
  scrollContainerRef,
  viewKey,
}: {
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  viewKey?: string;
}) {
  const [progress, setProgress] = useState(0);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const handleScroll = () => {
      const top = el.scrollTop;
      const max = el.scrollHeight - el.clientHeight;
      setShowTop(top > 280);
      setProgress(max > 20 ? Math.min(100, Math.round((top / max) * 100)) : 0);
    };

    handleScroll();
    el.addEventListener('scroll', handleScroll, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleScroll) : null;
    if (ro && el.firstElementChild) {
      ro.observe(el.firstElementChild);
    }
    return () => {
      el.removeEventListener('scroll', handleScroll);
      ro?.disconnect();
    };
  }, [scrollContainerRef, viewKey]);

  const scrollToTop = () => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <div
        aria-hidden="true"
        className="h-0.5 w-full bg-transparent overflow-hidden shrink-0"
      >
        <div
          className="h-full bg-[#0B7A55] transition-transform duration-150 ease-out origin-left"
          style={{ transform: `scaleX(${progress / 100})` }}
        />
      </div>

      <AnimatePresence>
        {showTop && (
          <motion.button
            type="button"
            onClick={scrollToTop}
            aria-label="Scroll back to top"
            initial={{ opacity: 0, scale: 0.9, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 12 }}
            transition={{ duration: 0.18, ease: EASE_OUT }}
            className="fixed bottom-6 right-6 z-30 flex items-center gap-2 rounded-full border border-[#D4DDD8] bg-white px-4 py-2.5 text-xs font-semibold text-[#075B43] shadow-sm hover:bg-[#EAF5EF] transition-colors"
          >
            <ArrowUp className="h-4 w-4" />
            <span>Top</span>
          </motion.button>
        )}
      </AnimatePresence>
    </>
  );
}
