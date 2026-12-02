import React, {useEffect, useRef} from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  hue: 'red' | 'blue' | 'slate';
}

export const ParticleField: React.FC<{accent?: 'dual' | 'hunter' | 'shadow'}> = ({
  accent = 'dual',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    const count = Math.min(48, Math.max(20, Math.floor((width * height) / 36000)));
    const particles: Particle[] = Array.from({length: count}, (_, i) => {
      let hue: Particle['hue'] = 'slate';
      if (accent === 'hunter') {
        hue = i % 2 === 0 ? 'red' : 'slate';
      } else if (accent === 'shadow') {
        hue = i % 2 === 0 ? 'blue' : 'slate';
      } else {
        hue = i % 3 === 0 ? 'red' : i % 3 === 1 ? 'blue' : 'slate';
      }
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.28,
        vy: -0.15 - Math.random() * 0.35,
        radius: 1 + Math.random() * 1.8,
        alpha: 0.16 + Math.random() * 0.36,
        hue,
      };
    });

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        if (!prefersReducedMotion) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y < -10) {
            p.y = height + 10;
            p.x = Math.random() * width;
          }
          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        if (p.hue === 'red') {
          ctx.fillStyle = `rgba(255, 42, 75, ${p.alpha})`;
        } else if (p.hue === 'blue') {
          ctx.fillStyle = `rgba(0, 210, 255, ${p.alpha})`;
        } else {
          ctx.fillStyle = `rgba(148, 163, 184, ${p.alpha * 0.65})`;
        }
        ctx.fill();
      }
      if (!prefersReducedMotion) {
        animId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    return () => {
      window.removeEventListener('resize', handleResize);
      if (animId) window.cancelAnimationFrame(animId);
    };
  }, [accent]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 opacity-80"
    />
  );
};
