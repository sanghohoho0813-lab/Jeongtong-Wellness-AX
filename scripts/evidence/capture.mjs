/**
 * 기술검증 증빙 캡처 — 실제 프로그램 화면을 실제 브라우저로 찍는다
 * ====================================================================
 *
 * 【신규 · AX 기술검증 2.0 · 2026-12-10】
 *
 * 보여주기용 화면을 따로 만들지 않는다. 운영 화면 그대로를, 실제 고객 자료와
 * 분리된 「검증용 가상 자료」 (lib/env/verify-dataset.ts) 로 띄워 찍는다.
 * 모든 캡처 맨 위에 「검증용 가상 자료」 띠가 함께 찍힌다.
 *
 *   준비   NEXT_PUBLIC_DEMO_MODE=1 npm run build && NEXT_PUBLIC_DEMO_MODE=1 npx next start -p 4402
 *   실행   node scripts/evidence/capture.mjs            → evidence/<오늘>/
 *          EVIDENCE_OUT=경로 node scripts/evidence/capture.mjs
 *
 * 한 번 돌리면 영상 시나리오(VIDEO_SCENARIO.md)와 같은 순서로 화면을 누르며 찍는다 —
 * 중간에 자료를 다시 초기화하지 않는다. 시작할 때 브라우저가 새것이라 검증용
 * 자료도 처음 상태로 만들어진다.
 *
 * 캡처마다 1920×1080 · 1440×900 (화면 배율 2) 두 장과, 핵심 영역을 크게 본
 * 「확대」 한 장을 남긴다. 몇 장은 태블릿 · 폰 폭도 함께 남긴다.
 * 끝나면 captures.json 에 캡처 시각 · 커밋 · 자료판 · 화면 주소를 적는다.
 *
 * evidence/ 는 .gitignore 에 있다 — 큰 그림 파일을 저장소에 쌓지 않는다.
 * 같은 명령으로 언제든 다시 만들 수 있다.
 *
 * 【3차 고도화 · 2026-12-10】 기술 검증 화면이 CASE 01 · 02 · 03 + 시험 E 로 바뀌어
 * P0~P4(질문 셋 · CASE 셋 · 시험 E)를 더 찍고, 같은 화면을 A4 PDF(proof-A4.pdf)로도 남긴다.
 * 예전 「같은 14일」 칸(#same-14)은 CASE 01 의 ②~④ 로 옮겨졌다.
 */
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, BASE } from "../../qa/lib.mjs";

const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
const OUT = process.env.EVIDENCE_OUT || join("evidence", today);
mkdirSync(OUT, { recursive: true });

const git = (cmd) => {
  try {
    return execSync(`git ${cmd}`, { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
};
const commit = git("rev-parse --short HEAD");
const dirty = git("status --porcelain -- app components lib").length > 0;

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2, locale: "ko-KR" });
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));

const shots = [];
const SIZES = [
  [1920, 1080],
  [1440, 900],
];

const wait = (ms) => p.waitForTimeout(ms);
async function go(path, ms = 1400) {
  await p.goto(BASE + path, { waitUntil: "networkidle" });
  await wait(ms);
}
const bannerH = () =>
  p.evaluate(() => document.querySelector("[data-verify-banner]")?.getBoundingClientRect().height ?? 0);

/** 대상의 윗변을 검증 띠 바로 아래로 */
async function scrollUnder(loc, lift = 0) {
  const off = (await bannerH()) + 16 + lift;
  await loc.evaluate((e, o) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - o), off);
  await wait(250);
}

/**
 * 한 화면을 찍는다.
 *   focus — 화면 안에서 보여 줄 곳 (그곳이 띠 바로 아래 오게 스크롤)
 *   detail — 크게 볼 영역 (없으면 focus). 띠 + 그 영역만 잘라 낸다.
 *   modal — 창(dialog)을 찍을 때. 스크롤하지 않는다.
 */
