'use client';

// Cyclist dots trace a Southern Utah race course outline. Cabinet: FIELD (Ride Southern Utah).
// Three staggered dots with trail effect on a dark canvas.

import { useEffect, useRef } from 'react';

// Waypoints for a winding desert course — rough oval with canyon switchbacks.
const COURSE: [number, number][] = [
  [20, 120], [35, 100], [55, 85], [80, 72], [100, 60],
  [120, 50], [140, 42], [158, 38], [175, 44], [182, 58],
  [178, 75], [165, 88], [148, 98], [128, 108], [108, 118],
  [88, 128], [68, 134], [48, 132], [32, 126], [20, 120],
];

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function getPoint(t: number): [number, number] {
  const seg = COURSE.length - 1;
  const rawIdx = t * seg;
  const i = Math.min(Math.floor(rawIdx), seg - 1);
  const frac = rawIdx - i;
  const a = COURSE[i];
  const b = COURSE[(i + 1) % COURSE.length];
  return [lerp(a[0], b[0], frac), lerp(a[1], b[1], frac)];
}

const DOTS = [
  { offset: 0.0, color: '#c4622d', trailAlpha: 0.7 },
  { offset: 0.33, color: '#e08858', trailAlpha: 0.5 },
  { offset: 0.66, color: '#8b3a16', trailAlpha: 0.35 },
];

const TRAIL_LEN = 24;
const SPEED = 0.00008; // fraction of loop per ms

export default function FieldDemo() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // DPR-aware sizing -- matches the pattern used by BlockDropDemo and LightcycleDemo.
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = r.width * dpr;
      canvas.height = r.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Dot positions (0..1 along course)
    const positions = DOTS.map((d) => d.offset);
    // Trail: array of past positions per dot
    const trails: [number, number][][] = DOTS.map(() => []);

    function draw(t: number) {
      if (!ctx || !canvas) return;
      const r = canvas.getBoundingClientRect();
      const W = r.width;
      const H = r.height;
      ctx.clearRect(0, 0, W, H);

      // Dark background
      ctx.fillStyle = '#0a0d0f';
      ctx.fillRect(0, 0, W, H);

      // Course outline — dim hairline
      ctx.beginPath();
      COURSE.forEach(([x, y], i) => {
        const px = (x / 200) * W;
        const py = (y / 150) * H;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.strokeStyle = 'rgba(196,98,45,0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Label
      ctx.font = '7px monospace';
      ctx.fillStyle = 'rgba(196,98,45,0.4)';
      ctx.fillText('RED CANYON GRAN FONDO', 20, 14);

      if (reduced) {
        // Static frame: dots at their initial positions, no animation
        DOTS.forEach((dot, di) => {
          const [px, py] = getPoint(dot.offset);
          const x = (px / 200) * W;
          const y = (py / 150) * H;
          ctx.beginPath();
          ctx.arc(x, y, 2.5, 0, Math.PI * 2);
          ctx.fillStyle = dot.color;
          ctx.fill();
        });
        return;
      }

      DOTS.forEach((dot, di) => {
        const trail = trails[di];
        // Draw trail
        trail.forEach(([px, py], ti) => {
          const alpha = (ti / trail.length) * dot.trailAlpha * 0.6;
          const radius = lerp(0.5, 2, ti / trail.length);
          ctx.beginPath();
          ctx.arc((px / 200) * W, (py / 150) * H, radius, 0, Math.PI * 2);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = dot.color;
          ctx.fill();
          ctx.globalAlpha = 1;
        });

        // Draw dot
        const [px, py] = getPoint(positions[di]);
        const x = (px / 200) * W;
        const y = (py / 150) * H;
        ctx.beginPath();
        ctx.arc(x, y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = dot.color;
        ctx.shadowColor = dot.color;
        ctx.shadowBlur = 6;
        ctx.fill();
        ctx.shadowBlur = 0;
      });
    }

    if (reduced) {
      draw(0);
      return () => ro.disconnect();
    }

    let raf = 0;
    let running = true;
    let lastTime = performance.now();

    // Prime trails with initial positions
    DOTS.forEach((dot, di) => {
      for (let i = 0; i < TRAIL_LEN; i++) {
        trails[di].push(getPoint(dot.offset));
      }
    });

    const speedEl = canvas.closest('[style*="--ac-demo-speed"]') as HTMLElement | null;

    const loop = (now: number) => {
      if (!running) return;
      const dt = now - lastTime;
      lastTime = now;

      const speedRaw = speedEl ? getComputedStyle(speedEl).getPropertyValue('--ac-demo-speed') : '';
      const speed = Math.max(0.5, parseFloat(speedRaw) || 1);

      DOTS.forEach((_, di) => {
        positions[di] = (positions[di] + dt * SPEED * speed) % 1;
        const pt = getPoint(positions[di]);
        trails[di].push(pt);
        if (trails[di].length > TRAIL_LEN) trails[di].shift();
      });

      draw(now);
      raf = window.requestAnimationFrame(loop);
    };

    raf = window.requestAnimationFrame(loop);

    const onVis = () => {
      running = !document.hidden;
      if (running) {
        lastTime = performance.now();
        raf = window.requestAnimationFrame(loop);
      } else if (raf) cancelAnimationFrame(raf);
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      style={{ width: '100%', height: '100%', display: 'block' }}
    />
  );
}
