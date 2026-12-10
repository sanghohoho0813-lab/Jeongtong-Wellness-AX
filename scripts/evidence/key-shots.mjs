/**
 * 기술검증 핵심 화면 — 확대 캡처 + A4 세로 PDF
 * ====================================================================
 *
 * 【개발 마감 · 2026-12-11】
 *
 * capture.mjs 가 화면 전체(1920 · 1440)를 찍는다면, 이 스크립트는 A4 세로 한 장에서 읽히도록
 * **화면 안의 핵심 영역만** 잘라 크게 찍는다 — 핵심 수치 · 판단근거 · 전후 비교.
 * 보여주기용 화면을 따로 만들지 않는다. 운영 화면 그대로를 「검증용 가상 자료」로 띄워 찍는다
 * (실제 고객 자료와 분리 · 연락처 없음 · 서버로 보내지 않음).
 *
 *   준비   NEXT_PUBLIC_DEMO_MODE=1 npm run build && NEXT_PUBLIC_DEMO_MODE=1 npx next start -p 4402
 *   실행   EVIDENCE_OUT=경로 node scripts/evidence/key-shots.mjs
 *          → 경로/key/NN-이름.png · key-shots.json · key-shots-A4.pdf
 *
 * 순서는 열 단계 — 현장 문제 → 일반 방식의 한계 → 복합조건 판단 → 같은 조건 다른 판단 → 근거와
 * 후속업무 → 126명 비교 → 한계와 개선 계획 → 제조이력과 반응 → 개선 전후 → 연구개발 · 실증.
 * 각 캡처에 「기존 기술(판단 엔진)」 인지 「공식 접수일 뒤 고도화」 인지 적는다.
 *
 * evidence/ 는 .gitignore 에 있다. 같은 명령으로 언제든 다시 만들 수 있다.
 */
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launch, BASE } from "../../qa/lib.mjs";

const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
const OUT = resolve(process.env.EVIDENCE_OUT || join("evidence", today));
const KEY = join(OUT, "key");
mkdirSync(KEY, { recursive: true });
const WIDTH = Number(process.env.KEY_WIDTH || 900); // 900 — 옆 메뉴가 접혀 본문이 넓고, 두 칸 배치는 유지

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
const ctx = await browser.newContext({ viewport: { width: WIDTH, height: 900 }, deviceScaleFactor: 2, locale: "ko-KR" });
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
const wait = (ms) => p.waitForTimeout(ms);
async function go(path, ms = 1400) {
  await p.goto(BASE + path, { waitUntil: "networkidle" });
  await wait(ms);
}

/** 화면 위에 붙어 있는 띠(머리 · 검증 띠)의 아래 끝 */
const stickyBottom = () =>
  p.evaluate(() => {
    let b = 0;
    for (const el of document.querySelectorAll("body *")) {
      const cs = getComputedStyle(el);
      if (cs.position !== "sticky" && cs.position !== "fixed") continue;
      const r = el.getBoundingClientRect();
      // 머리(0~67) 아래에 붙는 검증 띠(67~163)까지 — 화면 위쪽 200px 안에 붙어 있는 넓은 띠 모두
      if (r.top < 200 && r.height > 0 && r.height < 260 && r.width > window.innerWidth * 0.5) b = Math.max(b, r.bottom);
    }
    return b;
  });

const shots = [];
/**
 * 그림 하나를 찍는다. 그림 하나 = 잘라 낸 조각 하나 이상(parts).
 *   part = { from, to?, toEdge?, nth? }
 *     from  — 조각의 윗변이 되는 영역 (CSS 선택자)
 *     to    — 있으면 그 영역의 아랫변(toEdge "top" 이면 윗변)까지 이어서 자른다
 *   cols  — PDF 에서 조각을 몇 칸으로 나란히 놓을지 (기본 1 = 위아래)
 * 화면을 고치지 않는다. 실제 화면에서 사각형으로 잘라 낼 뿐이다.
 */