async function capture(no, slug, title, url, { focus, detail, modal = false, top = false, lift = 0, extra = [] } = {}) {
  const base = `${no}-${slug}`;
  const files = [];
  for (const [w, h] of SIZES) {
    await p.setViewportSize({ width: w, height: h });
    await wait(350);
    if (top) await p.evaluate(() => window.scrollTo(0, 0));
    else if (focus && !modal) await scrollUnder(p.locator(focus).first(), lift);
    await wait(200);
    const f = `${base}-${w}x${h}.png`;
    await p.screenshot({ path: join(OUT, f) });
    files.push(f);
  }
  const target = detail ?? focus;
  if (target) {
    // 확대 — 1440 폭에서 영역 전체가 들어가게 창 높이를 늘린 뒤, 띠부터 영역 끝까지
    await p.setViewportSize({ width: 1440, height: 900 });
    await wait(250);
    const loc = p.locator(target).first();
    // 창(dialog)은 화면 높이의 92% 까지만 커지고 안에서 스크롤된다 — 안쪽 내용 높이까지 더해 한 장에 담는다
    const hgt = Math.ceil(
      await loc.evaluate((el) => {
        const sc = el.querySelector(".overflow-y-auto");
        return el.getBoundingClientRect().height + (sc ? sc.scrollHeight - sc.clientHeight : 0);
      }),
    );
    const bh = await bannerH();
    const vh = Math.min(6000, Math.max(900, modal ? Math.ceil(hgt / 0.92 + 80) : Math.ceil(bh + 16 + hgt + 24)));
    await p.setViewportSize({ width: 1440, height: vh });
    await wait(450);
    if (modal) await loc.evaluate((el) => el.querySelector(".overflow-y-auto")?.scrollTo(0, 0));
    else await scrollUnder(loc);
    await wait(150);
    const box = await loc.boundingBox();
    const main = await p.evaluate(() => {
      const m = document.querySelector("main");
      const r = (m ?? document.body).getBoundingClientRect();
      return { x: Math.max(0, r.left), w: Math.min(window.innerWidth, r.right) - Math.max(0, r.left) };
    });
    const f = `${base}-detail.png`;
    const clip = modal
      ? { x: Math.max(0, box.x - 24), y: Math.max(0, box.y - 24), width: Math.min(1440, box.width + 48), height: Math.min(vh, box.height + 48) }
      : { x: main.x, y: 0, width: main.w, height: Math.min(vh, box.y + box.height + 16) };
    await p.screenshot({ path: join(OUT, f), clip });
    files.push(f);
  }
  for (const x of extra) files.push(x);
  shots.push({ no, slug, title, url: url ?? new URL(p.url()).pathname + new URL(p.url()).hash, files, capturedAt: new Date().toISOString() });
  console.log(`✓ ${no} ${title} — ${files.length}장`);
  await p.setViewportSize({ width: 1920, height: 1080 });
}

/** 다른 폭(태블릿 · 폰)으로 같은 화면을 한 장 더 */
async function responsive(slug, path, viewport, focus, { prepare } = {}) {
  const c = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: viewport.width < 600, hasTouch: true, locale: "ko-KR" });
  // 검증 환경 표시는 탭마다 따로 — 이 탭에도 켠다 (자료는 같은 기기 저장소의 검증 칸)
  const state = await p.evaluate(() => ({ ...localStorage }));
  await c.addInitScript((s) => {
    if (sessionStorage.getItem("__seeded")) return;
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
    sessionStorage.setItem("jeongtong-ax-verify-on", "1");
    sessionStorage.setItem("__seeded", "1");
  }, state);
  const q = await c.newPage();
  await q.goto(BASE + path, { waitUntil: "networkidle" });
  await q.waitForTimeout(1500);
  if (prepare) await prepare(q);
  if (focus) {
    const off = await q.evaluate(() => {
      const b = document.querySelector("[data-verify-banner]")?.getBoundingClientRect();
      return (b?.bottom ?? 0) + 12;
    });
    await q.locator(focus).first().evaluate((e, o) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - o), off);
    await q.waitForTimeout(300);
  }
  const f = `${slug}-${viewport.width}x${viewport.height}.png`;
  await q.screenshot({ path: join(OUT, f) });
  await c.close();
  return f;
}

// ─────────────────────────────────────────────────────────────
// 0. 시작 — 새 브라우저 → 기술 검증 화면 → 검증용 가상 자료로
// ─────────────────────────────────────────────────────────────
await go("/", 900);
await p.evaluate(() => localStorage.setItem("jt-backup-snooze", new Date().toISOString().slice(0, 10)));
await go("/proof", 1500);
await p.getByRole("button", { name: "검증용 가상 자료로 화면 보기" }).click();
await wait(1200);
if (!(await p.locator("[data-verify-banner]").count())) throw new Error("검증용 환경으로 들어가지 못했습니다");
const dataset = await p.evaluate(() => JSON.parse(localStorage.getItem("jeongtong-ax-verify-v1") || "{}").verifyDataset ?? null);

