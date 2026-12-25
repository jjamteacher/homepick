import { useMemo, useState } from "react";
import { Scale, SlidersHorizontal, Trophy, Printer } from "lucide-react";
import {
  SCORE_AXES,
  STATUS_META,
  type HomePickComplex,
  type HomePickSettings,
  type ScoreAxis,
} from "../types";
import {
  formatMan,
  getAverageAxisScores,
  getGapMan,
  getJeonseRatio,
  getTotalScore25,
  getWeightedScore100,
} from "../lib/format";
import RadarChart from "./RadarChart";

interface CompareViewProps {
  items: HomePickComplex[];
  settings: HomePickSettings;
  onUpdateSettings: (next: HomePickSettings) => void;
  onOpenComplex: (item: HomePickComplex) => void;
}

const SERIES_COLORS = [
  { stroke: "#4f46e5", fill: "rgba(79, 70, 229, 0.18)", badge: "bg-indigo-100 text-indigo-800" },
  { stroke: "#0d9488", fill: "rgba(13, 148, 136, 0.18)", badge: "bg-teal-100 text-teal-800" },
  { stroke: "#e11d48", fill: "rgba(225, 29, 72, 0.15)", badge: "bg-rose-100 text-rose-800" },
];

export default function CompareView({
  items,
  settings,
  onUpdateSettings,
  onOpenComplex,
}: CompareViewProps) {
  const ranked = useMemo(
    () =>
      [...items].sort(
        (a, b) =>
          getWeightedScore100(b, settings.weights) -
          getWeightedScore100(a, settings.weights)
      ),
    [items, settings.weights]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    ranked.slice(0, 3).map((x) => x.id)
  );

  const activeSelected = useMemo(() => {
    const valid = selectedIds
      .map((id) => items.find((i) => i.id === id))
      .filter((x): x is HomePickComplex => Boolean(x));
    return valid.length > 0 ? valid : ranked.slice(0, Math.min(2, ranked.length));
  }, [selectedIds, items, ranked]);

  function togglePick(id: string) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  }

  function updateWeight(axis: ScoreAxis, value: number) {
    onUpdateSettings({
      ...settings,
      weights: { ...settings.weights, [axis]: value },
    });
  }

  const totalWeight = SCORE_AXES.reduce((s, a) => s + settings.weights[a.key], 0);

  if (items.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
        비교할 단지가 아직 없습니다. 먼저 관심 단지를 등록해 보세요!
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Complex Selector for VS Comparison */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                단지 나란히 비교 (최대 3곳)
              </h2>
              <p className="text-[11px] text-slate-500">
                비교하고 싶은 단지를 터치해 선택하세요
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-xl cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> 인쇄/PDF
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ranked.map((it) => {
            const idx = activeSelected.findIndex((s) => s.id === it.id);
            const picked = idx !== -1;
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => togglePick(it.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                  picked
                    ? `${SERIES_COLORS[idx].badge} border-current`
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {picked ? `#${idx + 1} ` : "+ "}
                {it.complexName}
              </button>
            );
          })}
        </div>

        {/* Radar Chart + Summary Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 items-center">
          <div className="bg-slate-50/70 border border-slate-100 rounded-2xl p-4 flex justify-center">
            <RadarChart
              size={250}
              series={activeSelected.map((it, idx) => ({
                label: it.complexName,
                scores: getAverageAxisScores(it),
                stroke: SERIES_COLORS[idx].stroke,
                fill: SERIES_COLORS[idx].fill,
              }))}
            />
          </div>

          {/* Weight Sliders */}
          <div className="bg-slate-50/70 border border-slate-100 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-600" />
                우리 부부 평가 가중치
              </div>
              <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                합계 {totalWeight}
              </span>
            </div>
            {SCORE_AXES.map((axis) => {
              const val = settings.weights[axis.key];
              const pct = totalWeight > 0 ? Math.round((val / totalWeight) * 100) : 0;
              return (
                <div key={axis.key} className="space-y-0.5">
                  <div className="flex justify-between text-[11px] font-semibold text-slate-600 tabular-nums">
                    <span>{axis.label}</span>
                    <span className="text-indigo-700">{pct}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    step={5}
                    value={val}
                    onChange={(e) => updateWeight(axis.key, Number(e.target.value))}
                    className="w-full accent-indigo-600 h-1.5"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Side-by-side VS Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-xs tabular-nums">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-left">
                <th className="py-2.5 px-3 font-bold text-slate-500 w-24">비교 항목</th>
                {activeSelected.map((it, idx) => (
                  <th key={it.id} className="py-2.5 px-3 font-extrabold text-slate-900">
                    <button
                      type="button"
                      onClick={() => onOpenComplex(it)}
                      className="text-left hover:text-indigo-600 cursor-pointer"
                    >
                      <span
                        className={`inline-block text-[10px] px-1.5 py-0.5 rounded mr-1 ${SERIES_COLORS[idx].badge}`}
                      >
                        #{idx + 1}
                      </span>
                      {it.complexName}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-2 px-3 text-slate-500 font-semibold">가중치 종합</td>
                {activeSelected.map((it) => (
                  <td key={it.id} className="py-2 px-3 font-extrabold text-indigo-700">
                    {getWeightedScore100(it, settings.weights)}점 / 100
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-3 text-slate-500 font-semibold">매매가</td>
                {activeSelected.map((it) => (
                  <td key={it.id} className="py-2 px-3 font-bold text-slate-900">
                    {formatMan(it.askingPriceMan)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-3 text-slate-500 font-semibold">전세 / 갭</td>
                {activeSelected.map((it) => (
                  <td key={it.id} className="py-2 px-3 text-slate-700">
                    {formatMan(it.jeonsePriceMan)} (
                    {getJeonseRatio(it.askingPriceMan, it.jeonsePriceMan)}%) · 갭{" "}
                    <strong>{formatMan(getGapMan(it.askingPriceMan, it.jeonsePriceMan))}</strong>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-3 text-slate-500 font-semibold">예산 판정</td>
                {activeSelected.map((it) => {
                  const fitsStress = it.askingPriceMan <= settings.budget.stressBudgetMan;
                  const fitsBase = it.askingPriceMan <= settings.budget.baseBudgetMan;
                  return (
                    <td key={it.id} className="py-2 px-3 font-semibold">
                      {fitsStress ? (
                        <span className="text-emerald-700">보수안 여유</span>
                      ) : fitsBase ? (
                        <span className="text-indigo-700">기본안 가능</span>
                      ) : (
                        <span className="text-rose-600">
                          {formatMan(it.askingPriceMan - settings.budget.baseBudgetMan)} 부족
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
              <tr>
                <td className="py-2 px-3 text-slate-500 font-semibold">스펙</td>
                {activeSelected.map((it) => (
                  <td key={it.id} className="py-2 px-3 text-slate-600">
                    {it.specs.areaPyeong} · {it.specs.households || "-"} ·{" "}
                    {it.specs.builtYear || "-"}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-3 text-slate-500 font-semibold">주차 / 용적률</td>
                {activeSelected.map((it) => (
                  <td key={it.id} className="py-2 px-3 text-slate-600">
                    주차 {it.specs.parkingPerUnit || "-"} · 용적률 {it.specs.far || "-"}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-3 text-slate-500 font-semibold">배정초 / 출퇴근</td>
                {activeSelected.map((it) => (
                  <td key={it.id} className="py-2 px-3 text-slate-600 space-y-0.5">
                    <div>{it.specs.schoolName || "-"}</div>
                    <div className="text-[11px] text-slate-400">
                      창준: {it.specs.commuteChangjun || "-"} / 윤서:{" "}
                      {it.specs.commuteYunseo || "-"}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 px-3 text-slate-500 font-semibold">부부 한줄평</td>
                {activeSelected.map((it) => (
                  <td key={it.id} className="py-2 px-3 text-[11px] text-slate-600 space-y-1">
                    {it.reviews.changjun.oneLiner && (
                      <div>
                        <strong className="text-indigo-700">창준:</strong>{" "}
                        {it.reviews.changjun.oneLiner}
                      </div>
                    )}
                    {it.reviews.yunseo.oneLiner && (
                      <div>
                        <strong className="text-rose-600">윤서:</strong>{" "}
                        {it.reviews.yunseo.oneLiner}
                      </div>
                    )}
                    {!it.reviews.changjun.oneLiner && !it.reviews.yunseo.oneLiner && "-"}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Overall Weighted Ranking */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
          <Trophy className="w-4 h-4 text-amber-500" />
          가중치 기반 전체 순위
        </h3>
        <div className="divide-y divide-slate-100">
          {ranked.map((it, i) => {
            const wScore = getWeightedScore100(it, settings.weights);
            const avg25 = getTotalScore25(getAverageAxisScores(it));
            return (
              <button
                key={it.id}
                type="button"
                onClick={() => onOpenComplex(it)}
                className="w-full py-2.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 rounded-xl px-2 transition cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0 ${
                      i === 0
                        ? "bg-amber-100 text-amber-800"
                        : i === 1
                        ? "bg-slate-200 text-slate-700"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                      {it.complexName}
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full ${STATUS_META[it.status].badge}`}
                      >
                        {STATUS_META[it.status].label}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {it.region} · 매매 {formatMan(it.askingPriceMan)} · 평균 {avg25}/25
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-sm font-extrabold text-indigo-700">
                    {wScore}점
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
