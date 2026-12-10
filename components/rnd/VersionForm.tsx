"use client";

/**
 * 제조 버전 등록 · 고치기 · 개선판 만들기
 * ======================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 개선판은 앞 버전의 배합 · 규격 · 조건을 그대로 복사해 시작한다.
 * 바꾼 칸만 고치면 되고, 무엇이 바뀌었는지는 저장할 때 두 기록을 대조해
 * 「쑥 40g → 35g」 처럼 바로 보여 준다. 「왜 바꾸나요」 는 개선판이면 꼭 적는다.
 *
 * 고친 기록은 덮어쓰지 않고 변경 이력에 한 줄씩 쌓인다 (lib/rnd/actions.ts).
 */

import { FormEvent, useMemo, useState } from "react";
import ChoiceChips from "@/components/ui/ChoiceChips";
import { Button, FieldLabel, FormActions, inputCls } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { CHANGE_KIND_LABELS, designOf } from "@/lib/rnd/design";
import { medicalTermsIn } from "@/lib/rnd/suggest";
import { todayISO } from "@/lib/utils/date";
import type { RndApi } from "@/lib/rnd/useRnd";
import {
  ProductVersion,
  RndPhoto,
  VERSION_STATUS_LABELS,
  VersionStatus,
} from "@/lib/rnd/types";
import ParamRows, { ParamDraft, fromDrafts, toDrafts } from "./ParamRows";
import PhotoPicker from "./PhotoPicker";

const PRESETS = {
  ingredients: [
    { label: "쑥", unit: "g" },
    { label: "특제 반죽", unit: "g" },
    { label: "거즈", unit: "장" },
  ],
  spec: [
    { label: "무게", unit: "g" },
    { label: "크기", unit: "cm" },
    { label: "두께", unit: "mm" },
  ],
  conditions: [
    { label: "발효 기간", unit: "일" },
    { label: "건조 기간", unit: "일" },
    { label: "숙성 온도", unit: "℃" },
  ],
};