await capture("00", "proof-hub", "기술 검증 화면 — 질문 셋 · 검증 띠 · CASE 바로가기", "/proof", { top: true, detail: "#proof-env" });
await capture("P0", "proof-questions", "기술 검증 화면 — 이 화면이 답하는 질문 셋", "/proof", { focus: "[data-case-index]" });
await capture("P1", "proof-case01", "CASE 01 — 같은 미방문 기간인데 왜 관리 판단이 달라지는가 (여섯 단계)", "/proof#case-01", { focus: "#case-01" });
await capture("P2", "proof-case02", "CASE 02 — 제품 제조조건과 고객 반응을 어떻게 연결하는가 (여섯 단계)", "/proof#case-02", { focus: "#case-02" });
await capture("P3", "proof-case03", "CASE 03 — 개선 전후를 어떻게 검증하고 다음 개선업무에 반영하는가 (여섯 단계)", "/proof#case-03", { focus: "#case-03" });
await capture("P4", "proof-test-e", "시험 E — 가상 고객 126명 · 방식별 틀린 판단(놓침 · 지나침)", "/proof#test-e", {
  focus: "#test-e",
  extra: [await responsive("P1-proof-case01-phone", "/proof", { width: 390, height: 844 }, "#case-01")],
});

// ─────────────────────────────────────────────────────────────
// CASE 01 — 방문주기 · 판단근거 · 후속업무
// ─────────────────────────────────────────────────────────────
await capture("03", "visit-cycle", "고객별 방문주기 분석 (같은 14일, 다른 판단 — 날짜만 볼 때 vs 고객마다 볼 때)", "/proof#case-01", {
  focus: '#case-01 [data-case-step="2"]',
  detail: '#case-01 [data-case-step="4"]',
});

await go("/customers/test-a-a01#judge", 1800);
const judge = '[data-fold="detail-judge"]';
await capture("04", "priority-basis", "관리 우선순위 판단근거 (입력 → 기준 → 결과 → 할 일)", "/customers/test-a-a01#judge", {
  focus: judge,
  extra: [await responsive("04-priority-basis-phone", "/customers/test-a-a01#judge", { width: 390, height: 844 }, `${judge} [data-judgement]`)],
});

await go("/briefing", 1500);
await capture("05a", "task-list", "직원 후속업무 — 오늘의 실행 브리핑 (엔진이 만든 할 일)", "/briefing", { top: true });

await go("/customers/test-a-a01#judge", 1800);
await p.getByRole("button", { name: "처리완료" }).first().click();
await wait(300);
await p.getByRole("button", { name: "재방문 예약" }).first().click();
await p.getByRole("button", { name: "완료 저장" }).click();
await wait(900);
await capture("05b", "task-done", "직원 후속업무 — 처리 기록이 판단 과정 ⑤ 에 이어짐", "/customers/test-a-a01#judge", {
  focus: `${judge} [data-after-item]`,
  lift: 70,
  detail: judge,
});

// 같은 방문 기록 창에서 제품 반응까지 — CASE 01 의 방문이 CASE 02 의 반응 자료가 된다
await p.locator("[data-tour=visit-record]").click();
await wait(800);
const d = p.locator('[role="dialog"]').last();
await d.locator('[data-field="rx-warmth"] button').nth(2).click(); // 3 알맞음
await d.locator('[data-field="rx-satisfaction"] button').nth(3).click(); // 4 만족
await d.getByRole("textbox", { name: "고객 의견 (선택)" }).fill("검증용 예시 — 알맞게 따뜻했다고 하심");
await wait(300);
await capture("02", "visit-reaction", "고객 방문 및 제품 반응 입력 (방문 기록 창 안의 칩)", "/customers/test-a-a01 → 방문 기록", {
  detail: '[role="dialog"]',
  modal: true,
});
await d.getByRole("button", { name: "기록 저장" }).click();
await wait(1100);
await capture("05c", "after-visit", "처리 후 방문 → 지금 판단 0점 · 관리 대상에서 빠짐", "/customers/test-a-a01#judge", {
  focus: `${judge} [data-after-item]`,
  lift: 70,
  detail: judge,
});

// ─────────────────────────────────────────────────────────────
// CASE 02 — 제조 버전 → 방문 반응 → 불편 분석 → 제안 승인
// ─────────────────────────────────────────────────────────────
await go("/rnd", 1500);
await capture("02f", "rnd-flow", "제조조건 → 고객 반응 → 개선 과제 → 결과 비교, 8단계 흐름", "/rnd#flow", { focus: "#flow" });

