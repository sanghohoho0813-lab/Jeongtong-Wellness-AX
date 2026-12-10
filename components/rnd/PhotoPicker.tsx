"use client";

/**
 * 제품 사진 — 기기에서 줄여서 붙인다
 * ==================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 폰 사진 원본은 한 장에 3~5MB 다. 그대로 넣으면 기기 저장 공간(대략
 * 5MB)이 사진 한두 장에 찬다. 긴 변 480px JPEG 로 줄이면 한 장 40KB 안팎 —
 * 「반죽 색이 이랬다」 를 남기기에는 충분하다. 버전마다 4장까지.
 */

import { useRef, useState } from "react";
import { inputCls } from "@/components/ui";
import { PlusIcon, XIcon } from "@/components/ui/icons";
import type { RndPhoto } from "@/lib/rnd/types";
import { newId } from "@/lib/supabase/ids";

export const MAX_PHOTOS = 4;
const MAX_SIDE = 480;

async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const el = new Image();
      el.onload = () => ok(el);
      el.onerror = () => fail(new Error("사진을 읽지 못했습니다"));
      el.src = url;
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("사진을 줄이지 못했습니다");
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", 0.72);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function PhotoPicker({
  photos,
  onChange,
}: {
  photos: RndPhoto[];
  onChange: (p: RndPhoto[]) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const left = MAX_PHOTOS - photos.length;

  const pick = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setError("");
    const added: RndPhoto[] = [];
    for (const f of Array.from(files).slice(0, left)) {
      if (!f.type.startsWith("image/")) continue;
      try {
        added.push({ id: newId(), dataUrl: await shrink(f), addedAt: new Date().toISOString() });
      } catch (e) {
        setError(e instanceof Error ? e.message : "사진을 붙이지 못했습니다");
      }
    }
    if (files.length > left) setError(`사진은 ${MAX_PHOTOS}장까지 붙일 수 있습니다`);
    onChange([...photos, ...added]);
    setBusy(false);
    if (ref.current) ref.current.value = "";
  };

  return (
    <div data-field="rnd-photos">
      <p className="mb-1.5 text-sm font-bold text-ink-soft">제품 사진 (선택 · {MAX_PHOTOS}장까지)</p>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {photos.map((p) => (
          <li key={p.id} className="relative overflow-hidden rounded-btn ring-1 ring-stone-line">
            {/* eslint-disable-next-line @next/next/no-img-element -- 기기 안의 data: 사진이라 next/image 를 쓰지 않는다 */}
            <img src={p.dataUrl} alt={p.caption || "제품 사진"} className="aspect-square w-full object-cover" />
            <button
              type="button"
              aria-label="이 사진 빼기"
              onClick={() => onChange(photos.filter((x) => x.id !== p.id))}
              className="press touch-target absolute right-1 top-1 flex items-center justify-center rounded-full bg-black/55 text-white"
            >
              <XIcon className="h-4 w-4" />
            </button>
            <input
              className={`${inputCls} !rounded-none !border-0 !border-t !px-2 !py-1.5 !text-[0.8125rem]`}
              aria-label="사진 설명"
              placeholder="설명 (선택)"
              value={p.caption ?? ""}
              maxLength={40}
              onChange={(e) =>
                onChange(photos.map((x) => (x.id === p.id ? { ...x, caption: e.target.value || undefined } : x)))
              }
            />
          </li>
        ))}
        {left > 0 && (
          <li>
            <button
              type="button"
              disabled={busy}
              onClick={() => ref.current?.click()}
              className="press flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-btn border border-dashed border-stone-line bg-card-soft text-[0.875rem] font-bold text-ink-sub hover:bg-aqua-50"
            >
              <PlusIcon className="h-5 w-5" />
              {busy ? "줄이는 중…" : "사진 붙이기"}
            </button>
          </li>
        )}
      </ul>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        aria-label="제품 사진 고르기"
        tabIndex={-1}
        onChange={(e) => void pick(e.target.files)}
      />
      {error && (
        <p role="alert" className="mt-1.5 text-[0.8125rem] font-bold text-danger-text">
          {error}
        </p>
      )}
    </div>
  );
}
