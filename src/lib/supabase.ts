import { createClient, type Session, type RealtimeChannel } from "@supabase/supabase-js";
import {
  DEFAULT_SETTINGS,
  type HomePickComplex,
  type HomePickSettings,
} from "../types";
import { normalizeComplex } from "./format";

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || "https://hezpkbnukkkcltfvhahm.supabase.co";

export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_TX8RBOXPZztlgvB3ZnOGZQ_bklbWAh8";

export const PHOTO_BUCKET = "homepick-photos";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

interface ComplexRow {
  id: string;
  region: string;
  complex_name: string;
  status: string;
  asking_price_man: number;
  jeonse_price_man: number;
  visit_date: string;
  payload: Record<string, unknown>;
  updated_by: string;
  updated_at: string;
}

function rowToComplex(row: ComplexRow): HomePickComplex {
  return normalizeComplex({
    ...(row.payload || {}),
    id: row.id,
    region: row.region,
    complexName: row.complex_name,
    status: row.status,
    askingPriceMan: row.asking_price_man,
    jeonsePriceMan: row.jeonse_price_man,
    visitDate: row.visit_date,
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  });
}

function complexToRow(item: HomePickComplex, updatedBy: string): ComplexRow {
  // Never store giant base64 dataUrls in DB when storagePath exists
  const cleanedPhotos = item.photos.map((p) =>
    p.storagePath ? { ...p, dataUrl: undefined } : p
  );
  const payload: HomePickComplex = {
    ...item,
    photos: cleanedPhotos,
  };
  return {
    id: item.id,
    region: item.region,
    complex_name: item.complexName,
    status: item.status,
    asking_price_man: Math.round(item.askingPriceMan || 0),
    jeonse_price_man: Math.round(item.jeonsePriceMan || 0),
    visit_date: item.visitDate || "",
    payload: payload as unknown as Record<string, unknown>,
    updated_by: updatedBy,
    updated_at: item.updatedAt || new Date().toISOString(),
  };
}

export async function getActiveSession(): Promise<Session | null> {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export async function signInCouple(email: string, password: string) {
  return supabase.auth.signInWithPassword({ email: email.trim(), password });
}

export async function signOutCouple() {
  return supabase.auth.signOut();
}

export async function fetchAllowedProfile(email: string): Promise<{
  allowed: boolean;
  displayName: string;
}> {
  const { data, error } = await supabase
    .from("allowed_users")
    .select("email, display_name, enabled")
    .ilike("email", email)
    .maybeSingle();

  if (error || !data || !data.enabled) {
    return { allowed: false, displayName: "" };
  }
  return {
    allowed: true,
    displayName: data.display_name || email.split("@")[0],
  };
}

export async function fetchCloudComplexes(): Promise<HomePickComplex[]> {
  const { data, error } = await supabase
    .from("homepick_complexes")
    .select("*")
    .order("updated_at", { ascending: false });

  if (error) throw error;
  return ((data || []) as ComplexRow[]).map(rowToComplex);
}

export async function upsertCloudComplex(
  item: HomePickComplex,
  updatedBy: string
): Promise<void> {
  const row = complexToRow(item, updatedBy);
  const { error } = await supabase
    .from("homepick_complexes")
    .upsert(row, { onConflict: "id" });
  if (error) throw error;
}

export async function deleteCloudComplex(id: string): Promise<void> {
  const { error } = await supabase
    .from("homepick_complexes")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

export async function fetchCloudSettings(): Promise<HomePickSettings | null> {
  const { data, error } = await supabase
    .from("homepick_settings")
    .select("payload")
    .eq("id", "couple")
    .maybeSingle();

  if (error) throw error;
  if (!data?.payload) return null;
  const p = data.payload as Partial<HomePickSettings>;
  return {
    budget: { ...DEFAULT_SETTINGS.budget, ...p.budget },
    loan: { ...DEFAULT_SETTINGS.loan, ...p.loan },
    weights: { ...DEFAULT_SETTINGS.weights, ...p.weights },
    yearlyBudgets:
      Array.isArray(p.yearlyBudgets) && p.yearlyBudgets.length > 0
        ? p.yearlyBudgets
        : DEFAULT_SETTINGS.yearlyBudgets,
    budgetScenario: p.budgetScenario === "stress" ? "stress" : "base",
    syncedFromWealthAt: p.syncedFromWealthAt || DEFAULT_SETTINGS.syncedFromWealthAt,
    naverMapClientId: p.naverMapClientId || "",
  };
}

export async function upsertCloudSettings(
  settings: HomePickSettings,
  updatedBy: string
): Promise<void> {
  const { error } = await supabase.from("homepick_settings").upsert(
    {
      id: "couple",
      payload: settings,
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );
  if (error) throw error;
}

export function subscribeHomePickRealtime(
  onComplexChange: () => void,
  onSettingsChange: () => void
): RealtimeChannel {
  return supabase
    .channel("homepick-live-sync")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "homepick_complexes" },
      onComplexChange
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "homepick_settings" },
      onSettingsChange
    )
    .subscribe();
}

/**
 * Compresses screenshots / phone photos on-device before upload (max 1400px, JPEG 0.78)
 */
export async function compressImageFile(
  file: Blob,
  maxDim = 1400,
  quality = 0.78
): Promise<{ blob: Blob; dataUrl: string }> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = bitmapUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Compression failed"))),
        "image/jpeg",
        quality
      );
    });
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    return { blob, dataUrl };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

export async function uploadComplexPhoto(
  complexId: string,
  photoId: string,
  blob: Blob
): Promise<string> {
  const path = `${complexId || "draft"}/${photoId}.jpg`;
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, {
    contentType: "image/jpeg",
    upsert: true,
  });
  if (error) throw error;
  return path;
}

export async function getSignedPhotoUrl(storagePath: string): Promise<string | null> {
  const now = Date.now();
  const cached = signedUrlCache.get(storagePath);
  if (cached && cached.expiresAt > now + 60_000) {
    return cached.url;
  }

  const { data, error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .createSignedUrl(storagePath, 3600);

  if (error || !data?.signedUrl) return null;
  signedUrlCache.set(storagePath, {
    url: data.signedUrl,
    expiresAt: now + 3500_000,
  });
  return data.signedUrl;
}

export async function deleteComplexPhoto(storagePath: string): Promise<void> {
  await supabase.storage.from(PHOTO_BUCKET).remove([storagePath]);
  signedUrlCache.delete(storagePath);
}
