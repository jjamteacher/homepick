import React, { useRef, useState } from "react";
import {
  Cloud,
  CloudOff,
  Download,
  FileSpreadsheet,
  LogIn,
  LogOut,
  Smartphone,
  Upload,
  RefreshCw,
  Check,
  Map,
  Database,
  ClipboardPaste,
} from "lucide-react";
import {
  DEFAULT_SETTINGS,
  PARTNER_LABELS,
  type HomePickComplex,
  type HomePickSettings,
  type PartnerKey,
  type YearlyBudgetStep,
} from "../types";
import { formatMan } from "../lib/format";
import { exportComplexesCsv, exportHomePickJson } from "../lib/exportUtils";

interface SettingsViewProps {
  items: HomePickComplex[];
  settings: HomePickSettings;
  activePartner: PartnerKey;
  cloudUserEmail: string | null;
  cloudDisplayName: string;
  syncing: boolean;
  onChangePartner: (p: PartnerKey) => void;
  onUpdateSettings: (next: HomePickSettings) => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onPushLocalToCloud: () => void;
  onLoadGyeonggiSeed: () => void;
  onImportJsonFile: (file: File) => void;
}

export default function SettingsView({
  items,
  settings,
  activePartner,
  cloudUserEmail,
  cloudDisplayName,
  syncing,
  onChangePartner,
  onUpdateSettings,
  onOpenAuth,
  onSignOut,
  onPushLocalToCloud,
  onLoadGyeonggiSeed,
  onImportJsonFile,
}: SettingsViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [wealthPaste, setWealthPaste] = useState("");
  const [wealthStatus, setWealthStatus] = useState("");

  function handleApplyWealthCode() {
    try {
      const parsed = JSON.parse(wealthPaste.trim()) as {
        targetYear?: number;
        baseBudgetMan?: number;
        stressBudgetMan?: number;
        loanMan?: number;
        yearlyBudgets?: YearlyBudgetStep[];
        exportedAt?: string;
      };
      if (!Array.isArray(parsed.yearlyBudgets) || parsed.yearlyBudgets.length === 0) {
        setWealthStatus("올바른 자산관리 앱(couple-wealth) 예산 코드가 아닙니다.");
        return;
      }
      const targetYear = parsed.targetYear || settings.budget.targetYear;
      const targetRow =
        parsed.yearlyBudgets.find((y) => y.year === targetYear) ||
        parsed.yearlyBudgets[parsed.yearlyBudgets.length - 1];

      onUpdateSettings({
        ...settings,
        budget: {
          ...settings.budget,
          targetYear,
          baseBudgetMan: parsed.baseBudgetMan ?? targetRow.budgetMan,
          stressBudgetMan:
            parsed.stressBudgetMan ??
            targetRow.stressBudgetMan ??
            targetRow.budgetMan,
          cashAvailableMan:
            targetRow.equityMan ?? settings.budget.cashAvailableMan,
        },
        loan: {
          ...settings.loan,
          maxLoanMan: parsed.loanMan ?? settings.loan.maxLoanMan,
        },
        yearlyBudgets: parsed.yearlyBudgets,
        syncedFromWealthAt:
          parsed.exportedAt?.slice(0, 10) ||
          new Date().toISOString().slice(0, 10),
      });
      setWealthPaste("");
      setWealthStatus("자산관리 시뮬레이션 예산이 성공적으로 반영되었습니다!");
    } catch {
      setWealthStatus("JSON 형식을 읽을 수 없습니다. 복사한 코드를 그대로 붙여넣어 주세요.");
    }
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) onImportJsonFile(f);
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <div className="space-y-4">
      {/* Cloud Sync Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                cloudUserEmail
                  ? "bg-emerald-50 text-emerald-600"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {cloudUserEmail ? (
                <Cloud className="w-5 h-5" />
              ) : (
                <CloudOff className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Supabase 클라우드 실시간 동기화
              </h2>
              <p className="text-xs text-slate-500">
                {cloudUserEmail
                  ? `${cloudDisplayName || cloudUserEmail} 계정으로 실시간 연결됨`
                  : "현재 로컬 저장 모드 (로그인 시 두 분 폰·PC 실시간 동기화)"}
              </p>
            </div>
          </div>

          {cloudUserEmail ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 px-3 py-2 rounded-xl cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> 로그아웃
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2 rounded-xl cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" /> 로그인
            </button>
          )}
        </div>

        {cloudUserEmail && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
            <span className="text-slate-500">
              오프라인/로컬에서 먼저 입력한 단지가 있다면 클라우드에 일괄 반영할 수 있습니다.
            </span>
            <button
              type="button"
              disabled={syncing}
              onClick={onPushLocalToCloud}
              className="inline-flex items-center gap-1.5 font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-3 py-1.5 rounded-xl cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
              현재 데이터 클라우드 전체 동기화
            </button>
          </div>
        )}
      </div>

      {/* Partner Profile Switch */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-slate-900">
          현재 작성자 프로필 선택
        </h3>
        <p className="text-xs text-slate-500">
          부부 평점 및 한줄평을 입력할 때 기본으로 선택되는 작성자입니다.
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          {(["changjun", "yunseo"] as PartnerKey[]).map((p) => {
            const active = activePartner === p;
            return (
              <button
                key={p}
                type="button"
                onClick={() => onChangePartner(p)}
                className={`p-3 rounded-xl border text-sm font-bold flex items-center justify-between cursor-pointer transition ${
                  active
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${PARTNER_LABELS[p].dot}`} />
                  {PARTNER_LABELS[p].name}
                </span>
                {active && <Check className="w-4 h-4" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Target Budget Settings */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900">
            목표 매수 예산 설정
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                목표 매수 연도
              </label>
              <input
                type="number"
                value={settings.budget.targetYear}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    budget: { ...settings.budget, targetYear: Number(e.target.value) },
                  })
                }
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                기본안 예산 (만 원 ·{" "}
                <span className="text-indigo-600">
                  {formatMan(settings.budget.baseBudgetMan)}
                </span>
                )
              </label>
              <input
                type="number"
                step={1000}
                value={settings.budget.baseBudgetMan}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    budget: { ...settings.budget, baseBudgetMan: Number(e.target.value) },
                  })
                }
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                보수안 예산 (만 원 ·{" "}
                <span className="text-amber-700">
                  {formatMan(settings.budget.stressBudgetMan)}
                </span>
                )
              </label>
              <input
                type="number"
                step={1000}
                value={settings.budget.stressBudgetMan}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    budget: { ...settings.budget, stressBudgetMan: Number(e.target.value) },
                  })
                }
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold"
              />
            </div>
          </div>
        </div>

        {/* Yearly Entry Roadmap Budgets */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-extrabold text-slate-800">
                연도별 진입 가능 예산 로드맵 (couple-wealth 내집마련 시뮬레이션 기준)
              </h4>
              <p className="text-[11px] text-slate-500">
                최근 반영: {settings.syncedFromWealthAt || "기본값"} · 기본안(100%) / 보수안(75%) 모두 편집 가능
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  budget: { ...DEFAULT_SETTINGS.budget },
                  loan: { ...DEFAULT_SETTINGS.loan },
                  yearlyBudgets: DEFAULT_SETTINGS.yearlyBudgets,
                  syncedFromWealthAt: DEFAULT_SETTINGS.syncedFromWealthAt,
                })
              }
              className="text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 rounded-xl cursor-pointer"
            >
              2026.12 시뮬레이션 기본값 복원
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 tabular-nums">
            {settings.yearlyBudgets.map((yb, idx) => (
              <div
                key={yb.year}
                className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1.5"
              >
                <div className="text-xs font-black text-slate-800">
                  {yb.year}년 말
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-indigo-600 block">
                    기본안 ({formatMan(yb.budgetMan)})
                  </label>
                  <input
                    type="number"
                    step={1000}
                    value={yb.budgetMan}
                    onChange={(e) => {
                      const nextVal = Number(e.target.value);
                      const nextList = settings.yearlyBudgets.map((item, i) =>
                        i === idx ? { ...item, budgetMan: nextVal } : item
                      );
                      onUpdateSettings({ ...settings, yearlyBudgets: nextList });
                    }}
                    className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-amber-700 block">
                    보수안 ({formatMan(yb.stressBudgetMan ?? yb.budgetMan)})
                  </label>
                  <input
                    type="number"
                    step={1000}
                    value={yb.stressBudgetMan ?? yb.budgetMan}
                    onChange={(e) => {
                      const nextVal = Number(e.target.value);
                      const nextList = settings.yearlyBudgets.map((item, i) =>
                        i === idx ? { ...item, stressBudgetMan: nextVal } : item
                      );
                      onUpdateSettings({ ...settings, yearlyBudgets: nextList });
                    }}
                    className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 text-xs font-semibold"
                  />
                </div>
                {yb.equityMan != null && (
                  <div className="text-[10px] text-slate-400">
                    자기자본 {formatMan(yb.equityMan)}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* 1-Click Paste Sync from couple-wealth */}
          <div className="bg-indigo-50/60 border border-indigo-100 rounded-xl p-3 space-y-2 mt-2">
            <div className="text-xs font-extrabold text-indigo-950 flex items-center gap-1.5">
              <ClipboardPaste className="w-3.5 h-3.5 text-indigo-600" />
              자산관리 앱(couple-wealth) 시뮬레이션 원클릭 동기화
            </div>
            <p className="text-[11px] text-indigo-900/80">
              자산관리 앱의 <strong>내집마련 시뮬레이터 → &lsquo;HomePick 예산 코드 복사&rsquo;</strong>를 눌러 아래에 붙여넣으면 2026~2030년 예산·자기자본·대출액이 1초 만에 최신화됩니다.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={wealthPaste}
                onChange={(e) => setWealthPaste(e.target.value)}
                placeholder='{"app":"couple-wealth-budget", ...} 붙여넣기'
                className="flex-1 bg-white border border-indigo-200 rounded-xl px-3 py-2 text-xs font-mono"
              />
              <button
                type="button"
                onClick={handleApplyWealthCode}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer shrink-0"
              >
                예산 반영하기
              </button>
            </div>
            {wealthStatus && (
              <div className="text-[11px] font-bold text-indigo-700">
                {wealthStatus}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pre-researched Seed Loader & Naver Map API */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="space-y-2">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Database className="w-4 h-4 text-indigo-600" />
            2026.12 부부 맞춤 사전조사 데이터 (수도권 남부·서울 64개 단지)
          </h3>
          <p className="text-xs text-slate-500">
            창준(화성/평택)·윤서(수내역) 출퇴근 소요시간과 현재 집(매탄권선역 리버파크) 기준점을 포함한 분당·수지·기흥·영통·동탄2·성남/위례·서울·권선 64곳을 안전하게 병합·동기화합니다.
          </p>
          <button
            type="button"
            onClick={onLoadGyeonggiSeed}
            className="inline-flex items-center gap-1.5 text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" /> 부부 맞춤 64개 후보지 불러오기 / 업데이트
          </button>
        </div>

        <div className="pt-3 border-t border-slate-100 space-y-2">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Map className="w-4 h-4 text-emerald-600" />
            네이버 지도(Naver Maps) 네이티브 전환 (선택)
          </h3>
          <p className="text-xs text-slate-500 leading-relaxed">
            기본 한국어 지도는 키 없이 바로 동작합니다. 네이버 지도로 바꾸려면 네이버 이메일이{" "}
            <strong>아니라</strong>, <strong>네이버 클라우드 플랫폼(ncloud.com)</strong> →{" "}
            <code>Services → Application Services → Maps → Application 등록 (Web Dynamic Map)</code>에서
            발급받은 <strong>Client ID (영문·숫자 10자리, 신규 ncpKeyId 방식)</strong>를 입력해 주세요.
            (Web 서비스 URL에 <code className="bg-slate-100 px-1 rounded">https://jjamteacher.github.io</code> 등록)
          </p>
          <div className="flex gap-2">
            <input
              value={settings.naverMapClientId || ""}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  naverMapClientId: e.target.value.trim(),
                })
              }
              placeholder="예: a1b2c3d4e5 (이메일 아님 · 비워두면 기본 지도 사용)"
              className="flex-1 border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono"
            />
            {settings.naverMapClientId && (
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...settings, naverMapClientId: "" })
                }
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-600 cursor-pointer shrink-0"
              >
                키 지우기
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Export / Backup */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-slate-900">
          데이터 내보내기 및 백업
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => exportComplexesCsv(items, settings.weights)}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4" /> 엑셀(CSV) 다운로드
          </button>
          <button
            type="button"
            onClick={() => exportHomePickJson(items, settings)}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-100 text-slate-800 hover:bg-slate-200 cursor-pointer"
          >
            <Download className="w-4 h-4" /> JSON 전체 백업
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100 cursor-pointer"
          >
            <Upload className="w-4 h-4" /> JSON 복원 / 병합
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            onChange={handleFile}
            className="hidden"
          />
        </div>
      </div>

      {/* PWA Install Guide */}
      <div className="bg-indigo-50/70 border border-indigo-100 rounded-2xl p-4 sm:p-5 flex gap-3 text-xs text-indigo-950">
        <Smartphone className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
        <div className="space-y-1 leading-relaxed">
          <div className="font-extrabold">스마트폰 홈 화면에 앱처럼 설치하기 (PWA)</div>
          <p className="text-indigo-900/80">
            • <strong>아이폰(Safari)</strong>: 하단 공유 버튼(□↑) → <strong>&lsquo;홈 화면에 추가&rsquo;</strong>
            <br />• <strong>안드로이드(Chrome)</strong>: 우측 상단 ⋮ 메뉴 → <strong>&lsquo;앱 설치 / 홈 화면에 추가&rsquo;</strong>
          </p>
        </div>
      </div>
    </div>
  );
}
