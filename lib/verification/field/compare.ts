/**
 * 시험 E — 비교 실행기
 * ====================
 *
 * 【3차 고도화 · 2026-12-10】 정답표(5892e6a)와 별도 채점 대조(3e97cf0)를 커밋한 **뒤에**
 * 만든 파일이다. 정답은 referee.ts 가 정하고, 여기서는 같은 126명에 판단 방식들을 돌려
 * 정답과 대조만 한다.
 *
 * 견주는 방식 (기존 방식에도 합리적인 조건을 준다)
 *   ① 고정 기간 7 · 14 · 21 · 30일 — 마지막 방문(없으면 등록일) 뒤 N일 이상
 *   ② 점검표 7 · 14 · 21 · 30일 — 엑셀 고객장부의 네 칸을 매일 훑는 성실한 직원:
 *      마지막 방문 N일 이상 · 남은 횟수 2 이하(0 포함) 또는 최근 120일 안에 산 이용권 다 씀 ·
 *      예약일 3일 안 또는 지남 · 등록 14일 안 새 고객(방문 1회 이하)
 *   ③ 개인 평균주기 — 엑셀에 「평균 간격」 칸을 하나 더 둔 방식: 방문 2회 이상이면
 *      평균 간격보다 오래, 1회 이하면 14일보다 오래 안 오시면 연락
 *   ④ 복합조건 판단 — 기존 신청기술(lib/scoring/priority.ts, 잠금)을 **그대로 부른다**
 *   ⑤ 보완안 시뮬레이션 — ④ 에 「한 번 오시고 예정일 없이 14일이 지난 분」 만 더한 것.
 *      엔진에는 **적용하지 않았다.** A17 원인을 고치면 무엇이 달라지는지 보려는 것이다.
 *
 * 기존 방식 중에서는 결과를 본 뒤 가장 적게 틀린 것과 견준다 (기존 방식에 유리한 쪽).
 */

import type { Customer, Membership, TaskCategory, Visit } from "@/lib/types";
import { DEFAULT_CARE_RULES } from "@/lib/types";
import {
  CustomerFacts,
  calcAvgCycleDays,
  calculateCustomerPriority,
  generateDailyBriefing,
} from "@/lib/scoring/priority";
import { daysAgo, daysFromToday } from "@/lib/utils/date";
import {
  ActionKindE,
  ENGINE_DIFFERENCES,
  FIELD_CASES,
  FIELD_RULES_E,
  FIELD_TEST_BRANCH,
  FIELD_TEST_PREFIX,
  FieldCase,
  FieldRuleE,
  GROUPS,
  GroupKey,
  HYPOTHESES,
  RULE_ACTION_E,
  STORE_STANDARD,
  SituationE,
  TIME_RULES_E,
} from "./cases";
import { Verdict, answerKey } from "./referee";

export const FIELD_VERSION = "3.0";

export const fieldCustomerId = (code: string) => `${FIELD_TEST_PREFIX}${code.toLowerCase()}`;

/** 매장 기록을 실제 화면이 쓰는 자료 모양으로 — 날짜는 오늘 기준 */
export function fieldFacts(c: FieldCase): CustomerFacts {
  const s: SituationE = c.recorded;
  const id = fieldCustomerId(c.code);
  const customer: Customer = {
    id,
    branchId: FIELD_TEST_BRANCH,
    name: `검증고객 ${c.code}`,
    phone: "",
    registeredAt: daysFromToday(s.registered),
    focusBodyParts: [],
    nextManageDate: s.next === undefined ? undefined : daysFromToday(s.next),
    memo: c.purpose,
  };
  const visits: Visit[] = [
    ...s.visits.map((d, i) => ({
      id: `${id}-v${String(i + 1).padStart(2, "0")}`,
      branchId: FIELD_TEST_BRANCH,
      customerId: id,
      visitedAt: `${daysFromToday(d)}T11:00:00+09:00`,
      type: "visit" as const,
      programName: "쑥뜸 케어",
      bodyParts: [],
    })),
    ...(s.consults ?? []).map((d, i) => ({
      id: `${id}-c${String(i + 1).padStart(2, "0")}`,
      branchId: FIELD_TEST_BRANCH,
      customerId: id,
      visitedAt: `${daysFromToday(d)}T15:00:00+09:00`,
      type: "consult" as const,
      bodyParts: [],
    })),
  ];
  const memberships: Membership[] = (s.memberships ?? []).map((m, i) => ({
    id: `${id}-m${i + 1}`,
    branchId: FIELD_TEST_BRANCH,
    customerId: id,
    programName: `쑥뜸 케어 ${m.total}회권`,
    totalCount: m.total,
    remainingCount: m.remaining,
    purchasedAt: daysFromToday(m.purchased),
    price: 0,
    status: m.status ?? (m.remaining > 0 ? "active" : "exhausted"),
  }));
  return { customer, visits, memberships };
}

