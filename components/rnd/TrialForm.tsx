"use client";

/**
 * 시험 기록 — 개선 목적 · 시험조건 · 직접 잰 값 · 결과
 * ===================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 승인된 제안에서 만들어진 시험은 목적이 이미 채워져 있다. 직원은 시험
 * 조건과 잰 값, 결과만 적는다. 판정(채택 · 추가 확인 · 채택 안 함)은 사람이
 * 고른다 — 고객 반응 비교는 「개선 전후 비교」 화면이 숫자로 보여 준다.
 */

import { FormEvent, useState } from "react";
import ChoiceChips from "@/components/ui/ChoiceChips";
import { Button, FieldLabel, FormActions, inputCls } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { todayISO } from "@/lib/utils/date";
import { medicalTermsIn } from "@/lib/rnd/suggest";
import type { RndApi } from "@/lib/rnd/useRnd";
import { RndTrial, TRIAL_OUTCOME_LABELS, TrialOutcome } from "@/lib/rnd/types";
import ParamRows, { ParamDraft, fromDrafts, toDrafts } from "./ParamRows";

const MEASURE_PRESETS = [
  { label: "타는 시간", unit: "분" },
  { label: "최고 온도", unit: "℃" },
  { label: "무게", unit: "g" },
];

export default function TrialForm({
  rx,
  trial,
  versionId,
  onDone,
  onCancel,
}: {
  rx: RndApi;
  trial?: RndTrial;
  /** 새 시험을 이 버전으로 시작 */
  versionId?: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const versions = [...rx.rnd.versions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const firstV = trial?.versionId ?? versionId ?? rx.current?.id ?? versions[0]?.id ?? "";
  const [vId, setVId] = useState(firstV);
  const [baseId, setBaseId] = useState(
    trial?.baselineVersionId ?? rx.rnd.versions.find((v) => v.id === firstV)?.parentVersionId ?? "",
  );
  const [title, setTitle] = useState(trial?.title ?? "");
  const [purpose, setPurpose] = useState(trial?.purpose ?? "");
  const [conditions, setConditions] = useState(trial?.conditions ?? "");
  const [measures, setMeasures] = useState<ParamDraft[]>(() => toDrafts(trial?.measurements ?? []));
  const [result, setResult] = useState(trial?.result ?? "");
  const [outcome, setOutcome] = useState<TrialOutcome>(trial?.outcome ?? "running");
  const [startedAt, setStartedAt] = useState(trial?.startedAt ?? todayISO());
  const [error, setError] = useState("");
  const medical = medicalTermsIn(`${purpose} ${conditions} ${result}`);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!vId) return setError("시험한 버전을 골라 주세요");
    if (!title.trim()) return setError("시험 이름을 적어 주세요");
    if (!purpose.trim()) return setError("개선 목적을 적어 주세요");
    const fields = {
      versionId: vId,
      baselineVersionId: baseId && baseId !== vId ? baseId : undefined,
      title: title.trim(),
      purpose: purpose.trim(),
      conditions: conditions.trim(),
      measurements: fromDrafts(measures),
      result: result.trim() || undefined,
      outcome,
      startedAt: startedAt || todayISO(),
    };
    if (trial) {
      rx.updateTrial(trial.id, fields);
      toast("시험 기록을 고쳤습니다");
    } else {
      rx.addTrial({ ...fields, staffId: undefined });
      toast("시험 기록을 남겼습니다");
    }
    onDone();
  };

  const vOptions = versions.map((v) => ({ value: v.id, label: rx.versionName(v.id) }));

  return (
    <form onSubmit={submit} className="space-y-4" data-trial-form>
      <div>
        <FieldLabel>시험 이름 *</FieldLabel>
        <input
          className={inputCls}
          value={title}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="예: 쑥 35g 시험품 온열감 확인"
        />
      </div>
      <div>
        <FieldLabel>시험한 버전 *</FieldLabel>
        <ChoiceChips label="시험한 버전" dataField="trial-version" value={vId} options={vOptions} maxChips={12} onChange={setVId} />
      </div>
      <div>
        <FieldLabel>비교 기준 (개선 전)</FieldLabel>
        <ChoiceChips
          label="비교 기준"
          dataField="trial-baseline"
          value={baseId}
          maxChips={12}
          options={[...vOptions.filter((o) => o.value !== vId), { value: "", label: "없음" }]}
          onChange={setBaseId}
        />
      </div>
      <div>
        <FieldLabel>개선 목적 *</FieldLabel>
        <textarea className={`${inputCls} min-h-[64px]`} value={purpose} maxLength={300} onChange={(e) => setPurpose(e.target.value)} />
      </div>
      <div>
        <FieldLabel>시험조건</FieldLabel>
        <textarea
          className={`${inputCls} min-h-[64px]`}
          value={conditions}
          maxLength={500}
          onChange={(e) => setConditions(e.target.value)}
          placeholder="예: 같은 시간대 · 같은 직원 · 같은 부위에 두 버전을 번갈아 사용"
        />
      </div>
      <ParamRows
        title="직접 잰 값"
        hint="잰 값만 적습니다. 고객 반응은 방문 기록에서 자동으로 모입니다."
        field="trial-measures"
        presets={MEASURE_PRESETS}
        rows={measures}
        onChange={setMeasures}
      />
      <div>
        <FieldLabel>결과</FieldLabel>
        <textarea
          className={`${inputCls} min-h-[64px]`}
          value={result}
          maxLength={500}
          onChange={(e) => setResult(e.target.value)}
          placeholder="예: 타는 시간 5분 짧아짐. 고객 반응은 비교 화면에서 확인"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_12rem]">
        <div>
          <FieldLabel>판정</FieldLabel>
          <ChoiceChips
            label="판정"
            dataField="trial-outcome"
            value={outcome}
            options={(Object.keys(TRIAL_OUTCOME_LABELS) as TrialOutcome[]).map((o) => ({
              value: o,
              label: TRIAL_OUTCOME_LABELS[o],
            }))}
            onChange={setOutcome}
          />
        </div>
        <div>
          <FieldLabel>시작일</FieldLabel>
          <input type="date" className={inputCls} value={startedAt} onChange={(e) => setStartedAt(e.target.value)} />
        </div>
      </div>
      {medical.length > 0 && (
        <p role="note" className="rounded-btn bg-warn/10 px-3 py-2 text-[0.8125rem] font-bold text-warn-text">
          「{medical.join(", ")}」 처럼 의학적 효과로 읽힐 수 있는 말이 있습니다. 제조 사실과 고객이 느낀 점으로
          적어 주세요.
        </p>
      )}
      <FormActions error={error}>
        <Button variant="ghost" onClick={onCancel}>
          취소
        </Button>
        <Button type="submit">{trial ? "고친 내용 저장" : "시험 기록 남기기"}</Button>
      </FormActions>
    </form>
  );
}
