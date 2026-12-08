import { useEffect, useRef } from 'react';
import type { Constellation, Star } from '../lib/sky';

/**
 * Full-screen night sky. One star per habit. Two draw calls per star, a cached
 * gradient sprite per colour and a nebula painted once per resize, so 500 bodies
 * stay cheap.
 */

interface SkyCanvasProps {
  stars: Star[];
  constellations: Constellation[];
  /** Star that was just checked — draws a one-shot burst. */
  pulseId?: string | null;
  onPulseHandled?: () => void;
  className?: string;
}

const MAX_DPR = 2;
const SPRITE_SIZE = 64;

function rgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const r = Number.parseInt(full.slice(0, 2), 16) || 242;
  const g = Number.parseInt(full.slice(2, 4), 16) || 235;
  const b = Number.parseInt(full.slice(4, 6), 16) || 221;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Soft core + halo, baked once per colour. */
function buildSprite(color: string): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = SPRITE_SIZE;
  sprite.height = SPRITE_SIZE;
  const ctx = sprite.getContext('2d');
  if (!ctx) return sprite;

  const half = SPRITE_SIZE / 2;
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, rgba('#ffffff', 1));
  gradient.addColorStop(0.16, rgba(color, 0.95));
  gradient.addColorStop(0.42, rgba(color, 0.34));
  gradient.addColorStop(0.74, rgba(color, 0.08));
  gradient.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(half, half, half, 0, Math.PI * 2);
  ctx.fill();

  // A solid core keeps the star crisp instead of fuzzy.
  ctx.fillStyle = rgba('#ffffff', 0.9);
  ctx.beginPath();
  ctx.arc(half, half, half * 0.085, 0, Math.PI * 2);
  ctx.fill();

  return sprite;
}

