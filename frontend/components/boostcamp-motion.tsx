'use client';

import * as React from 'react';
import { usePathname } from 'next/navigation';

/**
 * Global Boostcamp motion observer:
 * - Reveals `[data-bc-reveal]` elements smoothly via IntersectionObserver (`.is-in`)
 * - Tracks pointer coordinates (`--px`, `--py`) on `.bc-spotlight` cards for radial gold glow
 */
export function BoostcampMotionObserver() {
  const pathname = usePathname();

  React.useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-bc-reveal]'));
    if (nodes.length === 0) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || typeof IntersectionObserver === 'undefined') {
      nodes.forEach(el => el.classList.add('is-in'));
      return;
    }

    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const el = entry.target as HTMLElement;
            const delay = el.dataset.bcDelay;
            if (delay) {
              el.style.setProperty('--bc-delay', delay);
            }
            el.classList.add('is-in');
            observer.unobserve(el);
          }
        }
      },
      { threshold: 0.14, rootMargin: '0px 0px -48px 0px' },
    );

    nodes.forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [pathname]);

  React.useEffect(() => {
    const wipes = Array.from(document.querySelectorAll<HTMLElement>('[data-bc-wipe]'));
    if (wipes.length === 0) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    let rafId = 0;
    function updateWipes() {
      rafId = 0;
      const vh = window.innerHeight || 900;
      const maxSlant = window.innerWidth > 900 ? 14 : 8;
      for (const el of wipes) {
        const rect = el.getBoundingClientRect();
        // Progress from 0 (just entering bottom) to 1 (top reaches upper viewport)
        const raw = 1 - rect.top / (vh * 0.85);
        const p = Math.max(0, Math.min(1, raw));
        const leftVh = (maxSlant * (1 - p)).toFixed(2);
        const clip = `polygon(0 ${leftVh}vh, 100% 0, 100% 100%, 0 100%)`;
        if (el.style.clipPath !== clip) el.style.clipPath = clip;
      }
    }

    function onScroll() {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateWipes);
      }
    }

    updateWipes();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [pathname]);

  React.useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return;
    function onPointerMove(e: PointerEvent) {
      const card = (e.target as HTMLElement | null)?.closest<HTMLElement>('.bc-spotlight');
      if (!card) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--px', `${e.clientX - rect.left}px`);
      card.style.setProperty('--py', `${e.clientY - rect.top}px`);
    }

    document.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => document.removeEventListener('pointermove', onPointerMove);
  }, []);

  return null;
}
