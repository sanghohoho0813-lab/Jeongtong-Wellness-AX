/**
 * PDF 편집용 실제 화면 묶음 — 전체 화면 + 핵심 영역 확대 (PC · 폰)
 * ====================================================================
 *
 * 【개발 마감 뒤 · 2026-12-11 · 앱 코드는 바꾸지 않는다】
 *
 * key-shots.mjs 가 「기술 검증 화면」 안의 핵심 영역만 잘랐다면, 이 스크립트는 **실제 업무 화면**
 * (대시보드 · 실행 브리핑 · 고객 상세 · 처리 · 방문 기록 · 현장 실증 · 제품 연구 · 지점 · 권한)을
 * 사람이 쓰는 순서대로 눌러 가며 찍는다. 편집자가 골라 넣기 쉽게
 *
 *   번호_기능_목적_기기_full|crop.png      예) 05_실행브리핑_우선순위명단_PC_full.png
 *
 * 로 남기고, 그림마다 카테고리 · 역할 · 핵심 메시지 · 추천 캡션 · 배치 · 준비 상태를 shots.json 에 적는다.
 * 고르기용 시트 · 배치 시안 같은 편집 문서는 이 shots.json 을 읽어 따로 만든다(이 스크립트는 찍기만 한다).
 *
 *   준비   NEXT_PUBLIC_DEMO_MODE=1 npm run build && NEXT_PUBLIC_DEMO_MODE=1 npx next start -p 4402
 *   실행   EVIDENCE_OUT=경로 node scripts/evidence/pdf-shots.mjs
 *
 * 지키는 것
 * ---------
 * - 모든 업무 화면은 「검증용 가상 자료」 환경에서 찍는다(실제 고객 자료와 분리 · 연락처 없음 · 서버로 안 보냄).
 *   그림 맨 위에 그 띠가 함께 찍힌다. 띠가 없으면 찍지 않고 멈춘다.
 * - 실제 고객 이름(견본 자료의 실명부)이 화면 글자에 한 번이라도 보이면 찍지 않고 멈춘다.
 *   이름은 파일에서 읽어 비교만 하고, 어디에도 적거나 출력하지 않는다.
 * - 처리 · 반응 · 실증 결과는 이 환경 안에서 버튼을 실제로 눌러 생긴 것이다. 실제 매장 기록이 아니다.
 * - 화면을 고치지 않는다(글자 · 색 · 숨김 없음). 실제 화면에서 사각형으로 잘라 낼 뿐이다.
 *   단 하나의 예외 — 검증용 고객 이름(지어낸 이름)은 성만 남기고 이름 두 글자를 찍는 순간에만 흐리게 한다
 *   (김○○). 찍고 나면 화면 글자를 원래대로 돌려놓는다. 흐리지 않은 이름이 남아 있으면 찍지 않고 멈춘다.
 *
 * evidence/ 는 .gitignore 에 있다. 같은 명령으로 언제든 다시 만들 수 있다.
 */
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { launch, BASE } from "../../qa/lib.mjs";

const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
const OUT = resolve(process.env.EVIDENCE_OUT || join("evidence", `${today}-pdf-shots`));
const DIR = join(OUT, "shots");
mkdirSync(DIR, { recursive: true });
const W = 1440;
// 검증용 환경은 글자 크기 「크게」(1.31) 로 연다 — 「기본」(1.10) 때와 같은 내용이 한 장에 들어오도록
// 전체 화면 · 폰 · 옆 메뉴 컷의 세로 길이를 글자가 커진 만큼(약 1.19배) 늘린다. 확대 컷은 영역 크기대로라 그대로.
const FS = 1.31 / 1.1;
const tall = (h) => Math.round(h * FS);

const git = (cmd) => {
  try {
    return execSync(`git ${cmd}`, { encoding: "utf8" }).trim();
  } catch {
    return "";
  }
};
const commit = git("rev-parse --short HEAD");
const dirty = git("status --porcelain -- app components lib").length > 0;

// 견본 자료(seed.ts)의 실명부 구간에서 이름만 읽는다 — 비교에만 쓰고 출력하지 않는다
const NAMES = (() => {
  const seg = readFileSync("lib/data/mock/seed.ts", "utf8").split("\n").slice(160, 290).join("\n");
  return [...new Set([...seg.matchAll(/name:\s*"([^"]+)"/g)].map((m) => m[1]))];
})();
if (NAMES.length < 10) throw new Error("실명 검사 목록을 읽지 못했습니다 — 검사 없이는 찍지 않습니다");

// 검증용 고객의 화면 이름(지어낸 이름) — 번호 ↔ 이름 표(lib/env/verify-names.ts)에서 읽는다
const VNAME = (() => {
  const src = readFileSync("lib/env/verify-names.ts", "utf8");
  const map = {};
  for (const m of src.matchAll(/^\s+"?(A\d\d|test-cus-\d)"?:\s*"([가-힣]{3})"/gm)) map[m[1].replace(/^test-cus-(\d)$/, "T0$1")] = m[2];
  return map;
})();
if (Object.keys(VNAME).length !== 28) throw new Error(`검증용 고객 이름 표를 읽지 못했습니다 (${Object.keys(VNAME).length}/28)`);
const VNAMES = Object.values(VNAME);
/** 화면에서 찾을 때 — 번호(A01 · T01)의 이름 */
const nm = (code) => VNAME[code] ?? (() => { throw new Error(`이름 표에 없는 번호: ${code}`); })();
/** 글(캡션 · 설명)에 적을 때 — 성만 남기고 가린 이름 (김○○) */
const masked = (code) => nm(code)[0] + "○○";
/** 글 속 「검증고객 A01」 · 「시험고객 01」 · 「A01」 을 가린 이름으로 */
const humanize = (t) =>
  typeof t !== "string"
    ? t
    : t
        .replace(/검증고객 (A\d\d)/g, (_, c) => `${masked(c)} 고객`)
        .replace(/시험고객 (\d\d)/g, (_, n) => `${masked(`T${n}`)} 고객`)
        .replace(/(?<![A-Za-z0-9_])A(\d\d)(?![0-9])/g, (_, n) => masked(`A${n}`));

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: W, height: 900 }, deviceScaleFactor: 2, locale: "ko-KR", timezoneId: "Asia/Seoul", acceptDownloads: true });
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
const wait = (ms, page = p) => page.waitForTimeout(ms);
async function go(path, ms = 1400) {
  await p.goto(BASE + path, { waitUntil: "networkidle" });
  await wait(ms);
}

/** 알림(토스트)이 사라질 때까지 — 그림에 겹치지 않게 */
async function toastGone(page = p) {
  for (let i = 0; i < 50; i++) {
    const n = await page.evaluate(() => document.querySelector('div[aria-live="polite"]')?.children.length ?? 0);
    if (!n) return;
    await page.waitForTimeout(200);
  }
}
/** 찍기 전 검사 — 실제 고객 이름 0건 · 검증용 가상 자료 띠 */
let checked = 0;
async function guard(page = p, { banner = true } = {}) {
  // 마우스가 정보(i) 단추 위에 남아 있으면 풀이 말풍선이 그림을 가린다 — 왼쪽 위 구석으로 치운다
  await page.mouse.move(1, 1);
  await page.waitForTimeout(250);
  const r = await page.evaluate(
    (names) => ({
      hits: names.filter((n) => document.body.innerText.includes(n)).length,
      banner: !!document.querySelector("[data-verify-banner]"),
    }),
    NAMES,
  );
  if (r.hits) throw new Error(`실제 고객 이름이 화면에 보입니다 (${r.hits}건) — 찍지 않습니다: ${page.url()}`);
  if (banner && !r.banner) throw new Error(`「검증용 가상 자료」 띠가 없습니다 — 찍지 않습니다: ${page.url()}`);
  await blurOn(page);
  checked++;
}

/**
 * 이름 가리기 — 검증용 고객 이름(성 + 이름 두 글자)에서 이름 두 글자만 흐리게.
 * 글자 마디(text node)는 그대로 두고 뒤에 흐린 조각을 잠깐 붙였다가, 찍은 뒤 blurOff 로 원래대로 되돌린다
 * (React 가 쥐고 있는 글자 마디가 바뀌지 않게). 흐리지 못한 이름이 하나라도 보이면 찍지 않고 멈춘다.
 */
let blurred = 0;
async function blurOn(page) {
  const r = await page.evaluate((names) => {
    const re = new RegExp(names.join("|"), "g");
    const restore = (window.__nameBlurRestore = window.__nameBlurRestore || []);
    const visible = (el) => {
      if (!el) return false;
      const b = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return b.width > 0 && b.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05;
    };
    const nodes = [];
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (n.parentElement?.closest("script, style, [data-name-blur]")) continue;
      re.lastIndex = 0;
      if (re.test(n.data)) nodes.push(n);
    }
    let count = 0;
    const left = [];
    for (const node of nodes) {
      const el = node.parentElement;
      if (el.closest("svg, option, select, textarea")) {
        if (visible(el)) left.push(`${el.tagName.toLowerCase()}: ${node.data.slice(0, 30)}`);
        continue;
      }
      const data = node.data;
      const ms = [...data.matchAll(re)];
      const px = Math.max(4, Math.round(parseFloat(getComputedStyle(el).fontSize) * 0.32));
      const added = [];
      let after = node;
      const put = (x) => {
        after.after(x);
        after = x;
        added.push(x);
      };
      node.data = data.slice(0, ms[0].index + 1);
      ms.forEach((m, i) => {
        const sp = document.createElement("span");
        sp.setAttribute("data-name-blur", "");
        sp.style.filter = `blur(${px}px)`;
        sp.textContent = m[0].slice(1);
        put(sp);
        const end = m.index + m[0].length;
        const next = i + 1 < ms.length ? ms[i + 1].index + 1 : data.length;
        if (next > end) put(document.createTextNode(data.slice(end, next)));
        count++;
      });
      restore.push({ node, data, added });
    }
    // 고르기 칸 · 한 줄 입력칸에 보이는 이름 — 글자 마디가 없어 감쌀 수 없으므로,
    // 같은 글꼴로 이름 두 글자 자리를 재서 그 위에 「같은 바탕 + 흐린 같은 글자」 조각을 잠깐 얹는다
    const ov = (window.__nameBlurOverlays = window.__nameBlurOverlays || []);
    const ctx2d = document.createElement("canvas").getContext("2d");
    for (const f of document.querySelectorAll("input, textarea, select")) {
      const v = f.tagName === "SELECT" ? f.options[f.selectedIndex]?.text ?? "" : f.value;
      re.lastIndex = 0;
      const ms = [...v.matchAll(re)];
      if (!ms.length || !visible(f)) continue;
      if (f.tagName === "TEXTAREA" || (f.tagName === "INPUT" && f.scrollLeft > 0)) {
        left.push(`${f.tagName.toLowerCase()} 값: ${v.slice(0, 30)}`);
        continue;
      }
      const cs = getComputedStyle(f);
      ctx2d.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const r = f.getBoundingClientRect();
      const x0 = r.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft) + parseFloat(cs.textIndent || "0");
      const bg = cs.backgroundColor && cs.backgroundColor !== "rgba(0, 0, 0, 0)" ? cs.backgroundColor : getComputedStyle(document.body).backgroundColor;
      const px = Math.max(4, Math.round(parseFloat(cs.fontSize) * 0.32));
      for (const m of ms) {
        const x = x0 + ctx2d.measureText(v.slice(0, m.index + 1)).width;
        const w = ctx2d.measureText(m[0].slice(1)).width;
        const d = document.createElement("div");
        d.setAttribute("data-name-blur-overlay", "");
        Object.assign(d.style, {
          position: "fixed", left: `${x - 1}px`, top: `${r.top + parseFloat(cs.borderTopWidth) + 1}px`,
          width: `${w + 4}px`, height: `${r.height - parseFloat(cs.borderTopWidth) - parseFloat(cs.borderBottomWidth) - 2}px`,
          background: bg, zIndex: "2147483647", pointerEvents: "none", display: "flex", alignItems: "center", overflow: "hidden",
        });
        const t = document.createElement("span");
        Object.assign(t.style, { font: ctx2d.font, color: cs.color, filter: `blur(${px}px)`, whiteSpace: "pre", paddingLeft: "1px" });
        t.textContent = m[0].slice(1);
        d.appendChild(t);
        document.body.appendChild(d);
        ov.push(d);
        count++;
      }
    }
    return { count, left };
  }, VNAMES);
  if (r.left.length) throw new Error(`흐리지 못한 이름이 보입니다 — 찍지 않습니다: ${page.url()} :: ${r.left.join(" | ")}`);
  blurred += r.count;
}
async function blurOff(page) {
  await page.evaluate(() => {
    for (const { node, data, added } of (window.__nameBlurRestore || []).reverse()) {
      added.forEach((x) => x.remove());
      node.data = data;
    }
    window.__nameBlurRestore = [];
    (window.__nameBlurOverlays || []).forEach((d) => d.remove());
    window.__nameBlurOverlays = [];
  });
}
/** 화면 위에 붙어 있는 넓은 띠(머리 · 검증 띠)의 아래 끝 */
const stickyBottom = (page = p) =>
  page.evaluate(() => {
    let b = 0;
    for (const el of document.querySelectorAll("body *")) {
      const cs = getComputedStyle(el);
      if (cs.position !== "sticky" && cs.position !== "fixed") continue;
      const r = el.getBoundingClientRect();
      if (r.top < 200 && r.height > 0 && r.height < 260 && r.width > window.innerWidth * 0.5) b = Math.max(b, r.bottom);
    }
    return b;
  });
