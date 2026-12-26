import {
  DEFAULT_AGENT_QUESTIONS,
  DEFAULT_FIELD_CHECKLIST,
  DEFAULT_ONLINE_CHECKLIST,
  DEFAULT_YEARLY_BUDGETS,
  SCORE_AXES,
  type AxisScores,
  type BudgetScenario,
  type HomePickComplex,
  type ScoreWeights,
  type YearlyBudgetStep,
} from "../types";

export function formatMan(man: number): string {
  if (!Number.isFinite(man) || man === 0) return "0만";
  const sign = man < 0 ? "-" : "";
  const abs = Math.abs(Math.round(man));
  if (abs >= 10000) {
    const eok = Math.floor(abs / 10000);
    const rem = abs % 10000;
    return rem === 0
      ? `${sign}${eok}억`
      : `${sign}${eok}억 ${rem.toLocaleString("ko-KR")}만`;
  }
  return `${sign}${abs.toLocaleString("ko-KR")}만`;
}

export function formatEokCompact(man: number): string {
  if (!Number.isFinite(man) || man === 0) return "0";
  const sign = man < 0 ? "-" : "";
  const abs = Math.abs(man);
  if (abs >= 10000) {
    const val = abs / 10000;
    return `${sign}${Number(val.toFixed(2))}억`;
  }
  return `${sign}${Math.round(abs).toLocaleString("ko-KR")}만`;
}

export function getAverageAxisScores(item: HomePickComplex): AxisScores {
  const cj = item.reviews.changjun;
  const ys = item.reviews.yunseo;
  const both = cj.rated && ys.rated;
  const useYsOnly = !cj.rated && ys.rated;

  const result = {} as AxisScores;
  for (const { key } of SCORE_AXES) {
    if (both) {
      result[key] = Number(((cj.scores[key] + ys.scores[key]) / 2).toFixed(1));
    } else if (useYsOnly) {
      result[key] = ys.scores[key];
    } else {
      result[key] = cj.scores[key];
    }
  }
  return result;
}

export function getTotalScore25(scores: AxisScores): number {
  const sum =
    scores.transport +
    scores.school +
    scores.env +
    scores.potential +
    scores.condition;
  return Number(sum.toFixed(1));
}

export function getWeightedScore100(
  item: HomePickComplex,
  weights: ScoreWeights
): number {
  const avg = getAverageAxisScores(item);
  const weightSum =
    weights.transport +
    weights.school +
    weights.env +
    weights.potential +
    weights.condition;
  if (weightSum <= 0) return 0;

  let acc = 0;
  for (const { key } of SCORE_AXES) {
    acc += (avg[key] / 5) * weights[key];
  }
  return Math.round((acc / weightSum) * 100);
}

export function getJeonseRatio(askingMan: number, jeonseMan: number): number {
  if (askingMan <= 0) return 0;
  return Math.round((jeonseMan / askingMan) * 100);
}

export function getGapMan(askingMan: number, jeonseMan: number): number {
  return Math.max(0, askingMan - jeonseMan);
}

export interface EntryYearInfo {
  year: number | null; // null = 마지막 목표 연도 초과 (상급지)
  key: string; // "2026" | "2027" | ... | "beyond"
  label: string;
  shortLabel: string;
  badge: string;
  hex: string;
}

const YEAR_PALETTE = [
  { badge: "bg-emerald-100 text-emerald-800 border-emerald-200", hex: "#059669" },
  { badge: "bg-teal-100 text-teal-800 border-teal-200", hex: "#0d9488" },
  { badge: "bg-sky-100 text-sky-800 border-sky-200", hex: "#0284c7" },
  { badge: "bg-indigo-100 text-indigo-800 border-indigo-200", hex: "#4f46e5" },
  { badge: "bg-violet-100 text-violet-800 border-violet-200", hex: "#7c3aed" },
];

export function getStepBudgetMan(
  step: YearlyBudgetStep,
  scenario: BudgetScenario = "base"
): number {
  if (scenario === "stress" && typeof step.stressBudgetMan === "number") {
    return step.stressBudgetMan;
  }
  return step.budgetMan;
}

export function getStepEquityMan(
  step: YearlyBudgetStep,
  scenario: BudgetScenario = "base"
): number | undefined {
  if (scenario === "stress" && typeof step.stressEquityMan === "number") {
    return step.stressEquityMan;
  }
  return step.equityMan;
}

