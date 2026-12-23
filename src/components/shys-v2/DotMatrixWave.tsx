import React, { useEffect, useRef } from 'react';

interface DotMatrixWaveProps {
  className?: string;
  dotColor?: string;
  height?: number;
}

/**
 * UI 2ver 底部點陣波浪背景（輕量 Canvas + ResizeObserver + reduced-motion 支援）
 */
export const DotMatrixWave: React.FC<DotMatrixWaveProps> = ({
  className = '',
  dotColor = 'rgba(0, 0, 0, 0.22)',
  height = 220,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = canvas.parentElement?.clientWidth || 1280;
    let rafId: number | null = null;
    let phase = 0;
    let isVisible = true;
    let lastDraw = 0;

    const resize = () => {
      const parentW = canvas.parentElement?.clientWidth || 1280;
      width = Math.max(320, parentW);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now = 0) => {
      if (!isVisible) {
        rafId = null;
        return;
      }
      if (now - lastDraw >= 32 || lastDraw === 0) {
        lastDraw = now;
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = dotColor;

        const cols = Math.floor(width / 26);
        const rows = 8;
        ctx.beginPath();
        for (let r = 0; r < rows; r++) {
          const depth = r / rows;
          const baseY = height * (0.42 + depth * 0.56);
          const size = 1.8 + depth * 2.2;
          for (let c = 0; c <= cols; c++) {
            const x = (c / cols) * width;
            const wave =
              Math.sin(c * 0.14 + phase + r * 0.3) * 18 +
              Math.cos(c * 0.07 - phase * 0.7 + r * 0.2) * 14;
            const y = baseY + wave * (1 - depth * 0.25);
            if (y >= 0 && y <= height) {
              ctx.rect(x, y, size, size);
            }
          }
        }
        ctx.fill();
        phase += 0.032;
      }

      if (!prefersReduced) {
        rafId = requestAnimationFrame(draw);
      }
    };

    resize();
    draw();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            isVisible = entries.some((e) => e.isIntersecting);
            if (isVisible && rafId === null && !prefersReduced) {
              rafId = requestAnimationFrame(draw);
            }
          })
        : null;
    if (io) io.observe(canvas);

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro?.disconnect();
      io?.disconnect();
    };
  }, [dotColor, height]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`block w-full pointer-events-none select-none ${className}`}
    />
  );
};