async function shot(no, section, slug, info, parts, { pad = 14, cols = 1 } = {}) {
  const files = [];
  const sizes = [];
  for (const [i, part0] of parts.entries()) {
    const part = typeof part0 === "string" ? { from: part0 } : part0;
    const from = part.fromLoc ?? p.locator(part.from).nth(part.nth ?? 0);
    const to = part.to ? p.locator(part.to).nth(part.nth ?? 0) : null;
    const measure = async () => {
      const a = await from.boundingBox();
      const z = to ? await to.boundingBox() : null;
      const bottom = z ? (part.toEdge === "top" ? z.y : z.y + z.height) : a.y + a.height;
      const left = Math.min(a.x, z ? z.x : a.x);
      const right = Math.max(a.x + a.width, z ? z.x + z.width : 0);
      return { top: a.y, bottom, left, right };
    };
    const m0 = await measure();
    await p.setViewportSize({ width: WIDTH, height: Math.min(7000, Math.max(900, Math.ceil(m0.bottom - m0.top) + 420)) });
    await wait(400);
    if (!part.modal) {
      const off = (await stickyBottom()) + pad;
      await from.evaluate((e, o) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - o), off);
      await wait(350);
    }
    const m = await measure();
    // 폭은 화면 전체 — 그림 안 조각들의 글씨 크기를 같게. 첫 조각에는 「검증용 가상 자료」 띠를 함께 담는다
    const banner = i === 0 && !part.modal ? await p.locator("[data-verify-banner]").boundingBox() : null;
    const x0 = part.modal ? Math.max(0, m.left - pad) : 0;
    const x1 = part.modal ? Math.min(WIDTH, m.right + pad) : WIDTH;
    const y0 = banner ? banner.y : Math.max(0, m.top - pad);
    const y1 = m.bottom + (part.toEdge === "top" ? -2 : pad); // 다음 칸 윗변에서 멈출 때는 그 칸이 비치지 않게
    const file = `${no}-${slug}${parts.length > 1 ? `-${String.fromCharCode(97 + i)}` : ""}.png`;
    await p.screenshot({ path: join(KEY, file), clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } });
    files.push(`key/${file}`);
    sizes.push([Math.round(x1 - x0), Math.round(y1 - y0)]);
  }
  shots.push({
    no,
    section,
    slug,
    files,
    cols,
    title: info.title,
    what: info.what,
    era: info.era,
    url: info.url ?? new URL(p.url()).pathname + new URL(p.url()).hash,
    cssSizes: sizes,
    capturedAt: new Date().toISOString(),
  });
  console.log(`✓ ${no} ${info.title} — ${sizes.map((z) => z.join("×")).join(" + ")}`);
  await p.setViewportSize({ width: WIDTH, height: 900 });
}

const OLD = "기존 기술 — 판단 엔진(공식 접수일 2026-10-19 전 구현 · 2026-08-19 이후 변경 없음)";
const OLD_VIEW = "기존 기술의 계산 — 판단 엔진은 접수일 전 그대로 / 이 펼침 화면은 접수일 뒤 만든 검증 화면";
const NEW = "공식 접수일 뒤 고도화 (2026-12-10 ~ 12-11)";

// ─────────────────────────────────────────────────────────────
// 시작 — 새 브라우저 → 기술 검증 화면 → 검증용 가상 자료로
// ─────────────────────────────────────────────────────────────
await go("/", 900);
await p.evaluate(() => localStorage.setItem("jt-backup-snooze", new Date().toISOString().slice(0, 10)));
await go("/proof", 1500);
await p.getByRole("button", { name: "검증용 가상 자료로 화면 보기" }).click();
await wait(1200);
if (!(await p.locator("[data-verify-banner]").count())) throw new Error("검증용 환경으로 들어가지 못했습니다");
const dataset = await p.evaluate(() => JSON.parse(localStorage.getItem("jeongtong-ax-verify-v1") || "{}").verifyDataset ?? null);
const c1 = (n) => `#case-01 [data-case-step="${n}"]`;

