import React, { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../services/audioEngine';
import { useI18n } from '../i18n';

interface DynamicMeterProps {
  isPlaying: boolean;
  compact?: boolean;
}

export const DynamicMeter: React.FC<DynamicMeterProps> = ({ isPlaying, compact = false }) => {
  const { t } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dbText, setDbText] = useState<string>('-∞ dB');

  useEffect(() => {
    let rafId = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const meter = audioEngine.getMeterData();
      const { width, height } = canvas;

      ctx.clearRect(0, 0, width, height);

      // Background
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.fillRect(0, 0, width, height);

      const barCount = compact ? 16 : 24;
      const gap = 3;
      const barWidth = (width - gap * (barCount - 1)) / barCount;
      const step = Math.max(1, Math.floor(meter.bins.length / barCount));

      for (let i = 0; i < barCount; i++) {
        const val = isPlaying ? meter.bins[i * step] / 255 : 0.04;
        const barHeight = Math.max(3, val * (height - 4));
        const x = i * (barWidth + gap);
        const y = height - barHeight;

        const grad = ctx.createLinearGradient(0, height, 0, 0);
        grad.addColorStop(0, '#38bdf8');
        grad.addColorStop(0.65, '#818cf8');
        grad.addColorStop(1, '#f472b6');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, 2);
        ctx.fill();
      }

      if (isPlaying && meter.db > -59) {
        setDbText(`${meter.db.toFixed(1)} dB`);
      } else {
        setDbText('-∞ dB');
      }

      if (isPlaying) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, compact]);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        background: 'var(--bg-primary)',
        padding: '6px 10px',
        borderRadius: '10px',
        border: '1px solid var(--border-subtle)',
      }}
      title={t.meterTitle}
    >
      <canvas
        ref={canvasRef}
        width={compact ? 110 : 168}
        height={compact ? 30 : 38}
        style={{ display: 'block', borderRadius: '6px' }}
      />
      <span
        style={{
          fontSize: '0.88rem',
          fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
          minWidth: '64px',
          textAlign: 'right',
          color: isPlaying ? 'var(--accent)' : 'var(--text-muted)',
        }}
      >
        {dbText}
      </span>
    </div>
  );
};
