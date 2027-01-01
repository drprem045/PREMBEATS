import React, { useEffect, useRef } from 'react';
import { VisualizerStyle } from '../types';

interface VisualizerCanvasProps {
  analyserRef: React.MutableRefObject<AnalyserNode | null>;
  isPlaying: boolean;
  styleMode: VisualizerStyle;
  accentColor: string;
  secondaryColor: string;
  tertiaryColor: string;
  className?: string;
}

export const VisualizerCanvas: React.FC<VisualizerCanvasProps> = ({
  analyserRef,
  isPlaying,
  styleMode,
  accentColor,
  secondaryColor,
  tertiaryColor,
  className = 'w-full h-[360px]',
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    const bufferLen = 128;
    const dataArray = new Uint8Array(bufferLen);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const render = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      ctx.clearRect(0, 0, w, h);

      const analyser = analyserRef.current;
      let hasSignal = false;
      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(dataArray);
        for (let i = 0; i < 32; i++) {
          if (dataArray[i] > 4) {
            hasSignal = true;
            break;
          }
        }
      }

      if (!hasSignal) {
        phase += isPlaying ? 0.045 : 0.012;
        for (let i = 0; i < bufferLen; i++) {
          const base = isPlaying ? 0.42 : 0.14;
          const wave =
            Math.sin(phase * 1.4 + i * 0.24) * 0.35 +
            Math.cos(phase * 0.9 - i * 0.14) * 0.25 +
            base;
          dataArray[i] = Math.max(8, Math.min(230, Math.round(Math.abs(wave) * (isPlaying ? 175 : 70))));
        }
      }

      const grad = ctx.createLinearGradient(0, h, w, 0);
      grad.addColorStop(0, accentColor);
      grad.addColorStop(0.5, secondaryColor);
      grad.addColorStop(1, tertiaryColor);

      if (styleMode === 'bars') {
        const count = 48;
        const gap = 6;
        const barW = Math.max(3, (w - gap * (count - 1)) / count);
        ctx.fillStyle = grad;
        for (let i = 0; i < count; i++) {
          const val = dataArray[Math.floor((i / count) * 90)] / 255;
          const barH = Math.max(8, val * (h * 0.78));
          const x = i * (barW + gap);
          const y = (h - barH) / 2;
          ctx.beginPath();
          ctx.roundRect(x, y, barW, barH, barW / 2);
          ctx.fill();
        }
      } else if (styleMode === 'wave') {
        ctx.lineWidth = 3;
        ctx.strokeStyle = grad;
        ctx.beginPath();
        const slice = w / (bufferLen - 1);
        for (let i = 0; i < bufferLen; i++) {
          const v = dataArray[i] / 255;
          const y = h / 2 + Math.sin(i * 0.22 + phase) * v * (h * 0.34);
          if (i === 0) ctx.moveTo(0, y);
          else ctx.lineTo(i * slice, y);
        }
        ctx.stroke();

        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        for (let i = 0; i < bufferLen; i++) {
          const v = dataArray[i] / 255;
          const y = h / 2 - Math.sin(i * 0.22 + phase) * v * (h * 0.28);
          if (i === 0) ctx.moveTo(0, y);
          else ctx.lineTo(i * slice, y);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (styleMode === 'radial') {
        const cx = w / 2;
        const cy = h / 2;
        const radius = Math.min(w, h) * 0.22;
        const count = 64;
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2;
          const val = dataArray[i % 80] / 255;
          const len = 10 + val * Math.min(w, h) * 0.22;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
          ctx.lineTo(cx + Math.cos(angle) * (radius + len), cy + Math.sin(angle) * (radius + len));
          ctx.stroke();
        }
      } else {
        // Aurora ribbon
        [0, 1, 2].forEach((layer) => {
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (let x = 0; x <= w; x += 12) {
            const idx = Math.floor((x / w) * 80);
            const v = dataArray[idx] / 255;
            const y =
              h * 0.56 +
              Math.sin(x * 0.008 + phase + layer * 1.4) * (40 + v * 90) -
              layer * 28;
            ctx.lineTo(x, y);
          }
          ctx.lineTo(w, h);
          ctx.closePath();
          const lg = ctx.createLinearGradient(0, 0, w, h);
          lg.addColorStop(0, `${accentColor}${layer === 0 ? '55' : '30'}`);
          lg.addColorStop(0.5, `${secondaryColor}${layer === 1 ? '55' : '2a'}`);
          lg.addColorStop(1, `${tertiaryColor}22`);
          ctx.fillStyle = lg;
          ctx.fill();
        });
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [analyserRef, isPlaying, styleMode, accentColor, secondaryColor, tertiaryColor]);

  return <canvas ref={canvasRef} className={className} />;
};
