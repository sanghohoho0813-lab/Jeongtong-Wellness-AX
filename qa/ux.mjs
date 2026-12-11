/**
 * UI/UX 2차 — 화면을 24장 찍어 보고 찾은 것들이 다시 생기지 않게
 * ==============================================================
 *
 *   · 정렬 칩이 flex 안에서 줄어들어 "관리 우선" 이 "관리 우" 로 잘렸다
 *   · 방문 없는 고객이 "최근 -" 로 나왔다 — 60대 눈에 '-' 는 뜻이 없다
 *   · KPI 계약 카드가 폰에서 두 화면 분량의 글이었다
 *   · 설정은 9.8화면인데 위로 돌아갈 길이 엄지뿐이었다
 *   · 직원 화면 어디에도 tel: 이 없어 번호를 외워 옮겨 적어야 했다
 *
 * 전화 링크는 **번호가 있을 때만**, **화면 공유 모드에서는 절대** 나오지
 * 않아야 한다 — 그 둘을 함께 본다.
 */
import { launch, recorder, go, BASE } from "./lib.mjs";

const { log, finish } = recorder("UI/UX 2~9차 (칩 · 문구 · 겹친 말 · 빈 칸 · 누르는 입력 · 말풍선 · 접는 칸 · 오늘 간소화 · 같은 앱으로 · 머리 띠 · 문 화면 · 앱 설치 · 앱처럼 움직임 · 자주 가는 길 · 입력이 빠르게 · 한눈에 · 고객 앱 글자 · 이어서 곧장 · 이어 쓰기 넓히기 · 숫자 맞추기 · 숫자를 누르면 · 좁은 폰 마감)");
const browser = await launch();
const errs = [];
const KEY = "jeongtong-ax-v1";

const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const p = await ctx.newPage();
p.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
const text = () => p.evaluate(() => (document.body.innerText || "").replace(/\s+/g, " "));

/* ── 1. 정렬 칩 — 잘리지 않는다 · 옆으로 더 있다는 힌트 ── */
await go(p, "/customers", 1200);
const chips = await p.evaluate(() =>
  ["관리 우선", "최근 방문순", "방문 많은순", "이름순"].map((label) => {
    const el = [...document.querySelectorAll("button")].find(
      (b) => (b.textContent || "").trim() === label,
    );
    return el
      ? { label, ok: el.scrollWidth <= el.clientWidth + 1, w: el.clientWidth }
      : { label, ok: false, w: 0 };
  }),
);
log(
  "정렬 칩 — 넷 다 글이 칩 안에 다 들어간다",
  chips.every((c) => c.ok),
  chips.map((c) => `${c.label}:${c.ok ? "ok" : "잘림"}`).join(" · "),
);
log("고객 줄 — 방문 없는 분은 '아직 방문 없음' 이라고 적는다", /아직 방문 없음/.test(await text()));
log("고객 줄 — '최근 -' 가 남아 있지 않다", !/최근 -/.test(await text()));

/* ── 2. KPI 계약 — 폰에서는 접혀 있고, 누르면 펼쳐진다 ── */
await go(p, "/analytics", 1200);
const kpi = p.locator('[data-tour="kpi-contract"]');
const fold = kpi.getByRole("button", { name: "어떻게 재나요 · 개선율" });
log("KPI 카드 — 폰에서 줄마다 펼침 단추가 있다 (3)", (await fold.count()) === 3, `${await fold.count()}개`);
const before = ((await kpi.innerText()) || "").replace(/\s+/g, " ");
log("KPI 카드 — 접힌 상태에서는 측정 지점 설명이 안 보인다", !/측정 지점/.test(before));
log("KPI 카드 — 접혀도 현재값 · 기준선은 보인다", /현재값/.test(before) && /도입 전 값 없음/.test(before));
const cardH = () => kpi.evaluate((el) => el.getBoundingClientRect().height);
const folded = await cardH();
await fold.first().click();
await p.waitForTimeout(300);
const after = ((await kpi.innerText()) || "").replace(/\s+/g, " ");
log(
  "KPI 카드 — 펼치면 그 줄의 측정 지점 · 개선율이 나온다",
  (after.match(/측정 지점/g) || []).length === 1 && (after.match(/개선율/g) || []).length >= 1,
);
// 셋 다 펼친 높이 = 접기 전 원래 카드. 접은 것이 실제로 짧아야 뜻이 있다.
// 누른 줄은 이름이 "접기" 로 바뀌므로, 남은 첫 단추를 두 번 더 누른다
for (let i = 1; i < 3; i++) await fold.first().click();
await p.waitForTimeout(300);
const opened = await cardH();
log(
  "KPI 카드 — 접으면 다 펼친 것보다 25% 이상 짧고, 폰 한 화면 반 근처다",
  folded <= opened * 0.75 && folded <= 844 * 1.55,
  `접힘 ${Math.round(folded)}px · 다 펼침 ${Math.round(opened)}px`,
);

/* ── 3. 맨 위로 — 내려가야 나오고, 누르면 올라가고, 올라가면 사라진다 ── */
/*
  예전에는 설정 화면에서 쟀다. 설정이 폰에서 열 화면이던 시절 이야기다.
  이제 설정은 접힌 목록(2.3화면)이라 2,500px 까지 내려갈 수가 없다.
  늘 긴 화면인 「사용 방법」 으로 옮긴다 — 기능이 아니라 잴 자리가 바뀐 것이다.
*/
await go(p, "/guide", 1400);
log("맨 위로 — 첫 화면에는 없다", (await p.locator("[data-back-to-top]").count()) === 0);
await p.evaluate(() => window.scrollTo(0, 2500));
await p.waitForTimeout(400);
const btn = p.getByRole("button", { name: "맨 위로" });
log("맨 위로 — 한 화면 반 넘게 내리면 나타난다", (await btn.count()) === 1);
const box = await btn.boundingBox().catch(() => null);
log(
  "맨 위로 — 손가락 크기(44px 이상) · 하단 네비와 안 겹친다",
  !!box && box.width >= 44 && box.height >= 44 && box.y + box.height < 844 - 64,
  box ? `${Math.round(box.width)}×${Math.round(box.height)} y=${Math.round(box.y)}` : "없음",
);
await btn.click();
await p.waitForTimeout(900);
log("맨 위로 — 누르면 맨 위로 간다", (await p.evaluate(() => window.scrollY)) < 10);
await p.waitForTimeout(300);
log("맨 위로 — 위에 오면 사라진다", (await p.locator("[data-back-to-top]").count()) === 0);

/* ── 4. 전화 걸기 — 번호가 있을 때만 · 공유 모드에서는 절대 ── */
const original = await p.evaluate((k) => localStorage.getItem(k), KEY);
const withPhone = await p.evaluate((k) => {
  const raw = JSON.parse(localStorage.getItem(k) || "{}");
  if (!raw.customers?.length) return null;
  raw.customers[0].phone = "010-1234-5678";
  raw.settings = { ...(raw.settings || {}), privacyMode: false };
  localStorage.setItem(k, JSON.stringify(raw));
  return raw.customers[0].id;
}, KEY);
log("전화 — 검사용 번호를 넣을 고객이 있다", !!withPhone);
if (withPhone) {
  await go(p, "/briefing", 1200);
  const tel = p.locator('main a[href^="tel:"]');
  log("전화 — 브리핑에서 번호 있는 고객은 '전화 걸기' 가 나온다", (await tel.count()) >= 1, `${await tel.count()}개`);
  log("전화 — 링크가 tel:01012345678 이다", (await tel.first().getAttribute("href")) === "tel:01012345678");
  log("전화 — 단추 글에 '전화 걸기' 가 있다", /전화 걸기/.test((await tel.first().innerText().catch(() => "")) || ""));
  await go(p, `/customers/${withPhone}`, 1200);
  log("전화 — 고객 상세 머리에도 있다", (await p.locator('main a[href^="tel:"]').count()) >= 1);

  await p.evaluate((k) => {
    const raw = JSON.parse(localStorage.getItem(k) || "{}");
    raw.settings = { ...(raw.settings || {}), privacyMode: true };
    localStorage.setItem(k, JSON.stringify(raw));
  }, KEY);
  await go(p, "/briefing", 1200);
  log("전화 — 화면 공유 모드에서는 하나도 없다", (await p.locator('a[href^="tel:"]').count()) === 0);
  await go(p, `/customers/${withPhone}`, 1200);
  log("전화 — 공유 모드 고객 상세에도 없다", (await p.locator('a[href^="tel:"]').count()) === 0);
}
// 원상복구 — 다음 묶음이 번호 · 공유 모드를 물려받지 않게
await p.evaluate(([k, v]) => { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }, [KEY, original]);
await go(p, "/", 800);
log("정리 — 저장소를 원래대로 돌렸다", (await p.locator('a[href^="tel:"]').count()) === 0);

/* ── 5. PC — 접기 단추 없이 늘 펼쳐져 있다 ── */
const pc = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await go(pc, "/analytics", 1200);
const pcKpi = ((await pc.locator('[data-tour="kpi-contract"]').innerText()) || "").replace(/\s+/g, " ");
log("PC — KPI 카드는 측정 지점 셋이 늘 보인다", (pcKpi.match(/측정 지점/g) || []).length === 3);
log(
  "PC — 폰용 펼침 단추는 보이지 않는다",
  (await pc.locator('[data-tour="kpi-contract"]').getByRole("button", { name: "어떻게 재나요 · 개선율" }).count()) === 0,
);

/* ── 6. 3차 — 같은 말 두 번 · 빈 칸의 「미지정」 · 빈 구간 넷 ── */
await go(p, "/customers", 1000);
log("고객 줄 — 「방문 0회 · 아직 방문 없음」 처럼 같은 말을 두 번 하지 않는다", !/방문 0회 · 아직 방문 없음/.test(await text()));
log("고객 줄 — 이용권도 예정일도 없는 분에게 「이용권 없음 · 예정일 미정」 줄을 그리지 않는다", !/이용권 없음 예정일 미정/.test(await text()));
await go(p, "/visits", 1000);
log("방문 기록 — 담당이 없으면 「담당 미지정」 을 적지 않는다", !/담당 미지정/.test(await text()));
await go(p, "/retention", 1200);
const emptyCards = await p.locator("[data-retention-empty]").count();
const sameLine = ((await text()).match(/잘못된 것이 아니라/g) || []).length;
log("재방문 — 빈 구간은 한 장으로 모은다 (같은 안내는 한 번만)", emptyCards <= 1 && sameLine <= 1, `빈 구간 카드 ${emptyCards} · 안내 ${sameLine}번`);
// 오늘 과제가 있는 고객 — 결론(다음에 할 일)이 한 번만 나온다
await go(p, "/briefing", 1000);
const taskHref = await p.evaluate(() => [...document.querySelectorAll('main a[href^="/customers/"]')].map((a) => a.getAttribute("href")).find((h) => h.split("/").length === 3));
if (taskHref) {
  await go(p, taskHref, 1300);
  const body = await text();
  log("고객 상세 — 오늘 과제가 있으면 「다음에 할 일」 과 「지금 할 일」 이 겹쳐 나오지 않는다", /지금 할 일/.test(body) && !/다음에 할 일/.test(body));
  log("고객 상세 — 그 고객 화면 안에서는 「고객 상세」 로 가는 링크가 없다", (await p.locator(`main a[href="${taskHref}"]`).count()) === 0);
  log("고객 상세 — 머리줄이 「·」 로 시작하거나 「담당 미지정」 을 적지 않는다", !/^\s*·/.test((await p.locator("main h1").first().evaluate((h) => h.parentElement?.parentElement?.querySelector("p.mt-1")?.textContent || ""))) && !/담당 미지정/.test(body));
} else {
  log("오늘 과제가 있는 고객을 찾았다", false, "브리핑에 고객 링크 없음");
}

