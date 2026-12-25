import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Check,
  ExternalLink,
  Plus,
  Trash2,
  Camera,
  ClipboardPaste,
  Link as LinkIcon,
  TrendingUp,
  Building2,
  Heart,
  MapPin,
  Image as ImageIcon,
  Loader2,
} from "lucide-react";
import {
  LINK_SOURCE_LABELS,
  PARTNER_LABELS,
  PHOTO_TAG_LABELS,
  SCORE_AXES,
  type HomePickComplex,
  type LinkSource,
  type PartnerKey,
  type PhotoItem,
  type PhotoTag,
  type VisitStatus,
} from "../types";
import {
  formatMan,
  getAutoResearchLinks,
  getGapMan,
  getJeonseRatio,
  getTotalScore25,
} from "../lib/format";
import {
  compressImageFile,
  deleteComplexPhoto,
  uploadComplexPhoto,
} from "../lib/supabase";
import RadarChart from "./RadarChart";
import PriceChart from "./PriceChart";
import PhotoThumb from "./PhotoThumb";

interface ComplexDetailModalProps {
  initial: HomePickComplex;
  activePartner: PartnerKey;
  cloudConnected: boolean;
  onSave: (item: HomePickComplex) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

type ModalTab = "research" | "ratings" | "field" | "media";

export default function ComplexDetailModal({
  initial,
  activePartner,
  cloudConnected,
  onSave,
  onClose,
  onNotify,
}: ComplexDetailModalProps) {
  const [draft, setDraft] = useState<HomePickComplex>(initial);
  const [tab, setTab] = useState<ModalTab>("research");
  const [ratingPartner, setRatingPartner] = useState<PartnerKey>(activePartner);

  // Quick add states
  const [newOnlineCheck, setNewOnlineCheck] = useState("");
  const [newFieldCheck, setNewFieldCheck] = useState("");
  const [newLinkLabel, setNewLinkLabel] = useState("");
  const [newLinkUrl, setNewLinkUrl] = useState("");
  const [newLinkSource, setNewLinkSource] = useState<LinkSource>("naver");
  const [newPhotoTag, setNewPhotoTag] = useState<PhotoTag>("market");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // New price point state
  const [newPriceDate, setNewPriceDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [newPriceAsk, setNewPriceAsk] = useState(initial.askingPriceMan);
  const [newPriceJeonse, setNewPriceJeonse] = useState(initial.jeonsePriceMan);
  const [newPriceNote, setNewPriceNote] = useState("");

  // New listing state
  const [newListingLabel, setNewListingLabel] = useState("");
  const [newListingDong, setNewListingDong] = useState("");
  const [newListingAsk, setNewListingAsk] = useState(initial.askingPriceMan);
  const [newListingCond, setNewListingCond] = useState("");
  const [newListingMoveIn, setNewListingMoveIn] = useState("");
  const [newListingAgent, setNewListingAgent] = useState("");

  const photoInputRef = useRef<HTMLInputElement>(null);

  const stableComplexId = draft.id || `hp-${Date.now()}`;

  async function processAndAddImage(blob: Blob, caption = "") {
    setUploadingPhoto(true);
    try {
      const { blob: compressed, dataUrl } = await compressImageFile(blob);
      const photoId = `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      let storagePath: string | undefined;

      if (cloudConnected) {
        storagePath = await uploadComplexPhoto(stableComplexId, photoId, compressed);
      }

      const item: PhotoItem = {
        id: photoId,
        storagePath,
        dataUrl,
        tag: newPhotoTag,
        caption,
        uploadedAt: new Date().toISOString(),
      };

      setDraft((prev) => ({
        ...prev,
        id: prev.id || stableComplexId,
        photos: [item, ...prev.photos],
      }));
      onNotify(
        cloudConnected
          ? "스크린샷/사진이 클라우드에 저장되었습니다!"
          : "이미지가 첨부되었습니다! (로컬 저장)"
      );
    } catch {
      onNotify("이미지 처리 중 오류가 발생했습니다.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  // Global Ctrl+V screenshot paste while modal is open!
  useEffect(() => {
    function handlePaste(e: ClipboardEvent) {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            setTab("media");
            void processAndAddImage(file, "클립보드 캡처");
            return;
          }
        }
      }
    }
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  });

  async function handlePhotoFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    for (const f of Array.from(files)) {
      await processAndAddImage(f);
    }
    if (photoInputRef.current) photoInputRef.current.value = "";
  }

  async function handleRemovePhoto(photo: PhotoItem) {
    if (photo.storagePath && cloudConnected) {
      await deleteComplexPhoto(photo.storagePath).catch(() => {});
    }
    setDraft((prev) => ({
      ...prev,
      photos: prev.photos.filter((p) => p.id !== photo.id),
    }));
  }

  async function handleAutoGeocode() {
    const query = `${draft.region} ${draft.complexName}`.trim();
    if (!query) {
      onNotify("먼저 지역과 단지명을 입력해 주세요.");
      return;
    }
    setGeocoding(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
          query
        )}`
      );
      const list = (await res.json()) as Array<{ lat: string; lon: string }>;
      if (list.length > 0) {
        setDraft((prev) => ({
          ...prev,
          lat: Number(Number(list[0].lat).toFixed(5)),
          lng: Number(Number(list[0].lon).toFixed(5)),
        }));
        onNotify("지도 좌표가 자동 입력되었습니다!");
      } else {
        onNotify("좌표를 찾지 못했습니다. 지역명(시/구/동)을 확인해 주세요.");
      }
    } catch {
      onNotify("좌표 조회 중 오류가 발생했습니다.");
    } finally {
      setGeocoding(false);
    }
  }

  function handleAddLink() {
    if (!newLinkUrl.trim()) return;
    const url = newLinkUrl.trim().startsWith("http")
      ? newLinkUrl.trim()
      : `https://${newLinkUrl.trim()}`;
    setDraft((prev) => ({
      ...prev,
      links: [
        ...prev.links,
        {
          id: `lnk-${Date.now()}`,
          label: newLinkLabel.trim() || LINK_SOURCE_LABELS[newLinkSource],
          url,
          source: newLinkSource,
        },
      ],
    }));
    setNewLinkLabel("");
    setNewLinkUrl("");
  }

  function handleAddPricePoint() {
    if (!newPriceDate || !newPriceAsk) return;
    setDraft((prev) => ({
      ...prev,
      askingPriceMan: newPriceAsk,
      jeonsePriceMan: newPriceJeonse || prev.jeonsePriceMan,
      priceHistory: [
        ...prev.priceHistory,
        {
          id: `pp-${Date.now()}`,
          date: newPriceDate,
          askingPriceMan: newPriceAsk,
          jeonsePriceMan: newPriceJeonse,
          note: newPriceNote.trim(),
        },
      ],
    }));
    setNewPriceNote("");
    onNotify("시세 이력이 추가되고 대표 가격에 반영되었습니다!");
  }

  function handleAddListing() {
    if (!newListingLabel.trim()) return;
    setDraft((prev) => ({
      ...prev,
      listings: [
        {
          id: `lst-${Date.now()}`,
          label: newListingLabel.trim(),
          dongFloor: newListingDong.trim(),
          askingPriceMan: newListingAsk,
          jeonsePriceMan: prev.jeonsePriceMan,
          condition: newListingCond.trim(),
          moveIn: newListingMoveIn.trim(),
          agentInfo: newListingAgent.trim(),
          memo: "",
        },
        ...prev.listings,
      ],
    }));
    setNewListingLabel("");
    setNewListingDong("");
    setNewListingCond("");
    setNewListingMoveIn("");
    setNewListingAgent("");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.complexName.trim()) {
      setTab("research");
      onNotify("단지명을 입력해 주세요.");
      return;
    }
    onSave({
      ...draft,
      id: draft.id || stableComplexId,
      updatedAt: new Date().toISOString(),
    });
  }