// ---------- 방식들 ----------

export type FieldMethodKey =
  | "fixed7" | "fixed14" | "fixed21" | "fixed30"
  | "check7" | "check14" | "check21" | "check30"
  | "personal"
  | "composite"
  | "supplement";

export const LEGACY_KEYS: FieldMethodKey[] = [
  "fixed7", "fixed14", "fixed21", "fixed30", "check7", "check14", "check21", "check30", "personal",
];

export interface FieldRow {
  code: string;
  selected: boolean;
  /** 이 방식이 내세운 근거 */
  reasons: string[];
  /** 근거가 실제 사유와 맞는가 (맞게 고른 분만 의미 있음) */
  reasonFits: boolean;
  actionKind?: ActionKindE;
}

/** 근거가 가리키는 현장 기준 */
type Basis = "time" | "plan" | "membership" | "new" | "consult" | "noVisit";
const BASIS_RULES: Record<Basis, FieldRuleE[]> = {
  time: TIME_RULES_E,
  plan: ["F1"],
  membership: ["F4"],
  new: ["F5", "F8"],
  consult: ["F6"],
  noVisit: ["F8"],
};
const BASIS_ACTION: Record<Basis, ActionKindE> = {
  time: "방문 안내",
  plan: "방문 안내",
  membership: "이용권 안내",
  new: "첫 이용 확인",
  consult: "상담 후속",
  noVisit: "첫 이용 확인",
};

function lastVisitDaysAgo(f: CustomerFacts): number | undefined {
  const last = f.visits
    .filter((v) => v.type === "visit")
    .map((v) => v.visitedAt.slice(0, 10))
    .sort()
    .at(-1);
  return last ? daysAgo(last) : undefined;
}

function rowFrom(code: string, truth: Verdict, bases: Array<{ basis: Basis; text: string }>): FieldRow {
  const selected = bases.length > 0;
  const fits = bases.some((b) => BASIS_RULES[b.basis].some((r) => truth.rules.includes(r)));
  return {
    code,
    selected,
    reasons: bases.map((b) => b.text),
    reasonFits: selected && fits,
    actionKind: selected ? BASIS_ACTION[bases[0].basis] : undefined,
  };
}

function fixedRows(facts: CustomerFacts[], key: Verdict[], days: number): FieldRow[] {
  return facts.map((f, i) => {
    const since = lastVisitDaysAgo(f) ?? daysAgo(f.customer.registeredAt);
    const bases = since >= days ? [{ basis: "time" as Basis, text: `마지막 방문 뒤 ${since}일 (기준 ${days}일)` }] : [];
    return rowFrom(FIELD_CASES[i].code, key[i], bases);
  });
}