// ① 기존 현장의 문제
await shot("01", 1, "field-problem", {
  title: "현장 문제 — 기록은 있는데, 누구를 먼저 챙길지는 사람 기억에 달려 있다",
  what: "기술 검증 화면 CASE 01 의 첫 단계. 같은 미방문 기간의 두 고객을 놓고 현장에서 생기는 문제.",
  era: OLD_VIEW,
}, [c1(1)]);

// ② 일반적인 관리방식의 한계
await shot("02", 2, "legacy-limit", {
  title: "기존 방식의 한계 — 날짜 하나(14일)만 보면 두 고객이 똑같이 보인다",
  what: "고정 기간 · 점검표 방식은 평소 주기가 다른 두 고객에게 같은 판단을 내린다.",
  era: OLD_VIEW,
}, [c1(2)]);

// ③ 고객별 복합조건 판단기술
await shot("03", 3, "inputs", {
  title: "데이터 입력 — 판단 엔진이 고객마다 읽는 조건",
  what: "마지막 방문 · 평소 방문 주기(방문 기록으로 계산) · 다음 관리 예정 · 이용권 · 등록 · 상담 기록.",
  era: OLD_VIEW,
}, [c1(3)]);
await go("/customers/test-a-a01#judge", 1800);
const judge = '[data-fold="detail-judge"] [data-judgement]';
await shot("04", 3, "criteria-score", {
  title: "판단 기준 일곱 가지 → 조건별 점수 → 합계",
  what: "고객 상세 화면의 판단 과정. 해당하는 조건과 해당하지 않는 조건 모두 이유와 점수를 적고, 점수 막대와 합계 식으로 결과를 보인다.",
  era: OLD_VIEW,
}, [
  { from: judge, to: `${judge} section[data-step="input"]`, toEdge: "top" },
  { from: `${judge} section[data-step="criteria"]`, to: `${judge} section[data-step="result"]` },
]);
await go("/rnd/verify#lineage", 1600);
await shot("05", 3, "lineage-existing", {
  title: "기존 기술의 구성과 커밋 날짜",
  what: "공식 접수일(2026-10-19) 전에 커밋된 판단 기술의 구성 요소. 각 줄에 날짜 · 커밋 · 파일이 있다.",
  era: "기존 기술 구분표 (화면은 접수일 뒤 만든 기술 이력 화면)",
}, [{ from: "[data-receipt]", to: '[data-lineage="existing"]' }]);

// ④ 동일 조건에서 서로 다른 판단 결과
await go("/proof#case-01", 1500);
const pair = (id) => `#case-01 [data-pair="${id}"]`;
await shot("06", 4, "same-days-different", {
  title: "같은 14일, 다른 판단 — A01 87점 · 우선 연락 / A02 0점 · 정상 관리",
  what: "미방문 14일은 같지만 평소 주기 · 예정일이 다르다. 고객마다 위: 고객과 점수 / 아래: 판단 결과(점수 막대 · 합계)와 그래서 할 일. 가운데의 입력 · 기준 칸은 그림 03 · 04 와 같은 형식이라 뺐다.",
  era: OLD_VIEW,
}, [
  { from: pair("A01"), to: `${pair("A01")} section[data-step="input"]`, toEdge: "top" },
  { from: `${pair("A01")} section[data-step="result"]`, to: `${pair("A01")} section[data-step="action"]` },
  { from: pair("A02"), to: `${pair("A02")} section[data-step="input"]`, toEdge: "top" },
  { from: `${pair("A02")} section[data-step="result"]`, to: `${pair("A02")} section[data-step="action"]` },
]);
await shot("07", 4, "case01-result", {
  title: "결과 — 날짜만 볼 때와 고객마다 볼 때",
  what: "CASE 01 결과 단계. 같은 자료에서 방식만 바꿨을 때 판단이 어떻게 갈리는지.",
  era: OLD_VIEW,
}, [c1(5)]);