/* ── 7. 4차 — 고객 등록: 성별 · 연령대는 누르기 (타자 없이) ── */
await go(p, "/customers", 1000);
await p.getByRole("button", { name: /고객 등록/ }).first().click();
await p.waitForTimeout(700);
const form = p.locator('[role="dialog"]').last();
log("고객 등록 — 성별이 펼쳐진 단추 셋이다 (목록 창 없음)", (await form.locator("[data-gender]").count()) === 3);
log("고객 등록 — 연령대가 누르는 단추다 (30대 ~ 80대 이상)", (await form.locator("[data-age]").count()) >= 6 && (await form.getByPlaceholder("예: 60대").count()) === 0);
await form.locator('[data-age="60대"]').click();
log("연령대 — 누르면 골라진다", (await form.locator('[data-age="60대"]').getAttribute("aria-pressed")) === "true");
await form.locator('[data-age="60대"]').click();
log("연령대 — 한 번 더 누르면 비운다", (await form.locator('[data-age="60대"][aria-pressed="true"]').count()) === 0);
const ageBtn = await form.locator('[data-age="60대"]').boundingBox();
log("연령대 단추가 손끝 크기다 (높이 44px 이상)", !!ageBtn && ageBtn.height >= 44, ageBtn ? `${Math.round(ageBtn.width)}×${Math.round(ageBtn.height)}` : "없음");
await p.keyboard.press("Escape");

/* ── 8. 대폭 개선 — 글씨는 줄이고, 마우스를 올리면 설명 · 접었다 펴기 ── */
const pc2 = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
pc2.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
await go(pc2, "/customers", 1200);
const navLines = await pc2.evaluate(() => [...document.querySelectorAll("aside nav a")].map((a) => a.innerText.trim().split("\n").filter(Boolean).length));
log("왼쪽 목차 — 이름 한 줄만 (밑의 작은 설명 글이 없다)", navLines.length === 4 && navLines.every((n) => n === 1), JSON.stringify(navLines));
await pc2.locator('aside nav a[href="/"]').hover();
await pc2.waitForTimeout(500);
const navTip = await pc2.locator("[data-hint]").innerText().catch(() => "");
log("목차에 마우스를 올리면 무슨 화면인지 말풍선이 뜬다", /오늘/.test(navTip) && /챙길 고객/.test(navTip), navTip.replace(/\n/g, " / "));
await pc2.mouse.move(900, 600);
await pc2.waitForTimeout(300);
log("마우스를 떼면 말풍선이 사라진다", (await pc2.locator("[data-hint]").count()) === 0);
await pc2.locator('[data-section-tabs] a[href="/retention"]').hover();
await pc2.waitForTimeout(500);
log("위쪽 탭에도 말풍선이 뜬다", /늦어지는/.test(await pc2.locator("[data-hint]").innerText().catch(() => "")));
await pc2.locator('aside a[href="/why"]').hover();
await pc2.waitForTimeout(500);
log("문서 단추(Why AX)도 말풍선으로 설명한다 — 옆에 작은 글씨가 없다", /달라지는가/.test(await pc2.locator("[data-hint]").innerText().catch(() => "")) && !/우리 매장 이야기/.test(await pc2.locator('aside a[href="/why"]').innerText()));
await pc2.mouse.move(900, 600);
// 화면 설명 — 제목 아래에 늘 깔지 않고 ⓘ 로
const info = pc2.locator("main h1 [data-info]").first();
log("화면 제목 옆에 ⓘ 가 있고, 설명 글은 접혀 있다", (await info.count()) === 1 && (await info.getAttribute("aria-expanded")) === "false");
await info.click();
await pc2.waitForTimeout(300);
log("ⓘ 를 누르면 제목 아래에 설명이 한 줄로 펴진다", (await info.getAttribute("aria-expanded")) === "true" && /우선 관리/.test(await pc2.locator("main").innerText()));
// 고객 상세 — 접는 칸
await pc2.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("jeongtong-fold:")).forEach((k) => localStorage.removeItem(k)));
const anyCustomer = await pc2.evaluate(() => [...document.querySelectorAll('main a[href^="/customers/"]')].map((a) => a.getAttribute("href")).find((h) => h.split("/").length === 3));
await go(pc2, anyCustomer, 1400);
const folds = await pc2.evaluate(() => [...document.querySelectorAll("[data-fold]")].map((f) => ({ id: f.dataset.fold, open: f.dataset.open })));
log("고객 상세 — 칸이 제목 한 줄로 접혀 있다 (부위 · 선호 · 이력 등)", folds.length >= 4 && folds.filter((f) => f.open === "false").length >= 3, JSON.stringify(folds));
const hist = pc2.locator('[data-fold="detail-history"] button[aria-controls]');
log("접힌 칸 제목 옆에 몇 건인지 보인다", /\d+건/.test(await hist.innerText()));
await hist.hover();
await pc2.waitForTimeout(500);
log("접힌 칸에 마우스를 올리면 무엇이 들어 있는지 보인다", /방문/.test(await pc2.locator("[data-hint]").innerText().catch(() => "")));
await hist.click();
await pc2.waitForTimeout(300);
log("누르면 펴진다", (await pc2.locator('[data-fold="detail-history"]').getAttribute("data-open")) === "true");
await go(pc2, anyCustomer, 1200);
log("편 칸은 다음에 열어도 펴져 있다 (그 기기에 기억)", (await pc2.locator('[data-fold="detail-history"]').getAttribute("data-open")) === "true");
await pc2.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("jeongtong-fold:")).forEach((k) => localStorage.removeItem(k)));
await pc2.context().close();

/* ── 9. 오늘 간소화 — 「너무 많이 펼쳐져 있어 집중이 안 된다. 그렇다고 숨기지는 말고」 ── */
{
  const pc3 = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  pc3.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
  await go(pc3, "/", 1500);
  const pcH = await pc3.evaluate(() => document.documentElement.scrollHeight);
  log("오늘(PC) — 한 화면 반 안에 끝난다 (전에는 1,890px)", pcH <= 1400, `${pcH}px`);
  log("오늘 — 「오늘의 판단」 · 「실행」 이름표 줄이 없다", !/오늘의 판단/.test(await pc3.locator("main").innerText()));
  // 판단 칸 — 칸 전체가 갈 곳, 이유는 말풍선
  const tile = pc3.locator("[data-decision-band] a").first();
  log("판단 칸 셋 — 칸마다 누르면 갈 곳이 있다", (await pc3.locator("[data-decision-band] a[href]").count()) === 3);
  await tile.hover();
  await pc3.waitForTimeout(500);
  log("판단 칸에 마우스를 올리면 왜 그렇게 봤는지 뜬다", /명|없습니다|있습니다/.test(await pc3.locator("[data-hint]").innerText().catch(() => "")));
  await pc3.mouse.move(900, 880);
  // 시작하기 — 지금 할 단계로 가는 단추는 늘 보이고, 네 단계 목록만 접힌다
  const fr = pc3.locator("[data-first-run]");
  if (await fr.count()) {
    log("시작하기 — 평소에는 접혀 있다 (지금 할 단계 한 줄)", (await fr.getAttribute("data-open")) === "false");
    log("시작하기 — 접혀 있어도 지금 할 일로 가는 단추는 보인다", await fr.locator('a[aria-current="step"]').isVisible());
    await fr.getByRole("button", { name: /단계 보기/ }).click();
    await pc3.waitForTimeout(300);
    log("시작하기 — 「단계 보기」 를 누르면 네 단계가 다 보인다", (await fr.locator("li:visible").count()) === 4);
    await fr.getByRole("button", { name: /접기/ }).click();
  }
  // AX 코치 — 한 줄짜리 자리
  const ce = pc3.locator('[data-tour="coach-entry"]');
  const ceH = await ce.evaluate((el) => Math.round(el.getBoundingClientRect().height));
  log("AX 코치 자리 — 한 줄 (90px 이하)", ceH <= 90, `${ceH}px`);
  // 브리핑 — 판단 이유는 PC 에서도 접혀 있고, 누르면 편다
  await go(pc3, "/briefing", 1400);
  const card = pc3.locator('[data-tour="task-card"]').first();
  const why = card.getByRole("button", { name: /왜 이 고객/ });
  log("챙길 고객(PC) — 판단 이유는 접혀 있다", (await why.getAttribute("aria-expanded")) === "false" && !(await card.innerText()).includes("판단 이유"));
  await why.click();
  await pc3.waitForTimeout(300);
  log("챙길 고객 — 「왜 이 고객?」 을 누르면 판단 이유가 펴진다", (await card.innerText()).includes("판단 이유"));
  const cardH = await pc3.locator('[data-tour="task-card"]').nth(1).evaluate((el) => Math.round(el.getBoundingClientRect().height));
  log("챙길 고객(PC) — 과제 카드 한 장이 160px 이하", cardH <= 160, `${cardH}px`);
  log("챙길 고객 — 「대기」 는 적지 않는다 (목록이 이미 미처리)", !/대기/.test(await pc3.locator('[data-tour="task-card"]').nth(1).innerText()));
  // AX 코치 화면 — 리포트 단추는 제목 옆
  await go(pc3, "/coach", 1400);
  log("AX 코치 — 실증 리포트 단추가 화면 제목 옆에 있다", (await pc3.locator('main [data-tour="coach-sheet"] button').count()) === 1 && (await pc3.locator('[data-tour="coach-sheet"]').evaluate((el) => el.getBoundingClientRect().top)) < 260);
  await pc3.context().close();

  // 폰 — 판단 칸 셋이 한 줄, 과제 카드는 단추 한 줄
  await go(p, "/", 1500);
  const tops = await p.evaluate(() => [...document.querySelectorAll("[data-decision-band] a")].map((a) => Math.round(a.getBoundingClientRect().top)));
  log("오늘(폰) — 판단 칸 셋이 한 줄에 선다", tops.length === 3 && new Set(tops).size === 1, JSON.stringify(tops));
  const phH = await p.evaluate(() => document.documentElement.scrollHeight);
  log("오늘(폰) — 전에는 2,503px, 이제 1,700px 이하", phH <= 1700, `${phH}px`);
  await go(p, "/briefing", 1400);
  const rows = await p.locator('[data-tour="task-card"]').first().evaluate((el) => {
    const bar = el.querySelector(".no-print.flex");
    const tops = [...(bar?.children ?? [])].filter((c) => c.getBoundingClientRect().width > 0).map((c) => Math.round(c.getBoundingClientRect().top));
    return new Set(tops).size;
  });
  log("챙길 고객(폰) — 처리완료 · 보류 · 이유 단추가 한 줄", rows === 1, `${rows}줄`);
  const nameLink = p.locator('[data-tour="task-card"]').first().locator('a[href^="/customers/"]').first();
  log("챙길 고객(폰) — 「고객 상세」 는 이름을 누르면 간다 (이름 옆 ›)", await nameLink.isVisible());
}

