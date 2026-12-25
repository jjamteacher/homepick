import { SCORE_AXES, type AxisScores } from "../types";

export interface RadarSeries {
  label: string;
  scores: AxisScores;
  stroke: string;
  fill: string;
}

interface RadarChartProps {
  series: RadarSeries[];
  size?: number;
}

export default function RadarChart({ series, size = 240 }: RadarChartProps) {
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.34;
  const levels = [1, 2, 3, 4, 5];

  function pointAt(axisIndex: number, value: number): [number, number] {
    const angle = -Math.PI / 2 + (axisIndex * 2 * Math.PI) / SCORE_AXES.length;
    const r = (Math.max(0, Math.min(5, value)) / 5) * radius;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  }

  return (
    <div className="flex flex-col items-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="overflow-visible select-none"
      >
        {/* Concentric pentagon grid */}
        {levels.map((lv) => {
          const pts = SCORE_AXES.map((_, idx) => pointAt(idx, lv).join(",")).join(" ");
          return (
            <polygon
              key={lv}
              points={pts}
              fill={lv % 2 === 0 ? "#f8fafc" : "none"}
              stroke="#e2e8f0"
              strokeWidth={lv === 5 ? 1.5 : 1}
            />
          );
        })}

        {/* Axis lines & labels */}
        {SCORE_AXES.map((axis, idx) => {
          const [x2, y2] = pointAt(idx, 5);
          const [lx, ly] = pointAt(idx, 6.15);
          return (
            <g key={axis.key}>
              <line
                x1={cx}
                y1={cy}
                x2={x2}
                y2={y2}
                stroke="#e2e8f0"
                strokeWidth={1}
              />
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="middle"
                className="fill-slate-600 text-[11px] font-bold"
              >
                {axis.short}
              </text>
            </g>
          );
        })}

        {/* Data polygons */}
        {series.map((s, sIdx) => {
          const pts = SCORE_AXES.map((a, idx) =>
            pointAt(idx, s.scores[a.key] || 0).join(",")
          ).join(" ");
          return (
            <g key={`${s.label}-${sIdx}`}>
              <polygon
                points={pts}
                fill={s.fill}
                stroke={s.stroke}
                strokeWidth={2}
                strokeLinejoin="round"
              />
              {SCORE_AXES.map((a, idx) => {
                const [px, py] = pointAt(idx, s.scores[a.key] || 0);
                return (
                  <circle
                    key={a.key}
                    cx={px}
                    cy={py}
                    r={3.2}
                    fill="#ffffff"
                    stroke={s.stroke}
                    strokeWidth={2}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>

      {series.length > 1 && (
        <div className="mt-2 flex flex-wrap justify-center gap-3 text-xs">
          {series.map((s, idx) => (
            <div key={idx} className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
              <span
                className="w-2.5 h-2.5 rounded-full inline-block"
                style={{ backgroundColor: s.stroke }}
              />
              <span className="truncate max-w-[130px]">{s.label}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
