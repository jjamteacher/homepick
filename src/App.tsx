import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  LayoutGrid,
  Table2,
  Scale,
  Calculator,
  Settings,
  Home,
  Cloud,
  CloudOff,
  Share2,
  FileText,
  Pencil,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Image as ImageIcon,
  Star,
  MapPin,
  Map as MapIcon,
  CalendarRange,
} from "lucide-react";
import {
  DEFAULT_SETTINGS,
  PARTNER_LABELS,
  STATUS_META,
  type HomePickComplex,
  type HomePickSettings,
  type PartnerKey,
} from "./types";
import {
  createEmptyComplex,
  formatEokCompact,
  formatMan,
  getAutoResearchLinks,
  getAverageAxisScores,
  getEntryYearInfo,
  getGapMan,
  getJeonseRatio,
  getStepBudgetMan,
  getTotalScore25,
  getWeightedScore100,
  normalizeComplex,
} from "./lib/format";
import { GYEONGGI_SOUTH_2026_12 } from "./data/gyeonggiSouthSeed";
import {
  deleteCloudComplex,
  fetchAllowedProfile,
  fetchCloudComplexes,
  fetchCloudSettings,
  getActiveSession,
  signOutCouple,
  subscribeHomePickRealtime,
  supabase,
  upsertCloudComplex,
  upsertCloudSettings,
} from "./lib/supabase";
import {
  buildKakaoSummary,
  buildNotionMarkdown,
  parseImportedJson,
} from "./lib/exportUtils";
import AuthModal from "./components/AuthModal";
import ComplexDetailModal from "./components/ComplexDetailModal";
import CompareView from "./components/CompareView";
import CalculatorView from "./components/CalculatorView";
import SettingsView from "./components/SettingsView";
import MapView from "./components/MapView";
import PhotoThumb from "./components/PhotoThumb";

const LS_ITEMS_KEY = "homepick_items_v2";
const LS_LEGACY_ITEMS_KEY = "cjys_imjang_items_v1";
const LS_SETTINGS_KEY = "homepick_settings_v2";
const LS_PARTNER_KEY = "homepick_partner_v2";

type MainTab = "home" | "map" | "compare" | "calc" | "settings";

