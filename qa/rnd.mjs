/**
 * 제품 연구 연계 1.0 (2026-12-10) — 실제로 눌리고 저장되는가
 * ==========================================================
 *
 * 계산이 맞는지는 vitest(lib/rnd/**) 와 /rnd/verify 가 본다. 여기서는
 * 브라우저에서 **사람이 하는 순서대로** 눌러, 저장된 자료가 맞는지를 본다.
 *
 *   v1 등록(원료 · 규격 · 조건 · 제조일자) → 방문 기록 창에서 반응 누르기
 *   → 고객 상세에 반응이 붙는다 → 개선판(v2) 만들기(바뀐 점 대조)
 *   → 반복 불편 3건 → 개선 제안 → 승인(시험 기록 생성) · 고객 후속 승인
 *   (후속 업무 생성) → 챙길 고객 · 고객 상세에서 처리완료 → 되돌리기
 *   → 전후 비교(표본 부족이면 판단 보류) → 기술 검증 화면(모두 통과 ·
 *   매장 저장값 불변) → 직원 계정은 /rnd 에 못 들어온다 → 폰 폭에서 안 넘친다
 *
 * 그리고 지키는 약속 — 기존 고객 · 이용권 자료는 이 흐름에서 바뀌지 않는다
 * (방문 기록만 늘어난다), 우선순위 계산 결과에 제품 반응이 섞이지 않는다.
 */
import { launch, recorder, go } from "./lib.mjs";

const { log, finish } = recorder("제품 연구 (버전 · 반응 · 제안 · 비교 · 검증)");
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage();
const errs = [];
p.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));
p.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 160)));

const KEY = "jeongtong-ax-v1";
const st = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
const dlg = () => p.locator('[role="dialog"]').last();
const text = () => p.evaluate(() => document.body.innerText);

await go(p, "/", 1200);
await p.evaluate(() => localStorage.setItem("jt-backup-snooze", new Date().toISOString().slice(0, 10)));
const s0 = await st();
const customers0 = JSON.stringify(s0.customers);
const memberships0 = JSON.stringify(s0.memberships);
const visits0 = s0.visits.length;
log("시작 — 저장소에 제품 연구 칸이 있고 견본 제품 하나뿐 (버전 · 반응은 지어내지 않는다)",
  s0.rnd && s0.rnd.products.length === 1 && s0.rnd.versions.length === 0 && s0.rnd.feedback.length === 0,
  JSON.stringify({ p: s0.rnd?.products.length, v: s0.rnd?.versions.length, f: s0.rnd?.feedback.length }));

// ── 1. 메뉴 · 첫 화면 ──
await go(p, "/analytics", 1000);
log("성과 묶음에 「제품 연구」 탭이 있다", (await p.locator('[data-section-tabs] a[href="/rnd"]').count()) === 1);
await p.locator('[data-section-tabs] a[href="/rnd"]').click();
await p.waitForTimeout(1200);
log("탭을 누르면 제품 연구 화면", /\/rnd$/.test(p.url()) && (await p.locator("[data-rnd-page]").count()) === 1, p.url());
let t = await text();
log("처음 — 「v1 등록」 안내 네 단계가 보인다", /이렇게 시작합니다/.test(t) && /v1 로 등록/.test(t));
log("처음 — 제안이 없으면 없다고 말한다 (지어내지 않는다)", (await p.locator("[data-no-suggestions]").count()) === 1);
await p.locator("#rnd-suggestions").getByRole("button", { name: "계산 기준" }).click();
await p.waitForTimeout(200);
t = await p.locator("#rnd-suggestions").innerText();
log("계산 기준 — 규칙 기준 · 담당자 승인 · 몸 상태를 판단하지 않음을 밝힌다", /담당자가 승인해야/.test(t) && /몸 상태나 효과는 판단하지 않습니다/.test(t), t.replace(/\s+/g, " ").slice(0, 90));

