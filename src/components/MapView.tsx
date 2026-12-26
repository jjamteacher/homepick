import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  ExternalLink,
  MapPin,
  Navigation,
  Pencil,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  X,
} from "lucide-react";
import {
  STATUS_META,
  type HomePickComplex,
  type HomePickSettings,
} from "../types";
import {
  formatEokCompact,
  formatMan,
  getAutoResearchLinks,
  getEntryYearInfo,
  getGapMan,
  getJeonseRatio,
  getStepBudgetMan,
  getWeightedScore100,
} from "../lib/format";

interface MapViewProps {
  items: HomePickComplex[];
  settings: HomePickSettings;
  onOpenComplex: (item: HomePickComplex) => void;
  onOpenSettings: () => void;
}

const DISTRICT_CENTERS: Array<{
  key: string;
  label: string;
  match: (region: string) => boolean;
  lat: number;
  lng: number;
  zoom: number;
}> = [
  { key: "all", label: "전체 권역", match: () => true, lat: 37.31, lng: 127.08, zoom: 11 },
  { key: "분당", label: "성남 분당", match: (r) => r.includes("분당"), lat: 37.375, lng: 127.12, zoom: 13 },
  { key: "수지구", label: "용인 수지", match: (r) => r.includes("수지구"), lat: 37.326, lng: 127.095, zoom: 13 },
  { key: "기흥구", label: "용인 기흥", match: (r) => r.includes("기흥구"), lat: 37.274, lng: 127.105, zoom: 13 },
  { key: "영통구", label: "수원 영통", match: (r) => r.includes("영통구"), lat: 37.262, lng: 127.055, zoom: 13 },
  { key: "동탄2", label: "화성 동탄2", match: (r) => r.includes("동탄2"), lat: 37.19, lng: 127.102, zoom: 13 },
  {
    key: "성남·위례",
    label: "성남·위례",
    match: (r) => r.includes("수정구") || r.includes("중원구") || r.includes("위례"),
    lat: 37.454,
    lng: 127.15,
    zoom: 13,
  },
  { key: "서울", label: "서울(송파·성동·강동)", match: (r) => r.includes("서울"), lat: 37.53, lng: 127.1, zoom: 12 },
  { key: "권선구", label: "수원 권선", match: (r) => r.includes("권선구"), lat: 37.255, lng: 127.0, zoom: 13 },
];

const COUPLE_LANDMARKS = [
  {
    id: "lm-yunseo",
    label: "🩷 윤서 직장 · 수내역",
    lat: 37.3785,
    lng: 127.1143,
    bg: "#db2777",
  },
  {
    id: "lm-cj-hs",
    label: "🔵 창준 직장 · 삼성 화성",
    lat: 37.2116,
    lng: 127.0772,
    bg: "#1d4ed8",
  },
  {
    id: "lm-cj-pt",
    label: "🔵 창준 직장 · 삼성 평택",
    lat: 37.0226,
    lng: 127.0645,
    bg: "#1e40af",
  },
  {
    id: "lm-current",
    label: "🏠 현재 집 · 매탄권선 리버파크",
    lat: 37.2528,
    lng: 127.0398,
    bg: "#0f172a",
  },
];

function getLandmarkHtml(label: string, bg: string) {
  return `
    <div style="
      display:inline-flex;align-items:center;
      background:${bg};color:#fff;
      border:2px solid #fff;border-radius:999px;
      padding:3px 9px;font-size:11px;font-weight:900;
      box-shadow:0 4px 12px rgba(15,23,42,0.35);
      white-space:nowrap;
      font-family:Pretendard, -apple-system, sans-serif;
    ">${label}</div>
  `;
}

declare global {
  interface Window {
    navermap_authFailure?: () => void;
    naver?: {
      maps?: {
        Map: new (el: HTMLElement, opts: Record<string, unknown>) => {
          setCenter: (latLng: unknown) => void;
          setZoom: (z: number) => void;
          destroy?: () => void;
        };
        LatLng: new (lat: number, lng: number) => unknown;
        Marker: new (opts: Record<string, unknown>) => {
          setMap: (map: unknown) => void;
        };
        Event: {
          addListener: (target: unknown, event: string, cb: () => void) => void;
        };
      };
    };
  }
}