/** 요소(또는 높이가 minH 이상인 조상)에 data-shot 표시 — 화면은 그대로, 자를 곳만 정한다 */
async function mark(sel, name, { text, minH = 0, nth = 0 } = {}) {
  await p.evaluate(
    ({ sel, name, text, minH, nth }) => {
      const all = [...document.querySelectorAll(sel)].filter((e) => !text || e.textContent.includes(text));
      // 글자로 찾을 때는 그 글자를 품은 가장 안쪽 요소부터 (바깥 틀이 먼저 걸리지 않게)
      if (text) all.sort((a, b) => a.textContent.length - b.textContent.length);
      let el = all[nth];
      if (!el) throw new Error(`mark: ${sel} ${text ?? ""}`);
      while (minH && el.parentElement && el.getBoundingClientRect().height < minH) el = el.parentElement;
      document.querySelectorAll(`[data-shot="${name}"]`).forEach((x) => x.removeAttribute("data-shot"));
      el.setAttribute("data-shot", name);
    },
    { sel, name, text, minH, nth },
  );
  return `[data-shot="${name}"]`;
}
async function scrollUnder(page, loc, extra = 14) {
  const off = (await stickyBottom(page)) + extra;
  await loc.evaluate((e, o) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - o), off);
  await page.waitForTimeout(350);
}
/** 처리완료 칸의 다음 관리 예정일 — 지난 예정일이 그대로 보이지 않게 「1주 뒤」 를 실제로 눌러 고른다 */
async function pickNextWeek(card) {
  const toggle = card.locator("button[aria-expanded]").filter({ hasText: "변경" }).first();
  if (!(await toggle.count())) return;
  await toggle.click();
  await card.page().waitForTimeout(250);
  const week = card.getByRole("button", { name: "1주 뒤", exact: true }).first();
  await week.evaluate((e) => e.scrollIntoView({ block: "center", inline: "center" }));
  await card.page().waitForTimeout(250);
  await week.click();
  await card.page().waitForTimeout(200);
  const close = card.locator("button[aria-expanded]").filter({ hasText: "닫기" }).first();
  if (await close.count()) {
    await close.evaluate((e) => e.scrollIntoView({ block: "center" }));
    await close.click();
  }
  await card.page().waitForTimeout(250);
}
/** 접힌 칸(Fold) 펴기 */
async function openFold(id) {
  const f = p.locator(`[data-fold="${id}"]`).first();
  if ((await f.getAttribute("data-open")) === "false") {
    await f.locator("button[aria-controls]").first().click();
    await wait(450);
  }
}

// ─────────────────────────────────────────────────────────────
// 기록
// ─────────────────────────────────────────────────────────────
const CAT = {
  A: "A. 전체 기술을 한눈에",
  B: "B. 기존 산업 문제 → 해결",
  C: "C. 자동 판단이 실제로 작동",
  D: "D. 현장 실증 · 검증",
  E: "E. 제품 연구개발(R&D) 연결",
  F: "F. 확장성 · 권한 · 표준화",
};
const ERA = {
  OLD: "기존 기술 — 판단 엔진은 공식 접수일(2026-10-19) 전 구현, 2026-08-19 이후 변경 없음",
  OLD_UI: "접수일 전 구축된 화면 (화면 다듬기는 접수일 뒤)",
  VIEW: "기존 판단 엔진의 계산을 펼쳐 보인 화면 — 화면은 접수일 뒤(2026-12-10) 추가",
  NEW: "공식 접수일 뒤 고도화 (2026-12-10 ~ 12-11)",
};
const shots = [];
const fileOf = (m) => `${m.no}_${m.func}_${m.purpose}_${m.dev}_${m.kind}.png`;
function save(m, file, size, url) {
  for (const k of ["title", "msg", "caption", "aux", "prep"]) m = { ...m, [k]: humanize(m[k]) };
  shots.push({ ...m, cat: CAT[m.cat], catKey: m.cat, era: ERA[m.era] ?? m.era, file: `shots/${file}`, cssSize: size, url, capturedAt: new Date().toISOString() });
  console.log(`✓ ${file} — ${size.join("×")}`);
}

/** PC 전체 화면 — 브라우저 창 그대로 (옆 메뉴 · 검증 띠 포함) */
async function pcFull(m, { focus, height = 900 } = {}) {
  m = { ...m, dev: "PC", kind: "full" };
  height = tall(height);
  await p.setViewportSize({ width: W, height });
  await wait(450);
  if (focus) await scrollUnder(p, p.locator(focus).first());
  else await p.evaluate(() => window.scrollTo(0, 0));
  await wait(250);
  await toastGone();
  await guard(p, { banner: m.banner !== false });
  const file = fileOf(m);
  await p.screenshot({ path: join(DIR, file) });
  await blurOff(p);
  save(m, file, [W, height], new URL(p.url()).pathname + new URL(p.url()).hash);
  await p.setViewportSize({ width: W, height: 900 });
}

/**
 * PC 확대 — 본문 칸 폭으로, 맨 위에 「검증용 가상 자료」 띠를 붙여 핵심 영역만 자른다.
 *   from  자를 영역(위 끝) · to 있으면 그 영역 아래 끝(toEdge "top" 이면 위 끝)까지
 *   modal 창(dialog)만 자른다 (띠 없음 — 창이 화면 가운데 떠 있다)
 */
async function pcCrop(m, { from, nth = 0, to, toNth = 0, toEdge, modal = false, pad = 16 } = {}) {
  m = { ...m, dev: "PC", kind: "crop" };
  const a0 = p.locator(from).nth(nth);
  const z0 = to ? p.locator(to).nth(toNth) : null;
  const measure = async () => {
    const a = await a0.boundingBox();
    if (!a) throw new Error(`영역을 찾지 못했습니다: ${from}`);
    const z = z0 ? await z0.boundingBox() : null;
    const bottom = z ? (toEdge === "top" ? z.y : z.y + z.height) : a.y + a.height;
    return { a, top: a.y, bottom };
  };
  const m0 = await measure();
  const span = Math.ceil(m0.bottom - m0.top);
  // 페이지 맨 끝에 가까운 영역은 창이 크면 더 내려가지 않아 위쪽 다른 칸이 끼어든다 —
  // 창 높이를 「위 띠 + 영역 + 여백」 에 맞추면 띠 바로 아래로 올라온다 (모달은 화면 가운데라 넉넉히)
  let vh = Math.min(1300, Math.max(900, span + 360));
  if (!modal) {
    const geo = await a0.evaluate((e) => ({ top: e.getBoundingClientRect().top + window.scrollY, doc: document.documentElement.scrollHeight }));
    const bannerH = (await p.locator("[data-verify-banner]").first().boundingBox())?.height ?? 48;
    const fit = Math.ceil(geo.doc - (geo.top - bannerH - pad)); // 이보다 크면 영역이 띠 바로 아래까지 못 올라온다
    vh = Math.min(7600, Math.max(360, Math.min(fit, span + 2 * pad + 420)));
  }
  await p.setViewportSize({ width: W, height: vh });
  await wait(450);
  if (!modal) await scrollUnder(p, a0, pad);
  await toastGone();
  await guard(p, { banner: !modal && m.banner !== false });
  const r = await measure();
  let clip;
  if (modal) {
    clip = { x: Math.max(0, r.a.x - pad), y: Math.max(0, r.a.y - pad), width: r.a.width + pad * 2, height: r.bottom - r.a.y + pad * 2 };
  } else {
    const b = await p.locator("[data-verify-banner]").first().boundingBox();
    const x0 = b ? b.x : 0;
    const x1 = b ? b.x + b.width : W;
    const y0 = b ? b.y : Math.max(0, r.top - pad);
    clip = { x: x0, y: y0, width: x1 - x0, height: r.bottom + (toEdge === "top" ? -2 : pad) - y0 };
  }
  const file = fileOf(m);
  await p.screenshot({ path: join(DIR, file), clip });
  await blurOff(p);
  save(m, file, [Math.round(clip.width), Math.round(clip.height)], new URL(p.url()).pathname + new URL(p.url()).hash);
  await p.setViewportSize({ width: W, height: 900 });
}

/** 판단 과정 아래쪽(⑤ 판단 결과 · 그래서 할 일 · ⑥ 처리 후 변화)만 — 87 → 36 → 0 을 세 칸으로 쌓을 때 */
async function judgeTail(m) {
  const from = await mark('[data-fold="detail-judge"] *', "judge-tail", { text: "조건마다 붙은 점수의 합", minH: 60 });
  await pcCrop(m, { from, to: '[data-fold="detail-judge"]' });
}
/** PC 옆 메뉴만 (권한 비교) */
async function pcSidebar(m) {
  m = { ...m, dev: "PC", kind: "crop" };
  await p.setViewportSize({ width: W, height: tall(900) });
  await p.evaluate(() => window.scrollTo(0, 0));
  await wait(400);
  await toastGone();
  await guard(p);
  const right = await p.evaluate(() => {
    let r = 0;
    for (const el of document.querySelectorAll("body *")) {
      const cs = getComputedStyle(el);
      if (cs.position !== "fixed" && cs.position !== "sticky") continue;
      const b = el.getBoundingClientRect();
      if (b.left <= 1 && b.width < 420 && b.height > 400) r = Math.max(r, b.right);
    }
    return Math.ceil(r);
  });
  if (!right) throw new Error("옆 메뉴를 찾지 못했습니다");
  const file = fileOf(m);
  await p.screenshot({ path: join(DIR, file), clip: { x: 0, y: 0, width: right, height: tall(900) } });
  await blurOff(p);
  save(m, file, [right, tall(900)], new URL(p.url()).pathname);
  await p.setViewportSize({ width: W, height: 900 });
}