// ── 2. v1 등록 ──
await p.locator("[data-new-version]").click();
await p.waitForTimeout(500);
const vf = dlg();
const addParam = async (field, label, value) => {
  await vf.locator(`[data-field="${field}"] button`, { hasText: label }).first().click();
  await vf.getByRole("textbox", { name: `${label} 값` }).fill(String(value));
};
await addParam("rnd-ingredients", "쑥", 40);
await addParam("rnd-ingredients", "특제 반죽", 300);
await addParam("rnd-spec", "무게", 340);
await addParam("rnd-conditions", "발효 기간", 7);
await vf.locator('input[type="date"]').first().fill("2026-11-01");
await vf.getByRole("button", { name: "버전 등록" }).click();
await p.waitForTimeout(700);
let s = await st();
const v1 = s.rnd.versions[0];
log("v1 등록 — 라벨 v1 · 현재 사용 · 제조일자", v1?.label === "v1" && v1?.status === "active" && v1?.madeAt === "2026-11-01", JSON.stringify(v1 && { l: v1.label, s: v1.status, m: v1.madeAt }));
log("v1 등록 — 숫자는 숫자로 저장 (쑥 40g · 발효 기간 7일)",
  v1?.ingredients.some((x) => x.label === "쑥" && x.value === 40 && x.unit === "g") &&
    v1?.conditions.some((x) => x.label === "발효 기간" && x.value === 7 && x.unit === "일"),
  JSON.stringify(v1?.ingredients));
log("v1 등록 — 변경 이력 첫 줄 「새 버전 등록」", v1?.changeLog?.[0]?.fields?.[0] === "새 버전 등록");

// ── 3. 방문 기록 창에서 반응 누르기 ──
const customers = s.customers.filter((c) => c.status !== "archived").slice(0, 5);
async function recordWithReaction(c, { warmth, satisfaction, discomfort, comment, version }) {
  await go(p, `/customers/${c.id}`, 1000);
  await p.locator('[data-tour="visit-record"]').first().click();
  await p.waitForTimeout(700);
  const d = dlg();
  if (version) await d.locator('[data-field="rx-version"] [role="radio"]', { hasText: version }).first().click();
  if (warmth) await d.locator('[data-field="rx-warmth"] button').nth(warmth - 1).click();
  if (satisfaction) await d.locator('[data-field="rx-satisfaction"] button').nth(satisfaction - 1).click();
  if (discomfort) await d.locator('[data-field="rx-discomfort"] button', { hasText: discomfort }).click();
  if (comment) await d.getByRole("textbox", { name: "고객 의견 (선택)" }).fill(comment);
  await d.getByRole("button", { name: "기록 저장" }).click();
  await p.waitForTimeout(700);
}

await go(p, `/customers/${customers[0].id}`, 1000);
await p.locator('[data-tour="visit-record"]').first().click();
await p.waitForTimeout(700);
let d = dlg();
log("방문 기록 창에 「사용 제품 · 고객 반응」 칸", (await d.locator("[data-rnd-reaction]").count()) === 1);
log("사용 제품 — 지금 쓰는 v1 이 미리 골라져 있다",
  /v1/.test(await d.locator('[data-field="rx-version"] [aria-checked="true"]').innerText().catch(() => "")));
log("반응 칸은 고르기 칸(select)이 아니라 누르는 칩", (await d.locator("[data-rnd-reaction] select").count()) === 0);
const chip = await d.locator('[data-field="rx-satisfaction"] button').first().boundingBox();
log("반응 칩이 손가락 크기(44px 이상)", (chip?.height ?? 0) >= 44, String(chip?.height));
/* 닫기 — 적은 것이 있다고 보면 「적으신 내용이 사라집니다」 를 묻는다 */
async function closeDialog() {
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  const ask = p.locator('[role="alertdialog"]');
  if (await ask.count()) await ask.getByRole("button").last().click();
  await p.waitForTimeout(300);
}
await closeDialog();

