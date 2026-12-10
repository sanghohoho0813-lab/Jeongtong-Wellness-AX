"use client";

/**
 * 방문 기록 창 — 사용 제품 · 고객 반응 (누르기만 하는 칸)
 * ======================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 직원이 손님을 배웅하며 적는 칸이다. 그래서 글을 치게 하지 않는다.
 *   사용 제품  → 지금 쓰는 버전이 미리 골라져 있다 (재고가 섞인 날만 바꾼다)
 *   온열감     → 다섯 칸 중 하나 (가운데가 「알맞음」)
 *   만족도     → 다섯 칸 중 하나
 *   불편       → 해당하는 것만 누른다 (없으면 안 누른다)
 *   고객 의견  → 하신 말씀이 있을 때만 (선택)
 * 다 비워도 저장된다 — 그 방문은 「반응 누락」 으로 정직하게 세어진다.
 *
 * 한 번 더 누르면 고른 것이 풀린다 (잘못 눌렀을 때 되돌리는 길).
 */

import ChoiceChips from "@/components/ui/ChoiceChips";
import { FieldLabel, inputCls } from "@/components/ui";
import {
  DISCOMFORT_CODES,
  DISCOMFORT_LABELS,
  DiscomfortCode,
  ProductVersion,
  SATISFACTION_LABELS,
  Satisfaction,
  VERSION_STATUS_LABELS,
  WARMTH_LABELS,
  Warmth,
} from "@/lib/rnd/types";

export interface ReactionValue {
  versionId: string;
  warmth?: Warmth;
  satisfaction?: Satisfaction;
  discomforts: DiscomfortCode[];
  comment: string;
}

export const EMPTY_REACTION: ReactionValue = { versionId: "", discomforts: [], comment: "" };

const LEVELS = [1, 2, 3, 4, 5] as const;

function ScaleChips<T extends 1 | 2 | 3 | 4 | 5>({
  label,
  field,
  value,
  labels,
  onChange,
  middleGood,
}: {
  label: string;
  field: string;
  value?: T;
  labels: Record<T, string>;
  onChange: (v: T | undefined) => void;
  /** 가운데가 좋은 값인가 (온열감) — 가운데 칸에 작은 표시 */
  middleGood?: boolean;
}) {
  return (
    <div role="group" aria-label={label} data-field={field} className="grid grid-cols-5 gap-1.5">
      {LEVELS.map((n) => {
        const on = value === n;
        return (
          <button
            key={n}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? undefined : (n as T))}
            className={`press flex min-h-[44px] flex-col items-center justify-center rounded-btn px-1 py-1.5 text-center text-[0.8125rem] font-bold leading-tight transition-colors ${
              on
                ? "bg-sel text-sel-ink shadow-sm"
                : "bg-card text-ink-soft ring-1 ring-stone-line hover:bg-aqua-50"
            }`}
          >
            <span className="tabular text-[0.9375rem] font-extrabold">{n}</span>
            <span className="break-keep">{labels[n as T]}</span>
            {middleGood && n === 3 && !on && (
              <span className="sr-only">(가장 알맞은 값)</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export default function ReactionFields({
  value,
  onChange,
  versions,
  versionName,
  collecting,
}: {
  value: ReactionValue;
  onChange: (v: ReactionValue) => void;
  /** 고를 수 있는 버전 (사용 종료는 빼고 — 이미 이 기록에 걸린 것은 포함) */
  versions: ProductVersion[];
  versionName: (id?: string) => string;
  /** 반응을 모으자고 승인된 버전 */
  collecting: Set<string>;
}) {
  const set = (patch: Partial<ReactionValue>) => onChange({ ...value, ...patch });
  const askMore = value.versionId && collecting.has(value.versionId);

  return (
    <div
      data-rnd-reaction
      className="space-y-3 rounded-card bg-card-soft px-3.5 py-3 ring-1 ring-stone-line"
    >
      <div>
        <p className="flex items-center gap-1.5 text-[0.75rem] font-extrabold uppercase tracking-wider text-aqua-800 dark:text-aqua-400">
          <span className="h-1.5 w-1.5 rounded-full bg-aqua-500" />
          사용 제품 · 고객 반응
        </p>
        <p className="mt-0.5 text-xs text-ink-sub">
          눌러서 고르면 됩니다. 비워 두어도 저장되고, 비운 칸은 「반응 누락」 으로 따로 셉니다.
        </p>
      </div>

      {versions.length > 0 && (
        <div>
          <FieldLabel>사용 제품</FieldLabel>
          <ChoiceChips
            label="사용 제품"
            dataField="rx-version"
            value={value.versionId}
            maxChips={12}
            options={[
              ...versions.map((v) => ({
                value: v.id,
                label: versionName(v.id),
                sub: VERSION_STATUS_LABELS[v.status],
                text: `${versionName(v.id)} · ${VERSION_STATUS_LABELS[v.status]}`,
              })),
              { value: "", label: "모름", sub: "기록 안 함", text: "모름 (기록 안 함)" },
            ]}
            onChange={(v) => set({ versionId: v })}
          />
          {askMore && (
            <p
              data-rx-collecting
              role="status"
              className="mt-2 rounded-btn bg-gold-soft/70 px-3 py-2 text-[0.875rem] font-bold text-gold-deep ring-1 ring-gold/30"
            >
              이 버전의 반응을 모으는 중입니다 — 온열감 · 만족도를 꼭 여쭤 주세요.
            </p>
          )}
        </div>
      )}

      <div>
        <FieldLabel>온열감</FieldLabel>
        <ScaleChips
          label="온열감"
          field="rx-warmth"
          value={value.warmth}
          labels={WARMTH_LABELS}
          middleGood
          onChange={(w) => set({ warmth: w })}
        />
      </div>

      <div>
        <FieldLabel>만족도</FieldLabel>
        <ScaleChips
          label="만족도"
          field="rx-satisfaction"
          value={value.satisfaction}
          labels={SATISFACTION_LABELS}
          onChange={(s) => set({ satisfaction: s })}
        />
      </div>

      <div>
        <FieldLabel>불편했던 점 (있을 때만)</FieldLabel>
        <div role="group" aria-label="불편했던 점" data-field="rx-discomfort" className="flex flex-wrap gap-1.5">
          {DISCOMFORT_CODES.map((c) => {
            const on = value.discomforts.includes(c);
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  set({
                    discomforts: on
                      ? value.discomforts.filter((x) => x !== c)
                      : [...value.discomforts, c],
                  })
                }
                className={`press min-h-[44px] rounded-full px-3.5 text-[0.875rem] font-bold transition-colors ${
                  on
                    ? "bg-warn/15 text-warn-text ring-1 ring-warn/50"
                    : "bg-card text-ink-soft ring-1 ring-stone-line hover:bg-aqua-50"
                }`}
              >
                {DISCOMFORT_LABELS[c]}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <FieldLabel>고객 의견 (선택)</FieldLabel>
        <input
          type="text"
          className={inputCls}
          value={value.comment}
          maxLength={200}
          onChange={(e) => set({ comment: e.target.value })}
          placeholder="고객이 하신 말씀 그대로 — 예: 지난번보다 덜 뜨거웠어요"
        />
      </div>
    </div>
  );
}
