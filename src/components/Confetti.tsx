import { useMemo } from 'react';
import type { CSSProperties } from 'react';

const colors = ['var(--tile-a)', 'var(--tile-b)', 'var(--tile-c)', 'var(--tile-d)'];

/** A single celebratory burst for a finished quiz. Decorative only; hidden when reduced motion is requested. */
export function Confetti({ pieces = 36 }: { pieces?: number }) {
  const items = useMemo(() => Array.from({ length: pieces }, (_, index) => ({
    left: Math.random() * 100,
    delay: Math.random() * 0.35,
    dx: (Math.random() - 0.5) * 220,
    spin: (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 540),
    color: colors[index % colors.length],
    scale: 0.7 + Math.random() * 0.6,
  })), [pieces]);
  return <div className="confetti" aria-hidden="true">
    {items.map((item, index) => <i key={index} style={{
      left: item.left + '%', background: item.color, animationDelay: item.delay + 's', scale: String(item.scale),
      '--dx': item.dx + 'px', '--spin': item.spin + 'deg',
    } as CSSProperties} />)}
  </div>;
}