/* ── 10. 같은 앱으로 — 고객용 첫 화면 · 대시보드 · 더보기 · 목록 묶음 (D-56) ──
   대표님: 「더보기 → 고객용 화면을 누르면 옛날 모습」, 「내부 화면이 거의 안 바뀌었다」.
   고객 앱(/my)과 같은 뼈대 — 머리 띠 · 걸쳐 올린 판 · 목록 묶음 — 가 실제로 있는지 본다. */
{
  // 고객용 첫 화면 — 머리 띠 + 걸친 바로가기 네 칸, 폰 길이가 줄었다
  await go(p, "/welcome", 1500);
  log("고객용 화면 — 머리 띠가 있다 (/my 홈과 같은 모양)", (await p.locator("[data-welcome-hero]").count()) === 1);
  const quick = await p.locator('#actions nav[aria-label="바로가기"] a').evaluateAll((els) => els.map((a) => a.getAttribute("href")));
  log("고객용 화면 — 바로가기 네 칸 (예약 · 이용권 · 상담 · 내 기록)", JSON.stringify(quick) === JSON.stringify(["/my/booking", "#가격", "/my/request", "/my"]), JSON.stringify(quick));
  const qTops = await p.evaluate(() => [...document.querySelectorAll('#actions nav a')].map((a) => Math.round(a.getBoundingClientRect().top)));
  log("고객용 화면 — 바로가기 네 칸이 폰에서도 한 줄", new Set(qTops).size === 1, JSON.stringify(qTops));
  const heroBottom = await p.evaluate(() => Math.round(document.querySelector("[data-welcome-hero]").getBoundingClientRect().bottom));
  const quickTop = await p.evaluate(() => Math.round(document.querySelector("#actions").getBoundingClientRect().top));
  log("고객용 화면 — 바로가기 판이 머리 띠에 걸쳐 올라온다", quickTop < heroBottom, `띠 끝 ${heroBottom} · 판 ${quickTop}`);
  log("고객용 화면 — 바로가기가 폰 첫 화면 안에 있다", quickTop < 844 - 80, `${quickTop}px`);
  const wH = await p.evaluate(() => document.documentElement.scrollHeight);
  log("고객용 화면(폰) — 전에는 8,186px, 이제 6,000px 이하", wH <= 6000, `${wH}px`);
  log("고객용 화면 — 향후 확장은 점선 상자 하나 안의 목록 줄", (await p.locator("section#future ul.border-dashed > li").count()) === 5);

  // 대시보드 — 머리 띠 + 걸친 판(판단 셋 + 바로가기 넷)
  await go(p, "/", 1500);
  log("대시보드 — 머리 띠에 오늘의 한 문장이 있다", /오늘 먼저 챙길 분이|모두 챙기셨습니다|걸린 분이 없습니다/.test(await p.locator("[data-today-hero]").innerText()));
  const panel = await p.evaluate(() => {
    const band = document.querySelector("[data-decision-band]");
    const qa = document.querySelector("[data-quick-actions]");
    const hero = document.querySelector("[data-today-hero]");
    return {
      same: !!band && !!qa && band.parentElement === qa.parentElement.parentElement,
      overlap: band ? Math.round(band.getBoundingClientRect().top) < Math.round(hero.getBoundingClientRect().bottom) : false,
      n: qa ? qa.querySelectorAll("li").length : 0,
    };
  });
  log("대시보드 — 판단 세 칸과 바로가기 네 칸이 한 판 안에", panel.same && panel.n === 4, `바로가기 ${panel.n}칸`);
  log("대시보드 — 그 판이 머리 띠에 걸쳐 올라온다", panel.overlap);
  await p.locator("[data-quick-actions]").getByRole("button", { name: "방문 기록" }).click();
  await p.waitForTimeout(500);
  log("대시보드 바로가기 — 「방문 기록」 이 고객 고르기 창을 연다 (화면은 그대로)", (await p.locator('[role="dialog"]').count()) >= 1 && new URL(p.url()).pathname === "/");
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  await p.locator("[data-quick-actions]").getByRole("button", { name: "고객 찾기" }).click();
  await p.waitForTimeout(500);
  log("대시보드 바로가기 — 「고객 찾기」 가 찾기 창을 연다", (await p.locator('[role="dialog"]').count()) >= 1);
  await p.keyboard.press("Escape");
  await p.waitForTimeout(300);
  log("대시보드 — 브리핑 미리보기는 흰 목록 줄 (어두운 카드 두 장이 겹치지 않는다)", (await p.locator('[data-tour="dash-briefing"] ul > li').count()) >= 1 && (await p.locator('[data-tour="dash-briefing"].card-hero').count()) === 0);
  const active = await p.evaluate(() => {
    const a = [...document.querySelectorAll("nav.fixed a")].find((x) => x.getAttribute("href") === "/");
    return a ? getComputedStyle(a.querySelector("span")).backgroundColor : "";
  });
  log("하단 탭 — 지금 탭은 아이콘 뒤에 알약 (고객 앱과 같은 모양)", !!active && active !== "rgba(0, 0, 0, 0)", active);

  // 더보기 — 문서 · 영상 다섯은 아이콘 칸 한 줄
  await go(p, "/more", 1300);
  const docTops = await p.evaluate(() =>
    [...document.querySelectorAll('main a[href="/why"], main a[href="/intro"], main a[href="/guide"], main a[href^="/videos/"]')].map((a) => Math.round(a.getBoundingClientRect().top)),
  );
  log("더보기 — 문서 · 영상 다섯이 한 줄의 아이콘 칸", docTops.length === 5 && new Set(docTops).size === 1, JSON.stringify(docTops));

  // 고객 목록 · 방문 기록 — 카드 여러 장이 아니라 한 판 안의 줄
  await go(p, "/customers", 1200);
  const lists = await p.evaluate(() => new Set([...document.querySelectorAll('[data-tour="customer-row"]')].map((a) => a.closest("ul"))).size);
  log("고객 목록 — 줄이 모두 한 판(목록 하나) 안에 있다", lists === 1, `목록 ${lists}개`);
  await go(p, "/visits", 1200);
  const vis = await p.evaluate(() => {
    const days = [...document.querySelectorAll("[data-day-header]")];
    return days.every((h) => h.nextElementSibling?.tagName === "UL") && document.querySelectorAll("[data-visit-row]").length > 0;
  });
  log("방문 기록 — 하루가 한 판, 그 안에 줄", vis);
}

/* ── 11. 형제 화면도 같은 머리 띠 — 챙길 고객 · AX 코치 · 재방문 · 성과 · 고객 상세 (D-57) ──
   대표님: 「조금 더 많이 개선해 줘」. 대시보드에서 옆 탭으로 넘어가면 옛 모양(제목 줄 +
   어두운 카드)이 나오던 것을 같은 띠 하나로 맞췄다. 띠 안에 화면 이름(h1)이 있고,
   띠 바깥에 제목 줄이 또 있지 않은지 본다. */
{
  for (const path of ["/briefing", "/coach", "/retention", "/analytics", "/customers/c-04"]) {
    await go(p, path, 1300);
    const r = await p.evaluate(() => {
      const band = document.querySelector("main [data-staff-band]");
      const h1s = [...document.querySelectorAll("main h1")];
      return {
        band: !!band,
        inBand: h1s.length === 1 && !!band && band.contains(h1s[0]),
        top: band ? Math.round(band.getBoundingClientRect().top) : 9999,
      };
    });
    log(`${path} — 머리 띠가 있고 화면 이름은 띠 안에 하나`, r.band && r.inBand);
    log(`${path} — 띠가 폰 첫 화면 위쪽에 있다`, r.top < 420, `${r.top}px`);
  }
  await go(p, "/briefing", 1300);
  log("챙길 고객 — 거르개는 띠에 걸친 판 안에 (따로 떠 있는 카드가 아니다)", (await p.locator('[data-staff-band] [aria-label="관리 유형으로 거르기"]').count()) === 1);
  log("챙길 고객 — 투어가 짚는 자리(briefing-hero)는 띠", (await p.locator('[data-staff-band] [data-tour="briefing-hero"]').count()) === 1);
  await go(p, "/customers/c-04", 1300);
  const prof = await p.evaluate(() => {
    const band = document.querySelector("[data-staff-band]");
    return {
      name: (document.querySelector("main h1")?.textContent || "").trim(),
      record: !!band?.querySelector('[data-tour="visit-record"]'),
      tiles: band ? [...band.querySelectorAll("ul > li")].length : 0,
    };
  });
  log("고객 상세 — 이름(h1)에는 이름만", prof.name.length >= 2 && !/신규|관리|등록일/.test(prof.name), prof.name);
  log("고객 상세 — 방문 · 상담 기록은 띠 위의 흰 알약", prof.record);
  log("고객 상세 — 나머지 넷은 걸친 판의 아이콘 칸", prof.tiles === 4, `${prof.tiles}칸`);
}

/* ── 12. 안정화 · 문 화면 · 앱 설치 (D-58) ──
   어두운 모드에서는 aqua-50 ~ 200 이 어두운 색으로 바뀐다. 늘 어두운 판(머리 띠 · 알림) 위에
   그 색을 쓰면 글자가 사라진다 — 알림의 「되돌리기」 가 그랬다. 글자가 실제로 밝은지 잰다. */
{
  const lum = (rgb) => {
    const m = (rgb.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
    const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    return m.length === 3 ? 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]) : 0;
  };
  const dk = await (await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" })).newPage();
  dk.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
  await go(dk, "/", 1200);
  await dk.evaluate((k) => { const r = JSON.parse(localStorage.getItem(k) || "{}"); r.settings = { ...(r.settings || {}), theme: "dark" }; localStorage.setItem(k, JSON.stringify(r)); }, KEY);
  await go(dk, "/", 1500);
  const pill = await dk.evaluate(() => {
    const el = [...document.querySelectorAll("[data-today-hero] span")].find((s) => /영업/.test(s.textContent || "") && s.children.length === 0);
    return el ? getComputedStyle(el).color : "";
  });
  log("어두운 모드 — 대시보드 띠의 영업 상태 글자가 밝다 (사라지지 않는다)", !pill || lum(pill) > 0.5, pill || "(영업시간 미설정)");
  await go(dk, "/visits", 1300);
  await dk.locator("main [data-visit-row]").first().getByRole("button", { name: "삭제" }).click();
  await dk.waitForTimeout(400);
  await dk.locator('[role="dialog"]').last().getByRole("button", { name: "삭제" }).click();
  await dk.waitForTimeout(500);
  const undo = dk.getByRole("button", { name: "되돌리기" });
  const undoColor = (await undo.count()) ? await undo.first().evaluate((b) => getComputedStyle(b).color) : "";
  log("어두운 모드 — 알림의 「되돌리기」 글자가 밝다", !!undoColor && lum(undoColor) > 0.5, undoColor);
  if (await undo.count()) await undo.first().click();
  await dk.context().close();

  // 없는 주소 — 영어 한 줄이 아니라 한국어 문 화면 + 갈 곳 셋
  const nf = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await nf.goto(BASE + "/no-such-page-qa", { waitUntil: "networkidle" });
  const nfText = await nf.evaluate(() => document.body.innerText);
  log("없는 주소 — 한국어로 안내한다 (영어 기본 화면이 아니다)", /찾으시는 화면이 없습니다/.test(nfText) && !/could not be found/.test(nfText));
  log("없는 주소 — 갈 곳 셋 (매장 안내 · 내 기록 · 직원 화면)", (await nf.locator('main a[href="/welcome"], main a[href="/my"], main a[href="/"]').count()) === 3);
  // 직원 로그인 문 — 앱과 같은 띠 + 걸친 판
  await nf.goto(BASE + "/login", { waitUntil: "networkidle" });
  await nf.waitForTimeout(500);
  log("로그인 문 — 딥그린 띠와 걸친 판 (옛 흰 카드 한 장이 아니다)", (await nf.locator("[data-door]").count()) === 1 && (await nf.locator("main h1, [data-door] h1").count()) >= 1);
  await nf.context().close();

  // 홈 화면에 앱으로 — 직원 앱 · 고객 앱이 서로 다른 앱 정보를 갖는다
  const mf = async (path) => {
    const r = await fetch(BASE + path);
    const html = await r.text();
    return (html.match(/<link rel="manifest" href="([^"]+)"/) || [])[1] || "";
  };
  const staffMf = await mf("/");
  const myMf = await mf("/my");
  log("앱 설치 — 직원 화면은 직원 앱, 고객 화면은 고객 앱 정보를 단다", staffMf === "/manifest.webmanifest" && myMf === "/my.webmanifest", `${staffMf} · ${myMf}`);
  const okMf = async (path) => {
    const j = await (await fetch(BASE + path)).json();
    return j.display === "standalone" && j.icons?.some((i) => i.sizes === "512x512") && j.icons?.some((i) => i.sizes === "192x192");
  };
  log("앱 설치 — 두 앱 정보 모두 아이콘(192 · 512) · 앱처럼 열기", (await okMf("/manifest.webmanifest")) && (await okMf("/my.webmanifest")));
  const icon = await fetch(BASE + "/icons/icon-512.png");
  log("앱 설치 — 아이콘 그림이 실제로 있다", icon.status === 200 && /image\/png/.test(icon.headers.get("content-type") || ""));
  await go(p, "/more", 1200);
  log("더보기 — 「홈 화면에 앱으로 두기」 줄이 있다", (await p.locator("[data-install-app]").count()) === 1);
  await go(p, "/my/account", 1300);
  log("마이페이지 — 「홈 화면에 앱으로 두기」 줄이 있다", (await p.locator("[data-install-app]").count()) === 1);
  const guide = p.locator('[data-install-app] button[aria-expanded]');
  if (await guide.count()) {
    await guide.click();
    await p.waitForTimeout(300);
    log("설치 신호가 없는 기기 — 단추 대신 방법을 펴서 보여 준다", /홈 화면에 추가|앱 설치/.test(await p.locator("[data-install-app]").innerText()));
  }
}