export default function App() {
  const [items, setItems] = useState<HomePickComplex[]>(() => {
    try {
      const raw =
        localStorage.getItem(LS_ITEMS_KEY) ||
        localStorage.getItem(LS_LEGACY_ITEMS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const normalized = parsed.map((x: Record<string, unknown>) =>
            normalizeComplex(x)
          );
          // Upgrade automatically if user only had the initial single sample card
          if (
            normalized.length === 1 &&
            (normalized[0].id === "sample-bundang-1" ||
              normalized[0].id === "sample-1")
          ) {
            return GYEONGGI_SOUTH_2026_12;
          }
          // Seamlessly append newly researched complexes & refresh commute info on seed items
          const hasOldSeed = normalized.some((x) => x.id.startsWith("seed-"));
          if (hasOldSeed && normalized.length < GYEONGGI_SOUTH_2026_12.length) {
            const seedById = new Map(GYEONGGI_SOUTH_2026_12.map((s) => [s.id, s]));
            const refreshed = normalized.map((x) => {
              const latest = seedById.get(x.id);
              if (!latest) return x;
              // Fill empty yunseo commute from updated research without clobbering user edits
              if (!x.specs.commuteYunseo && latest.specs.commuteYunseo) {
                return {
                  ...x,
                  specs: {
                    ...x.specs,
                    commuteChangjun: latest.specs.commuteChangjun,
                    commuteYunseo: latest.specs.commuteYunseo,
                  },
                };
              }
              return x;
            });
            const existingIds = new Set(refreshed.map((x) => x.id));
            const extras = GYEONGGI_SOUTH_2026_12.filter(
              (s) => !existingIds.has(s.id)
            );
            return [...extras, ...refreshed];
          }
          return normalized;
        }
      }
    } catch {
      // ignore
    }
    return GYEONGGI_SOUTH_2026_12;
  });

  const [settings, setSettings] = useState<HomePickSettings>(() => {
    try {
      const raw = localStorage.getItem(LS_SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<HomePickSettings>;
        const oldGuessedCurve =
          Array.isArray(parsed.yearlyBudgets) &&
          parsed.yearlyBudgets.length === 5 &&
          parsed.yearlyBudgets[0]?.budgetMan === 95000 &&
          parsed.yearlyBudgets[0]?.equityMan == null;

        const useSyncedDefaults = !parsed.yearlyBudgets || oldGuessedCurve;
        return {
          budget: useSyncedDefaults
            ? { ...DEFAULT_SETTINGS.budget }
            : { ...DEFAULT_SETTINGS.budget, ...parsed.budget },
          loan: useSyncedDefaults
            ? { ...DEFAULT_SETTINGS.loan }
            : { ...DEFAULT_SETTINGS.loan, ...parsed.loan },
          weights: { ...DEFAULT_SETTINGS.weights, ...parsed.weights },
          yearlyBudgets: useSyncedDefaults
            ? DEFAULT_SETTINGS.yearlyBudgets
            : parsed.yearlyBudgets!,
          budgetScenario: parsed.budgetScenario === "stress" ? "stress" : "base",
          syncedFromWealthAt:
            parsed.syncedFromWealthAt || DEFAULT_SETTINGS.syncedFromWealthAt,
          naverMapClientId: parsed.naverMapClientId || "",
        };
      }
    } catch {
      // ignore
    }
    return DEFAULT_SETTINGS;
  });

  const [activePartner, setActivePartner] = useState<PartnerKey>(() => {
    const saved = localStorage.getItem(LS_PARTNER_KEY);
    return saved === "yunseo" ? "yunseo" : "changjun";
  });

  const [mainTab, setMainTab] = useState<MainTab>("home");
  const [districtFilter, setDistrictFilter] = useState<string>("all");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [sortBy, setSortBy] = useState<"weighted" | "score" | "price_asc" | "latest">(
    "weighted"
  );
  const [viewMode, setViewMode] = useState<"roadmap" | "cards" | "table">("roadmap");
  const [editing, setEditing] = useState<HomePickComplex | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);

  // Supabase cloud state
  const [cloudUserEmail, setCloudUserEmail] = useState<string | null>(null);
  const [cloudDisplayName, setCloudDisplayName] = useState<string>("");
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState("");

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? "" : prev)), 3200);
  }, []);

  // Persist local cache always for fast startup & offline viewing
  useEffect(() => {
    try {
      localStorage.setItem(LS_ITEMS_KEY, JSON.stringify(items));
    } catch {
      // storage quota exceeded if many local base64 images
    }
  }, [items]);

  useEffect(() => {
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(LS_PARTNER_KEY, activePartner);
  }, [activePartner]);

  const loadFromCloud = useCallback(async () => {
    setSyncing(true);
    try {
      const [cloudItems, cloudSettings] = await Promise.all([
        fetchCloudComplexes(),
        fetchCloudSettings(),
      ]);
      if (cloudItems.length > 0) {
        setItems(cloudItems);
      }
      if (cloudSettings) {
        setSettings(cloudSettings);
      }
    } catch {
      notify("클라우드 데이터를 불러오지 못했습니다. 로컬 캐시를 표시합니다.");
    } finally {
      setSyncing(false);
    }
  }, [notify]);

  // Monitor Supabase auth state
  useEffect(() => {
    let active = true;

    async function checkSession() {
      const session = await getActiveSession();
      const email = session?.user?.email || null;
      if (!active) return;

      if (!email) {
        setCloudUserEmail(null);
        setCloudDisplayName("");
        return;
      }

      const profile = await fetchAllowedProfile(email);
      if (!active) return;
      if (!profile.allowed) {
        await signOutCouple();
        setCloudUserEmail(null);
        notify("허용되지 않은 계정입니다.");
        return;
      }
      setCloudUserEmail(email);
      setCloudDisplayName(profile.displayName);
      if (profile.displayName.includes("윤서")) {
        setActivePartner("yunseo");
      }
      await loadFromCloud();
    }

    void checkSession();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user?.email) {
        void checkSession();
      } else {
        setCloudUserEmail(null);
        setCloudDisplayName("");
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadFromCloud, notify]);

  // Live Realtime Sync when logged in
  useEffect(() => {
    if (!cloudUserEmail) return;
    const channel = subscribeHomePickRealtime(
      () => {
        void fetchCloudComplexes()
          .then((fresh) => {
            if (fresh.length > 0) setItems(fresh);
          })
          .catch(() => {});
      },
      () => {
        void fetchCloudSettings()
          .then((fresh) => {
            if (fresh) setSettings(fresh);
          })
          .catch(() => {});
      }
    );
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [cloudUserEmail]);

  const handleSaveComplex = async (saved: HomePickComplex) => {
    const updatedItem: HomePickComplex = {
      ...saved,
      updatedAt: new Date().toISOString(),
      updatedBy: PARTNER_LABELS[activePartner].name,
    };

    setItems((prev) => {
      const exists = prev.some((x) => x.id === updatedItem.id);
      return exists
        ? prev.map((x) => (x.id === updatedItem.id ? updatedItem : x))
        : [updatedItem, ...prev];
    });
    setEditing(null);

    if (cloudUserEmail) {
      try {
        await upsertCloudComplex(updatedItem, cloudDisplayName || cloudUserEmail);
        notify(`'${updatedItem.complexName}' 클라우드 저장 완료!`);
      } catch {
        notify("로컬 저장됨 (클라우드 동기화 재시도 필요)");
      }
    } else {
      notify(`'${updatedItem.complexName}' 저장 완료!`);
    }
  };

  const handleDeleteComplex = async (item: HomePickComplex) => {
    if (!confirm(`'${item.complexName}' 기록을 삭제할까요?`)) return;
    setItems((prev) => prev.filter((x) => x.id !== item.id));
    if (cloudUserEmail) {
      await deleteCloudComplex(item.id).catch(() => {});
    }
    notify("삭제되었습니다.");
  };

  const handleUpdateSettings = async (next: HomePickSettings) => {
    setSettings(next);
    if (cloudUserEmail) {
      await upsertCloudSettings(next, cloudDisplayName || cloudUserEmail).catch(
        () => {}
      );
    }
  };

  const handlePushLocalToCloud = async () => {
    if (!cloudUserEmail) return;
    setSyncing(true);
    try {
      await Promise.all([
        ...items.map((it) =>
          upsertCloudComplex(it, cloudDisplayName || cloudUserEmail)
        ),
        upsertCloudSettings(settings, cloudDisplayName || cloudUserEmail),
      ]);
      notify(`총 ${items.length}개 단지와 설정이 클라우드에 동기화되었습니다!`);
    } catch {
      notify("클라우드 일괄 동기화 중 오류가 발생했습니다.");
    } finally {
      setSyncing(false);
    }
  };

  const handleLoadGyeonggiSeed = async () => {
    const existingIds = new Set(items.map((x) => x.id));
    const toAdd = GYEONGGI_SOUTH_2026_12.filter((s) => !existingIds.has(s.id));
    const merged = [...items, ...toAdd];
    setItems(merged);

    if (cloudUserEmail) {
      setSyncing(true);
      try {
        await Promise.all(
          GYEONGGI_SOUTH_2026_12.map((it) =>
            upsertCloudComplex(it, cloudDisplayName || cloudUserEmail)
          )
        );
        notify(
          `부부 맞춤 ${GYEONGGI_SOUTH_2026_12.length}개 사전조사 단지가 클라우드에 반영되었습니다!`
        );
      } catch {
        notify("로컬에 추가되었으나 클라우드 동기화 중 일부 오류가 발생했습니다.");
      } finally {
        setSyncing(false);
      }
    } else {
      notify(
        toAdd.length > 0
          ? `부부 맞춤 ${toAdd.length}개 신규 후보지가 추가되었습니다! (총 ${merged.length}곳)`
          : `이미 ${GYEONGGI_SOUTH_2026_12.length}개 사전조사 단지가 모두 포함되어 있습니다.`
      );
    }
  };

  const handleImportJsonFile = async (file: File) => {
    const parsed = parseImportedJson(await file.text());
    if (!parsed) {
      notify("올바른 HomePick / 임장노트 JSON 파일이 아닙니다.");
      return;
    }
    const shouldMerge = confirm(
      `총 ${parsed.items.length}개 단지를 불러옵니다.\n[확인] 기존 목록에 합치기(병합) / [취소] 불러오기 취소`
    );
    if (!shouldMerge) return;

    setItems((prev) => {
      const map = new Map<string, HomePickComplex>();
      for (const it of prev) map.set(it.id, it);
      for (const it of parsed.items) map.set(it.id, it);
      return Array.from(map.values());
    });

    if (parsed.settings) {
      const mergedSettings: HomePickSettings = {
        budget: { ...settings.budget, ...parsed.settings.budget },
        loan: { ...settings.loan, ...parsed.settings.loan },
        weights: { ...settings.weights, ...parsed.settings.weights },
        yearlyBudgets:
          parsed.settings.yearlyBudgets || settings.yearlyBudgets,
        naverMapClientId:
          parsed.settings.naverMapClientId ?? settings.naverMapClientId,
      };
      void handleUpdateSettings(mergedSettings);
    }

    if (cloudUserEmail) {
      for (const it of parsed.items) {
        await upsertCloudComplex(it, cloudDisplayName || cloudUserEmail).catch(
          () => {}
        );
      }
    }
    notify(`${parsed.items.length}개 단지를 병합했습니다!`);
  };

  const matchesDistrict = useCallback(
    (region: string) => {
      if (districtFilter === "all") return true;
      if (districtFilter === "성남·위례") {
        return (
          region.includes("수정구") ||
          region.includes("중원구") ||
          region.includes("위례")
        );
      }
      return region.includes(districtFilter);
    },
    [districtFilter]
  );

  const scenario = settings.budgetScenario || "base";

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items
      .filter((it) => matchesDistrict(it.region))
      .filter((it) => {
        if (yearFilter === "all") return true;
        return (
          getEntryYearInfo(
            it.askingPriceMan,
            settings.yearlyBudgets,
            scenario
          ).key === yearFilter
        );
      })
      .filter((it) => statusFilter === "all" || it.status === statusFilter)
      .filter(
        (it) =>
          !q ||
          it.complexName.toLowerCase().includes(q) ||
          it.region.toLowerCase().includes(q) ||
          it.memo.toLowerCase().includes(q) ||
          it.pros.toLowerCase().includes(q) ||
          it.specs.schoolName.toLowerCase().includes(q) ||
          it.specs.commuteChangjun.toLowerCase().includes(q) ||
          it.specs.commuteYunseo.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (sortBy === "weighted") {
          return (
            getWeightedScore100(b, settings.weights) -
            getWeightedScore100(a, settings.weights)
          );
        }
        if (sortBy === "score") {
          return (
            getTotalScore25(getAverageAxisScores(b)) -
            getTotalScore25(getAverageAxisScores(a))
          );
        }
        if (sortBy === "price_asc") return a.askingPriceMan - b.askingPriceMan;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [
    items,
    matchesDistrict,
    yearFilter,
    statusFilter,
    searchQuery,
    sortBy,
    settings.weights,
    settings.yearlyBudgets,
    scenario,
  ]);

  const yearCounts = useMemo(() => {
    const map: Record<string, number> = { all: 0, beyond: 0 };
    for (const yb of settings.yearlyBudgets) map[String(yb.year)] = 0;
    for (const it of items) {
      if (!matchesDistrict(it.region)) {
        continue;
      }
      map.all++;
      const k = getEntryYearInfo(
        it.askingPriceMan,
        settings.yearlyBudgets,
        scenario
      ).key;
      map[k] = (map[k] || 0) + 1;
    }
    return map;
  }, [items, matchesDistrict, settings.yearlyBudgets, scenario]);

  const roadmapGroups = useMemo(() => {
    const sortedYears = [...settings.yearlyBudgets].sort(
      (a, b) => a.year - b.year
    );
    const groups: Array<{
      key: string;
      title: string;
      subtitle: string;
      hex: string;
      items: HomePickComplex[];
    }> = sortedYears.map((yb, idx) => {
      const limitMan = getStepBudgetMan(yb, scenario);
      const prevBudget =
        idx > 0 ? getStepBudgetMan(sortedYears[idx - 1], scenario) : 0;
      const info = getEntryYearInfo(limitMan, sortedYears, scenario);
      return {
        key: String(yb.year),
        title:
          idx === 0
            ? `${yb.year}년 말 진입 가능`
            : `${yb.year}년 말 진입 가능 후보`,
        subtitle:
          idx === 0
            ? `${formatEokCompact(limitMan)} 이하`
            : `${formatEokCompact(prevBudget)} 초과 ~ ${formatEokCompact(limitMan)} 이하`,
        hex: info.hex,
        items: [],
      };
    });

    const lastStep = sortedYears[sortedYears.length - 1];
    const lastLimit = lastStep ? getStepBudgetMan(lastStep, scenario) : 165446;
    groups.push({
      key: "beyond",
      title: `${(lastStep?.year || 2030) + 1}년+ 장기 / 상급지 벤치마크`,
      subtitle: `${formatEokCompact(lastLimit)} 초과`,
      hex: "#e11d48",
      items: [],
    });

    const byKey = new Map(groups.map((g) => [g.key, g]));
    for (const it of filteredItems) {
      const k = getEntryYearInfo(
        it.askingPriceMan,
        sortedYears,
        scenario
      ).key;
      byKey.get(k)?.items.push(it);
    }
    return groups.filter((g) => g.items.length > 0);
  }, [filteredItems, settings.yearlyBudgets, scenario]);

  const counts = useMemo(() => {
    const c = {
      all: items.length,
      researching: 0,
      candidate: 0,
      visited: 0,
      top_pick: 0,
      pass: 0,
    };
    for (const it of items) c[it.status]++;
    return c;
  }, [items]);

  const NAV_ITEMS: Array<{ key: MainTab; label: string; icon: React.ReactNode }> = [
    { key: "home", label: "홈", icon: <Home className="w-4 h-4" /> },
    { key: "map", label: "지도", icon: <MapIcon className="w-4 h-4" /> },
    { key: "compare", label: "비교", icon: <Scale className="w-4 h-4" /> },
    { key: "calc", label: "자금", icon: <Calculator className="w-4 h-4" /> },
    { key: "settings", label: "설정", icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-slate-50 pb-24 sm:pb-12">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="./icon.svg"
              alt="HomePick"
              className="w-8 h-8 rounded-xl shadow-xs shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm sm:text-base font-black tracking-tight text-slate-900">
                  HomePick
                </h1>
                <span className="hidden sm:inline text-[11px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded-md">
                  집픽
                </span>
              </div>
              <p className="text-[10px] text-slate-400 truncate">
                창준 ♥ 윤서 손품·임장 아카이브
              </p>
            </div>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav className="hidden sm:flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            {NAV_ITEMS.map((nav) => (
              <button
                key={nav.key}
                type="button"
                onClick={() => setMainTab(nav.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  mainTab === nav.key
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {nav.icon}
                {nav.label}
              </button>
            ))}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Active Partner Switcher */}
            <button
              type="button"
              onClick={() =>
                setActivePartner((p) => (p === "changjun" ? "yunseo" : "changjun"))
              }
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border inline-flex items-center gap-1.5 cursor-pointer ${PARTNER_LABELS[activePartner].badge}`}
              title="클릭하여 창준/윤서 프로필 전환"
            >
              <span
                className={`w-2 h-2 rounded-full ${PARTNER_LABELS[activePartner].dot}`}
              />
              {PARTNER_LABELS[activePartner].name}
            </button>

            {/* Cloud Sync Status */}
            <button
              type="button"
              onClick={() =>
                cloudUserEmail ? setMainTab("settings") : setShowAuthModal(true)
              }
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer border transition ${
                cloudUserEmail
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"
              }`}
              title={
                cloudUserEmail
                  ? "Supabase 실시간 동기화 연결됨"
                  : "클라우드 로그인하여 폰·PC 동기화"
              }
            >
              {cloudUserEmail ? (
                <>
                  <Cloud className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">동기화됨</span>
                </>
              ) : (
                <>
                  <CloudOff className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">동기화 로그인</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setEditing(createEmptyComplex())}
              className="inline-flex items-center gap-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold px-3 py-1.5 rounded-xl shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>단지 추가</span>
            </button>
          </div>
        </div>
      </header>

      {/* Toast */}
      {toast && (
        <div className="fixed top-16 right-4 z-50 bg-slate-900 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-xl border border-white/10">
          {toast}
        </div>
      )}

      <main className="max-w-5xl mx-auto px-4 py-4 sm:py-5 space-y-4">
        {mainTab === "home" && (
          <>
            {/* Top Summary Banner */}
            <div className="bg-gradient-to-br from-indigo-600 via-indigo-700 to-teal-700 text-white rounded-2xl p-4 sm:p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] text-indigo-100 font-semibold flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" /> {settings.budget.targetYear}년
                    목표 매수 예산 기준
                  </div>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-0.5 tabular-nums">
                    <span className="text-lg sm:text-xl font-black">
                      기본안 {formatMan(settings.budget.baseBudgetMan)}
                    </span>
                    <span className="text-xs sm:text-sm text-amber-200 font-bold">
                      보수안 {formatMan(settings.budget.stressBudgetMan)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[11px] tabular-nums">
                  <div className="bg-white/15 backdrop-blur-xs rounded-xl px-3 py-1.5 text-center">
                    <div className="text-indigo-100">손품·후보</div>
                    <div className="font-black text-sm">
                      {counts.researching + counts.candidate}
                    </div>
                  </div>
                  <div className="bg-white/15 backdrop-blur-xs rounded-xl px-3 py-1.5 text-center">
                    <div className="text-indigo-100">임장·픽</div>
                    <div className="font-black text-sm">
                      {counts.visited + counts.top_pick}
                    </div>
                  </div>
                </div>
              </div>

              {!cloudUserEmail && (
                <div className="mt-3 pt-2.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-indigo-100">
                    현재 로컬 미리보기 중 · Supabase 로그인 시 부부 스마트폰 실시간 연동
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAuthModal(true)}
                    className="bg-white text-indigo-700 font-extrabold px-3 py-1 rounded-lg hover:bg-indigo-50 cursor-pointer"
                  >
                    클라우드 연결하기
                  </button>
                </div>
              )}
            </div>

            {/* Search & Sort Controls */}
            <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="지역, 단지명, 배정초, 메모 검색..."
                  className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="flex-1 sm:flex-none bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700"
                >
                  <option value="weighted">우리 가중치 순</option>
                  <option value="score">평점 높은순</option>
                  <option value="price_asc">매매가 낮은순</option>
                  <option value="latest">최근 수정순</option>
                </select>

                <div className="inline-flex bg-white border border-slate-200 rounded-xl p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode("roadmap")}
                    className={`px-2 py-1.5 rounded-lg cursor-pointer inline-flex items-center gap-1 text-[11px] font-bold ${
                      viewMode === "roadmap"
                        ? "bg-slate-900 text-white"
                        : "text-slate-500"
                    }`}
                    title="연도별 로드맵 보기"
                  >
                    <CalendarRange className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">연도별</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("cards")}
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      viewMode === "cards"
                        ? "bg-slate-900 text-white"
                        : "text-slate-500"
                    }`}
                    title="카드 보기"
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("table")}
                    className={`p-1.5 rounded-lg cursor-pointer ${
                      viewMode === "table"
                        ? "bg-slate-900 text-white"
                        : "text-slate-500"
                    }`}
                    title="표 보기"
                  >
                    <Table2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* District Filter Strip */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {[
                  { key: "all", label: "전체 권역" },
                  { key: "분당", label: "성남 분당" },
                  { key: "수지구", label: "용인 수지" },
                  { key: "기흥구", label: "용인 기흥" },
                  { key: "영통구", label: "수원 영통" },
                  { key: "동탄2", label: "화성 동탄2" },
                  { key: "성남·위례", label: "성남·위례" },
                  { key: "서울", label: "서울(분당선·송파)" },
                  { key: "권선구", label: "수원 권선" },
                ].map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => setDistrictFilter(d.key)}
                    className={`px-3 py-1 rounded-xl text-xs font-extrabold whitespace-nowrap cursor-pointer transition ${
                      districtFilter === d.key
                        ? "bg-indigo-600 text-white"
                        : "bg-indigo-50/70 text-indigo-800 hover:bg-indigo-100"
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setMainTab("map")}
                className="inline-flex items-center gap-1 text-xs font-extrabold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1 rounded-xl cursor-pointer"
              >
                <MapIcon className="w-3.5 h-3.5" /> 직장·후보 지도로 보기
              </button>
            </div>

            {/* Year-by-year Entry Filter Strip + Scenario Toggle */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              <div className="inline-flex bg-white border border-slate-200 rounded-xl p-0.5 shrink-0 text-[11px] font-extrabold">
                <button
                  type="button"
                  onClick={() =>
                    void handleUpdateSettings({
                      ...settings,
                      budgetScenario: "base",
                    })
                  }
                  className={`px-2 py-1 rounded-lg cursor-pointer ${
                    scenario === "base"
                      ? "bg-indigo-600 text-white"
                      : "text-slate-500"
                  }`}
                >
                  기본100%
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleUpdateSettings({
                      ...settings,
                      budgetScenario: "stress",
                    })
                  }
                  className={`px-2 py-1 rounded-lg cursor-pointer ${
                    scenario === "stress"
                      ? "bg-amber-600 text-white"
                      : "text-slate-500"
                  }`}
                >
                  보수75%
                </button>
              </div>
              <button
                type="button"
                onClick={() => setYearFilter("all")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer border transition ${
                  yearFilter === "all"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                전체 연도 ({yearCounts.all || 0})
              </button>
              {settings.yearlyBudgets.map((yb) => {
                const limitMan = getStepBudgetMan(yb, scenario);
                const info = getEntryYearInfo(
                  limitMan,
                  settings.yearlyBudgets,
                  scenario
                );
                const key = String(yb.year);
                const active = yearFilter === key;
                return (
                  <button
                    key={yb.year}
                    type="button"
                    onClick={() => setYearFilter(key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer border inline-flex items-center gap-1.5 transition ${
                      active
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: info.hex }}
                    />
                    {yb.year}년 ≤{formatEokCompact(limitMan)} (
                    {yearCounts[key] || 0})
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setYearFilter("beyond")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer border inline-flex items-center gap-1.5 transition ${
                  yearFilter === "beyond"
                    ? "bg-rose-600 text-white border-rose-600"
                    : "bg-white text-rose-700 border-rose-200 hover:bg-rose-50"
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" />
                상급지 ({yearCounts.beyond || 0})
              </button>
            </div>

            {/* Status Filter Strip */}
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {[
                { key: "all", label: `전체 (${counts.all})` },
                { key: "researching", label: `🔍 손품 (${counts.researching})` },
                { key: "candidate", label: `📌 임장후보 (${counts.candidate})` },
                { key: "visited", label: `✅ 임장완료 (${counts.visited})` },
                { key: "top_pick", label: `⭐ 최종픽 (${counts.top_pick})` },
                { key: "pass", label: `보류 (${counts.pass})` },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setStatusFilter(f.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                    statusFilter === f.key
                      ? "bg-slate-900 text-white"
                      : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Complex List */}
            {filteredItems.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-600">
                  조건에 맞는 단지가 없습니다.
                </p>
                <p className="text-xs text-slate-400">
                  우측 상단 <strong>+ 단지 추가</strong> 버튼으로 네이버부동산·호갱노노에서
                  본 관심 단지를 가볍게 저장해 보세요!
                </p>
              </div>
            ) : viewMode === "roadmap" ? (
              <div className="space-y-5">
                {roadmapGroups.map((group) => (
                  <section key={group.key} className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: group.hex }}
                        />
                        <h2 className="text-sm sm:text-base font-black text-slate-900">
                          {group.title}
                        </h2>
                        <span className="text-xs font-bold text-slate-500 tabular-nums">
                          ({group.subtitle} · {group.items.length}곳)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMainTab("settings")}
                        className="text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                      >
                        연도 예산 수정
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {group.items.map((it) => {
                        const wScore = getWeightedScore100(it, settings.weights);
                        const ratio = getJeonseRatio(
                          it.askingPriceMan,
                          it.jeonsePriceMan
                        );
                        const gap = getGapMan(
                          it.askingPriceMan,
                          it.jeonsePriceMan
                        );
                        const st = STATUS_META[it.status];
                        const links = getAutoResearchLinks(
                          it.region,
                          it.complexName,
                          it.lat,
                          it.lng
                        );

                        return (
                          <div
                            key={it.id}
                            className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-2.5"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-1.5">
                                <div className="flex items-center gap-1 min-w-0">
                                  <span
                                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${st.badge}`}
                                  >
                                    {st.label}
                                  </span>
                                  <span className="text-[11px] text-slate-400 truncate">
                                    {it.region.replace(/^수원시 |^용인시 /, "")}
                                  </span>
                                </div>
                                <span className="text-[11px] font-black text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full tabular-nums shrink-0">
                                  {wScore}점
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={() => setEditing(it)}
                                className="text-left text-sm font-black text-slate-900 hover:text-indigo-600 cursor-pointer block truncate w-full"
                              >
                                {it.complexName}
                              </button>

                              <div className="text-[11px] text-slate-400 truncate">
                                {[it.specs.households, it.specs.builtYear, it.specs.schoolName]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </div>

                              <div className="bg-slate-50 rounded-xl px-2.5 py-2 flex items-center justify-between text-xs tabular-nums">
                                <span className="font-black text-slate-900">
                                  매매 {formatMan(it.askingPriceMan)}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  전세 {formatEokCompact(it.jeonsePriceMan)}({ratio}%) · 갭{" "}
                                  <strong className="text-indigo-700">
                                    {formatEokCompact(gap)}
                                  </strong>
                                </span>
                              </div>

                              {(it.specs.commuteChangjun ||
                                it.specs.commuteYunseo) && (
                                <div className="bg-indigo-50/50 border border-indigo-100/80 rounded-xl px-2.5 py-1.5 text-[10px] space-y-0.5 leading-snug">
                                  {it.specs.commuteChangjun && (
                                    <div className="truncate text-slate-700">
                                      <strong className="text-indigo-700">창준:</strong>{" "}
                                      {it.specs.commuteChangjun}
                                    </div>
                                  )}
                                  {it.specs.commuteYunseo && (
                                    <div className="truncate text-slate-700">
                                      <strong className="text-rose-600">윤서:</strong>{" "}
                                      {it.specs.commuteYunseo}
                                    </div>
                                  )}
                                </div>
                              )}

                              {it.pros && (
                                <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                                  {it.pros}
                                </p>
                              )}
                            </div>

                            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1.5">
                              <div className="flex gap-1">
                                {links.slice(0, 2).map((lnk) => (
                                  <a
                                    key={lnk.label}
                                    href={lnk.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className={`inline-flex items-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-bold border ${lnk.badge}`}
                                  >
                                    {lnk.label === "네이버부동산(위치)"
                                      ? "지도위치"
                                      : lnk.label}
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </a>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={() => setEditing(it)}
                                className="text-[11px] font-extrabold text-indigo-600 hover:underline cursor-pointer shrink-0"
                              >
                                상세/평점 →
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            ) : viewMode === "table" ? (
              <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
                <table className="w-full text-xs tabular-nums">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 text-left">
                      <th className="py-3 px-4 font-bold">단지 / 지역</th>
                      <th className="py-3 px-3 font-bold text-right">매매가</th>
                      <th className="py-3 px-3 font-bold text-right">전세(비율)</th>
                      <th className="py-3 px-3 font-bold text-right">갭</th>
                      <th className="py-3 px-3 font-bold text-center">가중점수</th>
                      <th className="py-3 px-3 font-bold">예산 판정</th>
                      <th className="py-3 px-4 font-bold text-right">관리</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredItems.map((it) => {
                      const ratio = getJeonseRatio(it.askingPriceMan, it.jeonsePriceMan);
                      const gap = getGapMan(it.askingPriceMan, it.jeonsePriceMan);
                      const wScore = getWeightedScore100(it, settings.weights);
                      const fitsStress =
                        it.askingPriceMan <= settings.budget.stressBudgetMan;
                      const fitsBase =
                        it.askingPriceMan <= settings.budget.baseBudgetMan;

                      return (
                        <tr key={it.id} className="hover:bg-slate-50/80">
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => setEditing(it)}
                              className="text-left font-extrabold text-slate-900 hover:text-indigo-600 cursor-pointer"
                            >
                              {it.complexName}
                            </button>
                            <div className="text-[11px] text-slate-400">
                              {it.region} · {it.specs.areaPyeong}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-extrabold text-slate-900">
                            {formatMan(it.askingPriceMan)}
                          </td>
                          <td className="py-3 px-3 text-right text-slate-600">
                            {formatMan(it.jeonsePriceMan)} ({ratio}%)
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-indigo-700">
                            {formatMan(gap)}
                          </td>
                          <td className="py-3 px-3 text-center font-black text-indigo-700">
                            {wScore}점
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {fitsStress ? (
                              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                                보수안 여유
                              </span>
                            ) : fitsBase ? (
                              <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">
                                기본안 가능
                              </span>
                            ) : (
                              <span className="text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full">
                                {formatMan(
                                  it.askingPriceMan - settings.budget.baseBudgetMan
                                )}{" "}
                                부족
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setEditing(it)}
                              className="p-1 text-slate-400 hover:text-indigo-600 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteComplex(it)}
                              className="p-1 text-slate-400 hover:text-rose-600 ml-1 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredItems.map((it) => {
                  const avg = getAverageAxisScores(it);
                  const total25 = getTotalScore25(avg);
                  const wScore = getWeightedScore100(it, settings.weights);
                  const ratio = getJeonseRatio(it.askingPriceMan, it.jeonsePriceMan);
                  const gap = getGapMan(it.askingPriceMan, it.jeonsePriceMan);
                  const fitsStress =
                    it.askingPriceMan <= settings.budget.stressBudgetMan;
                  const fitsBase =
                    it.askingPriceMan <= settings.budget.baseBudgetMan;
                  const st = STATUS_META[it.status];
                  const entryYear = getEntryYearInfo(
                    it.askingPriceMan,
                    settings.yearlyBudgets,
                    scenario
                  );
                  const autoLinks = getAutoResearchLinks(
                    it.region,
                    it.complexName,
                    it.lat,
                    it.lng
                  );
                  const onlineDone = it.onlineChecklist.filter((c) => c.checked).length;
                  const fieldDone = it.fieldChecklist.filter((c) => c.checked).length;

                  return (
                    <article
                      key={it.id}
                      className={`bg-white border rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col justify-between gap-3 transition hover:shadow-md ${st.accent}`}
                    >
                      <div className="space-y-3">
                        {/* Top Meta Row */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${entryYear.badge}`}
                              >
                                {entryYear.label}
                              </span>
                              <span
                                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${st.badge}`}
                              >
                                {st.label}
                              </span>
                              <span className="text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full tabular-nums">
                                종합 {wScore}점
                              </span>
                              <span className="text-xs text-slate-400 truncate">
                                {it.region}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => setEditing(it)}
                              className="text-left mt-1 text-base font-black text-slate-900 hover:text-indigo-600 transition cursor-pointer block truncate max-w-full"
                            >
                              {it.complexName}
                            </button>

                            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                              {[
                                it.specs.areaPyeong,
                                it.specs.households,
                                it.specs.builtYear,
                                it.specs.parkingPerUnit
                                  ? `주차 ${it.specs.parkingPerUnit}`
                                  : "",
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(
                                  buildKakaoSummary(it, settings.weights)
                                );
                                notify("카톡 공유 요약이 복사되었습니다!");
                              }}
                              className="p-1.5 text-slate-400 hover:text-emerald-600 cursor-pointer"
                              title="카톡 요약 복사"
                            >
                              <Share2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(
                                  buildNotionMarkdown(it, settings.weights)
                                );
                                notify("노션(마크다운) 포맷이 복사되었습니다!");
                              }}
                              className="p-1.5 text-slate-400 hover:text-slate-800 cursor-pointer"
                              title="노션 마크다운 복사"
                            >
                              <FileText className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditing(it)}
                              className="p-1.5 text-slate-400 hover:text-indigo-600 cursor-pointer"
                              title="상세 보기 / 수정"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteComplex(it)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                              title="삭제"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Photo preview strip if screenshots exist */}
                        {it.photos.length > 0 && (
                          <div
                            onClick={() => setEditing(it)}
                            className="grid grid-cols-3 gap-1.5 cursor-pointer"
                          >
                            {it.photos.slice(0, 3).map((ph) => (
                              <PhotoThumb
                                key={ph.id}
                                photo={ph}
                                className="w-full h-20 object-cover rounded-xl border border-slate-100"
                              />
                            ))}
                          </div>
                        )}

                        {/* Price Box */}
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 grid grid-cols-3 gap-2 text-xs tabular-nums">
                          <div>
                            <div className="text-slate-400 text-[11px]">매매가</div>
                            <div className="text-sm font-black text-slate-900 mt-0.5">
                              {formatMan(it.askingPriceMan)}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-400 text-[11px]">
                              전세 ({ratio}%)
                            </div>
                            <div className="text-sm font-bold text-slate-700 mt-0.5">
                              {formatMan(it.jeonsePriceMan)}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-400 text-[11px]">매매-전세 갭</div>
                            <div className="text-sm font-extrabold text-indigo-700 mt-0.5">
                              {formatMan(gap)}
                            </div>
                          </div>
                        </div>

                        {/* Budget Verdict */}
                        <div
                          className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 tabular-nums ${
                            fitsStress
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : fitsBase
                              ? "bg-indigo-50 text-indigo-800 border border-indigo-200"
                              : "bg-rose-50 text-rose-800 border border-rose-200"
                          }`}
                        >
                          {fitsStress ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              보수안으로도 여유 (+
                              {formatMan(
                                settings.budget.stressBudgetMan - it.askingPriceMan
                              )}
                              )
                            </>
                          ) : fitsBase ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 shrink-0" />
                              기본안 매수 가능 (+
                              {formatMan(
                                settings.budget.baseBudgetMan - it.askingPriceMan
                              )}
                              )
                            </>
                          ) : (
                            <>
                              <AlertTriangle className="w-4 h-4 shrink-0" />
                              기본안 대비{" "}
                              {formatMan(
                                it.askingPriceMan - settings.budget.baseBudgetMan
                              )}{" "}
                              부족
                            </>
                          )}
                        </div>

                        {/* Couple Scores & One-liners */}
                        <div className="space-y-1.5 text-[11px]">
                          <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
                            <span className="inline-flex items-center gap-1 font-extrabold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                              <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                              평균 {total25}/25
                            </span>
                            {it.reviews.changjun.rated && (
                              <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold">
                                창준 {getTotalScore25(it.reviews.changjun.scores)}
                              </span>
                            )}
                            {it.reviews.yunseo.rated && (
                              <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 font-bold">
                                윤서 {getTotalScore25(it.reviews.yunseo.scores)}
                              </span>
                            )}
                          </div>

                          {(it.reviews.changjun.oneLiner ||
                            it.reviews.yunseo.oneLiner) && (
                            <div className="bg-slate-50 rounded-xl p-2.5 space-y-1 text-slate-600">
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
                            </div>
                          )}
                        </div>

                        {/* Quick Research Links */}
                        <div className="flex flex-wrap gap-1">
                          {autoLinks.map((lnk) => (
                            <a
                              key={lnk.label}
                              href={lnk.url}
                              target="_blank"
                              rel="noreferrer"
                              className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-bold border ${lnk.badge}`}
                            >
                              {lnk.label}
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          ))}
                        </div>
                      </div>

                      {/* Card Footer */}
                      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                        <div className="flex items-center gap-2.5">
                          <span>
                            손품 {onlineDone}/{it.onlineChecklist.length}
                          </span>
                          <span>
                            현장 {fieldDone}/{it.fieldChecklist.length}
                          </span>
                          {it.listings.length > 0 && (
                            <span className="text-indigo-600 font-bold">
                              매물 {it.listings.length}
                            </span>
                          )}
                          {it.photos.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-slate-600 font-semibold">
                              <ImageIcon className="w-3 h-3" /> {it.photos.length}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditing(it)}
                          className="text-indigo-600 font-bold hover:underline cursor-pointer"
                        >
                          상세보기 →
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}

        {mainTab === "map" && (
          <MapView
            items={items}
            settings={settings}
            onOpenComplex={(it) => setEditing(it)}
            onOpenSettings={() => setMainTab("settings")}
          />
        )}

        {mainTab === "compare" && (
          <CompareView
            items={items}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onOpenComplex={(it) => setEditing(it)}
          />
        )}

        {mainTab === "calc" && (
          <CalculatorView
            items={items}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
          />
        )}

        {mainTab === "settings" && (
          <SettingsView
            items={items}
            settings={settings}
            activePartner={activePartner}
            cloudUserEmail={cloudUserEmail}
            cloudDisplayName={cloudDisplayName}
            syncing={syncing}
            onChangePartner={setActivePartner}
            onUpdateSettings={handleUpdateSettings}
            onOpenAuth={() => setShowAuthModal(true)}
            onSignOut={async () => {
              await signOutCouple();
              setCloudUserEmail(null);
              notify("로그아웃되었습니다. (로컬 모드로 전환)");
            }}
            onPushLocalToCloud={handlePushLocalToCloud}
            onLoadGyeonggiSeed={handleLoadGyeonggiSeed}
            onImportJsonFile={handleImportJsonFile}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 safe-pb">
        <div className="grid grid-cols-5 pt-1.5">
          {NAV_ITEMS.map((nav) => {
            const active = mainTab === nav.key;
            return (
              <button
                key={nav.key}
                type="button"
                onClick={() => setMainTab(nav.key)}
                className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-bold cursor-pointer ${
                  active ? "text-indigo-600" : "text-slate-400"
                }`}
              >
                {nav.icon}
                <span>{nav.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Detail / Edit Modal */}
      {editing && (
        <ComplexDetailModal
          initial={editing}
          activePartner={activePartner}
          cloudConnected={Boolean(cloudUserEmail)}
          onSave={handleSaveComplex}
          onClose={() => setEditing(null)}
          onNotify={notify}
        />
      )}

      {/* Supabase Auth Modal */}
      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onSuccess={() => notify("로그인 완료! 클라우드 실시간 동기화가 활성화되었습니다.")}
        />
      )}
    </div>
  );
}