export function getEntryYearInfo(
  askingPriceMan: number,
  yearlyBudgets: YearlyBudgetStep[] = DEFAULT_YEARLY_BUDGETS,
  scenario: BudgetScenario = "base"
): EntryYearInfo {
  const sorted = [...yearlyBudgets].sort((a, b) => a.year - b.year);
  for (let i = 0; i < sorted.length; i++) {
    const step = sorted[i];
    const limitMan = getStepBudgetMan(step, scenario);
    if (askingPriceMan <= limitMan) {
      const style = YEAR_PALETTE[Math.min(i, YEAR_PALETTE.length - 1)];
      return {
        year: step.year,
        key: String(step.year),
        label: i === 0 ? `${step.year}년 즉시 진입` : `${step.year}년 진입`,
        shortLabel: `${step.year}년`,
        badge: style.badge,
        hex: style.hex,
      };
    }
  }
  const lastYear = sorted[sorted.length - 1]?.year || 2030;
  return {
    year: null,
    key: "beyond",
    label: `${lastYear + 1}년+ 상급지`,
    shortLabel: "상급지",
    badge: "bg-rose-100 text-rose-800 border-rose-200",
    hex: "#e11d48",
  };
}

export function cleanSearchName(complexName: string): string {
  return complexName
    .replace(/\([^)]*\)/g, "")
    .replace(/\/.*$/, "")
    .trim();
}

export function getAutoResearchLinks(
  region: string,
  complexName: string,
  lat?: number,
  lng?: number
) {
  const cleanName = cleanSearchName(complexName) || complexName.trim();
  const regionShort = region.split(" ").slice(0, 2).join(" ");
  const fullQuery = `${regionShort} ${cleanName}`.trim();
  const encodedFull = encodeURIComponent(fullQuery);
  const encodedName = encodeURIComponent(cleanName);

  // Latest Naver Pay Land (fin.land.naver.com) search URL — opens search results directly!
  const naverLandUrl = `https://fin.land.naver.com/map?q=${encodedName}&search-expanded=true`;
  const naverLandCoordUrl =
    typeof lat === "number" && typeof lng === "number"
      ? `https://fin.land.naver.com/map/redirect?center=${lng}-${lat}&zoom=16`
      : null;

  return [
    {
      label: "네이버부동산",
      url: naverLandUrl,
      badge: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100",
    },
    ...(naverLandCoordUrl
      ? [
          {
            label: "네이버부동산(위치)",
            url: naverLandCoordUrl,
            badge: "bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100",
          },
        ]
      : []),
    {
      label: "호갱노노",
      url: `https://hogangnono.com/search?q=${encodedName}`,
      badge: "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100",
    },
    {
      label: "아실",
      url: `https://asil.kr/asil/index.jsp?q=${encodedName}`,
      badge: "bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100",
    },
    {
      label: "네이버지도",
      url: `https://map.naver.com/p/search/${encodedFull}`,
      badge: "bg-green-50 text-green-700 border-green-200 hover:bg-green-100",
    },
    {
      label: "카카오맵",
      url: `https://map.kakao.com/?q=${encodedFull}`,
      badge: "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100",
    },
  ];
}

export function createEmptyComplex(): HomePickComplex {
  const today = new Date().toISOString().slice(0, 10);
  return {
    id: "",
    region: "",
    complexName: "",
    status: "researching",
    askingPriceMan: 120000,
    jeonsePriceMan: 65000,
    visitDate: today,
    specs: {
      areaPyeong: "84㎡ (32평)",
      households: "",
      builtYear: "",
      far: "",
      bcr: "",
      landShare: "",
      parkingPerUnit: "",
      schoolName: "",
      commuteChangjun: "",
      commuteYunseo: "",
      heatingType: "지역난방",
    },
    reviews: {
      changjun: {
        scores: { transport: 4, school: 4, env: 4, potential: 4, condition: 3 },
        oneLiner: "",
        rated: true,
      },
      yunseo: {
        scores: { transport: 4, school: 4, env: 4, potential: 4, condition: 3 },
        oneLiner: "",
        rated: false,
      },
    },
    onlineChecklist: DEFAULT_ONLINE_CHECKLIST.map((c) => ({ ...c })),
    fieldChecklist: DEFAULT_FIELD_CHECKLIST.map((c) => ({ ...c })),
    agentQuestions: DEFAULT_AGENT_QUESTIONS.map((q) => ({ ...q })),
    listings: [],
    priceHistory: [],
    links: [],
    photos: [],
    pros: "",
    cons: "",
    memo: "",
    updatedAt: new Date().toISOString(),
  };
}