/* ── 13. 앱처럼 움직인다 (D-59) ──
   창은 아래에서 올라오고, 손잡이 · 제목 줄을 아래로 쓸면 닫힌다(손가락일 때만).
   적다 만 것이 있으면 끌어서 닫아도 먼저 묻는다. 지금 있는 탭을 다시 누르면 맨 위로.
   손짓은 CDP 의 진짜 터치로 낸다 — 합성 이벤트로는 브라우저가 실제로 하는 일을 못 본다. */
{
  const tctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const t = await tctx.newPage();
  t.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
  const cdp = await tctx.newCDPSession(t);
  const dlgs = () => t.locator('[role="dialog"]').count();
  /* 창의 끄는 자리(손잡이 · 제목 줄)에서 아래로 dy 만큼 쓸어내린다 */
  const swipe = async (dy, from = '[style*="touch-action"]') => {
    const at = await t.locator('[role="dialog"]').last().evaluate((d, sel) => {
      const r = d.querySelector(sel).getBoundingClientRect();
      return { x: r.left + 40, y: r.top + 12 };
    }, from);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: at.x, y: at.y }] });
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: at.x, y: at.y + (dy * i) / steps }] });
      await t.waitForTimeout(40);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await t.waitForTimeout(600);
  };

  // 기록할 고객 고르기 — 두 분을 오늘 예정으로 두고 연다
  await go(t, "/", 1200);
  await t.evaluate((k) => {
    const r = JSON.parse(localStorage.getItem(k) || "{}");
    const today = new Date().toLocaleDateString("sv-SE");
    (r.customers || []).slice(0, 2).forEach((c) => { c.nextManageDate = today; });
    localStorage.setItem(k, JSON.stringify(r));
  }, KEY);
  await go(t, "/", 1500);
  await t.getByRole("button", { name: "방문 기록하기" }).click();
  await t.waitForTimeout(60);
  const anim = await t.locator('[role="dialog"]').last().evaluate((d) => getComputedStyle(d).animationName);
  log("시트 — 폰에서 아래에서 올라온다 (툭 뜨지 않는다)", anim === "sheet-in", anim);
  await t.waitForTimeout(500);
  const rec = t.locator('[role="dialog"]').last();
  log("시트 — 맨 위에 손잡이가 보인다", await rec.locator("[data-sheet-grabber]").isVisible());
  const xb = await rec.getByRole("button", { name: "닫기" }).boundingBox();
  log("시트 — 닫기 단추 44px 이상", !!xb && xb.width >= 44 && xb.height >= 44, xb ? `${Math.round(xb.width)}px` : "");
  const groups = await rec.locator("[data-sheet-group]").allInnerTexts();
  log("기록 고르기 — 「오늘 예정 · N명」 묶음 머리 + 「그 밖의 분」", /^오늘 예정 · 2명$/.test(groups[0] || "") && groups[1] === "그 밖의 분", groups.join(" / "));
  await rec.locator("input").first().fill("가");
  await t.waitForTimeout(300);
  log("기록 고르기 — 찾는 중에는 묶지 않는다 (찾는 이름이 맨 위)", (await rec.locator("[data-sheet-group]").count()) === 0);
  await rec.locator("input").first().fill("");
  await rec.locator("input").first().blur();
  await swipe(30);
  log("시트 — 조금만 끌면 닫히지 않고 제자리로 돌아온다", (await dlgs()) === 1);
  await swipe(200, "ul");
  log("시트 — 목록을 끌면 스크롤이지 닫힘이 아니다", (await dlgs()) === 1);
  await swipe(200);
  log("시트 — 손잡이 · 제목 줄을 아래로 쓸면 닫힌다", (await dlgs()) === 0);

  // 공용 창(Modal) — 처음 오신 분 등록
  const openNewCustomer = async () => {
    await t.locator("[data-quick-actions]").getByRole("button", { name: "처음 오신 분" }).click();
    await t.waitForTimeout(700);
  };
  await openNewCustomer();
  log("공용 창 — 손잡이 · 44px 닫기", (await t.locator('[role="dialog"]').last().locator("[data-sheet-grabber]").isVisible()) && ((await t.locator('[role="dialog"]').last().getByRole("button", { name: "닫기" }).boundingBox())?.height ?? 0) >= 44);
  /* 저장 단추 줄은 창 맨 아래에 딱 붙는다 — 전에는 본문 아래 여백(약 18px)만큼 떠서
     그 틈으로 뒤의 입력칸이 비쳐 보였다 */
  const footGap = () => t.locator('[role="dialog"]').last().evaluate((d) => {
    const sc = d.querySelector(".overflow-y-auto");
    const f = [...d.querySelectorAll("div")].find((x) => getComputedStyle(x).position === "sticky");
    return f ? Math.round(sc.getBoundingClientRect().bottom - f.getBoundingClientRect().bottom) : -1;
  });
  const gapTop = await footGap();
  await t.locator('[role="dialog"]').last().evaluate((d) => { const sc = d.querySelector(".overflow-y-auto"); sc.scrollTop = sc.scrollHeight; });
  await t.waitForTimeout(300);
  const gapEnd = await footGap();
  log("공용 창 — 저장 단추 줄이 창 맨 아래에 붙는다 (뒤의 입력칸이 비치지 않는다)", gapTop >= 0 && gapTop <= 1 && gapEnd >= 0 && gapEnd <= 1, `처음 ${gapTop}px · 끝 ${gapEnd}px`);
  await swipe(200);
  log("공용 창 — 손대지 않았으면 끌어내리면 닫힌다", (await dlgs()) === 0);
  await openNewCustomer();
  await t.locator('[role="dialog"]').last().locator("input").first().fill("적다만이름");
  await t.waitForTimeout(300);
  await swipe(200);
  log("공용 창 — 적다 만 것이 있으면 끌어내려도 먼저 묻는다", /적으신 내용이 사라집니다/.test(await t.evaluate(() => document.body.innerText)) && (await dlgs()) > 0);
  await t.getByRole("button", { name: "그냥 닫기" }).click();
  await t.waitForTimeout(600);

  // 마우스로는 끌리지 않는다 (PC 는 ✕ · ESC)
  await openNewCustomer();
  const hb = await t.locator('[role="dialog"]').last().locator('[style*="touch-action"]').boundingBox();
  await t.mouse.move(hb.x + 40, hb.y + 12);
  await t.mouse.down();
  await t.mouse.move(hb.x + 40, hb.y + 260, { steps: 8 });
  await t.mouse.up();
  await t.waitForTimeout(500);
  log("시트 — 마우스로 끌어서는 닫히지 않는다 (손가락만)", (await dlgs()) === 1);
  await t.keyboard.press("Escape");
  await t.waitForTimeout(500);

  // 화면 전환 — 투명도만 (위치를 움직이면 아래 고정 단추가 튄다)
  await t.locator('nav a[href="/customers"]').last().click();
  await t.waitForTimeout(60);
  const pe = await t.evaluate(() => {
    const el = document.querySelector("main .page-enter");
    return el ? { a: getComputedStyle(el).animationName, tf: getComputedStyle(el).transform } : null;
  });
  log("화면 전환 — 새 화면이 살짝 떠오른다 (투명도만, 위치는 그대로)", !!pe && pe.a === "fade-in" && pe.tf === "none", JSON.stringify(pe));
  await t.waitForTimeout(900);

  // 지금 있는 탭을 다시 누르면 맨 위로 — 직원 · 고객 앱 둘 다
  await t.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await t.waitForTimeout(300);
  const y0 = await t.evaluate(() => scrollY);
  await t.locator('nav a[href="/customers"]').last().click();
  await t.waitForTimeout(1000);
  log("하단 탭 — 지금 화면의 탭을 다시 누르면 맨 위로", y0 > 100 && (await t.evaluate(() => scrollY)) === 0 && new URL(t.url()).pathname === "/customers", `${Math.round(y0)} → ${await t.evaluate(() => scrollY)}`);
  await go(t, "/my", 1500);
  await t.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await t.waitForTimeout(300);
  const m0 = await t.evaluate(() => scrollY);
  await t.locator('nav[aria-label="주요 메뉴"] a[href="/my"]').click();
  await t.waitForTimeout(1000);
  log("고객 앱 하단 탭 — 다시 누르면 맨 위로", m0 > 100 && (await t.evaluate(() => scrollY)) === 0, `${Math.round(m0)} → ${await t.evaluate(() => scrollY)}`);

  // 누르는 동안 살짝 들어간다
  const pill = t.locator("main .press").first();
  const pb = await pill.boundingBox();
  await t.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2);
  await t.mouse.down();
  await t.waitForTimeout(250);
  const pressed = await pill.evaluate((el) => getComputedStyle(el).transform);
  await t.mouse.move(2, 2);
  await t.mouse.up();
  log("누르는 단추 — 누르는 동안 살짝 들어간다", /^matrix\(0\.9[0-9]+/.test(pressed), pressed);
  await tctx.close();

  // 움직임 줄이기 설정 — 올라오는 움직임을 끈다
  const rm = await (await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" })).newPage();
  rm.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
  await go(rm, "/", 1200);
  await rm.getByRole("button", { name: "방문 기록하기" }).click();
  await rm.waitForTimeout(100);
  const dur = await rm.locator('[role="dialog"]').last().evaluate((d) => parseFloat(getComputedStyle(d).animationDuration));
  log("움직임 줄이기 설정 — 시트가 움직이지 않고 바로 뜬다", dur < 0.01, `${dur}s`);
  await rm.context().close();
}

/* ── 14. 자주 가는 길을 짧게 · 같은 앱으로 (D-60) ──
   폰 머리글은 상호 줄만 붙고(띠가 덮지 않는다), 머리 띠가 위로 사라지면 그 화면 이름이 머리글에.
   찾기 창은 비어 있지 않다(최근 본 고객 · 오늘 챙길 분). 고객 화면에서 [기록] 은 그분이 맨 위.
   목록 · 설정 화면도 같은 띠, 빈 값은 말로, 고객 앱 날짜는 큰 달력 시트. */
{
  const ph = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
  ph.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
  const scrollTo = async (y) => { await ph.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), y); await ph.waitForTimeout(500); };

  await go(ph, "/customers/c-04", 1400);
  const name = ((await ph.locator("main h1").first().innerText()) || "").trim();
  const headerH = await ph.locator("[data-mobile-header]").evaluate((h) => h.getBoundingClientRect().height);
  log("폰 머리글 — 붙어 있는 것은 상호 줄 하나 (날짜 · 시각 줄은 같이 올라간다)", headerH <= 80, `${Math.round(headerH)}px`);
  await scrollTo(700);
  const hit = await ph.evaluate(() => {
    const b = document.querySelector('[aria-label="고객 찾기 열기"]');
    const r = b.getBoundingClientRect();
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!at && b.contains(at);
  });
  log("내려가도 머리글의 찾기 단추를 누를 수 있다 (백업 띠가 덮지 않는다)", hit);
  const remind = await ph.evaluate(() => { const r = document.querySelector("[data-backup-reminder]"); return r ? Math.round(r.getBoundingClientRect().bottom) : null; });
  log("백업 띠 — 폰에서는 내려가면 같이 올라간다", remind === null || remind <= 0, remind === null ? "띠 없음" : `${remind}px`);
  const ttl = ((await ph.locator("[data-header-title]").innerText().catch(() => "")) || "").replace(/\s+/g, "");
  log("머리 띠가 위로 사라지면 머리글에 고객 이름", !!name && ttl.endsWith(name.replace(/\s+/g, "")), `${name} → ${ttl}`);
  await ph.locator("[data-header-title]").click();
  await ph.waitForTimeout(1000);
  log("머리글의 이름을 누르면 맨 위로 · 상호가 돌아온다", (await ph.evaluate(() => scrollY)) === 0 && (await ph.locator("[data-header-title]").count()) === 0);

  await ph.getByRole("button", { name: "방문 기록하기" }).click();
  await ph.waitForTimeout(700);
  const sh = ph.locator('[role="dialog"]').last();
  const g = await sh.locator("[data-sheet-group]").allInnerTexts();
  /* 줄 글자는 「얼굴 글자 · 이름 · 표 …」 순 — 이름이 들어 있는지만 본다 */
  const firstRow = ((await sh.locator("ul li button").first().innerText()) || "").replace(/\s+/g, " ");
  log("고객 화면에서 [기록] — 「지금 보고 있는 분」 이 맨 위", g[0] === "지금 보고 있는 분" && firstRow.includes(name), `${g.join(" / ")} · ${firstRow.slice(0, 20)}`);
  await ph.keyboard.press("Escape");
  await ph.waitForTimeout(400);

  log("고객 상세 — 빈 값을 「-」 로 두지 않는다", !(await ph.locator(".stat-cell p").allInnerTexts()).some((t) => t.trim() === "-"));

  await go(ph, "/", 1200);
  await ph.getByRole("button", { name: "고객 찾기 열기" }).click();
  await ph.waitForTimeout(600);
  const pg = await ph.locator("[data-palette-group]").allInnerTexts();
  const recentFirst = ((await ph.locator('[role="dialog"] li').first().innerText()) || "").replace(/\s+/g, " ");
  log("찾기 — 빈 창에 「최근 본 고객」 이 먼저 (방금 본 분이 맨 위)", pg[0] === "최근 본 고객" && recentFirst.includes(name), `${pg.join(" / ")}`);
  log("찾기 — 「오늘 챙길 분」 도 빈 창에", pg.includes("오늘 챙길 분"));
  const sec2 = await ph.locator('[role="dialog"] li').first().getByRole("button", { name: "방문 기록" }).boundingBox();
  log("찾기 — 줄 오른쪽 [방문 기록] 이 손끝 크기", !!sec2 && sec2.height >= 44, sec2 ? `${Math.round(sec2.height)}px` : "");
  await ph.keyboard.press("Escape");

  for (const path of ["/customers", "/visits", "/settings", "/service"]) {
    await go(ph, path, 1100);
    log(`${path} — 다른 화면과 같은 딥그린 띠 (제목은 띠 안에)`, (await ph.locator("[data-page-band] h1").count()) === 1 && (await ph.locator("main h1").count()) === 1);
  }
  await go(ph, "/visits", 1200);
  log("방문 기록 — [방문 기록] · [마감 정산] 은 띠 위 알약", (await ph.locator("[data-page-band]").getByRole("button", { name: "방문 기록" }).count()) === 1 && (await ph.locator("[data-page-band]").getByRole("button", { name: "마감 정산" }).count()) === 1);
  const hs = (await ph.evaluate(() => [...document.querySelectorAll("main [data-visit-row]")].map((r) => r.getBoundingClientRect().height))).sort((a, b) => a - b);
  const med = hs.length ? hs[Math.floor(hs.length / 2)] : 0;
  log("방문 기록 줄 — [수정] · [삭제] 가 한 줄을 따로 차지하지 않는다 (가운데 높이 80px 이하, 전에는 약 100px)", med > 0 && med <= 80, `${Math.round(med)}px`);

  await go(ph, "/settings", 1300);
  const grp = await ph.evaluate(() => {
    const g = document.querySelector("[data-settings-group]");
    if (!g) return null;
    const cs = getComputedStyle(g);
    return { radius: parseFloat(cs.borderTopLeftRadius), gap: cs.rowGap, icons: g.querySelectorAll("button[aria-expanded] > span[aria-hidden] svg").length };
  });
  log("설정 — 폰에서는 칸 열 장이 한 묶음 목록 (아이콘 칸 + 이름)", !!grp && grp.radius >= 16 && (grp.gap === "0px" || grp.gap === "normal") && grp.icons >= 9, JSON.stringify(grp));

  // 고객 앱 — 날짜는 큰 달력 시트
  await go(ph, "/my/request", 1300);
  log("방문 요청 — 브라우저 날짜 칸(mm/dd/yyyy)이 없다", (await ph.locator('input[type="date"]').count()) === 0);
  await ph.getByRole("button", { name: /달력/ }).click();
  await ph.waitForTimeout(700);
  log("방문 요청 — 「달력」 을 누르면 아래에서 큰 달력이 올라온다", await ph.locator("[data-date-sheet]").isVisible());
  const cellH = await ph.locator("[data-date-sheet] button[aria-pressed]").first().boundingBox();
  log("달력 칸 — 손끝 크기 (44px)", !!cellH && cellH.height >= 44, cellH ? `${Math.round(cellH.height)}px` : "");
  const today = await ph.evaluate(() => new Date().toLocaleDateString("sv-SE"));
  const pastDisabled = await ph.evaluate((t) => [...document.querySelectorAll("[data-date-sheet] button[aria-pressed]")].filter((b) => b.disabled).length, today);
  log("달력 — 지난 날은 고를 수 없다", Number(today.slice(8, 10)) === 1 || pastDisabled === Number(today.slice(8, 10)) - 1, `잠김 ${pastDisabled}칸`);
  await ph.locator("[data-date-sheet] button[aria-pressed]:not([disabled])").last().click();
  await ph.waitForTimeout(600);
  const pickedVal = await ph.locator("[data-picked-date]").getAttribute("data-picked-date");
  log("달력에서 고르면 시트가 닫히고 고른 날이 한 줄로 보인다", (await ph.locator("[data-date-sheet]").count()) === 0 && !!pickedVal && /\d+월 \d+일/.test(await ph.locator("[data-picked-date]").innerText()), pickedVal || "");

  await go(ph, "/my/wellness", 1300);
  const pe = ph.locator("[data-profile-empty]");
  if (await pe.count()) {
    log("나의 웰니스 — 빈 프로필은 「—」 다섯 줄 대신 안내 하나 + [지금 적기]", (await pe.getByRole("button", { name: "지금 적기" }).count()) === 1 && (await ph.getByRole("button", { name: "작성" }).count()) === 0);
  }
  await go(ph, "/my/visits", 1300);
  await scrollTo(500);
  log("고객 앱 — 내려가면 머리글에 그 화면 이름", /이용기록/.test(await ph.locator("[data-header-title]").innerText().catch(() => "")));

  await go(ph, "/my", 1300);
  const fs = await ph.evaluate(() => {
    const b = [...document.querySelectorAll("button[aria-label^='1점']")][0];
    const s = b?.querySelectorAll("span")[1];
    return s ? parseFloat(getComputedStyle(s).fontSize) : null;
  });
  if (fs !== null) log("이번 이용은 어떠셨나요 — 점수 뜻풀이 13px 이상", fs >= 13, `${fs}px`);
  await ph.context().close();
}