function checklistRows(facts: CustomerFacts[], key: Verdict[], days: number): FieldRow[] {
  return facts.map((f, i) => {
    const bases: Array<{ basis: Basis; text: string }> = [];
    // 네 칸을 장부 순서대로 — 예약일 · 남은 횟수 · 등록일 · 마지막 방문일
    if (f.customer.nextManageDate) {
      const d = -daysAgo(f.customer.nextManageDate);
      if (d <= STORE_STANDARD.planWindowDays) bases.push({ basis: "plan", text: `예약일 ${d >= 0 ? `${d}일 뒤` : `${-d}일 지남`}` });
    }
    const low = f.memberships.find((m) => m.status === "active" && m.remainingCount <= STORE_STANDARD.membershipLowCount);
    const usedUp = f.memberships.find(
      (m) => m.status === "exhausted" && daysAgo(m.purchasedAt) <= STORE_STANDARD.recentPurchaseDays,
    );
    const anyActiveLeft = f.memberships.some((m) => m.status === "active" && m.remainingCount > 0);
    if (low) bases.push({ basis: "membership", text: `남은 횟수 ${low.remainingCount}회` });
    else if (usedUp && !anyActiveLeft) bases.push({ basis: "membership", text: "이용권 다 씀" });
    const visits = f.visits.filter((v) => v.type === "visit").length;
    if (daysAgo(f.customer.registeredAt) <= STORE_STANDARD.newCustomerDays && visits <= 1)
      bases.push({ basis: "new", text: "등록 2주 안 새 고객" });
    const since = lastVisitDaysAgo(f) ?? daysAgo(f.customer.registeredAt);
    if (since >= days) bases.push({ basis: visits === 0 ? "noVisit" : "time", text: `마지막 방문 뒤 ${since}일 (기준 ${days}일)` });
    return rowFrom(FIELD_CASES[i].code, key[i], bases);
  });
}

function personalRows(facts: CustomerFacts[], key: Verdict[]): FieldRow[] {
  return facts.map((f, i) => {
    const avg = calcAvgCycleDays(f.visits);
    const last = lastVisitDaysAgo(f);
    const since = last ?? daysAgo(f.customer.registeredAt);
    const limit = avg ?? STORE_STANDARD.defaultCycleDays;
    const bases: Array<{ basis: Basis; text: string }> =
      since > limit
        ? [{ basis: last === undefined ? "noVisit" : "time", text: `${since}일째 · ${avg ? `평균 간격 ${avg}일` : "기본 14일"}보다 늦음` }]
        : [];
    return rowFrom(FIELD_CASES[i].code, key[i], bases);
  });
}

const CATEGORY_BASIS: Record<TaskCategory, Basis | undefined> = {
  revisit_due: "time",
  dormant: "time",
  membership_low: "membership",
  new_followup: "new",
  consult_no_booking: "consult",
  focus_care: undefined,
};

function compositeRows(facts: CustomerFacts[], key: Verdict[], supplement: boolean): FieldRow[] {
  const tasks = generateDailyBriefing(facts, DEFAULT_CARE_RULES, []);
  return facts.map((f, i) => {
    const t = tasks.find((x) => x.customerId === f.customer.id);
    const p = calculateCustomerPriority(f, DEFAULT_CARE_RULES);
    const truth = key[i];
    if (t) {
      // revisit_due 는 예정일(F1) 과 주기(F2 · F3) 둘 다에서 나온다 — 근거 문장으로 가른다
      const fits = p.categories.some((cat) => {
        if (cat === "revisit_due")
          return truth.rules.some((r) => ["F1", "F2", "F3"].includes(r));
        const b = CATEGORY_BASIS[cat];
        return !!b && BASIS_RULES[b].some((r) => truth.rules.includes(r));
      });
      const primary = CATEGORY_BASIS[t.category];
      return {
        code: FIELD_CASES[i].code,
        selected: true,
        reasons: p.reasons,
        reasonFits: fits,
        actionKind: primary ? BASIS_ACTION[primary] : undefined,
      };
    }
    if (supplement) {
      const visits = f.visits.filter((v) => v.type === "visit").length;
      const since = lastVisitDaysAgo(f);
      if (
        visits === 1 &&
        !f.customer.nextManageDate &&
        since !== undefined &&
        since > DEFAULT_CARE_RULES.defaultCycleDays &&
        since < DEFAULT_CARE_RULES.dormantDays
      ) {
        return {
          code: FIELD_CASES[i].code,
          selected: true,
          reasons: [`방문 1회 · ${since}일째 — 기본 주기 ${DEFAULT_CARE_RULES.defaultCycleDays}일 초과 (보완안)`],
          reasonFits: truth.rules.includes("F3") || truth.rules.includes("F2"),
          actionKind: "방문 안내",
        };
      }
    }
    return { code: FIELD_CASES[i].code, selected: false, reasons: [], reasonFits: false };
  });
}

// ---------- 재기 ----------