/* 적다 만 기록 — 고른 반응 칩도 초안으로 남는다 (폰이 화면을 새로 불러와도, D-64 이어서) */
{
  const draftKey = `jt-draft:visit:${customers[0].id}`;
  await p.locator('[data-tour="visit-record"]').first().click();
  await p.waitForTimeout(700);
  await dlg().locator('[data-field="rx-warmth"] button').nth(3).click(); // 4
  await p.waitForTimeout(400);
  log("반응 칩만 골라도 이 기기에 초안이 남는다 (온열감 4)",
    await p.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null")?.rx?.warmth === 4, draftKey));
  await p.reload({ waitUntil: "networkidle" });
  await p.waitForTimeout(1600);
  const resume = p.locator("[data-toast-action]", { hasText: "이어서 쓰기" });
  if (await resume.count()) await resume.first().click();
  else await p.locator('[data-tour="visit-record"]').first().click();
  await p.waitForTimeout(1000);
  log("이어서 쓰기 — 골랐던 온열감 4 가 눌린 채로 돌아온다",
    (await dlg().locator("[data-draft-restored]").count()) === 1 &&
      (await dlg().locator('[data-field="rx-warmth"] button[aria-pressed="true"]').innerText().catch(() => "")).includes("4"));
  await dlg().getByRole("button", { name: "적은 내용 지우기" }).click();
  await p.waitForTimeout(400);
  log("「적은 내용 지우기」 — 반응 칩도 비우고 초안도 지운다",
    (await dlg().locator('[data-field="rx-warmth"] button[aria-pressed="true"]').count()) === 0 &&
      (await p.evaluate((k) => !localStorage.getItem(k), draftKey)));
  await closeDialog();
}

await recordWithReaction(customers[0], { warmth: 5, satisfaction: 2, discomfort: "너무 뜨거움", comment: "지난번보다 뜨거웠어요" });
s = await st();
const newVisit = s.visits.find((v) => !s0.visits.some((o) => o.id === v.id) && v.customerId === customers[0].id);
const fb = s.rnd.feedback.find((f) => f.visitId === newVisit?.id);
log("저장 — 반응은 방문 기록 옆에 따로, 같은 방문 id 로 이어진다", !!newVisit && !!fb, JSON.stringify(fb));
log("저장 — 버전 v1 · 온열감 5 · 만족도 2 · 너무 뜨거움 · 의견",
  fb?.productVersionId === v1.id && fb?.warmth === 5 && fb?.satisfaction === 2 && fb?.discomforts?.[0] === "too_hot" && fb?.comment === "지난번보다 뜨거웠어요");
log("저장 — 방문 기록(Visit) 모양은 그대로 (반응 칸이 섞이지 않는다)", newVisit && !("warmth" in newVisit) && !("productVersionId" in newVisit));
await go(p, `/customers/${customers[0].id}`, 1200);
t = await text();
log("고객 상세 — 이력 줄에 「v1 · 만족 2」 가 붙는다", (await p.locator("[data-visit-reaction]").first().innerText().catch(() => "")).includes("v1"));
log("고객 상세 — 「제품 반응 · 후속 업무」 카드", /제품 반응 · 후속 업무/.test(t));

// 고치기 — 반응이 그대로 다시 채워진다
/* 이력은 접는 칸 — 사람이 하듯 먼저 편다 (functional.mjs 와 같은 방법) */
const histFold = p.locator('[data-fold="detail-history"]');
if ((await histFold.getAttribute("data-open")) === "false") {
  await histFold.locator("button[aria-controls]").click();
  await p.waitForTimeout(300);
}
await histFold.getByRole("button", { name: /기록 수정/ }).first().click();
await p.waitForTimeout(700);
d = dlg();
log("기록 고치기 — 적었던 만족도가 눌린 채로 열린다", (await d.locator('[data-field="rx-satisfaction"] button[aria-pressed="true"]').innerText().catch(() => "")).includes("2"));
await d.locator('[data-field="rx-satisfaction"] button').nth(2).click(); // 3 보통
await d.getByRole("button", { name: /기록 저장|저장/ }).last().click();
await p.waitForTimeout(700);
s = await st();
log("기록 고치기 — 만족도가 3 으로 바뀌고 반응은 한 줄 그대로",
  s.rnd.feedback.filter((f) => f.visitId === newVisit.id).length === 1 && s.rnd.feedback.find((f) => f.visitId === newVisit.id)?.satisfaction === 3);

// 반복 불편 — 두 분 더 「너무 뜨거움」
await recordWithReaction(customers[1], { warmth: 4, satisfaction: 3, discomfort: "너무 뜨거움" });
await recordWithReaction(customers[2], { warmth: 5, satisfaction: 2, discomfort: "너무 뜨거움" });
s = await st();
log("반응 세 건이 저장됐다", s.rnd.feedback.length === 3, String(s.rnd.feedback.length));

// ── 4. 개선판 만들기 ──
await go(p, `/rnd/versions/${v1.id}`, 1200);
log("버전 상세 — 방문 3건 · 근거 기록 3줄", (await p.locator("[data-evidence-list] li").count()) === 3);
await p.locator("[data-improve]").click();
await p.waitForTimeout(500);
d = dlg();
log("개선판 — 앞 버전의 배합이 복사돼 있다", (await d.getByRole("textbox", { name: "쑥 값" }).inputValue()) === "40");
await d.getByRole("button", { name: "개선판 등록" }).click();
await p.waitForTimeout(300);
log("개선판 — 「왜 바꾸나요」 없이 저장하면 막는다", /왜 바꾸나요/.test(await d.locator('[role="alert"]').innerText().catch(() => "")));
await d.getByRole("textbox", { name: /왜 바꾸나요/ }).fill("「너무 뜨거움」 반응이 반복되어 쑥 양을 줄여 봄");
await d.getByRole("textbox", { name: "쑥 값" }).fill("35");
log("개선판 — 바뀐 점을 저장 전에 보여 준다 (쑥 40g → 35g)", /쑥 40g → 35g/.test(await d.locator("[data-version-diff]").innerText()));
log("개선판 — 한 칸만 바꾸면 「한 가지 조건만 바꾼 시험 — 원료 배합」 (3차)",
  /한 가지 조건만 바꾼 시험 — 원료 배합/.test(await d.locator('[data-version-diff] [data-trial-design="single"]').innerText().catch(() => "")));
log("개선판 — 제조일자는 오늘로 채워져 있다 (입력 한 번 줄임)", /^\d{4}-\d{2}-\d{2}$/.test(await d.locator('input[type="date"]').first().inputValue()));
await d.getByRole("button", { name: "개선판 등록" }).click();
await p.waitForTimeout(1200);
s = await st();
const v2 = s.rnd.versions.find((v) => v.label === "v2");
log("개선판 — v2 · 시험 중 · 앞 버전 v1", v2?.status === "trial" && v2?.parentVersionId === v1.id, JSON.stringify(v2 && { s: v2.status, p: v2.parentVersionId === v1.id }));
log("개선판 — 등록하면 v2 화면으로 간다 · 머리에 바뀐 점", p.url().endsWith(`/rnd/versions/${v2?.id}`) && /쑥 40g → 35g/.test(await text()), p.url());

// ── 5. 개선 제안 · 승인 ──
await go(p, "/rnd", 1400);
const sugg = p.locator("[data-suggestion]");
const kinds = await sugg.evaluateAll((els) => els.map((e) => e.getAttribute("data-suggestion")));
log("제안 — 반복 불편(너무 뜨거움 3건)이 나온다", kinds.includes("repeat_discomfort"), kinds.join(","));
log("제안 — 불편을 말씀하신 고객 후속 확인이 나온다", kinds.includes("customer_followup"));
log("제안 — v2 는 표본이 모자라 「반응 기록이 더 필요」", kinds.includes("need_sample"));
const rep = p.locator('[data-suggestion="repeat_discomfort"]').first();
const repText = await rep.innerText();
log("제안 카드 — 근거 · 표본 · 누락 · 제안하는 실행을 함께 적는다", /이렇게 본 근거/.test(repText) && /표본 3건/.test(repText) && /누락 0건/.test(repText) && /제안하는 실행/.test(repText), repText.replace(/\s+/g, " ").slice(0, 100));
log("제안 카드 — 의학적 표현이 없다", !/치료|진단|처방|효능|질환|완치/.test(await p.locator("[data-rnd-page]").innerText()));
await rep.locator("[data-evidence-toggle]").click();
await p.waitForTimeout(200);
log("근거 기록 — 눌러서 방문 3건을 직접 확인한다", (await rep.locator("[data-evidence-list] li").count()) === 3);
log("승인 전 — 시험 기록 없음", (await st()).rnd.trials.length === 0);
await rep.getByRole("button", { name: "승인", exact: true }).click();
await p.waitForTimeout(200);
log("승인 — 한 번 더 확인한다 (무엇이 생기는지 적어 준다)", /시험 기록이 하나 생깁니다/.test(await p.locator("[data-decide-confirm]").innerText()));
await p.getByRole("button", { name: "승인하고 반영" }).click();
await p.waitForTimeout(600);
s = await st();
const trial = s.rnd.trials[0];
log("승인 — 시험 기록이 생기고 제안 id · 버전이 이어진다", s.rnd.trials.length === 1 && trial?.fromSuggestionId === `repeat:${v1.id}:too_hot` && trial?.versionId === v1.id);
log("승인 — 결정 기록에 당시 근거가 그대로 남는다", s.rnd.decisions[0]?.snapshot?.evidence?.n === 3 && s.rnd.decisions[0]?.status === "approved");

const fu = p.locator('[data-suggestion="customer_followup"]').first();
await fu.getByRole("button", { name: "승인", exact: true }).click();
await p.getByRole("button", { name: "승인하고 반영" }).click();
await p.waitForTimeout(600);
s = await st();
log("고객 후속 승인 — 말씀하신 분마다 후속 업무 (판단근거 · 할 일)", s.rnd.followups.length === 3 && s.rnd.followups.every((f) => f.status === "open" && f.reason && f.action), String(s.rnd.followups.length));

// 표본 부족 승인 → 기록 창 알림
await p.locator('[data-suggestion="need_sample"]').first().getByRole("button", { name: "승인", exact: true }).click();
await p.getByRole("button", { name: "승인하고 반영" }).click();
await p.waitForTimeout(500);
await go(p, `/customers/${customers[3].id}`, 1000);
await p.locator('[data-tour="visit-record"]').first().click();
await p.waitForTimeout(600);
await dlg().locator('[data-field="rx-version"] [role="radio"]', { hasText: "v2" }).first().click();
log("표본 부족 승인 뒤 — v2 를 고르면 「반응을 꼭 여쭤 주세요」", (await dlg().locator("[data-rx-collecting]").count()) === 1);
await closeDialog();

// ── 6. 후속 업무 처리 ──
await go(p, "/briefing", 1400);
log("챙길 고객 — 아래에 제품 반응 후속 업무 칸 (기존 우선순위 목록과 따로)", (await p.locator("#briefing-rnd [data-followup]").count()) === 3);
await go(p, `/customers/${customers[0].id}`, 1200);
const row = p.locator('[data-followup="open"]').first();
await row.getByRole("button", { name: "처리 기록" }).click();
await row.getByRole("textbox", { name: "처리결과 메모" }).fill("통화 — 다음엔 덜 뜨겁게 원하심");
await row.getByRole("button", { name: "처리완료" }).click();
await p.waitForTimeout(600);
s = await st();
const done = s.rnd.followups.find((f) => f.customerId === customers[0].id);
log("고객 상세에서 처리완료 — 상태 · 처리결과 · 처리 시각", done?.status === "done" && done?.resultNote?.includes("덜 뜨겁게") && !!done?.doneAt);
log("처리완료 뒤 — 「다시 오시면 반응이 이어집니다」", /다시 오지 않으셨습니다/.test(await p.locator("[data-followup-after]").first().innerText().catch(() => "")));

// 되돌리기 — 손대지 않은 것만 거둔다
await go(p, "/rnd", 1400);
await p.locator("text=결정 기록").first().click();
await p.waitForTimeout(400);
const fuDecided = p.locator(`[data-suggestion="customer_followup"]`).filter({ hasText: "결정 되돌리기" }).first();
await fuDecided.getByRole("button", { name: "결정 되돌리기" }).click();
await p.waitForTimeout(500);
s = await st();
log("결정 되돌리기 — 대기 업무 2건은 거두고, 처리완료한 1건은 남긴다",
  s.rnd.followups.length === 1 && s.rnd.followups[0].status === "done", JSON.stringify(s.rnd.followups.map((f) => f.status)));

// ── 7. 전후 비교 ──
await go(p, "/rnd/compare", 1400);
log("비교 — 최근 개선판(v1 → v2)이 미리 골라진다", /a=.*&b=/.test(p.url()) && p.url().includes(v2.id));
log("비교 — 표본이 모자라면 「판단 보류 — 표본 부족」", (await p.locator('[data-verdict="insufficient"]').count()) === 1);
t = await text();
log("비교 — 표본 수 · 측정 기간 · 누락을 나란히", /만족도 기록 \(표본\)/.test(t) && /측정 기간/.test(t) && /만족도 누락/.test(t));
log("비교 — 같은 고객 전후 (아직 없음이면 없다고)", (await p.locator('[data-pairs="0"]').count()) === 1);
log("비교 — 여러 조건이 함께 바뀌면 경고 (지금은 쑥 하나라 경고 없음)", !/여러 조건이 함께 바뀌어/.test(t));
const steps = p.locator("[data-compare-steps]");
log("비교 ① — 「한 가지 조건만 바꾼 시험 — 원료 배합」 · 종류 칸 원료 배합", (await steps.locator('[data-trial-design="single"]').count()) === 1 &&
  (await steps.locator('[data-change-kind="ingredients"]').count()) === 1);
log("비교 ② — 판단하기 어려운 점 다섯 가지를 늘 보이고, 표본 부족에 걸린다",
  (await steps.locator("[data-difficulty]").count()) === 5 && (await steps.locator('[data-difficulty="sample"][data-hit="1"]').count()) === 1);
log("비교 ③ — 「나아졌나?」 판단 보류 · 「무엇 때문인가?」 원료 배합 하나 · 단정하지 않음",
  /판단 보류/.test(await steps.locator('[data-answer="improved"]').innerText()) &&
  /「원료 배합」 하나만 바뀌었습니다.*단정하지 않습니다/.test(await steps.locator('[data-answer="cause"]').innerText()));
const [dlFile] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: /근거 CSV/ }).click()]);
const csvPath = await dlFile.path();
const { readFileSync } = await import("node:fs");
const csv = readFileSync(csvPath, "utf8");
log("근거 CSV — 방문 3건 · 고객 이름 없이 id 로", csv.split(/\r?\n/).filter((l) => /^\d{4}-\d{2}-\d{2},/.test(l)).length === 3 &&
  !s.customers.slice(0, 3).some((c) => csv.includes(c.name)), csv.split(/\r?\n/).length);