function buildNebula(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(width));
  canvas.height = Math.max(1, Math.floor(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.fillStyle = '#07070f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const clouds: Array<{ x: number; y: number; r: number; color: string; alpha: number }> = [
    { x: 0.18, y: 0.24, r: 0.62, color: '20, 18, 46', alpha: 0.9 },
    { x: 0.72, y: 0.16, r: 0.5, color: '36, 24, 58', alpha: 0.55 },
    { x: 0.52, y: 0.86, r: 0.72, color: '14, 16, 40', alpha: 0.75 },
    { x: 0.88, y: 0.62, r: 0.44, color: '44, 30, 52', alpha: 0.4 },
  ];

  for (const cloud of clouds) {
    const radius = Math.max(width, height) * cloud.r;
    const gradient = ctx.createRadialGradient(
      width * cloud.x,
      height * cloud.y,
      0,
      width * cloud.x,
      height * cloud.y,
      radius,
    );
    gradient.addColorStop(0, `rgba(${cloud.color}, ${cloud.alpha})`);
    gradient.addColorStop(0.55, `rgba(${cloud.color}, ${cloud.alpha * 0.35})`);
    gradient.addColorStop(1, `rgba(${cloud.color}, 0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  }

  // A faint horizon lift keeps the bottom from going flat black.
  const horizon = ctx.createLinearGradient(0, height * 0.62, 0, height);
  horizon.addColorStop(0, 'rgba(12, 11, 28, 0)');
  horizon.addColorStop(1, 'rgba(20, 18, 39, 0.85)');
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 0, width, height);

  // Film grain: one static tile, reused every frame.
  const grain = document.createElement('canvas');
  grain.width = 96;
  grain.height = 96;
  const grainCtx = grain.getContext('2d');
  if (grainCtx) {
    const image = grainCtx.createImageData(96, 96);
    for (let index = 0; index < image.data.length; index += 4) {
      const value = Math.random() * 255;
      image.data[index] = value;
      image.data[index + 1] = value;
      image.data[index + 2] = value;
      image.data[index + 3] = 10;
    }
    grainCtx.putImageData(image, 0, 0);
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = ctx.createPattern(grain, 'repeat') ?? 'transparent';
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }

  return canvas;
}

export default function SkyCanvas({
  stars,
  constellations,
  pulseId,
  onPulseHandled,
  className,
}: SkyCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    stars,
    constellations,
    sprites: new Map<string, HTMLCanvasElement>(),
    nebula: null as HTMLCanvasElement | null,
    width: 0,
    height: 0,
    dpr: 1,
    parallaxX: 0,
    parallaxY: 0,
    targetX: 0,
    targetY: 0,
    pulses: [] as Array<{ id: string; startedAt: number }>,
  });

  stateRef.current.stars = stars;
  stateRef.current.constellations = constellations;

  useEffect(() => {
    if (!pulseId) return;
    stateRef.current.pulses.push({ id: pulseId, startedAt: performance.now() });
    onPulseHandled?.();
  }, [pulseId, onPulseHandled]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) return;

    const state = stateRef.current;
    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let frame = 0;
    let running = true;
    let last = performance.now();

    const resize = () => {
      const parent = canvas.parentElement;
      const width = parent?.clientWidth ?? window.innerWidth;
      const height = parent?.clientHeight ?? window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

      state.width = width;
      state.height = height;
      state.dpr = dpr;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      state.nebula = buildNebula(width, height);
    };

    resize();
    const observer =
      typeof ResizeObserver === 'function' ? new ResizeObserver(() => resize()) : null;
    observer?.observe(canvas.parentElement ?? canvas);

    const onPointerMove = (event: PointerEvent) => {
      if (reduceMotion) return;
      const x = event.clientX / Math.max(1, window.innerWidth) - 0.5;
      const y = event.clientY / Math.max(1, window.innerHeight) - 0.5;
      state.targetX = -x * 26;
      state.targetY = -y * 18;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onVisibility = () => {
      running = document.visibilityState === 'visible';
      last = performance.now();
      if (running) frame = requestAnimationFrame(render);
    };
    document.addEventListener('visibilitychange', onVisibility);

    const render = (now: number) => {
      if (!running) return;
      const dt = Math.min(64, now - last);
      last = now;
      const time = now / 1000;

      state.parallaxX += (state.targetX - state.parallaxX) * Math.min(1, dt / 260);
      state.parallaxY += (state.targetY - state.parallaxY) * Math.min(1, dt / 260);

      const { width, height } = state;

      if (state.nebula) {
        context.drawImage(state.nebula, 0, 0, width, height);
      } else {
        context.fillStyle = '#07070f';
        context.fillRect(0, 0, width, height);
      }

      context.save();
      context.translate(state.parallaxX * 0.35, state.parallaxY * 0.35);

      // Constellation lines first, so stars sit on top of them.
      for (const constellation of state.constellations) {
        const wobble = reduceMotion ? 1 : 0.82 + Math.sin(time * 0.6) * 0.18;
        for (const segment of constellation.segments) {
          const x1 = segment.from.x * width;
          const y1 = segment.from.y * height;
          const x2 = segment.to.x * width;
          const y2 = segment.to.y * height;

          context.strokeStyle = rgba('#e7c48d', 0.05 * wobble);
          context.lineWidth = 4;
          context.beginPath();
          context.moveTo(x1, y1);
          context.lineTo(x2, y2);
          context.stroke();

          context.strokeStyle = rgba('#e7c48d', 0.2 * wobble);
          context.lineWidth = 0.8;
          context.beginPath();
          context.moveTo(x1, y1);
          context.lineTo(x2, y2);
          context.stroke();
        }
      }

      for (const star of state.stars) {
        let sprite = state.sprites.get(star.color);
        if (!sprite) {
          sprite = buildSprite(star.color || '#f2ebdd');
          state.sprites.set(star.color, sprite);
        }

        const depth = 0.6 + star.brightness * 0.9;
        const wobble = reduceMotion ? 1 : 0.8 + Math.sin(time * 0.55 + star.phase) * 0.2;
        const alpha = Math.min(1, 0.3 + star.brightness * 0.8) * wobble;
        const size = star.radius * 8.6 * depth * (0.96 + wobble * 0.06);
        const x = star.x * width + state.parallaxX * depth * 0.18;
        const y = star.y * height + state.parallaxY * depth * 0.18;

        context.globalAlpha = alpha;
        context.drawImage(sprite, x - size / 2, y - size / 2, size, size);
      }

      // Check-off bursts: a ring that blooms once and fades.
      state.pulses = state.pulses.filter((pulse) => now - pulse.startedAt < 1100);
      for (const pulse of state.pulses) {
        const star = state.stars.find((candidate) => candidate.id === pulse.id);
        if (!star) continue;
        const progress = (now - pulse.startedAt) / 1100;
        const radius = 6 + progress * 46;
        context.globalAlpha = (1 - progress) * 0.55;
        context.strokeStyle = rgba(star.color || '#e7c48d', 0.9);
        context.lineWidth = 1.4;
        context.beginPath();
        context.arc(star.x * width, star.y * height, radius, 0, Math.PI * 2);
        context.stroke();
      }

      context.globalAlpha = 1;
      context.restore();

      frame = requestAnimationFrame(render);
    };

    frame = requestAnimationFrame(render);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // The loop owns its data through stateRef: it must not restart on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="sky-canvas"
      className={className}
    />
  );
}
