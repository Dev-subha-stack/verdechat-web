import { useEffect, useRef } from 'react';

interface ParticleSpec {
  xFraction: number;
  startYOffset: number;
  speed: number;
  size: number;
  driftAmplitude: number;
  driftPhase: number;
  rotationSpeed: number;
  color: string;
}

interface EffectParticlesOverlayProps {
  effectType: string | null;
  triggerKey: number;
  onFinished: () => void;
}

function getPalette(effectType: string): string[] {
  if (effectType === 'HEARTS') {
    return ['#E91E63', '#FF4081', '#F44336', '#FF80AB'];
  }
  if (effectType === 'SPARKLES') {
    return ['#FFD54F', '#FFCA28', '#00E5FF', '#FFFFFF'];
  }
  return ['#00A884', '#FFC107', '#E91E63', '#2196F3', '#9C27B0', '#FF5722'];
}

export function EffectParticlesOverlay({
  effectType,
  triggerKey,
  onFinished,
}: EffectParticlesOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!effectType || triggerKey === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = getPalette(effectType);
    const particles: ParticleSpec[] = Array.from({ length: 42 }, (_, i) => ({
      xFraction: 0.05 + Math.random() * 0.9,
      startYOffset: Math.random() * 0.35,
      speed: 0.85 + Math.random() * 0.7,
      size: 7 + Math.random() * 9,
      driftAmplitude: 18 + Math.random() * 30,
      driftPhase: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 360,
      color: palette[i % palette.length],
    }));

    const duration = 2200;
    const start = performance.now();
    let rafId = 0;

    const render = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      if (canvas.width !== Math.floor(rect.width) || canvas.height !== Math.floor(rect.height)) {
        canvas.width = Math.max(1, Math.floor(rect.width));
        canvas.height = Math.max(1, Math.floor(rect.height));
      }
      const w = canvas.width;
      const h = canvas.height;
      const progress = Math.min(1, (now - start) / duration);
      ctx.clearRect(0, 0, w, h);

      const alpha = progress > 0.75 ? Math.max(0, 1 - (progress - 0.75) / 0.25) : 1;

      for (const p of particles) {
        const y = (-p.startYOffset + progress * p.speed * 1.35) * h;
        const x = p.xFraction * w + Math.sin(progress * Math.PI * 3 + p.driftPhase) * p.driftAmplitude;
        const rot = ((progress * p.rotationSpeed) * Math.PI) / 180;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;

        if (effectType === 'HEARTS') {
          const s = p.size * 0.75;
          ctx.beginPath();
          ctx.moveTo(0, s * 0.3);
          ctx.bezierCurveTo(s, -s * 0.6, s * 1.2, s * 0.6, 0, s * 1.25);
          ctx.bezierCurveTo(-s * 1.2, s * 0.6, -s, -s * 0.6, 0, s * 0.3);
          ctx.fill();
        } else if (effectType === 'SPARKLES') {
          const s = p.size * 0.9;
          ctx.beginPath();
          for (let k = 0; k < 4; k += 1) {
            const ang = (k * Math.PI) / 2;
            ctx.lineTo(Math.cos(ang) * s, Math.sin(ang) * s);
            ctx.lineTo(Math.cos(ang + Math.PI / 4) * s * 0.32, Math.sin(ang + Math.PI / 4) * s * 0.32);
          }
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        }

        ctx.restore();
      }

      if (progress < 1) {
        rafId = requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, w, h);
        onFinished();
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [effectType, triggerKey, onFinished]);

  if (!effectType || triggerKey === 0) return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-30 h-full w-full"
      aria-hidden="true"
    />
  );
}
