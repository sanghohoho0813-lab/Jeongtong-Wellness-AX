/**
 * AX 기술검증 2.0 (2026-12-10) — 검증용 환경 · 판단 과정 · 기술 검증 화면
 * =====================================================================
 *
 * 계산이 맞는지는 vitest(lib/verification · lib/explain · lib/env)가 본다.
 * 여기서는 브라우저에서 사람이 누르는 순서대로:
 *
 *   기술 검증 화면(시험 A~D 모두 예상과 같음 · 같은 14일 다른 판단)
 *   → 「검증용 가상 자료로 화면 보기」 → 띠가 늘 보인다 · 실제 자료 칸은 그대로
 *   → CASE 01 고객 화면 「판단 과정」 ①~⑤ → 오늘 할 일 처리 → 방문 기록
 *   → 처리 후 변화(관리 대상에서 빠짐)
 *   → CASE 02 · 03 화면이 가상 자료로 열린다
 *   → 새 탭은 실제 자료 · 실제 자료로 돌아가면 실제 자료 그대로
 *   → 직원 계정은 /proof 에 못 들어온다 · 폰 폭에서 안 넘친다
 */
import { launch, recorder, go } from "./lib.mjs";

const { log, finish } = recorder("기술 검증 · 검증용 환경 · 판단 과정");
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errs = [];
p.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));
p.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 160)));

const REAL = "jeongtong-ax-v1";
const VERIFY = "jeongtong-ax-verify-v1";
const raw = (k) => p.evaluate((key) => localStorage.getItem(key), k);
const text = () => p.evaluate(() => document.body.innerText);

await go(p, "/", 1200);
await p.evaluate(() => localStorage.setItem("jt-backup-snooze", new Date().toISOString().slice(0, 10)));
const real0 = await raw(REAL);
log("시작 — 실제 자료 칸이 있고 검증 칸은 없다", !!real0 && !(await raw(VERIFY)));

// ── 1. 메뉴 · 기술 검증 화면 ──
await go(p, "/analytics", 900);
log("성과 묶음 셋째 탭 「기술 검증」", (await p.locator('[data-section-tabs] a[href="/proof"]').count()) === 1);
await go(p, "/proof", 1500);
let t = await text();
log("열자마자 시험을 돌리고 모두 예상과 같다", (await p.locator('[data-proof-result="pass"]').count()) === 1, t.match(/시험 \d+건[^\n]*/)?.[0]);
for (const k of ["A", "B", "C", "D"]) {
  const badge = await p.locator(`#suite-${k}`).innerText();
  const m = badge.match(/(\d+)\/(\d+) 예상과 같음/);
  log(`시험 ${k} — 기록이 있고 전부 예상과 같다`, !!m && m[1] === m[2] && Number(m[2]) > 0, m?.[0]);
}
const wrong = async (key) => Number(await p.locator(`[data-method="${key}"] [data-wrong]`).getAttribute("data-wrong"));
log("시험 A — 복합조건 판단 틀림 1명 · 고정 7일 8명 · 고정 14일 12명", (await wrong("composite")) === 1 && (await wrong("fixed7")) === 8 && (await wrong("fixed14")) === 12,
  `${await wrong("composite")} / ${await wrong("fixed7")} / ${await wrong("fixed14")}`);
log("복합조건이 놓친 고객(A17)을 숨기지 않는다", /A17/.test(await p.locator("[data-known-gap]").innerText()));
log("고객 20명 × 방식 결과표", (await p.locator("[data-case-matrix] tr[data-case]").count()) === 20);
log("실행 뒤 고친 예상값(A-task)을 밝힌다", /A-task/.test(await p.locator("#expectation-fixes").innerText()));
const s01 = Number(await p.locator('[data-pair="A01"] [data-judgement]').getAttribute("data-score"));
const s02 = Number(await p.locator('[data-pair="A02"] [data-judgement]').getAttribute("data-score"));
log("같은 14일, 다른 판단 — A01 87점 · A02 0점", s01 === 87 && s02 === 0, `${s01} / ${s02}`);
log("A02 — 평소 30일마다라 아직 주기 안, 할 일 없음",
  /아직 주기 안/.test(await p.locator('[data-pair="A02"]').innerText()) && (await p.locator('[data-pair="A02"] [data-judge-action="none"]').count()) === 1);
