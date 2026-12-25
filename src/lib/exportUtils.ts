import {
  STATUS_META,
  type HomePickComplex,
  type HomePickSettings,
  type ScoreWeights,
} from "../types";
import {
  formatMan,
  getAverageAxisScores,
  getGapMan,
  getJeonseRatio,
  getTotalScore25,
  getWeightedScore100,
  normalizeComplex,
} from "./format";

export function buildKakaoSummary(
  item: HomePickComplex,
  weights: ScoreWeights
): string {
  const avg = getAverageAxisScores(item);
  const total25 = getTotalScore25(avg);
  const weighted = getWeightedScore100(item, weights);
  const ratio = getJeonseRatio(item.askingPriceMan, item.jeonsePriceMan);
  const gap = getGapMan(item.askingPriceMan, item.jeonsePriceMan);

  const onlineDone = item.onlineChecklist.filter((c) => c.checked).length;
  const fieldDone = item.fieldChecklist.filter((c) => c.checked).length;

  return [
    `[HomePick] ${item.complexName} (${item.region}) · ${STATUS_META[item.status].label}`,
    `• 스펙: ${item.specs.areaPyeong}${item.specs.households ? ` · ${item.specs.households}` : ""}${item.specs.builtYear ? ` · ${item.specs.builtYear}` : ""}${item.specs.parkingPerUnit ? ` · 주차 ${item.specs.parkingPerUnit}` : ""}`,
    `• 매매 ${formatMan(item.askingPriceMan)} / 전세 ${formatMan(item.jeonsePriceMan)} (전세가율 ${ratio}%, 갭 ${formatMan(gap)})`,
    `• 종합 ${weighted}점 (평점 ${total25}/25 · 교통${avg.transport} 학군${avg.school} 환경${avg.env} 호재${avg.potential} 컨디션${avg.condition})`,
    `• 체크: 손품 ${onlineDone}/${item.onlineChecklist.length} · 현장 ${fieldDone}/${item.fieldChecklist.length}`,
    item.reviews.changjun.oneLiner ? `• 창준: ${item.reviews.changjun.oneLiner}` : "",
    item.reviews.yunseo.oneLiner ? `• 윤서: ${item.reviews.yunseo.oneLiner}` : "",
    item.pros ? `• 장점: ${item.pros}` : "",
    item.cons ? `• 단점: ${item.cons}` : "",
    item.links[0]?.url ? `• 링크: ${item.links[0].url}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildNotionMarkdown(
  item: HomePickComplex,
  weights: ScoreWeights
): string {
  const avg = getAverageAxisScores(item);
  const weighted = getWeightedScore100(item, weights);
  const ratio = getJeonseRatio(item.askingPriceMan, item.jeonsePriceMan);
  const gap = getGapMan(item.askingPriceMan, item.jeonsePriceMan);

  const lines = [
    `# ${item.complexName} (${item.region})`,
    `- **상태**: ${STATUS_META[item.status].label} | **가중치 점수**: ${weighted}점 / 100점`,
    `- **가격**: 매매 ${formatMan(item.askingPriceMan)} / 전세 ${formatMan(item.jeonsePriceMan)} (전세가율 ${ratio}%, 갭 ${formatMan(gap)})`,
    `- **기본 스펙**: ${item.specs.areaPyeong} | ${item.specs.households || "-"} | ${item.specs.builtYear || "-"} | 주차 ${item.specs.parkingPerUnit || "-"} | 용적률 ${item.specs.far || "-"} | 대지지분 ${item.specs.landShare || "-"}`,
    `- **학군/출퇴근**: ${item.specs.schoolName || "-"} | 창준 ${item.specs.commuteChangjun || "-"} | 윤서 ${item.specs.commuteYunseo || "-"}`,
    "",
    `## 부부 평점`,
    `- **평균**: 교통 ${avg.transport} / 학군 ${avg.school} / 환경 ${avg.env} / 호재 ${avg.potential} / 컨디션 ${avg.condition}`,
    item.reviews.changjun.oneLiner ? `- **창준 한줄평**: ${item.reviews.changjun.oneLiner}` : "",
    item.reviews.yunseo.oneLiner ? `- **윤서 한줄평**: ${item.reviews.yunseo.oneLiner}` : "",
    "",
    `## 장단점 & 메모`,
    item.pros ? `- **장점**: ${item.pros}` : "",
    item.cons ? `- **단점**: ${item.cons}` : "",
    item.memo ? `\n> ${item.memo}` : "",
  ];

  if (item.listings.length > 0) {
    lines.push("", "## 관심 매물");
    for (const l of item.listings) {
      lines.push(
        `- **${l.label}** (${l.dongFloor}): 매매 ${formatMan(l.askingPriceMan)} / ${l.condition || "-"} / ${l.moveIn || "-"}`
      );
    }
  }

  return lines.filter((l) => l !== "").join("\n");
}

export function exportComplexesCsv(
  items: HomePickComplex[],
  weights: ScoreWeights
) {
  const headers = [
    "상태",
    "지역",
    "단지명",
    "평형",
    "세대수",
    "준공연도",
    "매매가(만원)",
    "전세가(만원)",
    "전세가율(%)",
    "갭(만원)",
    "가중치점수(100)",
    "평균총점(25)",
    "주차대수",
    "배정초",
    "창준출퇴근",
    "윤서출퇴근",
    "장점",
    "단점",
    "임장일",
  ];

  const escapeCsv = (v: string | number) => {
    const str = String(v ?? "");
    return `"${str.replace(/"/g, '""')}"`;
  };

  const rows = items.map((it) => {
    const avg = getAverageAxisScores(it);
    return [
      STATUS_META[it.status].label,
      it.region,
      it.complexName,
      it.specs.areaPyeong,
      it.specs.households,
      it.specs.builtYear,
      it.askingPriceMan,
      it.jeonsePriceMan,
      getJeonseRatio(it.askingPriceMan, it.jeonsePriceMan),
      getGapMan(it.askingPriceMan, it.jeonsePriceMan),
      getWeightedScore100(it, weights),
      getTotalScore25(avg),
      it.specs.parkingPerUnit,
      it.specs.schoolName,
      it.specs.commuteChangjun,
      it.specs.commuteYunseo,
      it.pros,
      it.cons,
      it.visitDate,
    ]
      .map(escapeCsv)
      .join(",");
  });

  // UTF-8 BOM so Excel opens Korean characters cleanly
  const csv = "\uFEFF" + [headers.map(escapeCsv).join(","), ...rows].join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `homepick-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportHomePickJson(
  items: HomePickComplex[],
  settings: HomePickSettings
) {
  const payload = {
    app: "homepick",
    version: 2,
    exportedAt: new Date().toISOString(),
    settings,
    items,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `homepick-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseImportedJson(rawText: string): {
  items: HomePickComplex[];
  settings?: Partial<HomePickSettings>;
} | null {
  try {
    const parsed = JSON.parse(rawText);
    if (!Array.isArray(parsed.items)) return null;
    const items = parsed.items.map((x: Record<string, unknown>) =>
      normalizeComplex(x)
    );
    const settings: Partial<HomePickSettings> | undefined = parsed.settings
      ? parsed.settings
      : parsed.budget
      ? { budget: parsed.budget }
      : undefined;
    return { items, settings };
  } catch {
    return null;
  }
}