/* ── 15. 입력이 빠르게 (D-61) ──
   몇 개 중 하나는 누르는 칩(라디오 묶음), 금액은 쉼표 · 한글 읽기 · 가격표 칩,
   검색칸에는 ✕, 폰 자판이 올라오면 창이 그 위에 선다, 인터넷이 끊기면 한 줄. */
{
  const ctx15 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const q = await ctx15.newPage();
  q.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
  await go(q, "/customers/c-04", 1300);
  await q.getByRole("button", { name: "방문 · 상담 기록" }).first().click();
  await q.waitForTimeout(900);
  const vf = q.locator('[role="dialog"]').last();
  const groups = await vf.locator('[role="radiogroup"]').evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  log("방문 기록 — 프로그램 · 이용권 · 담당이 누르는 칩 (폰 고르기 칸이 아니다)", ["이용 프로그램", "이용권 사용", "담당 직원"].every((g) => groups.includes(g)) && (await vf.locator("select").count()) === 0, groups.join(" / "));
  const chipH = await vf.locator('[data-field="staff"] [role="radio"]').first().boundingBox();
  log("고르기 칩 — 손끝 크기 (44px)", !!chipH && chipH.height >= 44, chipH ? `${Math.round(chipH.height)}px` : "");
  log("고르기 칩 — 하나만 골라져 있다 (라디오)", (await vf.locator('[data-field="staff"] [aria-checked="true"]').count()) === 1);
  const before = await vf.locator('[data-field="staff"] [aria-checked="true"]').innerText();
  await vf.locator('[data-field="staff"] [aria-checked="true"]').focus();
  await q.keyboard.press("ArrowRight");
  await q.waitForTimeout(150);
  const after = await vf.locator('[data-field="staff"] [aria-checked="true"]').innerText();
  log("고르기 칩 — 키보드 ← → 로 옮겨 고른다", before !== after, `${before} → ${after}`);

  const money = vf.getByRole("textbox", { name: /결제 금액/ });
  await money.fill("450000");
  await q.waitForTimeout(150);
  log("금액 칸 — 치는 대로 쉼표 (450,000)", (await money.inputValue()) === "450,000", await money.inputValue());
  log("금액 칸 — 한글로 읽어 준다 (45만 원)", (await vf.locator("[data-money-read]").innerText()) === "45만 원");
  const preset = vf.locator("[data-money-input] button[aria-pressed]").first();
  if (await preset.count()) {
    const label = (await preset.innerText()).replace(/\s+/g, " ");
    await preset.click();
    await q.waitForTimeout(150);
    const v = await money.inputValue();
    log("금액 칸 — 매장 가격표의 1회 가격이 칩으로 · 누르면 그 값", !!v && label.includes(v), `${label} → ${v}`);
  }
  // 폰 자판 — 보이는 높이가 줄면 창이 그 위로
  await q.evaluate(() => { const r = document.documentElement.style; r.setProperty("--kb", "300px"); r.setProperty("--vvh", "544px"); });
  await q.waitForTimeout(400);
  const rect = await vf.evaluate((d) => { const r = d.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
  log("폰 자판이 올라오면 창이 자판 위에 선다 (아래가 깔리지 않는다)", rect.bottom <= 844 - 300 + 1 && rect.top >= 0, `${Math.round(rect.top)}~${Math.round(rect.bottom)}px`);
  await q.evaluate(() => { const r = document.documentElement.style; r.setProperty("--kb", "0px"); r.setProperty("--vvh", "844px"); });
  log("보이는 높이를 문서에 적어 둔다 (--vvh)", await q.evaluate(() => !!document.documentElement.style.getPropertyValue("--vvh")));
  await q.keyboard.press("Escape");
  await q.waitForTimeout(300);
  if (await q.getByRole("button", { name: "그냥 닫기" }).count()) await q.getByRole("button", { name: "그냥 닫기" }).click();
  await q.waitForTimeout(300);

  // 고객 등록 — 담당도 칩
  await go(q, "/", 1100);
  await q.locator("[data-quick-actions]").getByRole("button", { name: "처음 오신 분" }).click();
  await q.waitForTimeout(700);
  log("고객 등록 — 담당 직원도 누르는 칩", (await q.locator('[role="dialog"]').last().locator('[role="radiogroup"][aria-label="담당 직원"]').count()) === 1);
  await q.keyboard.press("Escape");
  await q.waitForTimeout(300);

  // 검색칸 ✕
  for (const [path, name] of [["/customers", "고객 검색"], ["/visits", "고객명으로 기록 찾기"]]) {
    await go(q, path, 1100);
    const box = q.getByRole("textbox", { name });
    log(`${path} — 비어 있을 때는 ✕ 가 없다`, (await q.locator("main [data-search-clear]").count()) === 0);
    await box.fill("김");
    await q.waitForTimeout(200);
    const x = q.locator("main [data-search-clear]");
    const xb = await x.boundingBox();
    await x.click();
    await q.waitForTimeout(200);
    log(`${path} — 검색칸 ✕ (44px) 를 누르면 비우고 그 칸에서 다시 친다`, !!xb && xb.height >= 44 && (await box.inputValue()) === "" && (await box.evaluate((e) => e === document.activeElement)));
  }
  await q.getByRole("button", { name: "고객 찾기 열기" }).click();
  await q.waitForTimeout(500);
  await q.getByRole("textbox", { name: "빠른 실행 검색" }).fill("설정");
  await q.locator('[role="dialog"] [data-search-clear]').click();
  await q.waitForTimeout(200);
  log("찾기 창 — ✕ 로 비우면 다시 최근 본 고객 · 오늘 챙길 분", (await q.getByRole("textbox", { name: "빠른 실행 검색" }).inputValue()) === "" && (await q.locator("[data-palette-group]").count()) >= 2);
  await q.keyboard.press("Escape");

  // 인터넷 끊김
  await ctx15.setOffline(true);
  await q.waitForTimeout(400);
  const off = q.locator("[data-offline]");
  log("인터넷이 끊기면 직원 화면 맨 위에 한 줄", (await off.count()) === 1 && /이 기기에 그대로 저장/.test(await off.innerText()));
  await ctx15.setOffline(false);
  await q.waitForTimeout(400);
  log("다시 이어지면 그 줄이 사라진다", (await q.locator("[data-offline]").count()) === 0);
  await go(q, "/my", 1300);
  await ctx15.setOffline(true);
  await q.waitForTimeout(400);
  log("고객 앱 — 끊기면 「마지막으로 불러온 것」 이라고만 (지어 약속하지 않는다)", /마지막으로 불러온 것/.test(await q.locator("[data-offline]").innerText().catch(() => "")));
  await ctx15.setOffline(false);
  await ctx15.close();
}

/* ── 16. 한눈에 (D-62) ──
   종을 누르면 알림 창(지금 손댈 일을 한 줄씩), 첫 화면의 예정 일정(이번 주 날짜 줄 + 그날 시각 순),
   PC 고객 목록은 표처럼 칸, 줄 끝에 「·」 만 남지 않는다. */
{
  const c16 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const r = await c16.newPage();
  r.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
  // 일정 심기 — 오늘 2분(시각 다름) · 내일 1분 · 지난 예정 1분
  await go(r, "/", 1200);
  const seeded = await r.evaluate((k) => {
    const raw = JSON.parse(localStorage.getItem(k) || "{}");
    const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toLocaleDateString("sv-SE"); };
    const cs = raw.customers || [];
    const plan = [[0, "15:00"], [0, "10:30"], [1, undefined], [-3, undefined]];
    plan.forEach(([n, t], i) => { if (cs[i]) { cs[i].nextManageDate = d(n); cs[i].nextManageTime = t; } });
    localStorage.setItem(k, JSON.stringify(raw));
    return cs.slice(0, 4).map((c) => c.name);
  }, KEY);
  await go(r, "/", 1500);
  const sch = r.locator("[data-schedule]");
  log("첫 화면 — 예정 일정 카드 (잡아 둔 분이 있을 때)", (await sch.count()) === 1);
  const rowsToday = await sch.locator("[data-schedule-row]").allInnerTexts();
  log("예정 일정 — 오늘이 먼저 골라져 있고 시각 순 (오전 10:30 → 오후 3:00)", rowsToday.length === 2 && /오전 10:30/.test(rowsToday[0]) && /오후 3:00/.test(rowsToday[1]), rowsToday.map((t) => t.replace(/\s+/g, " ")).join(" / "));
  const todayChip = sch.locator('[data-schedule-day]:not([data-schedule-day="overdue"])').first();
  log("예정 일정 — 날짜 칩에 그날 몇 분 (오늘 2)", /2명/.test((await todayChip.getAttribute("aria-label")) || ""));
  log("예정 일정 — 지난 예정(아직 안 오신 분) 칩", (await sch.locator('[data-schedule-day="overdue"]').count()) === 1);
  await sch.locator('[data-schedule-day]:not([data-schedule-day="overdue"])').nth(1).click();
  await r.waitForTimeout(250);
  const rowsTomorrow = await sch.locator("[data-schedule-row]").allInnerTexts();
  log("예정 일정 — 내일을 누르면 내일 분 (시각 없으면 「시간 미정」)", rowsTomorrow.length === 1 && /시간 미정/.test(rowsTomorrow[0]));
  await sch.locator("[data-schedule-row]").first().getByRole("button", { name: /방문 기록/ }).click();
  await r.waitForTimeout(800);
  const dlgTitle = await r.locator('[role="dialog"]').last().getAttribute("aria-label");
  log("예정 일정 — [기록] 은 고르기를 건너뛰고 그분의 기록 창을 바로", !!dlgTitle && dlgTitle.includes(seeded[2]), dlgTitle || "");
  await r.keyboard.press("Escape");
  await r.waitForTimeout(300);
  if (await r.getByRole("button", { name: "그냥 닫기" }).count()) await r.getByRole("button", { name: "그냥 닫기" }).click();

  // 종 → 알림 창
  await r.locator("header [data-inbox-bell]").click();
  await r.waitForTimeout(700);
  const inbox = r.locator("[data-inbox-sheet]");
  const keys = await inbox.locator("[data-inbox-row]").evaluateAll((els) => els.map((e) => e.getAttribute("data-inbox-row")));
  log("종을 누르면 알림 창 (화면을 옮기지 않는다)", (await inbox.count()) === 1 && new URL(r.url()).pathname === "/");
  log("알림 창 — 오늘 챙길 분 · 오늘 오실 분이 한 줄씩", keys.includes("tasks") && keys.includes("schedule"), keys.join(" / "));
  log("알림 창 — 오늘 오실 분 줄에 지난 예정도 함께", /지난 예정 1명/.test(await inbox.locator('[data-inbox-row="schedule"]').innerText()));
  const rowH = await inbox.locator("[data-inbox-row]").first().boundingBox();
  log("알림 창 — 줄은 손끝 크기 (44px 이상)", !!rowH && rowH.height >= 44);
  await inbox.locator('[data-inbox-row="tasks"]').click();
  await r.waitForTimeout(1200);
  log("알림 창 — 「오늘 챙길 분」 을 누르면 실행 브리핑으로", new URL(r.url()).pathname === "/briefing");
  await r.locator("header [data-inbox-bell]").click();
  await r.waitForTimeout(700);
  await r.locator('[data-inbox-row="schedule"]').click();
  await r.waitForTimeout(1500);
  const schTop = await r.evaluate(() => document.getElementById("schedule")?.getBoundingClientRect().top ?? null);
  log("알림 창 — 「오늘 오실 분」 을 누르면 첫 화면의 예정 일정으로 (머리글에 가리지 않게)", schTop !== null && schTop >= 60 && schTop < 400, `${schTop}px`);
  await c16.close();

  // PC — 종 · 표처럼 세운 고객 목록
  const pcx = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  pcx.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
  await go(pcx, "/customers", 1400);
  log("PC — 사이드바에도 종 (알림 창)", (await pcx.locator("aside [data-inbox-bell]").count()) === 1);
  const head = await pcx.locator("[data-list-head]").innerText().catch(() => "");
  log("PC 고객 목록 — 표 머리 (고객 · 방문 · 연락처 · 이용권 · 다음 관리일)", ["고객", "방문", "연락처", "이용권", "다음 관리일"].every((w) => head.includes(w)), head.replace(/\s+/g, " "));
  const aligned = await pcx.evaluate(() => {
    const h = document.querySelector('[data-list-head] span:nth-child(4)')?.getBoundingClientRect().left;
    const c = document.querySelector('[data-tour="customer-row"] [data-col="phone"]')?.getBoundingClientRect().left;
    return h !== undefined && c !== undefined ? Math.abs(h - c) : null;
  });
  log("PC 고객 목록 — 칸이 머리와 줄을 맞춘다", aligned !== null && aligned <= 1, `${aligned}px`);
  const dangling = await pcx.evaluate(() => [...document.querySelectorAll('[data-tour="customer-row"] p')].some((p) => /·\s*$/.test(p.textContent || "")));
  log("고객 목록 — 줄 끝에 「·」 만 남지 않는다 (번호가 없을 때)", !dangling);
  // 칸 너비가 rem 이라 글자 「크게」 에서는 오른쪽 네 칸이 커져 고객 칸이 60px 남짓(1440)·0px(1280)로
  // 줄고 이름이 한 글자씩 접혔다. 고객 칸은 11rem 아래로 줄지 않고, 머리와 줄은 여전히 맞아야 한다.
  const scale0 = await pcx.evaluate(() => document.documentElement.dataset.fontScale ?? "default");
  for (const scale of ["default", "large"]) {
    for (const W of [1280, 1440]) {
      await pcx.setViewportSize({ width: W, height: 900 });
      await pcx.evaluate((s) => (document.documentElement.dataset.fontScale = s), scale);
      await pcx.waitForTimeout(250);
      const g = await pcx.evaluate(() => {
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const rows = [...document.querySelectorAll('[data-tour="customer-row"]')];
        const nameW = Math.min(...rows.map((a) => a.children[1].getBoundingClientRect().width));
        const hx = [...document.querySelectorAll("[data-list-head] > span")].map((e) => e.getBoundingClientRect().left);
        const off = Math.max(
          ...rows.flatMap((a) => ["visit", "phone", "pass", "next"].map((k, i) => Math.abs((a.querySelector(`[data-col="${k}"]`)?.getBoundingClientRect().left ?? 1e9) - hx[i + 2]))),
        );
        return { rem, nameW: Math.round(nameW), min: Math.round(rem * 11), off: Math.round(off) };
      });
      log(
        `PC 고객 목록 — 글자 「${scale === "large" ? "크게" : "기본"}」 ${W}px: 고객 칸이 11rem 아래로 줄지 않고 칸이 머리와 맞는다`,
        g.nameW >= g.min - 1 && g.off <= 1,
        `고객 칸 ${g.nameW}px (11rem=${g.min}px) · 어긋남 ${g.off}px`,
      );
    }
  }
  await pcx.evaluate((s) => (document.documentElement.dataset.fontScale = s), scale0);
  await pcx.setViewportSize({ width: 1440, height: 900 });
  await pcx.locator("aside [data-inbox-bell]").click();
  await pcx.waitForTimeout(600);
  log("PC — 종을 누르면 같은 알림 창", (await pcx.locator("[data-inbox-sheet]").count()) === 1);
  await pcx.context().close();
}

/* ── 17. 고객 앱 · 다듬기 (D-63) ──
   고객이 이 폰에서 고르는 글자 크기, 다음 방문 카드의 시각, 사이드바 스위치 한 줄, 되돌리기 손끝 크기. */
{
  const c17 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const m = await c17.newPage();
  m.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
  await go(m, "/my/account", 1400);
  const fontRow = m.locator("[data-my-font]");
  log("마이페이지 — 「글자 크기」 (이 폰에서만)", (await fontRow.count()) === 1);
  const h1Before = await m.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  await fontRow.getByRole("radio", { name: "크게" }).click();
  await m.waitForTimeout(300);
  const h1After = await m.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  log("글자 크기 — 「크게」 를 누르면 화면 글자가 커진다", h1After > h1Before, `${h1Before} → ${h1After}px`);
  await go(m, "/my", 1300);
  log("글자 크기 — 다른 화면 · 다시 열어도 그대로 (이 폰에 저장)", (await m.evaluate(() => document.documentElement.dataset.fontScale)) === "large");
  const over = await m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  log("글자 크기 「크게」 — 화면이 옆으로 새지 않는다", over <= 1, `${over}px`);
  await go(m, "/my/account", 1200);
  await m.locator("[data-my-font]").getByRole("radio", { name: "기본" }).click();
  await m.waitForTimeout(200);
  log("글자 크기 — 직원 화면 설정과 따로 (고객 폰 값만 바뀐다)", await m.evaluate(() => localStorage.getItem("jt-my-font") === "default"));

  await go(m, "/my", 1300);
  const nt = await m.locator("[data-next-visit] [data-next-time]").innerText().catch(() => "");
  log("다음 방문 카드 — 매장이 잡은 시각까지 (날짜만이 아니다)", /^(오전|오후) \d+:\d{2}$/.test(nt), nt);
  log("고객 앱 — 「—」 대신 말로 (연락처 없음 등)", !(await m.locator("main").innerText()).includes("—"));
  await c17.close();

  const pcy = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await go(pcy, "/", 1300);
  const sw = await pcy.evaluate(() => [...document.querySelectorAll("aside a")].filter((a) => /MY WELLNESS/.test(a.textContent || "")).map((a) => Math.round(a.getBoundingClientRect().height))[0] ?? null);
  log("PC 사이드바 — 「MY WELLNESS」 가 두 줄로 접히지 않는다", sw !== null && sw <= 44, `${sw}px`);
  await pcy.context().close();

  // 되돌리기 — 손끝 크기
  const ud = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await go(ud, "/visits", 1300);
  await ud.locator("main [data-visit-row]").first().getByRole("button", { name: "삭제" }).click();
  await ud.waitForTimeout(400);
  await ud.locator('[role="dialog"]').last().getByRole("button", { name: "삭제" }).click();
  await ud.waitForTimeout(500);
  const ub = await ud.locator("[data-toast-action]").boundingBox();
  log("지운 뒤 「되돌리기」 — 손끝 크기 (44px)", !!ub && ub.height >= 44, ub ? `${Math.round(ub.height)}px` : "");
  await ud.context().close();
}

/* ── 18. 이어서 · 곧장 (D-64) ──
   목록에서 고객을 열었다 돌아오면 찾던 자리 그대로, 폰이 화면을 버려도 적다 만 기록은 이어서,
   홈 화면 아이콘을 꾹 누르면 바로가기. */
{
  const c18 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const w = await c18.newPage();
  w.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));

  // 바로가기 — 매니페스트
  const mfs = await (await fetch(BASE + "/manifest.webmanifest")).json();
  const myMf = await (await fetch(BASE + "/my.webmanifest")).json();
  log("앱 아이콘 꾹 — 직원 앱 바로가기 (방문 기록 · 고객 찾기 · 챙길 고객 · 등록)", (mfs.shortcuts || []).map((x) => x.url).join(" ") === "/?open=record /?open=search /briefing /?open=new");
  log("앱 아이콘 꾹 — 고객 앱 바로가기 (방문 요청 · 이용권 · 케어기록)", (myMf.shortcuts || []).some((x) => x.url === "/my/request"));
  await go(w, "/?open=record", 1500);
  log("바로가기 「방문 기록」 — 열자마자 고객 고르기 창 · 주소는 깨끗이", (await w.locator('[role="dialog"][aria-label="기록할 고객 고르기"]').count()) === 1 && !w.url().includes("open="));
  await w.keyboard.press("Escape");
  await go(w, "/?open=search", 1500);
  log("바로가기 「고객 찾기」 — 열자마자 찾기 창", (await w.locator('[role="dialog"][aria-label="빠른 실행"]').count()) === 1);
  await w.keyboard.press("Escape");

  // 목록 기억 — 고객 목록
  await go(w, "/customers", 1300);
  await w.getByRole("textbox", { name: "고객 검색" }).fill("김");
  await w.getByRole("button", { name: "최근 방문순" }).click();
  await w.waitForTimeout(300);
  await w.evaluate(() => window.scrollTo({ top: 300, behavior: "instant" }));
  await w.waitForTimeout(500);
  const y0 = await w.evaluate(() => scrollY);
  await w.locator('[data-tour="customer-row"]').first().click();
  await w.waitForTimeout(1300);
  await w.goBack();
  await w.waitForTimeout(1600);
  const q0 = await w.getByRole("textbox", { name: "고객 검색" }).inputValue();
  const y1 = await w.evaluate(() => scrollY);
  log("고객 목록 — 고객을 열었다 돌아오면 검색어 · 정렬 그대로", q0 === "김" && (await w.getByRole("button", { name: "최근 방문순" }).getAttribute("aria-pressed")) === "true", q0);
  log("고객 목록 — 돌아오면 보던 자리 (스크롤)", Math.abs(y1 - y0) <= 40, `${Math.round(y0)} → ${Math.round(y1)}`);
  await go(w, "/", 1000);
  await w.locator('nav a[href="/customers"]').last().click();
  await w.waitForTimeout(1300);
  log("고객 목록 — 하단 탭으로 들어오면 새 목록 (검색어가 남지 않는다)", (await w.getByRole("textbox", { name: "고객 검색" }).inputValue()) === "");

  // 적다 만 기록 — 폰이 화면을 새로 불러와도
  await go(w, "/customers/c-04", 1300);
  await w.getByRole("button", { name: "방문 · 상담 기록" }).first().click();
  await w.waitForTimeout(900);
  const vf = w.locator('[role="dialog"]').last();
  await vf.locator("textarea").first().fill("적다만메모");
  await vf.getByRole("textbox", { name: /결제 금액/ }).fill("30000");
  await w.waitForTimeout(400);
  log("적는 동안 이 기기에 초안 (메모 · 금액)", await w.evaluate(() => !!localStorage.getItem("jt-draft:visit:c-04")));
  await w.reload({ waitUntil: "networkidle" });
  await w.waitForTimeout(1600);
  const resume = w.locator("[data-toast-action]");
  log("화면을 새로 불러오면 「적다 만 방문 기록 — 이어서 쓰기」", (await resume.count()) === 1 && /이어서 쓰기/.test(await resume.innerText()));
  await resume.click();
  await w.waitForTimeout(1000);
  const vf2 = w.locator('[role="dialog"]').last();
  log("이어서 쓰기 — 적던 메모 · 금액이 그대로", (await vf2.locator("[data-draft-restored]").count()) === 1 && (await vf2.locator("textarea").first().inputValue()) === "적다만메모" && (await vf2.getByRole("textbox", { name: /결제 금액/ }).inputValue()) === "30,000");
  await vf2.getByRole("button", { name: "기록 저장" }).click();
  await w.waitForTimeout(800);
  log("저장하면 초안을 지운다", await w.evaluate(() => !localStorage.getItem("jt-draft:visit:c-04")));
  await w.getByRole("button", { name: "방문 · 상담 기록" }).first().click();
  await w.waitForTimeout(900);
  await w.locator('[role="dialog"]').last().locator("textarea").first().fill("버릴메모");
  await w.waitForTimeout(300);
  await w.keyboard.press("Escape");
  await w.waitForTimeout(400);
  await w.getByRole("button", { name: "그냥 닫기" }).click();
  await w.waitForTimeout(500);
  log("「그냥 닫기」 로 버리면 초안도 지운다 (일부러 버린 것)", await w.evaluate(() => !localStorage.getItem("jt-draft:visit:c-04")));
  await c18.close();
}