// ⑤ 판단근거 및 후속업무 생성
await go("/briefing", 1500);
await shot("08", 5, "task-card", {
  title: "오늘의 실행 브리핑 — 판단근거와 함께 만들어진 할 일",
  what: "판단 엔진이 만든 할 일 카드. 이유와 해야 할 일이 함께 나오고, 직원은 「처리 완료」만 누른다.",
  era: OLD,
}, ['[data-tour="task-card"]']);
await go("/customers/test-a-a01#judge", 1800);
await p.getByRole("button", { name: "처리완료" }).first().click();
await wait(300);
await p.getByRole("button", { name: "재방문 예약" }).first().click();
await p.getByRole("button", { name: "완료 저장" }).click();
await wait(900);
await shot("09", 5, "after-processing", {
  title: "처리 기록이 판단 과정에 이어진다",
  what: "직원이 「재방문 예약」으로 처리하면 결과가 판단 과정 아래에 남는다. 다음 방문이 오면 다시 계산된다.",
  era: OLD_VIEW,
}, ['[data-fold="detail-judge"] [data-after-item]']);

// ⑥ 126명 비교시험 결과
await go("/proof#test-e", 1500);
const TEST_E = "시험 대상은 기존 기술(판단 엔진) / 시험은 공식 접수일 뒤 실행 · 정답표 먼저 커밋";
await shot("10", 6, "test-e-numbers", {
  title: "시험 E — 가상 고객 126명, 틀린 판단 39명 → 29명",
  what: "기존 방식 9가지 가운데 가장 나은 것(점검표 14일)과 복합조건 판단을 같은 126명으로 비교. 보완안은 시뮬레이션일 뿐 엔진에 넣지 않았다.",
  era: TEST_E,
}, ["#test-e [data-e-big]"]);
await shot("11", 6, "test-e-bars", {
  title: "시험 E — 방식별 틀린 판단 수",
  what: "같은 126명을 방식마다 판단했을 때 틀린 사람 수(놓침 + 지나침). 맨 아래 보완안은 엔진 미적용.",
  era: TEST_E,
}, ["#test-e [data-e-bars]"]);

// ⑦ 기존 기술의 한계 및 개선계획
await go("/proof#case-01", 1500);
await shot("12", 7, "limits", {
  title: "아직 못 하는 것 — 숨기지 않는다",
  what: "한 번만 오신 분 · 기록이 잘못된 경우의 오류와, 보완안 시뮬레이션(29 → 24명, 엔진 미적용). 실제 운영 자료로 확인한 뒤에 넣는다.",
  era: "기존 기술의 한계 / 보완안은 연구 계획",
}, ["#case-01 [data-limits]"]);
await go("/proof#test-a", 1500);
await shot("13", 7, "known-gap", {
  title: "시험 A 에서 놓친 1명(A17) — 예상한 한계",
  what: "방문이 한 번뿐이면 평소 주기를 계산하지 않는다. 판단 공식은 고치지 않았고, 현장 실증 자료로 기준을 정할 연구 과제로 둔다.",
  era: "기존 기술의 한계 / 개선은 연구 계획",
}, ["[data-known-gap]"]);

// ⑧ 쑥뜸 제조이력과 고객 반응의 연결
await go("/proof#case-02", 1500);
await shot("14", 8, "case02-judge", {
  title: "제조 버전과 고객 반응을 잇는 판단",
  what: "CASE 02. 어떤 제조 버전으로 관리받은 방문인지와 그 방문의 반응(따뜻함 · 만족 · 불편)을 묶어 집계하고, 규칙에 맞으면 개선 제안을 만든다.",
  era: NEW,
}, ['#case-02 [data-case-step="4"]']);
await go("/customers/test-a-a01#judge", 1800);
await p.locator("[data-tour=visit-record]").click();
await wait(800);
const d = p.locator('[role="dialog"]').last();
await d.locator('[data-field="rx-warmth"] button').nth(2).click();
await d.locator('[data-field="rx-satisfaction"] button').nth(3).click();
await d.getByRole("textbox", { name: "고객 의견 (선택)" }).fill("검증용 예시 — 알맞게 따뜻했다고 하심");
await wait(300);
await shot("15", 8, "visit-reaction", {
  title: "방문 기록 안에서 고르는 제품 반응",
  what: "직원이 방문 기록을 적는 같은 창에서 제조 버전 · 따뜻함 · 만족 · 불편을 누른다. 반응을 지어내 채우지 않는다.",
  era: NEW,
}, [{ fromLoc: d.locator("[data-rnd-reaction]"), modal: true }]);
await d.getByRole("button", { name: "기록 저장" }).click();
await wait(1100);

