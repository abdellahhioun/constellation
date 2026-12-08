import { useEffect, useRef } from 'react';
import type { Constellation, Star } from '../lib/sky';

/**
 * The sky.
 *
 * Three parallax dust layers (baked once per resize), one sprite draw per habit
 * star, gold constellation wires with a bead of light travelling along them,
 * meteors, a pointer lens and a burst when a habit is checked. Everything that
 * can be baked is baked, so 500 bodies still fit in one frame.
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
/** Above this many bodies we drop decorative passes to protect the frame budget. */
const RICH_BUDGET = 220;

interface DustLayer {
  canvas: HTMLCanvasElement;
  /** Parallax strength, 0 = pinned to the plate. */
  depth: number;
}

interface Meteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  length: number;
}

interface Burst {
  x: number;
  y: number;
  age: number;
  color: string;
}

function rgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const r = Number.parseInt(full.slice(0, 2), 16) || 247;
  const g = Number.parseInt(full.slice(2, 4), 16) || 240;
  const b = Number.parseInt(full.slice(4, 6), 16) || 228;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Deterministic PRNG so the sky is the same sky on every reload. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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
  gradient.addColorStop(0.14, rgba(color, 0.98));
  gradient.addColorStop(0.38, rgba(color, 0.4));
  gradient.addColorStop(0.7, rgba(color, 0.1));
  gradient.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(half, half, half, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = rgba('#ffffff', 0.92);
  ctx.beginPath();
  ctx.arc(half, half, half * 0.08, 0, Math.PI * 2);
  ctx.fill();

  return sprite;
}

/** A star with a cross flare — an old lens, not a dot. */
function buildFlare(color: string): HTMLCanvasElement {
  const size = SPRITE_SIZE * 2;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const ctx = sprite.getContext('2d');
  if (!ctx) return sprite;

  const half = size / 2;
  const spike = ctx.createLinearGradient(0, half, size, half);
  spike.addColorStop(0, rgba(color, 0));
  spike.addColorStop(0.42, rgba(color, 0.42));
  spike.addColorStop(0.5, rgba('#ffffff', 0.85));
  spike.addColorStop(0.58, rgba(color, 0.42));
  spike.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = spike;
  ctx.fillRect(0, half - 0.8, size, 1.6);

  const vertical = ctx.createLinearGradient(half, 0, half, size);
  vertical.addColorStop(0, rgba(color, 0));
  vertical.addColorStop(0.42, rgba(color, 0.34));
  vertical.addColorStop(0.5, rgba('#ffffff', 0.72));
  vertical.addColorStop(0.58, rgba(color, 0.34));
  vertical.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = vertical;
  ctx.fillRect(half - 0.7, 0, 1.4, size);

  return sprite;
}

