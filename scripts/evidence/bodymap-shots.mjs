/**
 * 인체 그림(케어 부위) 화면만 폰으로 찍는다 — PDF 자료용 몇 컷.
 *
 *   EVIDENCE_OUT=evidence/2026-12-11-bodymap-shots node scripts/evidence/bodymap-shots.mjs
 *
 * pdf-shots.mjs 와 같은 원칙:
 *  - 실제 프로그램을 「검증용 가상 자료」 로 띄워 찍는다(따로 그린 화면 아님). 글자 크기 「크게」.
 *  - 부위 기록은 이 검증 환경에서 실제로 눌러 남긴다 — 고객 상세에서 부위 고르기, 지난 방문 기록 「수정」 에서 부위 고르기.
 *  - 찍기 직전마다 실제 고객 이름 0건 검사, 검증용 고객 이름은 성만 남기고 흐리게(찍은 뒤 원래대로).
 * 결과(evidence/)는 저장소에 올리지 않는다.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launch, BASE } from "../../qa/lib.mjs";

const OUT = resolve(process.env.EVIDENCE_OUT || "evidence/bodymap-shots");
const DIR = join(OUT, "shots");
mkdirSync(DIR, { recursive: true });

const NAMES = (() => {
  const seg = readFileSync("lib/data/mock/seed.ts", "utf8").split("\n").slice(160, 290).join("\n");
  return [...new Set([...seg.matchAll(/name:\s*"([^"]+)"/g)].map((m) => m[1]))];
})();
if (NAMES.length < 10) throw new Error("실명 검사 목록을 읽지 못했습니다");
const VNAMES = [...readFileSync("lib/env/verify-names.ts", "utf8").matchAll(/^\s+"?(?:A\d\d|test-cus-\d)"?:\s*"([가-힣]{3})"/gm)].map((m) => m[1]);
if (VNAMES.length !== 28) throw new Error("검증용 이름 표를 읽지 못했습니다");
const A01 = readFileSync("lib/env/verify-names.ts", "utf8").match(/A01:\s*"([가-힣]{3})"/)[1];

const H = Math.round(844 * (1.31 / 1.1));
const browser = await launch();
const c = await browser.newContext({ viewport: { width: 390, height: H }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: "ko-KR", timezoneId: "Asia/Seoul" });
const q = await c.newPage();
const errors = [];
q.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
const wait = (ms) => q.waitForTimeout(ms);
const go = async (path, ms = 1500) => {
  await q.goto(BASE + path, { waitUntil: "networkidle" });
  await wait(ms);
};

let checked = 0, blurred = 0;
async function guard() {
  await wait(250);
  const r = await q.evaluate((names) => ({ hits: names.filter((n) => document.body.innerText.includes(n)).length, banner: !!document.querySelector("[data-verify-banner]") }), NAMES);
  if (r.hits) throw new Error(`실제 고객 이름이 화면에 보입니다 — 찍지 않습니다: ${q.url()}`);
  if (!r.banner) throw new Error(`「검증용 가상 자료」 띠가 없습니다: ${q.url()}`);
  const b = await q.evaluate((names) => {
    const re = new RegExp(names.join("|"), "g");
    const restore = (window.__nb = []);
    const vis = (el) => { const x = el.getBoundingClientRect(); return x.width > 0 && x.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
    const nodes = [];
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) { re.lastIndex = 0; if (!n.parentElement?.closest("script,style") && re.test(n.data)) nodes.push(n); }
    let count = 0; const left = [];
    for (const node of nodes) {
      const el = node.parentElement;
      if (el.closest("svg, option, select, textarea")) { if (vis(el)) left.push(node.data.slice(0, 20)); continue; }
      const data = node.data, ms = [...data.matchAll(re)];
      const px = Math.max(4, Math.round(parseFloat(getComputedStyle(el).fontSize) * 0.32));
      const added = []; let after = node;
      const put = (x) => { after.after(x); after = x; added.push(x); };
      node.data = data.slice(0, ms[0].index + 1);
      ms.forEach((m, i) => {
        const sp = document.createElement("span"); sp.style.filter = `blur(${px}px)`; sp.textContent = m[0].slice(1); put(sp);
        const end = m.index + m[0].length, next = i + 1 < ms.length ? ms[i + 1].index + 1 : data.length;
        if (next > end) put(document.createTextNode(data.slice(end, next)));
        count++;
      });
      restore.push({ node, data, added });
    }
    for (const f of document.querySelectorAll("input, select")) {
      const v = f.tagName === "SELECT" ? f.options[f.selectedIndex]?.text ?? "" : f.value;
      re.lastIndex = 0; if (re.test(v) && vis(f)) left.push(`입력칸: ${v.slice(0, 20)}`);
    }
    return { count, left };
  }, VNAMES);
  if (b.left.length) throw new Error(`흐리지 못한 이름: ${b.left.join(" | ")}`);
  blurred += b.count; checked++;
}
const unblur = () => q.evaluate(() => { for (const { node, data, added } of (window.__nb || []).reverse()) { added.forEach((x) => x.remove()); node.data = data; } window.__nb = []; });
async function toastGone() {
  for (let i = 0; i < 50; i++) { if (!(await q.evaluate(() => document.querySelector('div[aria-live="polite"]')?.children.length ?? 0))) return; await wait(200); }
}
/** 요소 위끝을 머리 띠 바로 아래로 */
async function bring(loc, extra = 10) {
  const top = await q.evaluate(() => { let b = 0; for (const el of document.querySelectorAll("body *")) { const cs = getComputedStyle(el); if (cs.position !== "sticky" && cs.position !== "fixed") continue; const r = el.getBoundingClientRect(); if (r.top < 200 && r.height > 0 && r.height < 260 && r.width > innerWidth * 0.5) b = Math.max(b, r.bottom); } return b; });
  await loc.evaluate((e, o) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - o), top + extra);
  await wait(400);
}
const shots = [];
async function shot(no, file, title, caption, { el } = {}) {
  await toastGone();
  await guard();
  const path = join(DIR, `${no}_${file}_모바일.png`);
  if (el) await el.screenshot({ path });
  else await q.screenshot({ path });
  await unblur();
  shots.push({ no, file: `shots/${no}_${file}_모바일.png`, title, caption });
  console.log(`✓ ${no} ${file}`);
}