await go("/rnd/versions/verify-ver-2", 1500);
await capture("01a", "version-detail", "제품 제조 버전 등록 — 등록된 v2 의 원료 · 규격 · 제조조건", "/rnd/versions/verify-ver-2", { top: true });
await p.locator("[data-improve]").click();
await wait(700);
const vf = p.locator('[role="dialog"]').last();
await vf.getByRole("textbox", { name: /왜 바꾸나요/ }).fill("검증용 예시 — 발효 기간 한 가지만 바꿔, 어느 조건 때문인지 따로 확인");
await vf.getByRole("textbox", { name: "발효 기간 값" }).fill("12");
await wait(400);
await capture("01b", "version-register", "제품 제조 버전 등록 — 개선판 등록 창 (발효 기간 하나만 바꿈 → 「한 가지 조건만 바꾼 시험」)", "/rnd/versions/verify-ver-2 → 개선판 만들기", {
  detail: '[role="dialog"]',
  modal: true,
});
// 등록하지 않는다 — 시연 자료의 숫자가 바뀌지 않게 (영상에서는 「취소」 를 누른다)
await vf.getByRole("button", { name: "취소" }).click();
await wait(400);
if (await p.locator('[role="alertdialog"]').count()) await p.locator('[role="alertdialog"]').getByRole("button").last().click();

await go("/rnd/versions/test-ver-1", 1500);
const v1React = p.locator("[data-version-detail] > *").filter({ has: p.locator("[data-evidence-list]") });
await v1React.first().evaluate((e) => e.setAttribute("data-evidence-shot", "v1-reaction"));
await capture("07a", "discomfort-v1", "반복되는 고객 불편사항 분석 — v1 반응 분포 · 불편 건수 · 근거 방문", "/rnd/versions/test-ver-1", {
  focus: '[data-evidence-shot="v1-reaction"]',
});

await go("/rnd", 1500);
const decFold = p.locator('[data-fold="rnd-decisions"]');
await decFold.locator("button[aria-controls]").first().click();
await wait(500);
const rep = decFold.locator('[data-suggestion="repeat_discomfort"]').first();
if (await rep.locator("[data-evidence-toggle]").count()) {
  await rep.locator("[data-evidence-toggle]").click();
  await wait(400);
}
await capture("07b", "discomfort-decision", "반복되는 고객 불편사항 — 제안 · 근거 방문 · 승인 기록", "/rnd#rnd-decisions", {
  focus: '[data-fold="rnd-decisions"] [data-suggestion="repeat_discomfort"]',
});

// ─────────────────────────────────────────────────────────────
// CASE 03 — 버전별 비교 · 전후 비교 · 제안 승인 · 시험 결과
// ─────────────────────────────────────────────────────────────
await go("/rnd/compare", 1500);
await capture("06", "version-compare", "제조 버전별 고객 반응 비교 (나란히 보기 · 같은 고객 변화)", "/rnd/compare#cmp-table", { focus: "#cmp-table" });
await capture("09a", "before-after", "제품 개선 전후 비교 — ① 여러 조건 2가지 ② 기준 · 판단 어려운 점 다섯 ③ 나아졌나 / 무엇 때문인가 ④ 할 일 (채택 전)", "/rnd/compare", { focus: "[data-compare-steps]" });

await go("/rnd", 1500);
const gap = p.locator('[data-suggestion="version_gap"]').first();
await gap.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 120));
if (await gap.locator("[data-evidence-toggle]").count()) {
  await gap.locator("[data-evidence-toggle]").click();
  await wait(300);
}
await gap.getByRole("button", { name: "승인", exact: true }).click();
await wait(500);
await capture("08a", "suggestion-confirm", "개선 제안 및 담당자 승인 — 승인 전 「무엇이 생기는지」 확인", "/rnd#rnd-suggestions", {
  focus: '[data-suggestion="version_gap"]',
});
await p.getByRole("button", { name: "승인하고 반영" }).click();
await wait(900);
await capture("08b", "suggestion-approved", "담당자 승인 뒤 — 개선 과제(시험 기록)가 생기고 흐름 5단계가 늘어남", "/rnd#flow", { focus: "#flow" });