/** 폰 화면 — 같은 기기 저장소(검증 칸)를 그대로 옮긴 새 창. 폰 창에서 누른 것은 PC 쪽에 남지 않는다 */
async function phone(m, path, { focus, prepare, height = 844, extra = 12 } = {}) {
  m = { ...m, dev: "모바일", kind: "full" };
  height = tall(height);
  const state = await p.evaluate(() => ({ ...localStorage }));
  const c = await browser.newContext({ viewport: { width: 390, height }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  await c.addInitScript((s) => {
    if (sessionStorage.getItem("__seeded")) return;
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
    sessionStorage.setItem("jeongtong-ax-verify-on", "1");
    sessionStorage.setItem("__seeded", "1");
  }, state);
  const q = await c.newPage();
  q.on("pageerror", (e) => errors.push(`[phone] ${String(e).slice(0, 180)}`));
  await q.goto(BASE + path, { waitUntil: "networkidle" });
  await q.waitForTimeout(1600);
  if (prepare) await prepare(q);
  if (focus) await scrollUnder(q, q.locator(focus).first(), extra);
  await toastGone(q);
  await guard(q);
  const file = fileOf(m);
  await q.screenshot({ path: join(DIR, file) });
  await blurOff(q);
  save(m, file, [390, height], path);
  await c.close();
}

// ─────────────────────────────────────────────────────────────
// 0. 시작 — 새 브라우저 → 검증용 가상 자료
// ─────────────────────────────────────────────────────────────
await go("/", 900);
await p.evaluate(() => localStorage.setItem("jt-backup-snooze", new Date().toISOString().slice(0, 10)));
await go("/proof", 1500);
await p.getByRole("button", { name: "검증용 가상 자료로 화면 보기" }).click();
await wait(1300);
if (!(await p.locator("[data-verify-banner]").count())) throw new Error("검증용 환경으로 들어가지 못했습니다");
const dataset = await p.evaluate(() => JSON.parse(localStorage.getItem("jeongtong-ax-verify-v1") || "{}").verifyDataset ?? null);
// 검증용 환경에 들어간 직후의 글자 크기 (끝에서 읽으면 실제 자료로 돌아간 뒤라 그쪽 설정이 읽힌다)
const fontScale = await p.evaluate(() => document.documentElement.dataset.fontScale ?? null);
if (fontScale !== "large") throw new Error(`검증용 환경 글자 크기가 「크게」 가 아닙니다: ${fontScale}`);
const VS = "jeongtong-ax-verify-v1";

// ═════════════════════════════════════════════════════════════
// A · B · C — 처리 전 상태 (오늘 아침 문을 연 화면)
// ═════════════════════════════════════════════════════════════
await go("/");
await pcFull({
  no: "01", func: "대시보드", purpose: "오늘챙길고객", cat: "A", role: "해결 흐름", era: "OLD_UI",
  title: "대시보드 — 「오늘 먼저 챙길 분이 19명 있습니다」",
  msg: "아침에 앱을 열면 고객 기록이 이미 「오늘 할 일」 로 바뀌어 있다. 기억이 아니라 시스템이 먼저 말해 준다.",
  caption: "앱을 열면 오늘 챙길 고객 · 재등록 상담 기회 · 이용권 잔여가 한 화면에 정리된다 (검증용 가상 자료)",
  aux: "#02 (같은 화면 폰) · #05 (실행 브리핑)",
  prep: "검증용 가상 자료 처음 상태 · 처리 0건",
});
await phone({
  no: "02", func: "대시보드", purpose: "오늘챙길고객", cat: "A", role: "해결 흐름", era: "OLD_UI",
  title: "대시보드 (폰) — 매장 안에서 폰으로 바로",
  msg: "같은 판단이 폰에서도 그대로. 별도 PC 없이 원장·직원이 손에 든 폰으로 쓴다.",
  caption: "폰에서도 같은 판단 — 오늘 챙길 분 19명 (검증용 가상 자료)",
  aux: "#01",
  prep: "01 과 같은 상태",
}, "/");

await go("/why", 1500);
const whyCards = await mark("h3, h2, p, div", "why-cards", { text: "기억과 종이에 기대던 관리", minH: 420 });
await pcCrop({
  no: "03", func: "WhyAX", purpose: "기존문제와해결방향", cat: "B", role: "문제 제기", era: "OLD_UI",
  title: "Why AX — 기억과 종이에 기대던 관리 → 기록이 판단으로 → 본점 검증 뒤 지점으로",
  msg: "현장 문제(장부 · 엑셀 · 머릿속에 흩어진 기록, 담당 직원 기억에 달린 관리)를 앱 안에 그대로 적어 두었다.",
  caption: "현장의 문제와 해결 방향 — 앱 안 「Why AX」 화면 (사진은 설명용 이미지)",
  aux: "#04 (하루 전후)",
  prep: "처리 상태와 무관",
}, { from: whyCards });
const w10 = p.locator("#w10");
const w10btn = w10.locator('button[aria-controls="w10-body"]');
if ((await w10btn.getAttribute("aria-expanded")) === "false") {
  await w10btn.click();
  await wait(500);
}
await pcCrop({
  no: "04", func: "WhyAX", purpose: "하루전후비교", cat: "B", role: "문제 제기", era: "OLD_UI",
  title: "하루가 어떻게 달라지는가 — 이전(예약 노트 · 저녁 차트 정리) / 이후(브리핑 · 처리 표시 · 그 자리 기록)",
  msg: "달라지는 것은 일의 양이 아니라 순서. 바쁜 날에도 판단이 건너뛰어지지 않는다.",
  caption: "도입 전후 하루의 순서 — 「안 오는 분에 대해서는 할 일이 없다」 → 「이유와 함께 나와 있다」",
  aux: "#03",
  prep: "Why AX 10절 「하루가 어떻게 달라지는가」 펼침",
}, { from: "#w10" });

await go("/briefing", 1500);
await pcFull({
  no: "05", func: "실행브리핑", purpose: "우선순위명단", cat: "C", role: "자동 판단", era: "OLD",
  title: "오늘의 실행 브리핑 — 챙길 분 19명을 먼저 할 순서대로",
  msg: "직원이 고르지 않는다. 시스템이 순위 · 점수 · 유형(재방문 예정 · 장기 미방문 · 이용권 잔여 임박 · 신규 후속관리)과 할 일을 붙여 내놓는다.",
  caption: "오늘의 실행 브리핑 — 19명마다 순위 · 점수 · 관리 유형 · 할 일이 자동으로 붙는다 (검증용 가상 자료)",
  aux: "#06 (폰) · #07 (왜 이 고객?)",
  prep: "처리 0건 · 「미처리」 보기",
}, { height: 1500 });
await phone({
  no: "06", func: "실행브리핑", purpose: "우선순위명단", cat: "C", role: "자동 판단", era: "OLD",
  title: "실행 브리핑 (폰)",
  msg: "현장에서는 폰으로 위에서부터 차례대로 처리한다.",
  caption: "폰에서 보는 오늘의 실행 브리핑 (검증용 가상 자료)",
  aux: "#05",
  prep: "05 와 같은 상태",
}, "/briefing", { height: 1100 });
const a01Card = await mark('[data-tour="task-card"]', "card-a01", { text: nm("A01") });
await p.locator(a01Card).getByRole("button", { name: /왜 이 고객/ }).click();
await wait(500);
await pcCrop({
  no: "07", func: "실행브리핑", purpose: "왜이고객_판단근거", cat: "C", role: "자동 판단", era: "OLD",
  title: "「왜 이 고객?」 — 87점의 이유가 글로 보인다",
  msg: "점수만 주지 않는다. 어떤 기록 때문에 연락 대상이 됐는지 문장으로 보여 줘서 직원마다 판단이 갈리지 않는다.",
  caption: "판단 이유를 펼친 할 일 카드 — 예정일 경과 · 평소 주기 대비 지연이 근거로 적힌다",
  aux: "#09 · #10",
  prep: "검증고객 A01 카드에서 「왜 이 고객?」 펼침",
}, { from: a01Card });

await go("/customers", 1500);
await pcFull({
  no: "08", func: "고객목록", purpose: "우선관리순정렬", cat: "B", role: "자동 판단", era: "OLD_UI",
  title: "고객 목록 — 이름순이 아니라 「관리 우선」 순",
  msg: "일반 CRM 은 명부를 보여 준다. 여기서는 명부가 기본으로 관리가 급한 순서로 서고, 줄마다 이유(예정일 30일 지남 등)가 붙는다.",
  caption: "고객 목록의 기본 정렬은 「관리 우선」 — 줄마다 이유와 다음 관리일",
  aux: "#05",
  prep: "처리 0건",
});

await go("/customers/test-a-a01", 1600);
await pcFull({
  no: "09", func: "고객상세", purpose: "판단요약과지금할일", cat: "C", role: "자동 판단", era: "OLD_UI",
  title: "고객 상세 — 최근 방문 14일 전 · 다음 관리 예정일 7일 지남 · 「우선 연락」 · 지금 할 일",
  msg: "한 고객 화면 안에서 상태 → 판단 이유 → 지금 할 일이 위에서 아래로 이어진다.",
  caption: "고객 한 분의 상태와 판단, 지금 할 일이 한 화면에 (검증고객 A01)",
  aux: "#10 · #13 (폰)",
  prep: "처리 전 · 판단 과정 접힘",
}, { height: 1560 });
await go("/customers/test-a-a01#judge", 1800);
await openFold("detail-judge");
await pcCrop({
  no: "10", func: "판단과정", purpose: "입력기준점수할일_87점", cat: "C", role: "자동 판단", era: "VIEW",
  title: "판단 과정 — 입력된 기록 → 판단 기준 일곱 줄 → 87점 → 할 일",
  msg: "「예정일 7일 지남 51점 + 평소보다 7일 늦음 35.5점」 처럼 계산이 기준 단위로 보인다. 해당하지 않는 조건도 이유가 적힌다.",
  caption: "검증고객 A01 — 같은 14일 미방문, 평소 7일마다 오던 분이라 87점 「우선 연락」",
  aux: "#11 (같은 14일 0점) · #12",
  prep: "A01 고객 상세 #judge 로 열어 판단 과정 펼침",
}, { from: '[data-fold="detail-judge"]' });
await judgeTail({
  no: "10b", func: "판단변화", purpose: "3단계_1처리전_87점", cat: "C", role: "자동 판단", era: "VIEW",
  title: "판단 변화 ① 처리 전 — 87점 「우선 연락」 · 할 일 「안부 연락 후 방문 일정 확인」",
  msg: "예정일 7일 지남(+51) + 평소 주기보다 7일 늦음(+35.5) = 87점. 아래 「처리 후 변화」 는 아직 비어 있다.",
  caption: "① 처리 전 — 87점 · 오늘 할 일에 올라감 (검증고객 A01)",
  aux: "#18b · #19b · #10 (판단 과정 전체)",
  prep: "#10 과 같은 상태 — 판단 과정 아래쪽만",
});
await pcCrop({
  no: "10h", func: "같은14일", purpose: "1_A01_7일주기_87점", cat: "C", role: "자동 판단", era: "VIEW",
  title: "같은 14일 ① 검증고객 A01 — 평소 7일마다 오던 분: 예정일 7일 지남 +51 · 주기보다 7일 늦음 +35.5 → 87점",
  msg: "입력(마지막 방문 14일 전 · 평소 7일마다 · 예정일 7일 지남)과 그 입력이 걸린 기준 줄이 같은 색으로 이어져, 점수가 어디서 나왔는지 바로 보인다.",
  caption: "같은 「14일 전 방문」 — 평소 7일 주기라 87점 「우선 연락」",
  aux: "#11h (같은 14일 0점) · #10 (판단 과정 전체)",
  prep: "#10 과 같은 상태 — 판단 과정 윗부분(점수 · 입력 · 기준 1~3줄)만",
}, { from: '[data-fold="detail-judge"]', to: '[data-fold="detail-judge"] [data-check-key]', toNth: 2 });
await go("/customers/test-a-a02#judge", 1800);
await openFold("detail-judge");
await pcCrop({
  no: "11", func: "판단과정", purpose: "같은14일_0점고객", cat: "C", role: "자동 판단", era: "VIEW",
  title: "판단 과정 — 똑같이 14일 안 오셨지만 0점, 정상 관리",
  msg: "30일마다 오시는 분에게 14일은 아직 때가 아니다. 날짜만 보는 방식이면 두 분 모두 연락 대상이 된다.",
  caption: "검증고객 A02 — 같은 14일 미방문, 평소 30일마다 오시는 분이라 0점 「정상 관리 중」 · 오늘 할 일에 올리지 않음",
  aux: "#10 · #12",
  prep: "A02 고객 상세 #judge",
}, { from: '[data-fold="detail-judge"]' });
await pcCrop({
  no: "11h", func: "같은14일", purpose: "2_A02_30일주기_0점", cat: "C", role: "자동 판단", era: "VIEW",
  title: "같은 14일 ② 검증고객 A02 — 평소 30일마다 오는 분: 예정일까지 16일 남음 · 아직 주기 안 → 0점",
  msg: "마지막 방문은 똑같이 14일 전이지만, 이 분의 평소 주기와 예정일로 보면 아직 연락할 때가 아니다. 해당하지 않는 기준에도 이유가 적힌다.",
  caption: "같은 「14일 전 방문」 — 평소 30일 주기라 0점 「정상 관리 중」 · 연락하지 않음",
  aux: "#10h (같은 14일 87점) · #11 (판단 과정 전체) · #12",
  prep: "#11 과 같은 상태 — 판단 과정 윗부분(점수 · 입력 · 기준 1~3줄)만",
}, { from: '[data-fold="detail-judge"]', to: '[data-fold="detail-judge"] [data-check-key]', toNth: 2 });
await go("/proof", 1600);
await pcCrop({
  no: "12", func: "검증화면", purpose: "같은14일다른판단_비교", cat: "C", role: "비교 검증", era: "VIEW",
  title: "기술 검증 화면 CASE 01 ④ — 같은 조건, 다른 판단 (87점 우선 연락 · 0점 정상 관리)",
  msg: "두 고객을 한 화면에서 좌우로 비교한다. 날짜 방식의 결과와 복합조건 판단의 결과가 갈리는 지점이 한눈에 보인다.",
  caption: "같은 14일 미방문 — 날짜 방식은 둘 다 연락, 복합조건 판단은 한 분만",
  aux: "#10 · #11 · #47",
  prep: "/proof CASE 01 ④",
}, { from: '#case-01 [data-case-step="4"]', pad: 4 });
await phone({
  no: "13", func: "고객상세", purpose: "판단근거", cat: "C", role: "자동 판단", era: "VIEW",
  title: "판단 과정 (폰)",
  msg: "현장 직원이 폰으로 열어도 판단 근거가 그대로 읽힌다.",
  caption: "폰에서 펼친 판단 과정 — 입력 · 기준 · 점수",
  aux: "#10",
  prep: "A01 #judge (폰)",
}, "/customers/test-a-a01#judge", { focus: '[data-fold="detail-judge"] [data-judgement]', height: 1000 });

// ═════════════════════════════════════════════════════════════
// D · 현장 실증 — 시작 전 · 시작 · 두 명단
// ═════════════════════════════════════════════════════════════
await go("/briefing", 1400);
const band = await mark("[data-pilot-link]", "briefing-band", { minH: 220 });
const filterCard = await mark("button, span, div", "brief-filter", { text: "상담 후 미예약", minH: 90 });
await pcCrop({
  no: "21", func: "실증진입", purpose: "브리핑띠_현장실증단추", cat: "D", role: "비교 검증", era: "NEW",
  title: "실증 들어가는 곳 — 실행 브리핑 띠의 「현장 실증」 단추",
  msg: "새 화면을 따로 찾아가지 않는다. 매일 여는 브리핑에서 한 번 눌러 들어간다.",
  caption: "현장 실증은 매일 여는 실행 브리핑 띠에서 바로 — 입력 화면을 늘리지 않았다",
  aux: "#22 · #23",
  prep: "검증용 환경 · 실증 시작 전",
}, { from: band, to: filterCard });
await go("/briefing/pilot", 1400);
await pcFull({
  no: "22", func: "실증", purpose: "시작전안내", cat: "D", role: "비교 검증", era: "NEW",
  title: "현장 실증 — 시작 전 안내 네 가지",
  msg: "무엇을 비교하는지(점검표 14일 vs 복합조건 판단), 무엇을 누르는지, 무엇이 남는지 먼저 밝힌다.",
  caption: "현장 실증 시작 전 — 두 방식 비교 방법 · 저장 위치 안내",
  aux: "#23",
  prep: "검증용 환경 · 실증 꺼짐",
});
await p.locator("[data-pilot-start]").click();
await wait(1500);
await toastGone();
await p.locator('[data-pilot-group="both"]').evaluate((d) => d.removeAttribute("open")).catch(() => {});
await p.locator('[data-pilot-group="legacy"]').evaluate((d) => d.setAttribute("open", "")).catch(() => {});
await wait(400);
await pcCrop({
  no: "23", func: "실증", purpose: "두명단인원요약", cat: "D", role: "비교 검증", era: "NEW",
  title: "같은 날 두 명단 — 기존 방식 25명 · 시스템 19명 · 둘 다 19명 · 기존 방식만 6명",
  msg: "같은 날 아침, 기존 관리방식(점검표 14일)과 시스템 판단이 고른 명단을 자동으로 함께 저장하고 차이를 센다.",
  caption: "기존 방식 명단 vs 시스템 추천 명단 — 같은 날 자동 저장, 차이를 다섯 칸으로",
  aux: "#24 · #25 · #29",
  prep: "실증 시작 → 오늘 두 명단 자동 저장 (검증용 가상 자료)",
}, { from: "[data-pilot-day]", to: "[data-pilot-group]", toEdge: "top" });
await pcCrop({
  no: "24", func: "실증", purpose: "기존방식만_근거비교", cat: "D", role: "비교 검증", era: "NEW",
  title: "기존 방식에만 있는 6명 — 기존 방식 근거와 시스템 근거를 나란히",
  msg: "점검표(14일)로는 연락 대상이지만 시스템은 고르지 않은 6명이 이름별로 남는다. 왜 빠졌는지는 고객 상세 「판단 과정」 에서 확인된다 — 예) A02 님은 평소 30일 주기라 아직 때가 아님(#11번 컷).",
  caption: "기존 방식만 고른 6명 — 기존 방식 근거 「마지막 방문 뒤 14~30일」 · 시스템 「고르지 않음」, 결과는 칩으로 기록",
  aux: "#23 · #25 · #11 (A02 님이 왜 0점인지)",
  prep: "「기존 방식만 고른 분」 펼침",
}, { from: '[data-pilot-group="legacy"]' });
await p.locator('[data-pilot-group="legacy"]').evaluate((d) => d.removeAttribute("open"));
await p.locator('[data-pilot-group="both"]').evaluate((d) => d.setAttribute("open", ""));
await wait(400);
await pcCrop({
  no: "25", func: "실증", purpose: "둘다고른분_근거나란히", cat: "D", role: "비교 검증", era: "NEW",
  title: "둘 다 고른 분 — 같은 분이라도 근거와 할 일이 다르다",
  msg: "같은 분이라도 기존 방식은 「예약일 지남 → 예약 확인 연락」, 시스템은 「예정일 30일 지남 · 마지막 방문 후 60일(장기 미방문) → 안부 연락 후 방문 일정 확인」 처럼 근거와 할 일이 더 구체적이다.",
  caption: "둘 다 고른 분 — 시스템 근거(순위 · 점수 · 할 일)와 기존 방식 근거를 좌우로",
  aux: "#24",
  prep: "「둘 다 고른 분」 펼침, 위 세 분",
}, { from: '[data-pilot-group="both"]', to: '[data-pilot-group="both"] [data-pilot-row]', toNth: 2 });
await phone({
  no: "29", func: "실증", purpose: "두명단", cat: "D", role: "비교 검증", era: "NEW",
  title: "현장 실증 (폰)",
  msg: "실증 화면도 폰에서 그대로 열린다.",
  caption: "폰에서 보는 두 명단 인원",
  aux: "#23",
  prep: "실증 시작 뒤 (폰)",
}, "/briefing/pilot", { focus: "[data-pilot-day]", height: 1000 });

// ═════════════════════════════════════════════════════════════
// 실행 → 기록 → 재판단 (브리핑 처리 · 방문 기록)
// ═════════════════════════════════════════════════════════════
await phone({
  no: "15", func: "처리완료", purpose: "결과선택", cat: "B", role: "실행 관리", era: "OLD",
  title: "처리완료 — 결과를 그 자리에서 고른다 (폰)",
  msg: "연락 뒤 결과(연락 완료 · 재방문 예약 · 부재 · 연락 불필요)를 한 번 누른다. 따로 적는 화면이 없다.",
  caption: "폰에서 처리완료 → 결과 한 번 누르기",
  aux: "#14",
  prep: "브리핑 첫 카드 「처리완료」 누름(폰 창에서만, 저장 안 함)",
}, "/briefing", {
  height: 1100,
  prepare: async (q) => {
    const card = q.locator('[data-tour="task-card"]').first();
    await card.getByRole("button", { name: "처리완료" }).first().click();
    await q.waitForTimeout(400);
    await card.getByRole("button", { name: "연락 완료" }).first().click().catch(() => {});
    await pickNextWeek(card);
    await q.waitForTimeout(300);
    await scrollUnder(q, card, 8);
  },
});

await go("/briefing", 1400);
const a07 = await mark('[data-tour="task-card"]', "card-a07", { text: nm("A07") });
await p.locator(a07).getByRole("button", { name: "처리완료" }).first().click();
await wait(400);
await p.locator(a07).getByRole("button", { name: "연락 완료" }).first().click();
await pickNextWeek(p.locator(a07));
await wait(300);
await pcCrop({
  no: "14", func: "처리완료", purpose: "결과선택", cat: "B", role: "실행 관리", era: "OLD",
  title: "처리완료 — 실행 결과 · 다음 예약 · 다음 관리일을 카드 안에서",
  msg: "후속업무가 「했다/안 했다」 로 끝나지 않고 결과가 남는다. 이 결과가 다음 판단과 실증 집계의 입력이 된다.",
  caption: "할 일 카드에서 바로 — 연락 결과 한 번 누르면 기록 끝 (검증용 가상 자료)",
  aux: "#15 (폰) · #30 (연락 원치 않음 줄)",
  prep: "검증고객 A07 카드 「처리완료」 → 「연락 완료」 · 다음 관리일 「1주 뒤」 선택(저장 전)",
}, { from: a07 });
await p.locator(a07).getByRole("button", { name: "완료 저장" }).click();
await wait(900);
await toastGone();
// A20 — 재방문 예약
const a20 = await mark('[data-tour="task-card"]', "card-a20", { text: nm("A20") });
await p.locator(a20).getByRole("button", { name: "처리완료" }).first().click();
await wait(400);
await p.locator(a20).getByRole("button", { name: "재방문 예약" }).first().click();
await pickNextWeek(p.locator(a20));
await p.locator(a20).getByRole("button", { name: "완료 저장" }).click();
await wait(900);
await toastGone();
// A14 — 처리하면서 「연락을 원치 않으심」
const a14 = await mark('[data-tour="task-card"]', "card-a14", { text: nm("A14") });
await p.locator(a14).getByRole("button", { name: "처리완료" }).first().click();
await wait(400);
await p.locator(a14).getByRole("button", { name: "연락 완료" }).first().click();
await pickNextWeek(p.locator(a14));
await p.locator(a14).locator("[data-declined-toggle]").click();
await wait(300);
await pcCrop({
  no: "30", func: "처리완료", purpose: "연락원치않음체크", cat: "D", role: "실행 관리", era: "NEW",
  title: "처리완료 칸의 한 줄 — 「고객이 앞으로 연락을 원치 않으심」",
  msg: "고객의 뜻을 따로 입력 화면 없이 처리하면서 남긴다. 다음부터 시스템이 먼저 연락하지 않도록 막는다.",
  caption: "처리하면서 한 번 — 연락 원치 않음 (판단 순서는 그대로, 연락만 막음)",
  aux: "#31 · #32 · #33",
  prep: "검증고객 A14 「처리완료」 → 「연락 완료」 → 연락 원치 않음 줄 체크(저장 전)",
}, { from: a14 });
await p.locator(a14).getByRole("button", { name: "완료 저장" }).click();
await wait(900);
await toastGone();

// A01 — 처리 → 방문 기록 + 제품 반응 → 재판단
await phone({
  no: "17", func: "방문기록", purpose: "제품반응입력", cat: "E", role: "기록 축적", era: "NEW",
  title: "방문 기록 창 (폰) — 제품 반응 칩",
  msg: "방문을 적는 그 창에서 온열감 · 만족도를 칩으로 누른다. 같은 내용을 두 번 입력하지 않는다.",
  caption: "폰에서 방문 기록 + 제품 반응 칩",
  aux: "#16",
  prep: "A01 「방문 · 상담 기록」 열고 칩 선택(폰 창에서만, 저장 안 함)",
}, "/customers/test-a-a01", {
  height: 1100,
  prepare: async (q) => {
    await q.locator("[data-tour=visit-record]").first().click();
    await q.waitForTimeout(900);
    const d = q.locator('[role="dialog"]').last();
    await d.locator('[data-field="rx-warmth"] button').nth(2).click();
    await d.locator('[data-field="rx-satisfaction"] button').nth(3).click();
    await d.locator('[data-field="rx-warmth"]').evaluate((e) => e.scrollIntoView({ block: "center" }));
    await q.waitForTimeout(400);
  },
});
await go("/customers/test-a-a01#judge", 1800);
await openFold("detail-judge");
const a01Now = p.locator('[data-tour="task-card"]').first();
await a01Now.getByRole("button", { name: "처리완료" }).first().click();
await wait(300);
await a01Now.getByRole("button", { name: "재방문 예약" }).first().click();
await pickNextWeek(a01Now);
await a01Now.getByRole("button", { name: "완료 저장" }).click();
await wait(1000);
await toastGone();
await pcCrop({
  no: "18", func: "처리기록", purpose: "재판단_87점에서36점", cat: "C", role: "기록 축적", era: "VIEW",
  title: "처리하자 다시 판단 — 다음 관리일이 1주 뒤로 잡혀 「예정일 지남」(+51) 이 빠지고 87 → 36점 「관리 권장」",
  msg: "처리 결과(누가 · 언제 · 재방문 예약 · 다음 관리일)가 판단 과정 ⑥ 에 남고, 그 값으로 점수가 바로 다시 계산된다. 아직 평소 주기(7일)보다 늦어 36점 — 실제로 오셔야 0점이 된다(#19번).",
  caption: "처리 결과가 다시 입력이 된다 — 87점 → 36점 (검증고객 A01, 다음 관리일 1주 뒤로 처리)",
  aux: "#14 · #19",
  prep: "A01 「지금 할 일」 처리완료 → 재방문 예약 · 다음 관리일 「1주 뒤」 → 완료 저장",
}, { from: '[data-fold="detail-judge"]' });
await judgeTail({
  no: "18b", func: "판단변화", purpose: "3단계_2처리후_36점", cat: "C", role: "기록 축적", era: "VIEW",
  title: "판단 변화 ② 처리(재방문 예약) 뒤 — 36점 「관리 권장」 · 아직 관리 대상",
  msg: "다음 관리일이 잡히자 「예정일 지남」 이 빠졌다. 평소 주기(7일)보다 늦은 것은 그대로라 36점. 처리 기록(누가 · 언제 · 결과 · 다음 관리일)이 ⑥ 에 남는다.",
  caption: "② 처리 뒤 — 36점 · 아직 관리 대상 (처리 결과가 다시 판단의 입력이 됨)",
  aux: "#10b · #19b · #18 (판단 과정 전체)",
  prep: "#18 과 같은 상태 — 판단 과정 아래쪽만",
});
await p.locator("[data-tour=visit-record]").first().click();
await wait(900);
const dlg = p.locator('[role="dialog"]').last();
await dlg.locator('[data-field="rx-warmth"] button').nth(2).click();
await dlg.locator('[data-field="rx-satisfaction"] button').nth(3).click();
await dlg.getByRole("textbox", { name: "고객 의견 (선택)" }).fill("검증용 예시 — 알맞게 따뜻했다고 하심");
await wait(300);
await pcCrop({
  no: "16", func: "방문기록", purpose: "제품반응입력", cat: "E", role: "기록 축적", era: "NEW",
  title: "방문 기록 창 — 방문 · 관리 내용과 함께 그날 쓴 제품 버전의 반응(온열감 · 만족도 · 불편)",
  msg: "서비스 기록과 제품 반응이 한 번의 입력으로 함께 남는다. 이 반응이 제조 버전에 자동으로 붙어 R&D 자료가 된다.",
  caption: "방문 기록 한 번에 제품 반응까지 — 칩 몇 번 누르기 (검증용 예시 문구)",
  aux: "#17 (폰) · #20 · #39",
  prep: "A01 「방문 · 상담 기록」 → 온열감 「알맞음」 · 만족도 4 · 의견 예시 (저장 전)",
}, { from: '[role="dialog"]', modal: true });
await dlg.getByRole("button", { name: "기록 저장" }).click();
await wait(1200);
await toastGone();
await openFold("detail-judge");
await pcCrop({
  no: "19", func: "방문후", purpose: "재판단_0점", cat: "C", role: "기록 축적", era: "VIEW",
  title: "방문 뒤 다시 판단 — 87 → 36 → 0점, 관리 대상에서 빠짐",
  msg: "처리 → 방문 기록 → 재판단이 사람 손 없이 이어진다. ⑥ 처리 후 변화에 「판단 87점 → 처리 · 재방문 예약 → 그 뒤 방문 1회 · 지금 0점」 이 한 줄로 남는다.",
  caption: "방문이 기록되면 판단이 바로 다시 계산된다 — 지금 0점 · 관리 대상에서 빠짐",
  aux: "#10 (87점) · #18 (36점)",
  prep: "A01 방문 기록 저장 뒤 판단 과정",
}, { from: '[data-fold="detail-judge"]' });
await judgeTail({
  no: "19b", func: "판단변화", purpose: "3단계_3방문후_0점", cat: "C", role: "기록 축적", era: "VIEW",
  title: "판단 변화 ③ 방문 기록 뒤 — 0점 · 관리 대상에서 빠짐",
  msg: "방문이 기록되자 일곱 조건 모두 해당 없음. ⑥ 에 「판단 87점 → 처리 · 재방문 예약 → 그 뒤 방문 1회 · 지금 0점」 이 이어진다.",
  caption: "③ 방문이 기록되자 — 0점 · 오늘 할 일에서 빠짐 (사람이 명단을 고치지 않음)",
  aux: "#10b · #18b · #19 (판단 과정 전체)",
  prep: "#19 와 같은 상태 — 판단 과정 아래쪽만",
});

await go("/customers/test-cus-1", 1600);
await openFold("detail-history");
await pcCrop({
  no: "20", func: "고객상세", purpose: "방문이력_제품반응연결", cat: "E", role: "기록 축적", era: "NEW",
  title: "고객 상세 방문 이력 — 방문마다 쓴 제품 버전과 반응이 함께",
  msg: "고객 한 분의 이력에서 「어떤 버전을 썼고 어떻게 느꼈는지」 가 방문 단위로 쌓인다.",
  caption: "고객 이력 안에 제품 버전 · 반응이 방문마다 연결 (시험고객 01)",
  aux: "#16 · #39",
  prep: "시험고객 01 고객 상세 「방문 · 이용 이력」 펼침",
}, { from: '[data-fold="detail-history"]' });

// 연락 원치 않음 — 고객 상세에서 기록 · 띠 · 브리핑 카드
await go("/customers/test-a-a03", 1600);
await p.locator("[data-contact-optout-record]").click();
await wait(300);
await p.locator("[data-contact-pref-row]").getByPlaceholder(/메모 \(선택\)/).fill("검증용 예시 — 문자만 괜찮다고 하심");
await wait(200);
await pcCrop({
  no: "31", func: "연락원치않음", purpose: "고객상세기록", cat: "D", role: "실행 관리", era: "NEW",
  title: "고객 상세에서 기록 — 「연락 원치 않음으로 남길까요?」",
  msg: "매장에서 직접 말씀하실 때 직원도 바로 남긴다. 해제해도 기록은 지우지 않는다.",
  caption: "고객 상세 맨 아래 한 줄 — 연락 원치 않음 기록 (메모 선택)",
  aux: "#32",
  prep: "검증고객 A03 상세 → 「기록하기」 → 메모 예시 (저장 전)",
}, { from: "[data-contact-pref-row]", pad: 24 });
await p.locator("[data-contact-optout-save]").click();
await wait(900);
await toastGone();
await p.evaluate(() => window.scrollTo(0, 0));
await wait(300);
await pcCrop({
  no: "32", func: "연락원치않음", purpose: "고객상세띠", cat: "D", role: "실행 관리", era: "NEW",
  title: "고객 상세 맨 위 — 「연락 원치 않음 · 고객 요청으로 먼저 연락하지 않습니다」",
  msg: "누가 언제 남겼는지와 함께 화면 맨 위에 늘 보인다.",
  caption: "연락 원치 않음 띠 — 날짜 · 기록한 사람 · 메모",
  aux: "#31 · #33",
  prep: "A03 연락 원치 않음 저장 뒤",
}, { from: "main h1", to: "[data-contact-optout-banner]" });
await go("/briefing", 1500);
const a03 = await mark('[data-tour="task-card"]', "card-a03", { text: nm("A03") });
await pcCrop({
  no: "33", func: "연락원치않음", purpose: "할일카드안내", cat: "D", role: "실행 관리", era: "NEW",
  title: "브리핑 카드 — 「연락 원치 않음」 표시, 순위 · 점수는 그대로",
  msg: "판단 엔진은 바꾸지 않고(점수 69점 · 할 일 그대로) 연락만 막는다. 카드에 「고객 요청 — 먼저 연락하지 않습니다」 가 붙는다.",
  caption: "판단은 그대로, 연락만 멈춤 — 고객의 뜻이 업무 화면에 바로 반영 (검증용 가상 자료라 전화번호가 없어 전화 단추 사라짐은 이 그림으로 보이지 않음)",
  aux: "#30 · #32",
  prep: "A03 연락 원치 않음 저장 뒤 브리핑 「미처리」",
}, { from: a03 });

await p.getByRole("button", { name: "처리완료", exact: true }).first().click();
await wait(700);
await pcFull({
  no: "59", func: "실행브리핑", purpose: "처리후_결과기록목록", cat: "B", role: "실행 관리", era: "OLD",
  title: "처리 뒤 실행 브리핑 — 「처리완료」 보기: 누가 · 무엇으로 처리했는지가 카드에 남는다",
  msg: "후속업무가 「했다/안 했다」 로 끝나지 않고 결과(연락 완료 · 재방문 예약 · 연락 원치 않음)와 처리한 사람이 남는다. 진행률이 올라가고, 남은 분만 「미처리」 에 남는다.",
  caption: "처리 뒤 — 진행률과 처리 결과가 카드에 쌓인다 (#21번 처리 전 0/19 와 비교)",
  aux: "#21 (처리 전 0/19) · #14",
  prep: "A07 연락 완료 · A20 재방문 예약 · A14 연락 완료+연락 원치 않음 · A01(고객 상세) 재방문 예약 뒤 브리핑 「처리완료」 칩",
}, { height: 1300 });

// 실증 — 결과 · 집계 · CSV
await go("/briefing/pilot", 1500);
await p.locator('[data-pilot-group="legacy"]').evaluate((d) => d.setAttribute("open", ""));
await wait(300);
const legRow = p.locator('[data-pilot-group="legacy"] [data-pilot-row]').first();
await legRow.locator('[data-pilot-result="no_answer"]').click();
await wait(700);
await toastGone();
const legRowId = await legRow.getAttribute("data-pilot-row");
await pcCrop({
  no: "26", func: "실증", purpose: "결과기록칩", cat: "D", role: "비교 검증", era: "NEW",
  title: "실증 결과 칩 — 기존 방식에만 있는 분에게 연락해 본 결과를 한 번 누름",
  msg: "결과는 사람이 누른 것만 남는다. 시스템 명단의 결과는 브리핑 처리완료가 그대로 이어진다.",
  caption: "결과 칩 한 번 — 연락 완료 · 재방문 예약 · 부재 · 미응답 · 연락 불필요 · 원치 않음 (검증용 가상 자료에서 누른 예)",
  aux: "#27",
  prep: "「기존 방식만」 첫 분에 「부재 · 미응답」 누름",
}, { from: `[data-pilot-row="${legRowId}"]`, pad: 8 });
const results = await mark("[data-pilot-table=\"daily\"]", "pilot-results", { minH: 320 });
await pcCrop({
  no: "27", func: "실증", purpose: "하루한주집계", cat: "D", role: "비교 검증", era: "NEW",
  title: "하루 · 한 주 결과 — 명단 · 결과 기록 · 연락 닿음 · 예약 · 원치 않음 · 14일 안 방문을 기존 / 시스템으로",
  msg: "두 방식의 결과가 날짜별 · 주별로 같은 칸에 쌓인다(칸마다 기존 방식 / 시스템). 14일 안 방문은 명단 저장 뒤 실제 방문 기록으로만 세고, 아직 모르면 「기다리는 중」 으로 둔다. 어느 쪽이 낫다는 판정은 하지 않는다.",
  caption: "일별 · 주별 집계 — 칸마다 기존 방식 / 시스템 (검증용 가상 자료에서 누른 결과 · 실제 매장 실증 아님 · 아직 하루치)",
  aux: "#26 · #28",
  prep: "브리핑에서 3건 처리(A07 연락 완료 · A20 재방문 예약 · A14 연락 원치 않음) + A01 + 실증 화면 1건",
}, { from: results });

// CSV — 실제로 내려받은 파일을 글자 그대로 보여 준다
const [dl] = await Promise.all([p.waitForEvent("download"), p.locator('[data-pilot-csv="raw"]').click()]);
const csvText = readFileSync(await dl.path(), "utf8").replace(/^﻿/, "");
writeFileSync(join(OUT, "sample-pilot-raw.csv"), "﻿" + csvText);
/** CSV 한 줄씩 — 따옴표 안의 쉼표 · 따옴표("") 를 그대로 살려 나눈다 */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") row.push(cell), (cell = "");
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell), rows.push(row), (row = []), (cell = "");
    } else cell += ch;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  return rows.filter((r) => r.some((c) => c !== ""));
}
const csvRows = parseCsv(csvText);
const csvHead = csvRows[0];
const csvBody = csvRows.slice(1);
if (csvBody.some((r) => r.length !== csvHead.length)) throw new Error("CSV 칸 수가 머리줄과 다릅니다");
for (const n of NAMES) if (csvText.includes(n)) throw new Error("CSV 에 실제 고객 이름이 있습니다");
{
  // 19칸을 다 넣으면 너무 넓어 — 판단 · 결과에 필요한 칸만 고르고, 고른 칸과 전체 칸 이름을 그림에 적는다
  const PICK = ["날짜", "고객번호", "구분", "기존방식_근거", "시스템_순위", "시스템_점수", "시스템_근거", "연락원치않음", "처리결과", "기록경로", "14일안_방문", "가상자료"];
  const idx = PICK.map((h) => csvHead.indexOf(h));
  if (idx.some((i) => i < 0)) throw new Error("CSV 머리줄이 예상과 다릅니다: " + csvHead.join(","));
  const firstN = csvBody.slice(0, 6);
  const legacyOnly = csvBody.filter((r) => r[csvHead.indexOf("구분")] === "기존 방식만").slice(0, 2);
  const v = await browser.newContext({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 2, locale: "ko-KR", timezoneId: "Asia/Seoul" });
  const q = await v.newPage();
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const td = (r) => `<tr>${idx.map((i, k) => `<td class="${k === 3 || k === 6 ? "w" : ""}">${esc(r[i]) || '<span class="e">(빈칸)</span>'}</td>`).join("")}</tr>`;
  await q.setContent(`<!doctype html><meta charset="utf-8"><style>
    body{margin:0;font:14px/1.45 -apple-system,'Noto Sans KR',sans-serif;background:#f6f4ef;color:#1d2b2a}
    #x{padding:22px 26px 24px;width:1440px;box-sizing:border-box}
    .chip{display:inline-block;background:#1d2b2a;color:#fff;font-weight:700;border-radius:999px;padding:4px 12px;font-size:12.5px}
    h2{margin:10px 0 2px;font-size:20px} p{margin:0 0 8px;color:#5b6b69;font-size:13px}
    table{border-collapse:collapse;background:#fff;font-size:12px;width:100%}
    th{border:1px solid #d9d4c7;background:#efece4;padding:5px 6px;text-align:left;white-space:nowrap}
    td{border:1px solid #e4dfd3;padding:4px 6px;white-space:nowrap;vertical-align:top} td.w{white-space:normal;min-width:220px;max-width:300px}
    tr.gap td{background:#faf8f3;color:#8a8f8c;text-align:center;font-size:11.5px} .e{color:#a3a8a5}
    .cols{font-size:11.5px;color:#6b7775;margin-top:8px;line-height:1.6}
  </style><body><div id="x">
    <span class="chip">검증용 가상 자료</span>
    <h2>현장 실증 「원본 CSV (한 분 한 줄)」 — 실제로 내려받은 파일의 내용</h2>
    <p>전체 ${csvBody.length}줄 중 앞 ${firstN.length}줄 + 「기존 방식만」 ${legacyOnly.length}줄 · 19칸 중 ${PICK.length}칸 표시 · 글자는 파일 그대로 · 이름 · 연락처 · 메모 없음(고객번호 C-XXXXXX 만) · 엑셀에서 바로 열림</p>
    <table><thead><tr>${PICK.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>
    <tbody>${firstN.map(td).join("")}<tr class="gap"><td colspan="${PICK.length}">⋯ 중간 줄 생략 ⋯</td></tr>${legacyOnly.map(td).join("")}</tbody></table>
    <div class="cols">파일의 전체 19칸: ${csvHead.map(esc).join(" · ")}</div>
  </div></body>`);
  const m = { no: "28", func: "실증", purpose: "CSV원본파일내용", cat: "D", role: "비교 검증", era: "NEW", dev: "PC", kind: "crop",
    title: "원본 CSV — 실제로 내려받은 파일의 내용 (한 분 한 줄 · 고객번호만)",
    msg: "실증 결과를 사람이 다시 옮겨 적지 않는다. 날짜 · 구분 · 기존 방식 근거 · 시스템 순위/점수/근거 · 결과 · 기록 경로가 한 줄씩 그대로 나온다. 이름 · 연락처 · 메모는 넣지 않는다.",
    caption: "원본 CSV 내용 — 고객번호만, 이름 · 연락처 없음 (앱 화면이 아니라 내려받은 파일의 글자를 표로 옮긴 그림)",
    aux: "#27 · sample-pilot-raw.csv (같은 파일 원본)",
    prep: "실증 화면 「원본 CSV (한 분 한 줄)」 내려받기 → 파일 글자를 그대로 표로",
    banner: false };
  const file = fileOf(m);
  await q.locator("#x").screenshot({ path: join(DIR, file) });
  const bb = await q.locator("#x").boundingBox();
  save(m, file, [Math.round(bb.width), Math.round(bb.height)], "/briefing/pilot → 원본 CSV 파일");
  await v.close();
}

