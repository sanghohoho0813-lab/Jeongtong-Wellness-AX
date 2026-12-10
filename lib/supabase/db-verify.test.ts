/**
 * 격리된 로컬 Postgres 에서 제품 연구 표 · 권한(RLS) · 저장/복원 · 동기화 올리기를 확인한다
 * =====================================================================================
 *
 * 【3차 고도화 · 2026-12-10】  npm run db:verify
 *
 * - scripts/db/local-pg.sh 가 임시 폴더에 새 Postgres 를 띄우고(네트워크 포트 없음)
 *   Supabase 흉내(역할 · auth.uid · 기본 권한) + 저장소 SQL 네 개를 운영 순서대로 올린다.
 * - 이 시험은 그 DB 에만 접속한다. 접속값이 없으면(평소 npm test) 통째로 건너뛴다.
 * - 운영 · 개발 Supabase 에는 접속하지 않는다. 주소 · 키를 읽지도 않는다.
 * - 넣는 자료는 검증용 가상 자료(buildScenarioPart)와 이 파일의 가상 계정뿐이다.
 *
 * 사람을 바꾸는 방법은 실제 Supabase 와 같다: role authenticated + request.jwt.claims 의 sub.
 */

import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { buildScenarioPart, VERIFY_BRANCH_ID } from "@/lib/env/verify-dataset";
import { EMPTY_RND } from "@/lib/rnd/types";
import {
  decisionToRow,
  feedbackToRow,
  followupToRow,
  mergeRnd,
  normalizeIds,
  productToRow,
  rowsToRnd,
  trialToRow,
  versionToRow,
} from "./rnd-mappers";
import { toUuid } from "./ids";
import {
  dayToRow,
  outcomeToRow,
  prefToRow,
  rowsToPilot,
  rowsToPrefs,
  settingsToRow,
} from "./pilot-mappers";
import type { ContactPref, PilotDay, PilotOutcome, PilotState } from "@/lib/pilot/types";
import { LEGACY_DEFAULT } from "@/lib/pilot/legacy";

const SOCK = process.env.JT_PG_SOCKET;
const PORT = process.env.JT_PG_PORT ?? "55432";
const PSQL = process.env.JT_PG_PSQL ?? "psql";
/** 이 기기의 다른 접속 설정(PGHOST · DATABASE_URL 등)을 물려받지 않는다 */
const PG_ENV = { PATH: process.env.PATH ?? "", PGOPTIONS: "-c client_min_messages=warning" } as unknown as NodeJS.ProcessEnv;

// 가상 계정 · 지점 (실제 사람 · 매장이 아니다)
const HQ = "00000000-0000-4000-8000-0000000000a0";
const BA = toUuid(VERIFY_BRANCH_ID); // 검증 매장 A — 제품 시나리오가 올라가는 지점
const BB = "00000000-0000-4000-8000-0000000000b2"; // 검증 매장 B
const U = {
  ownerA: "00000000-0000-4000-8000-000000000a01",
  staffA: "00000000-0000-4000-8000-000000000a02",
  retiredA: "00000000-0000-4000-8000-000000000a03",
  ownerB: "00000000-0000-4000-8000-000000000b01",
  customerA: "00000000-0000-4000-8000-000000000c01",
} as const;
type Who = keyof typeof U | "anon" | "super";

const RND_TABLES = [
  "rnd_products",
  "rnd_product_versions",
  "rnd_trials",
  "rnd_visit_feedback",
  "rnd_suggestion_decisions",
  "rnd_followups",
] as const;
type RndTable = (typeof RND_TABLES)[number];

/* 현장 실증 (개발 마감 · 접수일 뒤) — supabase/pilot.sql */
const PILOT_TABLES = ["pilot_settings", "pilot_days", "pilot_outcomes", "contact_prefs"] as const;
type PilotTable = (typeof PILOT_TABLES)[number];

