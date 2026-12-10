/**
 * 현장 실증 — 두 명단 · 차이 · 결과 · 연락 원치 않음 · 집계 · CSV
 * ================================================================
 *
 * 【개발 마감 · 공식 접수일(2026-10-19) 뒤 추가 — 날짜는 커밋 기록 기준】
 *
 * 계산(점검표 재현 · 차이 · 집계 · CSV 모양)은 vitest(lib/pilot) 가 본다. 여기서는
 * 브라우저에서 사람이 하는 순서대로 눌러, 저장된 자료가 맞는지 본다.
 *
 *   실증 시작 → 그날 두 명단이 한 번 저장된다(시스템 명단 = 챙길 고객 그대로)
 *   → 차이 화면의 인원이 저장값과 맞다 → 기존 방식에만 있는 분 결과 누르기 · 다시 눌러 지우기
 *   → 「챙길 고객」 처리완료에서 「연락 원치 않음」 → 실증 결과로 이어지고 전화 단추가 사라진다
 *   → 고객 상세 띠에서 풀기 · 다시 남기기 → 「이용권 챙길 분」 에서도 전화 대신 안내
 *   → CSV 두 개(이름 · 연락처 · 메모 없음) → 다시 열어도 명단이 바뀌지 않는다
 *   → 백업에 실증 기록이 들어간다 → 멈추기 → 검증용 환경에서는 「가상 자료」 표시 · 실제 칸 불변
 *   → 직원 계정은 못 들어온다 → 폰 폭 → 판단 엔진은 바뀌지 않았다
 *
 * 지키는 약속 — 실증은 고객 · 이용권 · 방문 기록을 만들지 않는다. 결과는 누른 것만.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { launch, recorder, go } from "./lib.mjs";

const { log, finish } = recorder("현장 실증 (두 명단 · 차이 · 결과 · 연락 원치 않음 · CSV)");
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const p = await ctx.newPage();
const errs = [];
p.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));
p.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 160)));

const KEY = "jeongtong-ax-v1";
const VERIFY = "jeongtong-ax-verify-v1";
const raw = (k) => p.evaluate((key) => localStorage.getItem(key), k);
const st = async () => JSON.parse(await raw(KEY));
const text = () => p.evaluate(() => document.body.innerText);
const todayKst = () => p.evaluate(() => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
});
const download = async (sel) => {
  const [dl] = await Promise.all([p.waitForEvent("download"), p.locator(sel).click()]);
  return { name: dl.suggestedFilename(), body: readFileSync(await dl.path(), "utf8") };
};

await go(p, "/", 1200);
await p.evaluate(() => localStorage.setItem("jt-backup-snooze", new Date().toISOString().slice(0, 10)));
const s0 = await st();
const today = await todayKst();
const memberships0 = JSON.stringify(s0.memberships);
const visits0 = s0.visits.length;
const customers0 = s0.customers.length;
log("시작 — 실증 칸은 꺼져 있고 비어 있다 (명단 · 결과를 지어 두지 않는다)",
  s0.pilot && s0.pilot.enabled === false && s0.pilot.days.length === 0 && s0.pilot.outcomes.length === 0 &&
  Array.isArray(s0.contactPrefs) && s0.contactPrefs.length === 0,
  JSON.stringify({ on: s0.pilot?.enabled, d: s0.pilot?.days.length, o: s0.pilot?.outcomes.length, c: s0.contactPrefs?.length }));

// ── 1. 챙길 고객 → 현장 실증 ──
await go(p, "/briefing", 1300);
const briefingIds = await p.locator('[data-tour="task-card"]').evaluateAll((els) =>
  els.map((el) => el.querySelector('a[href^="/customers/"]')?.getAttribute("href")?.split("/").pop()).filter(Boolean));
const link = p.locator("[data-pilot-link]");
log("챙길 고객 띠에 「현장 실증」 이 있다 (새 줄을 만들지 않는다)", (await link.count()) === 1 && /현장 실증/.test(await link.innerText()));
await link.click();
await p.waitForTimeout(1100);
log("누르면 현장 실증 화면 · 꺼진 상태 · 안내 네 가지",
  /\/briefing\/pilot$/.test(p.url()) && (await p.locator('[data-pilot-state="off"]').count()) === 1 &&
  (await p.locator("[data-pilot-howto] li").count()) === 4, p.url());
log("저장 위치를 밝힌다 (서버 연결 없음 → 이 기기)", /이 기기에 저장 중/.test(await p.locator("[data-pilot-server]").innerText()));

// ── 2. 실증 시작 → 그날 두 명단 ──
await p.locator("[data-pilot-start]").click();
await p.waitForTimeout(1300);
let s = await st();
const day = s.pilot.days[0];
log("시작하면 오늘 두 명단이 한 번 저장된다", s.pilot.enabled && s.pilot.days.length === 1 && day.date === today && !day.virtual,
  JSON.stringify({ d: s.pilot.days.map((x) => x.date), v: day?.virtual }));
const sysIds = day.system.map((x) => x.customerId);
log("시스템 명단 = 챙길 고객 그대로 (같은 사람 · 같은 순서)",
  sysIds.length > 0 && JSON.stringify(sysIds) === JSON.stringify(briefingIds), `${sysIds.length}명 / 챙길 고객 ${briefingIds.length}명`);
log("시스템 명단에 순위 · 점수 · 판단근거 · 할 일이 함께 저장된다",
  day.system.every((x, i) => x.rank === i + 1 && typeof x.score === "number" && x.reasons.length > 0 && !!x.action));
log("기존 방식 명단 — 점검표 기준 · 근거와 할 일이 있다",
  day.legacy.length > 0 && day.legacy.every((x) => x.reasons.length > 0 && !!x.action && x.by !== "staff") && /점검표/.test(day.legacyLabel),
  day.legacyLabel);
log("엔진 이름이 기존 신청기술(변경 없음)로 적힌다", /priority\.ts/.test(day.engineLabel) && /변경 없음/.test(day.engineLabel));
log("고객 수 기준이 저장된다", day.customersTotal === customers0, `${day.customersTotal}/${customers0}`);

const L = new Set(day.legacy.map((x) => x.customerId));
const S = new Set(sysIds);
const both = [...S].filter((id) => L.has(id)).length;
const counts = (await p.locator("[data-pilot-counts]").innerText()).replace(/\s+/g, " ");
log("인원 다섯 칸이 저장값과 맞다 (기존 · 시스템 · 둘 다 · 시스템만 · 기존만)",
  counts.includes(`기존 방식 ${L.size}명`) && counts.includes(`시스템 ${S.size}명`) && counts.includes(`둘 다 ${both}명`) &&
  counts.includes(`시스템만 ${S.size - both}명`) && counts.includes(`기존 방식만 ${L.size - both}명`), counts);
const rowsIn = (side) => p.locator(`[data-pilot-group="${side}"] [data-pilot-row]`).count();
log("차이 목록 줄 수가 맞다",
  (await rowsIn("system")) === S.size - both && (await rowsIn("legacy")) === L.size - both && (await rowsIn("both")) === both);
const firstBoth = p.locator('[data-pilot-group="both"] [data-pilot-row]').first();
if (both > 0) {
  await p.locator('[data-pilot-group="both"] > summary').click();
  await p.waitForTimeout(250);
  const tb = await firstBoth.innerText();
  log("둘 다 고른 분 — 시스템 근거와 기존 방식 근거를 나란히 보인다", /시스템 근거/.test(tb) && /기존 방식 근거/.test(tb) && /→/.test(tb), tb.replace(/\s+/g, " ").slice(0, 100));
}

// ── 3. 기존 방식에만 있는 분 — 이 화면에서 한 번 누른다 ──
const legacyOnlyRow = p.locator('[data-pilot-group="legacy"] [data-pilot-row]').first();
const legacyOnlyId = await legacyOnlyRow.getAttribute("data-pilot-row");
await legacyOnlyRow.locator('[data-pilot-result="contacted"]').click();
await p.waitForTimeout(500);
s = await st();
let oc = s.pilot.outcomes.find((o) => o.customerId === legacyOnlyId);
log("기존 방식만 — 「연락 완료」 를 누르면 실증 결과로 남는다 (실증 화면에서 기록)",
  oc?.result === "contacted" && oc?.via === "pilot" && oc?.date === today, JSON.stringify(oc));
const daily = (await p.locator('[data-pilot-table="daily"] tbody tr').first().innerText()).replace(/\s+/g, " ");
log("하루 표 — 결과 기록 칸이 기존 1 / 시스템 0", / 1 \/ 0 /.test(` ${daily} `), daily);
await legacyOnlyRow.locator('[data-pilot-result="contacted"]').click();
await p.waitForTimeout(500);
s = await st();
log("같은 칩을 다시 누르면 지워진다", !s.pilot.outcomes.some((o) => o.customerId === legacyOnlyId));
await legacyOnlyRow.locator('[data-pilot-result="no_answer"]').click();
await p.waitForTimeout(400);

// ── 4. 챙길 고객 처리완료 → 실증 결과 · 연락 원치 않음 ──
await go(p, "/briefing", 1300);
const card = p.locator('[data-tour="task-card"]').first();
const taskCustomer = await card.locator('a[href^="/customers/"]').first().getAttribute("href").then((h) => h.split("/").pop());
const hadPhone = (await card.locator('a[href^="tel:"]').count()) > 0;
await card.getByRole("button", { name: "처리완료" }).first().click();
await p.waitForTimeout(400);
await card.getByRole("button", { name: "연락 완료" }).first().click().catch(() => {});
const toggle = card.locator("[data-declined-toggle]");
log("처리완료 칸에 「연락을 원치 않으심」 한 줄이 있다 (따로 입력 화면 없음)", (await toggle.count()) === 1);
await toggle.click();
await p.waitForTimeout(150);
await card.getByRole("button", { name: "완료 저장" }).click();
await p.waitForTimeout(900);
s = await st();
oc = s.pilot.outcomes.find((o) => o.customerId === taskCustomer && o.date === today);
const pref = s.contactPrefs.find((c) => c.customerId === taskCustomer);
log("처리완료가 실증 결과로 이어진다 (챙길 고객에서 기록 · 연락 원치 않음)", oc?.via === "task" && oc?.result === "declined", JSON.stringify(oc));
log("연락 원치 않음이 고객별로 남는다 (날짜 · 직원)", pref?.optOut === true && !!pref?.since && !!pref?.staffId, JSON.stringify(pref));
log("처리한 카드는 평소처럼 목록에서 내려간다 (판단 · 순서는 그대로)",
  (await p.locator('[data-tour="task-card"]', { has: p.locator(`a[href="/customers/${taskCustomer}"]`) }).count()) === 0);
await go(p, "/briefing/pilot", 1200);
const optRow = p.locator(`[data-pilot-row="${taskCustomer}"]`).first();
await p.locator('[data-pilot-group="both"] > summary').click().catch(() => {});
await p.waitForTimeout(250);
const ot = await optRow.innerText();
log("실증 화면 — 그 분은 「연락 원치 않음」 표시 · 결과 「연락 원치 않음」 눌림 · 「챙길 고객에서 기록」",
  (await optRow.locator("[data-contact-optout]").count()) === 1 &&
  (await optRow.locator('[data-pilot-result="declined"]').getAttribute("aria-pressed")) === "true" &&
  /챙길 고객에서 기록/.test(ot), ot.replace(/\s+/g, " ").slice(0, 100));

// ── 5. 고객 상세 — 풀기 · 다시 남기기 ──
await go(p, `/customers/${taskCustomer}`, 1300);
const banner = p.locator("[data-contact-optout-banner]");
log("고객 상세 위에 「연락 원치 않음」 띠", (await banner.count()) === 1 && /먼저 연락하지 않습니다|연락을 원치/.test(await banner.innerText()));
await p.locator("[data-contact-optout-clear]").click();
await p.waitForTimeout(500);
s = await st();
log("「다시 연락해도 된다고 하심」 — 풀린다 · 띠가 사라진다",
  s.contactPrefs.find((c) => c.customerId === taskCustomer)?.optOut === false && (await banner.count()) === 0);
log("실증 결과는 그대로 둔다 (그날 고객이 한 말은 기록으로 남는다)",
  s.pilot.outcomes.find((o) => o.customerId === taskCustomer)?.result === "declined");

// 아직 처리하지 않은 다른 카드의 고객 — 상세 맨 아래 「기록하기 → 남기기」
await go(p, "/briefing", 1200);
const pendCard = p.locator('[data-tour="task-card"]').first();
const pendId = (await pendCard.locator('a[href^="/customers/"]').first().getAttribute("href")).split("/").pop();
await go(p, `/customers/${pendId}`, 1300);
await p.locator("[data-contact-pref-row]").scrollIntoViewIfNeeded();
await p.locator("[data-contact-optout-record]").click();
await p.waitForTimeout(250);
await p.locator("[data-contact-optout-save]").click();
await p.waitForTimeout(600);
s = await st();
log("고객 상세 맨 아래 — 「기록하기 → 남기기」 두 번으로 남는다",
  s.contactPrefs.find((c) => c.customerId === pendId)?.optOut === true && (await p.locator("[data-contact-optout-banner]").count()) === 1);
log("상세에서 남긴 것은 실증 결과를 만들지 않는다 (연락한 것이 아니므로)",
  !s.pilot.outcomes.some((o) => o.customerId === pendId));
await go(p, "/briefing", 1200);
const pc = p.locator('[data-tour="task-card"]', { has: p.locator(`a[href="/customers/${pendId}"]`) }).first();
log("챙길 고객 카드 — 순서는 그대로 · 「연락 원치 않음」 표시 · 전화 자리에 안내",
  (await pc.count()) === 1 && (await pc.locator("[data-contact-optout]").count()) === 1 &&
  (await pc.locator("[data-contact-excluded]").count()) === 1 && (await pc.locator('a[href^="tel:"]').count()) === 0,
  (await pc.innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 90));
await go(p, `/customers/${pendId}`, 1100);
await p.locator("[data-contact-optout-clear]").click();
await p.waitForTimeout(400);
await go(p, "/briefing", 1100);
log("풀면 카드도 원래대로", (await p.locator('[data-tour="task-card"]', { has: p.locator(`a[href="/customers/${pendId}"]`) }).first().locator("[data-contact-optout]").count()) === 0);

// ── 6. CSV ──
await go(p, "/briefing/pilot", 1200);
const rawCsv = await download('[data-pilot-csv="raw"]');
const dailyCsv = await download('[data-pilot-csv="daily"]');
s = await st();
const names = s.customers.map((c) => c.name).filter((n) => n && n.length >= 2);
const phones = s.customers.map((c) => (c.phone || "").replace(/\D/g, "")).filter((x) => x.length >= 8);
const lines = rawCsv.body.replace(/^﻿/, "").trim().split(/\r?\n/);
const d0 = s.pilot.days[0];
const union = new Set([...d0.legacy, ...d0.system].map((x) => x.customerId)).size;
log("원본 CSV — 머리줄 · 한 분 한 줄", /^"날짜","고객번호","구분"/.test(lines[0]) && /"가상자료"$/.test(lines[0]) && lines.length - 1 === union,
  `${lines.length - 1}줄 / ${union}명`);
log("원본 CSV — 이름 · 연락처가 없다", !names.some((n) => rawCsv.body.includes(n)) && !phones.some((x) => rawCsv.body.replace(/\D/g, "").includes(x)));
log("원본 CSV — 고객번호는 C-XXXXXX 꼴", lines.slice(1).every((l) => /^"\d{4}-\d{2}-\d{2}","C-[0-9A-F]{6}",/.test(l)));
log("원본 CSV — 처리결과는 남긴 것만 (빈칸은 빈칸)", lines.filter((l) => /"declined"|"연락 원치 않음"/.test(l)).length >= 1 &&
  lines.slice(1).filter((l) => /,"","","",/.test(l)).length >= 1);
log("일별 CSV — 하루 한 줄", dailyCsv.body.replace(/^﻿/, "").trim().split(/\r?\n/).length === 2 &&
  !names.some((n) => dailyCsv.body.includes(n)));

// ── 7. 다시 열어도 그날 명단은 바뀌지 않는다 ──
const savedDay = JSON.stringify(s.pilot.days[0]);
await p.reload({ waitUntil: "networkidle" });
await p.waitForTimeout(1200);
await go(p, "/briefing", 1000);
s = await st();
log("다시 열어도 · 처리완료 뒤에도 오늘 명단은 처음 저장한 그대로", s.pilot.days.length === 1 && JSON.stringify(s.pilot.days[0]) === savedDay);

// ── 8. 백업에 들어간다 ──
await go(p, "/settings", 1200);
let backupBtn = p.getByRole("button", { name: /전체 백업 \(JSON\)/ });
if (!(await backupBtn.isVisible().catch(() => false))) {
  await p.locator("#set-data").getByText("데이터", { exact: true }).first().click().catch(() => {});
  await p.waitForTimeout(300);
}
const [bk] = await Promise.all([p.waitForEvent("download"), backupBtn.click()]);
const backup = JSON.parse(readFileSync(await bk.path(), "utf8"));
const bdata = backup.data ?? backup;
log("전체 백업에 실증 기록 · 연락 원치 않음 기록이 들어간다",
  bdata.pilot?.days?.length === 1 && Array.isArray(bdata.contactPrefs) && bdata.contactPrefs.some((c) => c.customerId === taskCustomer),
  JSON.stringify({ d: bdata.pilot?.days?.length, c: bdata.contactPrefs?.length }));

// ── 9. 멈추기 ──
await go(p, "/briefing/pilot", 1100);
await p.locator("[data-pilot-stop]").click();
await p.waitForTimeout(500);
s = await st();
log("멈추면 꺼지고 기록은 그대로", s.pilot.enabled === false && s.pilot.days.length === 1 && s.pilot.outcomes.length >= 2 &&
  (await p.locator('[data-pilot-state="off"]').count()) === 1);
await go(p, "/briefing", 900);
log("멈춘 뒤 챙길 고객 띠는 「현장 실증」 (기록 중 표시 없음)", !/기록 중/.test(await p.locator("[data-pilot-link]").innerText()));

log("실증은 이용권 · 방문 기록을 만들지 않는다", JSON.stringify(s.memberships) === memberships0 && s.visits.length === visits0,
  `${visits0} → ${s.visits.length}`);
const real1 = await raw(KEY);

// ── 10. 검증용 환경 ──
await go(p, "/proof", 1100);
await p.getByRole("button", { name: "검증용 가상 자료로 화면 보기" }).click();
await p.waitForTimeout(900);
await go(p, "/briefing/pilot", 1200);
log("검증용 환경 — 실증 칸은 따로 비어 있다", (await p.locator('[data-pilot-state="off"]').count()) === 1 &&
  JSON.parse(await raw(VERIFY)).pilot?.days?.length === 0);
await p.locator("[data-pilot-start]").click();
await p.waitForTimeout(1200);
const vday = JSON.parse(await raw(VERIFY)).pilot.days[0];
log("검증용 환경에서 저장한 명단은 「가상 자료」 로 표시된다", vday?.virtual === true && /검증용 가상 자료/.test(await p.locator("[data-pilot-server]").innerText()));
log("실제 자료 칸은 그대로", (await raw(KEY)) === real1);
await go(p, "/proof", 900);
await p.getByRole("button", { name: "실제 자료로 돌아가기" }).click();
await p.waitForTimeout(900);
log("돌아오면 실제 자료 칸은 처음 그대로", (await raw(KEY)) === real1);

// ── 11. 직원 계정 ──
const sp = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
await go(sp, "/customers", 1000);
const switched = await sp.evaluate((k) => {
  const r = JSON.parse(localStorage.getItem(k) || "{}");
  const x = (r.staff || []).find((y) => y.role === "staff" && y.active !== false);
  if (!x) return false;
  r.currentStaffId = x.id;
  localStorage.setItem(k, JSON.stringify(r));
  return true;
}, KEY);
if (switched) {
  await go(sp, "/briefing/pilot", 1500);
  log("직원 계정 — /briefing/pilot 로 들어오면 고객 목록으로 돌아간다", /\/customers/.test(sp.url()), sp.url());
} else log("직원 계정을 찾았다", false);
await sp.context().close();

// ── 12. 폰 폭 ──
const m = await (await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true })).newPage();
await m.goto("http://localhost:4402/", { waitUntil: "networkidle" }).catch(() => {});
await m.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, real1]);
for (const path of ["/briefing/pilot", "/briefing", `/customers/${taskCustomer}`]) {
  await go(m, path, 1300);
  const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  log(`360px — ${path.replace(taskCustomer, "[고객]")} 가로로 넘치지 않는다`, over <= 1, String(over));
}
await m.context().close();

// ── 12-2. 이용권 챙길 분 (견본 자료엔 이용권이 없어 따로 한 장 넣은 별도 창에서) ──
const pp = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
await pp.goto("http://localhost:4402/", { waitUntil: "networkidle" }).catch(() => {});
const passCustomer = await pp.evaluate(([k, v]) => {
  const r = JSON.parse(v);
  const c = r.customers[r.customers.length - 1];
  r.memberships.push({ id: "qa-pass-1", branchId: c.branchId, customerId: c.id, programName: "점검용 10회권", totalCount: 10,
    remainingCount: 1, purchasedAt: new Date().toISOString().slice(0, 10), price: 0, status: "active" });
  r.contactPrefs = [];
  localStorage.setItem(k, JSON.stringify(r));
  localStorage.setItem("jt-backup-snooze", new Date().toISOString().slice(0, 10));
  return c.id;
}, [KEY, real1]);
await go(pp, "/", 1300);
const passLi = () => pp.locator("[data-pass-followup] li", { has: pp.locator(`a[href="/customers/${passCustomer}"]`) }).first();
log("이용권 챙길 분에 그 분이 올라온다 (점검용 한 장)", (await passLi().count()) === 1 && (await passLi().locator("[data-contact-excluded]").count()) === 0);
await go(pp, `/customers/${passCustomer}`, 1300);
await pp.locator("[data-contact-pref-row]").scrollIntoViewIfNeeded();
await pp.locator("[data-contact-optout-record]").click();
await pp.waitForTimeout(250);
await pp.locator("[data-contact-optout-save]").click();
await pp.waitForTimeout(500);
await go(pp, "/", 1300);
log("이용권 챙길 분 — 연락 원치 않으면 전화 대신 「먼저 연락하지 않습니다」",
  (await passLi().locator("[data-contact-excluded]").count()) === 1 && (await passLi().locator('a[href^="tel:"]').count()) === 0);
await pp.context().close();

// ── 13. 판단 엔진 ──
let engineDiff = "?";
try {
  engineDiff = execFileSync("git", ["diff", "--stat", "e0fd26d", "--", "lib/scoring"], { encoding: "utf8" }).trim();
} catch (e) {
  engineDiff = "git 실패: " + String(e).slice(0, 60);
}
log("판단 엔진(lib/scoring)은 바뀌지 않았다", engineDiff === "", engineDiff || "변경 없음");

log("자바스크립트 오류 없음", errs.length === 0, errs.slice(0, 2).join(" | "));
await browser.close();
finish();
