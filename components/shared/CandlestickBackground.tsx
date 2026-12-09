"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

type Candle = { o: number; c: number; h: number; l: number };

function generateCandles(count: number): Candle[] {
  let seed = 11;
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const candles: Candle[] = [];
  let v = 100;
  for (let i = 0; i < count; i++) {
    const o = v;
    const cl = o + (rnd() - 0.44) * 16;
    candles.push({
      o,
      c: cl,
      h: Math.max(o, cl) + rnd() * 7,
      l: Math.min(o, cl) - rnd() * 7,
    });
    v = cl;
  }
  return candles;
}

const CANDLES = generateCandles(70);
const MIN_PRICE = Math.min(...CANDLES.map((k) => k.l));
const MAX_PRICE = Math.max(...CANDLES.map((k) => k.h));

export default function CandlestickBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const N = CANDLES.length;
    let W = window.innerWidth;
    let H = window.innerHeight;
    let dpr = Math.min(2, window.devicePixelRatio || 1);
    let prog = 0;
    let rafId = 0;

    const Y = (p: number) => H * 0.2 + (1 - (p - MIN_PRICE) / (MAX_PRICE - MIN_PRICE)) * H * 0.6;

    const paint = () => {
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = "#dfe8f6";
      ctx.lineWidth = 1;
      for (let g = 1; g < 6; g++) {
        ctx.beginPath();
        ctx.moveTo(0, (H * g) / 6);
        ctx.lineTo(W, (H * g) / 6);
        ctx.stroke();
      }

      const n = Math.max(1, Math.min(N, Math.round(prog * N)));
      const bw = W / N;
      let last = CANDLES[0];

      for (let i = 0; i < n; i++) {
        const k = CANDLES[i];
        const x = i * bw + bw / 2;
        const up = k.c >= k.o;
        const col = up ? "rgba(14,169,104,.32)" : "rgba(229,56,74,.32)";
        last = k;
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(x, Y(k.h));
        ctx.lineTo(x, Y(k.l));
        ctx.stroke();
        ctx.fillRect(
          x - bw * 0.3,
          Math.min(Y(k.o), Y(k.c)),
          bw * 0.6,
          Math.max(2, Math.abs(Y(k.o) - Y(k.c))),
        );
      }

      const lx = (n - 1) * bw + bw / 2;
      const ly = Y(last.c);

      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "rgba(19,26,56,.35)";
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, H);
      ctx.moveTo(0, ly);
      ctx.lineTo(W, ly);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#131a38";
      ctx.beginPath();
      ctx.arc(lx, ly, 4, 0, Math.PI * 2);
      ctx.fill();
    };

    const size = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paint();
    };

    const updateProgress = () => {
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      prog = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(paint);
    };

    size();
    updateProgress();

    const resizeObserver = new ResizeObserver(() => {
      updateProgress();
    });
    resizeObserver.observe(document.body);

    window.addEventListener("resize", size);
    window.addEventListener("scroll", updateProgress, { passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      window.removeEventListener("resize", size);
      window.removeEventListener("scroll", updateProgress);
    };
  }, [pathname]);

  return (
    <canvas
      ref={canvasRef}
      id="bg"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