function run(q: string, who: Who): string {
  const as =
    who === "super"
      ? ""
      : who === "anon"
        ? "set role anon;"
        : `set role authenticated; set "request.jwt.claims" to '${JSON.stringify({ sub: U[who], role: "authenticated" })}';`;
  return execFileSync(
    PSQL,
    ["-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-h", SOCK!, "-p", PORT, "-U", "postgres", "-d", "postgres", "-c", as + q],
    {
      encoding: "utf8",
      env: PG_ENV,
      stdio: ["ignore", "pipe", "pipe"],
    },
  ).trim();
}

/** 실패하면 오류 문장, 성공하면 "" */
function err(q: string, who: Who): string {
  try {
    run(q, who);
    return "";
  } catch (e) {
    return String((e as { stderr?: string }).stderr ?? e);
  }
}

const count = (t: string, who: Who) => Number(run(`select count(*) from ${t};`, who));
/** UPDATE · DELETE 가 실제로 바꾼 줄 수 */
const affected = (stmt: string, who: Who) => Number(run(`with x as (${stmt} returning 1) select count(*) from x;`, who));
const json = (rows: unknown[]) => `$J$${JSON.stringify(rows)}$J$::jsonb`;
const insertRows = (t: RndTable | PilotTable, rows: Record<string, unknown>[]) =>
  `insert into ${t} select * from jsonb_populate_recordset(null::${t}, ${json(rows)});`;

/** supabase-js upsert(onConflict) 와 같은 SQL — 동기화가 같은 줄을 다시 올릴 때 */
function upsertRows(t: RndTable | PilotTable, rows: Record<string, unknown>[], conflict: string): string {
  const cols = Object.keys(rows[0]);
  const keys = conflict.split(",");
  const set = cols.filter((c) => !keys.includes(c)).map((c) => `${c} = excluded.${c}`).join(", ");
  return `insert into ${t} (${cols.join(",")}) select ${cols.join(",")} from jsonb_populate_recordset(null::${t}, ${json(rows)}) on conflict (${conflict}) do update set ${set};`;
}

const readAll = (t: RndTable | PilotTable, who: Who) =>
  JSON.parse(run(`select coalesce(json_agg(t), '[]'::json) from ${t} t;`, who)) as Record<string, unknown>[];

// 검증용 환경과 같은 제품 시나리오 (가상 자료)
const scenario = buildScenarioPart("2026-12-10");
const rnd = scenario.rnd;
const rows: Record<RndTable, Record<string, unknown>[]> = {
  rnd_products: rnd.products.map((x) => productToRow(x, BA)),
  rnd_product_versions: rnd.versions.map((x) => versionToRow(x, BA)),
  rnd_trials: rnd.trials.map((x) => trialToRow(x, BA)),
  rnd_visit_feedback: rnd.feedback.map((x) => feedbackToRow(x, BA)),
  rnd_suggestion_decisions: rnd.decisions.map((x) => decisionToRow(x, BA)),
  rnd_followups: rnd.followups.map((x) => followupToRow(x, BA)),
};
const sorted = (r: Parameters<typeof mergeRnd>[0]) => mergeRnd(r, EMPTY_RND);