/* ── 19. 이어 쓰기 넓히기 (D-65) ──
   고객 앱 방문 요청 · 처음 오신 분 등록도 폰이 화면을 새로 불러와도 적던 것이 남는다. */
{
  const c19 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const v = await c19.newPage();
  v.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
  // 고객 앱 — 방문 요청
  await go(v, "/my/request", 1300);
  await v.getByRole("button", { name: "문의" }).click();
  await v.getByRole("textbox", { name: "문의 내용" }).fill("주차 되나요");
  await v.waitForTimeout(300);
  await v.reload({ waitUntil: "networkidle" });
  await v.waitForTimeout(1300);
  log("고객 앱 방문 요청 — 새로 불러와도 적던 글 그대로 · 되살렸다고 알린다", (await v.locator("[data-request-restored]").count()) === 1 && (await v.getByRole("textbox", { name: "문의 내용" }).inputValue()) === "주차 되나요");
  await v.getByRole("button", { name: "요청 남기기" }).click();
  await v.waitForTimeout(800);
  log("고객 앱 방문 요청 — 보내면 적어 둔 것을 지운다", await v.evaluate(() => !localStorage.getItem("jt-my-draft:request")));

  // 직원 — 처음 오신 분 등록
  await go(v, "/", 1300);
  await v.locator("[data-quick-actions]").getByRole("button", { name: "처음 오신 분" }).click();
  await v.waitForTimeout(800);
  const f = v.locator('[role="dialog"]').last();
  await f.locator("input").first().fill("이어쓰기손님");
  await v.waitForTimeout(300);
  log("처음 오신 분 등록 — 적는 동안 이 기기에 초안", await v.evaluate(() => !!localStorage.getItem("jt-draft:customer:new")));
  await v.reload({ waitUntil: "networkidle" });
  await v.waitForTimeout(1600);
  const act = v.locator("[data-toast-action]");
  log("새로 불러오면 「처음 오신 분 등록 — 적다 만 내용」 이어서 쓰기", (await act.count()) === 1 && /처음 오신 분/.test(await v.locator('[aria-live="polite"]').innerText()));
  await act.click();
  await v.waitForTimeout(900);
  const f2 = v.locator('[role="dialog"]').last();
  log("이어서 쓰기 — 이름이 그대로 · 되살렸다고 알린다", (await f2.locator("input").first().inputValue()) === "이어쓰기손님" && (await f2.locator("[data-draft-restored]").count()) === 1);
  await v.keyboard.press("Escape");
  await v.waitForTimeout(400);
  if (await v.getByRole("button", { name: "그냥 닫기" }).count()) await v.getByRole("button", { name: "그냥 닫기" }).click();
  await v.waitForTimeout(500);
  log("「그냥 닫기」 로 버리면 등록 초안도 지운다", await v.evaluate(() => !localStorage.getItem("jt-draft:customer:new")));
  await c19.close();
}