export const SEED_COMPLEXES: HomePickComplex[] = [
  {
    id: "sample-bundang-1",
    region: "경기 성남시 분당구",
    complexName: "분당 선도지구 관심 단지 (샘플)",
    status: "candidate",
    askingPriceMan: 135000,
    jeonsePriceMan: 72000,
    visitDate: new Date().toISOString().slice(0, 10),
    specs: {
      areaPyeong: "84㎡ (32평)",
      households: "1,240세대",
      builtYear: "1993년",
      far: "196%",
      bcr: "17%",
      landShare: "15.2평",
      parkingPerUnit: "1.05대",
      schoolName: "서현초 도보 5분",
      commuteChangjun: "강남역 35분 (신분당선)",
      commuteYunseo: "판교역 15분 (버스)",
      heatingType: "지역난방",
    },
    reviews: {
      changjun: {
        scores: { transport: 5, school: 5, env: 4, potential: 5, condition: 3 },
        oneLiner: "선도지구 재건축 기대감 + 강남 직주근접 최고. 주차만 아쉽.",
        rated: true,
      },
      yunseo: {
        scores: { transport: 5, school: 5, env: 5, potential: 4, condition: 2 },
        oneLiner: "탄천·공원·학군 너무 좋은데 구축 컨디션은 수리비 감안해야 할 듯!",
        rated: true,
      },
    },
    onlineChecklist: DEFAULT_ONLINE_CHECKLIST.map((c, idx) => ({
      ...c,
      checked: idx < 5,
    })),
    fieldChecklist: DEFAULT_FIELD_CHECKLIST.map((c, idx) => ({
      ...c,
      checked: idx === 0 || idx === 2 || idx === 3,
    })),
    agentQuestions: DEFAULT_AGENT_QUESTIONS.map((q) => ({ ...q })),
    listings: [
      {
        id: "lst-sample-1",
        label: "84A 중층 올수리",
        dongFloor: "105동 11층",
        askingPriceMan: 135000,
        jeonsePriceMan: 72000,
        condition: "2023년 올수리 · 확장",
        moveIn: "2027년 상반기 협의",
        agentInfo: "샘플공인중개사",
        memo: "남향 채광 우수, 초등학교 가장 가까운 로얄동",
      },
    ],
    priceHistory: [
      {
        id: "ph-1",
        date: "2026-06-15",
        askingPriceMan: 129000,
        jeonsePriceMan: 68000,
        note: "손품 첫 조사 시세",
      },
      {
        id: "ph-2",
        date: "2026-09-20",
        askingPriceMan: 132000,
        jeonsePriceMan: 70000,
        note: "선도지구 발표 후 호가 상승",
      },
      {
        id: "ph-3",
        date: "2026-12-20",
        askingPriceMan: 135000,
        jeonsePriceMan: 72000,
        note: "현재 네이버부동산 최저 호가",
      },
    ],
    links: [
      {
        id: "lnk-1",
        label: "네이버부동산 단지 홈",
        url: "https://new.land.naver.com/",
        source: "naver",
      },
    ],
    photos: [],
    pros: "신분당선·수인분당선 직주근접 우수, 학군 및 생활 인프라 완성형, 대지지분 양호",
    cons: "구축 지하주차장 미연결, 재건축 분담금 및 공사기간 변수 체크 필요",
    memo: "HomePick 샘플 카드입니다! 우측 상단 '+ 단지 추가'로 손품 단지를 등록하거나, 이 카드를 눌러 스크린샷 붙여넣기(Ctrl+V)·부부평점·시세트래킹을 체험해 보세요.",
    updatedAt: new Date().toISOString(),
  },
];

/**
 * Safely normalizes any loaded item (including legacy v1 imjang-note JSON backups)
 */
