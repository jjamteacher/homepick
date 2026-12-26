import { useState } from "react";
import {
  Calculator,
  CheckCircle2,
  AlertTriangle,
  Home,
  KeyRound,
  Calendar,
} from "lucide-react";
import type { BudgetScenario, HomePickComplex, HomePickSettings } from "../types";
import { simulatePurchase } from "../lib/finance";
import {
  formatEokCompact,
  formatMan,
  getJeonseRatio,
  getStepBudgetMan,
  getStepEquityMan,
} from "../lib/format";

interface CalculatorViewProps {
  items: HomePickComplex[];
  settings: HomePickSettings;
  onUpdateSettings: (next: HomePickSettings) => void;
}

export default function CalculatorView({
  items,
  settings,
  onUpdateSettings,
}: CalculatorViewProps) {
  const [selectedId, setSelectedId] = useState<string>(items[0]?.id || "custom");
  const [customPriceMan, setCustomPriceMan] = useState<number>(
    items[0]?.askingPriceMan || 130000
  );
  const [customJeonseMan, setCustomJeonseMan] = useState<number>(
    items[0]?.jeonsePriceMan || 70000
  );
  const [mode, setMode] = useState<"live" | "gap">("live");
  const [includeInterior, setIncludeInterior] = useState<boolean>(true);
  const [simYear, setSimYear] = useState<number>(settings.budget.targetYear || 2029);
  const scenario: BudgetScenario = settings.budgetScenario || "base";

  const selectedYearStep = settings.yearlyBudgets.find((y) => y.year === simYear);
  const syncedEquityForYear = selectedYearStep
    ? getStepEquityMan(selectedYearStep, scenario)
    : undefined;
  const effectiveBudget =
    syncedEquityForYear != null
      ? { ...settings.budget, cashAvailableMan: syncedEquityForYear }
      : settings.budget;

  const selectedComplex = items.find((i) => i.id === selectedId);
  const priceMan = selectedComplex ? selectedComplex.askingPriceMan : customPriceMan;
  const jeonseMan = selectedComplex ? selectedComplex.jeonsePriceMan : customJeonseMan;

  const sim = simulatePurchase(
    priceMan,
    jeonseMan,
    effectiveBudget,
    settings.loan,
    mode,
    includeInterior
  );

  function handleSelectComplex(id: string) {
    setSelectedId(id);
    const found = items.find((i) => i.id === id);
    if (found) {
      setCustomPriceMan(found.askingPriceMan);
      setCustomJeonseMan(found.jeonsePriceMan);
    }
  }

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Calculator className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                실전 매수 자금 시뮬레이터
              </h2>
              <p className="text-[11px] text-slate-500">
                취득세·중개보수·인테리어·주담대 월 상환액까지 한 번에 계산
              </p>
            </div>
          </div>

          <div className="inline-flex bg-slate-100 rounded-xl p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setMode("live")}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer transition ${
                mode === "live"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-500"
              }`}
            >
              <Home className="w-3.5 h-3.5" /> 실거주 매수
            </button>
            <button
              type="button"
              onClick={() => setMode("gap")}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer transition ${
                mode === "gap"
                  ? "bg-white text-teal-700 shadow-xs"
                  : "text-slate-500"
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" /> 전세 승계(갭)
            </button>
          </div>
        </div>

        {/* Synced Target Year Selector from couple-wealth simulation */}
        <div className="bg-indigo-50/60 border border-indigo-100 rounded-xl p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-extrabold text-indigo-950 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-indigo-600" />
              매수 시점 선택 (내집마련 시뮬레이션 가용 자기자본 자동 매칭)
            </span>
            <div className="inline-flex bg-white border border-indigo-200 rounded-lg p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...settings, budgetScenario: "base" })
                }
                className={`px-2 py-0.5 rounded-md cursor-pointer ${
                  scenario === "base"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600"
                }`}
              >
                기본안 100%
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...settings, budgetScenario: "stress" })
                }
                className={`px-2 py-0.5 rounded-md cursor-pointer ${
                  scenario === "stress"
                    ? "bg-amber-600 text-white"
                    : "text-slate-600"
                }`}
              >
                보수안 75%
              </button>
            </div>
          </div>
          <div className="grid grid-cols-5 gap-1.5 tabular-nums">
            {settings.yearlyBudgets.map((yb) => {
              const eq = getStepEquityMan(yb, scenario);
              const maxP = getStepBudgetMan(yb, scenario);
              const active = simYear === yb.year;
              return (
                <button
                  key={yb.year}
                  type="button"
                  onClick={() => {
                    setSimYear(yb.year);
                    if (eq != null) {
                      onUpdateSettings({
                        ...settings,
                        budget: {
                          ...settings.budget,
                          targetYear: yb.year,
                          cashAvailableMan: eq,
                        },
                      });
                    }
                  }}
                  className={`p-2 rounded-xl border text-center cursor-pointer transition ${
                    active
                      ? "bg-slate-900 text-white border-slate-900"
                      : "bg-white text-slate-700 border-indigo-100 hover:bg-indigo-50"
                  }`}
                >
                  <div className="text-xs font-black">{yb.year}년</div>
                  <div
                    className={`text-[10px] font-bold mt-0.5 ${
                      active ? "text-indigo-200" : "text-indigo-600"
                    }`}
                  >
                    집값 {formatEokCompact(maxP)}
                  </div>
                  {eq != null && (
                    <div
                      className={`text-[9px] ${
                        active ? "text-slate-300" : "text-slate-400"
                      }`}
                    >
                      현금 {formatEokCompact(eq)}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Complex Picker */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              관심 단지 불러오기
            </label>
            <select
              value={selectedId}
              onChange={(e) => handleSelectComplex(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold bg-white"
            >
              <option value="custom">직접 금액 입력</option>
              {items.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.complexName} ({formatMan(it.askingPriceMan)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              매매가 (만 원) ·{" "}
              <span className="text-indigo-600">{formatMan(priceMan)}</span>
            </label>
            <input
              type="number"
              step={1000}
              value={priceMan}
              onChange={(e) => {
                setSelectedId("custom");
                setCustomPriceMan(Number(e.target.value));
              }}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              전세가 (만 원) ·{" "}
              <span className="text-teal-600">
                {formatMan(jeonseMan)} ({getJeonseRatio(priceMan, jeonseMan)}%)
              </span>
            </label>
            <input
              type="number"
              step={1000}
              value={jeonseMan}
              onChange={(e) => {
                setSelectedId("custom");
                setCustomJeonseMan(Number(e.target.value));
              }}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold tabular-nums"
            />
          </div>
        </div>

        {/* Editable Finance Assumptions */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              {simYear}년 가용 현금 ({formatMan(effectiveBudget.cashAvailableMan)})
            </label>
            <input
              type="number"
              step={1000}
              value={effectiveBudget.cashAvailableMan}
              onChange={(e) => {
                const nextCash = Number(e.target.value);
                onUpdateSettings({
                  ...settings,
                  budget: {
                    ...settings.budget,
                    cashAvailableMan: nextCash,
                  },
                  yearlyBudgets: settings.yearlyBudgets.map((yb) =>
                    yb.year === simYear
                      ? scenario === "stress"
                        ? { ...yb, stressEquityMan: nextCash }
                        : { ...yb, equityMan: nextCash }
                      : yb
                  ),
                });
              }}
              className="w-full border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              인테리어 ({formatMan(settings.budget.interiorCostMan)})
            </label>
            <input
              type="number"
              step={500}
              value={settings.budget.interiorCostMan}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  budget: {
                    ...settings.budget,
                    interiorCostMan: Number(e.target.value),
                  },
                })
              }
              className="w-full border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold tabular-nums"
            />
          </div>
          {mode === "live" && (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  주담대 금리 (% / {settings.loan.termYears}년)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    step={0.1}
                    value={settings.loan.interestRate}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        loan: {
                          ...settings.loan,
                          interestRate: Number(e.target.value),
                        },
                      })
                    }
                    className="w-1/2 border border-slate-200 rounded-xl px-2 py-1.5 text-xs font-bold tabular-nums"
                  />
                  <select
                    value={settings.loan.termYears}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        loan: {
                          ...settings.loan,
                          termYears: Number(e.target.value),
                        },
                      })
                    }
                    className="w-1/2 border border-slate-200 rounded-xl px-1.5 py-1.5 text-xs bg-white"
                  >
                    <option value={20}>20년</option>
                    <option value={30}>30년</option>
                    <option value={35}>35년</option>
                    <option value={40}>40년</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  최대 대출한도 ({formatMan(settings.loan.maxLoanMan)})
                </label>
                <input
                  type="number"
                  step={1000}
                  value={settings.loan.maxLoanMan}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      loan: {
                        ...settings.loan,
                        maxLoanMan: Number(e.target.value),
                      },
                    })
                  }
                  className="w-full border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold tabular-nums"
                />
              </div>
            </>
          )}
        </div>

        {mode === "live" && (
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeInterior}
              onChange={(e) => setIncludeInterior(e.target.checked)}
              className="rounded accent-indigo-600"
            />
            인테리어 예상비({formatMan(settings.budget.interiorCostMan)}) 포함하여 계산
          </label>
        )}
      </div>

      {/* Result Banner */}
      <div
        className={`rounded-2xl p-5 border tabular-nums ${
          sim.cashSurplusMan >= 0
            ? "bg-emerald-50 border-emerald-200 text-emerald-950"
            : "bg-rose-50 border-rose-200 text-rose-950"
        }`}
      >
        <div className="flex items-center gap-2 text-sm font-extrabold">
          {sim.cashSurplusMan >= 0 ? (
            <>
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              보유 현금으로 매수 가능! (+{formatMan(sim.cashSurplusMan)} 여유)
            </>
          ) : (
            <>
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
              현금이 {formatMan(Math.abs(sim.cashSurplusMan))} 부족합니다
            </>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-white/80 rounded-xl p-3">
            <div className="text-slate-500">실제 필요 현금</div>
            <div className="text-base font-extrabold text-slate-900 mt-0.5">
              {formatMan(sim.totalCashNeededMan)}
            </div>
          </div>
          <div className="bg-white/80 rounded-xl p-3">
            <div className="text-slate-500">
              {mode === "live" ? "적용 대출금" : "전세 보증금 승계"}
            </div>
            <div className="text-base font-extrabold text-indigo-700 mt-0.5">
              {formatMan(mode === "live" ? sim.appliedLoanMan : sim.jeonseMan)}
            </div>
          </div>
          <div className="bg-white/80 rounded-xl p-3">
            <div className="text-slate-500">예상 부대비용 합계</div>
            <div className="text-base font-extrabold text-slate-800 mt-0.5">
              {formatMan(sim.extraCostsMan)}
            </div>
          </div>
          <div className="bg-white/80 rounded-xl p-3">
            <div className="text-slate-500">월 원리금 상환액</div>
            <div className="text-base font-extrabold text-rose-700 mt-0.5">
              {mode === "live"
                ? `월 ${sim.monthlyPaymentMan.toLocaleString("ko-KR")}만`
                : "대출 없음"}
            </div>
          </div>
        </div>
      </div>

      {/* Breakdown Details */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 text-xs space-y-2 tabular-nums">
        <h3 className="font-bold text-slate-800 text-sm mb-2">
          세부 비용 내역 (1주택·85㎡ 이하 참고 기준)
        </h3>
        <div className="flex justify-between py-1.5 border-b border-slate-100">
          <span className="text-slate-500">매매가</span>
          <span className="font-bold text-slate-900">{formatMan(sim.priceMan)}</span>
        </div>
        <div className="flex justify-between py-1.5 border-b border-slate-100">
          <span className="text-slate-500">취득세 + 지방교육세 (예상)</span>
          <span className="font-semibold text-slate-700">
            {formatMan(sim.acquisitionTaxMan)}
          </span>
        </div>
        <div className="flex justify-between py-1.5 border-b border-slate-100">
          <span className="text-slate-500">중개보수 상한 (부가세 포함 참고)</span>
          <span className="font-semibold text-slate-700">
            {formatMan(sim.brokerageFeeMan)}
          </span>
        </div>
        {mode === "live" && includeInterior && (
          <div className="flex justify-between py-1.5 border-b border-slate-100">
            <span className="text-slate-500">인테리어 / 수리 예상비</span>
            <span className="font-semibold text-slate-700">
              {formatMan(settings.budget.interiorCostMan)}
            </span>
          </div>
        )}
        <div className="flex justify-between py-1.5 border-b border-slate-100">
          <span className="text-slate-500">이사·법무사 등기·기타</span>
          <span className="font-semibold text-slate-700">
            {formatMan(settings.budget.movingEtcCostMan)}
          </span>
        </div>
        {mode === "live" && (
          <div className="flex justify-between py-1.5 text-indigo-700 font-semibold">
            <span>LTV {settings.loan.ltvPercent}% vs 최대 한도 기준 대출 가능액</span>
            <span>최대 {formatMan(sim.maxLoanByLtvMan)}</span>
          </div>
        )}
      </div>
    </div>
  );
}