/* ── 20. 숫자는 맞게 · 같은 말은 한 번만 (D-66) ──
   재방문 관리 칸 · 예약 카드 · 고객 앱 매장 칸 · 재방문율 5건 규칙 · 실행 브리핑 띠. */
{
  const c20 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const v = await c20.newPage();
  v.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
  const vt = () => v.evaluate(() => (document.body.innerText || "").replace(/\s+/g, " "));

  // 재방문 관리 — 큰 글이 이름을 대면, 아래 칸이 전부 0명이 아니다
  await go(v, "/retention", 1500);
  const cells = v.locator("[data-retention-cells] li");
  const cellTexts = await cells.allInnerTexts();
  log("재방문 관리 — 칸에 「신규 · 상담 후속」 이 있다 (여섯 칸)", cellTexts.length === 6 && cellTexts.some((t) => /신규 · 상담\s*후속/.test(t)), `${cellTexts.length}칸`);
  const named = await v.locator("[data-staff-band] a[href^='/customers/']").count();
  const sum = cellTexts.map((t) => Number((t.match(/(\d+)\s*명/) || [])[1] || 0)).reduce((a, b) => a + b, 0);
  log("재방문 관리 — 「가장 먼저 연락할 분」 이 있으면 칸 숫자가 모두 0 이 아니다", named === 0 || sum > 0, `이름 ${named} · 칸 합 ${sum}`);

  // 고객 앱 예약 — 「어떻게 나온 날짜인지」 는 한 번만
  await go(v, "/my/booking", 1300);
  const card = (await v.locator("[data-next-visit]").innerText()).replace(/\s+/g, " ");
  const said = (card.match(/안내(?:해 )?드린 날짜입니다/g) || []).length;
  log("고객 앱 예약 — 다음 방문 카드가 같은 말을 두 번 하지 않는다", said <= 1, `${said}번`);
  await go(v, "/my", 1300);
  log("고객 앱 홈 — (설명 상자가 없는) 홈 카드에는 그 한 줄이 남아 있다", (await v.locator("[data-next-visit] [data-next-sub]").count()) === 1);

  // 고객 앱 매장 칸 — 상호에 가게 이름 · 자리 글자는 없다
  await go(v, "/my/more", 1300);
  let t = await vt();
  log("고객 앱 서비스 안내 — 상호가 「정통대왕쑥뜸원 …」 (지점 이름만 있지 않다)", /상호 정통대왕쑥뜸원/.test(t));
  log("고객 앱 — 「매장 주소」 같은 자리 글자가 주소처럼 나오지 않는다", !/주소 매장 주소/.test(t));

  // 웰니스 — 다음 관리 참고일에도 매장이 잡은 시각
  await go(v, "/my/wellness", 1300);
  log("고객 앱 웰니스 — 다음 관리 참고일에 시각까지", /오[전후] \d{1,2}:\d{2}/.test(await v.locator("[data-next-time]").first().innerText().catch(() => "")));

  // 재방문율 — 성과 화면과 지점 화면이 같은 규칙 (방문 기록 5건부터)
  await go(v, "/analytics", 1500);
  const gathering = /방문 기록이 5건 모이면/.test(await vt());
  await go(v, "/branches", 1300);
  t = await vt();
  log("지점 화면 재방문율 — 성과 화면이 「축적 중」 이면 지점 화면도 「축적 중」", gathering ? /재방문율 축적 중/.test(t) : /재방문율 \d+(\.\d+)?%/.test(t), gathering ? "축적 중" : "계산됨");

  // 실행 브리핑 — 띠의 숫자는 한 번씩
  await go(v, "/briefing", 1500);
  const band = (await v.locator("[data-staff-band]").first().innerText()).replace(/\s+/g, " ");
  log("실행 브리핑 띠 — 「오늘 관리 대상 n명」 을 큰 글과 겹쳐 또 쓰지 않는다", !/오늘 관리 대상/.test(band));
  log("실행 브리핑 띠 — 처리 건수는 진행 막대 한 줄 (처리완료 n / m건)", /처리완료 \d+ \/ \d+건/.test(band) && (await v.locator("[data-briefing-progress] [role=progressbar]").count()) === 1);
  await c20.close();
}