// ── 검증용 가상 자료로 ──
await go("/", 900);
await q.evaluate(() => localStorage.setItem("jt-backup-snooze", new Date().toISOString().slice(0, 10)));
await go("/proof", 1500);
const enter = q.getByRole("button", { name: "검증용 가상 자료로 화면 보기" });
await enter.scrollIntoViewIfNeeded();
await enter.click();
await wait(1400);
if (!(await q.locator("[data-verify-banner]").count())) throw new Error("검증용 환경으로 들어가지 못했습니다");
const fontScale = await q.evaluate(() => document.documentElement.dataset.fontScale);
if (fontScale !== "large") throw new Error(`글자 크기가 「크게」 가 아닙니다: ${fontScale}`);
const id = await q.evaluate((n) => JSON.parse(localStorage.getItem("jeongtong-ax-verify-v1")).customers.find((c) => c.name === n)?.id, A01);
if (!id) throw new Error("A01 고객을 찾지 못했습니다");

const openFold = async (fid) => {
  const f = q.locator(`[data-fold="${fid}"]`).first();
  await f.scrollIntoViewIfNeeded();
  if ((await f.getAttribute("data-open")) === "false") { await f.locator("button[aria-controls]").first().click(); await wait(500); }
  return f;
};
const pick = async (scope, labels) => {
  for (const l of labels) { await scope.getByRole("button", { name: l, exact: true }).first().click(); await wait(150); }
};

// ── 1 · 2. 고객 상세 — 주요 케어 부위 고르기 → 저장 ──
await go(`/customers/${id}`, 1600);
let fold = await openFold("detail-bodymap");
await fold.getByRole("button", { name: /부위 고르기|부위 수정/ }).first().click();
await wait(500);
await pick(fold, ["목/어깨", "허리", "무릎"]);
await bring(fold);
await shot("01", "고객상세_주요케어부위_고르기", "고객 상세 — 「주요 케어 부위」 를 인체 그림에서 고른다",
  "사람 그림(앞면 · 뒷면)이나 아래 부위 단추를 누르면 그 자리가 칠해진다. 고객이 평소 어느 부위를 원하는지 직원이 폰에서 바로 남긴다.");