log("시험 화면은 실제 자료 칸을 바꾸지 않는다", (await raw(REAL)) === real0);
log("검증 환경 밖에서는 CASE 바로가기 대신 들어가기 단추", (await p.locator('[data-proof-env="off"]').count()) === 1 && (await p.locator("[data-case-links]").count()) === 0);

// ── 2. 검증용 환경으로 ──
await p.getByRole("button", { name: "검증용 가상 자료로 화면 보기" }).click();
await p.waitForTimeout(900);
log("들어가면 맨 위 띠가 보인다", (await p.locator("[data-verify-banner]").count()) === 1);
const ver = JSON.parse(await raw(VERIFY));
log("검증 칸 — 가상 고객 28명(검증고객 20 + 시험고객 8) · 연락처 없음",
  ver.customers.length === 28 && ver.customers.every((c) => c.phone === ""), String(ver.customers.length));
log("검증 칸에 실제 대표 이름이 없다", !JSON.stringify(ver).includes(JSON.parse(real0).settings.ownerName) && ver.settings.ownerName === "검증 원장");
log("실제 자료 칸은 그대로", (await raw(REAL)) === real0);
log("CASE 01 · 02 · 03 바로가기", (await p.locator("[data-case-links] [data-case-link]").count()) === 3);

// ── 3. CASE 01 — 판단 과정 ──
await go(p, "/customers/test-a-a01#judge", 1500);
const judge = p.locator('[data-fold="detail-judge"] [data-judgement]');
log("#judge 로 들어오면 판단 과정이 펴져 보인다", await judge.isVisible());
log("판단 점수 87 · 엔진과 일치", (await judge.getAttribute("data-score")) === "87" && (await judge.getAttribute("data-consistent")) === "1");
log("① 입력 — 예정일 · 마지막 방문 · 평소 주기 칸이 조건으로 이어진다",
  (await judge.locator('[data-input="schedule"][data-linked="1"]').count()) === 1 &&
  (await judge.locator('[data-input="cycle"][data-linked="1"]').count()) === 1 &&
  (await judge.locator('[data-input="membership"][data-linked="0"]').count()) === 1);
log("② 기준 — 일곱 조건 · 해당 2 · 해당 없음 5", (await judge.locator("[data-check-key]").count()) === 7 && (await judge.locator('[data-check-key][data-met="1"]').count()) === 2);
log("③ 결과 — 조건별 막대 두 조각 · 합 51 + 35.5", (await judge.locator("[data-seg]").count()) === 2 && /\+51 .*\+35\.5 = 86\.5점 → 반올림 87점/.test(await judge.locator("[data-judge-sum]").innerText()),
  await judge.locator("[data-judge-sum]").innerText());
log("④ 할 일 — 엔진이 만든 문장", (await judge.locator("[data-judge-action]").innerText()).includes("안부 연락 후 방문 일정 확인"));
log("⑤ 처리 전 — 처리 기록 없음 안내", (await judge.locator("[data-after-empty]").count()) === 1);

// 오늘 할 일 처리 (재방문 예약 · 다음 관리일 그대로) → 방문 기록
await p.getByRole("button", { name: "처리완료" }).first().click();
await p.waitForTimeout(300);
await p.getByRole("button", { name: "재방문 예약" }).first().click();
await p.getByRole("button", { name: "완료 저장" }).click();
await p.waitForTimeout(700);
t = await judge.innerText();
log("처리하면 ⑤ 에 처리 기록이 이어진다", (await judge.locator("[data-after-item]").count()) === 1 && /처리완료 · 재방문 예약/.test(t), t.match(/처리 ·[^\n]*\n[^\n]*/)?.[0]);
const verAfterTask = JSON.parse(await raw(VERIFY));
log("처리 기록은 검증 칸에만 남는다", verAfterTask.taskOverrides.some((x) => x.customerId === "test-a-a01" && x.status === "done") && (await raw(REAL)) === real0);