// ── 8. 기술 검증 화면 ──
await go(p, "/rnd/verify", 1200);
log("검증 — 「시험용 가상 데이터 · 실제 고객 자료와 분리」 를 밝힌다", (await p.locator("[data-test-data-banner]").count()) === 1);
const before = await p.evaluate((k) => localStorage.getItem(k), KEY);
await p.locator("[data-run-verify]").click();
await p.waitForTimeout(1500);
log("검증 — 시험 모두 통과", (await p.locator('[data-verify-result="pass"]').count()) === 1, await p.locator("[data-verify-result]").innerText().catch(() => ""));
log("검증 — 입력 · 예상 · 실제 · 결과가 시험마다", (await p.locator("[data-check]").count()) >= 40 && (await p.locator('[data-check][data-pass="0"]').count()) === 0);
log("검증 — 일곱 단계(제조 → 이용 → 반응 → 분석 → 업무 → 개선 → 비교)", (await p.locator("[data-verify-steps] li").count()) === 7);
log("검증 — 실행 전후 매장 저장값이 같다 (화면 표시)", (await p.locator('[data-store-untouched="1"]').count()) === 1);
const after = await p.evaluate((k) => localStorage.getItem(k), KEY);
log("검증 — 실행 전후 매장 저장값이 같다 (직접 비교)", before === after);
log("검증 — 시험 자료(test-)가 매장 저장소에 들어가지 않는다", !after.includes('"test-'));
log("검증 — 기존 기술 · 신규 기술을 날짜별로 나눠 적는다",
  (await p.locator('[data-lineage="existing"] li').count()) >= 4 && (await p.locator('[data-lineage="new"] li').count()) >= 5 && /2026-08-18/.test(await text()) && /2026-12-10/.test(await text()));
{
  // 3차 — 기존 / 후속을 가르는 날은 공식 접수일(2026-10-19). 기존 기술마다 접수일 뒤 바뀐 것을 따로 적는다
  const existing = await p.locator('[data-lineage="existing"] li').count();
  const afterLines = await p.locator('[data-lineage="existing"] [data-after-receipt]').allInnerTexts();
  log("검증 — 기존 기술은 공식 접수일(2026-10-19) 기준, 접수일 뒤 바뀐 것을 항목마다 따로 적는다",
    (await p.locator('[data-receipt="2026-10-19"]').count()) === 1 && afterLines.length === existing && afterLines.filter((t) => /22ce8c3/.test(t)).length === 1,
    `${afterLines.length}/${existing}항목 · 바뀐 것 ${afterLines.filter((t) => !/없음$/.test(t)).length}`);
}
const [vj] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: /결과 JSON/ }).click()]);
const rep2 = JSON.parse(readFileSync(await vj.path(), "utf8"));
log("검증 결과 JSON — 기록 40건 이상 · 실패 0 · 입력/예상/실제 칸", rep2.records.length >= 40 && rep2.failed === 0 && rep2.records.every((r) => "input" in r && "expected" in r && "actual" in r && "pass" in r));