// ⑨ 제품 개선 전후 비교 — 제안 승인 → 시험 채택 뒤
await go("/rnd", 1500);
const gap = p.locator('[data-suggestion="version_gap"]').first();
await gap.evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 120));
await gap.getByRole("button", { name: "승인", exact: true }).click();
await wait(500);
await p.getByRole("button", { name: "승인하고 반영" }).click();
await wait(900);
const newTrial = p.locator("#rnd-trials li[data-trial]").first();
await newTrial.getByRole("button", { name: "결과 적기 · 고치기" }).click();
await wait(500);
await p.locator('[data-field="trial-outcome"]').getByRole("radio", { name: "채택", exact: true }).click();
const resultBox = p.locator('[role="dialog"]').last().getByPlaceholder(/타는 시간/);
if (await resultBox.count()) await resultBox.first().fill("검증용 예시 — 미리 정한 비교 기준 3가지를 넘어 v2 를 표준으로 채택");
await p.getByRole("button", { name: "고친 내용 저장" }).click();
await wait(900);
await go("/rnd/compare", 1500);
await shot("16", 9, "before-after-result", {
  title: "개선 전후 — 나아졌나? / 무엇 때문인가?",
  what: "v1 → v2 의 만족 · 불편 변화와 같은 고객의 변화. 여러 조건이 함께 바뀌어 원인을 하나로 단정할 수 없다는 점도 그대로 적는다.",
  era: NEW,
}, ['[data-cmp-step="result"]']);
await shot("17", 9, "before-after-criteria", {
  title: "미리 정한 비교 기준과 판단이 어려운 점",
  what: "비교 전에 정한 기준(만족 0.5점 · 불편 15%p)과 표본 · 빠진 기록 · 기간 · 바뀐 조건 수를 점검한다.",
  era: NEW,
}, ['[data-cmp-step="input"] [data-cond-diff]', '[data-cmp-step="criteria"]']);
await shot("18", 9, "version-table", {
  title: "제조 버전별 고객 반응 나란히 보기",
  what: "버전마다 방문 수 · 만족 · 따뜻함 · 불편 건수, 30일 안 재방문.",
  era: NEW,
}, ["#cmp-table"]);

// ⑩ 지속적인 연구개발 및 사업 확대 가능성
await go("/rnd", 1500);
await shot("19", 10, "rnd-flow", {
  title: "제조조건 → 고객 반응 → 개선 과제 → 결과 비교 — 되풀이되는 연구 흐름",
  what: "제품 연구 화면의 8단계 흐름. 각 단계의 건수는 실제로 저장된 기록에서 센다.",
  era: NEW,
}, ["#flow"]);
await go("/briefing/pilot", 1300);
if (await p.locator("[data-pilot-start]").count()) {
  await p.locator("[data-pilot-start]").click();
  await wait(1200);
}
const rows = await p.locator("[data-pilot-row]").count();
await shot("20", 10, "pilot", {
  title: "현장 실증 도구 — 기존 방식 명단과 시스템 명단을 날짜별로 저장 · 비교",
  what: "실제 매장 실증을 위한 도구(개발 마감). 이 캡처는 검증용 가상 자료로 동작만 확인한 것이며, 실제 매장 실증 결과는 아직 0건이다.",
  era: NEW,
}, rows >= 3
  ? [{ from: "[data-pilot-counts]" }, { from: "[data-pilot-row]", to: "[data-pilot-row] >> nth=2" }]
  : ["[data-pilot-counts]"]);

// 끝 — 실제 자료로
await go("/proof", 900);
await p.getByRole("button", { name: "실제 자료로 돌아가기" }).click();
await wait(600);