export default function VersionForm({
  rx,
  mode,
  base,
  productId,
  onDone,
  onCancel,
}: {
  rx: RndApi;
  /** new = 처음 등록 · improve = base 를 고쳐 만드는 개선판 · edit = base 고치기 */
  mode: "new" | "improve" | "edit";
  base?: ProductVersion;
  productId?: string;
  onDone: (v?: ProductVersion) => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const products = rx.rnd.products;
  const [pid, setPid] = useState(base?.productId ?? productId ?? products[0]?.id ?? "");
  const [status, setStatus] = useState<VersionStatus>(
    mode === "edit" && base ? base.status : mode === "improve" ? "trial" : "active",
  );
  // 새로 만들 때는 대개 오늘 만든 것 — 오늘로 채워 두고 다르면 고친다 (입력 한 번 줄임)
  const [madeAt, setMadeAt] = useState(mode === "edit" ? base?.madeAt ?? "" : todayISO());
  const [batchCode, setBatchCode] = useState(mode === "edit" ? base?.batchCode ?? "" : "");
  const [ingredients, setIngredients] = useState<ParamDraft[]>(() => toDrafts(base?.ingredients ?? []));
  const [spec, setSpec] = useState<ParamDraft[]>(() => toDrafts(base?.spec ?? []));
  const [conditions, setConditions] = useState<ParamDraft[]>(() => toDrafts(base?.conditions ?? []));
  const [method, setMethod] = useState(base?.method ?? "");
  const [purpose, setPurpose] = useState(mode === "edit" ? base?.purpose ?? "" : "");
  const [photos, setPhotos] = useState<RndPhoto[]>(mode === "edit" ? base?.photos ?? [] : []);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [newProduct, setNewProduct] = useState("");

  const parent = mode === "improve" ? base : mode === "edit" && base?.parentVersionId
    ? rx.rnd.versions.find((v) => v.id === base.parentVersionId)
    : undefined;

  const draft = useMemo(
    () => ({
      ingredients: fromDrafts(ingredients),
      spec: fromDrafts(spec),
      conditions: fromDrafts(conditions),
    }),
    [ingredients, spec, conditions],
  );
  // 바뀐 조건과 시험 설계(한 가지만 / 여러 가지) — 저장 전에 바로 보여 준다
  const design = parent ? designOf(parent, { ...draft, method }) : undefined;
  const changes = design ? design.changes.map((c) => c.line) : [];
  const medical = medicalTermsIn(`${purpose} ${method}`);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    let productIdToUse = pid;
    if (!productIdToUse) {
      if (!newProduct.trim()) {
        setError("제품 이름을 적어 주세요");
        return;
      }
      productIdToUse = rx.addProduct({ name: newProduct.trim() }).id;
    }
    if (mode === "improve" && !purpose.trim()) {
      setError("개선판은 「왜 바꾸나요」 를 꼭 적어 주세요 — 나중에 전후를 비교할 때 기준이 됩니다");
      return;
    }
    if (mode === "improve" && changes.length === 0) {
      setError("앞 버전과 바뀐 것이 없습니다 — 원료 배합 · 규격 · 제조조건 · 제조방법 중 바꾼 칸을 고쳐 주세요");
      return;
    }
    if (madeAt && !/^\d{4}-\d{2}-\d{2}$/.test(madeAt)) {
      setError("제조일자를 다시 골라 주세요");
      return;
    }
    const fields = {
      status,
      madeAt: madeAt || undefined,
      batchCode: batchCode.trim() || undefined,
      ...draft,
      method: method.trim() || undefined,
      purpose: purpose.trim() || undefined,
      photos,
    };
    if (mode === "edit" && base) {
      rx.updateVersion(base.id, fields, note.trim() || undefined);
      toast(`${rx.versionName(base.id)} 기록을 고쳤습니다 — 변경 이력에 남았습니다`);
      onDone(base);
      return;
    }
    const v = rx.addVersion({
      ...fields,
      productId: productIdToUse,
      parentVersionId: mode === "improve" ? base?.id : undefined,
    });
    toast(`${v.label} 를 등록했습니다`);
    onDone(v);
  };

  const statusOptions: VersionStatus[] = mode === "edit" ? ["trial", "active", "retired"] : ["trial", "active"];

  return (
    <form onSubmit={submit} className="space-y-4" data-version-form={mode}>
      {mode === "improve" && base && (
        <p className="rounded-btn bg-aqua-50 px-3 py-2 text-[0.875rem] font-bold text-aqua-800 ring-1 ring-aqua-100 dark:bg-aqua-400/10 dark:text-aqua-300">
          {rx.versionName(base.id)} 의 기록을 복사해 두었습니다. 바꾼 칸만 고치면 됩니다.
          <span className="mt-0.5 block font-normal text-ink-soft">
            한 번에 한 가지만 바꾸면 반응이 달라졌을 때 그 조건 때문인지 이어 볼 수 있습니다.
          </span>
        </p>
      )}

      {mode !== "edit" && (
        products.length > 0 ? (
          products.length > 1 && (
            <ChoiceChips
              label="제품"
              dataField="rnd-product"
              value={pid}
              options={products.map((p) => ({ value: p.id, label: p.name }))}
              onChange={setPid}
            />
          )
        ) : (
          <div>
            <FieldLabel>제품 이름</FieldLabel>
            <input
              className={inputCls}
              value={newProduct}
              maxLength={40}
              onChange={(e) => setNewProduct(e.target.value)}
              placeholder="예: 정통대왕쑥뜸"
            />
          </div>
        )
      )}

      {(mode === "improve" || purpose) && (
        <div>
          <FieldLabel>왜 바꾸나요 (개선 목적){mode === "improve" && " *"}</FieldLabel>
          <textarea
            className={`${inputCls} min-h-[72px]`}
            value={purpose}
            maxLength={300}
            onChange={(e) => setPurpose(e.target.value)}
            placeholder="예: 「너무 뜨겁다」 는 반응이 반복되어 쑥 양을 줄여 봄"
          />
        </div>
      )}

      <div>
        <FieldLabel>상태</FieldLabel>
        <ChoiceChips
          label="상태"
          dataField="rnd-status"
          value={status}
          options={statusOptions.map((s) => ({
            value: s,
            label: VERSION_STATUS_LABELS[s],
            sub:
              s === "active"
                ? "방문 기록에 미리 골라짐"
                : s === "trial"
                  ? "일부 손님께 시험"
                  : "기록은 남고 선택지에서 빠짐",
          }))}
          onChange={setStatus}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <FieldLabel>제조일자</FieldLabel>
          <input
            type="date"
            className={inputCls}
            value={madeAt}
            onChange={(e) => setMadeAt(e.target.value)}
          />
        </div>
        <div>
          <FieldLabel>제조번호 (선택)</FieldLabel>
          <input
            className={inputCls}
            value={batchCode}
            maxLength={30}
            onChange={(e) => setBatchCode(e.target.value)}
            placeholder="예: 2026-12-A"
          />
        </div>
      </div>

      <ParamRows
        title="원료 배합"
        hint="칩을 누르면 줄이 생깁니다. 값은 실제로 잰 것만 적어 주세요."
        field="rnd-ingredients"
        presets={PRESETS.ingredients}
        rows={ingredients}
        onChange={setIngredients}
      />
      <ParamRows title="규격" field="rnd-spec" presets={PRESETS.spec} rows={spec} onChange={setSpec} />
      <ParamRows
        title="제조조건"
        hint="숫자로 적어야 조건별로 고객 반응을 비교할 수 있습니다."
        field="rnd-conditions"
        presets={PRESETS.conditions}
        rows={conditions}
        onChange={setConditions}
      />

      <div>
        <FieldLabel>제조방법 (선택)</FieldLabel>
        <textarea
          className={`${inputCls} min-h-[88px]`}
          value={method}
          maxLength={1000}
          onChange={(e) => setMethod(e.target.value)}
          placeholder="순서대로 — 예: 반죽 숙성 → 쑥 채우기 → 거즈 감싸기 → 건조"
        />
      </div>

      <PhotoPicker photos={photos} onChange={setPhotos} />

      {mode === "edit" && (
        <div>
          <FieldLabel>고친 이유 (선택 · 변경 이력에 남습니다)</FieldLabel>
          <input
            className={inputCls}
            value={note}
            maxLength={200}
            onChange={(e) => setNote(e.target.value)}
            placeholder="예: 제조일자를 잘못 적어 바로잡음"
          />
        </div>
      )}

      {parent && (
        <div data-version-diff className="rounded-btn bg-card-soft px-3 py-2.5 ring-1 ring-stone-line">
          <p className="eyebrow">{rx.versionName(parent.id)} 에서 바뀐 점</p>
          {design && design.type !== "none" && (
            <p
              className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[0.8125rem] font-extrabold ${
                design.type === "single"
                  ? "bg-aqua-50 text-aqua-800 ring-1 ring-aqua-100 dark:bg-aqua-400/10 dark:text-aqua-300"
                  : "bg-gold-soft/60 text-ink ring-1 ring-gold/30"
              }`}
              data-trial-design={design.type}
            >
              {design.title}
            </p>
          )}
          {design && design.changes.length ? (
            <ul className="mt-1 space-y-0.5 text-[0.875rem] font-bold text-ink">
              {design.changes.map((c) => (
                <li key={`${c.kind}-${c.label}`}>
                  · {c.line} <span className="text-[0.75rem] font-bold text-ink-faint">{CHANGE_KIND_LABELS[c.kind]}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-[0.875rem] text-ink-sub">아직 바뀐 칸이 없습니다.</p>
          )}
          {design?.type === "multi" && (
            <p className="mt-1 text-[0.8125rem] leading-snug text-ink-sub">
              여러 조건을 함께 바꾸면 반응이 달라져도 어느 것 때문인지 가릴 수 없습니다. 괜찮다면 그대로 등록해도 됩니다.
            </p>
          )}
        </div>
      )}

      {medical.length > 0 && (
        <p role="note" className="rounded-btn bg-warn/10 px-3 py-2 text-[0.8125rem] font-bold text-warn-text">
          「{medical.join(", ")}」 처럼 의학적 효과로 읽힐 수 있는 말이 있습니다. 이 기록은 제조 사실과
          고객이 느낀 점을 남기는 곳이라, 효과를 단정하는 말은 피해 주세요.
        </p>
      )}

      <FormActions error={error}>
        <Button variant="ghost" onClick={onCancel}>
          취소
        </Button>
        <Button type="submit">{mode === "edit" ? "고친 내용 저장" : mode === "improve" ? "개선판 등록" : "버전 등록"}</Button>
      </FormActions>
    </form>
  );
}