// ── 9. 기존 자료는 그대로 ──
s = await st();
{
  /* 방문을 적은 세 분은 다음 관리 예정일 등 기존 방문 기록 규칙대로 바뀐다 — 그 밖의 분은 그대로여야 한다 */
  const visited = new Set(customers.slice(0, 3).map((c) => c.id));
  const before = JSON.parse(customers0).filter((c) => !visited.has(c.id));
  const now = s.customers.filter((c) => !visited.has(c.id));
  log("방문을 적지 않은 고객 자료는 한 글자도 바뀌지 않았다 · 고객 수 그대로",
    JSON.stringify(now) === JSON.stringify(before) && s.customers.length === JSON.parse(customers0).length);
  const changed = s.customers
    .filter((c) => visited.has(c.id))
    .flatMap((c) => {
      const o = JSON.parse(customers0).find((x) => x.id === c.id);
      return Object.keys({ ...o, ...c }).filter((k) => JSON.stringify(o[k]) !== JSON.stringify(c[k]));
    });
  log("방문을 적은 고객 — 반응 칸이 고객 자료에 섞이지 않는다 (바뀐 칸은 기존 방문 규칙의 것뿐)",
    !changed.some((k) => /warmth|satisfaction|discomfort|productVersion|rnd/i.test(k)), [...new Set(changed)].join(","));
}
log("이용권 자료는 바뀌지 않았다", JSON.stringify(s.memberships) === memberships0);
log("방문 기록은 실제로 적은 3건만 늘었다", s.visits.length === visits0 + 3, `${visits0} → ${s.visits.length}`);