describe.skipIf(!SOCK)("격리 DB — 제품 연구 표 · 권한 · 저장/복원 (npm run db:verify)", () => {
  it("0. 준비 — 가상 지점 둘 · 계정 다섯(대표 A · 직원 A · 퇴사 직원 A · 대표 B · 고객 A)", () => {
    run(
      `insert into hqs(id,name) values ('${HQ}','검증 본사');
       insert into branches(id,hq_id,name) values ('${BA}','${HQ}','검증 매장 A'),('${BB}','${HQ}','검증 매장 B');
       insert into auth.users(id,email) values
         ('${U.ownerA}','owner-a@verify.invalid'),('${U.staffA}','staff-a@verify.invalid'),
         ('${U.retiredA}','retired-a@verify.invalid'),('${U.ownerB}','owner-b@verify.invalid'),
         ('${U.customerA}','customer-a@verify.invalid');
       insert into staff(branch_id,name,role,active,auth_user_id) values
         ('${BA}','검증 원장','owner',true,'${U.ownerA}'),
         ('${BA}','검증 직원 가','staff',true,'${U.staffA}'),
         ('${BA}','검증 퇴사 직원','staff',false,'${U.retiredA}'),
         ('${BB}','검증 원장 B','owner',true,'${U.ownerB}');
       insert into customers(id,branch_id,name,phone) values
         ('${toUuid("test-cus-1")}','${BA}','시험고객 01','010-0000-0001'),
         ('${toUuid("other-branch-cus")}','${BB}','시험고객 B','010-0000-0002');
       insert into customer_accounts(auth_user_id,customer_id,branch_id) values
         ('${U.customerA}','${toUuid("test-cus-1")}','${BA}');`,
      "super",
    );
    expect(count("staff", "super")).toBe(4);
  });

  it("1. 제품 연구 표 여섯 개가 모두 있고 RLS 가 켜져 있다", () => {
    const out = run(
      `select string_agg(relname || ':' || relrowsecurity, ',' order by relname) from pg_class where relname like 'rnd\\_%' and relkind = 'r';`,
      "super",
    );
    for (const t of RND_TABLES) expect(out).toContain(`${t}:true`);
  });

  it("2. 대표(ADMIN)는 여섯 표 모두 저장된다 — 앱이 올리는 그 행 그대로", () => {
    for (const t of RND_TABLES) run(insertRows(t, rows[t]), "ownerA");
    for (const t of RND_TABLES) expect(count(t, "ownerA")).toBe(rows[t].length);
  });

  it("3. 저장 → 다시 받기 → 앱 자료로 되돌리면 처음 올린 것과 같다 (복원)", () => {
    const back = rowsToRnd({
      products: readAll("rnd_products", "ownerA"),
      versions: readAll("rnd_product_versions", "ownerA"),
      trials: readAll("rnd_trials", "ownerA"),
      feedback: readAll("rnd_visit_feedback", "ownerA"),
      decisions: readAll("rnd_suggestion_decisions", "ownerA"),
      followups: readAll("rnd_followups", "ownerA"),
    });
    const sent = rowsToRnd({
      products: rows.rnd_products,
      versions: rows.rnd_product_versions,
      trials: rows.rnd_trials,
      feedback: rows.rnd_visit_feedback,
      decisions: rows.rnd_suggestion_decisions,
      followups: rows.rnd_followups,
    });
    expect(sorted(back)).toEqual(sorted(sent));
    // 앱 자료(id 만 uuid 로 바꾼 것)와도 내용이 같다 — 배합 · 조건 · 반응 · 결정 원문
    const app = sorted(normalizeIds(rnd));
    const got = sorted(back);
    expect(got.versions.map((v) => [v.label, v.ingredients, v.spec, v.conditions, v.method])).toEqual(
      app.versions.map((v) => [v.label, v.ingredients, v.spec, v.conditions, v.method]),
    );
    expect(got.feedback.map((f) => [f.visitId, f.productVersionId, f.satisfaction, f.warmth, f.discomforts])).toEqual(
      app.feedback.map((f) => [f.visitId, f.productVersionId, f.satisfaction, f.warmth, f.discomforts]),
    );
    expect(got.decisions.map((x) => x.snapshot)).toEqual(app.decisions.map((x) => x.snapshot));
  });

  it("4. 동기화가 같은 줄을 다시 올려도(upsert) 줄 수가 늘지 않는다", () => {
    run(upsertRows("rnd_product_versions", rows.rnd_product_versions, "id"), "ownerA");
    run(upsertRows("rnd_visit_feedback", rows.rnd_visit_feedback, "visit_id"), "ownerA");
    run(upsertRows("rnd_suggestion_decisions", rows.rnd_suggestion_decisions, "branch_id,suggestion_id"), "ownerA");
    expect(count("rnd_product_versions", "ownerA")).toBe(rows.rnd_product_versions.length);
    expect(count("rnd_visit_feedback", "ownerA")).toBe(rows.rnd_visit_feedback.length);
    expect(count("rnd_suggestion_decisions", "ownerA")).toBe(rows.rnd_suggestion_decisions.length);
  });

  it("5. 직원은 같은 지점 제조 기록을 볼 수 있지만 고치거나 지울 수 없다", () => {
    expect(count("rnd_product_versions", "staffA")).toBe(rows.rnd_product_versions.length);
    expect(affected(`update rnd_product_versions set label = 'x'`, "staffA")).toBe(0);
    expect(affected(`delete from rnd_trials`, "staffA")).toBe(0);
    expect(affected(`update rnd_suggestion_decisions set status = 'rejected'`, "staffA")).toBe(0);
    const v = { ...rows.rnd_product_versions[0], id: toUuid("staff-made-version"), label: "v9" };
    expect(err(insertRows("rnd_product_versions", [v]), "staffA")).toMatch(/row-level security/);
    expect(count("rnd_product_versions", "super")).toBe(rows.rnd_product_versions.length);
  });

  it("6. 직원은 현장 입력(방문 반응 · 후속 업무 처리)을 할 수 있다 — 같은 지점 안에서만", () => {
    const fb = feedbackToRow({ visitId: "staff-new-visit", productVersionId: rnd.versions[1].id, satisfaction: 4, discomforts: [], recordedAt: "2026-12-10T10:00:00+09:00" }, BA);
    run(upsertRows("rnd_visit_feedback", [fb], "visit_id"), "staffA");
    expect(count("rnd_visit_feedback", "staffA")).toBe(rows.rnd_visit_feedback.length + 1);
    const fid = rows.rnd_followups[0].id as string;
    expect(affected(`update rnd_followups set result_note = '연락 완료 (직원)' where id = '${fid}'`, "staffA")).toBe(1);
    // 다른 지점 이름표를 붙여 넣으려 하면 막힌다
    const wrong = feedbackToRow({ visitId: "staff-wrong-branch", satisfaction: 3, discomforts: [], recordedAt: "2026-12-10T10:00:00+09:00" }, BB);
    expect(err(insertRows("rnd_visit_feedback", [wrong]), "staffA")).toMatch(/row-level security/);
    // 이미 있는 줄의 지점을 다른 지점으로 바꾸는 것도 막힌다 (with check)
    expect(err(`update rnd_visit_feedback set branch_id = '${BB}' where visit_id = '${fb.visit_id}'`, "staffA")).toMatch(/row-level security/);
  });

  it("7. 다른 지점 대표는 A 지점 제품 연구 기록을 한 줄도 못 보고 못 고친다", () => {
    for (const t of RND_TABLES) expect(count(t, "ownerB")).toBe(0);
    expect(affected(`update rnd_product_versions set label = 'x'`, "ownerB")).toBe(0);
    expect(affected(`delete from rnd_visit_feedback`, "ownerB")).toBe(0);
    const v = { ...rows.rnd_product_versions[0], id: toUuid("b-into-a"), label: "v9" };
    expect(err(insertRows("rnd_product_versions", [v]), "ownerB")).toMatch(/row-level security/);
  });

  it("8. 고객(MY WELLNESS) 계정 · 퇴사 직원 · 로그인 안 한 사람(anon)은 여섯 표 모두 0줄", () => {
    for (const who of ["customerA", "retiredA", "anon"] as const) {
      for (const t of RND_TABLES) expect(count(t, who), `${who} ${t}`).toBe(0);
    }
    // anon 은 Supabase 기본 권한으로 표 권한이 열려 있어도 RLS 로 막힌다 (가장 불리한 조건)
    expect(err(insertRows("rnd_visit_feedback", [rows.rnd_visit_feedback[0]]), "anon")).toMatch(/row-level security|permission denied/);
  });

  it("9. 기존 보호도 그대로 — 직원은 고객 연락처 원문을 읽지 못하고, 보기(view)는 가려서 준다", () => {
    expect(err(`select phone from customers;`, "staffA")).toMatch(/permission denied/);
    const masked = run(`select phone from customers_view where name = '시험고객 01';`, "staffA");
    expect(masked).not.toContain("0000-0001");
    expect(masked).toMatch(/\*{4}/);
  });

  it("10. rnd.sql 을 한 번 더 올려도 오류 없이 끝난다 (다시 돌려도 안전)", () => {
    const path = `${process.cwd()}/supabase/rnd.sql`;
    expect(() =>
      execFileSync(PSQL, ["-X", "-q", "-v", "ON_ERROR_STOP=1", "-h", SOCK!, "-p", PORT, "-U", "postgres", "-d", "postgres", "-f", path], {
        encoding: "utf8",
        env: PG_ENV,
        stdio: ["ignore", "pipe", "pipe"],
      }),
    ).not.toThrow();
    // 다시 올려도 자료와 권한은 그대로
    expect(count("rnd_product_versions", "ownerA")).toBe(rows.rnd_product_versions.length);
    expect(count("rnd_product_versions", "ownerB")).toBe(0);
  });
  // ---------- 현장 실증 (supabase/pilot.sql) ----------

  const C1 = toUuid("test-cus-1");
  const pilotDay: PilotDay = {
    date: "2026-12-10",
    savedAt: "2026-12-10T00:30:00.000Z",
    savedBy: undefined,
    customersTotal: 1,
    legacyLabel: "점검표 (14일)",
    legacyParams: LEGACY_DEFAULT,
    engineLabel: "복합조건 판단",
    legacy: [{ customerId: C1, reasons: ["마지막 방문 뒤 20일 (기준 14일)"], action: "방문 안내 연락", by: "rule", hadPlan: false }],
    system: [{ customerId: C1, reasons: ["평소 주기 초과"], action: "안부 연락 후 방문 일정 확인", rank: 1, score: 70, category: "revisit_due", hadPlan: false }],
    optedOut: [],
  };
  const pilotState: PilotState = { enabled: true, startedAt: "2026-12-10T00:00:00.000Z", days: [pilotDay], outcomes: [] };
  const outcome: PilotOutcome = { date: "2026-12-10", customerId: C1, result: "reserved", at: "2026-12-10T02:00:00.000Z", via: "task" };
  const pref: ContactPref = { customerId: C1, optOut: true, since: "2026-12-10", changedAt: "2026-12-10T02:05:00.000Z", note: "문자만 괜찮다고 하심" };

  it("11. 실증 표 넷이 모두 있고 RLS 가 켜져 있다", () => {
    const out = run(
      `select string_agg(relname || ':' || relrowsecurity, ',' order by relname) from pg_class where relname in ('pilot_settings','pilot_days','pilot_outcomes','contact_prefs') and relkind = 'r';`,
      "super",
    );
    for (const t of PILOT_TABLES) expect(out).toContain(`${t}:true`);
  });

  it("12. 대표는 켜기 · 명단 · 결과 · 연락 의사를 저장하고, 다시 받으면 앱 자료와 같다 (복원)", () => {
    run(upsertRows("pilot_settings", [settingsToRow(pilotState, BA)], "branch_id"), "ownerA");
    run(upsertRows("pilot_days", [dayToRow(pilotDay, BA)], "branch_id,date"), "ownerA");
    run(upsertRows("pilot_outcomes", [outcomeToRow(outcome, BA)], "branch_id,date,customer_id"), "ownerA");
    run(upsertRows("contact_prefs", [prefToRow(pref, BA)], "branch_id,customer_id"), "ownerA");
    // 같은 줄을 다시 올려도 늘지 않는다 (동기화 upsert)
    run(upsertRows("pilot_days", [dayToRow(pilotDay, BA)], "branch_id,date"), "ownerA");
    for (const t of PILOT_TABLES) expect(count(t, "ownerA"), t).toBe(1);
    const back = rowsToPilot({
      settings: readAll("pilot_settings", "ownerA"),
      days: readAll("pilot_days", "ownerA"),
      outcomes: readAll("pilot_outcomes", "ownerA"),
    });
    expect(back.enabled).toBe(true);
    expect(back.startedAt).toBe(pilotState.startedAt);
    expect(back.days).toEqual([pilotDay].map((d) => ({ ...d, savedBy: undefined, virtual: undefined })));
    expect(back.outcomes).toEqual([{ ...outcome, staffId: undefined, note: undefined }]);
    expect(rowsToPrefs(readAll("contact_prefs", "ownerA"))).toEqual([{ ...pref, staffId: undefined }]);
  });

  it("13. 직원은 명단 · 켜기를 볼 수만 있고, 결과 · 연락 의사는 같은 지점 안에서 기록한다", () => {
    expect(count("pilot_days", "staffA")).toBe(1);
    expect(affected(`update pilot_days set customers_total = 99`, "staffA")).toBe(0);
    expect(affected(`update pilot_settings set enabled = false`, "staffA")).toBe(0);
    expect(err(insertRows("pilot_days", [dayToRow({ ...pilotDay, date: "2026-12-09" }, BA)]), "staffA")).toMatch(/row-level security/);
    run(upsertRows("pilot_outcomes", [outcomeToRow({ ...outcome, result: "contacted", at: "2026-12-10T03:00:00.000Z", via: "pilot" }, BA)], "branch_id,date,customer_id"), "staffA");
    expect(run(`select result from pilot_outcomes`, "staffA")).toBe("contacted");
    run(upsertRows("contact_prefs", [prefToRow({ ...pref, optOut: false, changedAt: "2026-12-10T04:00:00.000Z" }, BA)], "branch_id,customer_id"), "staffA");
    expect(run(`select opt_out from contact_prefs`, "staffA")).toBe("f");
    // 다른 지점 이름표로는 못 쓴다
    expect(err(insertRows("pilot_outcomes", [outcomeToRow({ ...outcome, date: "2026-12-09" }, BB)]), "staffA")).toMatch(/row-level security/);
    expect(err(insertRows("contact_prefs", [prefToRow({ ...pref, customerId: "x" }, BB)]), "staffA")).toMatch(/row-level security/);
  });

  it("14. 다른 지점 대표 · 고객 · 퇴사 직원 · 로그인 안 한 사람은 실증 표 넷 모두 0줄", () => {
    for (const who of ["ownerB", "customerA", "retiredA", "anon"] as const) {
      for (const t of PILOT_TABLES) expect(count(t, who), `${who} ${t}`).toBe(0);
    }
    expect(affected(`delete from pilot_days`, "ownerB")).toBe(0);
    expect(err(insertRows("pilot_outcomes", [outcomeToRow(outcome, BA)]), "anon")).toMatch(/row-level security|permission denied/);
  });

  it("15. pilot.sql 을 한 번 더 올려도 오류 없이 끝나고 자료 · 권한은 그대로", () => {
    const path = `${process.cwd()}/supabase/pilot.sql`;
    expect(() =>
      execFileSync(PSQL, ["-X", "-q", "-v", "ON_ERROR_STOP=1", "-h", SOCK!, "-p", PORT, "-U", "postgres", "-d", "postgres", "-f", path], {
        encoding: "utf8",
        env: PG_ENV,
        stdio: ["ignore", "pipe", "pipe"],
      }),
    ).not.toThrow();
    for (const t of PILOT_TABLES) expect(count(t, "ownerA"), t).toBe(1);
    for (const t of PILOT_TABLES) expect(count(t, "ownerB"), t).toBe(0);
  });
});