const meta = {
  title: "정통대왕쑥뜸원 AX 기술검증 핵심 화면 (확대)",
  capturedAt: new Date().toISOString(),
  captureDate: today,
  program: { gitCommit: commit, uncommittedChanges: dirty, engineFile: "lib/scoring/priority.ts" },
  viewportWidth: WIDTH,
  deviceScaleFactor: 2,
  dataset: dataset ?? null,
  dataNote: "검증용 가상 자료(lib/env/verify-dataset.ts) — 실제 고객 자료와 분리, 연락처 없음, 서버로 보내지 않음",
  baseUrl: BASE,
  pageErrors: errors,
  shots,
};
writeFileSync(join(OUT, "key-shots.json"), JSON.stringify(meta, null, 2));

// ─────────────────────────────────────────────────────────────
// A4 세로 PDF — 한 장에 핵심 영역 하나(작은 것은 둘)
// ─────────────────────────────────────────────────────────────
const SECTIONS = [
  "기존 현장의 문제",
  "일반적인 관리방식의 한계",
  "고객별 복합조건 판단기술",
  "동일 조건에서 서로 다른 판단 결과",
  "판단근거 및 후속업무 생성",
  "126명 비교시험 결과",
  "기존 기술의 한계 및 개선계획",
  "쑥뜸 제조이력과 고객 반응의 연결",
  "제품 개선 전후 비교",
  "지속적인 연구개발 및 사업 확대 가능성",
];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const img = (f) => `data:image/png;base64,${readFileSync(join(OUT, f)).toString("base64")}`;
/** 본문 폭 182mm 기준 그림 높이(mm) — 칸이 둘이면 한 줄에 둘 */
const figH = (s) => {
  const w = s.cols === 2 ? 89 : 182;
  let h = 0;
  for (let i = 0; i < s.cssSizes.length; i += s.cols) {
    const row = s.cssSizes.slice(i, i + s.cols);
    h += Math.max(...row.map(([cw, ch]) => (ch / cw) * w)) + 2;
  }
  return Math.min(h, 215) + 34;
};
// A4 본문 182mm × 265mm — 짧은 그림 둘은 한 장에
const pages = [];
let cur = [];
let used = 0;
for (const s of shots) {
  const h = figH(s);
  if (cur.length && (used + h > 262 || cur.length === 2)) {
    pages.push(cur);
    cur = [];
    used = 0;
  }
  cur.push(s);
  used += h;
}
if (cur.length) pages.push(cur);

const figure = (s) => `
  <figure>
    <div class="cap-top"><span class="sec">${s.section}. ${esc(SECTIONS[s.section - 1])}</span><span class="no">그림 ${s.no}</span></div>
    <h2>${esc(s.title)}</h2>
    <div class="grid c${s.cols}">${s.files.map((f) => `<div class="frame"><img src="${img(f)}" /></div>`).join("")}</div>
    <figcaption>
      <p>${esc(s.what)}</p>
      <p class="meta"><b>구분</b> ${esc(s.era)} · <b>화면</b> ${esc(s.url)} · <b>자료</b> 검증용 가상 자료</p>
    </figcaption>
  </figure>`;