export interface FieldMetrics {
  n: number;
  selected: number;
  correct: number;
  missed: number;
  over: number;
  errors: number;
  /** 맞힌 비율 */
  accuracy: number;
  /** 연락이 필요한 분 중 고른 비율 (놓치지 않음) */
  recall: number;
  /** 고른 분 중 정말 필요한 비율 */
  precision: number;
  /** 맞게 고른 분 중 근거가 실제 사유와 맞는 수 */
  reasonMatched: number;
  /** 맞게 고른 분 중 할 일 종류가 맞는 수 */
  actionMatched: number;
  truePositives: number;
  missedCodes: string[];
  overCodes: string[];
}

const r4 = (x: number) => Math.round(x * 10000) / 10000;

export function measureField(rows: FieldRow[], key: Verdict[], only?: (c: FieldCase) => boolean): FieldMetrics {
  const idx = FIELD_CASES.map((c, i) => i).filter((i) => !only || only(FIELD_CASES[i]));
  const sel = idx.filter((i) => rows[i].selected);
  const need = idx.filter((i) => key[i].needs);
  const tp = sel.filter((i) => key[i].needs);
  const missed = need.filter((i) => !rows[i].selected);
  const over = sel.filter((i) => !key[i].needs);
  const reasonMatched = tp.filter((i) => rows[i].reasonFits).length;
  const actionMatched = tp.filter((i) => {
    const a = rows[i].actionKind;
    return !!a && key[i].rules.some((r) => RULE_ACTION_E[r] === a);
  }).length;
  const errors = missed.length + over.length;
  return {
    n: idx.length,
    selected: sel.length,
    correct: idx.length - errors,
    missed: missed.length,
    over: over.length,
    errors,
    accuracy: idx.length ? r4((idx.length - errors) / idx.length) : 0,
    recall: need.length ? r4(tp.length / need.length) : 0,
    precision: sel.length ? r4(tp.length / sel.length) : 0,
    reasonMatched,
    actionMatched,
    truePositives: tp.length,
    missedCodes: missed.map((i) => FIELD_CASES[i].code),
    overCodes: over.map((i) => FIELD_CASES[i].code),
  };
}

export interface FieldMethod {
  key: FieldMethodKey;
  label: string;
  family: "legacy" | "composite" | "simulation";
  rows: FieldRow[];
  all: FieldMetrics;
  /** 판단이 갈릴 수 있는 사례를 뺀 값 */
  clear: FieldMetrics;
  /** 기록 누락 묶음(G7)을 뺀 값 */
  noRecordGap: FieldMetrics;
  /** 묶음별 틀린 수 */
  byGroup: Record<GroupKey, { n: number; errors: number; missed: number; over: number }>;
}

export const METHOD_LABELS: Record<FieldMethodKey, string> = {
  fixed7: "고정 7일",
  fixed14: "고정 14일",
  fixed21: "고정 21일",
  fixed30: "고정 30일",
  check7: "점검표 (7일)",
  check14: "점검표 (14일)",
  check21: "점검표 (21일)",
  check30: "점검표 (30일)",
  personal: "개인 평균주기",
  composite: "복합조건 판단 (기존 신청기술)",
  supplement: "보완안 시뮬레이션 (엔진 미적용)",
};

function methodOf(key: FieldMethodKey, rows: FieldRow[], answer: Verdict[]): FieldMethod {
  const byGroup = Object.fromEntries(
    (Object.keys(GROUPS) as GroupKey[]).map((g) => {
      const m = measureField(rows, answer, (c) => c.group === g);
      return [g, { n: m.n, errors: m.errors, missed: m.missed, over: m.over }];
    }),
  ) as FieldMethod["byGroup"];
  return {
    key,
    label: METHOD_LABELS[key],
    family: key === "composite" ? "composite" : key === "supplement" ? "simulation" : "legacy",
    rows,
    all: measureField(rows, answer),
    clear: measureField(rows, answer, (c) => !c.ambiguous),
    noRecordGap: measureField(rows, answer, (c) => c.group !== "G7"),
    byGroup,
  };
}

// ---------- 실행 ----------

export interface HypothesisResult {
  id: string;
  text: string;
  supported: boolean;
  evidence: string;
}

