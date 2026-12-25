import { useEffect, useState } from "react";
import { Image as ImageIcon } from "lucide-react";
import type { PhotoItem } from "../types";
import { getSignedPhotoUrl } from "../lib/supabase";

interface PhotoThumbProps {
  photo: PhotoItem;
  className?: string;
  onClick?: (resolvedUrl: string) => void;
}

export default function PhotoThumb({
  photo,
  className = "w-full h-32 object-cover",
  onClick,
}: PhotoThumbProps) {
  const [src, setSrc] = useState<string>(photo.dataUrl || "");
  const [loading, setLoading] = useState(!photo.dataUrl && Boolean(photo.storagePath));

  useEffect(() => {
    let active = true;
    if (photo.dataUrl) {
      setSrc(photo.dataUrl);
      setLoading(false);
      return;
    }
    if (!photo.storagePath) {
      setLoading(false);
      return;
    }
    setLoading(true);
    getSignedPhotoUrl(photo.storagePath)
      .then((url) => {
        if (active && url) setSrc(url);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [photo.dataUrl, photo.storagePath]);

  if (loading) {
    return (
      <div
        className={`${className} bg-slate-100 animate-pulse flex items-center justify-center text-slate-300`}
      >
        <ImageIcon className="w-5 h-5" />
      </div>
    );
  }

  if (!src) {
    return (
      <div
        className={`${className} bg-slate-100 flex flex-col items-center justify-center text-slate-400 text-[10px] gap-1`}
      >
        <ImageIcon className="w-5 h-5" />
        <span>로그인 후 보기</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={photo.caption || "첨부 이미지"}
      className={`${className} ${onClick ? "cursor-zoom-in" : ""}`}
      onClick={() => onClick?.(src)}
    />
  );
}