// ═════════════════════════════════════════════════════════════
// E · 제품 연구개발
// ═════════════════════════════════════════════════════════════
await go("/rnd", 1600);
await pcFull({
  no: "34", func: "제품연구", purpose: "메인_승인대기제안", cat: "E", role: "연구개발 연결", era: "NEW",
  title: "제품 연구 — 「승인을 기다리는 개선 제안 3건」 · 제조 버전 · 반응 기록 · 8단계 흐름",
  msg: "서비스 현장의 반응이 제조 버전 단위로 모여 개선 제안이 된다. 일반 CRM 에는 없는 화면.",
  caption: "제품 연구 첫 화면 — 제조 버전 · 반응 기록 · 승인 대기 제안 (검증용 가상 자료)",
  aux: "#35",
  prep: "검증용 환경 처음 상태(제안 3건 승인 전)",
});
await pcCrop({
  no: "35", func: "제품연구", purpose: "8단계흐름_제조반응개선비교", cat: "A", role: "연구개발 연결", era: "NEW",
  title: "제조조건 등록 → 제품 사용 → 고객 반응 → 문제 발견 → 개선 과제 → 담당자 검토 → 제품 개선 → 결과 비교",
  msg: "운영 데이터가 제품 개선으로 이어지는 고리를 단계마다 실제 건수로 보여 준다. 이 시스템이 CRM 이 아닌 이유를 한 장으로.",
  caption: "서비스 기록이 제품 개선으로 — 8단계마다 기록 건수가 화면에 계산된다 (검증용 가상 자료)",
  aux: "#34 · #36 (폰)",
  prep: "34 와 같음",
}, { from: "#flow" });
await phone({
  no: "36", func: "제품연구", purpose: "8단계흐름", cat: "E", role: "연구개발 연결", era: "NEW",
  title: "제품 연구 8단계 (폰)",
  msg: "폰에서도 같은 흐름.",
  caption: "폰에서 보는 제조 → 반응 → 개선 → 비교",
  aux: "#35",
  prep: "34 와 같음 (폰)",
}, "/rnd", { focus: "#flow", height: 1200 });
const decFold = p.locator('[data-fold="rnd-decisions"]');
const gap = p.locator('[data-suggestion="version_gap"]').first();
if (await gap.locator("[data-evidence-toggle]").count()) {
  await gap.locator("[data-evidence-toggle]").click();
  await wait(400);
}
await pcCrop({
  no: "40", func: "개선제안", purpose: "근거방문목록", cat: "E", role: "연구개발 연결", era: "NEW",
  title: "개선 제안 — 「v2 반응이 v1 보다 좋습니다」 · 이렇게 본 근거 · 근거 방문 목록",
  msg: "제안마다 숫자 근거(만족도 3.0 → 4.3 · 불편 45% → 10%)와 근거가 된 방문 기록 21건이 붙는다. 맨 위 12.11 줄은 #16번 컷에서 방금 적은 방문 반응 — 기록이 바로 R&D 근거가 된다. 여러 조건이 함께 바뀌어 원인을 단정할 수 없다는 경고도 함께.",
  caption: "규칙 기반 개선 제안 — 근거 숫자 · 근거 방문 · 판단 한계 표시 (AI 아님 · 검증용 가상 자료)",
  aux: "#41 · #42",
  prep: "/rnd 첫 제안 「근거 기록 보기」 펼침",
}, { from: '[data-suggestion="version_gap"]' });
// 41 은 승인 전 확인 칸이 보이게 — 근거 방문 목록은 다시 접어 둔다(40 에 이미 펼쳐 찍었다)
if (await gap.locator("[data-evidence-toggle]").count()) {
  await gap.locator("[data-evidence-toggle]").click();
  await wait(300);
}
await gap.getByRole("button", { name: "승인", exact: true }).click();
await wait(500);
await pcCrop({
  no: "41", func: "개선제안", purpose: "승인전확인", cat: "E", role: "연구개발 연결", era: "NEW",
  title: "승인 전에 「승인하면 무엇이 생기는지」 확인",
  msg: "시스템이 바로 바꾸지 않는다. 담당자가 확인하고 승인해야 시험 기록(개선 과제)이 생긴다.",
  caption: "사람이 승인해야 업무가 된다 — 승인 전 확인",
  aux: "#40 · #42 · #43",
  prep: "첫 제안 「승인」 누름(확정 전)",
}, { from: '[data-suggestion="version_gap"]' });
await p.getByRole("button", { name: "승인하고 반영" }).click();
await wait(1000);
await toastGone();
await pcCrop({
  no: "42", func: "승인후", purpose: "시험기록생성", cat: "E", role: "연구개발 연결", era: "NEW",
  title: "승인 뒤 — 시험 기록(개선 과제)이 생긴다",
  msg: "제안 → 승인 → 시험 기록으로 이어져 연구개발 이력이 남는다.",
  caption: "승인하면 시험 기록이 생기고 결과를 적을 자리가 열린다",
  aux: "#41 · #43",
  prep: "「승인하고 반영」 뒤",
}, { from: "#rnd-trials" });
const newTrial = p.locator("#rnd-trials li[data-trial]").first();
await newTrial.getByRole("button", { name: "결과 적기 · 고치기" }).click();
await wait(600);
await p.locator('[data-field="trial-outcome"]').getByRole("radio", { name: "채택", exact: true }).click();
const resultBox = p.locator('[role="dialog"]').last().getByPlaceholder(/타는 시간/);
if (await resultBox.count()) await resultBox.first().fill("검증용 예시 문구 — 개선 전후 비교 화면 확인 뒤 v2 채택");
await wait(300);
await pcCrop({
  no: "43", func: "시험결과", purpose: "채택기록", cat: "E", role: "연구개발 연결", era: "NEW",
  title: "시험 결과 기록 — 「채택」 과 결과 메모",
  msg: "개선의 결론까지 기록으로 남는다. 다음 버전의 출발점이 된다.",
  caption: "시험 결과 「채택」 기록 창 (검증용 예시 문구)",
  aux: "#42 · #44",
  prep: "새 시험 기록 「결과 적기 · 고치기」 → 채택 · 메모 (저장 전)",
}, { from: '[role="dialog"]', modal: true });
await p.getByRole("button", { name: "고친 내용 저장" }).click();
await wait(1000);
await toastGone();