export interface FieldReport {
  version: string;
  runAt: string;
  cases: number;
  truth: { needs: number; notNeeded: number; ambiguous: string[] };
  rules: typeof FIELD_RULES_E;
  engineDifferences: readonly string[];
  methods: FieldMethod[];
  bestLegacy: { all: FieldMethodKey; clear: FieldMethodKey; noRecordGap: FieldMethodKey };
  hypotheses: HypothesisResult[];
  /** 기존 방식 중 최선과 한 명씩 맞대어 — 한쪽만 맞힌 사례 */
  paired: { against: FieldMethodKey; onlyComposite: string[]; onlyLegacy: string[]; bothWrong: string[] };
  /** 기존 방식 중 놓친 분이 가장 적은 것 (대신 지나치게 고른 수) */
  highestRecallLegacy: { key: FieldMethodKey; missed: number; over: number };
  /** 같은 자료로 한 번 더 돌린 결과가 같은가 */
  repeatable: boolean;
}

function bestOf(methods: FieldMethod[], pick: (m: FieldMethod) => FieldMetrics): FieldMethodKey {
  return [...methods]
    .filter((m) => m.family === "legacy")
    .sort((a, b) => pick(a).errors - pick(b).errors || LEGACY_KEYS.indexOf(a.key) - LEGACY_KEYS.indexOf(b.key))[0].key;
}

export function runFieldComparison(runAt: string = new Date().toISOString()): FieldReport {
  const answer = answerKey();
  const facts = FIELD_CASES.map(fieldFacts);

  const rowsFor = (k: FieldMethodKey): FieldRow[] => {
    if (k.startsWith("fixed")) return fixedRows(facts, answer, Number(k.slice(5)));
    if (k.startsWith("check")) return checklistRows(facts, answer, Number(k.slice(5)));
    if (k === "personal") return personalRows(facts, answer);
    return compositeRows(facts, answer, k === "supplement");
  };
  const keys: FieldMethodKey[] = [...LEGACY_KEYS, "composite", "supplement"];
  const methods = keys.map((k) => methodOf(k, rowsFor(k), answer));
  const m = (k: FieldMethodKey) => methods.find((x) => x.key === k)!;
  const comp = m("composite");
  const sel = (k: FieldMethodKey, code: string) => m(k).rows.find((r) => r.code === code)!.selected;

  const bestLegacy = {
    all: bestOf(methods, (x) => x.all),
    clear: bestOf(methods, (x) => x.clear),
    noRecordGap: bestOf(methods, (x) => x.noRecordGap),
  };

  const f3 = answer.filter((a) => a.rules.includes("F3") && a.rules.length === 1).map((a) => a.code);
  const groupErr = (k: FieldMethodKey) => m(k).byGroup;
  const g7 = groupErr("composite").G7;
  const worstGroupRate = Math.max(
    ...(Object.keys(GROUPS) as GroupKey[]).map((g) => groupErr("composite")[g].errors / groupErr("composite")[g].n),
  );

  const hyp = (id: string, supported: boolean, evidence: string): HypothesisResult => ({
    id,
    text: HYPOTHESES.find((h) => h.id === id)!.text,
    supported,
    evidence,
  });

  const best = m(bestLegacy.all);
  const hypotheses: HypothesisResult[] = [
    hyp("H1", comp.all.errors < best.all.errors,
      `복합조건 ${comp.all.errors}건 · 기존 방식 중 최선(${best.label}) ${best.all.errors}건`),
    hyp("H2", g7.errors * 2 >= g7.n && g7.errors / g7.n >= worstGroupRate,
      `복합조건의 G7 틀린 수 ${g7.errors}/${g7.n} — 묶음 중 가장 높은 비율 ${Math.round(worstGroupRate * 100)}%`),
    hyp("H3", f3.every((c) => !sel("composite", c)) && f3.every((c) => sel("supplement", c)),
      `한 번 오신 분 ${f3.length}명(${f3.join(" · ")}) — 복합조건 고름 ${f3.filter((c) => sel("composite", c)).length}명 · 보완안 고름 ${f3.filter((c) => sel("supplement", c)).length}명`),
    hyp("H4", ["E099", "E100", "E101"].every((c) => sel("composite", c)),
      `E099 · E100 · E101 — 복합조건 고름 ${["E099", "E100", "E101"].filter((c) => sel("composite", c)).length}/3`),
    hyp("H5", ["E053", "E054"].every((c) => sel("composite", c)),
      `E053 · E054 — 복합조건 고름 ${["E053", "E054"].filter((c) => sel("composite", c)).length}/2`),
    hyp("H6", ["E103", "E104"].every((c) => sel("composite", c)),
      `E103 · E104 — 복합조건 고름 ${["E103", "E104"].filter((c) => sel("composite", c)).length}/2`),
    hyp("H7", ["E077", "E086", "E088"].every((c) => !sel("composite", c)),
      `E077 · E086 · E088 — 복합조건 놓침 ${["E077", "E086", "E088"].filter((c) => !sel("composite", c)).length}/3`),
    hyp("H8", ["E044", "E069", "E093"].every((c) => !sel("composite", c)),
      `E044 · E069 · E093 — 복합조건 놓침 ${["E044", "E069", "E093"].filter((c) => !sel("composite", c)).length}/3`),
  ];

  const bl = m(bestLegacy.all);
  const right = (x: FieldMethod, i: number) => x.rows[i].selected === answer[i].needs;
  const paired = {
    against: bestLegacy.all,
    onlyComposite: FIELD_CASES.filter((c, i) => right(comp, i) && !right(bl, i)).map((c) => c.code),
    onlyLegacy: FIELD_CASES.filter((c, i) => !right(comp, i) && right(bl, i)).map((c) => c.code),
    bothWrong: FIELD_CASES.filter((c, i) => !right(comp, i) && !right(bl, i)).map((c) => c.code),
  };
  const hr = [...methods]
    .filter((x) => x.family === "legacy")
    .sort((a, b) => a.all.missed - b.all.missed || a.all.over - b.all.over)[0];
  const highestRecallLegacy = { key: hr.key, missed: hr.all.missed, over: hr.all.over };

  const again = compositeRows(FIELD_CASES.map(fieldFacts), answer, false);
  const repeatable = JSON.stringify(again) === JSON.stringify(comp.rows);

  return {
    version: FIELD_VERSION,
    runAt,
    cases: FIELD_CASES.length,
    truth: {
      needs: answer.filter((a) => a.needs).length,
      notNeeded: answer.filter((a) => !a.needs).length,
      ambiguous: FIELD_CASES.filter((c) => c.ambiguous).map((c) => c.code),
    },
    rules: FIELD_RULES_E,
    engineDifferences: ENGINE_DIFFERENCES,
    methods,
    bestLegacy,
    hypotheses,
    paired,
    highestRecallLegacy,
    repeatable,
  };
}

