"use client";

/**
 * 이름 · 값 · 단위 줄 입력 — 원료 배합 · 규격 · 제조조건 · 측정값
 * ==============================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 처음부터 빈 표를 내밀면 무엇을 적어야 할지 모른다. 자주 쓰는 이름을
 * 칩으로 두고, 누르면 이름과 단위가 채워진 줄이 생긴다. **값은 채우지
 * 않는다** — 매장이 실제로 잰 값만 들어가야 한다.
 *
 * 숫자로 적으면 숫자로 저장해 조건별 비교에 쓰고, 「국내산」 처럼 숫자가
 * 아니면 글로 저장한다.
 */

import { inputCls } from "@/components/ui";
import { PlusIcon, XIcon } from "@/components/ui/icons";
import type { RndParam } from "@/lib/rnd/types";

export interface ParamDraft {
  key: string;
  label: string;
  raw: string;
  unit: string;
}

let seq = 0;
const key = () => `p${Date.now().toString(36)}${(seq++).toString(36)}`;

export function toDrafts(ps: RndParam[]): ParamDraft[] {
  return ps.map((p) => ({
    key: key(),
    label: p.label,
    raw: p.value !== undefined ? String(p.value) : p.text ?? "",
    unit: p.unit ?? "",
  }));
}

const NUM = /^-?\d+(\.\d+)?$/;

/** 이름이 빈 줄은 버린다. 같은 이름이 두 번이면 앞의 것만 */
export function fromDrafts(ds: ParamDraft[]): RndParam[] {
  const seen = new Set<string>();
  const out: RndParam[] = [];
  for (const d of ds) {
    const label = d.label.trim();
    if (!label || seen.has(label)) continue;
    seen.add(label);
    const raw = d.raw.trim().replace(/,/g, "");
    const unit = d.unit.trim() || undefined;
    if (NUM.test(raw)) out.push({ label, value: Number(raw), unit });
    else out.push({ label, text: d.raw.trim() || undefined, unit });
  }
  return out;
}

export default function ParamRows({
  title,
  hint,
  presets,
  rows,
  onChange,
  field,
}: {
  title: string;
  hint?: string;
  /** 자주 쓰는 이름과 단위 — 값은 비워 둔다 */
  presets: Array<{ label: string; unit?: string }>;
  rows: ParamDraft[];
  onChange: (rows: ParamDraft[]) => void;
  field: string;
}) {
  const have = new Set(rows.map((r) => r.label.trim()));
  const add = (label = "", unit = "") => onChange([...rows, { key: key(), label, raw: "", unit }]);
  const set = (k: string, patch: Partial<ParamDraft>) =>
    onChange(rows.map((r) => (r.key === k ? { ...r, ...patch } : r)));

  return (
    <fieldset data-field={field} className="space-y-2">
      <legend className="mb-1 text-sm font-bold text-ink-soft">{title}</legend>
      {hint && <p className="-mt-1 text-xs text-ink-sub">{hint}</p>}
      {rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.key} className="grid grid-cols-[1fr_auto] gap-1.5 sm:grid-cols-[minmax(0,1fr)_7rem_4.5rem_auto]">
              <input
                className={`${inputCls} col-span-1`}
                aria-label={`${title} 이름`}
                placeholder="이름 — 예: 쑥"
                value={r.label}
                maxLength={30}
                onChange={(e) => set(r.key, { label: e.target.value })}
              />
              <button
                type="button"
                aria-label={`${r.label || "이 줄"} 빼기`}
                onClick={() => onChange(rows.filter((x) => x.key !== r.key))}
                className="press touch-target flex items-center justify-center rounded-full text-ink-sub hover:bg-stone-bg-deep sm:order-last"
              >
                <XIcon className="h-4 w-4" />
              </button>
              <div className="col-span-2 grid grid-cols-[1fr_4.5rem] gap-1.5 sm:col-span-2 sm:grid-cols-[7rem_4.5rem]">
                <input
                  className={inputCls}
                  aria-label={`${r.label || title} 값`}
                  placeholder="값"
                  inputMode="decimal"
                  value={r.raw}
                  maxLength={40}
                  onChange={(e) => set(r.key, { raw: e.target.value })}
                />
                <input
                  className={inputCls}
                  aria-label={`${r.label || title} 단위`}
                  placeholder="단위"
                  value={r.unit}
                  maxLength={10}
                  onChange={(e) => set(r.key, { unit: e.target.value })}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-1.5">
        {presets
          .filter((p) => !have.has(p.label))
          .map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => add(p.label, p.unit ?? "")}
              className="press inline-flex min-h-[40px] items-center gap-1 rounded-full bg-card px-3 text-[0.8125rem] font-bold text-aqua-800 ring-1 ring-aqua-200 hover:bg-aqua-50 dark:text-aqua-400"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              {p.label}
            </button>
          ))}
        <button
          type="button"
          onClick={() => add()}
          className="press inline-flex min-h-[40px] items-center gap-1 rounded-full bg-card px-3 text-[0.8125rem] font-bold text-ink-sub ring-1 ring-stone-line hover:bg-stone-bg-deep"
        >
          <PlusIcon className="h-3.5 w-3.5" />
          직접 적기
        </button>
      </div>
    </fieldset>
  );
}
