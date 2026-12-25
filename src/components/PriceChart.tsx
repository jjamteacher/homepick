import type { PricePoint } from "../types";
import { formatEokCompact } from "../lib/format";

interface PriceChartProps {
  history: PricePoint[];
}

export default function PriceChart({ history }: PriceChartProps) {
  if (history.length < 2) {
    return (
      <div className="text-xs text-slate-400 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-4 text-center">
        시세 기록이 2건 이상 쌓이면 매매·전세 추이 그래프가 표시됩니다.
      </div>
    );
  }

  const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date));
  const width = 420;
  const height = 160;
  const padX = 44;
  const padY = 22;

  const allVals = sorted.flatMap((p) =>
    [p.askingPriceMan, p.jeonsePriceMan].filter((v) => v > 0)
  );
  const minVal = Math.min(...allVals) * 0.94;
  const maxVal = Math.max(...allVals) * 1.04;
  const range = Math.max(1000, maxVal - minVal);

  const xAt = (idx: number) =>
    padX + (idx / (sorted.length - 1)) * (width - padX * 2);
  const yAt = (val: number) =>
    height - padY - ((val - minVal) / range) * (height - padY * 2);

  const askPoints = sorted.map((p, i) => `${xAt(i)},${yAt(p.askingPriceMan)}`).join(" ");
  const jeonsePoints = sorted
    .filter((p) => p.jeonsePriceMan > 0)
    .map((p) => {
      const idx = sorted.indexOf(p);
      return `${xAt(idx)},${yAt(p.jeonsePriceMan)}`;
    })
    .join(" ");

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-3">
      <div className="flex items-center justify-between text-[11px] mb-1.5">
        <span className="font-bold text-slate-700">시세 변동 추이</span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 text-indigo-600 font-semibold">
            <span className="w-2 h-2 rounded-full bg-indigo-500" /> 매매가
          </span>
          <span className="inline-flex items-center gap-1 text-teal-600 font-semibold">
            <span className="w-2 h-2 rounded-full bg-teal-500" /> 전세가
          </span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36 overflow-visible">
        {[0, 0.5, 1].map((t) => {
          const val = minVal + range * t;
          const y = yAt(val);
          return (
            <g key={t}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX + 10}
                y2={y}
                stroke="#f1f5f9"
                strokeWidth={1}
              />
              <text
                x={padX - 6}
                y={y}
                textAnchor="end"
                dominantBaseline="middle"
                className="fill-slate-400 text-[9px] tabular-nums"
              >
                {formatEokCompact(val)}
              </text>
            </g>
          );
        })}

        {jeonsePoints && (
          <polyline
            fill="none"
            stroke="#14b8a6"
            strokeWidth={2}
            strokeDasharray="4 3"
            points={jeonsePoints}
          />
        )}
        <polyline
          fill="none"
          stroke="#4f46e5"
          strokeWidth={2.5}
          strokeLinejoin="round"
          points={askPoints}
        />

        {sorted.map((p, i) => (
          <g key={p.id}>
            <circle cx={xAt(i)} cy={yAt(p.askingPriceMan)} r={3.5} fill="#4f46e5" />
            {p.jeonsePriceMan > 0 && (
              <circle cx={xAt(i)} cy={yAt(p.jeonsePriceMan)} r={3} fill="#14b8a6" />
            )}
            <text
              x={xAt(i)}
              y={height - 4}
              textAnchor="middle"
              className="fill-slate-400 text-[9px] tabular-nums"
            >
              {p.date.slice(2, 7)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