// ---------- 결과 파일 ----------

const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

export function fieldMethodsCsv(r: FieldReport): string {
  const head = ["방식", "구분", "고른 수", "맞힌 수", "놓친 수", "지나치게 고른 수", "틀린 수", "정확도", "놓치지 않은 비율(재현율)", "고른 것 중 맞은 비율(정밀도)",
    "근거 맞음", "할 일 맞음", "맞게 고른 수", "판단 갈리는 6명 뺀 틀린 수", "기록 누락 묶음 뺀 틀린 수"];
  const rows = r.methods.map((m) => [m.label, m.family === "legacy" ? "기존 방식" : m.family === "composite" ? "기존 신청기술" : "보완안(미적용)",
    m.all.selected, m.all.correct, m.all.missed, m.all.over, m.all.errors, pct(m.all.accuracy), pct(m.all.recall), pct(m.all.precision),
    m.all.reasonMatched, m.all.actionMatched, m.all.truePositives, m.clear.errors, m.noRecordGap.errors].map(q).join(","));
  return [head.map(q).join(","), ...rows].join("\r\n");
}

export function fieldGroupsCsv(r: FieldReport): string {
  const groups = Object.keys(GROUPS) as GroupKey[];
  const head = ["방식", ...groups.map((g) => `${g} ${GROUPS[g]} 틀린 수`)];
  const rows = r.methods.map((m) => [m.label, ...groups.map((g) => `${m.byGroup[g].errors}/${m.byGroup[g].n}`)].map(q).join(","));
  return [head.map(q).join(","), ...rows].join("\r\n");
}