function getPinStyle(
  item: HomePickComplex,
  settings: HomePickSettings,
  selected: boolean
) {
  const entry = getEntryYearInfo(
    item.askingPriceMan,
    settings.yearlyBudgets,
    settings.budgetScenario || "base"
  );
  const bg = entry.hex;
  const ring = selected
    ? "0 0 0 3px #0f172a, 0 8px 18px rgba(15,23,42,0.35)"
    : "0 3px 10px rgba(15,23,42,0.22)";
  const scale = selected ? "scale(1.08)" : "scale(1)";

  const priceTxt = formatEokCompact(item.askingPriceMan);
  const shortName =
    item.complexName.length > 8
      ? `${item.complexName.slice(0, 8)}…`
      : item.complexName;

  return `
    <div style="
      display:inline-flex;
      flex-direction:column;
      align-items:center;
      transform:${scale};
      transition:transform 140ms ease;
      cursor:pointer;
      font-family:Pretendard, -apple-system, sans-serif;
    ">
      <div style="
        background:${bg};
        color:#fff;
        border:2px solid #fff;
        border-radius:12px;
        padding:3px 8px;
        box-shadow:${ring};
        white-space:nowrap;
        line-height:1.2;
        text-align:center;
      ">
        <div style="font-size:11px;font-weight:800;letter-spacing:-0.02em;">
          ${entry.shortLabel} · ${priceTxt}
        </div>
        <div style="font-size:10px;font-weight:600;opacity:.92;margin-top:1px;">
          ${shortName}
        </div>
      </div>
      <div style="
        width:0;height:0;
        border-left:6px solid transparent;
        border-right:6px solid transparent;
        border-top:6px solid ${bg};
        margin-top:-1px;
      "></div>
    </div>
  `;
}