const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>AX 기술검증 핵심 화면</title>
<style>
  @page { size: A4 portrait; margin: 12mm 14mm 14mm; }
  * { box-sizing: border-box; }
  body { font-family: "Noto Sans CJK KR", "Noto Sans KR", "Apple SD Gothic Neo", sans-serif; color: #1c1917; margin: 0; font-size: 9.5pt; line-height: 1.5; }
  .page { break-after: page; display: flex; flex-direction: column; gap: 7mm; }
  .page:last-child { break-after: auto; }
  figure { margin: 0; break-inside: avoid; }
  .cap-top { display: flex; justify-content: space-between; font-size: 8pt; color: #0f766e; font-weight: 700; letter-spacing: .02em; }
  h2 { font-size: 12.5pt; margin: 1mm 0 2.5mm; line-height: 1.35; }
  .grid { display: grid; gap: 2mm; align-items: start; }
  .grid.c2 { grid-template-columns: 1fr 1fr; }
  .frame { border: 0.3mm solid #d6d3d1; border-radius: 2mm; overflow: hidden; background: #fff; }
  .frame img { display: block; width: 100%; max-height: 215mm; object-fit: contain; object-position: top left; }
  figcaption p { margin: 2mm 0 0; }
  .meta { font-size: 7.5pt; color: #57534e; }
  .cover h1 { font-size: 20pt; margin: 18mm 0 3mm; }
  .cover .sub { font-size: 11pt; color: #44403c; margin: 0 0 8mm; }
  .cover table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
  .cover td, .cover th { border-bottom: 0.2mm solid #e7e5e4; padding: 2mm 1.5mm; text-align: left; vertical-align: top; }
  .cover th { font-size: 8pt; color: #57534e; }
  .note { border: 0.3mm solid #e7e5e4; border-radius: 2mm; padding: 3mm 4mm; background: #fafaf9; font-size: 8.5pt; margin-top: 6mm; }
  .note li { margin: 1mm 0; }
</style></head><body>
<section class="page cover">
  <h1>AX 기술검증 핵심 화면</h1>
  <p class="sub">고객 이용기록 · 복합조건으로 관리 우선순위를 판단하고 실행 업무를 만드는 기술 — 실제 프로그램 화면의 핵심 영역 확대</p>
  <table>
    <tr><th>순서</th><th>내용</th><th>그림</th></tr>
    ${SECTIONS.map((t, i) => `<tr><td>${i + 1}</td><td>${esc(t)}</td><td>${shots.filter((s) => s.section === i + 1).map((s) => s.no).join(" · ")}</td></tr>`).join("")}
  </table>
  <div class="note"><ul>
    <li><b>실제 프로그램</b>을 브라우저로 띄워 찍었다. 보여주기용 화면을 따로 만들지 않았다. 찍은 날 ${today} · 프로그램 커밋 ${esc(commit)}${dirty ? " (작업 중 변경 있음)" : ""}.</li>
    <li><b>자료는 모두 검증용 가상 자료</b>다 (실제 고객 아님 · 연락처 없음 · 서버로 보내지 않음). 각 그림 맨 위의 노란 띠가 그 표시다(방문 기록 창 그림 15 는 창 뒤에 가려짐).</li>
    <li>그림은 실제 화면에서 <b>사각형으로 잘라 낸 것</b>이다. 화면 내용을 고치거나 덧붙이지 않았다. 조각이 여럿인 그림은 같은 화면의 다른 부분이다.</li>
    <li><b>기존 기술</b> = 판단 엔진(<code>lib/scoring/priority.ts</code>). 공식 접수일(2026-10-19) 전 구현, 2026-08-19 이후 바뀌지 않았다. 판단 과정을 펼쳐 보이는 화면 배치(기술 검증 화면 등)는 접수일 뒤 만든 것이고, 그 숫자는 바뀌지 않은 엔진이 계산한다.</li>
    <li><b>공식 접수일 뒤 고도화</b> = 제조이력 · 고객 반응 · 제품 연구 연계, 전후 비교, 현장 실증 도구. 각 그림에 구분을 적었다.</li>
    <li>현장 실증 결과(실제 매장)는 아직 0건이다. 가맹점 기능은 구현하지 않았다.</li>
  </ul></div>
</section>
${pages.map((pg) => `<section class="page">${pg.map(figure).join("")}</section>`).join("\n")}
</body></html>`;
writeFileSync(join(OUT, "key-shots-A4.html"), html);
const pp = await ctx.newPage();
await pp.setContent(html, { waitUntil: "load" });
await pp.pdf({ path: join(OUT, "key-shots-A4.pdf"), format: "A4", printBackground: true, preferCSSPageSize: true });
console.log(`\n${shots.length}장 → ${KEY} · PDF ${pages.length + 1}쪽 → ${join(OUT, "key-shots-A4.pdf")}`);
if (errors.length) console.log("페이지 오류:", errors);
await browser.close();
process.exit(errors.length ? 1 : 0);
