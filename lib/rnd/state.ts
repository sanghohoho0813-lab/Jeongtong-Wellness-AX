/**
 * 제품 연구 자료 — 읽기 보정 · 버전 이름 · 변경 이력
 * ================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 기기 저장소 · 백업 파일 · 서버에서 읽은 자료는 모양이 깨져 있을 수 있다.
 * 한 줄이 깨졌다고 화면 전체가 멈추면 안 되므로, 못 읽는 줄은 빼고
 * 나머지로 연다 (스토어의 sanitize 와 같은 원칙).
 */

import { changeLine, diffVersions } from "./analysis";
import {
  DISCOMFORT_CODES,
  EMPTY_RND,
  ProductVersion,
  RndChangeEntry,
  RndParam,
  RndState,
  VERSION_STATUS_LABELS,
} from "./types";

const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

function cleanParams(v: unknown): RndParam[] {
  return arr<RndParam>(v)
    .filter((p) => p && isStr(p.label))
    .map((p) => ({
      label: p.label.trim(),
      value: typeof p.value === "number" && Number.isFinite(p.value) ? p.value : undefined,
      text: isStr(p.text) ? p.text : undefined,
      unit: isStr(p.unit) ? p.unit : undefined,
    }));
}

/** 저장된 제품 연구 자료를 믿을 수 있는 모양으로 — 없으면 빈 자료 */
export function sanitizeRnd(raw: unknown): RndState {
  if (!raw || typeof raw !== "object") return { ...EMPTY_RND };
  const r = raw as Partial<RndState>;
  const versions = arr<ProductVersion>(r.versions)
    .filter((v) => v && isStr(v.id) && isStr(v.productId) && isStr(v.label))
    .map((v) => ({
      ...v,
      status: v.status in VERSION_STATUS_LABELS ? v.status : "trial",
      ingredients: cleanParams(v.ingredients),
      spec: cleanParams(v.spec),
      conditions: cleanParams(v.conditions),
      photos: arr<ProductVersion["photos"][number]>(v.photos).filter(
        (p) => p && isStr(p.id) && isStr(p.dataUrl) && p.dataUrl.startsWith("data:image/"),
      ),
      changeLog: arr<RndChangeEntry>(v.changeLog).filter((c) => c && isStr(c.at)),
    }));
  return {
    products: arr<RndState["products"][number]>(r.products).filter(
      (p) => p && isStr(p.id) && isStr(p.name),
    ),
    versions,
    trials: arr<RndState["trials"][number]>(r.trials)
      .filter((t) => t && isStr(t.id) && isStr(t.versionId))
      .map((t) => ({ ...t, measurements: cleanParams(t.measurements) })),
    feedback: arr<RndState["feedback"][number]>(r.feedback)
      .filter((f) => f && isStr(f.visitId))
      .map((f) => ({
        ...f,
        discomforts: arr<string>(f.discomforts).filter((d): d is (typeof DISCOMFORT_CODES)[number] =>
          (DISCOMFORT_CODES as string[]).includes(d),
        ),
      })),
    decisions: arr<RndState["decisions"][number]>(r.decisions).filter(
      (d) => d && isStr(d.suggestionId) && (d.status === "approved" || d.status === "rejected") && d.snapshot,
    ),
    followups: arr<RndState["followups"][number]>(r.followups).filter(
      (f) => f && isStr(f.id) && isStr(f.customerId),
    ),
  };
}

/** 다음 버전 이름 — 같은 제품의 가장 큰 vN 다음 */
export function nextVersionLabel(versions: ProductVersion[], productId: string): string {
  const nums = versions
    .filter((v) => v.productId === productId)
    .map((v) => Number(/^v(\d+)/i.exec(v.label)?.[1] ?? 0));
  return `v${Math.max(0, ...nums) + 1}`;
}

const FIELD_NAMES: Partial<Record<keyof ProductVersion, string>> = {
  label: "버전 이름",
  status: "상태",
  madeAt: "제조일자",
  batchCode: "제조번호",
  method: "제조방법",
  purpose: "개선 목적",
  parentVersionId: "개선 전 버전",
};

/**
 * 버전 수정 → 무엇이 바뀌었는지 한 줄로 남긴다.
 * 바뀐 것이 없으면 undefined (빈 이력을 쌓지 않는다).
 */
export function changeEntryFor(
  before: ProductVersion,
  after: ProductVersion,
  at: string,
  staffId?: string,
  note?: string,
): RndChangeEntry | undefined {
  const fields: string[] = [];
  const details: string[] = [];
  for (const [k, name] of Object.entries(FIELD_NAMES) as Array<[keyof ProductVersion, string]>) {
    const b = before[k] ?? "";
    const a = after[k] ?? "";
    if (b !== a) {
      fields.push(name);
      if (k === "status")
        details.push(
          `상태 ${VERSION_STATUS_LABELS[before.status]} → ${VERSION_STATUS_LABELS[after.status]}`,
        );
      else if (k === "madeAt" || k === "batchCode" || k === "label")
        details.push(`${name} ${b || "없음"} → ${a || "없음"}`);
    }
  }
  const params = diffVersions(before, after);
  for (const g of ["원료 배합", "규격", "제조조건"] as const) {
    if (params.some((c) => c.group === g)) fields.push(g);
  }
  details.push(...params.map(changeLine));
  const beforePhotos = before.photos.map((p) => p.id).join(",");
  const afterPhotos = after.photos.map((p) => p.id).join(",");
  if (beforePhotos !== afterPhotos) {
    fields.push("사진");
    details.push(`사진 ${before.photos.length}장 → ${after.photos.length}장`);
  }
  if (fields.length === 0) return undefined;
  return { at, staffId, fields, details, note: note?.trim() || undefined };
}