export function normalizeComplex(raw: Record<string, unknown>): HomePickComplex {
  const base = createEmptyComplex();
  const legacyChecklist = raw.checklist as Record<string, boolean> | undefined;
  const legacyScores = raw.scores as Partial<AxisScores> | undefined;
  const legacyNaverUrl = typeof raw.naverUrl === "string" ? raw.naverUrl : "";

  const statusMap: Record<string, HomePickComplex["status"]> = {
    researching: "researching",
    candidate: "candidate",
    wishlist: "researching",
    visited: "visited",
    top_pick: "top_pick",
    pass: "pass",
  };

  const specsRaw = (raw.specs as Partial<HomePickComplex["specs"]>) || {};
  const reviewsRaw = raw.reviews as HomePickComplex["reviews"] | undefined;

  const normalized: HomePickComplex = {
    ...base,
    id: String(raw.id || `hp-${Date.now()}`),
    region: String(raw.region || ""),
    complexName: String(raw.complexName || "이름 없는 단지"),
    status: statusMap[String(raw.status || "researching")] || "researching",
    lat: typeof raw.lat === "number" ? raw.lat : undefined,
    lng: typeof raw.lng === "number" ? raw.lng : undefined,
    askingPriceMan: Number(raw.askingPriceMan) || 0,
    jeonsePriceMan: Number(raw.jeonsePriceMan) || 0,
    visitDate: String(raw.visitDate || ""),
    specs: {
      ...base.specs,
      areaPyeong: String(specsRaw.areaPyeong ?? raw.areaPyeong ?? base.specs.areaPyeong),
      households: String(specsRaw.households ?? raw.households ?? ""),
      builtYear: String(specsRaw.builtYear ?? raw.builtYear ?? ""),
      far: String(specsRaw.far ?? ""),
      bcr: String(specsRaw.bcr ?? ""),
      landShare: String(specsRaw.landShare ?? ""),
      parkingPerUnit: String(specsRaw.parkingPerUnit ?? ""),
      schoolName: String(specsRaw.schoolName ?? ""),
      commuteChangjun: String(specsRaw.commuteChangjun ?? ""),
      commuteYunseo: String(specsRaw.commuteYunseo ?? ""),
      heatingType: String(specsRaw.heatingType ?? "지역난방"),
    },
    reviews: reviewsRaw
      ? {
          changjun: {
            scores: { ...base.reviews.changjun.scores, ...reviewsRaw.changjun?.scores },
            oneLiner: String(reviewsRaw.changjun?.oneLiner || ""),
            rated: Boolean(reviewsRaw.changjun?.rated),
          },
          yunseo: {
            scores: { ...base.reviews.yunseo.scores, ...reviewsRaw.yunseo?.scores },
            oneLiner: String(reviewsRaw.yunseo?.oneLiner || ""),
            rated: Boolean(reviewsRaw.yunseo?.rated),
          },
        }
      : {
          changjun: {
            scores: { ...base.reviews.changjun.scores, ...legacyScores },
            oneLiner: "",
            rated: true,
          },
          yunseo: {
            ...base.reviews.yunseo,
          },
        },
    onlineChecklist: Array.isArray(raw.onlineChecklist)
      ? (raw.onlineChecklist as HomePickComplex["onlineChecklist"])
      : base.onlineChecklist,
    fieldChecklist: Array.isArray(raw.fieldChecklist)
      ? (raw.fieldChecklist as HomePickComplex["fieldChecklist"])
      : legacyChecklist
      ? base.fieldChecklist.map((c) => {
          const mapKey: Record<string, string> = {
            "fd-sun": "southFacing",
            "fd-park": "undergroundParking",
            "fd-schoolwalk": "goodSchoolWalk",
            "fd-flat": "flatTerrain",
            "fd-quiet": "quietEnv",
            "fd-mgmt": "goodManagement",
            "fd-royal": "royalDongChecked",
          };
          return { ...c, checked: Boolean(legacyChecklist[mapKey[c.id]]) };
        })
      : base.fieldChecklist,
    agentQuestions: Array.isArray(raw.agentQuestions)
      ? (raw.agentQuestions as HomePickComplex["agentQuestions"])
      : base.agentQuestions,
    listings: Array.isArray(raw.listings)
      ? (raw.listings as HomePickComplex["listings"])
      : [],
    priceHistory: Array.isArray(raw.priceHistory)
      ? (raw.priceHistory as HomePickComplex["priceHistory"])
      : [],
    links: Array.isArray(raw.links)
      ? (raw.links as HomePickComplex["links"])
      : legacyNaverUrl
      ? [
          {
            id: "lnk-legacy",
            label: "저장된 매물 링크",
            url: legacyNaverUrl,
            source: legacyNaverUrl.includes("hogang") ? "hogang" : "naver",
          },
        ]
      : [],
    photos: Array.isArray(raw.photos)
      ? (raw.photos as HomePickComplex["photos"])
      : [],
    pros: String(raw.pros || ""),
    cons: String(raw.cons || ""),
    memo: String(raw.memo || ""),
    updatedAt: String(raw.updatedAt || new Date().toISOString()),
    updatedBy: typeof raw.updatedBy === "string" ? raw.updatedBy : undefined,
  };

  return normalized;
}