export default function MapView({
  items,
  settings,
  onOpenComplex,
  onOpenSettings,
}: MapViewProps) {
  const [district, setDistrict] = useState<string>("all");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [showLandmarks, setShowLandmarks] = useState<boolean>(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [naverReady, setNaverReady] = useState<boolean>(false);
  const [naverFailed, setNaverFailed] = useState<boolean>(false);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const leafletMarkersRef = useRef<L.LayerGroup | null>(null);
  const naverMapRef = useRef<{
    setCenter: (latLng: unknown) => void;
    setZoom: (z: number) => void;
    destroy?: () => void;
  } | null>(null);
  const naverMarkersRef = useRef<Array<{ setMap: (m: unknown) => void }>>([]);

  const rawNaverKey = (settings.naverMapClientId || "").trim();
  const isInvalidKeyFormat =
    rawNaverKey.length > 0 && (rawNaverKey.includes("@") || /\s/.test(rawNaverKey));
  const naverClientId = isInvalidKeyFormat ? "" : rawNaverKey;
  const useNaver = Boolean(naverClientId) && naverReady && !naverFailed;

  // Dynamically load Naver Maps JS v3 (latest ncpKeyId parameter) with safe auth-failure fallback
  useEffect(() => {
    if (!naverClientId) {
      setNaverReady(false);
      setNaverFailed(false);
      return;
    }

    window.navermap_authFailure = () => {
      setNaverFailed(true);
      setNaverReady(false);
    };

    const scriptId = "homepick-naver-maps-sdk";
    const existing = document.getElementById(scriptId) as HTMLScriptElement | null;
    const expectedSrc = `https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=${encodeURIComponent(
      naverClientId
    )}`;

    if (existing && existing.src === expectedSrc && window.naver?.maps) {
      setNaverReady(true);
      setNaverFailed(false);
      return;
    }
    if (existing) existing.remove();

    setNaverReady(false);
    setNaverFailed(false);

    const script = document.createElement("script");
    script.id = scriptId;
    script.src = expectedSrc;
    script.async = true;
    script.onload = () => {
      if (window.naver?.maps) {
        setNaverReady(true);
      } else {
        setNaverFailed(true);
      }
    };
    script.onerror = () => setNaverFailed(true);
    document.head.appendChild(script);
  }, [naverClientId]);

  const scenario = settings.budgetScenario || "base";

  const mappedItems = useMemo(() => {
    const activeDistrict =
      DISTRICT_CENTERS.find((d) => d.key === district) || DISTRICT_CENTERS[0];
    return items.filter((it) => {
      if (typeof it.lat !== "number" || typeof it.lng !== "number") return false;
      if (!activeDistrict.match(it.region)) return false;
      if (yearFilter !== "all") {
        const entry = getEntryYearInfo(
          it.askingPriceMan,
          settings.yearlyBudgets,
          scenario
        );
        if (entry.key !== yearFilter) return false;
      }
      return true;
    });
  }, [items, district, yearFilter, settings.yearlyBudgets, scenario]);

  const unmappedCount = useMemo(
    () =>
      items.filter(
        (it) => typeof it.lat !== "number" || typeof it.lng !== "number"
      ).length,
    [items]
  );

  const selectedComplex = useMemo(
    () => mappedItems.find((i) => i.id === selectedId) || null,
    [mappedItems, selectedId]
  );

  // Initialize & sync Map (Naver Maps OR Leaflet OSM Korean labels)
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    const targetCenter =
      DISTRICT_CENTERS.find((d) => d.key === district) || DISTRICT_CENTERS[0];

    // Cleanup previous engine if switching
    if (useNaver && leafletMapRef.current) {
      leafletMapRef.current.remove();
      leafletMapRef.current = null;
      leafletMarkersRef.current = null;
    }
    if (!useNaver && naverMapRef.current) {
      naverMapRef.current.destroy?.();
      naverMapRef.current = null;
      naverMarkersRef.current = [];
      container.innerHTML = "";
    }

    if (useNaver && window.naver?.maps) {
      try {
        const nm = window.naver.maps;
        if (!naverMapRef.current) {
          naverMapRef.current = new nm.Map(container, {
            center: new nm.LatLng(targetCenter.lat, targetCenter.lng),
            zoom: targetCenter.zoom,
            zoomControl: true,
          });
        } else {
          naverMapRef.current.setCenter(
            new nm.LatLng(targetCenter.lat, targetCenter.lng)
          );
          naverMapRef.current.setZoom(targetCenter.zoom);
        }

        // Clear old markers
        for (const m of naverMarkersRef.current) m.setMap(null);
        naverMarkersRef.current = [];

        for (const it of mappedItems) {
          if (typeof it.lat !== "number" || typeof it.lng !== "number") continue;
          const marker = new nm.Marker({
            position: new nm.LatLng(it.lat, it.lng),
            map: naverMapRef.current,
            icon: {
              content: getPinStyle(it, settings, it.id === selectedId),
              anchor: { x: 55, y: 42 },
            },
          });
          nm.Event.addListener(marker, "click", () => {
            setSelectedId(it.id);
          });
          naverMarkersRef.current.push(marker);
        }

        if (showLandmarks) {
          for (const lm of COUPLE_LANDMARKS) {
            const lmMarker = new nm.Marker({
              position: new nm.LatLng(lm.lat, lm.lng),
              map: naverMapRef.current,
              zIndex: 1500,
              icon: {
                content: getLandmarkHtml(lm.label, lm.bg),
                anchor: { x: 75, y: 14 },
              },
            });
            naverMarkersRef.current.push(lmMarker);
          }
        }
        return;
      } catch {
        setNaverFailed(true);
        return;
      }
    }

    // Default: Leaflet + OpenStreetMap (Korean labels, zero API key required!)
    if (!leafletMapRef.current) {
      const map = L.map(container, {
        center: [targetCenter.lat, targetCenter.lng],
        zoom: targetCenter.zoom,
        zoomControl: true,
      });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(map);
      leafletMapRef.current = map;
      leafletMarkersRef.current = L.layerGroup().addTo(map);
    }

    const map = leafletMapRef.current;
    const group = leafletMarkersRef.current;
    if (!group) return;

    group.clearLayers();
    for (const it of mappedItems) {
      if (typeof it.lat !== "number" || typeof it.lng !== "number") continue;
      const icon = L.divIcon({
        className: "homepick-map-pin",
        html: getPinStyle(it, settings, it.id === selectedId),
        iconSize: [110, 44],
        iconAnchor: [55, 44],
      });
      const marker = L.marker([it.lat, it.lng], {
        icon,
        zIndexOffset: it.id === selectedId ? 1000 : 0,
      });
      marker.on("click", () => setSelectedId(it.id));
      marker.addTo(group);
    }

    if (showLandmarks) {
      for (const lm of COUPLE_LANDMARKS) {
        const lmIcon = L.divIcon({
          className: "homepick-map-pin",
          html: getLandmarkHtml(lm.label, lm.bg),
          iconSize: [160, 28],
          iconAnchor: [80, 14],
        });
        L.marker([lm.lat, lm.lng], {
          icon: lmIcon,
          zIndexOffset: 2000,
          interactive: false,
        }).addTo(group);
      }
    }

    map.setView([targetCenter.lat, targetCenter.lng], targetCenter.zoom, {
      animate: true,
    });
  }, [useNaver, mappedItems, district, selectedId, settings, showLandmarks]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
      if (naverMapRef.current) {
        naverMapRef.current.destroy?.();
        naverMapRef.current = null;
      }
    };
  }, []);

  return (
    <div className="space-y-3">
      {/* District & Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                우리 부부 후보 단지 지도 ({mappedItems.length}곳)
              </h2>
              <p className="text-[11px] text-slate-500">
                {useNaver
                  ? "네이버 지도 API 연동 중"
                  : "한국어 기본 지도 · 핀 클릭 시 네이버지도/네이버부동산 바로 열기"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <label className="inline-flex items-center gap-1.5 font-bold text-slate-700 bg-slate-100 px-2.5 py-1.5 rounded-xl cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showLandmarks}
                onChange={(e) => setShowLandmarks(e.target.checked)}
                className="accent-indigo-600"
              />
              직장·현재집 핀
            </label>
            {!useNaver && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold hover:bg-emerald-100 cursor-pointer"
                title="네이버 클라우드 플랫폼 Client ID가 있으면 네이티브 네이버 지도로 전환할 수 있어요"
              >
                네이버지도 키 연동
              </button>
            )}
          </div>
        </div>

        {/* District Quick Jump Pills */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {DISTRICT_CENTERS.map((d) => (
            <button
              key={d.key}
              type="button"
              onClick={() => {
                setDistrict(d.key);
                setSelectedId(null);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                district === d.key
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        {/* Year-by-year Entry Filter Pills (also acts as Color Legend) */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
          <button
            type="button"
            onClick={() => setYearFilter("all")}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer border transition ${
              yearFilter === "all"
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            전체 연도
          </button>
          {settings.yearlyBudgets.map((yb) => {
            const limitMan = getStepBudgetMan(yb, scenario);
            const info = getEntryYearInfo(
              limitMan,
              settings.yearlyBudgets,
              scenario
            );
            const active = yearFilter === String(yb.year);
            return (
              <button
                key={yb.year}
                type="button"
                onClick={() => setYearFilter(String(yb.year))}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer border inline-flex items-center gap-1.5 transition ${
                  active
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: info.hex }}
                />
                {yb.year}년 (≤{formatEokCompact(limitMan)})
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setYearFilter("beyond")}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer border inline-flex items-center gap-1.5 transition ${
              yearFilter === "beyond"
                ? "bg-rose-600 text-white border-rose-600"
                : "bg-white text-rose-700 border-rose-200 hover:bg-rose-50"
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" />
            상급지
          </button>
          {unmappedCount > 0 && (
            <span className="text-[11px] text-slate-400 self-center ml-1">
              · 좌표 미입력 {unmappedCount}곳
            </span>
          )}
        </div>

        {(isInvalidKeyFormat || naverFailed) && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <span>
              {isInvalidKeyFormat
                ? "네이버 이메일이 아닌 네이버 클라우드 플랫폼(NCP) Maps Client ID(영문·숫자 10자리)를 입력해야 합니다. 현재 기본 지도로 표시 중입니다."
                : "네이버 지도 인증에 실패해 기본 지도로 자동 전환되었습니다. NCP 콘솔에서 Web Dynamic Map 선택 및 URL(https://jjamteacher.github.io) 등록 여부를 확인해 주세요."}
            </span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="font-extrabold text-amber-800 underline cursor-pointer shrink-0"
            >
              설정 수정
            </button>
          </div>
        )}
      </div>

      {/* Interactive Map Canvas */}
      <div className="relative bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div
          ref={mapContainerRef}
          className="w-full h-[58vh] min-h-[380px] max-h-[620px] z-0"
        />

        {/* Selected Complex Floating Drawer Card */}
        {selectedComplex && (
          <div className="absolute bottom-3 inset-x-3 z-[400] bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl p-4 shadow-2xl space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                      getEntryYearInfo(
                        selectedComplex.askingPriceMan,
                        settings.yearlyBudgets,
                        scenario
                      ).badge
                    }`}
                  >
                    {
                      getEntryYearInfo(
                        selectedComplex.askingPriceMan,
                        settings.yearlyBudgets,
                        scenario
                      ).label
                    }
                  </span>
                  <span
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                      STATUS_META[selectedComplex.status].badge
                    }`}
                  >
                    {STATUS_META[selectedComplex.status].label}
                  </span>
                  <span className="text-[11px] font-extrabold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full">
                    가중치 {getWeightedScore100(selectedComplex, settings.weights)}점
                  </span>
                  <span className="text-xs text-slate-400 truncate">
                    {selectedComplex.region}
                  </span>
                </div>
                <h3 className="text-base font-black text-slate-900 mt-0.5 truncate">
                  {selectedComplex.complexName}
                </h3>
                <div className="text-[11px] text-slate-500">
                  {selectedComplex.specs.areaPyeong} · {selectedComplex.specs.households} ·{" "}
                  {selectedComplex.specs.builtYear} · 주차{" "}
                  {selectedComplex.specs.parkingPerUnit || "-"}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 rounded-xl px-3 py-2 text-xs tabular-nums">
              <div className="space-x-2">
                <span className="font-black text-slate-900">
                  매매 {formatMan(selectedComplex.askingPriceMan)}
                </span>
                <span className="text-slate-500">
                  전세 {formatMan(selectedComplex.jeonsePriceMan)} (
                  {getJeonseRatio(
                    selectedComplex.askingPriceMan,
                    selectedComplex.jeonsePriceMan
                  )}
                  %)
                </span>
                <span className="font-bold text-indigo-700">
                  갭{" "}
                  {formatMan(
                    getGapMan(
                      selectedComplex.askingPriceMan,
                      selectedComplex.jeonsePriceMan
                    )
                  )}
                </span>
              </div>

              {selectedComplex.askingPriceMan <= settings.budget.stressBudgetMan ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-[11px]">
                  <CheckCircle2 className="w-3.5 h-3.5" /> 보수안 여유
                </span>
              ) : selectedComplex.askingPriceMan <= settings.budget.baseBudgetMan ? (
                <span className="inline-flex items-center gap-1 text-indigo-700 font-bold text-[11px]">
                  <CheckCircle2 className="w-3.5 h-3.5" /> 기본안 가능
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-rose-600 font-bold text-[11px]">
                  <AlertTriangle className="w-3.5 h-3.5" />{" "}
                  {formatMan(
                    selectedComplex.askingPriceMan - settings.budget.baseBudgetMan
                  )}{" "}
                  부족
                </span>
              )}
            </div>

            {(selectedComplex.specs.commuteChangjun ||
              selectedComplex.specs.commuteYunseo) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] bg-indigo-50/50 border border-indigo-100 rounded-xl px-3 py-2">
                {selectedComplex.specs.commuteChangjun && (
                  <div className="text-slate-700">
                    <strong className="text-indigo-700">창준(화성/평택):</strong>{" "}
                    {selectedComplex.specs.commuteChangjun}
                  </div>
                )}
                {selectedComplex.specs.commuteYunseo && (
                  <div className="text-slate-700">
                    <strong className="text-rose-600">윤서(수내역):</strong>{" "}
                    {selectedComplex.specs.commuteYunseo}
                  </div>
                )}
              </div>
            )}

            {selectedComplex.pros && (
              <p className="text-xs text-slate-600 line-clamp-2">
                <strong className="text-emerald-700">포인트:</strong>{" "}
                {selectedComplex.pros}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => onOpenComplex(selectedComplex)}
                className="inline-flex items-center gap-1 bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold px-3 py-1.5 rounded-xl cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" /> 상세·평점·캡처
              </button>
              <a
                href={`https://map.naver.com/p/search/${encodeURIComponent(
                  `${selectedComplex.region} ${selectedComplex.complexName}`
                )}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold px-3 py-1.5 rounded-xl"
              >
                <Navigation className="w-3.5 h-3.5" /> 네이버 지도
              </a>
              {getAutoResearchLinks(
                selectedComplex.region,
                selectedComplex.complexName,
                selectedComplex.lat,
                selectedComplex.lng
              )
                .slice(0, 3)
                .map((lnk) => (
                  <a
                    key={lnk.label}
                    href={lnk.url}
                    target="_blank"
                    rel="noreferrer"
                    className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-xl border ${lnk.badge}`}
                  >
                    {lnk.label}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
            </div>
          </div>
        )}
      </div>

      {/* Quick Hint */}
      <div className="text-[11px] text-slate-400 flex items-center gap-1.5 px-1">
        <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
        <span>
          각 핀을 누르면 <strong>네이버 지도</strong>·<strong>네이버부동산</strong>·
          <strong>호갱노노</strong>로 바로 이동하거나 부부 평점을 남길 수 있습니다.
        </span>
      </div>
    </div>
  );
}