const newTrial = p.locator("#rnd-trials li[data-trial]").first();
await newTrial.getByRole("button", { name: "결과 적기 · 고치기" }).click();
await wait(500);
await p.locator('[data-field="trial-outcome"]').getByRole("radio", { name: "채택", exact: true }).click();
const resultBox = p.locator('[role="dialog"]').last().getByPlaceholder(/타는 시간/);
if (await resultBox.count()) await resultBox.first().fill("검증용 예시 — 미리 정한 비교 기준 3가지를 넘어 v2 를 표준으로 채택");
await wait(300);
await capture("10a", "trial-result-input", "시험결과 기록 — 결과 「채택」 입력 창", "/rnd#rnd-trials → 결과 적기", {
  detail: '[role="dialog"]',
  modal: true,
});
await p.getByRole("button", { name: "고친 내용 저장" }).click();
await wait(900);
await decFold.locator("button[aria-controls]").first().click().catch(() => {});
await wait(300);
const opened = await decFold.locator("[data-suggestion]").first().isVisible().catch(() => false);
if (!opened) {
  await decFold.locator("button[aria-controls]").first().click();
  await wait(300);
}
await capture("10b", "rnd-history", "연구개발 이력 및 시험결과 — 시험 기록 · 결정 기록", "/rnd#rnd-trials", { focus: "#rnd-trials" });

await go("/rnd/compare", 1500);
await capture("09b", "before-after-adopted", "제품 개선 전후 비교 — 시험 결과 「채택」 뒤 표준 채택 표시", "/rnd/compare", {
  focus: "[data-compare-steps]",
  extra: [await responsive("09-before-after-tablet", "/rnd/compare", { width: 820, height: 1180 }, "[data-compare-steps]")],
});

await go("/rnd/versions/verify-ver-2", 1500);
const logCard = p.locator("[data-version-detail] > *").filter({ has: p.locator("[data-change-log]") });
await logCard.first().evaluate((e) => e.setAttribute("data-evidence-shot", "v2-log"));
await capture("10c", "version-history", "연구개발 이력 — v2 의 시험 기록 · 변경 이력", "/rnd/versions/verify-ver-2", {
  focus: '[data-evidence-shot="v2-log"]',
});

await go("/rnd/verify", 1800);
await capture("10d", "rnd-verify", "연구개발 시험결과 — 제품 연구 검증 시나리오 기록", "/rnd/verify", { top: true });
// 3차 — 기술 이력: 공식 접수일(2026-10-19) 전 기존 기술 · 접수일 뒤 바뀐 것 · 후속 고도화
await capture("10e", "tech-lineage", "기술 이력 — 공식 접수일(2026-10-19) 기준 기존 기술 · 후속 고도화", "/rnd/verify#lineage", {
  focus: "#lineage",
});

// ─────────────────────────────────────────────────────────────
// 끝 — 실제 자료로 돌아가기 · 기록
// ─────────────────────────────────────────────────────────────
await go("/proof", 900);
await p.getByRole("button", { name: "실제 자료로 돌아가기" }).click();
await wait(600);

// 기술 검증 화면을 A4 로 — 브라우저의 「인쇄 → PDF 로 저장」 과 같은 결과
await go("/proof", 1500);
await p.setViewportSize({ width: 1440, height: 900 });
await p.emulateMedia({ media: "print" });
await p.pdf({
  path: join(OUT, "proof-A4.pdf"),
  format: "A4",
  margin: { top: "12mm", bottom: "12mm", left: "10mm", right: "10mm" },
  printBackground: true,
});
await p.emulateMedia({ media: "screen" });
console.log("✓ proof-A4.pdf");

const meta = {
  title: "정통대왕쑥뜸원 AX 기술검증 증빙 캡처",
  capturedAt: new Date().toISOString(),
  captureDate: today,
  program: { verificationSuite: "AX 3차 고도화 · 최종 기술검증 (시험 A~E)", gitCommit: commit, uncommittedChanges: dirty },
  dataset: dataset ?? null,
  dataNote: "검증용 가상 자료(lib/env/verify-dataset.ts) — 실제 고객 자료와 분리, 연락처 없음, 서버로 보내지 않음",
  browser: `chromium (Playwright) · deviceScaleFactor 2`,
  baseUrl: BASE,
  pageErrors: errors,
  shots,
};
writeFileSync(join(OUT, "captures.json"), JSON.stringify(meta, null, 2));
console.log(`\n${shots.length}개 화면 · ${shots.reduce((n, s) => n + s.files.length, 0)}장 → ${OUT}`);
if (errors.length) console.log("페이지 오류:", errors);
await browser.close();
process.exit(errors.length ? 1 : 0);