// ── 10. 직원 계정은 들어오지 못한다 ──
const sp = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
await go(sp, "/customers", 1000);
const switched = await sp.evaluate((k) => {
  const raw = JSON.parse(localStorage.getItem(k) || "{}");
  const s = (raw.staff || []).find((x) => x.role === "staff" && x.active !== false);
  if (!s) return false;
  raw.currentStaffId = s.id;
  localStorage.setItem(k, JSON.stringify(raw));
  return true;
}, KEY);
if (switched) {
  await go(sp, "/rnd", 1500);
  log("직원 계정 — /rnd 로 들어오면 고객 목록으로 돌아간다", /\/customers/.test(sp.url()), sp.url());
} else log("직원 계정을 찾았다", false);
await sp.context().close();

// ── 11. 폰 폭 ──
const m = await (await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true })).newPage();
await m.goto("http://localhost:4402/", { waitUntil: "networkidle" }).catch(() => {});
await m.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, after]);
for (const path of ["/rnd", `/rnd/versions/${v2.id}`, "/rnd/compare", "/rnd/verify"]) {
  await go(m, path, 1300);
  if (path === "/rnd/verify") {
    await m.locator("[data-run-verify]").click();
    await m.waitForTimeout(1200);
  }
  const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  log(`360px — ${path.replace(v2.id, "[v2]")} 가로로 넘치지 않는다`, over <= 1, String(over));
}
await m.context().close();

log("자바스크립트 오류 없음", errs.length === 0, errs.slice(0, 2).join(" | "));
await browser.close();
finish();