/* ── 21. 숫자를 누르면 그 분들로 (D-67) ──
   재방문 관리 칸 · 빈 구간 한 줄 · 첫 화면 재등록 기회 → 브리핑 매출기회 · 예정 일정 전화 · 종 이름. */
{
  const c21 = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const v = await c21.newPage();
  v.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));

  // 재방문 관리 — 0명이 아닌 칸만 누르는 자리 (구간 넷 · 신규 · 상담 후속)
  await go(v, "/retention", 1500);
  const cellInfo = await v.evaluate(() =>
    [...document.querySelectorAll("[data-retention-cells] li")].map((li) => ({
      label: (li.querySelector("p")?.textContent || "").trim(),
      n: Number(((li.textContent || "").match(/(\d+)\s*명/) || [])[1] || 0),
      link: !!li.querySelector("a"),
    })),
  );
  const jumpable = cellInfo.filter((c) => !/매출기회/.test(c.label));
  log("재방문 관리 칸 — 0명이 아닌 칸만 누를 수 있다 (매출기회 칸은 숫자만)", jumpable.every((c) => c.link === c.n > 0) && cellInfo.filter((c) => /매출기회/.test(c.label)).every((c) => !c.link), cellInfo.map((c) => `${c.label.slice(0, 6)}${c.n}${c.link ? "↗" : ""}`).join(" "));
  const fu = v.locator('[data-retention-jump="followup"]');
  if (await fu.count()) {
    await fu.click();
    await v.waitForTimeout(1200);
    log("「신규 · 상담 후속」 칸을 누르면 실행 브리핑으로", v.url().endsWith("/briefing"), v.url());
    await go(v, "/retention", 1300);
  }
  const empty = v.locator("[data-retention-empty]");
  if (await empty.count()) {
    const et = (await empty.innerText()).replace(/\s+/g, " ");
    log("빈 구간 — 「0명」 을 한 번만 (위 칸이 이미 말한다) · 기준은 누르면 펴진다", (et.match(/0명/g) || []).length === 1 && (await empty.locator("details summary").count()) === 1, et.slice(0, 60));
  }

  // 첫 화면 「재등록 상담 기회」 — 대상이 있으면 브리핑 매출기회만 켠 채로
  await go(v, "/", 1500);
  const gold = await v.evaluate(() => {
    const cells = [...document.querySelectorAll("[data-decision-band] > *")];
    const el = cells.find((c) => /재등록 상담 기회/.test(c.textContent || ""));
    const a = el?.querySelector("a[href^='/briefing']");
    return { n: Number(((el?.textContent || "").match(/(\d+)\s*명/) || [])[1] || 0), href: a?.getAttribute("href") || "" };
  });
  log("첫 화면 재등록 상담 기회 — 대상이 있으면 「대상 보기」 가 매출기회만 켠 브리핑으로", gold.n > 0 ? gold.href === "/briefing?opp=1" : gold.href === "/briefing", `${gold.n}명 → ${gold.href}`);
  await go(v, "/briefing?opp=1", 1600);
  const chip = v.locator("[data-opportunity-chip]");
  log("브리핑 ?opp=1 — 주소는 깨끗이 (새로 고침에 다시 걸리지 않게)", !/opp=/.test(v.url()), v.url());
  log("브리핑 ?opp=1 — 매출기회가 있으면 그 칩이 켜져 있고, 없으면 목록이 비지 않는다", (await chip.count()) ? (await chip.getAttribute("aria-pressed")) === "true" : (await v.locator('[data-tour="task-card"]').count()) > 0);

  // 예정 일정 — 전화 단추는 번호가 보일 때만, tel: 하나
  await go(v, "/", 1300);
  const calls2 = await v.evaluate(() => [...document.querySelectorAll("[data-schedule-call]")].map((a) => ({ href: a.getAttribute("href") || "", label: a.getAttribute("aria-label") || "" })));
  log("예정 일정 전화 단추 — 있으면 tel: 링크 · 「전화 걸기」 이름", calls2.every((c) => /^tel:[0-9+]{8,}$/.test(c.href) && /전화 걸기/.test(c.label)), `${calls2.length}개`);

  // 종 — 창을 여는 단추라는 것을 이름으로
  const bell = await v.locator("[data-inbox-bell]").first().getAttribute("aria-label");
  log("종 단추 이름 — 「알림 열기」 (+ 오늘 챙길 분 n명)", /^알림 열기( — 오늘 챙길 분 \d+명)?$/.test(bell || ""), bell);

  // 오늘 오실 분은 없고 지난 예정만 — 알림 창 줄 제목 · 예정 일정이 처음부터 그 분들
  await v.evaluate((k) => {
    const raw = JSON.parse(localStorage.getItem(k) || "{}");
    const d = (n) => { const x = new Date(); x.setDate(x.getDate() + n); return x.toLocaleDateString("sv-SE"); };
    (raw.customers || []).forEach((c, i) => {
      c.nextManageDate = i === 0 ? d(-3) : i === 1 ? d(2) : undefined;
      c.nextManageTime = undefined;
      /* 전화 단추를 보려고 검사 안에서만 심는 가짜 번호 (견본 명부에는 번호가 없다) */
      if (i === 0) c.phone = "010-0000-0001";
    });
    localStorage.setItem(k, JSON.stringify(raw));
  }, KEY);
  await go(v, "/", 1500);
  log("예정 일정 — 오늘 오실 분이 없으면 「지난 예정」 이 먼저 골라져 있다", (await v.locator('#schedule [data-schedule-day="overdue"]').getAttribute("aria-selected")) === "true");
  const call = v.locator("#schedule [data-schedule-call]");
  log("예정 일정 — 번호가 있는 분 줄에 전화 단추 (tel: 하나 · 44px)", (await call.count()) === 1 && (await call.getAttribute("href")) === "tel:01000000001" && ((await call.boundingBox())?.height ?? 0) >= 44);
  await v.locator("header [data-inbox-bell]").click();
  await v.waitForTimeout(900);
  const srow = v.locator('[data-inbox-row="schedule"]');
  log("알림 창 — 지난 예정만 있으면 줄 제목이 「예정일이 지난 분」", (await srow.count()) === 1 && /예정일이 지난 분/.test(await srow.innerText()) && !/오늘 오실 분/.test(await srow.innerText()));
  await v.keyboard.press("Escape");
  await c21.close();
}

/* ── 22. 좁은 폰 마감 (D-68) ──
   고객 상세 날짜 단추 한 줄 · 그 고객 화면 안 과제 카드에 이름을 또 쓰지 않는다 · 케어기록 참고일 시각. */
{
  const c22 = await browser.newContext({ viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });
  const v = await c22.newPage();
  v.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
  await go(v, "/briefing", 1300);
  const href = await v.evaluate(() => [...document.querySelectorAll('main a[href^="/customers/"]')].map((a) => a.getAttribute("href")).find((h) => h.split("/").length === 3));
  await go(v, href || "/customers/c-04", 1500);
  const btn = v.locator("[data-schedule-open]");
  const bh = (await btn.boundingBox())?.height ?? 0;
  log("고객 상세(360px) — 「날짜 · 시간」 단추가 한 줄 (두 줄로 갈라지지 않는다)", bh > 0 && bh <= 52 && (await btn.getAttribute("aria-label")) === "날짜 · 시간 선택", `${Math.round(bh)}px`);
  const nm = ((await v.locator("h1").first().innerText().catch(() => "")) || "").trim();
  /* 「지금 할 일」 제목에서 위로 올라가 처리 단추까지 품은 카드 한 장 */
  const ct = await v.evaluate(() => {
    let el = [...document.querySelectorAll("h2")].find((h) => (h.textContent || "").trim() === "지금 할 일");
    while (el && !el.querySelector('button[aria-label*="처리"], button')?.closest("*")) el = el.parentElement;
    while (el && ![...el.querySelectorAll("button")].some((b) => /처리완료/.test(b.textContent || ""))) el = el.parentElement;
    return el ? el.innerText : "";
  });
  log("고객 상세 — 「지금 할 일」 카드에 그 고객 이름을 또 쓰지 않는다", !!nm && !!ct && !ct.includes(nm), `${nm} · 카드 ${ct.length}자`);
  await c22.close();
  const c22b = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const m = await c22b.newPage();
  m.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
  await go(m, "/my/care", 1300);
  log("고객 앱 케어기록 — 다음 참고일 칸에 매장이 잡은 시각", /다음 참고일\s*\S+\s*오[전후] \d{1,2}:\d{2}/.test(await m.locator("main").innerText()));
  await c22b.close();
}

/* ── 접는 칸 제목 줄 — 폰 · 글자 「크게」 ──
   단추(저장 · 부위 수정 …)를 줄이지 않고 제목 쪽을 줄였더니 「주요 케어 부위」 가 한 글자씩 세로로 접혔다.
   폰에서는 단추가 아랫줄로 내려가고 제목은 두 줄을 넘지 않는다. PC 에서는 예전처럼 같은 줄. */
{
  const res = [];
  for (const [W, H, phone] of [[390, 844, true], [1440, 900, false]]) {
    const cx = await browser.newContext({ viewport: { width: W, height: H }, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
    const f = await cx.newPage();
    f.on("pageerror", (e) => errs.push(String(e).slice(0, 130)));
    await go(f, "/customers", 1200);
    const href = await f.locator('a[data-tour="customer-row"]').first().getAttribute("href");
    await go(f, href, 1300);
    await f.evaluate(() => (document.documentElement.dataset.fontScale = "large"));
    await f.evaluate(() => document.querySelectorAll('[data-fold][data-open="false"] button[aria-controls]').forEach((b) => b.click()));
    await f.waitForTimeout(500);
    res.push(
      await f.evaluate(() =>
        [...document.querySelectorAll("[data-fold]")].map((fold) => {
          const row = fold.firstElementChild;
          const btn = row.querySelector("button[aria-controls]");
          const t = btn.querySelector(".font-extrabold");
          const lines = Math.round(t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight));
          const act = row.children[1];
          const same = act ? Math.abs(act.getBoundingClientRect().top - btn.getBoundingClientRect().top) < btn.getBoundingClientRect().height : null;
          return { id: fold.dataset.fold, lines, act: !!act, same };
        }),
      ),
    );
    await cx.close();
  }
  const [ph, pc] = res;
  const worst = Math.max(...ph.map((x) => x.lines));
  log("폰(390px) · 글자 「크게」 — 고객 상세 접는 칸 제목이 두 줄을 넘지 않는다 (한 글자씩 접히지 않는다)", ph.length >= 4 && worst <= 2, ph.map((x) => `${x.id}:${x.lines}줄`).join(" "));
  log("PC(1440px) · 글자 「크게」 — 접는 칸 단추(부위 수정 등)는 제목과 같은 줄", pc.filter((x) => x.act).length >= 2 && pc.filter((x) => x.act).every((x) => x.same && x.lines === 1));
}

log("자바스크립트 오류 없음", errs.length === 0, errs.slice(0, 2).join(" | "));
console.log(`   (기준 ${BASE})`);
await browser.close();
finish();
