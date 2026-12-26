export type VisitStatus =
  | "researching" // 손품 조사중
  | "candidate" // 임장 후보
  | "visited" // 임장 완료
  | "top_pick" // 최종 픽
  | "pass"; // 보류/패스

export type PartnerKey = "changjun" | "yunseo";

export type ScoreAxis = "transport" | "school" | "env" | "potential" | "condition";

export type AxisScores = Record<ScoreAxis, number>;

export interface PartnerReview {
  scores: AxisScores;
  oneLiner: string;
  rated: boolean;
}

export interface ComplexSpecs {
  areaPyeong: string; // 예: 84㎡ (32평)
  households: string; // 예: 1,200세대
  builtYear: string; // 예: 2018년
  far: string; // 용적률 예: 215%
  bcr: string; // 건폐율 예: 18%
  landShare: string; // 대지지분 예: 14.5평
  parkingPerUnit: string; // 세대당 주차대수 예: 1.4대
  schoolName: string; // 배정 초등학교 예: 서현초 도보 5분
  commuteChangjun: string; // 창준 출퇴근 소요시간
  commuteYunseo: string; // 윤서 출퇴근 소요시간
  heatingType: string; // 난방방식 예: 지역난방
}

export interface CheckItem {
  id: string;
  label: string;
  checked: boolean;
}

export interface AgentQuestion {
  id: string;
  question: string;
  answer: string;
}

export interface UnitListing {
  id: string;
  label: string; // 예: 84A 로얄동 중층
  dongFloor: string; // 예: 105동 12층
  askingPriceMan: number;
  jeonsePriceMan: number;
  condition: string; // 예: 올수리 / 기본형 / 확장완료
  moveIn: string; // 예: 2027.03 입주가능 / 전세끼고
  agentInfo: string; // 예: ○○공인중개사 031-...
  memo: string;
}

export interface PricePoint {
  id: string;
  date: string; // YYYY-MM-DD
  askingPriceMan: number;
  jeonsePriceMan: number;
  note: string;
}

export type LinkSource =
  | "naver"
  | "hogang"
  | "asil"
  | "kakao"
  | "youtube"
  | "blog"
  | "other";

export interface SavedLink {
  id: string;
  label: string;
  url: string;
  source: LinkSource;
}

export type PhotoTag = "market" | "layout" | "exterior" | "interior" | "other";

export interface PhotoItem {
  id: string;
  storagePath?: string; // Supabase Storage path
  dataUrl?: string; // Local preview / offline fallback
  tag: PhotoTag;
  caption: string;
  uploadedAt: string;
}