function buildNebula(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(width));
  canvas.height = Math.max(1, Math.floor(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const base = ctx.createLinearGradient(0, 0, width * 0.4, height);
  base.addColorStop(0, '#08061a');
  base.addColorStop(0.55, '#05040e');
  base.addColorStop(1, '#04030a');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const clouds: Array<{ x: number; y: number; r: number; color: string; alpha: number }> = [
    { x: 0.12, y: 0.08, r: 0.7, color: '92, 74, 190', alpha: 0.4 },
    { x: 0.52, y: 0.3, r: 0.52, color: '40, 32, 92', alpha: 0.55 },
    { x: 0.86, y: 0.12, r: 0.44, color: '46, 86, 128', alpha: 0.3 },
    { x: 0.78, y: 0.82, r: 0.58, color: '136, 78, 44', alpha: 0.28 },
    { x: 0.3, y: 0.96, r: 0.66, color: '18, 18, 52', alpha: 0.6 },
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
    gradient.addColorStop(0.5, `rgba(${cloud.color}, ${cloud.alpha * 0.32})`);
    gradient.addColorStop(1, `rgba(${cloud.color}, 0)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  // A faint horizon lift, then a vignette so the plate has edges.
  const horizon = ctx.createRadialGradient(
    width * 0.5,
    height * 1.06,
    0,
    width * 0.5,
    height * 1.06,
    Math.max(width, height) * 0.8,
  );
  horizon.addColorStop(0, 'rgba(120, 88, 60, 0.16)');
  horizon.addColorStop(1, 'rgba(120, 88, 60, 0)');
  ctx.fillStyle = horizon;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.46,
    Math.min(width, height) * 0.24,
    width * 0.5,
    height * 0.46,
    Math.max(width, height) * 0.78,
  );
  vignette.addColorStop(0, 'rgba(4, 3, 10, 0)');
  vignette.addColorStop(0.72, 'rgba(4, 3, 10, 0.34)');
  vignette.addColorStop(1, 'rgba(4, 3, 10, 0.82)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  return canvas;
}

/** A field of far dust. Baked, then slid around for parallax. */
function buildDust(width: number, height: number, count: number, seed: number, bright: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(width));
  canvas.height = Math.max(1, Math.floor(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const random = mulberry32(seed);
  for (let index = 0; index < count; index += 1) {
    const x = random() * canvas.width;
    const y = random() * canvas.height;
    const size = 0.4 + random() * 1.5;
    const alpha = (0.12 + random() * 0.55) * bright;
    const tint = random();
    const color =
      tint > 0.86 ? '188, 168, 255' : tint > 0.7 ? '255, 226, 188' : '235, 238, 255';
    ctx.fillStyle = `rgba(${color}, ${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    if (size > 1.35) {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, size * 5);
      glow.addColorStop(0, `rgba(${color}, ${alpha * 0.5})`);
      glow.addColorStop(1, `rgba(${color}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, size * 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return canvas;
}

/** The pointer's own faint nebula, baked at 256px and scaled up. */
function buildLens(): HTMLCanvasElement {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const half = size / 2;
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, 'rgba(190, 170, 255, 0.16)');
  gradient.addColorStop(0.4, 'rgba(150, 130, 240, 0.07)');
  gradient.addColorStop(1, 'rgba(150, 130, 240, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

/** The bead that travels the wires — baked once, drawn per segment. */
function buildBead(color: string): HTMLCanvasElement {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const half = size / 2;
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, rgba('#fff4dc', 0.95));
  gradient.addColorStop(0.35, rgba(color, 0.34));
  gradient.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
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
  const starsRef = useRef<Star[]>(stars);
  const constellationsRef = useRef<Constellation[]>(constellations);
  const pulseRef = useRef<string | null>(null);
  const handledRef = useRef(onPulseHandled);

  starsRef.current = stars;
  constellationsRef.current = constellations;
  handledRef.current = onPulseHandled;

  useEffect(() => {
    if (pulseId) pulseRef.current = pulseId;
  }, [pulseId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;

    let nebula = buildNebula(1, 1);
    let dust: DustLayer[] = [];
    let spriteCache = new Map<string, HTMLCanvasElement>();
    let flareCache = new Map<string, HTMLCanvasElement>();
    const lens = buildLens();
    const beadSprite = buildBead('#e6c088');

    const bursts: Burst[] = [];
    const meteors: Meteor[] = [];
    let meteorCooldown = 2.4;

    const pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, active: false };
    let scrollY = 0;
    let smoothScroll = 0;
    let raf = 0;
    let last = 0;
    let running = true;

    const handlePointer = (event: PointerEvent) => {
      pointer.tx = event.clientX / Math.max(1, window.innerWidth);
      pointer.ty = event.clientY / Math.max(1, window.innerHeight);
      pointer.active = true;
    };
    const handleLeave = () => {
      pointer.active = false;
      pointer.tx = 0.5;
      pointer.ty = 0.5;
    };
    const handleScroll = () => {
      scrollY = window.scrollY;
    };

    const resize = () => {
      const parent = canvas.parentElement;
      width = parent?.clientWidth ?? window.innerWidth;
      height = parent?.clientHeight ?? window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      nebula = buildNebula(width, height);
      // Extra width so parallax never exposes an edge.
      const overscan = Math.ceil(width * 0.08) + 40;
      const tall = Math.ceil(height * 0.08) + 40;
      dust = [
        { canvas: buildDust(width + overscan, height + tall, 90, 11, 0.55), depth: 0.22 },
        { canvas: buildDust(width + overscan, height + tall, 54, 29, 0.8), depth: 0.46 },
        { canvas: buildDust(width + overscan, height + tall, 26, 47, 1), depth: 0.78 },
      ];
      spriteCache = new Map();
      flareCache = new Map();
    };

    const spawnMeteor = () => {
      const fromLeft = Math.random() > 0.4;
      const startX = fromLeft ? Math.random() * width * 0.5 : width * (0.55 + Math.random() * 0.45);
      const startY = Math.random() * height * 0.42;
      const angle = fromLeft ? Math.PI * 0.22 : Math.PI * 0.78;
      const speed = 0.42 + Math.random() * 0.4;
      meteors.push({
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 1100 + Math.random() * 700,
        length: 90 + Math.random() * 120,
      });
    };

    const draw = (now: number) => {
      if (!running) return;
      raf = requestAnimationFrame(draw);
      const delta = last === 0 ? 16 : Math.min(64, now - last);
      last = now;
      const time = now / 1000;

      // --- damped parallax -------------------------------------------------
      const damp = reduceMotion ? 1 : 1 - Math.pow(0.0016, delta / 1000);
      pointer.x += (pointer.tx - pointer.x) * damp;
      pointer.y += (pointer.ty - pointer.y) * damp;
      smoothScroll += (scrollY - smoothScroll) * (reduceMotion ? 1 : 1 - Math.pow(0.002, delta / 1000));

      const shiftX = (pointer.x - 0.5) * 2;
      const shiftY = (pointer.y - 0.5) * 2;
      const scrollShift = Math.min(220, smoothScroll * 0.16);

      const list = starsRef.current;
      const rich = list.length <= RICH_BUDGET;

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(nebula, 0, 0, width, height);

      // --- dust layers -----------------------------------------------------
      const overscanX = (dust[0]?.canvas.width ?? width) - width;
      const overscanY = (dust[0]?.canvas.height ?? height) - height;
      for (const layer of dust) {
        const dx = -overscanX / 2 - shiftX * 26 * layer.depth;
        const dy = -overscanY / 2 - shiftY * 18 * layer.depth - scrollShift * layer.depth;
        ctx.drawImage(layer.canvas, dx, dy);
      }

      ctx.globalCompositeOperation = 'lighter';

      // --- constellation wires --------------------------------------------
      for (const constellation of constellationsRef.current) {
        const segments = constellation.segments;
        if (segments.length === 0) continue;

        ctx.lineWidth = 0.85;
        for (const segment of segments) {
          const ax = segment.from.x * width + shiftX * 10;
          const ay = segment.from.y * height + shiftY * 7 - scrollShift * 0.12;
          const bx = segment.to.x * width + shiftX * 10;
          const by = segment.to.y * height + shiftY * 7 - scrollShift * 0.12;
          const life = Math.min(segment.from.brightness, segment.to.brightness);
          const breath = reduceMotion ? 0.6 : 0.42 + Math.sin(time * 0.9 + ax * 0.01) * 0.16;
          ctx.strokeStyle = `rgba(230, 192, 136, ${0.1 + life * breath * 0.5})`;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }

        // A bead of light crossing the figure, one constellation at a time.
        if (rich && !reduceMotion) {
          const count = segments.length;
          for (let index = 0; index < count; index += 1) {
            const segment = segments[index];
            if (!segment) continue;
            const span = 2600;
            const t = ((time * 1000 + index * (span / Math.max(1, count))) % span) / span;
            if (t > 0.55) continue;
            const local = t / 0.55;
            const bx = segment.from.x + (segment.to.x - segment.from.x) * local;
            const by = segment.from.y + (segment.to.y - segment.from.y) * local;
            const px = bx * width + shiftX * 10;
            const py = by * height + shiftY * 7 - scrollShift * 0.12;
            ctx.drawImage(beadSprite, px - 17, py - 17, 34, 34);
          }
        }
      }

      // --- habit stars ------------------------------------------------------
      for (const star of list) {
        const parallax = 4 + star.brightness * 16;
        const x = star.x * width + shiftX * parallax;
        const y = star.y * height + shiftY * parallax * 0.7 - scrollShift * (0.06 + star.brightness * 0.14);

        const twinkle = reduceMotion ? 1 : 0.82 + Math.sin(time * (0.5 + star.phase * 0.02) + star.phase) * 0.18;
        const brightness = Math.max(0.06, star.brightness) * twinkle;
        const size = Math.max(10, (star.radius * 5.6 + 15) * (0.9 + brightness * 0.7));

        let sprite = spriteCache.get(star.color);
        if (!sprite) {
          sprite = buildSprite(star.color || '#f7f0e4');
          spriteCache.set(star.color, sprite);
        }

        ctx.globalAlpha = Math.min(1, 0.3 + brightness * 0.85);
        ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);

        if (rich && brightness > 0.5) {
          let flare = flareCache.get(star.color);
          if (!flare) {
            flare = buildFlare(star.color || '#f7f0e4');
            flareCache.set(star.color, flare);
          }
          const flareSize = size * (1.9 + brightness * 1.5);
          ctx.globalAlpha = 0.16 + brightness * 0.3;
          ctx.drawImage(flare, x - flareSize / 2, y - flareSize / 2, flareSize, flareSize);
        }

        if (star.checkedToday) {
          ctx.globalAlpha = 0.2 + brightness * 0.2;
          ctx.strokeStyle = 'rgba(255, 223, 172, 0.5)';
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.arc(x, y, size * 0.3, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (pulseRef.current && pulseRef.current === star.id) {
          bursts.push({ x, y, age: 0, color: star.color || '#f7f0e4' });
          pulseRef.current = null;
          handledRef.current?.();
        }
      }

      // --- bursts ----------------------------------------------------------
      for (let index = bursts.length - 1; index >= 0; index -= 1) {
        const burst = bursts[index];
        if (!burst) continue;
        burst.age += delta;
        const progress = burst.age / 1100;
        if (progress >= 1) {
          bursts.splice(index, 1);
          continue;
        }
        const ease = 1 - Math.pow(1 - progress, 3);
        const ring = 12 + ease * 150;
        ctx.globalAlpha = (1 - progress) * 0.7;
        ctx.strokeStyle = rgba('#ffe4b4', 0.9);
        ctx.lineWidth = 1.3 * (1 - progress) + 0.2;
        ctx.beginPath();
        ctx.arc(burst.x, burst.y, ring, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = (1 - progress) * 0.9;
        const glow = ctx.createRadialGradient(burst.x, burst.y, 0, burst.x, burst.y, ring * 0.6);
        glow.addColorStop(0, rgba(burst.color, 0.5));
        glow.addColorStop(1, rgba(burst.color, 0));
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(burst.x, burst.y, ring * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // --- meteors ---------------------------------------------------------
      if (!reduceMotion) {
        meteorCooldown -= delta / 1000;
        if (meteorCooldown <= 0 && meteors.length < 2) {
          spawnMeteor();
          meteorCooldown = 6 + Math.random() * 9;
        }

        for (let index = meteors.length - 1; index >= 0; index -= 1) {
          const meteor = meteors[index];
          if (!meteor) continue;
          meteor.life += delta;
          meteor.x += meteor.vx * delta;
          meteor.y += meteor.vy * delta;
          if (meteor.life > meteor.maxLife) {
            meteors.splice(index, 1);
            continue;
          }
          const fade = 1 - meteor.life / meteor.maxLife;
          const tailX = meteor.x - meteor.vx * meteor.length;
          const tailY = meteor.y - meteor.vy * meteor.length;
          const trail = ctx.createLinearGradient(meteor.x, meteor.y, tailX, tailY);
          trail.addColorStop(0, `rgba(255, 246, 226, ${0.85 * fade})`);
          trail.addColorStop(0.4, `rgba(230, 192, 136, ${0.3 * fade})`);
          trail.addColorStop(1, 'rgba(230, 192, 136, 0)');
          ctx.globalAlpha = 1;
          ctx.strokeStyle = trail;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(meteor.x, meteor.y);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();
        }
      }

      // --- pointer lens ----------------------------------------------------
      if (pointer.active && !reduceMotion) {
        const lensSize = Math.max(width, height) * 0.5;
        ctx.globalAlpha = 0.85;
        ctx.drawImage(
          lens,
          pointer.tx * width - lensSize / 2,
          pointer.ty * height - lensSize / 2,
          lensSize,
          lensSize,
        );
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', handlePointer, { passive: true });
    window.addEventListener('pointerleave', handleLeave, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver === 'function' && canvas.parentElement) {
      observer = new ResizeObserver(resize);
      observer.observe(canvas.parentElement);
    }

    raf = requestAnimationFrame(draw);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointer);
      window.removeEventListener('pointerleave', handleLeave);
      window.removeEventListener('scroll', handleScroll);
      observer?.disconnect();
      spriteCache.clear();
      flareCache.clear();
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className={className} />;
}