await go("/rnd/versions/verify-ver-2", 1600);
await pcFull({
  no: "37", func: "제조버전", purpose: "원료규격조건기록", cat: "E", role: "연구개발 연결", era: "NEW",
  title: "제조 버전 v2 — 원료 배합 · 규격 · 제조조건 · 제조 방법 · 제조일 · 변경 이력",
  msg: "제품 버전마다 무엇으로 · 어떻게 만들었는지가 기록되고, 그 버전을 쓴 방문의 반응이 아래에 모인다.",
  caption: "제조 버전 기록 — 원료 · 규격 · 조건 · 방법 · 제조일 (시험 제품 v2)",
  aux: "#38 · #39",
  prep: "/rnd/versions/verify-ver-2",
}, { height: 1500 });
await p.locator("[data-improve]").click();
await wait(700);
const vf = p.locator('[role="dialog"]').last();
await vf.getByRole("textbox", { name: /왜 바꾸나요/ }).fill("검증용 예시 — 발효 기간 한 가지만 바꿔, 어느 조건 때문인지 따로 확인");
await vf.getByRole("textbox", { name: "발효 기간 값" }).fill("12");
await wait(400);
await vf.getByText(/한 가지 조건만 바꾼 시험/).first().evaluate((e) => e.scrollIntoView({ block: "center" }));
await wait(300);
await pcCrop({
  no: "38", func: "개선판등록", purpose: "한가지조건시험", cat: "E", role: "연구개발 연결", era: "NEW",
  title: "개선판 등록 — 바꾸는 조건이 하나면 「한 가지 조건만 바꾼 시험」 배지",
  msg: "결과가 나아져도 무엇 때문인지 알 수 있게, 한 번에 한 조건만 바꾸도록 등록 단계에서 안내한다.",
  caption: "개선판 등록 창 — 발효 기간 하나만 바꿈 → 원인을 가릴 수 있는 시험",
  aux: "#37",
  prep: "v2 「개선판 만들기」 → 이유 · 발효 기간 12 입력 (등록하지 않고 취소)",
}, { from: '[role="dialog"]', modal: true });
await vf.getByRole("button", { name: "취소" }).click();
await wait(400);
if (await p.locator('[role="alertdialog"]').count()) await p.locator('[role="alertdialog"]').getByRole("button").last().click();
await wait(300);