await fold.getByRole("button", { name: "저장", exact: true }).click();
await wait(700);
await bring(fold);
await shot("02", "고객상세_주요케어부위_저장후", "저장 뒤 — 이 고객이 평소 원하는 부위가 그림으로 남는다",
  "고객 상세에 들어오면 직원 누구나 「이 분은 목/어깨 · 허리 · 무릎」 을 그림으로 바로 본다. 읽을 때는 고른 부위만 보인다.");

// ── 3. 방문 기록 창 — 이번 회차 케어 부위(평소 부위가 미리 골라져 있음) ──
const newVisit = q.getByRole("button", { name: /방문 · 상담 기록/ }).first();
await newVisit.scrollIntoViewIfNeeded();
await newVisit.click();
await wait(900);
const dlg = q.getByRole("dialog").last();
const partsLabel = dlg.getByText("이번 회차 케어 부위", { exact: true }).first();
await partsLabel.evaluate((e) => e.scrollIntoView({ block: "start" }));
await wait(400);
await shot("03", "방문기록_이번회차케어부위", "방문 기록 창 — 「이번 회차 케어 부위」",
  "방문을 적을 때 그 고객이 평소 원하는 부위가 미리 골라져 있다. 실제로 케어한 부위만 고치면 된다. 무릎처럼 좌우가 있는 부위는 좌 / 양쪽 / 우 를 고른다.");
await dlg.getByRole("button", { name: "취소", exact: true }).last().click().catch(async () => { await q.keyboard.press("Escape"); });
await wait(600);

// ── 지난 방문 기록에 실제 케어 부위를 적는다(기록 「수정」) ──
const plan = [["목/어깨", "허리", "등"], ["목/어깨", "허리"], ["목/어깨"], ["목/어깨", "허리", "무릎"], ["목/어깨", "허리"]];
fold = await openFold("detail-history");
const edits = fold.getByRole("button", { name: /기록 수정$/ });
const n = Math.min(await edits.count(), plan.length);
for (let i = 0; i < n; i++) {
  await fold.getByRole("button", { name: /기록 수정$/ }).nth(i).click();
  await wait(800);
  const d = q.getByRole("dialog").last();
  await pick(d, plan[i]);
  await d.getByRole("button", { name: "수정 저장" }).click();
  await wait(800);
  await toastGone();
}
console.log(`지난 방문 ${n}건에 부위 기록`);

// ── 4. 케어 리포트 — 집중 관리해 온 부위 ──
await q.evaluate(() => window.scrollTo(0, 0));
await wait(300);
await q.getByRole("button", { name: "케어 리포트" }).first().click();
await wait(1000);
const rep = q.getByRole("dialog").last();
const head = rep.getByText("집중 관리해 온 부위", { exact: true }).first();
await head.evaluate((e) => e.scrollIntoView({ block: "center" }));
await wait(500);
await shot("04", "케어리포트_집중관리부위", "케어 리포트 — 「집중 관리해 온 부위」",
  "방문 기록에 남긴 부위를 세어 많이 한 순서로 막대를 그린다. 고객과 함께 보고 인쇄할 수 있는 한 장. (횟수는 검증 환경에서 지난 방문 5건에 부위를 적어 넣은 결과)");
await q.keyboard.press("Escape");
await wait(500);

// ── 5. 방문 · 이용 이력 — 방문마다 남은 부위 ──
await go(`/customers/${id}`, 1500);
fold = await openFold("detail-history");
await bring(fold);
await shot("05", "방문이력_회차별케어부위", "방문 · 이용 이력 — 회차마다 케어한 부위",
  "방문 기록마다 그날 케어한 부위가 함께 남는다. 다음 방문 때 「지난번엔 어디를 했는지」 를 바로 본다.");