await p.locator("[data-tour=visit-record]").click();
await p.waitForTimeout(600);
const dlg = p.locator('[role="dialog"]').last();
await dlg.getByRole("button", { name: /저장|기록 저장/ }).last().click();
await p.waitForTimeout(900);
const nowScore = Number(await judge.getAttribute("data-score"));
log("방문을 기록하면 지금 판단이 바뀐다 (87 → 0, 관리 대상에서 빠짐)", nowScore === 0 && /관리 대상에서 빠짐/.test(await judge.innerText()), String(nowScore));
log("방문도 검증 칸에만", JSON.parse(await raw(VERIFY)).visits.length === ver.visits.length + 1 && (await raw(REAL)) === real0);

// ── 4. CASE 02 · 03 ──
await go(p, "/rnd", 1300);
t = await text();
log("CASE 02 — 제품 연구 화면이 가상 버전 v1 · v2 로 열린다", /v1/.test(t) && /v2/.test(t) && (await p.locator("[data-verify-banner]").count()) === 1);
await go(p, "/rnd/compare", 1300);
t = await text();
log("CASE 03 — 전후 비교에 같은 고객 변화가 보인다", /같은 고객/.test(t));

// ── 5. 탭마다 따로 · 돌아가기 ──
const p2 = await ctx.newPage();
await go(p2, "/customers", 1000);
log("새 탭은 실제 자료로 열린다 (띠 없음 · 검증고객 없음)",
  (await p2.locator("[data-verify-banner]").count()) === 0 && !/검증고객 A01/.test(await p2.evaluate(() => document.body.innerText)));
await p2.close();
await go(p, "/proof", 900);
await p.getByRole("button", { name: "실제 자료로 돌아가기" }).click();
await p.waitForTimeout(900);
log("돌아가면 띠가 사라지고 실제 자료 칸은 처음 그대로", (await p.locator("[data-verify-banner]").count()) === 0 && (await raw(REAL)) === real0);
log("검증 칸은 남겨 둔다 (다시 들어가면 이어서)", !!(await raw(VERIFY)));
await go(p, "/customers", 900);
log("돌아온 뒤 고객 목록에 검증고객이 없다", !/검증고객 A01/.test(await text()));

// ── 6. 처음 상태로 ──
await go(p, "/proof", 900);
await p.getByRole("button", { name: "검증용 가상 자료로 화면 보기" }).click();
await p.waitForTimeout(700);
log("다시 들어가면 아까 처리한 기록이 이어진다", JSON.parse(await raw(VERIFY)).taskOverrides.length >= 1);
await p.getByRole("button", { name: "처음 상태로" }).click();
await p.getByRole("button", { name: "되돌리기" }).click();
await p.waitForTimeout(700);
const fresh = JSON.parse(await raw(VERIFY));
log("「처음 상태로」 — 가상 자료만 처음으로 (처리 기록 0 · 방문 수 처음)", fresh.taskOverrides.length === 0 && fresh.visits.length === ver.visits.length && (await raw(REAL)) === real0);
await p.getByRole("button", { name: "실제 자료로 돌아가기" }).click();
await p.waitForTimeout(500);

// ── 7. 직원 계정 ──
const sp = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
await go(sp, "/customers", 1000);
const switched = await sp.evaluate((k) => {
  const r = JSON.parse(localStorage.getItem(k) || "{}");
  const s = (r.staff || []).find((x) => x.role === "staff" && x.active !== false);
  if (!s) return false;
  r.currentStaffId = s.id;
  localStorage.setItem(k, JSON.stringify(r));
  return true;
}, REAL);
if (switched) {
  await go(sp, "/proof", 1500);
  log("직원 계정 — /proof 로 들어오면 고객 목록으로 돌아간다", /\/customers/.test(sp.url()), sp.url());
} else log("직원 계정을 찾았다", false);
await sp.context().close();

// ── 8. 폰 폭 ──
const m = await (await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true })).newPage();
await go(m, "/proof", 1500);
let over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
log("360px — /proof 가로로 넘치지 않는다", over <= 1, String(over));
await m.getByRole("button", { name: "검증용 가상 자료로 화면 보기" }).click();
await m.waitForTimeout(700);
await go(m, "/customers/test-a-a01#judge", 1500);
over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
log("360px — 판단 과정 가로로 넘치지 않는다", over <= 1, String(over));
log("360px — 검증 띠가 보인다", await m.locator("[data-verify-banner]").isVisible());
await m.context().close();

log("자바스크립트 오류 없음", errs.length === 0, errs.slice(0, 2).join(" | "));
await browser.close();
finish();