  const autoLinks = getAutoResearchLinks(
    draft.region,
    draft.complexName,
    draft.lat,
    draft.lng
  );
  const currentReview = draft.reviews[ratingPartner];
  const ratio = getJeonseRatio(draft.askingPriceMan, draft.jeonsePriceMan);
  const gap = getGapMan(draft.askingPriceMan, draft.jeonsePriceMan);

  const TABS: Array<{ key: ModalTab; label: string; icon: React.ReactNode }> = [
    { key: "research", label: "손품·스펙", icon: <Building2 className="w-3.5 h-3.5" /> },
    { key: "ratings", label: "부부평점", icon: <Heart className="w-3.5 h-3.5" /> },
    { key: "field", label: "현장·매물", icon: <MapPin className="w-3.5 h-3.5" /> },
    {
      key: "media",
      label: `사진·시세 (${draft.photos.length})`,
      icon: <ImageIcon className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-t-3xl sm:rounded-2xl max-w-2xl w-full shadow-2xl flex flex-col max-h-[94vh] overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 pt-4 pb-3 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              {initial.id ? draft.complexName || "단지 상세 수정" : "새 관심 단지 등록"}
            </h3>
            <p className="text-[11px] text-slate-400">
              PC에서 호갱노노·네이버부동산 캡처 후 <strong>Ctrl+V</strong>로 바로 붙여넣을 수 있어요!
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-xl cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 4 Tabs */}
        <div className="px-4 pt-2.5 pb-2 border-b border-slate-100 flex gap-1.5 overflow-x-auto no-scrollbar shrink-0 bg-slate-50/70">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition ${
                tab === t.key
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* TAB 1: RESEARCH & SPECS */}
          {tab === "research" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    지역 (시/구/동) *
                  </label>
                  <input
                    required
                    value={draft.region}
                    onChange={(e) => setDraft({ ...draft, region: e.target.value })}
                    placeholder="예: 경기 성남시 분당구"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    단지명 *
                  </label>
                  <input
                    required
                    value={draft.complexName}
                    onChange={(e) =>
                      setDraft({ ...draft, complexName: e.target.value })
                    }
                    placeholder="예: 시범삼성한신"
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    진행 단계
                  </label>
                  <select
                    value={draft.status}
                    onChange={(e) =>
                      setDraft({ ...draft, status: e.target.value as VisitStatus })
                    }
                    className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm font-semibold bg-white"
                  >
                    <option value="researching">🔍 손품 조사중</option>
                    <option value="candidate">📌 임장 후보</option>
                    <option value="visited">✅ 임장 완료</option>
                    <option value="top_pick">⭐ 최종 픽</option>
                    <option value="pass">⏸ 보류/패스</option>
                  </select>
                </div>
              </div>

              {/* Auto External Research Quick Buttons */}
              {draft.complexName.trim() && (
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-bold text-slate-500">
                      원클릭 손품 바로가기 ({draft.complexName})
                    </div>
                    <button
                      type="button"
                      disabled={geocoding}
                      onClick={handleAutoGeocode}
                      className="text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      {geocoding
                        ? "좌표 찾는 중..."
                        : draft.lat && draft.lng
                        ? `📍 지도좌표 저장됨 (${draft.lat.toFixed(3)}, ${draft.lng.toFixed(3)})`
                        : "📍 지도 좌표 자동 찾기"}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {autoLinks.map((lnk) => (
                      <a
                        key={lnk.label}
                        href={lnk.url}
                        target="_blank"
                        rel="noreferrer"
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${lnk.badge}`}
                      >
                        {lnk.label} <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Prices */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-indigo-50/50 border border-indigo-100 rounded-xl p-3 tabular-nums">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    대표 매매가 (만 원)
                  </label>
                  <input
                    type="number"
                    step={500}
                    value={draft.askingPriceMan}
                    onChange={(e) =>
                      setDraft({ ...draft, askingPriceMan: Number(e.target.value) })
                    }
                    className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-sm font-extrabold"
                  />
                  <div className="text-[11px] text-indigo-700 font-bold mt-0.5">
                    {formatMan(draft.askingPriceMan)}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    대표 전세가 (만 원)
                  </label>
                  <input
                    type="number"
                    step={500}
                    value={draft.jeonsePriceMan}
                    onChange={(e) =>
                      setDraft({ ...draft, jeonsePriceMan: Number(e.target.value) })
                    }
                    className="w-full bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 text-sm font-bold"
                  />
                  <div className="text-[11px] text-teal-700 font-semibold mt-0.5">
                    {formatMan(draft.jeonsePriceMan)} ({ratio}%)
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1 flex flex-col justify-center bg-white rounded-xl px-3 py-2 border border-indigo-100">
                  <span className="text-[11px] text-slate-400">매매-전세 갭</span>
                  <span className="text-base font-extrabold text-indigo-700">
                    {formatMan(gap)}
                  </span>
                </div>
              </div>

              {/* Detailed Specs Grid */}
              <div>
                <div className="text-xs font-extrabold text-slate-700 mb-2">
                  단지 기본 스펙 (손품 확인 항목)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(
                    [
                      ["areaPyeong", "주력 평형", "84㎡ (32평)"],
                      ["households", "세대수", "1,200세대"],
                      ["builtYear", "준공연도", "2018년"],
                      ["parkingPerUnit", "세대당 주차", "1.4대"],
                      ["far", "용적률", "210%"],
                      ["bcr", "건폐율", "18%"],
                      ["landShare", "대지지분", "14.5평"],
                      ["heatingType", "난방방식", "지역난방"],
                    ] as const
                  ).map(([field, label, ph]) => (
                    <div key={field}>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">
                        {label}
                      </label>
                      <input
                        value={draft.specs[field]}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            specs: { ...draft.specs, [field]: e.target.value },
                          })
                        }
                        placeholder={ph}
                        className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">
                      배정 초등학교 / 학군
                    </label>
                    <input
                      value={draft.specs.schoolName}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          specs: { ...draft.specs, schoolName: e.target.value },
                        })
                      }
                      placeholder="예: 서현초 도보 5분"
                      className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-indigo-600 mb-0.5">
                      창준 출퇴근 시간
                    </label>
                    <input
                      value={draft.specs.commuteChangjun}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          specs: { ...draft.specs, commuteChangjun: e.target.value },
                        })
                      }
                      placeholder="예: 강남역 35분"
                      className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-rose-600 mb-0.5">
                      윤서 출퇴근 시간
                    </label>
                    <input
                      value={draft.specs.commuteYunseo}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          specs: { ...draft.specs, commuteYunseo: e.target.value },
                        })
                      }
                      placeholder="예: 판교 15분"
                      className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Online Research Checklist */}
              <div>
                <div className="text-xs font-extrabold text-slate-700 mb-1.5">
                  손품 체크리스트 (터치해서 완료)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {draft.onlineChecklist.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          onlineChecklist: draft.onlineChecklist.map((x) =>
                            x.id === c.id ? { ...x, checked: !x.checked } : x
                          ),
                        })
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                        c.checked
                          ? "bg-sky-600 text-white border-sky-600"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {c.checked ? "✓ " : "+ "}
                      {c.label}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex gap-1.5">
                  <input
                    value={newOnlineCheck}
                    onChange={(e) => setNewOnlineCheck(e.target.value)}
                    placeholder="직접 손품 체크 항목 추가..."
                    className="flex-1 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newOnlineCheck.trim()) return;
                      setDraft({
                        ...draft,
                        onlineChecklist: [
                          ...draft.onlineChecklist,
                          {
                            id: `on-${Date.now()}`,
                            label: newOnlineCheck.trim(),
                            checked: true,
                          },
                        ],
                      });
                      setNewOnlineCheck("");
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    추가
                  </button>
                </div>
              </div>

              {/* Saved Links */}
              <div className="space-y-2">
                <div className="text-xs font-extrabold text-slate-700 flex items-center gap-1">
                  <LinkIcon className="w-3.5 h-3.5" /> 저장한 손품 링크 (네이버부동산·호갱노노·유튜브·블로그)
                </div>
                {draft.links.length > 0 && (
                  <div className="space-y-1.5">
                    {draft.links.map((lnk) => (
                      <div
                        key={lnk.id}
                        className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs"
                      >
                        <a
                          href={lnk.url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-indigo-700 hover:underline truncate flex items-center gap-1.5"
                        >
                          <span className="text-[10px] bg-white border border-slate-200 px-1.5 py-0.5 rounded text-slate-600 shrink-0">
                            {LINK_SOURCE_LABELS[lnk.source]}
                          </span>
                          <span className="truncate">{lnk.label}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              links: draft.links.filter((l) => l.id !== lnk.id),
                            })
                          }
                          className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                  <select
                    value={newLinkSource}
                    onChange={(e) => setNewLinkSource(e.target.value as LinkSource)}
                    className="sm:col-span-3 border border-slate-200 rounded-lg px-2 py-1.5 text-xs bg-white"
                  >
                    {Object.entries(LINK_SOURCE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <input
                    value={newLinkLabel}
                    onChange={(e) => setNewLinkLabel(e.target.value)}
                    placeholder="제목 (예: 84A 평면 분석 영상)"
                    className="sm:col-span-4 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                  />
                  <input
                    value={newLinkUrl}
                    onChange={(e) => setNewLinkUrl(e.target.value)}
                    placeholder="https://..."
                    className="sm:col-span-4 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddLink}
                    className="sm:col-span-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg py-1.5 text-xs font-bold flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </>
          )}

          {/* TAB 2: COUPLE RATINGS & PROS/CONS */}
          {tab === "ratings" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center bg-slate-50 border border-slate-200 rounded-2xl p-4">
                <div className="flex justify-center">
                  <RadarChart
                    size={200}
                    series={[
                      ...(draft.reviews.changjun.rated
                        ? [
                            {
                              label: `창준 (${getTotalScore25(draft.reviews.changjun.scores)}/25)`,
                              scores: draft.reviews.changjun.scores,
                              stroke: "#4f46e5",
                              fill: "rgba(79, 70, 229, 0.2)",
                            },
                          ]
                        : []),
                      ...(draft.reviews.yunseo.rated
                        ? [
                            {
                              label: `윤서 (${getTotalScore25(draft.reviews.yunseo.scores)}/25)`,
                              scores: draft.reviews.yunseo.scores,
                              stroke: "#e11d48",
                              fill: "rgba(225, 29, 72, 0.16)",
                            },
                          ]
                        : []),
                    ]}
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex gap-1.5">
                    {(["changjun", "yunseo"] as PartnerKey[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setRatingPartner(p)}
                        className={`flex-1 py-2 rounded-xl text-xs font-extrabold border cursor-pointer transition ${
                          ratingPartner === p
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-white text-slate-600 border-slate-200"
                        }`}
                      >
                        {PARTNER_LABELS[p].name} 평가{" "}
                        {draft.reviews[p].rated
                          ? `(${getTotalScore25(draft.reviews[p].scores)}점)`
                          : "(미입력)"}
                      </button>
                    ))}
                  </div>

                  {SCORE_AXES.map((axis) => {
                    const val = currentReview.scores[axis.key];
                    return (
                      <div key={axis.key} className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-700 w-24">
                          {axis.label}
                        </span>
                        <div className="flex gap-1 flex-1 justify-end">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  reviews: {
                                    ...draft.reviews,
                                    [ratingPartner]: {
                                      ...currentReview,
                                      rated: true,
                                      scores: {
                                        ...currentReview.scores,
                                        [axis.key]: n,
                                      },
                                    },
                                  },
                                })
                              }
                              className={`w-8 h-7 rounded-lg text-xs font-extrabold cursor-pointer transition ${
                                val === n
                                  ? ratingPartner === "changjun"
                                    ? "bg-indigo-600 text-white"
                                    : "bg-rose-600 text-white"
                                  : "bg-white border border-slate-200 text-slate-500 hover:bg-slate-100"
                              }`}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {PARTNER_LABELS[ratingPartner].name} 한줄평
                </label>
                <input
                  value={currentReview.oneLiner}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      reviews: {
                        ...draft.reviews,
                        [ratingPartner]: {
                          ...currentReview,
                          rated: true,
                          oneLiner: e.target.value,
                        },
                      },
                    })
                  }
                  placeholder={`${PARTNER_LABELS[ratingPartner].name}의 솔직한 느낌을 한 줄로 남겨주세요`}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-emerald-700 mb-1">
                  공통 장점
                </label>
                <input
                  value={draft.pros}
                  onChange={(e) => setDraft({ ...draft, pros: e.target.value })}
                  placeholder="예: 역세권, 초품아, 대단지, 커뮤니티 우수"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-rose-600 mb-1">
                  공통 단점 / 리스크
                </label>
                <input
                  value={draft.cons}
                  onChange={(e) => setDraft({ ...draft, cons: e.target.value })}
                  placeholder="예: 구축 주차난, 언덕 경사, 인근 입주물량"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  종합 메모
                </label>
                <textarea
                  rows={3}
                  value={draft.memo}
                  onChange={(e) => setDraft({ ...draft, memo: e.target.value })}
                  placeholder="손품 조사 내용, 학군/호재 요약, 부부 대화 내용 등을 자유롭게 기록"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                />
              </div>
            </>
          )}

          {/* TAB 3: FIELD VISIT, AGENT Q&A & MULTIPLE LISTINGS */}
          {tab === "field" && (
            <>
              <div className="flex items-center justify-between gap-3 bg-emerald-50/70 border border-emerald-100 rounded-xl p-3">
                <div className="text-xs text-emerald-900 font-semibold">
                  임장 예정일 / 완료일
                </div>
                <input
                  type="date"
                  value={draft.visitDate}
                  onChange={(e) => setDraft({ ...draft, visitDate: e.target.value })}
                  className="bg-white border border-emerald-200 rounded-lg px-2.5 py-1 text-xs font-bold"
                />
              </div>

              {/* Field Checklist */}
              <div>
                <div className="text-xs font-extrabold text-slate-700 mb-1.5">
                  현장 임장 체크리스트
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {draft.fieldChecklist.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          fieldChecklist: draft.fieldChecklist.map((x) =>
                            x.id === c.id ? { ...x, checked: !x.checked } : x
                          ),
                        })
                      }
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition ${
                        c.checked
                          ? "bg-teal-600 text-white border-teal-600"
                          : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      {c.checked ? "✓ " : "+ "}
                      {c.label}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex gap-1.5">
                  <input
                    value={newFieldCheck}
                    onChange={(e) => setNewFieldCheck(e.target.value)}
                    placeholder="현장 체크 항목 직접 추가..."
                    className="flex-1 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newFieldCheck.trim()) return;
                      setDraft({
                        ...draft,
                        fieldChecklist: [
                          ...draft.fieldChecklist,
                          {
                            id: `fd-${Date.now()}`,
                            label: newFieldCheck.trim(),
                            checked: true,
                          },
                        ],
                      });
                      setNewFieldCheck("");
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    추가
                  </button>
                </div>
              </div>

              {/* Agent Q&A */}
              <div className="space-y-2">
                <div className="text-xs font-extrabold text-slate-700">
                  부동산 소장님 질문 리스트 & 답변 메모
                </div>
                {draft.agentQuestions.map((q) => (
                  <div
                    key={q.id}
                    className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5 space-y-1.5"
                  >
                    <div className="text-xs font-bold text-slate-700">
                      Q. {q.question}
                    </div>
                    <input
                      value={q.answer}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          agentQuestions: draft.agentQuestions.map((x) =>
                            x.id === q.id ? { ...x, answer: e.target.value } : x
                          ),
                        })
                      }
                      placeholder="소장님 답변 / 현장 확인 내용 입력..."
                      className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>

              {/* Multiple Listings */}
              <div className="space-y-2.5 pt-1">
                <div className="text-xs font-extrabold text-slate-700">
                  단지 내 관심 매물 기록 ({draft.listings.length}건)
                </div>

                {draft.listings.map((l) => (
                  <div
                    key={l.id}
                    className="bg-white border border-slate-200 rounded-xl p-3 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-extrabold text-slate-900">
                        {l.label}{" "}
                        {l.dongFloor && (
                          <span className="font-semibold text-slate-500">
                            ({l.dongFloor})
                          </span>
                        )}
                      </div>
                      <div className="text-indigo-700 font-bold tabular-nums">
                        호가 {formatMan(l.askingPriceMan)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {[l.condition, l.moveIn, l.agentInfo]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          listings: draft.listings.filter((x) => x.id !== l.id),
                        })
                      }
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                  <div className="text-[11px] font-bold text-slate-600">
                    + 매물 추가 (타입·동/층·호가·수리상태)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <input
                      value={newListingLabel}
                      onChange={(e) => setNewListingLabel(e.target.value)}
                      placeholder="매물명 (예: 84A 급매)"
                      className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                    <input
                      value={newListingDong}
                      onChange={(e) => setNewListingDong(e.target.value)}
                      placeholder="동/층 (예: 103동 12층)"
                      className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      step={500}
                      value={newListingAsk}
                      onChange={(e) => setNewListingAsk(Number(e.target.value))}
                      placeholder="호가 (만 원)"
                      className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold tabular-nums"
                    />
                    <input
                      value={newListingCond}
                      onChange={(e) => setNewListingCond(e.target.value)}
                      placeholder="수리상태 (올수리/기본)"
                      className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                    <input
                      value={newListingMoveIn}
                      onChange={(e) => setNewListingMoveIn(e.target.value)}
                      placeholder="입주/전세 (예: 전세안고)"
                      className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                    <input
                      value={newListingAgent}
                      onChange={(e) => setNewListingAgent(e.target.value)}
                      placeholder="부동산명/연락처"
                      className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddListing}
                    className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                  >
                    매물 목록에 추가
                  </button>
                </div>
              </div>
            </>
          )}

          {/* TAB 4: SCREENSHOTS / PHOTOS & PRICE TRACKING */}
          {tab === "media" && (
            <>
              {/* Upload / Paste Box */}
              <div className="bg-indigo-50/70 border border-indigo-200/70 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-indigo-950 flex items-center gap-1.5">
                      <ClipboardPaste className="w-4 h-4 text-indigo-600" />
                      스크린샷 붙여넣기 (Ctrl+V) & 사진 업로드
                    </div>
                    <p className="text-[11px] text-indigo-800/80 mt-0.5">
                      호갱노노 시세·평면도·배치도 캡처 후 Ctrl+V 또는 폰 갤러리에서 선택하세요
                    </p>
                  </div>
                  <select
                    value={newPhotoTag}
                    onChange={(e) => setNewPhotoTag(e.target.value as PhotoTag)}
                    className="bg-white border border-indigo-200 rounded-xl px-2.5 py-1.5 text-xs font-bold text-indigo-900"
                  >
                    {Object.entries(PHOTO_TAG_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        태그: {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => photoInputRef.current?.click()}
                    className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                    {uploadingPhoto ? "압축 및 업로드 중..." : "사진 / 캡처 파일 선택"}
                  </button>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoFiles}
                    className="hidden"
                  />
                </div>
              </div>

              {/* Photo Gallery */}
              {draft.photos.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {draft.photos.map((photo) => (
                    <div
                      key={photo.id}
                      className="relative group border border-slate-200 rounded-xl overflow-hidden bg-slate-50"
                    >
                      <PhotoThumb
                        photo={photo}
                        className="w-full h-32 object-cover"
                        onClick={(url) => setLightboxUrl(url)}
                      />
                      <span className="absolute top-1.5 left-1.5 text-[10px] font-bold bg-slate-900/75 text-white px-2 py-0.5 rounded-md">
                        {PHOTO_TAG_LABELS[photo.tag]}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(photo)}
                        className="absolute top-1.5 right-1.5 p-1 bg-rose-600/90 text-white rounded-md cursor-pointer"
                        title="사진 삭제"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                      <input
                        value={photo.caption}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            photos: draft.photos.map((p) =>
                              p.id === photo.id ? { ...p, caption: e.target.value } : p
                            ),
                          })
                        }
                        placeholder="사진 메모..."
                        className="w-full text-[11px] px-2 py-1 bg-white border-t border-slate-100 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-slate-400 text-center py-4 border border-dashed border-slate-200 rounded-xl">
                  아직 첨부된 스크린샷/사진이 없습니다.
                </div>
              )}

              {/* Price History Tracking */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-indigo-600" />
                  시세 트래킹 (매매·전세 변동 기록)
                </div>

                <PriceChart history={draft.priceHistory} />

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <input
                      type="date"
                      value={newPriceDate}
                      onChange={(e) => setNewPriceDate(e.target.value)}
                      className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      step={500}
                      value={newPriceAsk}
                      onChange={(e) => setNewPriceAsk(Number(e.target.value))}
                      placeholder="매매가(만원)"
                      className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-bold tabular-nums"
                    />
                    <input
                      type="number"
                      step={500}
                      value={newPriceJeonse}
                      onChange={(e) => setNewPriceJeonse(Number(e.target.value))}
                      placeholder="전세가(만원)"
                      className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-bold tabular-nums"
                    />
                    <input
                      value={newPriceNote}
                      onChange={(e) => setNewPriceNote(e.target.value)}
                      placeholder="메모 (급매/신고가)"
                      className="bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddPricePoint}
                    className="w-full py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                  >
                    + 오늘 시세 기록 추가
                  </button>
                </div>

                {draft.priceHistory.length > 0 && (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white text-xs tabular-nums">
                    {[...draft.priceHistory]
                      .sort((a, b) => b.date.localeCompare(a.date))
                      .map((pt) => (
                        <div
                          key={pt.id}
                          className="px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-bold text-slate-500 mr-2">
                              {pt.date}
                            </span>
                            <span className="font-extrabold text-indigo-700">
                              매매 {formatMan(pt.askingPriceMan)}
                            </span>
                            {pt.jeonsePriceMan > 0 && (
                              <span className="text-teal-700 ml-2">
                                전세 {formatMan(pt.jeonsePriceMan)}
                              </span>
                            )}
                            {pt.note && (
                              <span className="text-slate-400 ml-2">· {pt.note}</span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                priceHistory: draft.priceHistory.filter(
                                  (x) => x.id !== pt.id
                                ),
                              })
                            }
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-white flex items-center justify-between gap-2 shrink-0 safe-pb">
          <span className="text-[11px] text-slate-400">
            {cloudConnected ? "저장 시 클라우드 즉시 동기화" : "로컬 브라우저 저장"}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-extrabold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Check className="w-4 h-4" /> 저장 완료
            </button>
          </div>
        </div>
      </form>

      {/* Lightbox */}
      {lightboxUrl && (
        <div
          onClick={() => setLightboxUrl(null)}
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <img
            src={lightboxUrl}
            alt="확대 이미지"
            className="max-w-full max-h-[90vh] rounded-xl shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