await go("/rnd/versions/test-ver-1", 1600);
const v1React = await mark("h2, h3, div, span", "v1-react", { text: "고객 반응", minH: 600 });
await pcCrop({
  no: "39", func: "버전별반응", purpose: "불편근거방문", cat: "E", role: "연구개발 연결", era: "NEW",
  title: "시험 제품 v1 반응 — 온열감 분포 · 만족도 · 「너무 뜨거움」 반복 · 근거 방문",
  msg: "반복되는 불편이 어느 방문 · 어느 고객에게서 나왔는지 근거와 함께 보인다.",
  caption: "버전별 고객 반응 — 반복 불편과 근거 방문 (시험 제품 v1)",
  aux: "#40",
  prep: "/rnd/versions/test-ver-1",
}, { from: v1React });

await go("/rnd/compare", 1600);
await pcFull({
  no: "44", func: "개선전후비교", purpose: "v1v2비교", cat: "E", role: "비교 검증", era: "NEW",
  title: "개선 전후 비교 — 같은 잣대로 v1 → v2",
  msg: "만족도 · 불편 비율 · 재방문을 같은 기준으로 견주고, 표준 채택 여부까지 한 화면에.",
  caption: "개선 전후 비교 화면 (시험 결과 「채택」 뒤)",
  aux: "#45 · #46",
  prep: "43 저장(채택) 뒤",
}, { height: 1300 });
await pcCrop({
  no: "45", func: "개선전후비교", purpose: "나아졌나_무엇때문인가", cat: "E", role: "비교 검증", era: "NEW",
  title: "① 바뀐 조건 ② 비교 기준 · 판단하기 어려운 점 ③ 「나아졌나」 와 「무엇 때문인가」 를 따로 ④ 할 일",
  msg: "좋아졌다는 결과와 그 원인을 구분한다. 여러 조건이 함께 바뀌었으면 원인을 단정하지 않는다고 화면에 적는다.",
  caption: "나아졌나(결과) · 무엇 때문인가(원인)를 나눠 판단 — 과장하지 않는 비교",
  aux: "#44 · #38",
  prep: "44 와 같음",
}, { from: "[data-compare-steps]" });
await pcCrop({
  no: "46", func: "버전비교표", purpose: "나란히보기_표본누락포함", cat: "E", role: "비교 검증", era: "NEW",
  title: "나란히 보기 — 측정 기간 · 방문 · 표본 · 누락 · 만족도 · 불편 · 온열감 · 30일 안 재방문",
  msg: "좋은 숫자만 고르지 않는다. 표본 수 · 누락 · 판정 전 방문까지 같은 표에 두고, 재방문처럼 나빠 보이는 값(참고)도 그대로 보인다.",
  caption: "버전 비교표 — 표본 · 누락 · 판정 전 건수까지 함께 (재방문은 30일이 안 지난 방문을 빼고 따로 셈)",
  aux: "#45",
  prep: "44 와 같음",
}, { from: "#cmp-table" });

