'use client';

import * as React from 'react';

export type MotionFrame = { url: string; altText?: string; label: string };

/** Plays the exercise's still frames in a loop, like a GIF. Click to pause. */
export function ExerciseLoop({ frames, nameVi }: { frames: MotionFrame[]; nameVi: string }) {
  const [playing, setPlaying] = React.useState(false);
  const [active, setActive] = React.useState(0);
  // Starts after mount unless the visitor asks for reduced motion.
  React.useEffect(() => setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches), []);
  React.useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setActive(i => (i + 1) % frames.length), 900);
    return () => window.clearInterval(id);
  }, [playing, frames.length]);

  return (
    <button type="button" onClick={() => setPlaying(p => !p)} aria-label={`${playing ? 'Tạm dừng' : 'Phát'} minh họa ${nameVi}`}
      className="relative block aspect-square w-full cursor-pointer bg-white">
      {frames.map((frame, i) => (
        <img key={frame.url} src={frame.url} alt={i === active ? frame.altText || nameVi : ''} className={`absolute inset-0 size-full object-contain ${i === active ? '' : 'invisible'}`} />
      ))}
    </button>
  );
}