export function fieldCustomersCsv(r: FieldReport): string {
  const key = answerKey();
  const head = ["code", "묶음", "상황", "정답", "해당 기준", "판단 갈림", ...r.methods.map((m) => m.label), "복합조건 근거"];
  const comp = r.methods.find((m) => m.key === "composite")!;
  const rows = FIELD_CASES.map((c, i) => {
    const mark = (m: FieldMethod) => {
      const s = m.rows[i].selected;
      const ok = s === key[i].needs;
      return `${s ? "연락" : "-"}${ok ? "" : s ? " (지나침)" : " (놓침)"}`;
    };
    return [c.code, GROUPS[c.group], c.purpose, key[i].needs ? "연락 필요" : "필요 없음", key[i].rules.join(" · "), c.ambiguous ? "예" : "",
      ...r.methods.map(mark), comp.rows[i].reasons.join(" · ")].map(q).join(",");
  });
  return [head.map(q).join(","), ...rows].join("\r\n");
}

export function fieldMarkdown(r: FieldReport): string {
  const L: string[] = [];
  const comp = r.methods.find((m) => m.key === "composite")!;
  const sup = r.methods.find((m) => m.key === "supplement")!;
  const best = r.methods.find((m) => m.key === r.bestLegacy.all)!;
  L.push(`# 시험 E — 다양한 조건의 가상 고객 ${r.cases}명 비교시험 (${r.version}) — 결과`, "");
  L.push(`- 실행 시각: ${r.runAt}`);
  L.push(`- 정답: 연락 필요 ${r.truth.needs}명 · 필요 없음 ${r.truth.notNeeded}명 (정답표 커밋 \`5892e6a\` · 별도 채점 126/126 일치 \`3e97cf0\` — 둘 다 이 실행기보다 먼저)`);
  L.push(`- 판단이 갈릴 수 있는 사례 ${r.truth.ambiguous.length}명: ${r.truth.ambiguous.join(" · ")} — 뺀 결과도 함께 적는다`);
  L.push(`- 재현성: 같은 자료로 다시 돌린 결과 ${r.repeatable ? "같음" : "**다름**"}`, "");
  L.push("> 전부 시험용 가상 자료다. 「판단 방식이 어떻게 갈리는가」 의 증거이지 매장 성과가 아니다.", "");
  L.push("## 방식별 결과", "");
  L.push("| 방식 | 고른 수 | 놓침 | 지나침 | **틀린 수** | 정확도 | 놓치지 않은 비율 | 고른 것 중 맞음 | 근거 맞음 | 할 일 맞음 |");
  L.push("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const m of r.methods)
    L.push(`| ${m.key === r.bestLegacy.all ? "**" + m.label + "** (기존 중 최선)" : m.label} | ${m.all.selected} | ${m.all.missed} | ${m.all.over} | **${m.all.errors}** | ${pct(m.all.accuracy)} | ${pct(m.all.recall)} | ${pct(m.all.precision)} | ${m.all.reasonMatched}/${m.all.truePositives} | ${m.all.actionMatched}/${m.all.truePositives} |`);
  L.push("");
  L.push(`기존 방식 9가지 중 가장 적게 틀린 것: **${best.label} ${best.all.errors}건** (결과를 본 뒤 고름 — 기존 방식에 유리한 쪽). 복합조건 판단: **${comp.all.errors}건**.`, "");
  L.push("## 한 명씩 맞대어 보기", "");
  L.push(`${METHOD_LABELS[r.paired.against]} 과 복합조건 판단을 같은 고객끼리 견주면 —`);
  L.push(`- 복합조건만 맞힘 **${r.paired.onlyComposite.length}명**: ${r.paired.onlyComposite.join(" · ") || "없음"}`);
  L.push(`- ${METHOD_LABELS[r.paired.against]}만 맞힘 **${r.paired.onlyLegacy.length}명**: ${r.paired.onlyLegacy.join(" · ") || "없음"}`);
  L.push(`- 둘 다 틀림 ${r.paired.bothWrong.length}명: ${r.paired.bothWrong.join(" · ") || "없음"}`, "");
  L.push("가상 자료는 사례를 사람이 골라 만든 것이라 통계적 유의성은 따지지 않는다. 어떤 상황에서 어느 쪽이 맞는지를 보는 표다.", "");
  const hrM = r.methods.find((x) => x.key === r.highestRecallLegacy.key)!;
  L.push("## 읽는 법 — 놓침과 지나침은 맞바꿀 수 있다", "");
  L.push(`놓친 분만 보면 기존 방식 중 **${hrM.label}** 이 가장 적다(${r.highestRecallLegacy.missed}명). 대신 연락할 필요가 없는 ${r.highestRecallLegacy.over}명에게도 연락하게 된다. ` +
    `복합조건 판단은 놓침 ${comp.all.missed}명 · 지나침 ${comp.all.over}명이다. 어느 쪽이 나은지는 「전화 한 통의 수고」 와 「놓친 한 분」 의 무게를 매장이 어떻게 보느냐에 달렸다 — 이 시험은 그 둘을 따로 보인다.`, "");
  L.push("## 결과가 흔들리지 않는가 (민감도)", "");
  L.push("| 방식 | 전체 틀린 수 | 판단 갈리는 사례 뺌 | 기록 누락 묶음(G7) 뺌 |", "|---|---:|---:|---:|");
  for (const m of r.methods) L.push(`| ${m.label} | ${m.all.errors}/${m.all.n} | ${m.clear.errors}/${m.clear.n} | ${m.noRecordGap.errors}/${m.noRecordGap.n} |`);
  L.push("", `기존 중 최선 — 전체: ${METHOD_LABELS[r.bestLegacy.all]} · 갈리는 사례 뺌: ${METHOD_LABELS[r.bestLegacy.clear]} · G7 뺌: ${METHOD_LABELS[r.bestLegacy.noRecordGap]}`, "");
  L.push("## 묶음별 틀린 수", "");
  const groups = Object.keys(GROUPS) as GroupKey[];
  L.push(`| 방식 | ${groups.map((g) => `${g} ${GROUPS[g]}`).join(" | ")} |`, `|---|${groups.map(() => "---:").join("|")}|`);
  for (const m of r.methods) L.push(`| ${m.label} | ${groups.map((g) => `${m.byGroup[g].errors}/${m.byGroup[g].n}`).join(" | ")} |`);
  L.push("");
  L.push("## 미리 적은 가설 — 맞았나", "");
  L.push("| | 가설 | 결과 | 근거 |", "|---|---|---|---|");
  for (const h of r.hypotheses) L.push(`| ${h.id} | ${h.text} | ${h.supported ? "맞음" : "**맞지 않음**"} | ${h.evidence} |`);
  L.push("");
  L.push("## 복합조건 판단이 틀린 사례 (숨기지 않음)", "");
  L.push(`- 놓침 ${comp.all.missed}명: ${comp.all.missedCodes.join(" · ") || "없음"}`);
  L.push(`- 지나침 ${comp.all.over}명: ${comp.all.overCodes.join(" · ") || "없음"}`, "");
  L.push("## 보완안 시뮬레이션 (엔진에 적용하지 않음)", "");
  L.push(`「한 번 오시고 예정일 없이 14일이 지난 분」 을 더하면 틀린 수 ${comp.all.errors} → ${sup.all.errors}. ` +
    `새로 고른 분: ${sup.rows.filter((x, i) => x.selected && !comp.rows[i].selected).map((x) => x.code).join(" · ") || "없음"}. ` +
    `잠긴 엔진은 고치지 않았다 — 적용할지는 실제 운영 기록으로 부작용(한 번만 오실 분께 연락)을 본 뒤 정한다.`, "");
  L.push("## 현장 기준이 엔진과 다르게 보는 곳 (실행 전에 밝힘)", "");
  for (const d of r.engineDifferences) L.push(`- ${d}`);
  L.push("");
  L.push("## 현장 판단 기준 (정답을 매긴 문장)", "");
  for (const [k, v] of Object.entries(r.rules)) L.push(`- **${k} ${v.title}** — ${v.text}`);
  return L.join("\n");
}