const meta = {
  title: "인체 그림(케어 부위) 화면 — 폰",
  capturedAt: new Date().toISOString(),
  device: "폰 390px · 3배 해상도 · 글자 크기 「크게」",
  data: "검증용 가상 자료(실제 고객 자료와 분리). 부위 기록은 이 검증 환경에서 실제로 눌러 남긴 것(실제 매장 기록 아님).",
  realNameCheck: { screensChecked: checked, hits: 0 },
  nameBlur: blurred,
  pageErrors: errors,
  shots,
};
writeFileSync(join(OUT, "shots.json"), JSON.stringify(meta, null, 2));

// ── A4 세로 PDF 한 장짜리 묶음 — 한 쪽에 폰 화면 둘 ──
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const card = (s) => `<figure><div class="ph"><img src="${s.file}"></div><figcaption><b>${s.no}</b> ${esc(s.title)}<span>${esc(s.caption)}</span></figcaption></figure>`;
const pages = [];
for (let i = 0; i < shots.length; i += 2) pages.push(shots.slice(i, i + 2));
const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
  @page{size:A4;margin:12mm 13mm}
  body{font-family:"Pretendard","Noto Sans KR",sans-serif;color:#1f2a29;margin:0}
  .pg{page-break-after:always;display:flex;flex-direction:column;height:272mm}
  .pg:last-child{page-break-after:auto}
  .pg.first figure{width:70mm}
  header h1{font-size:19pt;margin:0 0 2mm} header p{font-size:9pt;color:#5b6765;margin:0 0 1mm;line-height:1.5}
  .row{flex:1;display:flex;gap:8mm;justify-content:center;align-items:flex-start;margin-top:5mm;min-height:0}
  figure{margin:0;width:84mm;display:flex;flex-direction:column}
  .ph{border:1px solid #d9d4c7;border-radius:5mm;overflow:hidden;background:#fff}
  .ph img{display:block;width:100%}
  figcaption{font-size:9.5pt;font-weight:700;margin-top:3mm;line-height:1.45}
  figcaption b{display:inline-block;background:#0f5f5c;color:#fff;border-radius:3px;padding:0 5px;margin-right:4px}
  figcaption span{display:block;font-weight:400;font-size:8.6pt;color:#4d5957;margin-top:1mm}
  .foot{font-size:7.5pt;color:#8a9391;border-top:1px solid #e4dfd3;padding-top:2mm;margin-top:3mm}
</style></head><body>${pages
  .map(
    (ps, i) => `<section class="pg${i === 0 ? " first" : ""}">${
      i === 0
        ? `<header><h1>인체 그림 화면 — 고객이 원하는 부위 · 많이 케어한 부위</h1>
           <p>정통대왕쑥뜸원 AX 실제 프로그램 · 직원이 폰으로 쓰는 화면 · 390px(3배 해상도) · 글자 크기 「크게」</p>
           <p>「검증용 가상 자료」 로 찍었습니다(실제 고객 자료와 분리). 고객 이름은 지어낸 이름이며 성만 남기고 흐리게 했습니다. 부위 기록은 이 검증 환경에서 직접 눌러 남긴 것으로, 실제 매장 기록이 아닙니다.</p></header>`
        : ""
    }<div class="row">${ps.map(card).join("")}</div><div class="foot">인체 그림 화면 · ${i + 1} / ${pages.length} · 검증용 가상 자료 · 실제 고객 이름 0건 자동 검사</div></section>`,
  )
  .join("")}</body></html>`;
writeFileSync(join(OUT, "sheet.html"), html);
const pp = await browser.newPage();
await pp.goto("file://" + join(OUT, "sheet.html"), { waitUntil: "load" });
await pp.waitForTimeout(500);
const pdf = join(OUT, "인체그림화면_폰_A4.pdf");
await pp.pdf({ path: pdf, format: "A4", printBackground: true, preferCSSPageSize: true });
console.log(`✓ ${pdf}`);
console.log(`${shots.length}컷 · 실명 검사 ${checked}회 0건 · 이름 흐림 ${blurred}곳 · 오류 ${errors.length}`);
await browser.close();