// ═════════════════════════════════════════════════════════════
// D · 검증 화면
// ═════════════════════════════════════════════════════════════
await go("/proof", 1600);
await pcFull({
  no: "48", func: "검증화면", purpose: "질문셋과CASE", cat: "D", role: "비교 검증", era: "VIEW",
  title: "기술 검증 화면 — 이 화면이 답하는 질문 셋 · CASE 01 · 02 · 03 · 시험 E",
  msg: "말로 설명하지 않고, 실제 프로그램에 검증 화면을 두고 같은 자료로 다시 돌려 볼 수 있게 했다.",
  caption: "앱 안의 기술 검증 화면 — 질문 셋과 CASE 바로가기",
  aux: "#47 · #12",
  prep: "/proof 맨 위",
});
await pcCrop({
  no: "47", func: "검증", purpose: "126명비교시험", cat: "D", role: "비교 검증", era: "NEW",
  title: "시험 E — 가상 고객 126명 · 방식별로 틀린 판단 수 (놓침 · 지나침)",
  msg: "정답표를 먼저 저장(커밋)하고 따로 채점했다. 기존 방식 9가지 중 가장 나은 것 39명 틀림(점검표 14일) vs 복합조건 판단 29명. 가상 고객 시험이며 매장 성과가 아니라고 화면에 적혀 있다.",
  caption: "가상 고객 126명 비교 — 기존 방식 최선 39명 틀림 · 복합조건 판단 29명 (매장 성과 아님)",
  aux: "#12 · #50",
  prep: "/proof #test-e",
}, { from: "#test-e" });
await go("/analytics", 1600);
const kpi = await mark("h2, h3, p, div", "kpi-contract", { text: "무엇을 재기로 했나", minH: 600 });
await pcCrop({
  no: "49", func: "성과", purpose: "KPI계약_숫자지어내지않음", cat: "D", role: "비교 검증", era: "OLD_UI",
  title: "Money KPI 3 — 측정 지점 · 현재값 · 기준선 · 개선율 규칙 (기준선 없으면 「계산하지 않음」)",
  msg: "성과를 지어내지 않는다. 도입 전 값이 없으면 개선율을 계산하지 않는다고 화면에 적는다 — 심사 신뢰를 지키는 장치.",
  caption: "성과 계약 — 기준선이 없으면 개선율을 적지 않는다 (현재값은 검증용 가상 자료로 계산된 값 · 매장 성과 아님)",
  aux: "#50",
  prep: "/analytics 맨 위 카드",
}, { from: kpi });
await go("/rnd/verify#lineage", 1800);
await pcCrop({
  no: "50", func: "기술이력", purpose: "접수일전_기존기술", cat: "D", role: "비교 검증", era: "NEW",
  title: "기술 이력 ① — 공식 접수일(2026-10-19) 전에 커밋된 기존 기술 5가지",
  msg: "이용주기 분석 · 우선순위 계산 · 판단근거/실행업무 생성 · 처리결과 기록 · 매출기회 판별이 접수일 전 커밋 날짜와 함께 남아 있고, 접수일 뒤 바뀐 것은 줄마다 적혀 있다.",
  caption: "기술 이력 — 기존 기술의 커밋 날짜와 「접수일 뒤 바뀐 것: 없음」 (판단 엔진 2026-08-19 이후 변경 없음)",
  aux: "#58 (후속 고도화) · #47",
  prep: "/rnd/verify#lineage",
}, { from: "#lineage", to: "#lineage p.mt-5", toEdge: "top" });
await pcCrop({
  no: "58", func: "기술이력", purpose: "접수일뒤후속고도화", cat: "D", role: "비교 검증", era: "NEW",
  title: "기술 이력 ② — 접수일 뒤 후속 고도화 (제품 연구 연계 1.0 · 2026-12-10)",
  msg: "새로 더한 것(제조 버전 기록 · 방문↔제품 반응 · 버전 비교 · 개선 제안/승인 · 서버 저장 · 독립 검증)을 날짜와 파일 위치로 따로 적어, 기존 기술과 섞이지 않게 했다.",
  caption: "후속 고도화 목록 — 날짜와 파일 위치로 기존 기술과 구분",
  aux: "#50",
  prep: "/rnd/verify#lineage",
}, { from: "#lineage p.mt-5", to: "#lineage" });