export interface HomePickComplex {
  id: string;
  region: string;
  complexName: string;
  status: VisitStatus;
  lat?: number;
  lng?: number;
  askingPriceMan: number; // 대표 매매가 (만 원)
  jeonsePriceMan: number; // 대표 전세가 (만 원)
  visitDate: string; // 임장 예정일 또는 완료일
  specs: ComplexSpecs;
  reviews: Record<PartnerKey, PartnerReview>;
  onlineChecklist: CheckItem[]; // 손품 체크리스트
  fieldChecklist: CheckItem[]; // 현장 임장 체크리스트
  agentQuestions: AgentQuestion[]; // 부동산 소장님 질문 리스트
  listings: UnitListing[]; // 단지 내 관심 매물들
  priceHistory: PricePoint[]; // 시세 변동 트래킹
  links: SavedLink[]; // 저장한 외부 링크들
  photos: PhotoItem[]; // 호갱노노 캡처 / 현장 사진
  pros: string;
  cons: string;
  memo: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface BudgetConfig {
  targetYear: number;
  baseBudgetMan: number; // 기본안 목표 매수가 (만 원)
  stressBudgetMan: number; // 보수안(75%) 목표 매수가 (만 원)
  cashAvailableMan: number; // 보유 가용 현금 (만 원)
  interiorCostMan: number; // 인테리어/수리 예상비 (만 원)
  movingEtcCostMan: number; // 이사·등기·기타 부대비용 (만 원)
}

export interface LoanConfig {
  ltvPercent: number; // LTV (%)
  interestRate: number; // 연 금리 (%)
  termYears: number; // 대출 만기 (년)
  maxLoanMan: number; // DSR/정책 기준 최대 대출 한도 (만 원)
}

export type ScoreWeights = Record<ScoreAxis, number>;

export interface YearlyBudgetStep {
  year: number;
  budgetMan: number; // 기본안(100%) 매수 가능 집값 (만 원)
  stressBudgetMan?: number; // 보수안(75%) 매수 가능 집값 (만 원)
  equityMan?: number; // 기본안 가용 자기자본 (만 원)
  stressEquityMan?: number; // 보수안 가용 자기자본 (만 원)
}

export type BudgetScenario = "base" | "stress";

export interface HomePickSettings {
  budget: BudgetConfig;
  loan: LoanConfig;
  weights: ScoreWeights;
  yearlyBudgets: YearlyBudgetStep[]; // 연도별 진입 가능 예산 로드맵
  budgetScenario?: BudgetScenario; // 기본안(100%) vs 보수안(75%)
  syncedFromWealthAt?: string; // couple-wealth 시뮬레이션 동기화 시각
  naverMapClientId?: string; // 네이버 클라우드 플랫폼 Maps Client ID (선택)
}

export const PARTNER_LABELS: Record<PartnerKey, { name: string; badge: string; dot: string }> = {
  changjun: {
    name: "창준",
    badge: "bg-indigo-100 text-indigo-800 border-indigo-200",
    dot: "bg-indigo-500",
  },
  yunseo: {
    name: "윤서",
    badge: "bg-rose-100 text-rose-800 border-rose-200",
    dot: "bg-rose-500",
  },
};

export const SCORE_AXES: Array<{ key: ScoreAxis; label: string; short: string }> = [
  { key: "transport", label: "교통·직주", short: "교통" },
  { key: "school", label: "학군·육아", short: "학군" },
  { key: "env", label: "환경·인프라", short: "환경" },
  { key: "potential", label: "호재·미래가치", short: "호재" },
  { key: "condition", label: "단지 컨디션", short: "컨디션" },
];

export const STATUS_META: Record<
  VisitStatus,
  { label: string; badge: string; accent: string }
> = {
  researching: {
    label: "손품 조사중",
    badge: "bg-sky-100 text-sky-800",
    accent: "border-sky-200",
  },
  candidate: {
    label: "임장 후보",
    badge: "bg-amber-100 text-amber-800",
    accent: "border-amber-200",
  },
  visited: {
    label: "임장 완료",
    badge: "bg-emerald-100 text-emerald-800",
    accent: "border-emerald-200",
  },
  top_pick: {
    label: "최종 픽",
    badge: "bg-indigo-100 text-indigo-800",
    accent: "border-indigo-300",
  },
  pass: {
    label: "보류/패스",
    badge: "bg-slate-100 text-slate-500",
    accent: "border-slate-200",
  },
};

export const PHOTO_TAG_LABELS: Record<PhotoTag, string> = {
  market: "시세·호갱노노",
  layout: "배치도·평면도",
  exterior: "단지 외관·뷰",
  interior: "주차·내부",
  other: "기타 메모",
};

export const LINK_SOURCE_LABELS: Record<LinkSource, string> = {
  naver: "네이버부동산",
  hogang: "호갱노노",
  asil: "아실",
  kakao: "카카오맵",
  youtube: "유튜브",
  blog: "블로그·카페",
  other: "기타 링크",
};

export const DEFAULT_ONLINE_CHECKLIST: CheckItem[] = [
  { id: "on-commute", label: "네이버지도 출퇴근 경로·시간 확인", checked: false },
  { id: "on-price", label: "최근 6개월 실거래가 vs 현재 호가 괴리 체크", checked: false },
  { id: "on-supply", label: "인근 3년 입주물량(아실) 확인", checked: false },
  { id: "on-school", label: "배정 초·중학교 및 학원가 거리 확인", checked: false },
  { id: "on-layout", label: "로얄동·선호 평면도(판상형/타워형) 파악", checked: false },
  { id: "on-dev", label: "재건축/리모델링·GTX 등 개발호재 체크", checked: false },
  { id: "on-roadview", label: "카카오맵 로드뷰로 주변 상권·언덕 확인", checked: false },
];

export const DEFAULT_FIELD_CHECKLIST: CheckItem[] = [
  { id: "fd-sun", label: "남향·채광 및 동간거리 쾌적", checked: false },
  { id: "fd-park", label: "지하주차장 엘베 연결·주차 여유", checked: false },
  { id: "fd-schoolwalk", label: "초품아·안전 통학로(큰길 횡단 없음)", checked: false },
  { id: "fd-flat", label: "평지(경사 적음) 및 유모차 이동 편리", checked: false },
  { id: "fd-quiet", label: "도로·철도·항공 소음 적음", checked: false },
  { id: "fd-mgmt", label: "단지 조경·청결·커뮤니티 관리 우수", checked: false },
  { id: "fd-royal", label: "로얄동·기피동 현장 직접 확인 완료", checked: false },
];

export const DEFAULT_AGENT_QUESTIONS: AgentQuestion[] = [
  { id: "aq-1", question: "요즘 실제 거래되는 급매 가격대와 매도자 분위기는 어떤가요?", answer: "" },
  { id: "aq-2", question: "이 단지에서 가장 선호하는 로얄동/라인과 피해야 할 동은 어디인가요?", answer: "" },
  { id: "aq-3", question: "전세 수요(학군/직장인)는 꾸준한 편인가요? 공실 리스크는?", answer: "" },
  { id: "aq-4", question: "주차난(밤 시간대 이중주차)이나 누수/층간소음 이슈는 없나요?", answer: "" },
];

// couple-wealth 내 집 마련 시뮬레이터 실측 기준 (2026.12 DB 기준 · 대출 5억 / 부대비 3.5% 반영)
export const DEFAULT_YEARLY_BUDGETS: YearlyBudgetStep[] = [
  {
    year: 2026,
    budgetMan: 56154,
    stressBudgetMan: 56154,
    equityMan: 8119,
    stressEquityMan: 8119,
  },
  {
    year: 2027,
    budgetMan: 65603,
    stressBudgetMan: 64173,
    equityMan: 17899,
    stressEquityMan: 16419,
  },
  {
    year: 2028,
    budgetMan: 94925,
    stressBudgetMan: 87427,
    equityMan: 48247,
    stressEquityMan: 40487,
  },
  {
    year: 2029,
    budgetMan: 130533,
    stressBudgetMan: 115831,
    equityMan: 85102,
    stressEquityMan: 69885,
  },
  {
    year: 2030,
    budgetMan: 165446,
    stressBudgetMan: 143186,
    equityMan: 121237,
    stressEquityMan: 98197,
  },
];

export const DEFAULT_SETTINGS: HomePickSettings = {
  budget: {
    targetYear: 2029,
    baseBudgetMan: 130533, // 13억 533만 (couple-wealth 2029년 기본안)
    stressBudgetMan: 115831, // 11억 5,831만 (couple-wealth 2029년 75% 보수안)
    cashAvailableMan: 85102, // 8억 5,102만 (2029년 말 가용 자기자본)
    interiorCostMan: 3000, // 3,000만
    movingEtcCostMan: 500, // 500만
  },
  loan: {
    ltvPercent: 70,
    interestRate: 4.0,
    termYears: 30,
    maxLoanMan: 50000, // 5억 (couple-wealth 사내대출/주담대 기준)
  },
  weights: {
    transport: 25,
    school: 25,
    env: 20,
    potential: 15,
    condition: 15,
  },
  yearlyBudgets: DEFAULT_YEARLY_BUDGETS,
  budgetScenario: "base",
  syncedFromWealthAt: "2026-12-26 (couple-wealth 실측 반영)",
};