// ═════════════════════════════════════════════════════════════
// F · 확장성 · 표준화 · 고객 화면 · 권한
// ═════════════════════════════════════════════════════════════
await go("/branches", 1500);
await pcFull({
  no: "51", func: "지점운영", purpose: "구조와확장로드맵", cat: "F", role: "확장 가능성", era: "OLD_UI",
  title: "지점 / 운영 — 본사 → 지점 → 직원 → 고객 구조 · 지점 추가(고도화 예정) · 운영 확장 로드맵",
  msg: "자료 구조가 처음부터 지점 단위다. 다만 가맹 · 본사 기능은 「고도화 예정」 으로 정직하게 표시돼 있다.",
  caption: "지점 단위 구조와 확장 로드맵 — 가맹 · 본사 기능은 아직 제공하지 않음(고도화 예정)",
  aux: "#52 · #53",
  prep: "/branches",
}, { height: 1010 });
await go("/settings#set-rules", 1700);
await pcCrop({
  no: "52", func: "설정", purpose: "관리기준_표준화", cat: "F", role: "확장 가능성", era: "OLD_UI",
  title: "관리 기준 설정 — 판단 기준값을 매장이 정하고, 그 값이 브리핑 우선순위에 그대로 쓰인다",
  msg: "판단 규칙이 사람 머릿속이 아니라 설정값으로 남는다. 다른 지점에도 같은 기준을 옮겨 쓸 수 있는 표준화의 근거.",
  caption: "관리 기준(규칙) 설정 — 판단 기준이 매장 표준으로 저장된다",
  aux: "#51",
  prep: "/settings#set-rules (대표 계정)",
}, { from: "#set-rules" });
await go("/customers/test-a-a02/preview", 1600);
await pcFull({
  no: "53", func: "고객화면", purpose: "MYWELLNESS연결", cat: "F", role: "확장 가능성", era: "OLD_UI",
  title: "고객 화면 미리보기 — 같은 기록이 고객의 MY WELLNESS 로 (다음 방문 예정 · 맞춤 안내 · 이용권)",
  msg: "매장 운영 기록이 고객 화면으로 이어지는 두 면의 플랫폼. 고객은 자기 기록만 본다.",
  caption: "내부 기록 → 고객 화면(MY WELLNESS) — 고객은 본인 자료만",
  aux: "#51",
  prep: "검증고객 A02 → 고객 화면 미리보기",
}, { height: 1560 });

await go("/customers", 1300);
await pcSidebar({
  no: "54", func: "권한", purpose: "대표관리자메뉴", cat: "F", role: "확장 가능성", era: "OLD_UI",
  title: "대표 · 관리자 계정의 메뉴 — 오늘 · 고객 · 성과 · 더보기",
  msg: "같은 앱이 계정 역할에 따라 다른 범위를 연다.",
  caption: "대표 · 관리자 화면 메뉴 (#56 와 나란히)",
  aux: "#55 · #56",
  prep: "검증 원장(대표) 계정",
});
await p.evaluate((k) => {
  const r = JSON.parse(localStorage.getItem(k));
  r.currentStaffId = r.staff.find((s) => s.role === "staff" && s.active !== false).id;
  localStorage.setItem(k, JSON.stringify(r));
}, VS);
await go("/briefing/pilot", 1500);
const redirected = new URL(p.url()).pathname;
if (redirected !== "/customers") throw new Error(`직원 계정이 실증 화면에 들어갔습니다: ${redirected}`);
await pcSidebar({
  no: "55", func: "권한", purpose: "직원메뉴", cat: "F", role: "확장 가능성", era: "OLD_UI",
  title: "직원 계정의 메뉴 — 고객 · 계정",
  msg: "직원은 고객 응대에 필요한 화면만 본다. 실증 · 성과 · 설정 · 제품 연구 주소를 열면 고객 목록으로 돌아간다.",
  caption: "직원 화면 메뉴 — 고객 · 계정만 (실증 화면 주소를 열어도 고객 목록으로)",
  aux: "#54 · #56",
  prep: "검증 직원 가(직원) 계정으로 전환 · /briefing/pilot → /customers 로 돌아옴 확인",
});
await pcFull({
  no: "56", func: "권한", purpose: "직원고객목록_연락처가림", cat: "F", role: "확장 가능성", era: "OLD_UI",
  title: "직원 계정의 고객 목록 — 연락처 칸이 가려진다(***-****-****, 번호가 있든 없든)",
  msg: "역할에 따라 개인정보 노출 범위가 다르다. 서버에서도 같은 규칙(RLS · 연락처 칸 차단)이 걸린다.",
  caption: "직원 화면 — 같은 우선순위 목록, 연락처는 가림",
  aux: "#54 · #55 · #57",
  prep: "직원 계정 /customers",
});
await go("/more", 1300);
await pcFull({
  no: "57", func: "권한", purpose: "직원계정화면_설정제한", cat: "F", role: "확장 가능성", era: "OLD_UI",
  title: "직원 계정 화면 — 「매장 정보 · 직원 관리 · 고객관리 기준은 대표/관리자 계정에서 설정합니다」",
  msg: "판단 기준을 바꿀 수 있는 사람이 정해져 있어 지점마다 기준이 흔들리지 않는다.",
  caption: "직원 계정 — 기준 설정은 대표/관리자만",
  aux: "#52 · #55",
  prep: "직원 계정 /more",
}, { height: 1240 });
await p.evaluate((k) => {
  const r = JSON.parse(localStorage.getItem(k));
  r.currentStaffId = r.staff.find((s) => s.role === "owner").id;
  localStorage.setItem(k, JSON.stringify(r));
}, VS);

// 끝 — 실제 자료로 돌아가기
await go("/proof", 900);
await p.locator("[data-verify-banner]").getByRole("button", { name: "실제 자료로 돌아가기" }).click();
await wait(600);

// ─────────────────────────────────────────────────────────────
// 최종 번호 — 찍은 순서(키)가 아니라 PDF 이야기 순서로 01 부터 다시 매긴다
//   문제 → 한눈에 → 자동 판단 → 실행 · 기록 · 재판단 → 현장 실증 → 연락 원치 않음 → 제품 연구 → 검증 → 확장 · 권한
// ─────────────────────────────────────────────────────────────
const ORDER = [
  "03", "04", "01", "02", "05", "06", "07", "08", "09", "10", "11", "10h", "11h", "12", "13",
  "14", "15", "18", "16", "17", "19", "10b", "18b", "19b", "59", "20",
  "21", "22", "23", "24", "25", "26", "27", "28", "29",
  "30", "31", "32", "33",
  "34", "35", "36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46",
  "48", "47", "49", "50", "58",
  "51", "52", "53", "54", "55", "56", "57",
];
if (new Set(ORDER).size !== ORDER.length || ORDER.length !== shots.length || shots.some((x) => !ORDER.includes(x.no)))
  throw new Error(`번호표(${ORDER.length})와 찍은 컷(${shots.length})이 맞지 않습니다`);
const finalNo = new Map(ORDER.map((k, i) => [k, String(i + 1).padStart(2, "0")]));
const ref = (t) =>
  typeof t === "string"
    ? t.replace(/#(\d\d[a-z]?)/g, (_, k) => {
        if (!finalNo.has(k)) throw new Error(`없는 컷을 가리킵니다: #${k}`);
        return finalNo.get(k);
      })
    : t;
for (const x of shots) renameSync(join(OUT, x.file), join(OUT, `${x.file}.tmp`));
for (const x of shots) {
  x.key = x.no;
  x.no = finalNo.get(x.key);
  const nf = fileOf(x);
  renameSync(join(OUT, `${x.file}.tmp`), join(DIR, nf));
  x.file = `shots/${nf}`;
  for (const k of ["title", "msg", "caption", "aux", "prep"]) x[k] = ref(x[k]);
}
shots.sort((a, b) => a.no.localeCompare(b.no));
const meta = {
  title: "정통대왕쑥뜸원 AX — PDF 편집용 실제 화면 묶음",
  capturedAt: new Date().toISOString(),
  captureDate: today,
  program: { gitCommit: commit, uncommittedChanges: dirty },
  dataset,
  dataNote: "검증용 가상 자료(lib/env/verify-dataset.ts) — 실제 고객 자료와 분리, 연락처 없음, 서버로 보내지 않음. 처리 · 반응 · 실증 결과는 이 환경에서 버튼을 눌러 생긴 것(실제 매장 기록 아님).",
  realNameCheck: { names: NAMES.length, screensChecked: checked, hits: 0 },
  nameBlur: {
    note: "검증용 고객 이름(지어낸 세 글자 이름)은 찍는 순간 성만 남기고 이름 두 글자를 흐리게 했다. 흐리지 못한 이름이 보이면 찍지 않는다.",
    blurredSpots: blurred,
    leftUnblurred: 0,
  },
  nameMask: Object.fromEntries(Object.keys(VNAME).map((c) => [c, masked(c)])),
  fontScale,
  pc: { width: W, deviceScaleFactor: 2 },
  phone: { width: 390, deviceScaleFactor: 3 },
  baseUrl: BASE,
  pageErrors: errors,
  categories: CAT,
  shots,
};
writeFileSync(join(OUT, "shots.json"), JSON.stringify(meta, null, 2));
console.log(`\n${shots.length}컷 → ${DIR} · 실명 검사 ${checked}회 0건 · 이름 흐림 ${blurred}곳`);
if (errors.length) console.log("페이지 오류:", errors);
await browser.close();
process.exit(errors.length ? 1 : 0);
