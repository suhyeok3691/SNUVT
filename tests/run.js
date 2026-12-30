/* SNUVT 화면 테스트 (Playwright · 가짜 Supabase, 진짜 서버에 안 붙음)
 *   cd tests && npm install && npm test        → 전부
 *   node run.js smoke                          → 하나만 (smoke · picker · guest · friendly · undo · practice …)
 * 저장소의 파일을 그대로 http://local.test 로 띄우고, CDN 의 supabase-js 자리에 mock.js 를 넣음.
 * 브라우저 시계는 2026-11-01 (일) 10:00 KST 로 고정 (mock 데이터 기준). */
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), assert = require("assert");
const { mockScript } = require("./mock.js");
const ROOT = path.join(__dirname, "..") + path.sep;
const NOW = new Date("2026-11-01T10:00:00+09:00");
const VIEWS = ["home", "practice", "notes", "video", "jp", "scout", "train", "plan", "season", "comps", "cup", "fr", "campus", "money", "sched", "report", "roster", "intake"];
const TYPES = { js: "text/javascript", html: "text/html", css: "text/css", png: "image/png", webmanifest: "application/manifest+json", json: "application/json" };

async function openApp(browser, role, { width = 390, height = 844, now = NOW, fonts = false, init = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block", timezoneId: "Asia/Seoul", locale: "ko-KR" });
  const page = await ctx.newPage(), errs = [], missing = [];
  await page.clock.setFixedTime(now);
  if (init) await page.addInitScript(init);
  await page.route("**/*", r => {
    const u = new URL(r.request().url());
    if (u.hostname === "cdn.jsdelivr.net" && u.pathname.includes("supabase")) return r.fulfill({ body: mockScript(role), contentType: "text/javascript" });
    if (u.hostname === "cdn.jsdelivr.net" && u.pathname.includes("pptxgenjs")) return r.fulfill({ body: fs.readFileSync(__dirname + "/vendor/pptxgen.bundle.js"), contentType: "text/javascript" }); // PPT 만들기 (리포트)
    if (fonts && /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return r.continue(); // 디자인 사진만 웹 글꼴 받음
    if (u.hostname !== "local.test") return r.abort();
    const p = u.pathname === "/" ? "index.html" : decodeURIComponent(u.pathname.slice(1));
    try { return r.fulfill({ body: fs.readFileSync(ROOT + p), contentType: TYPES[p.split(".").pop()] || "application/octet-stream" }); }
    catch (e) { missing.push(p); return r.fulfill({ status: 404, body: "" }); }
  });
  page.on("pageerror", e => errs.push(e.message));
  await page.goto("http://local.test/#home", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => document.querySelector("main") && !/불러오는 중/.test(document.querySelector("main").innerText), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1200);
  await page.evaluate(() => { try { state.attFrom = ""; } catch (e) {} }); // 출석률 집계 시작(12/21)은 tvote 에서만 따로 봄
  // 시계가 멈춰 있어서 앱의 '뒤로 가기 두 번 막기'(450ms 안)가 매번 걸림 → 화면 바꿀 때마다 풀어 줌
  const go = async v => { await page.evaluate(v => { try { popAt = 0; } catch (e) {} location.hash = "#" + v; }, v); await page.waitForTimeout(400); };
  const text = sel => page.evaluate(s => (document.querySelector(s) || {}).innerText || "", sel).then(t => t.replace(/\s+/g, " "));
  const writes = t => page.evaluate(t => (window.__w || []).filter(x => x[0] === t), t);
  return { ctx, page, errs, missing, go, text, writes };
}
const clean = a => { assert.deepStrictEqual(a.errs, [], "화면 오류"); assert.deepStrictEqual(a.missing, [], "없는 파일"); };


// 노션 훈련: 2026-12-16 주장 노션 글 그대로(노션 API를 줄인 블록 모양) → parse.js 로 계획
const NS_SRC = () => { const T = t => [{ t }], P = t => ({ k: "p", r: T(t) }), U = (t, ch) => ({ k: "ul", r: T(t), ch: (ch || []).map(x => U(x)) });
  return [P("⏰ 훈련 시간"), P("18:00~21:30"), P("👤 참여 인원"), P("남자부: 곽성현, 권병석, 기태원, 김도현, 김세훈, 박혁찬, 손수호, 이석훈, 최수혁, 박준서 (19:00)"), P("여자부: 김연서, 류은재 (21:00), 나나미 (21:00)"), P("❗특이사항/훈련 목적"), P("6인제"), P("리베로 많으니 캐치/수비 위주로 훈련"), P("다른 포지션들도 캐치/수비 연습하면서 본인 포지션 연습"),
    U("워밍업 + 맨투맨 (18:00~18:30)"), U("3인 서브 + 캐치 (18:30~19:15)", ["서브캐치3, 세터1, 나머지 서브", "서브 강하게 (80% 이상) or 목적타"]),
    U("공격 + 수비 (19:20~20:05)", ["한쪽 코트에 수비3 블락3, 반대 코트에 찬스 캐치1, 세터1, 공격1", "10개씩 때리고 체인지", "공격: 곽성현, 김도현, 손수호, 박준서", "블락: 곽성현, 김도현, 손수호, 이석훈, 최수혁, 박준서", "세터: 이석훈, 최수혁", "수비: 전원"]),
    U("이단 (20:10~20:55)", ["두 줄로 수비, 이단", "때려주는 사람 강타, 연타, 페인트 섞어서"]), U("서브 연습 or 간단 게임 (21:00~21:30)")]; };
const nsParse = () => import(path.join(ROOT, "supabase/functions/notion-training/parse.js"));
// 앱에 노션 링크 + 서버 함수 흉내(부르면 노션 계획 한 줄을 가짜 표에 넣고 changed 1)
async function nsFakeSync(p, date, plan) {
  await p.evaluate(([date, plan]) => { TEAM.notion = "42869527e1a280fea1faec3a360882a5"; window.__nsCalls = 0;
    sb.functions.invoke = async n => { if (n !== "notion-training") return { data: {} }; window.__nsCalls++;
      const db = window.__db; db.practice_plans = (db.practice_plans || []).filter(r => r.date !== date);
      db.practice_plans.push({ date, title: plan.title, goal: plan.goal, blocks: plan.blocks, start_time: plan.start, published: true, notion_id: "p1", notion_at: "x" }); return { data: { changed: 1 } }; };
    state.prDate = date; }, [date, plan]);
}
// 서브캐치 · 수비 배치: 이석훈 노트북(파이썬)을 돌려 나온 답
const PLACE_REF = require("./place.ref.json");
const SUITES = {
  // 서브캐치 · 수비 배치(place.js): 노트북과 같은 답 · 파이프/백어택은 로테로 빼기 · 분석 탭(칩) · 리포트(한눈에) · 분석 대상 아닌 팀은 안 나옴
  async place(b) {
    const a = await openApp(b, "coach", { width: Number(process.env.W) || 1280, height: 900 }), p = a.page, SHOT = process.env.SHOTDIR, tag = process.env.TAG || "web";
    if (SHOT) await p.addStyleTag({ content: "header, .topbar, .sec-tabs, #toast, .fab, [class*=note-fab] { position: static !important; }" });
    if (process.env.DARK) await p.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
    // 1. 계산: 노트북(파이썬)에서 나온 답
    const calc = await p.evaluate(() => { const sv = [[1.2, 7.4, "s2"], [4.4, 8.1, "s1"], [7.9, 6.6, "s3"], [5.6, 4.2, "ace"], [2.8, 3.4, "s1"], [8.5, 8.2, "s2"], [3.1, 6.2, "s3"], [6.3, 7.7, "ace"]].map(([x, y, g]) => ({ x, y, g }));
      const at = [[.6, 2.1, 0], [1.4, 4.4, 0], [4.6, 1.2, 0], [7.7, 2.5, 0], [6.8, 5.9, 1], [3.3, 6.6, 1], [8.3, 4.1, 0], [5.2, 3.0, 0], [2.2, 1.6, 0]].map(([x, y, t]) => ({ x, y, tip: !!t }));
      return { s: [0, 1, 2, 3, 4, 5].map(r => { const q = pzServe(sv, r); return [q.n, q.pos.O1, q.pos.O2, q.pos.L]; }), d: [["OH", 1], ["OH", 2], ["OP", 1], ["OP", 2], ["MB", 1]].map(([k, n]) => { const q = pzDefense(at, k, n); return [q.n, q.shutN, q.pos]; }) }; });
    assert.deepStrictEqual(calc, PLACE_REF, "노트북과 같은 배치");
    // 2. 가짜 기록: B대 서브 24개 · 공격(OH 전위 · 후위, OP 후위, 종류 있는 것)
    await p.evaluate(() => { const db = window.__db; let s = 77, i = 0; const r = () => (s = s * 16807 % 2147483647) / 2147483647, L = (db.scout_matches.find(m => m.id === "m1").lineup.opp), no = q => L.slots[L.pos.indexOf(q)];
      const add = o => db.scout_events.push({ id: "e" + i, match_id: "m1", set_no: 1, rot: 1, opp_rot: 1, rally: ++i, side: "opp", created_at: new Date(Date.parse("2026-10-30T10:00:00Z") + i * 1000).toISOString(), ...o });
      for (let k = 0; k < 24; k++) add({ skill: "serve", action: ["ace", "s3", "s2", "s1"][k % 4], opp_no: L.slots[k % 3], x: Math.round(r() * 100), y: Math.round(35 + r() * 62) });
      add({ skill: "serve", action: "s1", opp_no: L.slots[0], x: -8, y: 50 }); add({ skill: "serve", action: "serr", opp_no: L.slots[0] });
      const oh = L.pos.indexOf("OH"), op = L.pos.indexOf("OP"), rotFor = (i, z) => (((i + 1 - z) % 6) + 6) % 6 + 1; // 그 선수가 z번 자리에 오는 로테
      const at = r => add({ skill: "cfg", action: "cfg", opp_rot: r, serve: "us" }), hit = o => add({ skill: "attack", action: "inplay", x: Math.round(r() * 100), y: Math.round(25 + r() * 70), ...o });
      at(rotFor(oh, 4)); for (let k = 0; k < 12; k++) hit({ opp_no: L.slots[oh] }); // 전위 → 레프트
      at(rotFor(oh, 6)); for (let k = 0; k < 3; k++) hit({ opp_no: L.slots[oh] });  // 후위 → 파이프
      at(rotFor(op, 1)); for (let k = 0; k < 2; k++) hit({ opp_no: L.slots[op] });  // 후위 → 백어택
      at(rotFor(op, 2)); for (let k = 0; k < 9; k++) hit({ opp_no: L.slots[op], shot: k % 3 ? null : "soft" });
      for (let k = 0; k < 7; k++) hit({ opp_no: no("MB"), kind: k % 2 ? "a" : "b" }); hit({ opp_no: no("MB"), kind: "fc" }); hit({ opp_no: L.slots[oh], action: "aerr", x: -10 });
      add({ side: "us", skill: "serve", action: "s1", player_id: "p1", x: 40, y: 70 }); });
    await a.go("scout"); await p.waitForTimeout(300); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(300); await p.click('[data-act="sctab"][data-k="stats"]');
    const S = '[data-pz="m1:opp:s"]', D = '[data-pz="m1:opp:a"]', ready = (n = 8000) => p.waitForFunction(() => document.querySelector("[data-pz]") && ![...document.querySelectorAll("[data-pz]")].some(e => /계산 중/.test(e.textContent)), null, { timeout: n });
    await ready(); let t = await a.text(S);
    assert.match(t, /B대 서브 24개/, "코트 밖 · 범실 서브는 뺌"); assert.match(t, /닿는 공 \d+/); assert.ok(!/기록 부족/.test(t)); assert.match(await a.text('[data-pz="m1:us:s"]'), /기록 부족/);
    for (const k of ["OH1", "OH2", "MB2", "OP"]) assert.ok((await p.$$eval(S + " .pz-p text", e => e.map(x => x.textContent))).includes(k), k);
    const map0 = await p.$eval(S + " svg", e => e.innerHTML); await p.click(S + ' [data-act="pzrot"][data-v="2"]'); await ready(); assert.notStrictEqual(await p.$eval(S + " svg", e => e.innerHTML), map0, "세터 자리 바꾸기");
    await p.click(S + ' [data-act="pzwho"]:nth-of-type(2)'); await ready(); assert.match(await a.text(S), /서브 8개 기록 부족/, "서버 한 명");
    t = await a.text(D); assert.match(t, /레프트 12/); assert.match(t, /라이트 9/); assert.match(t, /속공 7/); assert.match(t, /제외:.*파이프 3/); assert.match(t, /백어택 2/); assert.match(t, /앞차 1/);
    await p.click(D + ' [data-act="pzatk"][data-v="MB"]'); await ready(); assert.strictEqual((await p.$$(D + ' [data-act="pzblk"]')).length, 1, "속공은 블로킹 1명");
    await p.click(D + ' [data-act="pzatk"][data-v="OH"]'); await p.click(D + ' [data-act="pzwho"][data-v="13"]'); await ready(); assert.match(await a.text(D), /닿는 공 \d+ \/ 7/, "미들 한 명을 고르면 속공으로"); await p.click(D + ' [data-act="pzwho"][data-v=""]'); await ready();
    await p.click(D + ' [data-act="pzatk"][data-v="OP"]'); await ready(); await p.click(D + ' [data-act="pzblk"][data-v="1"]'); await ready(); assert.ok((await p.$$eval(D + " .pz-p text", e => e.map(x => x.textContent))).includes("MB"), "블로킹 1명이면 미들도 수비");
    const wide = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(wide <= 0, "가로로 안 넘침 " + wide);
    if (SHOT) for (const [n, q] of [["s", S], ["d", D]]) await p.locator(`section:has(> .ct-spots > ${q})`).last().screenshot({ path: `${SHOT}/place-${tag}-${n}.png` });
    // 분석 대상이 우리 팀만이면 상대 배치 없음
    await p.evaluate(() => { scMatch().focus = "us"; state.dirty = false; render(); }); assert.ok(!await p.$(S) && await p.$('[data-pz="m1:us:s"]'), "대상 아닌 팀 빠짐");
    await p.evaluate(() => { scMatch().focus = null; state.dirty = false; render(); });
    // 3. 리포트: 세터 자리 6개 · 공격 5가지 한눈에
    await p.evaluate(() => { const S = sc(); S.rp = { list: [{ id: "r1", opponent: "B대", title: "B대 분석", kinds: ["match", "friendly"], excl: [], body: {} }], open: "r1", saving: {}, timers: {} }; S.ltab = "report"; state.scoutId = null; state.dirty = false; render(); });
    await p.waitForSelector('[data-pz="r1:s"]'); await ready(20000);
    assert.strictEqual((await p.$$('[data-pz="r1:s"] .pz-cell')).length, 6); assert.strictEqual((await p.$$('[data-pz="r1:a"] .pz-cell')).length, 5); assert.match(await a.text('[data-pz="r1:a"]'), /파이프 3/);
    await p.click('[data-pz="r1:a"] [data-act="pzbig"][data-v="2"]'); await p.waitForTimeout(300); assert.match(await a.text("#sheet .pz-big"), /닿는 공 \d+ \/ 9/, "칸 누르면 크게"); await p.click('#sheet [data-act="pzbig"][data-v="4"]'); assert.match(await a.text("#sheet .pz-big"), /\/ 7/, "창 안에서 옆 칸"); await p.click('#sheet [data-act="sheetclose"]'); await p.waitForTimeout(400);
    await p.click('[data-pz="r1:s"] [data-act="pzwho"]:nth-of-type(2)'); await ready(20000); assert.match(await a.text('[data-pz="r1:s"]'), /서브 8개/);
    if (SHOT) { await p.locator('[data-pz="r1:s"]').screenshot({ path: `${SHOT}/place-${tag}-rs.png` }); await p.locator('[data-pz="r1:a"]').screenshot({ path: `${SHOT}/place-${tag}-ra.png` }); }
    clean(a); await a.ctx.close();
  },
  // 팀 행사 투표(2026-12-17): 부원도 일정 목록에서 참 · 늦참 · 불참 · 미응답 숫자, 투표 창 명단은 고른 것별(늦참 따로) · 사진은 SHOTDIR 있을 때(TAG=before|after)
  async partywho(b) {
    const dir = process.env.SHOTDIR;
    for (const [w, tag] of [[390, "m"], [1280, "d"]]) {
      if (w > 390 && !dir) break;
      const a = await openApp(b, "player", { width: w, height: w === 390 ? 844 : 860, fonts: true }), p = a.page;
      await p.evaluate(async () => { const db = window.__db, nm = ["김민준", "이서준", "박도윤", "정하준", "강지호", "윤시우", "장우진", "임선우", "한유찬", "오지환"];
        nm.forEach((n, i) => db.players.push({ id: "px" + i, name: n, pos: "OH", sort: 10 + i }));
        db.events.push({ id: "e8", name: "크리스마스배", kind: "party", start_date: "2026-11-06", end_date: "2026-11-06", start_time: "18:00", end_time: "20:00", info: "장소: 체육관" });
        db.event_votes = (db.event_votes || []).concat([0, 1, 2, 3, 4].map(i => ({ kind: "event", ref_id: "e8", player_id: "px" + i, going: true })), [{ kind: "event", ref_id: "e8", player_id: "px5", going: true, mode: "late", at_time: "19:00" }, { kind: "event", ref_id: "e8", player_id: "px6", going: false }]);
        state.dirty = false; await loadAll(); });
      await a.go("season"); await p.waitForTimeout(600);
      assert.match(await a.text(".sched-list"), /다가오는 일정 2주/);
      assert.strictEqual(await a.text('.sched-list .chip-btn[data-act="voteopen"][data-id="e8"]'), "참석 6");
      assert.match(await p.$eval('.sched-list .chip-btn[data-id="e8"]', e => e.parentElement.textContent), /참석 6불참 1미응답 5/);
      for (const k of ["불참", "미응답"]) { // 어느 칩을 눌러도 같은 투표 창 명단
        await p.click(`.sched-list .chip-btn[data-id="e8"]:has-text("${k}")`); await p.waitForTimeout(300);
        assert.ok(await p.isVisible("#voteForm .who-g")); await p.click('#voteForm [data-cf="0"]'); await p.waitForTimeout(100); }
      if (dir) await p.screenshot({ path: `${dir}/${process.env.TAG || "now"}-season-${tag}.png`, fullPage: true });
      await p.click('.sched-list .chip-btn[data-id="e8"]'); await p.waitForTimeout(400);
      assert.deepStrictEqual(await p.$$eval("#voteForm .who-g > b", l => l.map(x => x.textContent)), ["참 5", "늦참 1", "불참 1", "미응답 5"]);
      assert.match(await a.text("#voteForm .who-g:nth-child(2)"), /윤시우 19:00 도착/);
      if (dir) await p.screenshot({ path: `${dir}/${process.env.TAG || "now"}-sheet-${tag}.png` });
      clean(a); await a.ctx.close();
    }
  },
  // 훈련 노트 자유 메모(2026-12-17): 메모 한 칸 · 예전 잘된 것 · 고칠 것은 줄바꿈으로 이어 보임 · 고쳐 저장하면 body로 합침 · 선 목록(상자 · 누른 뒤 테두리 없음)
  async notememo(b) {
    const dir = process.env.SHOTDIR;
    for (const [w, tag] of [[390, "m"], [1200, "d"]]) {
      const a = await openApp(b, "coach", { width: w, height: w === 390 ? 844 : 900, fonts: !!dir }), p = a.page;
      await a.go("notes"); if (dir) { await p.waitForTimeout(300); await p.screenshot({ path: `${dir}/${tag}-notes.png` }); }
      assert.strictEqual(await p.$$eval("main .note .nk", l => l.length), 0, "칸 이름 없음");
      assert.strictEqual(await p.$eval('main .note[data-d="2026-10-30"] .nbody', e => e.textContent), "손가락 감각 좋았음\n상체 까짐, 어프로치 발 모으기");
      assert.match(await a.text("main"), /리시브 자세 낮게/, "공유받은 노트");
      const st = await p.$eval('main .note[data-d="2026-10-30"]', e => { const c = getComputedStyle(e); return [c.borderTopWidth, c.borderLeftWidth, c.borderBottomWidth, c.backgroundColor]; });
      assert.deepStrictEqual(st.slice(0, 3), ["0px", "0px", "1px"], "상자 아님 · 아래 선만");
      await p.click('main .note[data-d="2026-10-30"]'); await p.waitForTimeout(300);
      assert.strictEqual(await p.$eval('main .note[data-d="2026-10-30"]', e => getComputedStyle(e).outlineStyle), "none", "누른 뒤 테두리 없음");
      assert.deepStrictEqual(await p.$$eval("#noteForm textarea", l => l.map(x => x.id)), ["nt-body"], "메모 한 칸");
      assert.strictEqual(await p.$eval("#nt-body", e => e.value), "손가락 감각 좋았음\n상체 까짐, 어프로치 발 모으기");
      if (dir) await p.screenshot({ path: `${dir}/${tag}-note-sheet.png` });
      if (tag === "m") {
        await p.fill("#nt-body", "손가락 감각 좋았음\n상체 까짐"); await p.click('#noteForm button[type="submit"]'); await p.waitForTimeout(500);
        const w = (await a.writes("training_notes")).pop(), row = Array.isArray(w[2]) ? w[2][0] : w[2];
        assert.deepStrictEqual([row.good, row.fix, row.next, row.body], [null, null, null, "손가락 감각 좋았음\n상체 까짐"]);
      } else { await p.click('[data-act="sheetclose"]'); await p.waitForTimeout(300); }
      clean(a); await a.ctx.close();
    }
  },
  // 디자인 다듬기 2(2026-12-20): 투표 줄 한 줄 · 카드 안 칩 · 피지컬 오늘 칸 안 · 엑셀 칩 줄 · 출석률 칸 테 없음 · 휴대폰 '관리자'
  async polish2(b) {
    const a = await openApp(b, "coach"), p = a.page;
    assert.ok(await p.$$eval(".nt-vote .mv-row", l => l.every(e => getComputedStyle(e).borderBottomWidth === "0px")), "투표 줄 아래 선 없음(위 선만)");
    assert.strictEqual(await p.$eval(".sh-view", e => e.innerText.trim()), "관리자", "휴대폰 화면 보기 = 관리자");
    assert.notStrictEqual(await p.$eval(".home-todo .mv-head .chip", e => getComputedStyle(e).backgroundColor), "rgb(255, 236, 214)", "할 일 숫자 주황 아님");
    await a.go("cup"); { const c = await p.$eval('.cup-card [class="chip"]', e => getComputedStyle(e).backgroundColor), card = await p.$eval(".boxes", e => getComputedStyle(e).backgroundColor); assert.notStrictEqual(c, card, "카드 안 칩이 카드와 다른 색"); }
    await a.go("train"); { const t = await p.$eval(".day .tdy", e => { const r = e.getBoundingClientRect(), d = e.closest(".day").getBoundingClientRect(); return r.top >= d.top; }); assert.ok(t, "오늘 = 칸 안"); }
    await a.go("scout"); assert.ok(await p.$(".sc-kind .sc-xl"), "엑셀 = 칩 줄 안"); assert.strictEqual(await p.$(".sec-head > .sc-xl"), null);
    await a.go("report"); assert.strictEqual(await p.$eval(".att-k:not(.on)", e => getComputedStyle(e).borderTopColor), "rgba(0, 0, 0, 0)", "출석률 칸 테 없음");
    clean(a); await a.ctx.close();
    // 세련 5차: 웹 홈 · 일정 달력은 스크롤해도 붙어 있음, 일정 달력 칸 60
    const w = await openApp(b, "coach", { width: 1280, height: 700 }), q = w.page;
    assert.strictEqual(await q.$eval(".home-cols .home-cal", e => getComputedStyle(e).position), "sticky", "웹 홈 달력 붙음");
    await w.go("season"); assert.strictEqual(await q.$eval(".sched-cols > .sched-cal", e => getComputedStyle(e).position), "sticky", "웹 일정 달력 붙음");
    assert.strictEqual(await q.$eval(".sched-cal .cd", e => e.offsetHeight), 60, "일정 달력 칸 60");
    clean(w); await w.ctx.close();
  },
  // 투표 창에서 바로 일정 수정(2026-12-20): 일정 권한(관리자 · 주장 · 부주장)만 '수정' → 교류전 · 대회 수정 창, 부원은 없음
  async voteedit(b) {
    const dir = process.env.SHOTDIR;
    let a = await openApp(b, "coach", { fonts: !!dir }), p = a.page;
    await p.evaluate(() => openVote("friendly", "f1")); await p.waitForTimeout(300);
    if (dir) await p.screenshot({ path: dir + "/voteedit-m.png" });
    await p.click("#voteForm .vote-ed"); await p.waitForTimeout(400);
    assert.ok(await p.evaluate(() => document.getElementById("confirmBox").hidden), "투표 창 닫힘");
    assert.match(await p.$eval("#fr-opp", e => e.value), /연세대/, "교류전 수정 창");
    await p.evaluate(() => { closeSheet(); openVote("event", "e1"); }); await p.waitForTimeout(300);
    await p.click("#voteForm .vote-ed"); await p.waitForTimeout(400); assert.strictEqual(await p.$eval("#ev-name", e => e.value), "서울대배", "대회 수정 창");
    clean(a); await a.ctx.close();
    a = await openApp(b, "player"); p = a.page;
    await p.evaluate(() => openVote("friendly", "f1")); await p.waitForTimeout(300);
    assert.strictEqual(await p.$("#voteForm .vote-ed"), null, "부원은 수정 없음");
    clean(a); await a.ctx.close();
  },
  // 수정 창 삭제 버튼(2026-12-23): 긴 창(대회 · 교류전)도 스크롤 없이 '저장' 옆에 보임, 추가 창엔 없음
  // 노션 일정 훈련 줄 → 자율 훈련(투표) 자동 생성: 정규 훈련 날 · 이미 자율 훈련 있는 날 · 지난 날 · 앱에서 만든 계획은 빼고 서버에 넘김
  async ntopen(b) {
    const a = await openApp(b, "coach"), p = a.page;
    const ds = await p.evaluate(async () => {
      const t = iso(today()), off = [1, 2, 3, 4, 5, 6, 7, 8].map(k => dAdd(t, k)).filter(d => !isTeamDay(infoOn(d)) && !["match", "tryout"].includes(infoOn(d).slot) && !opensOn(d).length), team = [1, 2, 3, 4, 5, 6, 7, 8].map(k => dAdd(t, k)).find(d => isTeamDay(infoOn(d)));
      const P = n => ({ title: "", goal: "", blocks: [], published: true, notion: n });
      state.practice = { [off[0]]: P(true), [off[1]]: P(false), [dAdd(t, -1)]: P(true), ...(team ? { [team]: P(true) } : {}) };
      window.__rpcs = []; await prNtOpenEnsure();
      return [off[0], (window.__rpcs || []).filter(r => r[0] === "notion_open_ensure").map(r => r[1].ds)];
    });
    assert.deepStrictEqual(ds[1], [[ds[0]]], "노션 계획 있는 자율 날만");
    await p.evaluate(async () => { window.__rpcs = []; await prNtOpenEnsure(); });
    assert.strictEqual(await p.evaluate(() => (window.__rpcs || []).filter(r => r[0] === "notion_open_ensure").length), 0, "같은 날짜면 다시 안 부름");
    clean(a); await a.ctx.close();
  },
  async delvis(b) {
    for (const width of [390, 1280]) {
      const a = await openApp(b, "coach", { width, height: 844, fonts: !!process.env.SHOTDIR }), p = a.page;
      const see = async (n, sel) => { await p.waitForTimeout(400); if (process.env.SHOTDIR) await p.screenshot({ path: `${process.env.SHOTDIR}/delvis-${n}-${width}.png` });
        assert.ok(await p.evaluate(sel => { const x = document.querySelector("#sheet .row-del" + sel); if (!x) return false; const r = x.getBoundingClientRect(), s = x.parentElement.querySelector('[type="submit"]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && Math.abs(r.top - s.top) < 4 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === x; }, sel), n + " 삭제 보임 " + width); await p.evaluate(() => closeSheet()); };
      await p.evaluate(() => openEditForm("friendly", "f1")); await see("friendly", '[data-act="delfriendly"]');
      await p.evaluate(() => openEditForm("event", "e1")); await see("event", '[data-act="delevent"]');
      const cup = await p.evaluate(() => { const c = (state.cups || [])[0]; if (!c) return null; state.cmpId = c.id; return { id: c.id, t: (c.teams[0] || {}).id, m: (c.matches[0] || {}).id }; });
      if (cup) { await p.evaluate(id => openCmpForm("cup", id), cup.id); await see("cup", '[data-act="cmpdelcup"]');
        if (cup.t) { await p.evaluate(id => openCmpForm("team", id), cup.t); await see("team", '[data-t="cup_teams"]'); }
        if (cup.m) { await p.evaluate(id => openCmpForm("match", id), cup.m); await see("match", '[data-t="cup_matches"]'); } }
      await p.evaluate(() => openForm("friendly")); assert.strictEqual(await p.$("#sheet .row-del"), null, "추가 창엔 없음");
      clean(a); await a.ctx.close();
    }
  },
  // 홈에서 자율 훈련 수정(2026-12-23): 훈련 관리 권한(attend)만 '수정', 투표는 그대로 · 시간 안 바꾸면 시간 안 씀 · 합동은 시간만(joint_set)
  async openedit(b) {
    const dir = process.env.SHOTDIR, seed = () => { const db = window.__db; db.open_sessions = [
      { id: "o1", date: "2026-11-01", start_time: "18:00", end_time: "21:00", place: null, note: null, joint: false, canceled: false, created_at: "2026-10-01T00:00:00Z" },
      { id: "o2", date: "2026-11-07", start_time: "18:00", end_time: "21:00", place: null, note: "공 챙기기", joint: false, canceled: false, created_at: "2026-10-01T00:00:00Z" }];
      db.open_votes = [{ session_id: "o2", player_id: "p1", going: true }, { session_id: "o2", player_id: "p2", going: true }]; return loadAll(true); };
    let a = await openApp(b, "coach", { fonts: !!dir }), p = a.page;
    await p.evaluate(seed); await a.go("home"); await p.waitForTimeout(400);
    await p.click('.home-votes .mv-open[data-type="open"][data-id="o2"]'); await p.waitForTimeout(300);
    if (dir) await p.screenshot({ path: dir + "/openedit-vote.png" });
    await p.click("#voteForm .vote-ed"); await p.waitForTimeout(400);
    if (dir) await p.screenshot({ path: dir + "/openedit-form.png" });
    assert.deepStrictEqual(await p.evaluate(() => ["op-date", "op-s", "op-e", "op-place", "op-note"].map(i => document.getElementById(i).value)), ["2026-11-07", "18:00", "21:00", "71동(구체육관) B코트", "공 챙기기"]);
    await p.evaluate(() => { document.getElementById("op-place").value = "체육관 A"; });
    await p.click('#openForm button[type="submit"]'); await p.waitForTimeout(500);
    let w = await a.writes("open_sessions"); assert.strictEqual(w.length, 1); assert.strictEqual(w[0][1], "update");
    assert.deepStrictEqual(w[0][2], { date: "2026-11-07", place: "체육관 A", note: "공 챙기기", vote_due: null }, "시간 안 바꾸면 시간 안 씀");
    assert.ok(await p.evaluate(() => document.getElementById("sheet").hidden && !!document.querySelector(".home-votes")), "홈 그대로");
    await p.evaluate(() => openEditOpen("o2")); await p.evaluate(() => { document.getElementById("op-s").value = "19:00"; });
    await p.click('#openForm button[type="submit"]'); await p.waitForTimeout(500);
    w = await a.writes("open_sessions"); assert.strictEqual(w[1][2].start_time, "19:00"); assert.strictEqual(w[1][2].end_time, "21:00");
    assert.deepStrictEqual(await a.writes("open_votes"), [], "투표 안 건드림");
    // 오늘 훈련 출석 · 달력 명단 창에서도
    await p.click('.today-abs [data-act="attwho"][data-id="o1"]'); await p.waitForTimeout(300);
    if (dir) await p.screenshot({ path: dir + "/openedit-who.png" });
    await p.click('#sheet [data-act="openedit"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.$eval("#op-date", e => e.value), "2026-11-01"); await p.evaluate(() => closeSheet());
    // 투표 마감: 기본 = 그 주 전 일요일 23:59(안 바꾸면 null), 직접 정하면 그 시각, 훈련 시작보다 늦으면 막음
    const ch = (id, v) => p.evaluate(([id, v]) => { const x = document.getElementById(id); x.value = v; x.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]), ow = () => a.writes("open_sessions");
    await p.evaluate(() => openEditOpen("o2")); assert.strictEqual(await p.evaluate(() => dueGetV()), "2026-11-01T23:59", "기본 마감");
    await ch("op-date", "2026-11-14"); assert.strictEqual(await p.evaluate(() => dueGetV()), "2026-11-08T23:59", "날짜 따라감"); await ch("op-date", "2026-11-07");
    await ch("vt-due-d", "2026-11-05"); await ch("vt-due-t", "21:00"); await p.click('#openForm button[type="submit"]'); await p.waitForTimeout(400);
    assert.strictEqual((await ow()).at(-1)[2].vote_due, new Date("2026-11-05T21:00:00+09:00").toISOString());
    const n0 = (await ow()).length; await p.evaluate(() => { closeSheet(); openEditOpen("o2"); }); await ch("vt-due-d", "2026-11-08"); await p.click('#openForm button[type="submit"]'); await p.waitForTimeout(300);
    assert.strictEqual((await ow()).length, n0, "훈련 뒤 마감은 막음");
    await p.evaluate(() => { closeSheet(); openForm("open"); }); await ch("op-date", "2026-11-14"); assert.strictEqual(await p.evaluate(() => dueGetV()), "2026-11-08T23:59", "추가 창 기본");
    await p.click('#openForm button[type="submit"]'); await p.waitForTimeout(400); assert.strictEqual((await ow()).at(-1)[2].vote_due, null);
    const vd = await p.evaluate(async () => { window.__db.open_sessions[1].vote_due = "2026-11-05T21:00:00+09:00"; window.__db.open_sessions[0].vote_due = "2026-11-01T09:00:00+09:00"; await loadAll(true); const o = openById("o2"), r = [dueTxt(o.date, o), voteLate(o.date, o), voteLate("2026-11-01", openById("o1"))]; openEditOpen("o2"); r.push(dueGetV()); closeSheet(); return r; });
    assert.deepStrictEqual(vd, ["마감 11/5 (목) 21:00", false, true, "2026-11-05T21:00"]);
    // 합동: 마감을 바꿨을 때만 joint_due(두 팀 같이)
    await p.evaluate(async () => { state.opens["2026-12-21"] = [{ id: "oj", date: "2026-12-21", start: "18:00", end: "21:00", place: "", note: "", created: "2026-12-01T00:00:00Z", due: null, joint: true, votes: {}, part: {} }]; window.__rpcs = []; openEditOpen("oj"); });
    assert.strictEqual(await p.evaluate(() => dueGetV()), "2026-12-20T23:59"); await ch("vt-due-d", "2026-12-18"); await p.click('#openForm button[type="submit"]'); await p.waitForTimeout(500);
    assert.deepStrictEqual(await p.evaluate(() => window.__rpcs.filter(x => /^joint_(set|due)$/.test(x[0]))), [["joint_set", { d: "2026-12-21", st: "18:00", en: "21:00", cancel: null }], ["joint_due", { d: "2026-12-21", due: new Date("2026-12-18T23:59:00+09:00").toISOString() }]]);
    await p.evaluate(seed);
    // 삭제: 확인 창에 날짜 · 투표 수, 아니요면 그대로, 네면 지우고 창 닫힘
    await p.evaluate(() => openEditOpen("o2")); await p.waitForTimeout(200);
    if (dir) await p.screenshot({ path: dir + "/openedit-del.png" });
    await p.click('#sheet [data-act="delopen"]'); await p.waitForTimeout(200);
    assert.match(await a.text("#confirmBox"), /자율 훈련을 삭제할까요\? .*투표 2명/); if (dir) await p.screenshot({ path: dir + "/openedit-ask.png" });
    const dels = () => a.writes("open_sessions").then(w => w.filter(x => x[1] === "delete").length);
    await p.click('#confirmBox [data-cf="0"]'); await p.waitForTimeout(300); assert.strictEqual(await dels(), 0, "아니요 = 그대로");
    await p.click('#sheet [data-act="delopen"]'); await p.waitForTimeout(200); await p.click('#confirmBox [data-cf="1"]'); await p.waitForTimeout(500);
    assert.strictEqual(await dels(), 1); assert.ok(await p.evaluate(() => document.getElementById("sheet").hidden), "창 닫힘");
    if (!await p.evaluate(() => !!openById("o2"))) await p.evaluate(seed);
    // 권한: 훈련 담당은 있음, 전력분석 담당 · 부원 보기는 없음
    for (const [v, want] of [["ops", true], ["vice", true], ["analyst", false], ["player", false]]) assert.strictEqual(await p.evaluate(v => { state.viewAs = v; render(); openVote("open", "o2"); return !!document.querySelector("#voteForm .vote-ed"); }, v), want, v);
    clean(a); await a.ctx.close();
    a = await openApp(b, "player"); p = a.page;
    await p.evaluate(seed); await p.evaluate(() => openVote("open", "o2")); assert.strictEqual(await p.$("#voteForm .vote-ed"), null, "부원은 수정 없음");
    await p.evaluate(() => openAttWho("2026-11-07", "o2")); assert.strictEqual(await p.$('#sheet [data-act="openedit"]'), null, "명단 창도 없음");
    clean(a); await a.ctx.close();
  },
  // 디자인 확인용 화면 사진 (SHOTDIR 있을 때만): node run.js shots → SHOTDIR/역할-화면.png
  async shots(b) {
    const dir = process.env.SHOTDIR; if (!dir) return;
    for (const [w, tag] of [[390, "m"], [1200, "d"]]) {
      const a = await openApp(b, "coach", { width: w, height: w === 390 ? 844 : 900, fonts: true });
      if (process.env.DARK) await a.page.emulateMedia({ colorScheme: "dark" });
      for (const v of (process.env.SHOTV || "home,season,cup,scout,train,practice,jp").split(",")) { await a.go(v); await a.page.waitForTimeout(500); await a.page.screenshot({ path: `${dir}/${tag}-${v}.png`, fullPage: !!process.env.FULL }); }
      { await a.go("scout"); await a.page.click('[data-act="scopen"][data-id="m1"]').catch(() => {}); await a.page.waitForTimeout(600); await a.page.screenshot({ path: `${dir}/${tag}-court.png` });
        if (tag === "m") { await a.page.click("#mnoteBtn").catch(() => {}); await a.page.fill("#mnoteTa", "상대 4번 오른쪽 공격 많음\n2세트부터 서브 6번 자리로").catch(() => {}); await a.page.waitForTimeout(300); await a.page.screenshot({ path: `${dir}/${tag}-memo.png` }); } }
      await a.ctx.close();
    }
  },
  // 작은 버튼 통일(2026-12-17): 목록 · 고정 · 접기 같은 보조 버튼 = 연파랑 알약 하나, 뒤로는 왼쪽 · 나머지 오른쪽 (사진: SHOTDIR, TAG=before|after)
  async smallbtn(b) {
    const dir = process.env.SHOTDIR, tag = process.env.TAG || "after";
    for (const [w, k] of [[390, "m"], [1200, "d"]]) {
      let a = await openApp(b, "coach", { width: w, height: 844, fonts: !!dir }), p = a.page;
      await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(600);
      await p.evaluate(() => { scMatch().yt = "https://youtu.be/abcdefghijk"; render(); }); await p.waitForTimeout(500);
      assert.ok(await p.$('#dock [data-act="dockpin"]'), "영상 띠 버튼");
      { const bk = await p.$eval('#dock .back', e => { const r = e.getBoundingClientRect(), v = document.querySelector("#dock .vid-frame").getBoundingClientRect(); return { x: r.left, y: r.top, vy: v.top }; });
        assert.ok(bk.x < 60 && bk.y < bk.vy, "목록 = 맨 왼쪽 위(영상 위)"); assert.strictEqual(await p.$eval(".sc-page > .sc-top", e => getComputedStyle(e).display), "none", "아래 목록 줄 없음"); }
      const st = await p.$eval('[data-act="scback"]', e => { const c = getComputedStyle(e); return { bg: c.backgroundColor, r: parseFloat(c.borderTopLeftRadius), h: e.offsetHeight, t: e.textContent.trim() }; });
      if (tag === "after") { assert.notStrictEqual(st.bg, "rgba(0, 0, 0, 0)", "보조 버튼 바탕 있음"); assert.ok(st.r >= 14, "알약 둥글기"); assert.strictEqual(st.t, "목록", "‹ 글자 대신 화살표 아이콘"); }
      { const wd = await p.evaluate(() => { const u = document.createElement("ul"); u.className = "watch sc-recent ct-rec"; u.innerHTML = '<li><span class="small">9 최수혁 · Block<small class="ct-by">x</small></span><span class="chip ok">점수</span><button class="btn link small ct-ed" type="button">⋯</button></li>'; document.querySelector("main").append(u); const b = u.querySelector(".ct-ed").getBoundingClientRect(), l = u.querySelector("li").getBoundingClientRect(); u.remove(); return { w: b.width, gap: l.right - b.right }; });
        if (tag === "after") { assert.ok(wd.w < 60, "기록 줄 ⋯ 버튼 작게 " + wd.w); assert.ok(wd.gap < 4, "⋯ 오른쪽 끝"); } }
      if (dir) await p.screenshot({ path: `${dir}/${tag}-${k}-scout.png`, clip: { x: 0, y: 0, width: w, height: k === "m" ? 560 : 420 } });
      if (dir && k === "m") { await p.emulateMedia({ colorScheme: "dark" }); await p.waitForTimeout(200); await p.screenshot({ path: `${dir}/${tag}-${k}-scout-dark.png`, clip: { x: 0, y: 0, width: w, height: 560 } }); await p.emulateMedia({ colorScheme: "light" }); }
      if (dir && k === "m") await p.screenshot({ path: `${dir}/${tag}-${k}-scout-full.png`, fullPage: true });
      clean(a); await a.ctx.close(); a = await openApp(b, "coach", { width: w, height: 844, fonts: !!dir }); p = a.page;
      await a.go("cup"); await p.click('[data-act="cupopen"][data-k="event:e1"]'); await p.waitForTimeout(500);
      if (dir) await p.screenshot({ path: `${dir}/${tag}-${k}-cup.png`, clip: { x: 0, y: 0, width: w, height: 520 } });
      clean(a); await a.ctx.close(); a = await openApp(b, "coach", { width: w, height: 844, fonts: !!dir }); p = a.page;
      await a.go("roster"); await p.click('[data-act="pedit"][data-pid="p2"]'); await p.waitForTimeout(500);
      if (dir) await p.screenshot({ path: `${dir}/${tag}-${k}-roster.png`, clip: { x: 0, y: 0, width: w, height: 420 } });
      clean(a); await a.ctx.close(); a = await openApp(b, "coach", { width: w, height: 844, fonts: !!dir }); p = a.page;
      await a.go("season"); await p.waitForTimeout(300); const e = await p.$('[data-act="editevent"]'); if (e) { await e.click(); await p.waitForTimeout(400); if (dir) await p.screenshot({ path: `${dir}/${tag}-${k}-sheet.png` }); }
      clean(a); await a.ctx.close();
    }
  },
  // 웹 편집 화면 사진 (SHOTDIR 있을 때만): 훈련 계획 편집 · 부원 고치기 · 일정 관리 · 정산
  async shotsedit(b) {
    const dir = process.env.SHOTDIR; if (!dir) return;
    const a = await openApp(b, "coach", { width: Number(process.env.W || 1440), height: 900, fonts: true }), p = a.page;
    await a.go("practice"); await p.click('[data-act="prnew"][data-k="tpl"]'); await p.waitForTimeout(400);
    await p.screenshot({ path: `${dir}/edit-practice.png` });
    await p.click('[data-act="predit"]'); await p.waitForTimeout(300); await p.screenshot({ path: `${dir}/view-practice.png` });
    await a.go("roster"); await p.click('[data-act="pedit"][data-pid="p2"]'); await p.waitForTimeout(300); await p.screenshot({ path: `${dir}/edit-intake.png`, fullPage: true });
    for (const v of ["sched", "money", "notes", "train", "season", "cup"]) { await a.go(v); await p.waitForTimeout(300); await p.screenshot({ path: `${dir}/w-${v}.png` }); }
    await a.ctx.close();
  },
  // 모든 화면을 코치·부원으로 열어 보고, 새로고침(저장본으로 먼저 그리기)까지
  async smoke(b) {
    for (const role of ["coach", "player"]) {
      const a = await openApp(b, role);
      assert.strictEqual(await a.page.evaluate(() => document.documentElement.dataset.ui), "soft");
      for (const v of VIEWS) { await a.go(v); assert.ok((await a.text("main")).length > 0, `${role} ${v} 빈 화면`); }
      await a.go("home"); await a.page.reload({ waitUntil: "domcontentloaded" }); await a.page.waitForTimeout(1500);
      assert.ok((await a.text("main")).length > 20, `${role} 새로고침 뒤 빈 화면`);
      clean(a); await a.ctx.close();
    }
  },
  // 띄엄띄엄 대회(삼육대배: 2주간 일요일만 12/13 · 12/20): 일정 창에서 날짜 고르기 → dates 저장, 그 날만 대회 · 사이 날은 평소 · 시작 · 끝 시간
  async evdays(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("cup"); await p.click('[data-act="cupadd"]'); await p.click('#sheet [data-act="addform"][data-f="tour"]'); await p.waitForTimeout(200);
    await p.fill("#ev-name", "삼육대배");
    await p.evaluate(() => { for (const [i, v] of [["ev-start", "2026-12-13"], ["ev-end", "2026-12-20"]]) { const x = document.getElementById(i); x.value = v; x.dispatchEvent(new Event("change", { bubbles: true })); } });
    assert.ok(await p.$eval("#ev-days", x => x.hidden), "처음엔 접혀 있음");
    await p.check("#ev-pick"); await p.waitForTimeout(100);
    assert.strictEqual(await p.$$eval("#ev-days input", l => l.length), 8, "12/13~12/20 여덟 날");
    assert.deepStrictEqual(await p.$$eval("#ev-days input:checked", l => l.map(x => x.value)), ["2026-12-13", "2026-12-20"], "처음엔 시작과 같은 요일(일)만");
    if (process.env.SHOTDIR) await p.screenshot({ path: path.join(process.env.SHOTDIR, "evdays.png") });
    await p.evaluate(() => { document.getElementById("ev-t1").value = "09:00"; document.getElementById("ev-t2").value = "18:00"; });
    await p.click('#eventForm button[type="submit"]'); await p.waitForTimeout(600);
    const w = (await a.writes("events")).find(x => x[1] === "insert");
    assert.deepStrictEqual([w[2].start_time, w[2].end_time], ["09:00", "18:00"], "시간 저장");
    assert.ok(w, "일정 저장"); assert.deepStrictEqual([w[2].start_date, w[2].end_date, w[2].dates], ["2026-12-13", "2026-12-20", ["2026-12-13", "2026-12-20"]]);
    const r = await p.evaluate(() => { const ev = events(), sd = d => seasonDay(d, ev); const e = normEvents(ev).find(x => x.name === "삼육대배");
      return { on: ["2026-12-13", "2026-12-16", "2026-12-20"].map(d => sd(d).slot === "match"), no: [sd("2026-12-20").dayNo, sd("2026-12-20").days], when: evWhen(e), next: evNext(e, "2026-12-14") }; });
    assert.deepStrictEqual(r.on, [true, false, true], "사이 날(12/16)은 대회 아님");
    assert.deepStrictEqual(r.no, [2, 2], "2/2일째"); assert.strictEqual(r.when, "12/13 · 12/20"); assert.strictEqual(r.next, "2026-12-20");
    await a.go("home"); await a.go("cup"); await p.waitForTimeout(200);
    assert.match(await a.text("main"), /삼육대배 대회 6인제 12\/13 · 12\/20/, "대회 목록에 두 날");
    assert.strictEqual(await p.evaluate(() => { state.calDay = "2026-12-13"; return evTime(state.events.find(e => e.name === "삼육대배")); }), "09:00–18:00");
    // 다시 열면 고른 날 그대로, 다 고르면 그냥 기간(dates 없음)
    const id = await p.evaluate(() => state.events.find(e => e.name === "삼육대배").id);
    await p.evaluate(id => openEditForm("event", id), id); await p.waitForTimeout(100);
    assert.ok(await p.$eval("#ev-pick", x => x.checked));
    assert.deepStrictEqual([await p.inputValue("#ev-t1"), await p.inputValue("#ev-t2")], ["09:00", "18:00"], "수정 창에 시간");
    assert.deepStrictEqual(await p.$$eval("#ev-days input:checked", l => l.map(x => x.value)), ["2026-12-13", "2026-12-20"]);
    await p.$$eval("#ev-days input", l => l.forEach(x => { x.checked = true; }));
    await p.click('#eventForm button[type="submit"]'); await p.waitForTimeout(400);
    const u = (await a.writes("events")).filter(x => x[1] === "update").at(-1);
    assert.deepStrictEqual([u[2].start_date, u[2].end_date, u[2].dates], ["2026-12-13", "2026-12-20", null]);
    clean(a); await a.ctx.close();
  },
  // 팀 이름 통일: 국민대 → 국민대 VAT, 서울대 · SNU → 서울대배구부 (교류전 상대 저장도)
  async teamname(b) {
    const a = await openApp(b, "coach"), p = a.page;
    const r = await p.evaluate(() => ["국민대", " 국민대학교 ", "국민대 VAT", "국민대vat", "서울대", "SNU", "snuvt", "서울대학교 배구부", "경희대", ""].map(teamNorm));
    assert.deepStrictEqual(r, ["국민대 VAT", "국민대 VAT", "국민대 VAT", "국민대 VAT", "서울대배구부", "서울대배구부", "서울대배구부", "서울대배구부", "경희대", ""]);
    assert.strictEqual(await p.evaluate(() => ctTA({})), "서울대배구부");
    clean(a); await a.ctx.close();
  },
  // 팀 영상 재생목록: yt-latest 영상 목록(최근 것 위) · 고르면 그 영상 · 다시 열면 새로 받음(켜 둔 앱에도 새 영상)
  async vidlist(b) {
    const a = await openApp(b, "coach"), p = a.page;
    // 재생목록 A: 오래된 것이 위(검은 폭격기들), B: 최근 것이 위(교류전) — 둘 다 제목 날짜로 최근 것 먼저
    await p.evaluate(() => { window.__ytItems = [{ id: "aaaaaaaaaa1", t: "26.11.18(수) 국교1" }, { id: "aaaaaaaaaa2", t: "26.11.18(수) 국교 2" }];
      const B = [{ id: "bbbbbbbbbb1", t: "26.10.25(일) OB vs YB 2" }, { id: "bbbbbbbbbb2", t: "26.10.25 (일) OB vs YB" }, { id: "bbbbbbbbbb3", t: "10/9(금) 9인제 교류전vs 국민대(2)" }, { id: "bbbbbbbbbb4", t: "2026.03.31 [서울교대:서울대] 6인제 교류전" }];
      sb.functions.invoke = async () => ({ data: { playlists: { pl1: { updated: "2026-11-01", count: window.__ytItems.length, items: window.__ytItems }, pl2: { updated: "2026-10-25", count: 4, items: B } } } });
      state.videos = [{ id: "pl1", kind: "playlist", cat: "friendly", title: "검은 폭격기들", yt: "PLtest", date: null, note: "" }, { id: "pl2", kind: "playlist", cat: "friendly", title: "2026 남자부 교류전", yt: "PLtest2", date: null, note: "" }]; state.ytUpd = null; });
    await a.go("video"); await p.waitForTimeout(300);
    await p.click('[data-act="vidopen"][data-id="pl1"]'); await p.waitForTimeout(200);
    assert.deepStrictEqual(await p.$$eval(".vid-items button", l => l.map(x => x.textContent)), ["26.11.18(수) 국교1", "26.11.18(수) 국교 2"], "같은 날은 1 → 2");
    assert.match(await p.$eval(".vid-frame iframe", f => f.src), /embed\/aaaaaaaaaa1\?rel=0&playlist=aaaaaaaaaa1,aaaaaaaaaa2$/, "고른 영상이 playlist 맨 앞");
    await p.click('.vid-items li:nth-child(2) button'); await p.waitForTimeout(100);
    assert.match(await p.$eval(".vid-frame iframe", f => f.src), /embed\/aaaaaaaaaa2\?rel=0&playlist=aaaaaaaaaa2,aaaaaaaaaa1&autoplay=1$/);
    // 새 영상이 재생목록 끝에 올라옴 → 1분 지나 다시 열면 맨 위 · 처음 틀 영상
    await p.evaluate(() => { window.__ytItems = [...window.__ytItems, { id: "aaaaaaaaaa3", t: "26.11.19(목) 교대교류전" }]; ytUpdAt = 0; state.vidSel = {}; state.vidOpen = null; });
    await a.go("home"); await a.go("video"); await p.waitForTimeout(300);
    await p.click('[data-act="vidopen"][data-id="pl1"]'); await p.waitForTimeout(200);
    assert.match(await a.text(".vid-items li:first-child"), /교대교류전/);
    assert.match(await p.$eval(".vid-frame iframe", f => f.src), /embed\/aaaaaaaaaa3\?/);
    assert.match(await a.text(".vid.open .vid-head"), /재생목록 3개/);
    // 최근 것이 위인 재생목록도 최근 날짜 먼저(같은 날 번호 없는 것 = 1편 먼저), 10/9 꼴 날짜도
    await p.click('[data-act="vidopen"][data-id="pl2"]'); await p.waitForTimeout(200);
    assert.deepStrictEqual(await p.$$eval(".vid-items button", l => l.map(x => x.textContent)), ["26.10.25 (일) OB vs YB", "26.10.25(일) OB vs YB 2", "10/9(금) 9인제 교류전vs 국민대(2)", "2026.03.31 [서울교대:서울대] 6인제 교류전"]);
    assert.match(await p.$eval(".vid-frame iframe", f => f.src), /embed\/bbbbbbbbbb2\?/);
    clean(a); await a.ctx.close();
  },
  // 불러오는 중: 도는 공 없이 회색 칸(스켈레톤) · 0.2초 뒤에 나타남 · 내용이 오면 위에서부터 차례로 떠오름 · 움직임 줄이기면 바로
  async loader(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await p.evaluate(() => { const d = document.createElement("div"); d.id = "ldtest"; d.innerHTML = loaderHtml() + loaderHtml(true); document.body.prepend(d); });
    assert.strictEqual(await p.$$eval("#ldtest .ball-spin, #ldtest svg", l => l.length), 0, "도는 공 없음");
    assert.ok(await p.$$eval("#ldtest .loader:not(.sm) .sk-card", l => l.length) >= 2, "큰 회색 칸");
    assert.strictEqual(await p.$$eval("#ldtest .loader.sm .sk", l => l.length), 2, "작은 회색 줄");
    assert.strictEqual(await p.$eval("#ldtest .loader", e => e.getAttribute("role")), "status");
    if (process.env.SHOTDIR) { await p.waitForTimeout(600); await p.screenshot({ path: path.join(process.env.SHOTDIR, "loader.png"), clip: { x: 0, y: 0, width: 390, height: 520 } }); }
    await p.evaluate(() => document.getElementById("ldtest").remove());
    // 불러오는 중 → 내용: 맨 위 칸들이 차례로(늦게 시작할수록 아래 칸) 떠오름
    const delays = await p.evaluate(() => {
      state.booting = true; render(); state.booting = false; render();
      return [...document.querySelectorAll("#main *")].flatMap(e => e.getAnimations().map(x => x.effect.getTiming().delay));
    });
    assert.ok(delays.length >= 2, "떠오르는 칸 " + delays.length);
    assert.deepStrictEqual(delays.slice(0, 3), [0, 55, 110]);
    // 떠오르는 중에 새 자료가 와서 다시 그려도 처음부터 다시 하지 않고 이어 감(턱 걸림 없음)
    const cont = await p.evaluate(() => { revealAt = performance.now() - 200; lastMain = ""; render(true); return [...document.querySelectorAll("#main *")].flatMap(e => e.getAnimations().map(x => x.effect.getTiming().delay)); });
    assert.ok(cont.length >= 1 && cont.every(d => d <= 0 - 200 + 7 * 55 + 1) && cont[0] < 0, "이어 감 " + JSON.stringify(cont));
    // 다른 메뉴로 넘어갈 때도 위에서부터
    const n = await p.evaluate(() => { go("sched"); return [...document.querySelectorAll("#main *")].filter(e => e.getAnimations().length).length; });
    assert.ok(n >= 1, "화면 넘김 떠오름");
    await p.emulateMedia({ reducedMotion: "reduce" });
    const n2 = await p.evaluate(() => { state.booting = true; render(); state.booting = false; render(); go("home"); return [...document.querySelectorAll("#main *")].filter(e => e.getAnimations().length).length; });
    assert.strictEqual(n2, 0, "움직임 줄이기면 바로");
    clean(a); await a.ctx.close();
  },
  // 정산(총무): 박계조배 손 정산 그대로 — 운전자 4명(전부 면제 · 유류비 6만 원씩 직접 적음) · 늦참 · 매니저 정액 1만 원 · 나머지 11명 4만 원씩.
  // 만들면 "비용 올려 주세요" 공지, 정산 공지 글(계좌는 직접), 부원도 내역 전부 보고 내 비용만 올림
  async settle(b) {
    const a = await openApp(b, "coach", { width: 1100, height: 900 }), p = a.page;
    const NM = { d1: "준우", d2: "기범", d3: "정모", d4: "종보", f1: "준호", f2: "현아" };
    await p.evaluate(NM => { const add = (id, name, pos) => { window.__db.players.push({ id, name, pos, adjust: {}, sort: 9 }); state.players[id] = { name, pos }; };
      for (const [id, name] of Object.entries(NM)) add(id, name, "OH"); for (let i = 3; i <= 11; i++) add("r" + i, "부원" + i, "MB"); }, NM);
    await a.go("money"); await p.waitForTimeout(300);
    assert.match(await a.text("main"), /정산 없음/);
    await p.evaluate(() => { state.events.push({ id: "evx", kind: "major", name: "투표배", start: "2026-10-20", end: "2026-10-21" }); state.evVotes["event:evx"] = { p2: { going: true }, d1: { going: false } }; });
    await p.click('[data-act="stnew"]'); await p.waitForTimeout(100);
    // 대회 고르면 참 투표한 사람 자동 체크 · 전체 / 전체 해제
    await p.selectOption("#st-ref", "event:evx"); await p.waitForTimeout(50);
    assert.deepStrictEqual(await p.evaluate(() => [...document.querySelectorAll('input[name="st-m"]:checked')].map(x => x.value)), ["p2"], "참 투표만 체크");
    const nAll = await p.locator('#st-cur input[name="st-m"]').count();
    await p.click("#st-all"); assert.match(await a.text("#st-n"), new RegExp(nAll + "명")); assert.strictEqual(await a.text("#st-all"), "전체 해제");
    await p.click("#st-all"); assert.match(await a.text("#st-n"), /^0명/); assert.strictEqual(await a.text("#st-all"), "전체");
    const mw = await p.evaluate(() => [document.querySelector("#st-cur").getBoundingClientRect().width, document.querySelector("#stTripForm .fields").getBoundingClientRect().width]);
    assert.ok(mw[0] > mw[1] * 0.9, "같이 간 사람 칸은 한 줄 다 씀");
    await p.fill("#st-title", "박계조배"); await p.evaluate(() => { document.getElementById("st-from").value = "2026-11-21"; document.getElementById("st-to").value = "2026-11-22"; });
    const ids = ["p1", "p2", "d1", "d2", "d3", "d4", "f1", "f2", ...Array.from({ length: 9 }, (_, i) => "r" + (i + 3))];
    for (const id of ids) await p.check(`input[name="st-m"][value="${id}"]`);
    assert.match(await a.text("#st-n"), /17명/);
    assert.strictEqual(await p.locator("#st-round").count(), 0, "올림 단위 없음"); assert.ok(await p.isChecked("#st-ntc"), "공지 기본");
    await p.click('#stTripForm button[type="submit"]'); await p.waitForTimeout(300);
    assert.match(await a.text("main h2"), /박계조배/);
    const nt = await p.evaluate(() => (window.__w || []).filter(x => x[0] === "notices" && x[1] === "insert").map(x => x[2]));
    assert.strictEqual(nt.length, 1); assert.match(nt[0].title, /박계조배 정산.*비용 올려/); assert.ok(nt[0].notify, "알림");
    const addItem = async (cat, amt, by, title) => { await p.click('[data-act="stitem"]'); await p.waitForTimeout(100); await p.selectOption("#st-cat", cat); await p.waitForTimeout(50);
      await p.fill("#st-amt", String(amt)); await p.fill("#st-it", title); await p.selectOption("#st-by", by); await p.click('#stItemForm button[type="submit"]'); await p.waitForTimeout(200); };
    await addItem("lodging", 150000, "p1", "숙소"); await addItem("food", 70000, "p2", "식비");
    await p.click('[data-act="stitem"]'); await p.waitForTimeout(100); await p.selectOption("#st-cat", "car"); await p.waitForTimeout(50);
    assert.match(await a.text("#st-carnote"), /주유 · 톨비 합계/); await p.click('[data-act="sheetclose"]');
    for (const d of ["d1", "d2", "d3", "d4"]) await addItem("car", 60000, d, "유류비 · 톨비");
    const it = await p.evaluate(() => stS().items[stS().open].map(x => [x.cat, x.amount, x.approx]));
    assert.deepStrictEqual(it[2], ["car", 60000, true], "유류비 = 직접 적은 대략 금액");
    // 운전자: 운전 켜면 전부 면제 / 늦참 · 매니저: 정액 1만 원
    for (const d of ["d1", "d2", "d3", "d4"]) { await p.click(`[data-act="stadj"][data-p="${d}"]`); await p.waitForTimeout(80); await p.check("#sa-drive");
      if (d === "d1") assert.strictEqual(await p.$$eval('input[name="sa-ex"]:checked', l => l.length), 5, "운전 = 전부 면제");
      await p.click('#stAdjForm button[type="submit"]'); await p.waitForTimeout(150); }
    for (const f of ["f1", "f2"]) { await p.click(`[data-act="stadj"][data-p="${f}"]`); await p.waitForTimeout(80); await p.fill("#sa-fix", "10000"); await p.click('#stAdjForm button[type="submit"]'); await p.waitForTimeout(150); }
    const rows = async () => Object.fromEntries(await p.$$eval(".st-t tbody tr", l => l.map(r => { const td = [...r.querySelectorAll("td")], t = e => e.innerText.replace(/\s+/g, " ").trim();
      return [t(td[0].querySelector("b")), [t(td[1].children[0]).replace("낼 ", ""), t(td[1].children[1]).replace("낸 ", ""), t(td[2].querySelector("b"))]]; })));
    const r = await rows();
    assert.deepStrictEqual(r["준우"], ["0원", "60,000원", "받음 60,000원"]);
    assert.deepStrictEqual(r["준호"], ["10,000원", "—", "보냄 10,000원"]);
    assert.deepStrictEqual(r["부원3"], ["40,000원", "—", "보냄 40,000원"]);
    assert.deepStrictEqual(r["최수혁"], ["40,000원", "150,000원", "받음 110,000원"]);
    assert.deepStrictEqual(r["홍길동"], ["40,000원", "70,000원", "받음 30,000원"]);
    assert.match(await a.text(".st-sum"), /460,000원[\s\S]*380,000원[\s\S]*380,000원/, "총 비용 · 총무가 받을 돈 · 보낼 돈");
    assert.deepStrictEqual(await p.evaluate(() => stCalc({ members: ["a", "b", "c"] }, [{ cat: "food", amount: 10000, paid_by: "a" }]).rows.map(r => r.owe)), [3333, 3333, 3333], "1원 단위");
    if (process.env.SHOTDIR) { await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(200); await p.screenshot({ path: path.join(process.env.SHOTDIR, "settle-m.png"), fullPage: true }); await p.setViewportSize({ width: 1100, height: 900 }); }
    // 정산 공지: 예전 카톡 모양, 계좌는 직접 적기 전엔 한 번 묻고 올림
    await p.click('[data-act="stnotice"]'); await p.waitForTimeout(100);
    const body = await p.inputValue("#sn-body");
    assert.match(body, /\[박계조배 정산 공지\]\n이번 박계조배를 거치며/);
    assert.match(body, /운전자 4명, 참가자 11명, 준호 10,000원, 현아 10,000원\n총 17명이 정산에 참여했습니다!/);
    assert.match(body, /- 유류비·톨비 240,000원 \(준우, 기범, 정모, 종보 운전/);
    assert.match(body, /⭐️금액\n준호, 현아 - 각 10,000원\n나머지 9명 \([^)]*\) - 각 40,000원/);
    assert.match(body, /먼저 낸 비용이 있는 분[\s\S]*최수혁 - 받을 돈 110,000원 \(150,000원 − 40,000원\)/);
    assert.match(body, /준우 - 받을 돈 60,000원/);
    assert.match(body, /⭐️ 계좌\n\(은행 · 계좌번호 · 이름을 적어 주세요\)$/);
    await p.fill("#sn-body", body.replace("(은행 · 계좌번호 · 이름을 적어 주세요)", "테스트은행 000 홍길동"));
    await p.click('#stNoticeForm button[type="submit"]'); await p.waitForTimeout(250);
    const nt2 = await p.evaluate(() => (window.__w || []).filter(x => x[0] === "notices" && x[1] === "insert").map(x => x[2]));
    assert.strictEqual(nt2.length, 2); assert.match(nt2[1].body, /테스트은행/); assert.ok(nt2[1].pinned && nt2[1].notify);
    // 확인 체크 · 영수증 확인
    await p.click('[data-act="stdone"][data-p="f1"]'); await p.waitForTimeout(150);
    assert.match(await a.text('[data-act="stdone"][data-p="f1"]'), /끝/);
    await p.click('[data-act="stok"]'); await p.waitForTimeout(150);
    assert.ok(await p.evaluate(() => stS().items[stS().open][0].ok), "영수증 확인");
    // 공금으로 먼저 낸 비용: 돌려받을 사람 없이 나누는 데만 들어감 (물품 11,000원 → 나머지 11명 1,000원씩 더)
    await addItem("gear", 11000, "__club", "구급 물품");
    const ci = await p.evaluate(() => { const l = stS().items[stS().open]; return l[l.length - 1]; });
    assert.ok(ci.from_club && ci.paid_by === null, "공금 = 낸 사람 없음");
    const r2 = await rows();
    assert.deepStrictEqual(r2["부원3"], ["41,000원", "—", "보냄 41,000원"]); assert.deepStrictEqual(r2["최수혁"], ["41,000원", "150,000원", "받음 109,000원"]);
    assert.match(await a.text(".st-items:last-of-type"), /구급 물품[\s\S]*공금/);
    assert.match(await p.evaluate(() => stNoticeText(stCur())), /이 중 11,000원은 공금으로 먼저 냈어요/);
    clean(a); await a.ctx.close();
    // 부원: 내역 전부(다른 사람 금액 · 비용까지) 보고, 내 비용만 올리기 · 낸 사람은 나
    const c = await openApp(b, "player"), q = c.page;
    await q.evaluate(() => { const db = window.__db; db.settle_trips.push({ id: "tr1", title: "박계조배", date_from: "2026-11-21", date_to: "2026-11-22", members: ["p1", "p2"], adj: { p1: { drive: true, ex: ["lodging", "food", "car", "gear", "etc"] } }, done: {} });
      db.settle_items.push({ id: "i1", trip_id: "tr1", cat: "food", amount: 80000, paid_by: "p2", author: "u2", receipts: ["men/tr1/u2/1.jpg"], ok: true }, { id: "i2", trip_id: "tr1", cat: "car", amount: 50000, paid_by: "p1", author: "u1", receipts: [], approx: true, ok: false }); });
    await c.go("money"); await q.waitForTimeout(300);
    assert.match(await c.text("main"), /박계조배[\s\S]*나: 받을 돈 0원|박계조배[\s\S]*비용 130,000원/);
    assert.ok(!(await q.$('[data-act="stnew"]')), "부원은 정산을 못 만듦");
    await q.click('[data-act="stopen"]'); await q.waitForTimeout(300);
    const pr = await q.$$eval(".st-t tbody tr", l => l.map(r => r.innerText.replace(/\s+/g, " ")));
    assert.strictEqual(pr.length, 2, "다른 사람 금액도 보임"); assert.ok(pr.some(x => /최수혁.*운전.*받음 50,000원/.test(x)), pr.join("|"));
    assert.ok(await q.$(".st-item img.st-pic"), "영수증 사진");
    assert.ok(!(await q.$('[data-act="stadj"]')) && !(await q.$('[data-act="stdone"]')) && !(await q.$('[data-act="stnotice"]')), "관리 버튼 없음");
    assert.ok(!(await q.$('.st-item [data-act="stitem"]')), "남의 비용 · 확인된 비용은 못 고침");
    await q.click('[data-act="stitem"]'); await q.waitForTimeout(100);
    assert.ok(!(await q.$("#st-by")), "낸 사람은 나로 고정");
    await q.selectOption("#st-cat", "gear"); await q.fill("#st-amt", "12000"); await q.fill("#st-it", "물 · 아이싱");
    await q.click('#stItemForm button[type="submit"]'); await q.waitForTimeout(300);
    const ins = await q.evaluate(() => (window.__w || []).filter(x => x[0] === "settle_items" && x[1] === "insert").map(x => x[2]));
    assert.strictEqual(ins.length, 1); assert.strictEqual(ins[0].paid_by, "p2"); assert.strictEqual(ins[0].trip_id, "tr1"); assert.strictEqual(ins[0].ok, undefined);
    clean(c); await c.ctx.close();
  },
  // 날짜·시간 고르기: 달력(오늘) · 시·분 바퀴(15분) · 같은 칸 끝 시간은 시작 다음 정각부터
  async picker(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await p.evaluate(() => openForm("friendly")); await p.waitForTimeout(300);
    await p.click("#fr-date + .dtp-btn"); await p.click(".dtp-days button.today");
    assert.strictEqual(await p.evaluate(() => document.getElementById("fr-date").value), "2026-11-01");
    assert.match(await p.evaluate(() => document.querySelector("#fr-date + .dtp-btn").textContent), /11월 1일 \(일\)/);
    await p.click("#fr-start + .dtp-btn");
    assert.deepStrictEqual(await p.evaluate(() => [...document.querySelectorAll('.dtp-col[data-k="m"] button')].map(x => x.textContent)), ["00", "15", "30", "45"]);
    await p.evaluate(() => { document.querySelector('.dtp-col[data-k="h"]').scrollTop = 18 * 40; }); await p.waitForTimeout(250);
    await p.click(".dtp-ok");
    assert.strictEqual(await p.evaluate(() => document.getElementById("fr-start").value), "18:00");
    await p.click("#fr-end + .dtp-btn"); await p.waitForTimeout(150);
    assert.strictEqual(await p.evaluate(() => document.querySelector('.dtp-col[data-k="h"] .sel').textContent), "19", "끝 시간은 시작 다음 정각부터");
    await p.keyboard.press("Escape");
    assert.ok(await p.evaluate(() => !document.getElementById("sheet").hidden), "Esc 는 고르기 창만 닫음");
    await p.evaluate(() => { document.getElementById("fr-start").value = "09:30:00"; });
    assert.strictEqual(await p.evaluate(() => document.getElementById("fr-start").value), "09:30");
    clean(a); await a.ctx.close();
  },
  // 다른 팀(여자부) 훈련 합류: 월·목만, 그 팀 교류전(11/5)·훈련 없음(11/9) 빠짐, 바뀐 시간(11/12 19:00) 반영, 시간 남기기
  // ESC(2026-12-18): 맨 위 창 하나만 닫힘 — 투표 창 · 삭제 확인 창(아래 창은 그대로) · 아래 창 · 설정 · 날짜 고르기는 고르기 창만 · 알림 켜기 창은 안 닫힘
  async esc(b) {
    const a = await openApp(b, "player"), p = a.page;
    const shown = id => p.evaluate(id => { const e = document.getElementById(id); return !!e && !e.hidden; }, id);
    await p.click('.home-votes .mv-row:nth-child(1) [data-act="votequick"][data-go="0"]'); await p.waitForTimeout(300);
    assert.ok(await shown("confirmBox"), "투표 창 열림");
    await p.keyboard.press("Escape"); await p.waitForTimeout(100);
    assert.ok(!(await shown("confirmBox")), "ESC = 투표 창 닫힘");
    await p.evaluate(() => openSheet("테스트", "2분", "")); await p.waitForTimeout(200);
    await p.evaluate(() => { confirmDel("지울까요?"); }); await p.waitForTimeout(100);
    await p.keyboard.press("Escape"); await p.waitForTimeout(100);
    assert.ok(!(await shown("confirmBox")) && await shown("sheet"), "확인 창만 닫히고 아래 창은 그대로");
    await p.keyboard.press("Escape"); await p.waitForTimeout(100);
    assert.ok(!(await shown("sheet")), "다음 ESC = 아래 창 닫힘");
    await p.click("#setBtn"); await p.waitForTimeout(300);
    assert.ok(await shown("setpanel"), "설정 열림");
    await p.keyboard.press("Escape"); await p.waitForTimeout(100);
    assert.ok(!(await shown("setpanel")), "ESC = 설정 닫힘");
    await p.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<div class="cf-wrap" id="pushGate"><div class="cf-card push-gate"></div></div>'));
    await p.keyboard.press("Escape"); await p.waitForTimeout(100);
    assert.ok(await shown("pushGate"), "알림 켜기 창은 ESC로 안 닫힘");
    clean(a); await a.ctx.close();
  },
  // 모빈 참고(2026-12-09): 공지 ⋯ 관리 · 홈 투표 참 · 불참 바로 누름(참 = 바로 저장, 불참 = 사유 창) · 큰 날짜 접힘 · 일정 아젠다 · 아래 창 끌어내려 닫기
  async mobbin(b) {
    const a = await openApp(b, "player", { height: 600 }), p = a.page;
    await p.click('.home-votes [data-act="votequick"][data-go="1"]'); await p.waitForTimeout(800);
    const w = (await a.writes("event_votes")).at(-1);
    assert.deepStrictEqual([w[2].ref_id, w[2].going], ["e2", true], "참 한 번에 저장");
    assert.ok(await p.$('.home-votes .vote-seg button.on.go'), "참 칸 켜짐");
    await p.click('.home-votes .mv-row:nth-child(1) [data-act="votequick"][data-go="0"]'); await p.waitForTimeout(300);
    assert.ok(await p.$eval('#voteForm input[name="vt-go"][value="0"]', x => x.checked), "불참은 사유 창");
    assert.ok(!(await p.$eval("#confirmBox", x => x.hidden)), "창 열림");
    await p.click('#voteForm [data-cf="0"]');
    assert.strictEqual(await p.$eval("#ltitle", x => x.textContent), "", "처음엔 위 띠 제목 없음");
    await p.evaluate(() => scrollTo(0, 200)); await p.waitForTimeout(200);
    assert.strictEqual(await p.$eval("#ltitle", x => x.textContent), "11.01", "큰 날짜가 위 띠로");
    await a.go("season"); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => document.documentElement.classList.contains("hero-gone")), false, "다른 화면은 섹션 제목");
    const days = await p.$$eval(".sched-list .ag-day", l => l.map(x => x.querySelector(".ag-d").innerText.replace(/\s+/g, " ")));
    assert.deepStrictEqual(days, ["2 월", "4 수", "6 금", "7 토", "8 일", "11 수", "12 목", "13 금"], "날짜 왼쪽 열 한 번씩(2주)");
    clean(a); await a.ctx.close();
    const c = await openApp(b, "coach"), q = c.page;
    // 공지: 고정은 핀 · 고정/삭제 글자 버튼 없음 · ⋯ → 아래 창
    await q.evaluate(() => { state.notices = [{ id: "n1", title: "TEST", body: "", created: new Date().toISOString(), pinned: true }]; render(); }); await q.waitForTimeout(200);
    assert.ok(await q.$(".nt-list .notice.pinned .nt-pin"), "핀 아이콘");
    assert.strictEqual(await q.$('.nt-list [data-act="ntpin"]'), null, "카드에 고정 버튼 없음");
    await q.click('[data-act="ntmore"][data-id="n1"]'); await q.waitForTimeout(200);
    assert.deepStrictEqual(await q.$$eval("#sheet .act-list button", l => l.map(x => x.textContent)), ["고정 풀기", "삭제"]);
    await q.click('#sheet [data-act="ntpin"]'); await q.waitForTimeout(400);
    assert.ok((await c.writes("notices")).some(x => x[1] === "update" && x[2].pinned === false), "고정 풀기 저장");
    assert.ok(await q.$eval("#sheet", x => x.hidden), "창 닫힘");
    await c.go("cup"); await q.click('[data-act="cupadd"]'); await q.click('#sheet [data-act="addform"][data-f="tour"]'); await q.waitForTimeout(300);
    assert.strictEqual(await q.$eval("#eventForm > .row:last-child", x => getComputedStyle(x).position), "sticky", "저장 버튼 바닥 고정");
    await q.evaluate(() => { const sh = document.querySelector("#sheet .sheet"), r = sh.getBoundingClientRect(), T = (type, y) => { const t = new Touch({ identifier: 1, target: sh, clientX: 100, clientY: y }); sh.dispatchEvent(new TouchEvent(type, { touches: type === "touchend" ? [] : [t], changedTouches: [t], bubbles: true })); };
      T("touchstart", r.top + 10); T("touchmove", r.top + 150); T("touchend", r.top + 150); });
    await q.waitForTimeout(300);
    assert.ok(await q.$eval("#sheet", x => x.hidden), "끌어내려 닫힘");
    clean(c); await c.ctx.close();
  },
  async guest(b) {
    const a = await openApp(b, "player"), p = a.page;
    await a.go("season");
    const rows = await p.evaluate(() => [...document.querySelectorAll("li.guest")].map(l => (l.closest(".ag-day").querySelector(".ag-d").getAttribute("aria-label") + " " + l.innerText).replace(/\s+/g, " ")));
    assert.strictEqual(rows.length, 2, rows.join(" / ")); // 다가오는 일정 2주(날짜는 왼쪽 열)
    assert.match(rows[0], /11월 2일 \(월\) 여자부 정규 훈련 · 18:00–22:00/);
    await p.click("li.guest button[data-act=guestgo]");
    await p.evaluate(() => { document.getElementById("gs-s").value = "19:00"; });
    await p.click("#guestForm button[type=submit]"); await p.waitForTimeout(300);
    assert.deepStrictEqual((await a.writes("guest_votes"))[0][2], { host_team: "women", date: "2026-11-02", player_id: "p2", start_time: "19:00", end_time: "22:00" });
    assert.match(await a.text("li.guest"), /참가 19:00–22:00/);
    assert.strictEqual(await p.evaluate(() => document.querySelectorAll(".cd.k-guest").length), 1, "달력에 합류 표시");
    assert.match(await p.$eval(".cd.k-guest", x => x.getAttribute("aria-label")), /여자부 훈련 참가/, "이름: 여자부 훈련 참가");
    clean(a); await a.ctx.close();
    // 받는 쪽(관리자)은 우리 정규 훈련 줄에 누가 몇 시에 오는지
    const c = await openApp(b, "coach"); await c.go("season");
    assert.doesNotMatch(await c.text(".sched-list"), /김여부/, "명단은 참석을 눌러야");
    await c.page.click('.sched-list [data-act="attwho"]'); await c.page.waitForTimeout(300);
    assert.match(await c.text("#sheet"), /여자부 1 김여부 S · 19:00–21:00/);
    clean(c); await c.ctx.close();
  },
  // 교류전 투표 대상: 지정(p1만)이면 p2 는 대상 아님 · 내 투표에 없음, 저장 값 vote_to
  async friendly(b) {
    const a = await openApp(b, "player", { now: new Date("2026-11-04T10:00:00+09:00") }), p = a.page; // 다가오는 일정은 1주만 → 11/8 교류전이 들어오게
    await a.go("season");
    assert.match(await a.text(".sched-list"), /연세대와 교류전 · 14:00–17:00 댓글 지정 1명 참석 0 미응답 1 대상 아님/);
    await a.go("home");
    assert.doesNotMatch(await a.text(".home-votes .nt-vote"), /연세대/);
    clean(a); await a.ctx.close();
    const c = await openApp(b, "coach"), q = c.page;
    await c.go("home"); assert.match(await c.text(".home-votes .nt-vote"), /연세대/);
    // 교류전 줄도 정규 · 자율 훈련처럼 '참석 N' 칩 → 누르면 투표 창 명단
    await c.go("season"); await q.evaluate(() => { state.evVotes = { "friendly:f1": { p1: { going: true } } }; state.dirty = false; render(); }); await q.waitForTimeout(200);
    assert.strictEqual(await c.text('.sched-list .chip-btn[data-type="friendly"][data-id="f1"]'), "참석 1");
    await q.click('.sched-list .chip-btn[data-type="friendly"][data-id="f1"]'); await q.waitForTimeout(300);
    assert.match(await c.text("#voteForm"), /최수혁/); await q.click('#voteForm [data-cf="0"]'); await q.waitForTimeout(100);
    await q.evaluate(() => openForm("friendly")); await q.waitForTimeout(300);
    await q.check('input[name="fr-to"][value="pick"]');
    assert.ok(await q.isVisible("#fr-to-list"));
    await q.check('#fr-to-list input[value="p2"]');
    await q.evaluate(() => { document.getElementById("fr-date").value = "2026-11-15"; document.getElementById("fr-opp").value = "고려대"; });
    await q.click("#friendlyForm button[type=submit]"); await q.waitForTimeout(300);
    assert.deepStrictEqual((await c.writes("friendlies"))[0][2].vote_to, ["p2"]);
    clean(c); await c.ctx.close();
  },
  // 투표한 뒤 내 버튼(참 · 불참) 글자가 보이는지: 예전엔 흰 글자 + 투명 바탕이라 빈 상자로 보였음. 교류전 상세 '수정'이 따로 한 줄 차지하지 않게
  async votebtn(b) {
    const a = await openApp(b, "coach", { width: 1200, height: 800 }), p = a.page;
    for (const [going, label] of [[true, "참"], [false, "불참"]]) {
      await a.go("fr"); await p.evaluate(g => { state.evVotes = { "friendly:f1": { p1: { going: g } } }; state.dirty = false; render(); }, going); await p.waitForTimeout(200);
      if (!(await p.$(".jp-head"))) { await p.click('[data-act="cupopen"][data-k="friendly:f1"]'); await p.waitForTimeout(400); }
      const s = await p.$eval(".ev-vote .vote-btn", x => { const c = getComputedStyle(x); return [x.textContent, c.color, c.backgroundColor]; });
      assert.strictEqual(s[0], label);
      if (going) assert.notStrictEqual(s[2], "rgba(0, 0, 0, 0)", "참 = 파랑 채움(흰 글자)");
      assert.notStrictEqual(s[1], s[2], label + " 글자 = 바탕");
    }
    const [t, e] = await p.evaluate(() => [".jp-head h2", ".jp-head .ev-acts"].map(s => document.querySelector(s).getBoundingClientRect().top));
    assert.ok(e - t < 20, "수정 버튼은 제목 옆에");
    clean(a); await a.ctx.close();
  },
  // 교류전 세트별 출전 고르기: 그 교류전 투표 참(늦참 포함)만 목록에, 이미 넣은 사람은 참이 아니어도 남음
  async setmem(b) {
    const a = await openApp(b, "coach", { width: 1200, height: 800 }), p = a.page;
    await p.evaluate(() => { [["p3", "김참", "OH"], ["p4", "박늦", "MB"], ["p5", "이불", "OP"], ["p6", "정무", "L"]].forEach(([id, name, pos], i) => { state.players[id] = { name, pos, number: 30 + i }; }); });
    await a.go("fr"); await p.evaluate(() => { cupState().key = "friendly:f1"; cupState().lineups["friendly:f1"] = { 1: { members: ["p5"] } };
      state.evVotes = { "friendly:f1": { p3: { going: true }, p4: { going: true, mode: "late", at: "15:00" }, p5: { going: false }, p2: { going: false } } }; state.dirty = false; render(); });
    await p.waitForTimeout(300);
    const ids = () => p.$$eval("#setMemForm input[type=checkbox]", l => l.map(x => x.value + (x.checked ? "*" : "")));
    assert.deepStrictEqual((await ids()).sort(), ["p3", "p4", "p5*"], "참 · 늦참 + 이미 넣은 사람");
    await p.uncheck('#setMemForm input[value="p5"]'); await p.click("#setMemForm button[type=submit]"); await p.waitForTimeout(300);
    assert.deepStrictEqual((await ids()).sort(), ["p3", "p4"], "뺀 불참자는 목록에서 사라짐");
    await p.evaluate(() => { state.evVotes = {}; cupState().lineups["friendly:f1"] = {}; state.dirty = false; render(); }); await p.waitForTimeout(200);
    assert.match(await a.text("#setMemForm"), /참 투표 없음/);
    clean(a); await a.ctx.close();
  },
  // 실시간 라인업 (전력분석 Edit Lineup 처럼): 두 팀 한 창, SNU 는 명단 포지션으로 자동 배치된 채로 열림, 교류전 상대는 이름표 → 번호로 바꿔 저장
  async rotation(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await p.evaluate(() => { // 부원 6명 더 (자동 배치가 되게)
      [["p3", "김OH", "OH"], ["p4", "박OH", "OH"], ["p5", "이MB", "MB"], ["p6", "정OP", "OP"], ["p7", "한L", "L"], ["p8", "오S", "S"]].forEach(([id, name, pos], i) => { state.players[id] = { name, pos, number: 20 + i }; });
      lvForm("friendly:f1"); });
    await p.waitForTimeout(200);
    await p.click("#lvForm button[type=submit]"); await p.waitForTimeout(300);
    await a.go("fr"); await p.evaluate(() => { cupState().key = "friendly:f1"; state.live.open = (lv().games["friendly:f1"] || [])[0]?.id; state.dirty = false; render(); }); await p.waitForTimeout(400);
    assert.ok(await p.$('[data-act="lvros"]'), "라인업 버튼");
    assert.strictEqual(await p.$('[data-act="lvswap"], [data-act="lvauto"]'), null, "옛 명단 · 로테 도구 없음");
    await p.click('[data-act="lvros"]'); await p.waitForTimeout(200);
    const f = await p.evaluate(() => ({ us: [1, 2, 3, 4, 5, 6].map(z => document.getElementById(`lvl-us-${z}`).value), lib: document.getElementById("lvl-us-l").value,
      opp: [1, 2, 3, 4, 5, 6].map(z => document.getElementById(`lvl-opp-${z}`).value), opos: document.getElementById("lvp-opp-1").value }));
    assert.ok(f.us.every(Boolean) && new Set(f.us).size === 6, "SNU 6자리 자동 " + f.us);
    assert.strictEqual(f.lib, "p7", "리베로 자동");
    assert.deepStrictEqual(f.opp, ["S", "OH1", "MB1", "OP", "OH2", "MB2"]);
    assert.strictEqual(f.opos, "S");
    // 상대 1번 자리를 등번호 9(S)로. 로테 번호 · 첫 서브 칸은 없음 (넣은 자리 = 시작 자리)
    assert.strictEqual(await p.$("#lvl-rot, #lvl-orot, #lvl-serve"), null, "로테 번호 · 첫 서브 칸 없음");
    await p.evaluate(() => { document.getElementById("lvl-opp-1").value = "9"; });
    await p.click("#lvLineupForm button[type=submit]"); await p.waitForTimeout(300);
    const g = await p.evaluate(() => { const g = lvGame(); return { st: { rot: g.sets[1].rot, orot: g.sets[1].orot, serve: g.sets[1].serve }, opp: g.sets[1].lu.opp, ros: g.roster.opp.find(x => String(x.no) === "9") }; });
    assert.deepStrictEqual(g.st, { rot: 1, orot: 1, serve: undefined });
    await p.click('[data-act="lvfirst"][data-v="opp"]'); await p.waitForTimeout(150); // 첫 서브는 기록 화면에서
    assert.deepStrictEqual(g.opp.slots, [9, "OH1", "MB1", "OP", "OH2", "MB2"]);
    assert.strictEqual(g.opp.rot, 1);
    assert.deepStrictEqual(g.ros, { no: 9, pos: "S" });
    // 교체(상대): 나감 OH1 → 포지션 OH 자동 → 번호 15 → 교체, 다음엔 번호 없이 MB1 → MB3 이름표
    await p.click('[data-act="lvside"][data-v="opp"]'); await p.waitForTimeout(150);
    await p.click('[data-act="lvsub"]'); await p.waitForTimeout(150);
    const oz = await p.evaluate(() => { const s = lvState(lvGame(), lv().rallies[lvGame().id] || [], 1), on = lvCourtOn(lvGame(), "opp", s, 1); return { oh: on.vals.indexOf("OH1") + 1, mb: on.vals.indexOf("MB1") + 1 }; });
    await p.click(`[data-act="lvsubout"][data-v="${oz.oh}"]`); await p.waitForTimeout(100);
    assert.strictEqual(await p.$eval("#lvSubPos", e => e.value), "OH", "나간 선수 포지션이 기본 (번호 칸 옆)");
    await p.fill("#lvSubNew", "15"); await p.press("#lvSubNew", "Enter"); await p.waitForTimeout(300);
    await p.click('[data-act="lvsub"]'); await p.waitForTimeout(150);
    await p.click(`[data-act="lvsubout"][data-v="${oz.mb}"]`); await p.click('[data-act="lvsubok"]'); await p.waitForTimeout(300);
    const sb = await p.evaluate(() => { const g = lvGame(), r = g.roster.opp; return { r15: r.find(x => String(x.no) === "15"), mb3: r.find(x => x.no === "MB3"), slots: g.sets[1].lu.opp.slots }; });
    assert.deepStrictEqual(sb.r15, { no: 15, pos: "OH" });
    assert.deepStrictEqual(sb.mb3, { no: "MB3", pos: "MB" });
    assert.ok(sb.slots.includes(15) && sb.slots.includes("MB3") && !sb.slots.includes("OH1") && !sb.slots.includes("MB1"), String(sb.slots));
    // 교체 명단에서 잘못 넣은 번호 지우기 (✕) → 명단에서 빠짐
    await p.click('[data-act="lvsub"]'); await p.waitForTimeout(150);
    await p.click('[data-act="lvsubdel"][data-v="OH1"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => lvGame().roster.opp.some(x => x.no === "OH1")), false, "OH1 지움");
    assert.strictEqual(await p.$('[data-act="lvsubin"][data-v="OH1"]'), null);
    await p.evaluate(() => closeSheet());
    await p.click('[data-act="lvside"][data-v="us"]');
    // 6자리를 다 안 채우면 저장 안 됨
    await p.click('[data-act="lvros"]'); await p.waitForTimeout(200);
    await p.evaluate(() => { document.getElementById("lvl-opp-2").value = ""; });
    await p.click("#lvLineupForm button[type=submit]"); await p.waitForTimeout(200);
    assert.ok(await p.isVisible("#lvLineupForm"), "빈 칸 있으면 창 그대로");
    clean(a); await a.ctx.close();
  },
  // 코트 리베로 칸 색 (soft의 .lib 목록 규칙이 지우지 않게) · 옆 칸 팀 이름 줄임 · 메모 칸 있어도 위 메뉴 그대로
  async ctlib(b) {
    const a = await openApp(b, "coach", { width: 1200, height: 900 }), p = a.page;
    await p.evaluate(() => { const m = window.__db.scout_matches[0]; m.opponent = "경상국립대학교"; });
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(500);
    const bg = await p.$$eval(".ct-court .ct-p.lib", l => l.map(x => getComputedStyle(x).backgroundColor));
    assert.ok(bg.length >= 2, "리베로 칸");
    assert.strictEqual(await p.$$eval(".ct-side .ct-p", l => l.length), 0, "코트 안에 있는 리베로는 옆 칸에 또 안 나옴");
    for (const c of bg) assert.ok(!/rgba\(0, 0, 0, 0\)|transparent/.test(c), "리베로 칸 색: " + c);
    const nm = await p.$$eval(".ct-sname", l => l.map(x => x.textContent));
    assert.ok(nm.includes("경상국립대"), "학교 이름 줄임: " + nm);
    const tb = () => p.evaluate(() => [document.getElementById("tabbar").getBoundingClientRect().height, Math.round(document.getElementById("setBtn").getBoundingClientRect().right)]), h1 = await tb();
    await a.go("home"); await p.waitForTimeout(200);
    assert.deepStrictEqual(h1, await tb(), "메모 칸 있어도 위 메뉴 높이 · 오른쪽 위 아이콘 자리 그대로");
    clean(a); await a.ctx.close();
  },
  // 9인제 서브 타순표: 맨 아래 15번 줄도 아래 선이 닫힘(전역 tr:last-child 규칙에 안 지워짐)
  async sstbl(b) {
    const a = await openApp(b, "coach", { width: 1200, height: 900 }), p = a.page;
    await a.go("cup"); await p.click('[data-act="cupopen"][data-k="event:e2"]'); await p.waitForTimeout(800);
    const r = await p.$eval(".ss-tbl", t => { const tb = t.getBoundingClientRect(), last = t.querySelector("tr:last-child td"), cs = getComputedStyle(t), lc = getComputedStyle(last);
      return { closed: parseFloat(cs.borderBottomWidth) > 0 || parseFloat(lc.borderBottomWidth) > 0, rows: t.querySelectorAll("tr").length }; });
    assert.ok(r.closed, "표 아래 선"); assert.strictEqual(r.rows, 21);
    if (process.env.SHOTDIR) { await p.$eval(".ss-tbl tr:last-child", e => e.scrollIntoView({ block: "center" })); await p.waitForTimeout(200); await p.screenshot({ path: path.join(process.env.SHOTDIR, "sstbl.png") }); }
    clean(a); await a.ctx.close();
  },
  // 전력분석 = 예전 프로그램: 선수 → Attack → Spike Kill → 떨어진 자리 누르기 → 점수 · x/y/구역 저장, 분석 탭에 점
  async scout(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("scout"); await p.waitForTimeout(300);
    assert.match(await a.text("main"), /전력분석/);
    await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(400);
    await p.click('.ct-court .ct-p.us[data-v="2"]'); await p.waitForTimeout(150);
    await p.click('[data-act="ctcat"][data-v="attack"]'); await p.click('[data-act="ctact"][data-a="kill"]'); await p.waitForTimeout(150);
    assert.ok(await p.isVisible("#ctCourtTap"), "떨어진 자리 그림");
    const box = await p.locator("#ctCourtTap").boundingBox();
    await p.mouse.click(box.x + box.width * (100 / 140), box.y + box.height * (35 / 120)); await p.waitForTimeout(300); // (그림은 옆 · 뒤로 20% 넓음) 오른쪽 위 = 상대 뒤 왼쪽(5번)
    const ev = (await a.writes("scout_events")).map(x => x[2]);
    assert.strictEqual(ev.length, 1);
    assert.deepStrictEqual({ action: ev[0].action, opp_no: ev[0].opp_no, point: ev[0].point, zone: ev[0].zone, x: ev[0].x, y: ev[0].y }, { action: "kill", opp_no: 2, point: "us", zone: 5, x: 20, y: 85 });
    assert.match(await a.text(".ct-score"), /1 : 0/);
    // 범실(이유가 있는 것)은 자리 단계 없이, Hit In Play 는 건너뛰기
    await p.click('.ct-court .ct-p.opp[data-v="12"]'); await p.click('[data-act="ctcat"][data-v="attack"]'); await p.click('[data-act="ctact"][data-a="inplay"]');
    await p.click('[data-act="ctnospot"]'); await p.waitForTimeout(200);
    assert.strictEqual((await a.writes("scout_events"))[1][2].x, null);
    await p.click('[data-act="sctab"][data-k="stats"]'); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => document.querySelectorAll(".ct-spots circle:not([data-pz] *)").length), 1, "분석 탭에 점 하나");
    clean(a); await a.ctx.close();
  },
  // 공격 강타 · 연타: Hit In Play 는 떨어진 자리 단계에서 연타를 고르면 shot = soft, Tip · Dump 는 저절로 연타 → 분석 탭 전체 · 강타 · 연타
  async atkshot(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(400);
    const atk = async (v, act) => { await p.click(`.ct-court .ct-p.us[data-v="${v}"]`); await p.click('[data-act="ctcat"][data-v="attack"]'); await p.click(`[data-act="ctact"][data-a="${act}"]`); await p.waitForTimeout(100); };
    const tap = async () => { const box = await p.locator("#ctCourtTap").boundingBox(); await p.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.6); await p.waitForTimeout(200); };
    await atk(2, "inplay"); assert.ok(await p.$('[data-act="ctshotin"][data-v="soft"]'), "Hit In Play 에 강타 · 연타");
    if (process.env.SHOTDIR) await p.screenshot({ path: path.join(process.env.SHOTDIR, "atkshot-input.png") });
    await p.click('[data-act="ctshotin"][data-v="soft"]'); await tap();
    await atk(2, "inplay"); await tap();
    await atk(3, "inplay"); await p.keyboard.press("s"); await tap();
    await atk(3, "tip"); assert.ok(!(await p.$('[data-act="ctshotin"]')), "Tip 은 고르기 없음"); await tap();
    await atk(2, "kill"); await tap();
    const ev = (await a.writes("scout_events")).map(x => x[2]);
    assert.deepStrictEqual(ev.map(e => [e.action, e.shot]), [["inplay", "soft"], ["inplay", null], ["inplay", "soft"], ["tip", null], ["kill", null]]);
    await p.click('[data-act="sctab"][data-k="stats"]'); await p.waitForTimeout(300);
    assert.match(await a.text(".ct-shotf"), /전체 5 강타 2 연타 3/);
    const dots = () => p.evaluate(() => [...document.querySelectorAll(".sec")].find(x => /공격이 떨어진 자리/.test(x.querySelector("h3")?.textContent || "")).querySelectorAll("circle").length);
    await p.click('[data-act="ctshot"][data-v="soft"]'); await p.waitForTimeout(200); assert.strictEqual(await dots(), 3, "연타 점 3");
    await p.click('[data-act="ctshot"][data-v="hard"]'); await p.waitForTimeout(200); assert.strictEqual(await dots(), 2, "강타 점 2");
    clean(a); await a.ctx.close();
  },
  // 홈 '오늘 할 것': 아침 컨디션 설문 없음 (2026-11-01 뺌), 큰 칸 4개(하단 탭과 같음)도 없음, 알림 안내에도 컨디션 없음
  async todo(b) {
    const a = await openApp(b, "player"), p = a.page;
    await a.go("home");
    assert.strictEqual(await p.$(".wl-form, .well-card, [name^='wl-']"), null, "컨디션 설문 없음");
    assert.strictEqual(await p.$(".tiles-grid"), null, "홈 큰 칸 없음");
    assert.doesNotMatch(await a.text("main"), /컨디션/);
    assert.doesNotMatch(await a.text(".home-today"), /피지컬/, "홈에 피지컬 줄 없음(2026-12-17)");
    await a.go("train");
    assert.doesNotMatch(await a.text("main"), /아침 컨디션/);
    clean(a); await a.ctx.close();
    // 교류전 날: 홈 맨 위 '오늘'에는 교류전 한 줄만 (피지컬 줄과 겹치지 않게), 피지컬 화면에는 그대로
    const c = await openApp(b, "coach", { now: new Date("2026-11-08T10:00:00+09:00") });
    await c.go("home");
    const td = await c.text(".home-today");
    assert.strictEqual((td.match(/연세대와 교류전/g) || []).length, 1, td);
    assert.strictEqual(await c.page.$$eval(".home-today .td-go", x => x.length), 0);
    await c.go("train");
    assert.match(await c.text("main"), /연세대와 교류전/);
    clean(c); await c.ctx.close();
  },
  // 기기 시계가 서버와 5분 넘게 어긋나면 로그인이 풀린다는 안내 (맞으면 안 뜸)
  async clock(b) {
    const a = await openApp(b, "coach"), p = a.page;
    const run = async serverIso => p.evaluate(async iso => { sb.rpc = async n => n === "server_now" ? { data: iso, error: null } : { data: null, error: null }; clockDone = false; await clockCheck(); }, serverIso);
    // 브라우저 시계 = 2026-11-01 10:00 KST (01:00Z). 서버가 1분 차이면 괜찮음, 8시간 차이면 안내, 다시 맞으면 사라짐
    await run("2026-11-01T01:01:00Z"); assert.strictEqual(await p.$("#clockWarn"), null, "1분은 괜찮음");
    await run("2026-10-31T17:00:00Z"); assert.match(await a.text("#clockWarn"), /8시간 빠름/);
    await run("2026-11-01T01:00:00Z"); assert.strictEqual(await p.$("#clockWarn"), null, "맞으면 안내가 사라짐");
    clean(a); await a.ctx.close();
  },
  // 앱 오류 기록: 우리 파일에서 난 오류는 client_errors 에 한 번만 (같은 오류 두 번이어도 하나)
  async errors(b) {
    const a = await openApp(b, "coach"), p = a.page;
    // 브라우저 시계를 고정해 둬서 setTimeout 대신 스크립트를 바로 실행해 오류를 냄 (두 번)
    await p.evaluate(() => { for (let i = 0; i < 2; i++) { const s = document.createElement("script"); s.textContent = 'throw new Error("테스트 오류")'; document.body.append(s); } });
    await p.waitForTimeout(300);
    const w = (await a.writes("client_errors")).map(x => x[2]);
    assert.strictEqual(w.length, 1, JSON.stringify(w));
    assert.match(w[0].msg, /테스트 오류/); assert.strictEqual(w[0].view, "home");
    await a.ctx.close();
  },
  // 휴대폰 가로: 왼쪽 팀 | 네트 | 오른쪽 팀이 화면을 꽉 채움, 왼쪽 팀은 앞줄(4·3·2)이 네트 쪽 · 4번이 위, 오른쪽 팀은 2번이 위. 세로로 돌리면 위·아래
  async landscape(b) {
    const a = await openApp(b, "coach", { width: 844, height: 390 }), p = a.page;
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(400);
    const g = await p.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(), w = document.querySelector(".ct-wrap.h");
      const z = (side, n) => r(`.ct-court .ct-p.${side} i`) && [...document.querySelectorAll(`.ct-court .ct-col .ct-p.${side}`)].find(x => x.querySelector("i") && x.querySelector("i").textContent === String(n)).getBoundingClientRect();
      return { fixed: !!w && getComputedStyle(w).position === "fixed", fill: Math.round(r(".ct-court").height), u4: z("us", 4), u2: z("us", 2), u5: z("us", 5), o2: z("opp", 2), o4: z("opp", 4), net: r(".ct-netv") }; });
    assert.ok(g.fixed && g.fill > 280, "가로에서 코트가 화면을 채움 " + g.fill);
    assert.ok(g.u4.top < g.u2.top && g.u4.left > g.u5.left && g.u4.right < g.net.left, "왼쪽 팀: 앞줄이 네트 쪽, 4번이 위");
    assert.ok(g.o2.top < g.o4.top && g.o2.left > g.net.right, "오른쪽 팀: 2번이 위");
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(400);
    assert.strictEqual(await p.$(".ct-wrap.h"), null, "세로로 돌리면 위·아래 코트");
    clean(a); await a.ctx.close();
  },
  // 서브 종류: 플로터 · 스파이크 토글 → kind 저장, 같은 선수 다음 서브는 기억, 떨어진 자리 그림엔 숫자 없음
  // 서브도 공격처럼 상대 코트에 떨어진 자리 (범실은 자리 단계 없음), 분석 탭 '서브가 떨어진 자리'
  async serve(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(300);
    assert.strictEqual(await p.$("#vodT"), null, "영상 시계 없음");
    const srv = async (stype, res) => { await p.click('.ct-court .ct-p.us[data-v="1"]'); await p.click('[data-act="ctcat"][data-v="serve"]'); if (stype) await p.click(`[data-act="ctstype"][data-v="${stype}"]`); await p.click(`[data-act="ctact"][data-a="${res}"]`); await p.waitForTimeout(150); };
    await srv("jump", "s3");
    assert.match(await a.text(".ct-spot-h"), /서브가 떨어진 자리/);
    const bb = await p.locator("#ctCourtTap").boundingBox();
    await p.mouse.click(bb.x + bb.width * 0.5, bb.y + bb.height * (35 / 120)); await p.waitForTimeout(250); // 맨 뒤 가운데 = 6번
    await srv(null, "s2"); await p.click('[data-act="ctnospot"]'); await p.waitForTimeout(150);
    await p.click('.ct-court .ct-p.us[data-v="1"]'); await p.click('[data-act="ctcat"][data-v="serve"]'); await p.click('[data-act="ctact"][data-a="foot"]'); await p.waitForTimeout(150);
    assert.strictEqual(await p.$("#ctCourtTap"), null, "범실은 자리 단계 없음");
    const ev = (await a.writes("scout_events")).map(x => x[2]);
    assert.deepStrictEqual(ev.map(e => [e.action, e.kind, e.zone, e.x, e.y]), [["s3", "jump", 6, 50, 85], ["s2", "jump", null, null, null], ["foot", "jump", null, null, null]]);
    await p.click('.ct-court .ct-p.us[data-v="2"]'); await p.click('[data-act="ctcat"][data-v="attack"]'); await p.click('[data-act="ctact"][data-a="kill"]'); await p.waitForTimeout(150);
    assert.strictEqual(await p.evaluate(() => document.querySelectorAll("#ctCourtTap text").length), 0, "구역 숫자 없음");
    await p.click('[data-act="ctnospot"]');
    await p.click('[data-act="sctab"][data-k="stats"]'); await p.waitForTimeout(300);
    assert.match(await a.text("main"), /서브 종류.*스파이크 3/);
    assert.match(await a.text("main"), /서브가 떨어진 자리/);
    assert.strictEqual(await p.evaluate(() => [...document.querySelectorAll(".sec")].find(x => /서브가 떨어진 자리/.test(x.querySelector("h3")?.textContent || "")).querySelectorAll("circle.gM").length), 1, "3-serve 초록 점 하나");
    clean(a); await a.ctx.close();
  },
  // 리베로 자동 교대: 1번 자리 MB 가 서브하다 서브권을 잃으면 그 자리에 리베로, 서브권을 다시 따서 로테가 돌면 MB 는 6번(뒷줄) 그대로 리베로
  async libero(b) {
    const a = await openApp(b, "coach"), p = a.page;
    const r = await p.evaluate(() => {
      const m = { id: "x", team: "A", division: "6", lineup: { us: { slots: [1, 2, 3, 4, 5, 6], pos: ["S", "OH", "MB", "OP", "OH", "MB"], libero: [7] }, opp: { slots: [11, 12, 13, 14, 15, 16], pos: ["S", "OH", "MB", "OP", "OH", "MB"], libero: [17] }, sets: { 1: { rot: 3, opp_rot: 1, serve: "us" } } } };
      const e = o => ({ set_no: 1, side: "us", action: "x", ...o }), lose = e({ skill: "serve", action: "serr", point: "opp" }), win = e({ skill: "attack", action: "kill", point: "us" });
      const at = (ev, z) => { const s = ctState(m, ev, 1), x = ctSideAt(s, "us", z); return x.v + (x.lib ? "L" : ""); };
      const g = { team: "A", opponent: "B", roster: { us: [{ no: 3, pos: "MB" }, { no: 7, pos: "L" }], opp: [] }, sets: { 1: { rot: 3, orot: 1, serve: "us", lu: { us: { rot: 3, slots: [3, 4, 5, 6, 1, 2], lib: 7 } } } } };
      const lz = rs => lvCourtOn(g, "us", lvState(g, rs, 1), 1).vals[0];
      return { court: [at([], 1), at([lose], 1), at([lose, win], 6)], live: [lz([]), lz([{ set_no: 1, kind: "srv", side: "us", point: "opp" }])] };
    });
    assert.deepStrictEqual(r, { court: ["3", "7L", "7L"], live: [3, 7] });
    clean(a); await a.ctx.close();
  },
  // 대회 페이지 실시간 기록: 방식 고르기 없이 Lite 로만 만듦
  async lite(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await p.evaluate(() => lvForm("event:e1")).catch(() => {});
    await p.waitForTimeout(300);
    if (!(await p.$("#lvForm"))) { await a.ctx.close(); throw new Error("실시간 기록 경기 추가 창을 못 엶 (lvForm)"); }
    assert.strictEqual(await p.$("#lv-mode"), null, "방식 고르기 없음");
    await p.evaluate(() => { document.getElementById("lv-opp").value = "B대"; });
    await p.click("#lvForm button[type=submit]"); await p.waitForTimeout(300);
    assert.strictEqual((await a.writes("live_games"))[0][2].mode, "lite");
    // 만든 경기 화면: 점수만 +1 두 번 → 2:0, 다음 세트 창이 열림
    await a.go("cup"); await p.waitForTimeout(200);
    await p.evaluate(() => { state.cup = state.cup || {}; state.cup.key = "event:e1"; state.live.open = state.live.open || (lv().games["event:e1"] || [])[0]?.id; render(); }); await p.waitForTimeout(400);
    const hasPad = await p.$('[data-act="lvpt"][data-v="us"]');
    assert.ok(hasPad, "실시간 기록 화면(점수 +1 버튼)"); { await p.click('[data-act="lvpt"][data-v="us"]'); await p.click('[data-act="lvpt"][data-v="us"]'); await p.waitForTimeout(200);
      const rs = (await a.writes("live_rallies")).map(x => x[2]); assert.strictEqual(rs.filter(r => r.point === "us").length, 2, "점수만 +1 두 번"); }
    // 공격 이어짐을 누르면 상대 팀 화면으로 (다시 이어짐 → 우리 팀), 득점은 그대로
    const sideOn = () => p.evaluate(() => lv().side);
    await p.click('[data-act="lvside"][data-v="us"]');
    await p.click('[data-act="lvcode"][data-v="atk:in"]'); await p.waitForTimeout(150);
    assert.strictEqual(await sideOn(), "opp", "이어짐 → 상대 팀");
    await p.click('[data-act="lvcode"][data-v="atk:in"]'); await p.waitForTimeout(150);
    assert.strictEqual(await sideOn(), "us", "다시 이어짐 → 우리 팀");
    // 3단 넘김(점수 고르는 창 → 3/2/1)도 상대 팀으로
    await p.click('[data-act="lvcode"][data-v="atk:over"]'); await p.waitForTimeout(100); await p.click('[data-act="lvover"][data-v="2"]'); await p.waitForTimeout(150);
    assert.strictEqual(await sideOn(), "opp", "3단 넘김 → 상대 팀");
    await p.click('[data-act="lvside"][data-v="us"]');
    await p.evaluate(() => lvSave("blk:touch")); await p.waitForTimeout(100);
    assert.strictEqual(await sideOn(), "us", "다른 기록은 팀 그대로");
    // 공격 득점 자리: 코트 밖(터치아웃)도 찍힘 → 구역 없이 x < 0, 기록에 "코트 밖"
    const last = () => p.evaluate(() => { const l = lv().rallies[lvGame().id]; return l[l.length - 1]; });
    await p.click('[data-act="lvcode"][data-v="atk:kill"]'); await p.waitForTimeout(150);
    assert.match(await a.text("#sheet"), /코트/);
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
    const box = await (await p.$("#lvCourtTap")).boundingBox();
    await p.mouse.click(box.x + box.width * 0.03, box.y + box.height * 0.5); await p.waitForTimeout(150);
    { const r = await last(); assert.ok(r.kind === "atk" && r.res === "kill" && r.x > 100 && r.zone === null, "코트 밖 " + JSON.stringify([r.x, r.y, r.zone])); }
    assert.match(await p.evaluate(() => { const l = lv().rallies[lvGame().id]; return lvLabel(l[l.length - 1]); }), /코트 밖/);
    // 코트 안은 구역 그대로
    await p.click('[data-act="lvcode"][data-v="atk:kill"]'); await p.waitForTimeout(150);
    { const bx = await (await p.$("#lvCourtTap")).boundingBox(); await p.mouse.click(bx.x + bx.width * 0.5, bx.y + bx.height * 0.5); await p.waitForTimeout(150); }
    { const r = await last(); assert.ok(r.x >= 0 && r.x <= 100 && r.y >= 0 && r.y <= 100 && r.zone >= 1, "코트 안 " + JSON.stringify([r.x, r.y, r.zone])); }
    // 다이렉트 공격 종류
    assert.strictEqual(await p.evaluate(() => LV_AT.dir), "다이렉트");
    // 범실 → 3단 처리 미스 = 3단 넘김 미스(공격 아님), 상대 점수, 팀 그대로
    await p.click('[data-act="lvside"][data-v="us"]');
    await p.click('[data-act="lvcode"][data-v="atk:err"]'); await p.waitForTimeout(100);
    assert.match(await a.text("#sheet"), /3단 처리 미스/);
    await p.click('[data-act="lvmiss"][data-v="ovr"]'); await p.waitForTimeout(150);
    { const r = await last(); assert.ok(r.kind === "ovr" && r.res === "err" && r.point === "opp", "3단 처리 미스 " + JSON.stringify([r.kind, r.res, r.point])); }
    assert.strictEqual(await sideOn(), "us");
    // 막힘 → 커버 · 이어감: 커버한 사람 고르는 창 없이 바로
    await p.click('[data-act="lvcode"][data-v="atk:blk"]'); await p.waitForTimeout(100);
    await p.click('[data-act="lvblkd"][data-v="bcov"]'); await p.waitForTimeout(150);
    assert.ok(await p.evaluate(() => document.getElementById("sheet").hidden), "커버 사람 창 없음");
    { const r = await last(); assert.ok(r.kind === "atk" && r.res === "bcov"); }
    // 다음 세트: 시작 창(첫 서브 · 로테 번호) 없이 바로, 첫 기록 전에 첫 서브를 고름 → 그 팀 화면 · 세트에 저장
    await p.evaluate(() => { lv().set = 2; state.dirty = false; render(); }); await p.waitForTimeout(150);
    assert.strictEqual(await p.$("#lvSetForm"), null, "세트 시작 창 없음");
    await p.click('[data-act="lvfirst"][data-v="opp"]'); await p.waitForTimeout(150);
    assert.strictEqual(await p.evaluate(() => lvGame().sets[2].serve), "opp");
    assert.strictEqual(await sideOn(), "opp", "첫 서브 팀 화면");
    assert.ok((await a.writes("live_games")).some(x => x[1] === "update" && x[2].sets && x[2].sets[2] && x[2].sets[2].serve === "opp"), "서버에도");
    assert.strictEqual(await p.$("#lv-rot, #lv-serve"), null);
    await p.evaluate(() => { lv().set = 1; lvSideTo("us"); state.dirty = false; render(); });

    // 선수 칸은 팀 색(우리 파랑), 고르면 꽉 채움
    const bg = sel => p.$eval(sel, el => getComputedStyle(el).backgroundColor);
    const off = await bg(".lv-n.us"); await p.click(".lv-n.us"); await p.waitForTimeout(100);
    assert.notStrictEqual(await bg(".lv-n.us.on"), off, "고른 선수 색 바뀜");
    assert.notStrictEqual(off, await bg('[data-act="lvundo"]'), "선수 칸은 다른 버튼과 색이 다름");
    // 전력분석 → 경기 탭(실시간 경기도 같이): 만든 경기가 보이고, 누르면 같은 실시간 화면(점수 · 기록)
    await p.evaluate(() => { state.live.open = null; state.cup.key = null; state.dirty = false; }); await a.go("home"); await a.go("scout"); await p.waitForTimeout(200);
    await p.click('[data-act="scltab"][data-k="match"]'); await p.waitForTimeout(400);
    assert.match(await a.text(".sc-list"), /서울대배구부 vs B대/);
    await p.click('[data-act="sclive"]'); await p.waitForTimeout(400);
    assert.ok(await p.$('[data-act="lvpt"][data-v="us"]'), "전력분석에서 연 실시간 화면");
    assert.match(await a.text(".lv-score"), /4 : 1/); // 점수 +1 둘 · 득점 둘 · 3단 처리 미스(상대 +1)
    await p.evaluate(() => innerBack()); await p.evaluate(() => { state.dirty = false; render(); }); await p.waitForTimeout(200);
    assert.ok(await p.$('[data-act="sclive"]'), "뒤로 → 실시간 목록");
    await a.go("cup");
    await p.evaluate(() => lvForm("friendly:f1")); await p.waitForTimeout(200);
    assert.strictEqual(await p.$("#lv-label"), null, "교류전 경기 이름 칸 없음");
    assert.strictEqual(await p.evaluate(() => document.getElementById("lv-opp").value), "연세대");
    clean(a); await a.ctx.close();
  },
  // 6인제 대회 세트 라인업: 로테이션 시작 위치 I~VI · 리베로 · 교체 명단 → 저장, 실시간 기록 SNU 코트가 그대로 따라감
  async lineup6(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await p.evaluate(() => { [["p3", "김OH", "OH"], ["p4", "박OH", "OH"], ["p5", "이MB", "MB"], ["p6", "정OP", "OP"], ["p7", "한L", "L"], ["p8", "오S", "S"], ["p9", "류OH", "OH"]].forEach(([id, name, pos], i) => { state.players[id] = { name, pos, number: 20 + i }; }); });
    await a.go("cup"); await p.evaluate(() => { cupState().key = "event:e1"; state.dirty = false; render(); }); await p.waitForTimeout(400);
    assert.match(await a.text("main"), /세트별 라인업/);
    const f = await p.evaluate(() => [1, 2, 3, 4, 5, 6].map(z => document.getElementById(`lu6-${z}`).value));
    assert.ok(f.every(Boolean) && new Set(f).size === 6, "자동 배치 " + f);
    // 교체 명단엔 코트 · 리베로 사람이 안 보임, 코트에 넣으면 교체 명단에서 숨음
    const hid = await p.evaluate(() => { const sel = [1, 2, 3, 4, 5, 6].map(z => document.getElementById(`lu6-${z}`).value), vis = [...document.querySelectorAll(".lu6-b")].filter(c => !c.closest("label").hidden).map(c => c.value);
      return sel.some(v => vis.includes(v)); });
    assert.strictEqual(hid, false, "코트 선수는 교체 명단에 없음");
    await p.evaluate(() => { const vis = [...document.querySelectorAll(".lu6-b")].find(c => !c.closest("label").hidden), z = document.getElementById("lu6-6"); window.__old6 = z.value; z.value = vis.value; z.dispatchEvent(new Event("change", { bubbles: true })); window.__new6 = vis.value; });
    assert.ok(await p.evaluate(() => document.querySelector(`.lu6-b[value="${__new6}"]`).closest("label").hidden && !document.querySelector(`.lu6-b[value="${__old6}"]`).closest("label").hidden), "바꾼 사람은 숨고 빠진 사람은 보임");
    // 그대로 저장 (교체 명단 = 코트 · 리베로 밖 남는 사람 자동)
    await p.click("#lu6Form button[type=submit]"); await p.waitForTimeout(300);
    const w = (await a.writes("lineups")).map(x => x[2]).pop();
    assert.ok(w && w.data.lu && w.data.lu.slots.length === 6, "라인업 저장");
    assert.deepStrictEqual(w.data.lu.lib, ["p7"]);
    assert.ok(w.data.lu.bench.length >= 1 && !w.data.lu.bench.some(x => w.data.lu.slots.includes(x)), "교체 = 코트 밖");
    // 실시간 기록: 이 대회 경기 → SNU 코트 = 낸 라인업 (1번 자리 = I)
    await p.evaluate(() => lvForm("event:e1")); await p.waitForTimeout(200);
    await p.evaluate(() => { document.getElementById("lv-opp").value = "B대"; }); await p.click("#lvForm button[type=submit]"); await p.waitForTimeout(300);
    await p.evaluate(() => { cupState().key = "event:e1"; state.live.open = __db.live_games[0].id; state.dirty = false; render(); }); await p.waitForTimeout(400);
    const on = await p.evaluate(() => { const g = lvGame(); return lvCourtOn(g, "us", lvState(g, [], 1), 1); });
    assert.deepStrictEqual(on.vals.slice(0, 6).map(String).filter((v, i) => !on.libZ.includes(i + 1)), w.data.lu.slots.map(String).filter((v, i) => !on.libZ.includes(i + 1)));
    clean(a); await a.ctx.close();
  },
  // 기록 고치기: 전체 기록 보기 → 내 기록 "고치기" → 동작을 Block Out Kill(공격 득점)로 바꾸면 그 랠리 점수가 그 기록으로 옮겨지고 뒤 기록 점수도 맞춰짐
  async edit(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(300);
    assert.ok(await p.evaluate(() => CT_ACT.bout && CT_ACT.bout.res === "earned" && CT_CNT.att_pt.includes("bout") && CT_CNT.att_err.includes("aerr") && CT_CNT.rec_err.includes("rerr")), "Block Out Kill = 공격 득점 (다른 셈 그대로)");
    // A: 우리 2번 Hit In Play (점수 없음) · B: 상대 12번 Spike Dig Error (우리 점수 1:0) · C: 우리 1번 서브 3-serve
    await p.click('.ct-court .ct-p.us[data-v="2"]'); await p.click('[data-act="ctcat"][data-v="attack"]'); await p.click('[data-act="ctact"][data-a="inplay"]'); await p.click('[data-act="ctnospot"]'); await p.waitForTimeout(100);
    await p.click('.ct-court .ct-p.opp[data-v="12"]'); await p.click('[data-act="ctcat"][data-v="dig"]'); await p.click('[data-act="ctact"][data-a="derr"]'); await p.waitForTimeout(100);
    await p.evaluate(() => ctFlush()); await p.waitForTimeout(300);
    assert.match(await a.text(".ct-score"), /1 : 0/);
    await p.click('[data-act="ctrecall"]'); await p.waitForTimeout(150);
    assert.match(await a.text(".ct-recs h3"), /1세트 전체 기록/);
    const idA = await p.evaluate(() => sc().events.m1.find(e => e.action === "inplay").id);
    await p.click(`[data-act="ctrec"][data-id="${idA}"]`); await p.waitForTimeout(100); await p.click(`[data-act="ctedit"][data-id="${idA}"]`); await p.waitForTimeout(150);
    await p.selectOption("#cte-act", "bout"); await p.click("#ctEditForm button[type=submit]"); await p.waitForTimeout(300);
    const ev = await p.evaluate(() => sc().events.m1.map(e => [e.action, e.point, e.score]));
    assert.deepStrictEqual(ev, [["bout", "us", "1:0"], ["derr", null, "1:0"]]);
    const up = (await a.writes("scout_events")).filter(x => x[1] === "update").map(x => x[2]);
    assert.ok(up.some(u => u.action === "bout" && u.point === "us") && up.some(u => u.point === null), "서버에도 두 기록 고침");
    assert.match(await a.text(".ct-score"), /1 : 0/);
    // 공격 종류: 공격 창 위 칩(포지션에 맞는 것 먼저 · 더보기) → kind 에 저장, 고치기에서도 바꿈, 분석 탭 "공격 종류" 표
    await p.click('[data-act="ctrecall"]'); await p.waitForTimeout(100);
    await p.click('.ct-court .ct-p.us[data-v="2"]'); await p.click('[data-act="ctcat"][data-v="attack"]'); await p.waitForTimeout(100);
    const chips = await p.$$eval('[data-act="ctatype"]', x => x.map(e => e.textContent.trim()));
    assert.deepStrictEqual(chips, ["레프트 오픈", "레프트 퀵", "앞차", "백차", "파이프", "다이렉트"], "OH 공격 종류 " + chips);
    await p.click('[data-act="ctatype"][data-v="pipe"]'); await p.click('[data-act="ctact"][data-a="kill"]'); await p.click('[data-act="ctnospot"]'); await p.waitForTimeout(150);
    const k = (await a.writes("scout_events")).filter(x => x[1] === "insert").pop()[2];
    assert.deepStrictEqual([k.action, k.kind], ["kill", "pipe"]);
    await p.click('[data-act="sctab"][data-k="stats"]'); await p.waitForTimeout(200);
    assert.match(await a.text("main"), /공격 종류.*파이프 1 1/);
    await p.click('[data-act="sctab"][data-k="court"]'); await p.waitForTimeout(150);
    // 부원은 다른 사람 기록을 못 고침 (전력분석 담당 이상은 모두)
    assert.strictEqual(await p.evaluate(() => { const e = { id: "x9", action: "kill", author: "someone" }, was = state.role; const r1 = ctCanEdit(e); state.admin = false; state.role = "player"; const t = state.titles; state.titles = []; const r2 = typeof can === "function" ? ctCanEdit(e) : null; state.admin = true; state.role = was; state.titles = t; return [r1, r2].join(); }), "true,false");
    clean(a); await a.ctx.close();
  },
  // 로테: 랠리 중에 Receive 를 눌러도(공격을 받은 걸 리시브로 기록) 서브권이 안 넘어감 → 상대가 그 랠리를 따면 상대 로테가 돎 (2026-11-04 경희대전)
  async rotrally(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(300);
    const r = await p.evaluate(() => {
      const m = scMatch(), e = (side, action, skill, point, no) => ({ set_no: 1, side, action, skill, point: point || null, opp_no: no ?? null });
      const ev = [e("us", "serr", "serve", "opp", 1), e("opp", "s2", "serve", null, 12), e("us", "r3", "receive"), e("us", "kill", "attack", "us", 2),
        e("us", "s2", "serve", null, 2), e("opp", "r3", "receive"), e("opp", "inplay", "attack"), e("us", "r1", "receive"), e("opp", "dump", "attack", "opp", 14)];
      const s = ctState(m, ev, 1); return { orot: s.orot, rot: s.rot, serve: s.serve, z1: ctSideAt(s, "opp", 1).v };
    });
    assert.deepStrictEqual(r, { orot: 3, rot: 2, serve: "opp", z1: 13 }, "상대 3번째 선수가 1번 자리에서 서브");
    clean(a); await a.ctx.close();
  },
  // 일본 고교 화면 사진 (JPFX = 실제 데이터 일부 json, SHOTDIR 있을 때만)
  async jpshots(b) {
    const dir = process.env.SHOTDIR, fx = process.env.JPFX; if (!dir || !fx) return;
    const d = JSON.parse(fs.readFileSync(fx, "utf8")), tag0 = process.env.TAG || "now";
    for (const [w, tag] of [[390, "m"], [1280, "d"]]) {
      const a = await openApp(b, "coach", { width: w, height: w === 390 ? 844 : 900, fonts: true }), p = a.page;
      if (process.env.DARK) await p.emulateMedia({ colorScheme: "dark" });
      await a.go("jp"); await p.waitForTimeout(400);
      await p.evaluate(d => { const J = jp(); jpApply(J, { results: [], prefTop: d.pt.map(([pref, gender, tourn, year, name, place]) => ({ pref, gender, tourn, year, name, place })), stars: [], top: [], blockTop: [], rank: d.rk.map(([school_id, gender, pts, rk, best_tourn, best_year, best_lvl]) => ({ school_id, gender, pts, rk, best_tourn, best_year, best_lvl, hist: [] })), schools: d.s, sources: [], vids: d.v }); state.dirty = false; render(); }, d);
      const shot = async (n, f) => { await p.evaluate(f); await p.evaluate(() => { state.dirty = false; render(); window.scrollTo(0, 0); }); await p.waitForTimeout(300); await p.screenshot({ path: `${dir}/${tag0}-${n}-${tag}.png`, fullPage: !/sheet/.test(n) }); };
      for (const [n, f] of require(process.env.JPSCENES)) await shot(n, f);
      await a.ctx.close();
    }
  },
  // 일본 고교 영상 구분: 학교 화면은 왼쪽 칸에 해 · 대회와 라운드는 줄마다 안 되풀이 · 라운드 묶음 사이가 칸 사이보다 넓음 (2026-12-30)
  async jpgroup(b) {
    for (const w of [390, 1280]) {
      const a = await openApp(b, "coach", { width: w, height: 900 }), p = a.page;
      await a.go("jp"); await p.waitForTimeout(400);
      await p.evaluate(() => { const J = jp(), v = (id, year, rnd, title, len) => ({ id, source: "search", title, year, tourn: "haruko", gender: "m", rnd, schools: ["seifu", "omi"], ch: "t" + id, len, noembed: false });
        J.videos = [v("g1", 2025, "SF", "清風 vs 近江 準決勝", "1:00:00"), v("g2", 2025, "SF", "春高2025 清風 vs 近江", "1:10:00"), v("g3", 2024, "SF", "春高2024 清風 vs 近江", "1:00:00"), v("g4", null, "SF", "清風 vs 近江", "1:00:00"), v("g5", 2023, "QF", "清風 vs 近江 準々決勝", "1:00:00")];
        J.school = "seifu"; J.stourn = "haruko"; J.syear = null; state.dirty = false; render(); });
      await p.waitForTimeout(200);
      assert.deepStrictEqual(await p.$$eval(".jp-yr", l => l.map(x => x.textContent)), ["2025", "2024", "2023"], "왼쪽 칸에 해");
      const rows = await p.$$eval(".jp-grp .jp-vt .small", l => l.map(x => x.textContent.trim()));
      assert.strictEqual(rows[0], "채널 2곳"); assert.ok(rows.every(t => !/하루코|결승|^ ·/.test(t)), "대회 · 라운드 되풀이 없음: " + rows);
      const g = await p.evaluate(() => { const r = e => e.getBoundingClientRect(), G = [...document.querySelectorAll(".jp-grp")], l = [...G[0].querySelectorAll(".jp-v")]; return { grp: r(G[1]).top - r(G[0]).bottom, row: r(l[1]).top - r(l[0]).bottom, x: [...new Set(l.map(e => Math.round(r(e.querySelector(".jp-vt")).left)))].length, chip: Math.round(r(l[0].querySelector(".jp-parts .chip")).left - r(l[0].querySelector(".jp-vt")).left) }; });
      assert.ok(g.grp >= g.row * 2, `묶음 사이 ${g.grp} > 칸 사이 ${g.row}`); assert.strictEqual(g.x, 1, "제목 왼쪽 줄 맞음"); assert.strictEqual(g.chip, 0, "칩도 제목과 같은 줄");
      await p.evaluate(() => { const J = jp(); J.school = null; J.tab = "tourn"; J.tourn = "haruko"; J.g = "m"; J.year = 2025; J.stage = "nat"; state.dirty = false; render(); }); await p.waitForTimeout(150);
      assert.match(await a.text(".jp-grp .jp-vt"), /하루코 2025 · 준결승/, "대회 탭 줄은 그대로");
      await a.ctx.close();
    }
  },
  // 일본 고교 모으는 채널: 꺼진 채널(off_at = 살아 있는 영상 0개 · 없어진 채널)은 목록 · 개수에서 빠짐 (2026-12-18)
  async jpsrcoff(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await p.evaluate(() => { window.__db.jp_sources.push({ id: "c1", kind: "channel", ref: "@c1", label: "살아있는채널", role: "match", full_done: true }, { id: "c2", kind: "channel", ref: "@c2", label: "빈채널", role: "match", full_done: true, off_at: "2026-10-30T00:00:00Z" }); });
    await a.go("jp"); await p.waitForTimeout(400);
    assert.strictEqual(await p.$$eval(".jp-src", l => l.length), 0, "모으는 채널 칸 없음(2026-12-18)");
    await a.ctx.close();
  },
  // 일본 고교 대회 탭: 거르기 하나(휴대폰 = 아래 창) · 전국 대회 | 현 예선 · 현 예선은 지역별 현 목록 → 현 화면 (2026-12-17)
  async jpyosen(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("jp"); await p.waitForTimeout(400);
    await p.evaluate(() => { const J = jp(); J.videos.push(
      { id: "y1", source: "search", title: "清風 vs 近江 | 大阪 決勝 | 春の高校バレー2027", year: 2027, tourn: "haruko", gender: "m", rnd: "yosen:F", schools: ["seifu"], ch: "t", len: "1:00:00" },
      { id: "y2", source: "search", title: "川内商工 vs A | 鹿児島 準決勝 | 春の高校バレー2027", year: 2027, tourn: "haruko", gender: "m", rnd: "yosen:SF", schools: ["sendai-shoko"], ch: "t", len: "1:00:00" });
      J.prefTop = [{ pref: "大阪", gender: "m", tourn: "haruko", year: 2027, name: "清風", place: 1 }, { pref: "熊本", gender: "m", tourn: "haruko", year: 2027, name: "鎮西", place: 1 }]; J.rep.unshift(["鎮西", "친제이", 2]); J.prefTop.push({ pref: "熊本", gender: "m", tourn: "haruko", year: 2027, name: "清風", place: 1 }); jpLinkPref(J);
      J.tab = "tourn"; J.tourn = "haruko"; J.g = "m"; J.year = 0; J.stage = null; J.ypref = null; state.dirty = false; render(); });
    await p.waitForTimeout(200);
    const main = () => a.text("main");
    assert.match(await a.text(".jp-filt-m"), /하루코 · 2027 · 남자/, "휴대폰 거르기 요약");
    assert.strictEqual(await p.$(".jp-stage"), null, "전국 영상 없으면 현 예선만");
    { const m = (await main()).match(/.{0,20}[\u3040-\u30ff\u4e00-\u9fff].{0,20}/); assert.strictEqual(m && m[0], null, "화면에 한자 · 일본어 없음"); }
    assert.match(await a.text('[data-act="jpypref"][data-v="熊本"]'), /구마모토/, "결과만 있는 현도 줄");
    assert.match(await a.text('[data-act="jpypref"][data-v="大阪"]'), /우승 ?세이후.*1경기/);
    assert.match(await a.text('[data-act="jpypref"][data-v="熊本"]'), /대표 ?친제이 · 세이후/, "대표 2팀이면 대표");
    await p.click('[data-act="jpypref"][data-v="大阪"]'); await p.waitForTimeout(150);
    assert.match(await a.text(".jp-head"), /오사카/); assert.match(await main(), /우승 ?세이후/); assert.ok(await p.$('.jp-honor [data-act="jpschool"][data-id="seifu"]'), "결과 학교 → 학교 화면"); assert.ok(await p.$(".jp-list"), "그 현 영상");
    assert.strictEqual((await p.$$('[data-act="jpsearch"]')).length, 1, "유튜브 찾기 하나");
    await p.evaluate(() => { try { popAt = 0; } catch (e) {} }); await p.click('[data-act="jpprefback"]'); await p.waitForTimeout(300);
    assert.ok(await p.$('[data-act="jpypref"][data-v="大阪"]'), "뒤로 → 현 목록");
    // 지도: 현을 누르면 그 지역으로 확대(목록도 그 지역만) → 한 번 더 누르면 현 화면 → 뒤로 오면 확대 그대로 · ‹ 전국
    const tapMap = k => p.evaluate(k => document.querySelector(`.jp-map path[data-v="${k}"]`).dispatchEvent(new MouseEvent("click", { bubbles: true })), k);
    assert.strictEqual(await p.$$eval(".jp-map path", l => l.length), 47, "47개 현");
    await p.evaluate(() => { const J = jp(); J.rank["seifu|m"] = { school_id: "seifu", gender: "m", rk: 3, pts: 50 }; state.dirty = false; render(); }); await p.waitForTimeout(150);
    assert.ok(await p.$('.jp-map path.l3[data-v="大阪"]'), "랭킹 8위 안 학교 있는 현 진하게");
    assert.strictEqual(await p.$('.jp-map path.l3[data-v="鹿児島"]'), null, "영상만 있는 현은 진하게 X");
    await tapMap("大阪"); await p.waitForTimeout(300);
    assert.match(await a.text(".jm-rn"), /긴키/); assert.match(await a.text(".jp-map"), /오사카/, "확대하면 현 이름");
    assert.strictEqual(await p.$('[data-act="jpypref"][data-v="熊本"]'), null, "목록도 그 지역만");
    assert.strictEqual(await p.$('.jp-map path[data-v="熊本"][data-act]'), null, "다른 지역은 못 누름");
    await tapMap("大阪"); await p.waitForTimeout(300);
    assert.match(await a.text(".jp-head"), /오사카/, "두 번째 = 현 화면");
    await p.evaluate(() => { try { popAt = 0; } catch (e) {} }); await p.click('[data-act="jpprefback"]'); await p.waitForTimeout(300);
    assert.match(await a.text(".jm-rn"), /긴키/, "돌아오면 그 지역");
    await p.click('[data-act="jpmapall"]'); await p.waitForTimeout(200);
    assert.ok(await p.$('[data-act="jpypref"][data-v="熊本"]'), "전국으로");
    // 아래 창에서 연도 · 대회 바꾸기
    await p.evaluate(() => { jp().videos.push({ id: "n1", source: "search", title: "清風 vs 近江 春高2026 決勝", year: 2026, tourn: "haruko", gender: "m", rnd: "F", schools: ["seifu", "omi"], ch: "t", len: "1:00:00" }); });
    await p.click(".jp-filt-m"); await p.waitForTimeout(200);
    await p.click('#sheet [data-act="jpyear"][data-v="2026"]'); await p.waitForTimeout(200);
    assert.ok(await p.$('#sheet [data-act="jpyear"][data-v="2026"].on'), "창 안 선택 표시");
    await p.click('#sheet [data-act="sheetclose"]'); await p.waitForTimeout(150);
    assert.match(await a.text(".jp-filt-m"), /2026/);
    assert.strictEqual(await p.$(".jp-stage"), null, "현 예선 없으면 전국만");
    await p.evaluate(() => { jp().videos.push({ id: "y3", source: "search", title: "清風 vs 近江 | 大阪 決勝 | 春の高校バレー2026", year: 2026, tourn: "haruko", gender: "m", rnd: "yosen:F", schools: ["seifu"], ch: "t", len: "1:00:00" }); state.dirty = false; render(); });
    assert.match(await a.text(".jp-stage .on"), /전국 대회/, "열린 대회는 전국 먼저");
    assert.match(await main(), /결승/);
    clean(a); await a.ctx.close();
  },
  // 전국 대진표(jp_draw) 한 장 트리: 왼쪽 · 오른쪽 · 이긴 쪽 선 · 진 학교 흐리게 · 결과 · 대회 전에도 전국 칸 / 현 결과 없는 현은 전국 대진 학교 = 대표 (2026-12-18)
  async jpbracket(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("jp"); await p.waitForTimeout(400);
    await p.evaluate(() => { const J = jp();
      const T = [[1, "清風", "大阪"], [2, "佐賀学園", "佐賀"], [2, "山形城北", "山形"], [3, "東洋", "東京"], [3, "高松工芸", "香川"], [4, "松本国際", "長野"], [5, "川崎橘", "神奈川"], [6, "東北", "宮城"], [7, "大分工", "大分"], [8, "工大福井", "福井"], [9, "鎮西", "熊本"], [10, "城東", "徳島"], [11, "昇陽", "大阪"], [12, "雄物川", "秋田"], [13, "土浦日大", "茨城"], [14, "近江", "滋賀"], [15, "東亜学園", "東京"], [16, "東山", "京都"]];
      J.draw = T.map(([slot, name, pref], i) => ({ tourn: "haruko", gender: "m", year: 2027, slot, seq: i, name, pref, src: "manual" }));
      T.forEach(([, name, pref], i) => { if (!jpFindSchool(name, pref, "m")) J.schools.push({ id: "t" + i, name_ja: name, name_ko: "학교" + i, pref, gender: "m", aliases: [] }); });
      J.natReps = [{ tourn: "haruko", year: 2027, gender: "m", pref: "大阪", name: "清風", school_id: "seifu" }, { tourn: "haruko", year: 2027, gender: "m", pref: "熊本", name: "鎮西", school_id: "chinzei" }, { tourn: "haruko", year: 2027, gender: "m", pref: "熊本", name: "鎮西高", school_id: "chinzei" }, { tourn: "haruko", year: 2027, gender: "m", pref: "京都", name: "東山", school_id: null }];
      J.drawM = [{ tourn: "haruko", gender: "m", year: 2027, rnd: "R1", a_name: "佐賀学園", b_name: "山形城北", a_sets: 2, b_sets: 0 }, { tourn: "haruko", gender: "m", year: 2027, rnd: "R2", a_name: "清風", b_name: "佐賀学園", a_sets: 2, b_sets: 1 }];
      J.prefTop = [{ pref: "大阪", gender: "m", tourn: "haruko", year: 2027, name: "清風", place: 1 }]; jpLinkPref(J);
      J.schools.push({ id: "rakunan", name_ja: "洛南", name_ko: "라쿠난", pref: "京都", gender: "m", aliases: [] }); J.rank["rakunan|m"] = { school_id: "rakunan", gender: "m", rk: 2, pts: 90 };
      J.videos.push({ id: "y1", source: "search", title: "清風 vs 近江 | 大阪 決勝 | 春の高校バレー2027", year: 2027, tourn: "haruko", gender: "m", rnd: "yosen:F", schools: ["seifu"], ch: "t", len: "1:00:00" }, { id: "y9", source: "search", title: "A vs B | 滋賀 決勝 | 春の高校バレー2027", year: 2027, tourn: "haruko", gender: "m", rnd: "yosen:F", schools: [], ch: "t", len: "1:00:00" });
      J.tab = "tourn"; J.tourn = "haruko"; J.g = "m"; J.year = 0; J.stage = null; J.ypref = null; state.dirty = false; render(); });
    await p.waitForTimeout(200);
    assert.match(await a.text(".jp-stage .on"), /전국 대회/, "대진표 나오면 전국 먼저");
    assert.strictEqual(await p.$$eval(".jt-t", l => l.length), 18, "학교 전부 한 장에");
    assert.strictEqual(await p.$$eval(".jt-t.l", l => l.length), 10, "앞 절반 = 왼쪽");
    assert.ok(await p.$(".jt-svg line.w"), "이긴 쪽 선");
    assert.ok(await p.$(".jt-t.out"), "진 학교 흐리게");
    assert.match(await a.text(".jt-f"), /결승/);
    { const [lx, rx] = await p.evaluate(() => [".jt-t.l", ".jt-t.r"].map(q => document.querySelector(q).getBoundingClientRect().left)); assert.ok(rx > lx + 150, "왼쪽 · 오른쪽"); }
    { const w = await p.evaluate(() => document.querySelector(".jt").scrollWidth <= document.querySelector(".jt").clientWidth + 1); assert.ok(w, "휴대폰 옆으로 안 넘침"); }
    { const vp = p.viewportSize();
      for (const w of [360, 390, 1280]) { await p.setViewportSize({ width: w, height: 844 }); await p.waitForTimeout(80);
        const r = await p.evaluate(() => { const f = document.querySelector(".jt-f").getBoundingClientRect(), ls = [...document.querySelectorAll(".jt-svg line")].filter(l => l.getClientRects().length && getComputedStyle(l.parentNode).display !== "none");
          return { svg: [...document.querySelectorAll(".jt-svg")].filter(s => getComputedStyle(s).display !== "none").length, n: ls.length, hit: ls.filter(l => { const q = l.getBoundingClientRect(); return q.left < f.right + 2 && q.right > f.left - 2 && q.top < f.bottom && q.bottom > f.top; }).length }; });
        assert.ok(r.n > 0); assert.deepStrictEqual([r.svg, r.hit], [1, 0], `결승 글자와 선 안 겹침 ${w}`); }
      await p.setViewportSize(vp); await p.waitForTimeout(80); }
    assert.ok(await p.$('.jt-t[data-act="jpschool"][data-id="seifu"]'), "학교 → 학교 화면");
    assert.deepStrictEqual(await p.$$eval(".jt-sd", l => l.map(x => x.textContent)), ["1", "4"], "시드: 1번 = 자리 1 · 4번 = 자리 16");
    if (process.env.SHOTDIR) { await (await p.$(".jt")).screenshot({ path: `${process.env.SHOTDIR}/bracket-phone.png` }); }
    { const m = (await a.text("main")).match(/.{0,20}[\u3040-\u30ff\u4e00-\u9fff].{0,20}/); assert.strictEqual(m && m[0], null, "화면에 한자 · 일본어 없음"); }
    await p.click('.jp-stage [data-v="yosen"]'); await p.waitForTimeout(200);
    assert.match(await a.text('[data-act="jpypref"][data-v="熊本"]'), /우승 ?학교10/, "현 결과 없으면 전국 대진 학교");
    assert.match(await a.text('[data-act="jpypref"][data-v="大阪"]'), /우승 ?세이후/, "현 결과 있으면 그대로");
    assert.ok(await p.$('[data-act="jpypref"][data-v="京都"]'), "대표만 있는 현도 줄");
    // 강호: 전국에 올라간 학교 중 1~4시드 현 = 지도 가장 진하게 · 지도에 개수 없음 · 지역 안에서 후보 현 먼저 · 현 화면 '후보 N시드'
    assert.ok(await p.$('.jp-map path.l3[data-v="京都"]'), "시드 학교 현 진하게");
    assert.strictEqual(await p.$(".jp-map .jm-n"), null, "지도에 개수 없음");
    { const ord = await p.$$eval(".jp-pgrp", g => g.map(x => [...x.querySelectorAll("[data-v]")].map(b => b.dataset.v)).find(l => l.includes("京都"))); assert.ok(ord.indexOf("滋賀") > 0 && ord.indexOf("京都") < ord.indexOf("滋賀"), "후보 현 먼저 " + ord); }
    await p.click('[data-act="jpypref"][data-v="京都"]'); await p.waitForTimeout(150);
    { const t = await a.text(".jp-honor"); assert.match(t, /강호.*4시드/s, "현 화면 강호 · 시드 " + t); assert.doesNotMatch(t, /라쿠난/, "전국 못 간 학교는 강호 아님"); }
    clean(a); await a.ctx.close();
  },
  // 지난 대회 대진표: jp_draw 없이 경기 결과(1회전~결승)로 자리를 만듦 · 출처마다 다른 이름(工業/工)도 같은 학교 · 한 경기라도 빠지면 안 만듦 (2026-12-18)
  async jpdrawgen(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("jp"); await p.waitForTimeout(400);
    const r = await p.evaluate(() => { const J = jp(), T = Array.from({ length: 33 }, (_, i) => "学校" + i + (i ? "" : "工")), M = [];
      const mk = (rnd, x, y) => M.push({ tourn: "haruko", gender: "m", year: 2024, rnd, a_name: x, a_pref: null, b_name: y, b_pref: null, a_sets: 2, b_sets: 0 });
      mk("R1", T[0], T[32]);
      let cur = T.slice(0, 32); const R = ["R2", "R3", "QF", "SF", "F"];
      for (const rnd of R) { const nx = []; for (let i = 0; i < cur.length; i += 2) { mk(rnd, cur[i], cur[i + 1]); nx.push(cur[i]); } cur = nx; }
      M.filter(m => m.rnd === "R3" && m.a_name === T[0]).forEach(m => { m.a_name = "学校0工業"; });
      J.draw = []; J.top = M.filter(m => ["QF", "SF", "F"].includes(m.rnd)); J.drawM = M.filter(m => !J.top.includes(m)); J._dk = new Map();
      const d = jpDeriveDraws(J);
      J.drawM = J.drawM.filter(m => !(m.rnd === "R3" && m.b_name === T[6])); J._dk = new Map();
      const miss = jpDeriveDraws(J).length;
      J.drawM = M.filter(m => !J.top.includes(m));
      JP_SEEDS.unshift(["haruko", "m", 2024, "学校8", "学校20", "学校30", "学校5"]); J._dk = new Map();
      const d2 = jpDeriveDraws(J), at = k => d2.filter(x => x.slot === k).map(x => x.name).join(), seeded = [at(1), at(32), at(17), at(16)];
      J.draw = d2;
      J.tab = "tourn"; J.tourn = "haruko"; J.g = "m"; J.year = 2024; J.stage = "nat"; J.ypref = null; state.dirty = false; render();
      return { n: d.length, max: Math.max(...d.map(x => x.slot)), pair: d.filter(x => x.slot === 1).map(x => x.name), miss, seeded };
    });
    assert.deepStrictEqual(r, { n: 33, max: 32, pair: ["学校0工", "学校32"], miss: 0, seeded: ["学校8", "学校20", "学校30", "学校5"] });
    assert.strictEqual(await p.$$eval(".jt-sd", l => l.length), 4, "시드 표시 넷");
    await p.waitForTimeout(200);
    assert.strictEqual(await p.$$eval(".jt-t", l => l.length), 33, "학교 전부");
    assert.match(await a.text(".jt-f"), /우승/, "결승 결과 → 우승");
    assert.strictEqual(await p.$$eval(".jt-t.champ", l => l.length), 1, "우승 학교 하나");
    assert.strictEqual(await p.$$eval(".jt-t:not(.out)", l => l.length), 1, "우승 학교 빼고 전부 진 학교");
    clean(a); await a.ctx.close();
  },
  // '본선 (라운드 모름)' 영상 → 두 학교가 그해 만난 경기로 라운드 · 두 번 만났으면 그대로 · 인터하이 제목 패자부활전 (2026-12-18)
  async jpfillrnd(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("jp"); await p.waitForTimeout(400);
    const r = await p.evaluate(() => { const J = jp();
      J.schools.push(...[["fa", "甲山", "東京"], ["fb", "乙川", "大阪"], ["fc", "丙谷", "京都"]].map(([id, n, pref]) => ({ id, name_ja: n, name_ko: id, pref, gender: "m", aliases: [] })));
      J.drawM = [{ tourn: "haruko", gender: "m", year: 2025, rnd: "R3", a_name: "甲山", a_pref: "東京", b_name: "乙川", b_pref: "大阪", a_sets: 2, b_sets: 0 }];
      J.top = [{ tourn: "haruko", gender: "m", year: 2025, rnd: "QF", a_name: "甲山高", a_pref: "東京", b_name: "丙谷", b_pref: "京都", a_sets: 2, b_sets: 1 }, { tourn: "haruko", gender: "m", year: 2025, rnd: "F", a_name: "甲山高", a_pref: "東京", b_name: "丙谷高校", b_pref: "京都", a_sets: 2, b_sets: 1 }];
      const V = [["v1", "haruko", ["fb", "fa"], "", "x"], ["v2", "haruko", ["fa", "fc"], "", "x"], ["v3", "ih", ["fa", "fb"], null, "2025年IH 敗者復活戦 甲 vs 乙"], ["v4", "haruko", ["fa", "fb"], "yosen", "x"]].map(([id, tourn, schools, rnd, title]) => ({ id, tourn, year: 2025, gender: "m", schools, rnd, title }));
      J.videos = V; J._dk = new Map(); jpFillRnd(J);
      return V.map(v => v.rnd || ""); });
    assert.deepStrictEqual(r, ["R3", "", "rep", "yosen"]);
    clean(a); await a.ctx.close();
  },
  // 현 예선 영상의 현: 제목 현 대회 말 → 학교 현(하나) → 학교 현이 여럿이면 제목에 나온 현 → 학교 없으면 제목 현 하나 (2026-12-18)
  async jpvidpref(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("jp"); await p.waitForTimeout(400);
    const r = await p.evaluate(() => [
      { title: "春高 京都府予選 決勝", schools: [] },
      { title: "清風 vs 興國", schools: ["seifu"] },
      { title: "インターハイ京都南部予選 VS北稜高校", schools: [] },
      { title: "清風 vs 近江 大阪", schools: ["seifu", "omi"] },
      { title: "予選リーグ vs 北桑田", schools: [] },
    ].map(v => jpVidPref(v)));
    assert.deepStrictEqual(r, ["京都", "大阪", "京都", "大阪", null]);
    clean(a); await a.ctx.close();
  },
  // 하루코 시드 번호 모르는 해: 네 구역마다 '2회전부터인 학교가 하나뿐인 1/8' 의 그 학교 = 시드 → 구역 바깥 끝(1 · 16 · 17 · 32) · 번호 없는 동그라미 (2026-12-18)
  async jpseed0(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("jp"); await p.waitForTimeout(400);
    const r = await p.evaluate(() => { const J = jp(), M = []; let n = 0; const nm = () => "校" + (n++);
      // 구역 하나 = 1/8 두 개: [짝, 짝, 짝, 시드(혼자)] · [혼자, 짝, 짝, 혼자] — 시드를 일부러 안쪽에
      const quarter = qi => [["P", "P", "P", "S"], ["B", "P", "P", "B"]].map(e => e.map(t => t === "P" ? [nm(), nm()] : [(t === "S" ? "種" + qi + "_" : "") + nm()]));
      const qs = [0, 1, 2, 3].map(quarter), units = qs.flat(2).length && qs.flatMap(q => q.flat());
      const mk = (rnd, x, y) => M.push({ tourn: "haruko", gender: "m", year: 2018, rnd, a_name: x, a_pref: null, b_name: y, b_pref: null, a_sets: 2, b_sets: 0 });
      // 시드 · 혼자 학교가 이기도록: 단위 승자 = 혼자면 그 학교, 짝이면 앞 학교
      let cur = units.map(u => { if (u.length === 2) mk("R1", u[0], u[1]); return u[0]; });
      for (const rnd of ["R2", "R3", "QF", "SF", "F"]) { const nx = []; for (let i = 0; i < cur.length; i += 2) { const [x, y] = /^種/.test(cur[i + 1]) ? [cur[i + 1], cur[i]] : [cur[i], cur[i + 1]]; mk(rnd, x, y); nx.push(x); } cur = nx; }
      J.draw = []; J.top = M.filter(m => ["QF", "SF", "F"].includes(m.rnd)); J.drawM = M.filter(m => !J.top.includes(m)); J._dk = new Map(); J._sd0 = {};
      const d = jpDeriveDraws(J); J.draw = d;
      J.tab = "tourn"; J.tourn = "haruko"; J.g = "m"; J.year = 2018; J.stage = "nat"; J.ypref = null; state.dirty = false; render();
      return [1, 16, 17, 32].map(k => d.filter(x => x.slot === k).map(x => x.name.replace(/_.*/, "")).join()); });
    assert.deepStrictEqual(r.map(x => x.slice(0, 1)), ["種", "種", "種", "種"], "시드 = 구역 바깥 끝 " + r);
    await p.waitForTimeout(200);
    assert.deepStrictEqual(await p.$$eval(".jt-sd", l => l.map(x => x.textContent)), ["", "", "", ""], "번호 없는 시드 넷");
    clean(a); await a.ctx.close();
  },
  // 국민스포츠대회 대진표: 현 = 한 팀(이름이 '현(학교)' · '현' 섞여도 같은 팀), 1회전 · 2회전 · 8강 · 4강 · 결승 → 24팀 16자리
  async jpkokudraw(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("jp"); await p.waitForTimeout(400);
    const r = await p.evaluate(() => { const J = jp(), P = Object.keys(JP_PREF).slice(0, 24), M = [];
      const mk = (rnd, x, y) => M.push({ tourn: "kokutai", gender: "w", year: 2025, rnd, a_name: x, a_pref: x, b_name: y, b_pref: y, a_sets: 2, b_sets: 1 });
      for (let i = 0; i < 8; i++) mk("R1", P[i], P[16 + i]);
      let cur = P.slice(0, 16); for (const rnd of ["R2", "QF", "SF", "F"]) { const nx = []; for (let i = 0; i < cur.length; i += 2) { mk(rnd, cur[i], cur[i + 1]); nx.push(cur[i]); } cur = nx; }
      M.filter(m => m.rnd === "F").forEach(m => { m.a_name = P[0] + "(学校高)"; });
      J.draw = []; J.top = M.filter(m => ["QF", "SF", "F"].includes(m.rnd)); J.drawM = M.filter(m => !J.top.includes(m)); J._dk = new Map();
      const d = jpDeriveDraws(J); J.draw = d;
      J.tab = "tourn"; J.tourn = "kokutai"; J.g = "w"; J.year = 2025; J.stage = null; J.ypref = null; state.dirty = false; render();
      return { n: d.length, max: Math.max(...d.map(x => x.slot)) };
    });
    assert.deepStrictEqual(r, { n: 24, max: 16 });
    await p.waitForTimeout(200);
    assert.strictEqual(await p.$$eval(".jt-t", l => l.length), 24, "24팀");
    assert.match(await a.text(".jt-f"), /우승/);
    assert.strictEqual(await p.$$eval(".jt-t.champ", l => l.length), 1);
    clean(a); await a.ctx.close();
  },
  // 전국 대진표 사진(SHOTDIR 있을 때만): 하루코 2027 남자 52팀 실제 이름 · 휴대폰 · 웹
  async brkshot(b) {
    if (!process.env.SHOTDIR) return;
    for (const [tag, vp] of [["phone", undefined], ["web", { width: 1280, height: 900 }]]) {
      const a = await openApp(b, "coach", vp), p = a.page;
      await a.go("jp"); await p.waitForTimeout(400);
      await p.evaluate(() => { const J = jp();
        const T = "1清風大阪세이후|2佐賀学園佐賀사가가쿠엔|2山形城北山形야마가타조호쿠|3東洋東京토요|3高松工芸香川타카마츠코게이|4松本国際長野마츠모토코쿠사이|4松阪工三重마츠사카코교|5川崎橘神奈川카와사키타치바나|6東北宮城토호쿠|6鳥取中央育英鳥取톳토리추오이쿠에이|7大分工大分오이타코교|7添上奈良소에카미|8工大福井福井후쿠이코다이후쿠이|9市尼崎兵庫이치리츠아마가사키|10前橋商群馬마에바시쇼교|10新田愛媛닛타|11弘前工青森히로사키코교|11足利大附栃木아시카가코다이후|12日南振徳宮崎니치난신토쿠|13札幌大谷北海道삿포로오타니|13崇徳広島소오토쿠|14川内商工鹿児島센다이쇼코|14小松大谷石川코마츠오타니|15愛工大名電愛知아이코다이메이덴|15開智和歌山카이치|16駿台学園東京순다이가쿠엔|17鎮西熊本친제이|18城東徳島조토|18県岐阜商岐阜켄기후쇼|19昇陽大阪쇼요|19武相神奈川부소|20雄物川秋田오모노가와|20金光学園岡山콘코가쿠엔|21土浦日大茨城츠치우라니치다이|22富山第一富山토야마다이이치|22近江滋賀오미|23東海大札幌北海道토카이다이삿포로|23東福岡福岡히가시후쿠오카|24東亜学園東京토아가쿠엔|25聖隷静岡세이레이쿠리스토파|26高川学園山口타카가와가쿠엔|26日本航空山梨니혼코쿠|27上越総合技術新潟조에츠소고기주츠|27一関修紅岩手이치노세키슈코|28大村工長崎오무라코교|29埼玉栄埼玉사이타마사카에|29高知高知코치|30相馬福島소마|30松江工島根마츠에코교|31習志野千葉나라시노|31美里工沖縄미사토코교|32東山京都히가시야마".split("|");
        const PF = Object.keys(JP_PREF);
        J.draw = T.map((x, i) => { const slot = Number(x.match(/^\d+/)[0]), rest = x.slice(String(slot).length), ko = rest.match(/[가-힣]+$/)[0], jp2 = rest.slice(0, -ko.length), pref = PF.filter(k => jp2.endsWith(k)).sort((a2, b2) => b2.length - a2.length)[0], name = jp2.slice(0, -pref.length);
          if (!J.schools.find(sc => sc.id === "b" + i)) J.schools.push({ id: "b" + i, name_ja: name, name_ko: ko, pref, gender: "m", aliases: [] }); return { tourn: "haruko", gender: "m", year: 2027, slot, seq: i, name, pref }; });
        J.natReps = J.draw.map((r, i) => ({ tourn: "haruko", year: 2027, gender: "m", pref: r.pref, name: r.name, school_id: "b" + i }));
        J.drawM = [["R1", "佐賀学園", "山形城北", 2, 1], ["R1", "東洋", "高松工芸", 2, 0], ["R1", "松本国際", "松阪工", 0, 2], ["R2", "清風", "佐賀学園", 2, 0], ["R2", "東洋", "松阪工", 2, 1], ["R3", "清風", "東洋", 2, 1]].map(([rnd, a_name, b_name, a_sets, b_sets]) => ({ tourn: "haruko", gender: "m", year: 2027, rnd, a_name, b_name, a_sets, b_sets }));
        J.tab = "tourn"; J.tourn = "haruko"; J.g = "m"; J.year = 0; J.stage = null; J.ypref = null; state.dirty = false; render(); });
      await p.waitForTimeout(300);
      await (await p.$(".jt")).screenshot({ path: `${process.env.SHOTDIR}/bracket-${tag}${process.env.DARK ? "-dark" : ""}.png` });
      clean(a); await a.ctx.close();
    }
  },
  // 일본 고교 학교 탭 지도: 현 → 지역 확대 + 그 지역 현 칸 → 현 → 학교 목록
  async jpmapschool(b) {
    const a = await openApp(b, "coach", { width: 1280, height: 900 }), p = a.page;
    await a.go("jp"); await p.waitForTimeout(400);
    await p.evaluate(() => { const J = jp(); J.tab = "school"; J.g = "m"; state.dirty = false; render(); }); await p.waitForTimeout(200);
    const tapMap = k => p.evaluate(k => document.querySelector(`.jp-map path[data-v="${k}"]`).dispatchEvent(new MouseEvent("click", { bubbles: true })), k);
    const [mx, lx] = await p.evaluate(() => [".jp-map", ".jp-mapwrap > .boxes"].map(s => document.querySelector(s).getBoundingClientRect().left));
    assert.ok(lx > mx + 300, "웹은 지도 옆에 목록");
    await tapMap("大阪"); await p.waitForTimeout(300);
    assert.ok(await p.$('.jp-mapwrap [data-act="jppref"][data-v="大阪"]'), "그 지역 현 칸");
    await tapMap("大阪"); await p.waitForTimeout(300);
    assert.match(await a.text("main"), /세이후/, "현 → 학교");
    // 현 화면 → 지역(뒤로)으로 오면 랭킹 맨 위가 아니라 '지역별' 자리 (랭킹이 길어도)
    await p.evaluate(() => { const J = jp(); for (let i = 0; i < 30; i++) J.schools.push({ id: "rk" + i, name_ja: "R" + i, name_ko: "랭크" + i, pref: "東京", gender: "m", aliases: [] }); J.schools.forEach((s, i) => { J.rank[s.id + "|m"] = { school_id: s.id, gender: "m", rk: i + 1, pts: 100 - i }; }); J.pref = null; J.reg = null; state.dirty = false; render(); });
    await p.evaluate(() => document.getElementById("jp-regs").scrollIntoView()); await p.waitForTimeout(100);
    await tapMap("大阪"); await p.waitForTimeout(300); await tapMap("大阪"); await p.waitForTimeout(300);
    await p.click('[data-act="jpreg"]'); await p.waitForTimeout(300);
    { const [t, y] = await p.evaluate(() => [document.getElementById("jp-regs").getBoundingClientRect().top, scrollY]); assert.ok(y > 200 && t >= 0 && t < 250, `뒤로 → 지역별 자리 (top ${t}, scroll ${y})`); }
    await p.click('.jp-map [data-act="jpmapall"]'); await p.waitForTimeout(300);
    { const t = await p.evaluate(() => document.getElementById("jp-regs").getBoundingClientRect().top); assert.ok(t >= 0 && t < 250, "전국 눌러도 그 자리 " + t); }
    clean(a); await a.ctx.close();
  },
  // 일본 지도 경계(2026-12-20): 국토수치정보 현 경계 · 경계 공유 단순화 → 옆 현과 꼭짓점이 같음(겹선 · 틈 없음) · 47개 현이 칸 안 · 사진은 SHOTDIR 있을 때(TAG=before|after, DARK=1)
  async jpmapgeo(b) {
    const dir = process.env.SHOTDIR, T = process.env.TAG || "now";
    for (const [w, tag] of [[390, "m"], [1280, "d"]]) {
      if (w > 390 && !dir) break;
      const a = await openApp(b, "coach", { width: w, height: w === 390 ? 844 : 900, fonts: true }), p = a.page;
      if (process.env.DARK) await p.emulateMedia({ colorScheme: "dark" });
      await a.go("jp"); await p.waitForTimeout(400);
      await p.evaluate(() => { const J = jp(); J.tab = "school"; J.g = "m"; state.dirty = false; render(); }); await p.waitForTimeout(200);
      if (w === 390 && T !== "before") {
        const r = await p.evaluate(() => {
          const pts = d => { const o = []; for (const s of d.split("M").slice(1)) { const [h, t = ""] = s.replace(/z$/, "").split("l"); let [x, y] = h.split(" ").map(Number); o.push(x.toFixed(1) + "," + y.toFixed(1)); const n = t.trim() ? t.trim().split(" ").map(Number) : []; for (let i = 0; i < n.length; i += 2) { x += n[i]; y += n[i + 1]; o.push(x.toFixed(1) + "," + y.toFixed(1)); } } return o; };
          const M = JPMAP, ks = Object.keys(M.p), share = (a, b) => { const A = new Set(pts(M.p[a])); return pts(M.p[b]).filter(q => A.has(q)).length; };
          const out = ks.filter(k => { const [x0, y0, x1, y1] = M.b[k]; return x0 < 0 || y0 < 0 || x1 > M.w || y1 > M.h; });
          return { n: ks.length, out, tk: share("東京", "神奈川"), oc: share("大阪", "京都"), nan: ks.filter(k => pts(M.p[k]).some(q => q.includes("NaN"))), paths: document.querySelectorAll(".jp-map path").length };
        });
        assert.strictEqual(r.n, 47, "47개 현"); assert.strictEqual(r.paths, 47, "지도 경로 47개");
        assert.deepStrictEqual(r.out, [], "칸 밖 현 없음"); assert.deepStrictEqual(r.nan, [], "경로 숫자 깨짐 없음");
        assert.ok(r.tk >= 10 && r.oc >= 10, `옆 현과 경계 꼭짓점 공유 (도쿄-가나가와 ${r.tk}, 오사카-교토 ${r.oc})`);
      }
      if (!dir) { clean(a); await a.ctx.close(); break; }
      const tapMap = k => p.evaluate(k => document.querySelector(`.jp-map path[data-v="${k}"]`).dispatchEvent(new MouseEvent("click", { bubbles: true })), k);
      const snap = async n => { await p.waitForTimeout(700); const el = await p.$(".jp-map"); await el.screenshot({ path: `${dir}/${T}-${n}-${tag}${process.env.DARK ? "-dark" : ""}.png` }); };
      await snap("all"); await tapMap("東京"); await snap("kanto");
      await p.click('.jp-map [data-act="jpmapall"]'); await p.waitForTimeout(300); await tapMap("大阪"); await snap("kinki");
      await a.ctx.close();
    }
  },
  // 영상 분석 경기 종류: 대회 · 교류전을 나눠 봄 (경기 목록 · 시즌 · 팀별), Match Setup 에서 고름
  async sckind(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("scout"); await p.waitForTimeout(200);
    await p.evaluate(() => { const S = sc(); S.matches.push({ id: "mf", title: "국민대 교류전", stage: "교류전", date: "2026-11-08", team: null, opponent: "국민대", division: "6", kind: "friendly", lineup: {} });
      S.events.mf = [{ id: "fe1", match_id: "mf", set_no: 1, side: "us", player_id: sortedPlayers()[0].id, action: "kill", skill: "attack", grade: "#", point: "us", created_at: "2026-11-08T10:00:00Z" }]; S.points.mf = [];
      S.matches.push({ id: "mm", title: "KUSF", stage: "8강", date: "2026-11-01", team: null, opponent: "경희대", division: "6", lineup: {} }); S.events.mm = []; S.points.mm = [];
      S.all = true; state.dirty = false; render(); });
    const list = () => a.text(".sc-list").catch(() => "");
    assert.doesNotMatch(await list(), /국민대 교류전/, "기본은 대회만"); assert.match(await list(), /KUSF/);
    await p.click('[data-act="scmk"][data-v="friendly"]'); await p.waitForTimeout(150);
    assert.match(await list(), /국민대 교류전/); assert.doesNotMatch(await list(), /KUSF/);
    // 시즌: 교류전 탭에선 교류전 기록, 대회 탭엔 안 섞임
    await p.click('[data-act="scltab"][data-k="season"]'); await p.waitForTimeout(150);
    assert.match(await a.text("main"), /국민대/);
    await p.click('[data-act="scmk"][data-v="match"]'); await p.waitForTimeout(150);
    assert.doesNotMatch(await a.text("main"), /국민대/, "대회 시즌에 교류전 안 들어감");
    // 시즌 칩 숫자 = 시즌 표에 들어가는 우리 경기만(다른 팀끼리 경기 · 기록 없는 경기 빼고)
    { const n = k => p.$eval(`[data-act="scmk"][data-v="${k}"] .sc-n-in`, e => e.textContent);
      assert.strictEqual(await n("match"), "0", "시즌 대회 숫자: A대 vs B대 · 기록 없는 경기 빼고"); assert.strictEqual(await n("friendly"), "1");
      await p.click('[data-act="scltab"][data-k="match"]'); await p.waitForTimeout(100);
      assert.strictEqual(await n("match"), "2", "경기 탭은 영상 경기 전부");
      await p.click('[data-act="scltab"][data-k="season"]'); await p.waitForTimeout(100); }
    await p.click('[data-act="scltab"][data-k="report"]'); await p.waitForTimeout(150);
    assert.doesNotMatch(await p.$eval("#scOppSel", e => e.textContent).catch(() => ""), /국민대/, "팀별 대회에 교류전 상대 없음");
    // 시즌 비교: 같은 선수 대회 vs 교류전, 비교 문장 · 꼬리표 없음(2026-12-21)
    await p.evaluate(() => { const S = sc(), pid = sortedPlayers()[0].id, mk = (id, mid, action, set) => ({ id, match_id: mid, set_no: set, side: "us", player_id: pid, action, skill: "attack", grade: action === "kill" ? "#" : "=", created_at: "2026-11-0" + set + "T10:00:00Z" });
      S.events.mf = [1, 2, 3, 4, 5, 6].map(i => mk("f" + i, "mf", "kill", 1 + (i % 2)));
      S.events.mm = [1, 2, 3, 4, 5, 6].map(i => mk("m" + i, "mm", i <= 2 ? "kill" : "aerr", 1 + (i % 2))); state.dirty = false; render(); });
    await p.click('[data-act="scltab"][data-k="season"]'); await p.waitForTimeout(100);
    await p.click('[data-act="scmk"][data-v="cmp"]'); await p.waitForTimeout(150);
    if (process.env.SHOT) await (await p.$("main")).screenshot({ path: process.env.SHOT });
    { const t = await a.text("main"); assert.doesNotMatch(t, /교류전에서만 좋음|대회에서 더|교류전만/); assert.match(t, /1\.000/); assert.match(t, /-\.333/); assert.match(t, /\+1\.333/); }
    await p.click('[data-act="scltab"][data-k="report"]'); await p.waitForTimeout(100);
    assert.strictEqual(await p.$('[data-act="scmk"][data-v="cmp"]'), null, "비교는 시즌 탭에서만");
    // Match Setup: 종류 칸 (지금 고른 종류가 기본) — 팀별 기록엔 분석된 교류전 팀이 없어 칩이 숨으니 경기 탭에서
    await p.click('[data-act="scltab"][data-k="match"]'); await p.waitForTimeout(100);
    await p.click('[data-act="scmk"][data-v="friendly"]'); await p.waitForTimeout(100);
    await p.evaluate(() => openScoutForm()); await p.waitForTimeout(100);
    assert.strictEqual(await p.$eval("#scf-kind", e => e.value), "friendly");
    // 남녀부를 바꾸면 전력분석 경기 목록을 새로 받음 (다른 팀 경기가 남지 않음)
    await p.evaluate(() => { closeSheet(); sc().matches = [{ id: "other-team", title: "남자부 경기", date: "2026-11-01", kind: "match", lineup: {} }]; sc().oldTeam = true; lv().oldTeam = true; });
    await p.evaluate(() => { state.superAdmin = true; return switchTeam("women"); }); await p.waitForTimeout(600); await a.go("scout"); await p.waitForTimeout(300);
    assert.ok(!(await p.evaluate(() => sc().oldTeam || lv().oldTeam || sc().matches.some(m => m.id === "other-team"))), "팀을 바꾸면 이전 팀 경기 없음");
    clean(a); await a.ctx.close();
  },
  // 전력분석 기록 로그: 누가 · 언제 기록했는지 작게 (내 기록은 내 이름, 다른 사람은 scout_authors 이름)
  async recby(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(400);
    await p.click('.ct-court .ct-p.us[data-v="1"]'); await p.click('[data-act="ctcat"][data-v="serve"]'); await p.click('[data-act="ctact"][data-a="foot"]'); await p.waitForTimeout(200);
    await p.evaluate(() => { const S = sc(); S.events.m1.unshift({ id: "x-other", match_id: "m1", set_no: 1, side: "us", opp_no: 2, skill: "serve", action: "ace", grade: "#", score: "0:0", author: "u-analyst", created_at: "2026-11-01T01:02:03Z" }); state.dirty = false; render(); });
    await p.click('[data-act="ctrecall"]'); await p.waitForTimeout(150);
    const t = await a.text(".ct-rec");
    assert.match(t, /김분석 · 11\/1 10:02:03/, "다른 사람 기록: 이름 · 시각(한국 시간)");
    assert.match(t, new RegExp((await p.evaluate(() => playerOf(state.myPid).name)) + " · \\d+\\/\\d+ \\d{2}:\\d{2}:\\d{2}"), "내 기록: 내 이름 · 날짜 · 시각");
    // 시즌 · 리포트에서 모든 경기를 한 번에 받은 뒤(이름 표 없음)에도 이름을 다시 받아 옴
    await p.evaluate(() => { const S = sc(); S.authors = {}; S.authorsMiss = {}; state.dirty = false; render(); }); await p.waitForTimeout(500);
    assert.match(await a.text(".ct-rec"), /김분석 · 11\/1 10:02:03/, "이름 표 없을 때 다시 받음");
    clean(a); await a.ctx.close();
  },
  // 로테이션별 득실: R 누르면 그 로테에서 서 있는 자리 (앞줄 4·3·2 / 뒷줄 5·6·1, 세터 앞줄 · 뒷줄)
  async rotview(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(300);
    await p.evaluate(() => { const S = sc(); S.points.m1 = [{ match_id: "m1", set_no: 1, rot: 2, opp_rot: 1, serve: "opp", won: true }]; S.tab = "stats"; state.dirty = false; render(); });
    await p.waitForTimeout(200);
    await p.click('[data-act="ctrotview"][data-side="opp"][data-r="2"]'); await p.waitForTimeout(150);
    const cells = await p.$$eval(".rv-c", x => x.map(e => e.querySelector(".rv-z").textContent.trim().split(" ")[0] + ":" + e.querySelector(".rv-n").textContent.trim()));
    // 상대 slots [11..16], R2 → 자리 z = slots[(z-1+1)%6]: 4→15 3→14 2→13 / 5→16 6→11 1→12
    assert.deepStrictEqual(cells, ["4:#15", "3:#14", "2:#13", "5:#16", "6:#11", "1:#12"]);
    assert.doesNotMatch(await a.text("#sheet"), /처음 라인업 기준|앞 공격수/, "부연 설명 없음");
    assert.match(await a.text("#sheet"), /받을 때 리베로 #17/, "뒷줄 MB는 리베로");
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
    await p.click('#sheet [data-act="ctrotview"][data-r="4"]'); await p.waitForTimeout(100);
    assert.match(await a.text("#sheet h3"), /R4/);
    clean(a); await a.ctx.close();
  },
  // 세트 규칙: 교류전 = 세트 수 자유(경기 끝 없음 · 4세트 이상), 세트 점수 바꾸기, 세트마다 라인업(이전 세트 불러오기)
  async setrules(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(300);
    const fill = set => p.evaluate(n => { const S = sc(), m = scMatch(); m.kind = "friendly"; for (let i = 0; i < 21; i++) S.events.m1.push({ id: `p${n}-${i}`, match_id: "m1", set_no: n, side: "us", action: "pt", skill: "pt", point: "us", score: `${i + 1}:0`, created_at: `2026-11-01T0${n}:${String(10 + i).padStart(2, "0")}:00Z` }); state.dirty = false; render(); }, set);
    for (const n of [1, 2, 3]) { await fill(n); await p.click(`[data-act="scset"][data-v="${n + 1}"]`); await p.waitForTimeout(100); if (n < 3) { await p.click('[data-act="ctluprev"]'); await p.waitForTimeout(100); await p.click('#ctLineupForm button[type="submit"]'); await p.waitForTimeout(200); } }
    assert.doesNotMatch(await a.text("main"), /경기 끝/, "세트 수 자유는 경기 끝 없음");
    assert.deepStrictEqual(await p.$$eval('.ct-bar [data-act="scset"]', x => x.map(e => e.textContent.trim())), ["1", "2", "3", "4"]);
    // 교류전 새 세트 = 라인업부터 (실제 대회처럼): 이전 세트 불러오기 → 상대 1번 자리만 바꿔 저장 → 앞 세트는 그대로
    assert.match(await a.text("main"), /4세트 라인업/);
    await p.click('[data-act="ctlineup"]'); await p.waitForTimeout(100);
    assert.strictEqual(await p.$eval("#cto-0", e => e.value), "", "새로 넣기는 빈 칸");
    assert.strictEqual(await p.$("#cts-from"), null, "교류전은 세트마다 라인업이라 적용 범위 없음");
    await p.click('#sheet [data-act="ctluprev"]'); await p.waitForTimeout(100);
    assert.strictEqual(await p.$eval("#cto-0", e => e.value), "11", "이전 세트 라인업 불러옴");
    await p.fill("#cto-0", "99"); await p.click('#ctLineupForm button[type="submit"]'); await p.waitForTimeout(300);
    assert.deepStrictEqual(await p.evaluate(() => { const m = scMatch(); return [1, 3, 4].map(n => ctState(m, [], n).opSlots[0]); }), [11, 11, 99]);
    assert.ok(await p.evaluate(() => { const x = scMatch().lineup.sets; return !!(x[2].us && x[2].opp && x[4].us && x[4].opp); }), "세트마다 두 팀 라인업 저장");
    assert.strictEqual(await p.evaluate(() => scMatch().lineup.opp.slots[0]), 11, "경기 라인업은 그대로");
    assert.match(await a.text(".ct-info"), /Set 4 21점/, "교류전 4세트 · 21점");
    // 4세트 점수 15점으로
    await p.click('[data-act="ctpts"]'); await p.click('[data-act="ctptsv"][data-v="15"]'); await p.click('#ctPtsForm button[type="submit"]'); await p.waitForTimeout(200);
    assert.match(await a.text(".ct-info"), /Set 4 15점/);
    assert.strictEqual(await p.evaluate(() => window.__db.scout_matches.find(x => x.id === "m1").rules.pts[4]), 15, "서버에 세트 점수");
    // Match Setup: 교류전이면 세트 수 자유, 대회로 바꾸면 3판 2선승
    await p.evaluate(() => openScoutForm("m1")); await p.waitForTimeout(100);
    assert.strictEqual(await p.$eval("#scf-bo", e => e.value), "0");
    await p.selectOption("#scf-kind", "match"); assert.strictEqual(await p.$eval("#scf-bo", e => e.value), "1");
    clean(a); await a.ctx.close();
  },
  // 실시간 기록 교류전: 세트 수 자유(+ 세트, 경기 끝 없음 · 3세트도 21점), 세트 점수, 이전 세트 라인업 불러오기, 자리 고정, 전력분석 실시간 탭 대회 · 교류전
  async lvfree(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await p.evaluate(() => lvForm("friendly:f1")); await p.waitForTimeout(300);
    await p.evaluate(() => { document.getElementById("lv-opp").value = "연세대"; }); await p.click("#lvForm button[type=submit]"); await p.waitForTimeout(300);
    assert.strictEqual((await a.writes("live_games"))[0][2].date, "2026-11-08", "기록하는 날이 아니라 교류전 날로 저장");
    await a.go("fr"); await p.waitForTimeout(200);
    await p.evaluate(() => { state.cup = state.cup || {}; state.cup.key = "friendly:f1"; state.live.open = (lv().games["friendly:f1"] || [])[0]?.id; render(); }); await p.waitForTimeout(400);
    const pts = async n => { for (let i = 0; i < n; i++) { await p.click('[data-act="lvpt"][data-v="us"]'); } await p.waitForTimeout(150); };
    assert.ok(await p.isVisible("#mnoteBtn"), "실시간 기록 화면에도 메모 버튼");
    await pts(21);
    // 최근 기록 줄마다 누가 · 언제 (내 기록 = 내 이름, 다른 사람 = live_authors 이름)
    await p.evaluate(() => { const g = lvGame(); lv().rallies[g.id].push({ id: "x-other", game_id: g.id, set_no: 1, side: "us", kind: "srv", res: "ok", author: "u-analyst", created_at: "2026-11-01T01:02:03Z" }); lv().recAll = true; state.dirty = false; render(); });
    await p.waitForTimeout(200);
    { const t = await a.text(".sc-recent"); assert.match(t, /김분석 · 11\/1 10:02:03/, "다른 사람 기록: 이름 · 시각");
      assert.match(t, new RegExp((await p.evaluate(() => playerOf(state.myPid).name)) + " · \\d+\\/\\d+ \\d{2}:\\d{2}:\\d{2}"), "내 기록: 내 이름 · 날짜 · 시각"); }
    await p.evaluate(() => { const g = lvGame(); lv().rallies[g.id] = lv().rallies[g.id].filter(r => r.id !== "x-other"); lv().recAll = false; state.dirty = false; render(); });
    await p.click('[data-act="lvnext"]'); await p.waitForTimeout(100);
    await pts(21); await p.click('[data-act="lvnext"]'); await p.waitForTimeout(100);
    await pts(15); assert.ok(await p.$('[data-act="lvpt"][data-v="us"]'), "교류전 3세트는 15점에 안 끝남 (21점)");
    await pts(6); assert.doesNotMatch(await a.text("main"), /경기 끝/, "세트 수 자유는 경기 끝 없음");
    assert.ok(await p.$('[data-act="lvnext"]'), "3세트 뒤에도 다음 세트");
    await p.click('[data-act="lvaddset"]'); await p.waitForTimeout(100);
    assert.strictEqual(await p.evaluate(() => lv().set), 4);
    await p.click('[data-act="lvaddset"]'); await p.waitForTimeout(100);
    assert.strictEqual(await p.evaluate(() => lv().set), 5, "+ 세트로 계속 늘림");
    await p.click('[data-act="lvpts"]'); await p.click('[data-act="lvptsv"][data-v="15"]'); await p.click('#lvPtsForm button[type="submit"]'); await p.waitForTimeout(200);
    assert.match(await a.text(".lv-pts"), /5세트 15점/);
    // 자리 고정: 세트 시작 라인업 그대로 6칸(4·3·2 / 5·6·1) + 아래 리베로, 로테가 달라도 칸이 안 움직임
    await p.evaluate(() => { const g = lvGame(); g.sets = { ...(g.sets || {}), 5: { ...(g.sets || {})[5], orot: 1, lu: { opp: { rot: 3, slots: [9, 32, 10, 30, 99, 12], lib: 26 } } } }; lv().side = "opp"; state.dirty = false; render(); });
    await p.waitForTimeout(100);
    const box = () => p.$$eval(".lv-c6 .lv-n b", x => x.map(e => e.textContent.trim()));
    assert.notDeepStrictEqual((await box()).slice(0, 6), ["30", "10", "32", "99", "12", "9"], "평소엔 로테 따라 돎");
    await p.click('[data-act="lvfix"]'); await p.waitForTimeout(100);
    assert.deepStrictEqual(await box(), ["30", "10", "32", "99", "12", "9", "26"], "자리 고정: 위 6명 + 아래 리베로");
    if (process.env.SHOT) { await (await p.$(".lv-pad")).screenshot({ path: process.env.SHOT }); }
    await p.keyboard.press("7"); assert.strictEqual(await p.evaluate(() => lv().pick), "26", "7 = 리베로");
    await p.click('[data-act="lvfix"]'); await p.waitForTimeout(100);
    // 로테별 득실의 R 누르면 그 로테에서 서 있는 자리 (5세트 상대 라인업 R3 그대로)
    await p.evaluate(() => { lv().scope = "all"; state.dirty = false; render(); }); await p.waitForTimeout(150);
    await p.click('[data-act="lvrotview"][data-side="opp"][data-r="3"]'); await p.waitForTimeout(150);
    assert.deepStrictEqual(await p.$$eval(".rv-c", x => x.map(e => e.querySelector(".rv-z").textContent.trim().split(" ")[0] + ":" + e.querySelector(".rv-n").textContent.trim())), ["4:#30", "3:#10", "2:#32", "5:#99", "6:#12", "1:#9"]);
    await p.click('#sheet [data-act="lvrotview"][data-r="4"]'); await p.waitForTimeout(100);
    assert.match(await a.text("#sheet h3"), /R4/); assert.strictEqual(await p.$eval(".rv-c .rv-n", e => e.textContent.trim()), "#99", "R4: 5번 자리에 있던 선수가 4번 자리로");
    await p.evaluate(() => { closeSheet(); lv().scope = "set"; state.dirty = false; render(); });
    // 2세트 라인업: 이전 세트 불러오기
    await p.click('[data-act="lvset"][data-v="2"]'); await p.waitForTimeout(100);
    await p.evaluate(() => { const g = lvGame(); g.sets = { ...(g.sets || {}), 1: { ...(g.sets || {})[1], lu: { opp: { rot: 1, slots: [1, 2, 3, 4, 5, 6], lib: 7 } } } }; });
    await p.evaluate(() => lvLineupForm()); await p.waitForTimeout(100); await p.click('[data-act="lvluprev"]'); await p.waitForTimeout(100);
    assert.strictEqual(await p.$eval("#lvl-opp-1", e => e.value), "1", "이전 세트 상대 라인업");
    // 전력분석 경기 탭(실시간 포함)도 대회 · 교류전 나눠 보기
    await p.evaluate(() => { closeSheet(); lv().open = null; state.cup.key = null; }); await a.go("scout"); await p.waitForTimeout(300);
    await p.click('[data-act="scltab"][data-k="match"]'); await p.waitForTimeout(400);
    const n = k => p.$eval(`[data-act="scmk"][data-v="${k}"] .sc-n-in`, e => e.textContent);
    assert.strictEqual(await n("friendly"), "1"); assert.strictEqual(await n("match"), String(await p.evaluate(() => scMs().length)), "대회 칩 = 영상 경기만(실시간 대회 없음)");
    assert.strictEqual(await p.$('[data-act="sclive"]'), null, "대회 칩엔 실시간 교류전 없음");
    await p.click('[data-act="scmk"][data-v="friendly"]'); await p.waitForTimeout(150);
    assert.ok(await p.$('[data-act="sclive"]'), "교류전 칩 → 교류전 실시간 기록");
    assert.match(await a.text('[data-act="sclive"]'), /11\/8/, "목록에 교류전 날짜");
    // + 경기 → 실시간 기록 고르면 실시간 기록 경기 (영상 분석 Match Setup 아님)
    await p.click('[data-act="scadd"]'); await p.waitForTimeout(100); await p.click('#sheet [data-act="scnewlv"]'); await p.waitForTimeout(150);
    assert.ok(await p.$("#lvForm #lv-ref"), "실시간 경기 추가 창 (일정에서 고르기)"); assert.strictEqual(await p.$("#scForm"), null, "영상 분석 경기 창 아님");
    await p.selectOption("#lv-ref", "scout:friendly"); await p.fill("#lv-opp", "한양대"); await p.click("#lvForm button[type=submit]"); await p.waitForTimeout(400);
    const w = (await a.writes("live_games")).map(x => x[2]).filter(x => x && x.opponent === "한양대");
    assert.ok(w.length && w[0].ref_kind === "scout" && w[0].ref_id === "friendly", "직접 입력 · 교류전으로 저장 " + JSON.stringify(w));
    assert.ok(await p.evaluate(() => sc().live && !!lvGame()), "만든 실시간 경기 화면이 열림");
    assert.ok(await p.$('[data-act="lvaddset"]'), "직접 입력 교류전도 + 세트");
    clean(a); await a.ctx.close();
  },
  // 경기 메모: 넓은 화면은 오른쪽 여백 붙박이(코트와 안 겹침), 저절로 저장, 다시 그려도 그대로, 다른 기기와 겹치면 합침 / 휴대폰은 메모 버튼 → 아래 창
  async memo(b) {
    { const a = await openApp(b, "coach", { width: 1280, height: 800 }), p = a.page;
      await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(400);
      assert.ok(await p.isVisible("#mnote"), "넓은 화면: 메모 칸이 바로 보임");
      const [mb, nb] = await Promise.all([p.$eval("#main", e => e.getBoundingClientRect().right), p.$eval("#mnote", e => e.getBoundingClientRect())]);
      assert.ok(nb.left >= mb - 1 && nb.right <= 1280, `코트와 안 겹침 main ${mb} note ${nb.left}-${nb.right}`);
      assert.ok(!(await p.isVisible("#mnoteBtn")), "넓은 화면엔 버튼 없음");
      await p.click("#mnoteTa"); await p.keyboard.type("상대 7번 퀵 A쪽"); await p.waitForTimeout(1600);
      assert.strictEqual(await p.evaluate(() => window.__db.scout_matches.find(x => x.id === "m1").note), "상대 7번 퀵 A쪽", "저절로 저장");
      assert.match(await a.text("#mnoteSt"), /저장/);
      await p.click('.ct-court .ct-p.us[data-v="1"]'); await p.click('[data-act="ctcat"][data-v="serve"]'); await p.click('[data-act="ctact"][data-a="foot"]'); await p.waitForTimeout(200);
      assert.strictEqual(await p.$eval("#mnoteTa", e => e.value), "상대 7번 퀵 A쪽", "기록해서 화면을 다시 그려도 그대로");
      // 다른 기기에서 먼저 고침 → 합쳐서 저장
      await p.evaluate(() => { const r = window.__db.scout_matches.find(x => x.id === "m1"); r.note = "다른 사람 줄\n상대 7번 퀵 A쪽"; r.note_ver = (r.note_ver || 0) + 1; });
      await p.click("#mnoteTa"); await p.keyboard.press("End"); await p.keyboard.type("\n서브 짧게"); await p.waitForTimeout(1800);
      const n = await p.evaluate(() => window.__db.scout_matches.find(x => x.id === "m1").note);
      assert.ok(/다른 사람 줄/.test(n) && /서브 짧게/.test(n) && /상대 7번 퀵 A쪽/.test(n), "합침: " + n);
      assert.strictEqual(await p.$eval("#mnoteTa", e => e.value), n, "칸도 합친 글");
      await p.evaluate(() => { state.scoutId = null; state.dirty = false; render(); }); await p.waitForTimeout(200);
      assert.ok(!(await p.isVisible("#mnote")), "경기 밖에선 메모 없음");
      if (process.env.SHOT) { await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(400); await p.screenshot({ path: process.env.SHOT }); }
      clean(a); await a.ctx.close(); }
    { const a = await openApp(b, "coach"), p = a.page;
      await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(400);
      assert.ok(!(await p.isVisible("#mnote")) && await p.isVisible("#mnoteBtn"), "휴대폰: 버튼만");
      await p.click("#mnoteBtn"); await p.waitForTimeout(150);
      assert.ok(await p.isVisible("#mnote"), "버튼 → 아래 창");
      const r = await p.$eval("#mnote", e => e.getBoundingClientRect()); assert.ok(r.bottom >= 840 && r.top > 300, "아래 절반 " + JSON.stringify(r));
      if (process.env.SHOT2) await p.screenshot({ path: process.env.SHOT2 });
      await p.click("#mnoteX"); await p.waitForTimeout(100); assert.ok(!(await p.isVisible("#mnote")));
      clean(a); await a.ctx.close(); }
  },
  // Edit Lineup 교체 선수(번호 + 포지션): 교체 창에 바로 뜨고, 들어오면 그 포지션(나간 선수 포지션 아님) · 분석 표도
  async bench(b) {
    const a = await openApp(b, "coach", { width: 1280, height: 900 }), p = a.page;
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(300);
    await p.click('[data-act="ctlineup"]'); await p.waitForTimeout(150);
    assert.ok(await p.$("#ctb-opp .ct-bno") && await p.$("#ctb-us .ct-bno"), "두 팀 다 교체 선수 칸");
    const r0 = await p.$("#ctb-opp .ct-bench-r"); await (await r0.$(".ct-bno")).fill("21"); await (await r0.$(".ct-bpos")).selectOption("MB");
    await p.click('[data-act="ctbenchadd"][data-side="opp"]'); assert.ok((await p.$$("#ctb-opp .ct-bench-r")).length >= 6, "+ 줄");
    await p.click('#ctLineupForm button[type="submit"]'); await p.waitForTimeout(300);
    assert.deepStrictEqual(await p.evaluate(() => scMatch().lineup.opp.bench), [{ no: 21, pos: "MB" }]);
    // 교체: 나가는 선수가 OH 여도 들어오는 #21 은 MB
    await p.click('.ct-lrow.opp [data-act="ctsubopen"], .ct-side.opp [data-act="ctsubopen"]').catch(async () => p.evaluate(() => ctSubOpen("opp", {})));
    await p.waitForTimeout(150);
    const outOH = await p.$$eval('#sheet [data-act="ctsubout"]', x => { const e = x.find(b => b.querySelector("small") && b.querySelector("small").textContent === "OH"); return e ? e.dataset.i : null; });
    await p.click(`#sheet [data-act="ctsubout"][data-i="${outOH}"]`); await p.waitForTimeout(80);
    assert.ok(await p.$('#sheet [data-act="ctsubin"][data-v="21"]'), "교체 창에 #21");
    await p.click('#sheet [data-act="ctsubin"][data-v="21"]'); await p.waitForTimeout(80);
    assert.strictEqual(await p.evaluate(() => sc().ct.pos), "MB", "들어오는 포지션 = 교체 선수 포지션");
    await p.click('#sheet [data-act="ctsubok"]'); await p.waitForTimeout(250);
    assert.strictEqual(await p.evaluate(() => { const m = scMatch(), s = ctState(m, ctEv(m), 1); return s.opPos[s.opSlots.findIndex(x => String(x) === "21")]; }), "MB");
    // 예전에 OH 로 잘못 넣은 교체 기록이 있어도 분석 표는 교체 선수 포지션
    assert.strictEqual(await p.evaluate(() => { const m = scMatch(); return ctPosOf(m, "opp", 21, [{ action: "sub", side: "opp", opp_no: 21, kind: "OH" }]); }), "MB");
    clean(a); await a.ctx.close();
  },
  // 상대 분석 리포트: 리포트 탭 → + 리포트(팀 · 기간 · 종류) → 숫자 칸 자동(선수 · 서브 순서 · 로테 강약 · 서브 타깃) · 글 칸 저장 · 경기 빼기
  // 예선 탈락(2026-12-14): 당일 대회 '예선 탈락' → events.cut = 오늘까지 뛴 날, 본선 날은 일정 · 투표에서 빠짐 · 되돌리기 / 지방(숙박) 대회는 그대로
  async evcut(b) {
    const a = await openApp(b, "coach", { now: new Date("2026-11-21T20:00:00+09:00") }), p = a.page;
    const reload = async (trip, cut) => p.evaluate(async ([trip, cut]) => { const e = window.__db.events.find(x => x.id === "e1"); e.trip = trip; e.cut = cut; state.dirty = false; await loadAll(); }, [trip, cut]);
    await reload("day", null);
    await a.go("cup"); await p.click('[data-act="cupopen"][data-k="event:e1"]'); await p.waitForTimeout(400);
    await p.click('.jp-head [data-act="evcut"]'); await p.waitForTimeout(200);
    assert.match(await a.text("#confirmBox"), /본선 일정을 없앨까요\?[^]*11\/22/);
    await p.click('#confirmBox [data-cf="1"]'); await p.waitForTimeout(400);
    assert.strictEqual((await a.writes("events")).filter(x => x[1] === "update").at(-1)[2].cut, "2026-11-21");
    await reload("day", "2026-11-21");
    const s = await p.evaluate(() => { const e = state.events.find(x => x.id === "e1"); return [e.end, evDays(e), normEvents(state.events).some(x => evOn(x, "2026-11-22") && x.id === "e1")]; });
    assert.deepStrictEqual(s, ["2026-11-21", ["2026-11-21"], false], "본선 날 빠짐");
    assert.match(await a.text(".jp-head"), /예선 탈락[^]*되돌리기/);
    // 수정 창은 원래 날짜
    await p.evaluate(() => openEditForm("event", "e1")); await p.waitForTimeout(300);
    assert.strictEqual(await p.$eval("#ev-end", x => x.value), "2026-11-22");
    await p.evaluate(() => closeSheet()); await p.waitForTimeout(200);
    await p.click('.jp-head [data-act="evcut"][data-v="undo"]'); await p.waitForTimeout(400);
    assert.strictEqual((await a.writes("events")).filter(x => x[1] === "update").at(-1)[2].cut, null);
    // 지방(숙박) 대회는 cut이 있어도 그대로 · 버튼 없음
    await reload("stay", "2026-11-21");
    assert.strictEqual(await p.evaluate(() => state.events.find(x => x.id === "e1").end), "2026-11-22");
    assert.strictEqual(await p.$('.jp-head [data-act="evcut"]'), null);
    clean(a); await a.ctx.close();
  },
  // 대회 이동(2026-12-11): 지방 · 숙박 = 전체 한 번 · 서울 · 당일 + 여러 날 = 날짜별 참 · 불참(days) · 출석률은 날마다
  async votecmt(b) {
    // 투표 공지 글 · 댓글 · 팀 행사(2026-12-16)
    const c = await openApp(b, "coach"), q = c.page;
    // 교류전 공지: 여러 줄 칸 → info, 예전 한 줄 메모는 비움
    await q.evaluate(() => openEditForm("friendly", "f1")); await q.waitForTimeout(200);
    assert.strictEqual(await q.evaluate(() => document.getElementById("fr-info").tagName), "TEXTAREA");
    await q.fill("#fr-info", "경기 9인제 네트 220\n늦참 · 조퇴는 댓글"); await q.click('#friendlyForm button[type="submit"]'); await q.waitForTimeout(300);
    { const w = (await c.writes("friendlies")).at(-1)[2]; assert.deepStrictEqual([w.info, w.note], ["경기 9인제 네트 220\n늦참 · 조퇴는 댓글", null]); }
    { const w = (await c.writes("notices")).at(-1)[2]; assert.deepStrictEqual([w.title, w.body, w.notify, w.vote_kind, w.vote_ref], ["연세대와 교류전", "경기 9인제 네트 220\n늦참 · 조퇴는 댓글", true, "friendly", "f1"], "공지 글 있으면 홈 공지 + 알림"); }
    // 팀 행사 추가: 일정 창 종류 '팀 행사' · 시간 · 공지
    await q.evaluate(() => { closeSheet(); openForm("event"); }); await q.waitForTimeout(200);
    await q.fill("#ev-name", "크리스마스배"); await q.selectOption("#ev-kind", "party");
    await q.evaluate(() => { document.getElementById("ev-start").value = "2026-11-06"; document.getElementById("ev-t1").value = "18:00"; document.getElementById("ev-t2").value = "20:00"; });
    await q.fill("#ev-info", "드레스코드: 빨강 초록"); await q.click('#eventForm button[type="submit"]'); await q.waitForTimeout(300);
    { const w = (await c.writes("events")).at(-1)[2]; assert.deepStrictEqual([w.kind, w.info, w.note, w.start_time], ["party", "드레스코드: 빨강 초록", null, "18:00"]); }
    { const w = (await c.writes("notices")).at(-1)[2]; assert.deepStrictEqual([w.title, w.vote_kind, !!w.vote_ref], ["크리스마스배", "event", true]); }
    // 다시 저장: 새 공지 없이 글만 고침(알림 한 번)
    await q.evaluate(async () => { state.dirty = false; await loadAll(); closeSheet(); openEditForm("friendly", "f1"); }); await q.waitForTimeout(200);
    await q.fill("#fr-info", "네트 220"); await q.click('#friendlyForm button[type="submit"]'); await q.waitForTimeout(300);
    { const n = (await c.writes("notices")).filter(x => x[1] === "insert").length, w = (await c.writes("notices")).at(-1); assert.deepStrictEqual([n, w[1], w[2].body], [2, "update", "네트 220"]); }
    clean(c); await c.ctx.close();
    // 부원: 홈 투표에 팀 행사(참 · 늦참 · 조퇴 · 불참) · 투표 창 공지 · 댓글
    const a = await openApp(b, "player"), p = a.page;
    await p.evaluate(async () => { const db = window.__db;
      db.events.push({ id: "e8", name: "크리스마스배", kind: "party", start_date: "2026-11-06", end_date: "2026-11-06", start_time: "18:00", end_time: "20:00", info: "날짜: 11월 6일\n드레스코드: 빨강 초록" });
      db.vote_comments = [{ id: "c1", kind: "event", ref_id: "e8", player_id: "p1", body: "회식 불참", created_at: "2026-10-31T09:00:00+09:00" }, { id: "c0", kind: "event", ref_id: "e1", player_id: "p1", body: "다른 투표 댓글", created_at: "2026-11-01T09:00:00+09:00" }];
      state.dirty = false; await loadAll(); });
    await p.evaluate(async () => { window.__db.notices = [{ id: "n8", title: "크리스마스배", body: "옛 글", vote_kind: "event", vote_ref: "e8", created_at: "2026-10-31T10:00:00+09:00" }, { id: "n9", title: "지운 행사", body: "x", vote_kind: "event", vote_ref: "gone", created_at: "2026-10-31T10:00:00+09:00" }]; state.dirty = false; await loadAll(); });
    await a.go("home");
    assert.deepStrictEqual(await p.$$eval('.home-votes .vote-seg [data-type="event"][data-id="e8"]', l => l.map(x => x.textContent)), ["참", "늦참", "조퇴", "불참"], "팀 행사는 늦참 · 조퇴도");
    // 2026-12-17: 투표 공지는 공지 카드에 따로 안 나오고 투표 카드 그 줄에 글 첫 줄(일정 하나 = 홈 한 곳)
    assert.doesNotMatch(await a.text(".notices:not(.home-votes)"), /크리스마스배/, "투표 공지는 공지 카드에 없음");
    assert.strictEqual(await a.text('.home-votes .mv-open[data-id="e8"] .mv-info'), "날짜: 11월 6일", "투표 줄에 공지 글 첫 줄");
    assert.doesNotMatch(await a.text(".notices:not(.home-votes)"), /지운 행사/, "지운 일정 공지는 숨김");
    if (process.env.SHOTDIR) { await p.setViewportSize({ width: 390, height: 844 }); const n = await p.$(".home-votes"); await n.scrollIntoViewIfNeeded(); await n.screenshot({ path: process.env.SHOTDIR + "/votecmt-home-votes.png" }); await p.setViewportSize({ width: 1280, height: 800 }); }
    assert.strictEqual((await p.$$('.vote-seg [data-type="event"][data-id="e1"]')).length, 2, "대회는 참 · 불참만");
    await p.evaluate(() => openVote("event", "e8")); await p.waitForTimeout(400);
    assert.strictEqual(await p.$eval("#voteForm .vote-info", x => x.textContent), "날짜: 11월 6일\n드레스코드: 빨강 초록");
    assert.deepStrictEqual(await p.$$eval("#vcBox .vc-list li p", l => l.map(x => x.textContent)), ["회식 불참"], "그 투표 댓글만");
    assert.strictEqual(await p.$("#vcBox [data-act=vcdel]"), null, "남의 댓글은 못 지움");
    await p.fill("#vc-in", "19:30 도착"); await p.press("#vc-in", "Enter"); await p.waitForTimeout(400);
    { const w = (await a.writes("vote_comments")).at(-1); assert.deepStrictEqual([w[1], w[2].kind, w[2].ref_id, w[2].player_id, w[2].body], ["insert", "event", "e8", "p2", "19:30 도착"]); }
    assert.strictEqual((await a.writes("event_votes")).length, 0, "Enter는 투표 저장 아님");
    assert.deepStrictEqual(await p.$$eval("#vcBox .vc-list li p", l => l.map(x => x.textContent)), ["회식 불참", "19:30 도착"]);
    assert.strictEqual(await p.$eval("#vc-in", x => x.value), "");
    // 내 댓글 지우기 → 투표 창 다시
    await p.click("#vcBox [data-act=vcdel]"); await p.waitForTimeout(200); await p.click('[data-cf="1"]'); await p.waitForTimeout(500);
    assert.deepStrictEqual(await p.$$eval("#vcBox .vc-list li p", l => l.map(x => x.textContent)), ["회식 불참"]);
    // 늦참 투표 → mode · at_time
    await p.click('#voteForm input[name="vt-go"][value="late"]'); await p.evaluate(() => { document.getElementById("vt-t").value = "19:00"; }); await p.click("#voteForm .vote-save"); await p.waitForTimeout(400);
    { const w = (await a.writes("event_votes")).at(-1)[2]; assert.deepStrictEqual([w.kind, w.ref_id, w.mode, w.at_time], ["event", "e8", "late", "19:00"]); }
    // 일정 목록 · 달력에도 팀 행사, 출석률 · 대회 목록엔 없음
    await p.evaluate(async () => { state.dirty = false; await loadAll(); state.calSel = "2026-11-06"; });
    assert.ok(await p.evaluate(() => upcomingAll("2026-11-01", 14, playerOf("p2")).includes("크리스마스배")), "일정 목록");
    assert.ok(!(await p.evaluate(() => cupItems("2026-10-01").some(x => x.id === "e8"))), "대회 목록엔 없음");
    assert.strictEqual(await p.evaluate(() => CAL_KIND(infoOn("2026-11-06"), "2026-11-06")), "party");
    // 대회 화면에도 공지
    await p.evaluate(async () => { window.__db.events.find(e => e.id === "e1").info = "본선 진출 시에만"; state.dirty = false; await loadAll(); go("cup"); }); await p.waitForTimeout(300);
    await p.click('[data-act="cupopen"][data-k="event:e1"]'); await p.waitForTimeout(300);
    assert.strictEqual(await a.text(".panel > .vote-info"), "본선 진출 시에만");
    await p.setViewportSize({ width: 360, height: 640 }); await p.evaluate(() => openVote("event", "e8")); await p.waitForTimeout(300);
    assert.ok(await p.evaluate(() => { const r = document.querySelector("#voteForm").getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; }), "360px에서 창이 화면 안(안에서 스크롤)");
    if (process.env.SHOTDIR) await p.screenshot({ path: process.env.SHOTDIR + "/votecmt-phone.png" });
    if (process.env.SHOTDIR) { await p.evaluate(() => { const f = document.querySelector("#voteForm"); f.scrollTop = f.scrollHeight; }); await p.screenshot({ path: process.env.SHOTDIR + "/votecmt-phone-cmt.png" }); await p.setViewportSize({ width: 1280, height: 800 }); await p.evaluate(() => { document.querySelector("#voteForm").scrollTop = 0; }); await p.screenshot({ path: process.env.SHOTDIR + "/votecmt-web.png" }); }
    clean(a); await a.ctx.close();
  },
  async evdayvote(b) {
    const a = await openApp(b, "player", { now: new Date("2026-11-04T10:00:00+09:00") }), p = a.page;
    await p.evaluate(async () => { window.__db.events.find(e => e.id === "e1").trip = "day"; state.dirty = false; await loadAll(); });
    await a.go("home");
    assert.ok(await p.$('.vote-btn[data-type="event"][data-id="e1"]') && !(await p.$('.vote-seg [data-type="event"][data-id="e1"]')), "날짜별 대회는 투표 버튼");
    await p.click('.vote-btn[data-type="event"][data-id="e1"]'); await p.waitForTimeout(300);
    assert.deepStrictEqual(await p.$$eval("#voteForm .vd-row > span:first-child", l => l.map(x => x.textContent)), ["11/21 (토)", "11/22 (일)"]);
    await p.click('#voteForm input[name="vd-2026-11-21"][value="1"]'); await p.click("#voteForm .vote-save"); await p.waitForTimeout(300);
    assert.strictEqual((await a.writes("event_votes")).length, 0, "날짜 다 골라야 저장");
    await p.click('#voteForm input[name="vd-2026-11-22"][value="0"]');
    assert.ok(!(await p.$("#voteForm .vote-why[hidden]")), "불참한 날 있으면 사유");
    await p.click("#voteForm .vote-save"); await p.waitForTimeout(400);
    const w = (await a.writes("event_votes")).at(-1)[2];
    assert.deepStrictEqual([w.going, w.days, !!w.reason], [true, ["2026-11-21"], true]);
    await p.evaluate(async () => { window.__db.event_votes = [{ kind: "event", ref_id: "e1", player_id: "p2", going: true, days: ["2026-11-21"], reason: "class" }]; state.dirty = false; await loadAll(); });
    assert.match(await a.text('.vote-btn[data-type="event"][data-id="e1"]'), /일부 참/);
    // 숙박 대회는 예전처럼 참 · 불참 한 번(늦참 · 조퇴 없음)
    await p.evaluate(async () => { window.__db.events.find(e => e.id === "e1").trip = "stay"; state.dirty = false; await loadAll(); openVote("event", "e1"); });
    assert.deepStrictEqual(await p.$$eval('#voteForm input[name="vt-go"]', l => l.map(x => x.value)), ["1", "0"]);
    assert.strictEqual(await p.$("#voteForm .vote-days"), null);
    clean(a); await a.ctx.close();
    // 출석률: 날짜별 대회는 날마다 한 번씩 · 부원은 RPC로 날짜만
    const c = await openApp(b, "coach", { now: new Date("2026-11-04T10:00:00+09:00") }), q = c.page;
    // 배구구 다가오는 대회 목록 → 고르면 이름 · 날짜 · 지역 · 방식 채움
    await q.evaluate(() => { sb.functions.invoke = async (n, o) => { window.__bg = [n, o.body]; return { data: { list: [{ name: "제5회 경인교육대학교 배구부배 전국 6인제 배구대회", start: "2026-12-12", end: "2026-12-13", dates: [], region: "경기", format: "6" }, { name: "영주 선비배", start: "2026-12-19", end: "2026-12-20", dates: [], region: "경북", format: "9" }] }, error: null }; }; openForm("tour"); }); await q.waitForTimeout(200);
    await q.click('[data-act="bglist"]'); await q.waitForTimeout(300);
    assert.match(await c.text("#bg-list"), /12\/12–12\/13 제5회 경인교육대학교[^]*경기 · 6인제[^]*영주 선비배 경북 · 9인제/);
    await q.click('[data-act="bgpick"][data-i="0"]'); await q.waitForTimeout(200);
    assert.deepStrictEqual(await q.evaluate(() => [window.__bg[0], window.__bg[1].list, document.getElementById("bg-list").hidden, ...["ev-name", "ev-start", "ev-end", "ev-region", "ev-fmt"].map(i => document.getElementById(i).value)]), ["bg-event", true, true, "제5회 경인교육대학교 배구부배 전국 6인제 배구대회".slice(0, 40), "2026-12-12", "2026-12-13", "경기", "6"]);
    // 여러 번 눌러도 목록은 한 번만 불러옴(10분 보관) · 대회 추가 땐 시간 칸 없음
    await q.evaluate(() => { window.__bgN = 0; const f = sb.functions.invoke; sb.functions.invoke = async (...x) => { window.__bgN++; return f(...x); }; });
    for (let i = 0; i < 4; i++) { await q.click('[data-act="bglist"]'); await q.waitForTimeout(80); }
    assert.deepStrictEqual(await q.evaluate(() => [window.__bgN, !!document.querySelector("#eventForm .ev-times[hidden]"), !!document.querySelector("#ev-files[hidden]")]), [0, true, true]);
    await q.evaluate(() => closeSheet());
    // 대진표: 대회 수정 창에서 사진 올림 → 대회 목록에 '대진표'
    await q.evaluate(() => openEditForm("event", "e1")); await q.waitForTimeout(200);
    assert.ok(!(await q.$("#eventForm .ev-times[hidden]")), "수정 땐 시간 칸");
    await q.setInputFiles("input[data-ev-up]", { name: "bracket.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") }); await q.waitForTimeout(400);
    { const w = (await c.writes("events")).at(-1); assert.match(w[2].files[0].path, /^men\/e1\/\d+\.pdf$/); assert.strictEqual(w[2].files[0].type, "application/pdf"); }
    assert.match(await c.text("#ev-files"), /대진표 \(PDF\)/);
    await q.evaluate(() => { closeSheet(); state.dirty = false; go("cup"); }); await q.waitForTimeout(300);
    await q.click('[data-act="cupopen"][data-k="event:e1"]'); await q.waitForTimeout(300);
    assert.ok(await q.$('.jp-head [data-act="evfile"]'), "대회 화면에 대진표");
    // 대회 추가 · 일정 추가 따로: 일정 창엔 배구구 · 방식 · 지역 · 대회 종류 없음
    await q.evaluate(() => openForm("event")); await q.waitForTimeout(200);
    assert.deepStrictEqual(await q.evaluate(() => [!!document.querySelector('[data-act="bglist"]'), !!document.getElementById("ev-fmt"), !!document.getElementById("ev-region"), [...document.querySelectorAll("#ev-kind option")].map(o => o.value)]), [false, false, false, ["tryout", "off", "ob", "party"]]);
    await q.fill("#ev-name", "트라이아웃"); await q.evaluate(() => { document.getElementById("ev-start").value = "2026-11-28"; }); await q.click('#eventForm button[type="submit"]'); await q.waitForTimeout(300);
    { const w = (await c.writes("events")).at(-1)[2]; assert.deepStrictEqual([w.kind, w.format, w.region, w.trip], ["tryout", null, null, null]); }
    // 일정 창 지역: 서울 · 경기 = 당일, 그 외 = 숙박
    for (const [rg, tr] of [["경기", "day"], ["경북", "stay"]]) {
      await q.evaluate(() => openForm("tour")); await q.waitForTimeout(200);
      await q.fill("#ev-name", "지역 테스트배"); await q.selectOption("#ev-kind", "minor"); await q.selectOption("#ev-region", rg);
      await q.evaluate(() => { document.getElementById("ev-start").value = "2026-11-28"; document.getElementById("ev-end").value = "2026-11-29"; });
      await q.click('#eventForm button[type="submit"]'); await q.waitForTimeout(300);
      const w = (await c.writes("events")).at(-1)[2]; assert.deepStrictEqual([w.region, w.trip], [rg, tr]);
    }
    const r = await q.evaluate(async () => { const db = window.__db; db.events.push({ id: "e9", name: "가을배", kind: "minor", trip: "day", start_date: "2026-10-17", end_date: "2026-10-18" });
      db.absences = []; db.event_votes = [{ kind: "event", ref_id: "e9", player_id: "p2", going: true, days: ["2026-10-17"], reason: "class" }, { kind: "event", ref_id: "e9", player_id: "p1", going: true, days: ["2026-10-17", "2026-10-18"] }];
      state.dirty = false; await loadAll(); const x = k => attRows("last", "match").rows.find(y => y.p.id === k);
      return { p2: [x("p2").go, x("p2").no], p1: [x("p1").go, x("p1").no], who: voteWhoHtml("event", "e9") }; });
    assert.deepStrictEqual(r.p2, [1, 1]); assert.deepStrictEqual(r.p1, [2, 0]);
    assert.match(r.who, /홍길동<small>10\/17만/);
    clean(c); await c.ctx.close();
  },
  // 정규 · 자율 훈련 댓글(2026-12-17): 'train'(날짜) · 'open'(세션 id), 달력 줄 '댓글 N' · 출석 변경 창 아래 · 사유는 한 줄 네 칸, 설명 칸은 '기타'만
  async trcmt(b) {
    const a = await openApp(b, "player", { now: new Date("2026-11-04T10:00:00+09:00") }), p = a.page;
    const d = await p.evaluate(() => upcoming("2026-11-10", 14).find(u => !u.open && !u.guest && u.i.slot === "team" && !u.i.teamOff).date);
    await p.evaluate(async d => { window.__db.vote_comments = [{ id: "t1", kind: "train", ref_id: d, player_id: "p1", body: "공 새로 옴", created_at: "2026-11-03T21:00:00+09:00" }, { id: "t0", kind: "event", ref_id: "e8", player_id: "p1", body: "다른 투표", created_at: "2026-11-03T21:00:00+09:00" }];
      state.dirty = false; await loadAll(); state.calDay = d; render(); }, d); await p.waitForTimeout(300);
    assert.strictEqual(await a.text('.cal-detail [data-act="vcopen"]'), "댓글 1");
    await p.click('.cal-detail [data-act="vcopen"]'); await p.waitForTimeout(300);
    assert.deepStrictEqual(await p.$$eval("#sheet #vcBox .vc-list li p", l => l.map(x => x.textContent)), ["공 새로 옴"]);
    await p.fill("#vc-in", "18:20 도착"); await p.press("#vc-in", "Enter"); await p.waitForTimeout(300);
    { const w = (await a.writes("vote_comments")).at(-1); assert.deepStrictEqual([w[1], w[2].kind, w[2].ref_id, w[2].body], ["insert", "train", d, "18:20 도착"]); }
    assert.deepStrictEqual(await p.$$eval("#sheet #vcBox .vc-list li p", l => l.map(x => x.textContent)), ["공 새로 옴", "18:20 도착"]);
    // 내 댓글만 지움, 창은 그대로
    assert.strictEqual(await p.$$eval("#sheet [data-act=vcdel]", l => l.length), 1);
    await p.click("#sheet [data-act=vcdel]"); await p.waitForTimeout(200); await p.click('[data-cf="1"]'); await p.waitForTimeout(400);
    assert.deepStrictEqual(await p.$$eval("#sheet #vcBox .vc-list li p", l => l.map(x => x.textContent)), ["공 새로 옴"]);
    // 출석 변경 창: 사유 한 줄 네 칸, 메모 칸 없음 · 기타만 설명
    await p.evaluate(d => openAbsent(d), d); await p.waitForTimeout(300);
    assert.ok(await p.$("#sheet #vcBox"), "출석 변경 창 아래 댓글");
    assert.ok(await p.evaluate(() => { const r = [...document.querySelectorAll("#absForm .rsn")].map(x => Math.round(x.getBoundingClientRect().top)); return r.length === 4 && new Set(r).size === 1; }), "사유 한 줄");
    assert.ok(await p.$("#abs-note[hidden]"), "기타 아니면 설명 칸 숨김");
    await p.click('#absForm .rsn input[value="sick"]'); await p.click('#absForm button[type="submit"]'); await p.waitForTimeout(400);
    { const w = (await a.writes("absences")).at(-1)[2]; assert.deepStrictEqual([w.reason, w.note], ["sick", null]); }
    await p.evaluate(d => openAbsent(d), d); await p.waitForTimeout(300);
    await p.click('#absForm .rsn input[value="etc"]'); await p.waitForTimeout(100);
    assert.ok(!(await p.$("#abs-note[hidden]")), "기타면 설명 칸");
    { const n = (await a.writes("absences")).length; await p.click('#absForm button[type="submit"]'); await p.waitForTimeout(300); assert.strictEqual((await a.writes("absences")).length, n, "기타는 설명 없으면 안 냄"); }
    assert.deepStrictEqual(await p.$$eval("#absForm .rsn span", l => l.map(x => x.textContent)), ["수업", "시험", "부상", "기타"]);
    await p.fill("#abs-note", "가족 행사"); await p.click('#absForm button[type="submit"]'); await p.waitForTimeout(400);
    { const w = (await a.writes("absences")).at(-1)[2]; assert.deepStrictEqual([w.reason, w.note], ["etc", "가족 행사"]); }
    // 자율 훈련 투표 창에도 댓글
    const oid = await p.evaluate(() => (Object.values(state.opens).flat().find(o => o.date >= "2026-11-04") || {}).id);
    if (oid) { await p.evaluate(id => { closeSheet(); openVote("open", id); }, oid); await p.waitForTimeout(300); assert.ok(await p.$('#voteForm #vcBox[data-type="open"]'), "자율 훈련 댓글"); }
    clean(a); await a.ctx.close();
  },
  // 불참 사유 '휴식'(2026-12-19): 필참 아닌 교류전 · 팀 행사만, 맨 앞 · 기본 · 설명 없이 저장, 늦참 · 조퇴엔 숨김 · 정규 훈련 · 대회엔 없음
  async restreason(b) {
    const a = await openApp(b, "player", { width: 390, height: 844 }), p = a.page;
    await p.evaluate(async () => { const db = window.__db; db.friendlies.forEach(f => { f.vote_to = null; }); db.events.push({ id: "e8", name: "크리스마스배", kind: "party", start_date: "2026-11-06", end_date: "2026-11-06", start_time: "18:00", end_time: "20:00" }); state.dirty = false; await loadAll(); });
    const fid = await p.evaluate(() => (Object.values(state.friendlies || {}).flat().find(f => f.id) || {}).id);
    assert.ok(fid, "교류전 있음");
    await p.evaluate(id => openVote("friendly", id), fid); await p.waitForTimeout(200);
    await p.click('#voteForm input[name="vt-go"][value="0"]', { force: true }); await p.waitForTimeout(100);
    assert.deepStrictEqual(await p.$$eval("#voteForm .rsn:not([hidden]) span", l => l.map(x => x.textContent)), ["휴식", "수업", "시험", "부상", "기타"]);
    assert.ok(await p.$('#voteForm .rsn input[value="rest"]:checked'), "휴식 기본");
    assert.ok(await p.evaluate(() => { const r = [...document.querySelectorAll("#voteForm .rsn")].map(x => Math.round(x.getBoundingClientRect().top)); return new Set(r).size === 1 && document.querySelector("#voteForm .reasons").getBoundingClientRect().right <= 390; }), "사유 한 줄");
    await p.click('#voteForm input[name="vt-go"][value="late"]', { force: true }); await p.waitForTimeout(100);
    assert.ok(await p.$("#voteForm .rsn-rest[hidden]"), "늦참엔 휴식 숨김");
    assert.ok(await p.$('#voteForm .rsn input[value="class"]:checked'), "숨기면 수업으로");
    await p.click('#voteForm input[name="vt-go"][value="0"]', { force: true }); await p.click('#voteForm .rsn input[value="rest"]', { force: true });
    await p.click("#voteForm .vote-save"); await p.waitForTimeout(400);
    { const w = (await a.writes("event_votes")).at(-1)[2]; assert.deepStrictEqual([w.kind, w.going, w.reason, w.note], ["friendly", false, "rest", null]); }
    await p.evaluate(async id => { window.__db.event_votes = [{ kind: "friendly", ref_id: id, player_id: "p2", going: false, reason: "rest" }]; state.dirty = false; await loadAll(); openVote("friendly", id); }, fid); await p.waitForTimeout(200);
    assert.ok(await p.$('#voteForm .rsn input[value="rest"]:checked'), "저장된 휴식 그대로");
    // 팀 행사도 휴식
    await p.evaluate(() => { document.getElementById("confirmBox").hidden = true; openVote("event", "e8"); }); await p.waitForTimeout(200);
    assert.ok(await p.$("#voteForm .rsn-rest"), "팀 행사 휴식");
    // 정규 훈련 · 대회엔 없음
    await p.evaluate(() => { document.getElementById("confirmBox").hidden = true; openVote("event", "e1"); }); await p.waitForTimeout(200);
    assert.strictEqual(await p.$("#voteForm .rsn-rest"), null, "대회엔 휴식 없음");
    const d = await p.evaluate(() => upcoming("2026-11-10", 14).find(u => !u.open && !u.guest && u.i.slot === "team" && !u.i.teamOff).date);
    await p.evaluate(d => { document.getElementById("confirmBox").hidden = true; openAbsent(d); }, d); await p.waitForTimeout(300);
    assert.deepStrictEqual(await p.$$eval("#absForm .rsn span", l => l.map(x => x.textContent)), ["수업", "시험", "부상", "기타"], "정규 훈련엔 휴식 없음");
    clean(a); await a.ctx.close();
  },
  // 늦참 · 조퇴(2026-12-11): 정규 훈련 · 대회 투표에 늦참 · 조퇴 + 시각(필수) · 사유 → 출석률은 참, 늦참 · 조퇴 횟수 따로 · 오늘 출석 "19:30 도착" · 부원은 시각만(사유 X)
  async latevote(b) {
    { // 360px 휴대폰: 홈 투표(네 칸 포함)가 화면 밖으로 안 나감
      const n = await openApp(b, "player", { width: 360, height: 780 });
      await n.page.evaluate(() => { for (const f of Object.values(state.friendlies || {}).flat()) f.to = null; state.dirty = false; render(); }); await n.page.waitForTimeout(300);
      assert.deepStrictEqual(await n.page.evaluate(() => [!!document.querySelector(".home-votes .vote-seg.four"), document.documentElement.scrollWidth <= 360, Math.round(document.querySelector(".home-votes").getBoundingClientRect().right) <= 360, [...document.querySelectorAll(".home-votes .vote-seg")].every(x => x.getBoundingClientRect().right <= 360)]), [true, true, true, true]);
      clean(n); await n.ctx.close();
    }
    const a = await openApp(b, "player", { now: new Date("2026-11-04T10:00:00+09:00") }), p = a.page;
    const d = await p.evaluate(() => upcoming("2026-11-10", 14).find(u => !u.open && !u.guest && u.i.slot === "team" && !u.i.teamOff).date);
    await p.evaluate(d => openAbsent(d), d); await p.waitForTimeout(200);
    assert.ok(await p.$('#absForm input[name="abs-m"][value="out"]:checked'), "처음엔 불참");
    assert.ok(await p.$("#sheet .abs-time[hidden]"), "불참이면 시각 칸 숨김");
    await p.click('#absForm input[name="abs-m"][value="late"]');
    assert.strictEqual(await p.$("#sheet .abs-time[hidden]"), null, "늦참 = 시각 칸");
    await p.click('#absForm button[type="submit"]'); await p.waitForTimeout(300);
    assert.deepStrictEqual(await a.writes("absences"), [], "시각 없으면 안 냄");
    assert.ok(await p.$(".dtp-bg:not([hidden])"), "시각 고르기 창 뜸"); await p.keyboard.press("Escape"); await p.waitForTimeout(150);
    assert.deepStrictEqual(await p.evaluate(() => [document.getElementById("abs-t").min, document.getElementById("abs-t").max]), ["18:15", "21:45"], "정규 훈련 18:00–22:00 안");
    await p.evaluate(() => { document.getElementById("abs-t").value = "23:00"; }); await p.click('#absForm button[type="submit"]'); await p.waitForTimeout(300);
    assert.deepStrictEqual(await a.writes("absences"), [], "훈련 시간 밖이면 안 냄");
    await p.click("#abs-t + .dtp-btn"); await p.waitForTimeout(200);
    assert.deepStrictEqual(await p.evaluate(() => [...document.querySelectorAll('.dtp-col[data-k="h"] button')].map(x => x.textContent)), ["18", "19", "20", "21"], "시각 고르기는 훈련 시간만");
    await p.keyboard.press("Escape"); await p.waitForTimeout(150);
    await p.evaluate(() => { document.getElementById("abs-t").value = "19:30"; }); await p.click('#absForm button[type="submit"]'); await p.waitForTimeout(400);
    const w = (await a.writes("absences")).at(-1)[2];
    assert.deepStrictEqual([w.mode, w.at_time, w.date], ["late", "19:30", d]);
    await p.evaluate(async d => { window.__db.absences = [{ id: "ab1", player_id: "p2", date: d, mode: "late", at_time: "19:30:00", reason: "class", note: "" }]; state.dirty = false; await loadAll(); }, d);
    assert.deepStrictEqual(await p.evaluate(d => [absOf("p2", d), partOf("p2", d).mode, partOf("p2", d).at], d), [null, "late", "19:30"], "늦참은 불참 아님");
    // 홈 투표 줄(교류전 · 자율 훈련): 참 · 늦참 · 조퇴 · 불참 → 조퇴 누르면 창(시각 칸) → 저장
    await p.evaluate(async () => { window.__db.friendlies.forEach(f => { f.vote_to = null; }); state.dirty = false; await loadAll(); });
    await a.go("home");
    assert.deepStrictEqual(await p.$$eval('.vote-seg.four', l => l.length > 0 ? [...l[0].querySelectorAll("button")].map(x => x.textContent) : []), ["참", "늦참", "조퇴", "불참"]);
    assert.strictEqual(await p.$('.vote-seg [data-type="event"][data-go="late"]'), null, "대회는 늦참 · 조퇴 없음");
    await p.click('.vote-seg.four [data-go="early"]'); await p.waitForTimeout(300);
    assert.ok(await p.$('#voteForm input[value="early"]:checked') && !(await p.$("#voteForm .vote-time[hidden]")) && !(await p.$("#voteForm .vote-why[hidden]")), "조퇴 = 시각 · 사유");
    assert.match(await a.text("#voteForm .vote-time"), /조퇴 시각/);
    await p.evaluate(() => { document.getElementById("vt-t").value = "20:30"; }); await p.click("#voteForm .vote-save"); await p.waitForTimeout(300);
    assert.strictEqual((await a.writes("event_votes")).length, 0, "교류전 14:00–17:00 밖이면 안 냄");
    await p.evaluate(() => { document.getElementById("vt-t").value = "16:00"; }); await p.click("#voteForm .vote-save"); await p.waitForTimeout(400);
    const v = (await a.writes("event_votes")).at(-1)[2];
    assert.deepStrictEqual([v.kind, v.going, v.mode, v.at_time, !!v.reason], ["friendly", true, "early", "16:00", true]);
    clean(a); await a.ctx.close();
    // 관리자: 오늘 출석 "19:30 도착" + 사유 · 출석률 참 + 늦참 1
    const c = await openApp(b, "coach", { now: new Date("2026-11-04T10:00:00+09:00") }), q = c.page;
    const r = await q.evaluate(async () => { const db = window.__db, td = attSessions("2026-10-01", "2026-10-31").filter(s => s.k === "team").map(s => s.d);
      db.absences = [{ id: "ab1", player_id: "p2", date: "2026-11-04", mode: "late", at_time: "19:30:00", reason: "class", note: "" }, { id: "ab2", player_id: "p2", date: td[0], mode: "early", at_time: "20:00:00", reason: "personal", note: "" }];
      state.dirty = false; await loadAll();
      const x = attRows("last").rows.find(y => y.p.id === "p2");
      return { today: todayAbsHtml(), go: x.go, no: x.no, early: x.early, n: x.n, who: (openAttWho("2026-11-04"), document.querySelector("#sheet .vote-who").innerText) + (closeSheet(), "") }; });
    assert.doesNotMatch(r.today, /홍길동/, "이름은 칩을 눌러야(2026-12-20)"); assert.doesNotMatch(r.today, /불참 1/);
    assert.deepStrictEqual([r.go, r.no, r.early], [r.n, 0, 1], "조퇴도 참");
    assert.match(r.who, /홍길동\s*19:30 도착/);
    await c.go("report"); await q.click('[data-act="attper"][data-k="last"]'); await q.waitForTimeout(200);
    assert.match(await c.page.$eval('[data-act="attrow"][data-pid="p2"]', e => e.textContent), /\d+\/\d+.*조퇴 1/);
    clean(c); await c.ctx.close();
    // 부원: 남의 늦참은 이름 · 시각만(사유 없음)
    const m = await openApp(b, "player", { now: new Date("2026-11-04T10:00:00+09:00") }), mp = m.page;
    const h = await mp.evaluate(async () => { const db = window.__db; db.absences = []; db.team_part = [{ kind: "abs", ref_id: null, player_id: "p1", date: "2026-11-04", mode: "late", at_time: "19:30:00" }, { kind: "event", ref_id: "e1", player_id: "p1", date: null, mode: "late", at_time: "10:00:00" }];
      db.event_votes = []; db.team_votes = [{ kind: "event", ref_id: "e1", player_id: "p1", going: true }];
      state.dirty = false; await loadAll(); return { li: attendLi(upcoming("2026-11-04", 3).find(u => u.date === "2026-11-04" && !u.open && !u.guest), playerOf("p2")), sh: (openAttWho("2026-11-04"), document.getElementById("sheet").textContent), who: voteWhoHtml("event", "e1") }; });
    assert.doesNotMatch(h.li, /최수혁|19:30|불참 1|수업/, "줄에는 이름 없음"); assert.match(h.sh, /최수혁\s*19:30 도착/, "참석 N 창에 이름 · 시각"); assert.doesNotMatch(h.sh, /수업/);
    assert.match(h.who, /최수혁<small>10:00 도착<\/small>/);
    clean(m); await m.ctx.close();
  },
  // 불참 명단은 부원도 봄(이름만), 사유는 attend만 — 서버 RPC team_absent · team_votes(사유 없음) + 본인 · attend 표
  async absnames(b) {
    const a = await openApp(b, "player"), p = a.page;
    const r = await p.evaluate(async () => { const db = window.__db, x = upcoming(iso(today()), 14).find(u => !u.open && !u.guest && u.i.slot !== "friendly");
      db.absences = []; db.team_absent = [{ player_id: "p1", date: x.date }];
      db.event_votes = []; db.team_votes = [{ kind: "event", ref_id: "e1", player_id: "p1", going: false }];
      state.dirty = false; await loadAll();
      return { li: attendLi(upcoming(iso(today()), 14).find(u => u.date === x.date && !u.open && !u.guest), playerOf("p2")), sh: (openAttWho(x.date), document.getElementById("sheet").textContent), who: voteWhoHtml("event", "e1"), v: evVotesOf("event", "e1").p1 }; });
    assert.match(r.li, /불참 1/); assert.doesNotMatch(r.li, /최수혁/, "줄에는 이름 없음(칩을 눌러야)"); assert.match(r.sh, /불참 1\s*최수혁/); assert.ok(!/수업|기타|null/.test(r.li + r.sh), r.sh);
    assert.match(r.who, /최수혁/); assert.deepStrictEqual(r.v, { going: false, reason: "", note: "", mode: "", at: "", days: null, ref: "e1" });
    clean(a); await a.ctx.close();
    const c = await openApp(b, "coach"), q = c.page;
    const h = await q.evaluate(async () => { const db = window.__db, x = upcoming(iso(today()), 14).find(u => !u.open && !u.guest && u.i.slot !== "friendly");
      db.absences = [{ id: "ab1", player_id: "p2", date: x.date, reason: "class", note: "" }];
      state.dirty = false; await loadAll();
      return attendLi(upcoming(iso(today()), 14).find(u => u.date === x.date && !u.open && !u.guest), playerOf("p1")); });
    assert.doesNotMatch(h, /홍길동/, "명단은 참석을 눌러야"); assert.match(h, /불참 1/);
    const sh = await q.evaluate(() => { const x = upcoming(iso(today()), 14).find(u => !u.open && !u.guest && u.i.slot !== "friendly"); openAttWho(x.date); return document.querySelector("#sheet").innerText; });
    assert.match(sh, /홍길동/); assert.match(sh, /수업/);
    clean(c); await c.ctx.close();
  },
  // 정규 훈련 직접 투표(2026-12-21 주부터): 기본 참 없음 · 홈 투표 줄 네 칸 · 참 = mode in 바로 저장 · 불참은 창 · 열림 = 전 주 마지막 훈련 끝(없으면 전 주 월요일) · 출석률 미응답 · 마감 뒤 참도 사유
  async tvote(b) {
    const a = await openApp(b, "member", { now: new Date("2026-12-18T23:00:00+09:00") }), p = a.page;
    await p.evaluate(async () => { if (!events().some(e => e.id === "e7")) { window.__db.events.push({ id: "e7", name: "겨울배", kind: "major", start_date: "2027-01-09", end_date: "2027-01-10", must_weeks: 3 }); } await loadAll(); });
    const op = await p.evaluate(() => [infoOn("2026-12-23").slot, tvOpenAt("2026-12-23").toISOString(), tvOpenAt("2026-12-30").toISOString().slice(0, 10), tvOpen("2026-12-23"), tvOpen("2026-12-30"), tvCur("p2", "2026-12-23"), tvCur("p2", "2026-12-09")]);
    assert.deepStrictEqual(op, ["team", "2026-12-13T15:00:00.000Z", "2026-12-23", true, false, "", "go"], "열림 · 미응답 · 예전은 참");
    // 알림용: 다음 3주의 훈련 날 · 열림 시각을 서버에 적음(tv_weeks_sync, 바뀌었을 때만)
    { const rs = await p.evaluate(() => (window.__rpcs || []).filter(x => x[0] === "tv_weeks_sync").map(x => x[1].rows));
      assert.ok(rs.length >= 1, "tv_weeks_sync 부름"); const w = rs.at(-1);
      assert.deepStrictEqual(w.map(x => x.wk), ["2026-12-21", "2026-12-28", "2027-01-04"]);
      assert.deepStrictEqual([w[0].dates, w[0].open, w[1].dates, w[2].dates], [["2026-12-23"], "2026-12-13T15:00:00.000Z", ["2026-12-30"], ["2027-01-06", "2027-01-08"]], JSON.stringify(w)); }
    await a.go("home"); await p.waitForTimeout(300);
    const row = await p.evaluate(() => [...document.querySelectorAll(".home-votes .mv-row")].map(x => x.innerText.replace(/\s+/g, " ")).filter(t => /정규 훈련/.test(t)));
    assert.strictEqual(row.length, 1, "열린 주만: " + row); assert.match(row[0], /12\/23/); assert.match(row[0], /참 늦참 조퇴 불참/);
    assert.ok(await p.$('.home-votes .mv-todo [data-type="team"][data-id="2026-12-23"]'), "미응답 줄");
    await p.click('[data-act="votequick"][data-type="team"][data-id="2026-12-23"][data-go="1"]'); await p.waitForTimeout(400);
    let w = (await a.writes("absences")).map(x => JSON.stringify(x)).join(); assert.match(w, /"mode":"in"/, w);
    assert.ok(await p.$('[data-type="team"][data-id="2026-12-23"][data-go="1"].on'), "참 눌림");
    assert.strictEqual(await p.evaluate(() => tvCur("p2", "2026-12-23")), "go");
    // 불참 → 창(사유 칸), 내면 mode out
    await p.click('[data-act="votequick"][data-type="team"][data-id="2026-12-23"][data-go="0"]'); await p.waitForTimeout(300);
    assert.match(await a.text("#sheet"), /정규 훈련 투표/); assert.ok(await p.$eval("#absForm .abs-rsn", e => !e.hidden), "사유 칸");
    await p.click('#absForm button[type="submit"]'); await p.waitForTimeout(400);
    assert.strictEqual(await p.evaluate(() => tvCur("p2", "2026-12-23")), "no");
    assert.deepStrictEqual(await a.writes("vote_late"), [], "마감 전은 사유 없음");
    clean(a); await a.ctx.close();
    // 마감 뒤(12/21): 참도 바로 저장 안 하고 사유 창 → vote_late in
    const c = await openApp(b, "member", { now: new Date("2026-12-21T10:00:00+09:00") }), q = c.page;
    await q.evaluate(async () => { if (!events().some(e => e.id === "e7")) window.__db.events.push({ id: "e7", name: "겨울배", kind: "major", start_date: "2027-01-09", end_date: "2027-01-10", must_weeks: 3 }); await loadAll(); });
    await c.go("home"); await q.waitForTimeout(300);
    await q.click('.home-votes [data-act="absopen"][data-date="2026-12-23"].vote-btn'); await q.waitForTimeout(300);
    assert.ok(await q.$("#abs-late"), "변경 사유 칸");
    await q.click('#absForm input[name="abs-m"][value="in"]'); await q.fill("#abs-late", "일정 바뀜"); await q.click('#absForm button[type="submit"]'); await q.waitForTimeout(400);
    const vl = await c.writes("vote_late"); assert.ok(vl.length && JSON.stringify(vl).includes('"what":"in"'), JSON.stringify(vl));
    clean(c); await c.ctx.close();
    // 출석률(12/31 관리자): 12/9 · 12/11 예전 방식 참, 12/23 · 12/30 은 투표 없으면 미응답
    const d = await openApp(b, "coach", { now: new Date("2026-12-31T10:00:00+09:00") }), r = d.page;
    const x = await r.evaluate(async () => { const db = window.__db; if (!events().some(e => e.id === "e7")) db.events.push({ id: "e7", name: "겨울배", kind: "major", start_date: "2027-01-09", end_date: "2027-01-10", must_weeks: 3 });
      db.absences = [{ id: "z1", player_id: "p2", date: "2026-12-23", mode: "out", reason: "class" }, { id: "z2", player_id: "p1", date: "2026-12-30", mode: "in", reason: "etc" }]; await loadAll();
      const rr = attRows("month", "team").rows; return ["p1", "p2"].map(id => { const y = rr.find(z => z.p.id === id); return [y.go, y.no, y.none]; }); });
    assert.deepStrictEqual(x, [[5, 0, 1], [4, 1, 1]], "미응답 셈(12월 예전 훈련 4번은 참)");
    // 기본 집계 시작 12/21(SNUVT 시범 도입): 그 전 훈련 · 투표는 출석률에 안 셈
    const y = await r.evaluate(() => { delete state.attFrom; const rr = attRows("month", "team"); return [rr.from, ["p1", "p2"].map(id => { const z = rr.rows.find(q => q.p.id === id); return [z.go, z.no, z.none]; })]; });
    assert.deepStrictEqual(y, ["2026-12-21", [[1, 0, 1], [0, 1, 1]]], "12/21부터 집계");
    await d.go("home"); await r.waitForTimeout(200);
    clean(d); await d.ctx.close();
  },
  // 정규 훈련 투표 사진(SHOTDIR 있을 때만): 홈 투표 줄 · 투표 창, 휴대폰 · 웹
  async tvshot(b) {
    const dir = process.env.SHOTDIR; if (!dir) return;
    for (const [w, tag] of [[390, "m"], [1200, "d"]]) {
      const a = await openApp(b, "member", { width: w, height: w === 390 ? 844 : 900, fonts: true, now: new Date("2026-12-18T23:00:00+09:00") }), p = a.page;
      await p.evaluate(async () => { window.__db.events.push({ id: "e7", name: "겨울배", kind: "major", start_date: "2027-01-09", end_date: "2027-01-10", must_weeks: 3 }); await loadAll(); });
      await a.go("home"); await p.waitForTimeout(400);
      const el = await p.$(".home-votes"); if (el) await el.screenshot({ path: `${dir}/tv-${tag}-home.png` });
      await p.click('[data-act="votequick"][data-type="team"][data-id="2026-12-23"][data-go="late"]'); await p.waitForTimeout(400);
      await p.screenshot({ path: `${dir}/tv-${tag}-sheet.png` });
      await a.ctx.close();
    }
  },
  // 마감 지난 미응답(2026-12-19): 정규 훈련 · 교류전 · 팀 행사 일정마다 '미응답 N' + 이름 → attend 홈 확인 사항 · [확인]하면 숨김(인원 바뀌면 다시) · 출석률 미응답 칸 강조
  // 2026-12-20 점검 고친 것: 2026 · 2027 나누기(12/21, 전력분석은 안 숨김) · 교류전 불참은 출석률 X · 늦게 생긴 정규 훈련 마감 · 마감 없는 교류전도 미응답 · 1 · 2월 2년차 전력분석
  async audit20(b) {
    let a = await openApp(b, "coach", { now: new Date("2027-01-05T10:00:00+09:00") }), p = a.page;
    const load = () => p.evaluate(async () => { const db = window.__db; db.absences = [{ id: "a1", player_id: "p2", date: "2026-12-15", mode: "out", reason: "class" }, { id: "a2", player_id: "p2", date: "2026-12-22", mode: "out", reason: "class" }];
      state.dirty = false; await loadAll(); return Object.keys(state.absences.p2 || {}).sort(); });
    assert.deepStrictEqual(await load(), ["2026-12-22"], "2027 = 12/21부터");
    await a.go("scout"); await p.waitForTimeout(400);
    assert.ok(await p.evaluate(() => sc().matches.some(m => m.id === "m1")), "전력분석(2026-10-30)은 안 숨김");
    await p.evaluate(() => lsSet(AR_KEY, true));
    assert.deepStrictEqual(await load(), ["2026-12-15"], "2026 = 12/20까지");
    assert.ok(await p.evaluate(() => autoAnalyst({ ny: 2 }) && autoAnalyst({ ny: 1 }) && !autoAnalyst({ ny: 3 })), "1 · 2월은 2년차도 전력분석");
    clean(a); await a.ctx.close();
    a = await openApp(b, "coach", { now: new Date("2026-12-23T10:00:00+09:00") }); p = a.page;
    const r = await p.evaluate(async () => { const db = window.__db; delete state.attFrom;
      db.friendlies.push({ id: "fy", team_id: "men", date: "2026-12-22", opponent: "연세대", format: "6", start_time: "14:00", end_time: "17:00" });
      db.event_votes = [{ kind: "friendly", ref_id: "fy", player_id: "p2", going: false, reason: "rest" }];
      db.practice_times = (db.practice_times || []).concat([{ key: "2026-12-25", start_time: "18:00", end_time: "21:00", created_at: "2026-12-23T09:00:00+09:00" }]);
      db.vote_nr_seen = []; await loadAll();
      const row = attRows("month", "match").rows.find(x => x.p.id === "p2");
      return { fno: row.fno, no: row.no, n: row.n, nr: nrAll().map(x => [x.key, x.pids]), due: voteDue("2026-12-25").toISOString(), due2: voteDue("2026-12-30").toISOString(), ana: autoAnalyst({ ny: 2 }) }; });
    assert.strictEqual(r.fno, 1); assert.strictEqual(r.no, 0, "교류전 불참은 출석률에 안 셈");
    assert.deepStrictEqual(r.nr.find(x => x[0] === "friendly:fy"), ["friendly:fy", ["p1"]], "마감 없는 교류전도 경기 시작 지나면 미응답");
    assert.strictEqual(r.due, "2026-12-24T00:00:00.000Z", "늦게 생긴 정규 훈련 = 만든 뒤 24시간");
    assert.strictEqual(r.due2, "2026-12-27T15:00:00.000Z", "평소는 전주 일요일 자정");
    assert.strictEqual(r.ana, false, "12월엔 2년차 전력분석 아님");
    clean(a); await a.ctx.close();
  },
  async noresp(b) {
    const a = await openApp(b, "coach", { now: new Date("2026-12-23T10:00:00+09:00") }), p = a.page;
    await p.evaluate(async () => { const db = window.__db; delete state.attFrom;
      db.absences = [{ id: "n1", player_id: "p1", date: "2026-12-23", mode: "in", reason: "etc" }];
      db.friendlies.push({ id: "fz", team_id: "men", date: "2026-12-22", opponent: "고려대", format: "6", start_time: "14:00", end_time: "17:00", vote_due: "2026-12-21T12:00:00+09:00" });
      if (!db.events.some(e => e.id === "e7")) db.events.push({ id: "e7", name: "겨울배", kind: "major", start_date: "2027-01-09", end_date: "2027-01-10", must_weeks: 3 });
      db.events.push({ id: "pz", name: "송년회", kind: "party", start_date: "2026-12-27", end_date: "2026-12-27", vote_due: "2026-12-22T23:59:00+09:00" }, { id: "pw", name: "신년회", kind: "party", start_date: "2027-01-03", end_date: "2027-01-03", vote_due: "2026-12-30T23:59:00+09:00" });
      db.event_votes = [{ kind: "friendly", ref_id: "fz", player_id: "p1", going: true }];
      db.vote_nr_seen = []; await loadAll(); });
    const l = await p.evaluate(() => nrNew().map(x => [x.key, x.pids]));
    assert.deepStrictEqual(l.find(x => x[0] === "abs:2026-12-23"), ["abs:2026-12-23", ["p2"]], JSON.stringify(l));
    assert.deepStrictEqual(l.find(x => x[0] === "friendly:fz"), ["friendly:fz", ["p2"]]);
    assert.ok(l.some(x => x[0] === "event:pz" && x[1].length === 2), "팀 행사 마감 지남");
    assert.ok(!l.some(x => x[0] === "event:pw"), "마감 전은 안 뜸");
    assert.ok(!l.some(x => x[0] === "abs:2026-12-30"), "다음 주는 마감 전");
    await a.go("home"); await p.waitForTimeout(300);
    if (process.env.SHOTDIR) { const el = await p.$(".late-box"); if (el) await el.screenshot({ path: `${process.env.SHOTDIR}/noresp-home.png` }); }
    assert.ok(await p.evaluate(() => { const h = document.querySelector(".late-box h3").getBoundingClientRect(), b = document.querySelector('.late-box [data-act="lateseen"]').getBoundingClientRect(); return b.height <= 28 && Math.abs((h.top + h.bottom - b.top - b.bottom) / 2) < 2; }), "확인 = 제목 줄에 맞춘 작은 알약");
    const h = await a.text(".late-box"); assert.match(h, /모두 확인/); assert.match(h, /미응답 1/); assert.match(h, /정규 훈련/); assert.doesNotMatch(h, /홍길동/, "이름은 칩을 눌러야"); assert.match(h, /송년회/);
    await p.click('.late-box [data-act="attwho"]'); await p.waitForTimeout(200);
    assert.match(await a.text("#sheet"), /미응답 1[\s\S]*홍길동/); await p.evaluate(() => closeSheet());
    await p.click('[data-act="lateseen"]'); await p.waitForTimeout(300);
    assert.strictEqual(await p.$(".late-box"), null, "확인하면 숨김");
    assert.ok(await p.evaluate(() => window.__w.some(w => w[0] === "vote_nr_seen" && w[1] === "upsert")), "확인은 DB(운영진 같이)");
    // 새 부원이 빠진 상태면(인원 바뀜) 다시 뜸
    await p.evaluate(async () => { window.__db.event_votes = []; state.dirty = false; await loadAll(); render(); });
    assert.match(await a.text(".late-box"), /고려대/);
    // 출석률: 미응답 칸 강조(불참 칸은 그대로)
    await a.go("report"); await p.waitForTimeout(300);
    const c = await p.$eval('.att-r[data-pid="p2"]', e => [...e.querySelectorAll(":scope > .num")].map(x => x.className + "|" + x.textContent));
    assert.ok(c.some(x => /hi/.test(x) && /\|[1-9]/.test(x)), JSON.stringify(c));
    clean(a); await a.ctx.close();
  },
  // 출석률 마감 후 · 당일 변경(vote_late): 빠지는 쪽만 셈(참으로 바꾼 건 X) · 당일 = 그날 바꿈 · 종류 탭 따라 · 정렬 · 빠진 날 줄에 '당일 HH:MM' · 확인 사항은 최근 2주만
  async attchg(b) {
    const a = await openApp(b, "coach", { width: 390, height: 844 }), p = a.page;
    const td = await p.evaluate(async () => { const db = window.__db, td = attSessions("2026-10-01", "2026-10-31").filter(s => s.k === "team").map(s => s.d);
      db.absences = [{ id: "x1", player_id: "p2", date: td[2], reason: "sick", mode: "out" }, { id: "x2", player_id: "p2", date: td[3], reason: "class", mode: "out" }];
      db.vote_late = [{ id: "v1", player_id: "p2", kind: "abs", date: td[2], what: "out", reason: "몸살", created_at: td[2] + "T16:20:00+09:00" },
        { id: "v2", player_id: "p2", kind: "abs", date: td[3], what: "out", reason: "시험", created_at: td[1] + "T12:00:00+09:00" },
        { id: "v3", player_id: "p1", kind: "abs", date: td[4], what: "in", reason: "갈 수 있음", created_at: td[4] + "T12:00:00+09:00" }];
      await loadAll(); return td; });
    await a.go("report"); await p.click('[data-act="attper"][data-k="last"]'); await p.waitForTimeout(200);
    const g = await p.evaluate(() => ["all", "team", "match"].map(k => attRows("last", k).rows.map(r => [r.p.id, r.chg, r.day])));
    assert.deepStrictEqual(g[0].find(x => x[0] === "p2"), ["p2", 2, 1], "마감 후 2 · 당일 1");
    assert.deepStrictEqual(g[0].find(x => x[0] === "p1"), ["p1", 0, 0], "참으로 바꾼 건 안 셈");
    assert.deepStrictEqual(g[2].find(x => x[0] === "p2"), ["p2", 0, 0], "교류전·대회 탭엔 없음");
    // 당일 순 정렬 → 홍길동 맨 위, 다시 누르면 반대
    await p.click('[data-act="attsort"][data-k="day"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.$eval(".att-r", e => e.dataset.pid), "p2", "당일 많은 순");
    assert.match(await a.text(".att-h"), /당일↓/);
    await p.click('[data-act="attsort"][data-k="day"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.$eval(".att-r", e => e.dataset.pid), "p1", "다시 누르면 적은 순");
    await p.click('[data-act="attrow"][data-pid="p2"]'); await p.waitForTimeout(200);
    const m = await a.text(".att-miss"); assert.ok(/당일 16:20/.test(m) && /몸살/.test(m) && /마감 후/.test(m) && /시험/.test(m), m);
    // 홈 확인 사항: 2주 지난 건 안 뜸(출석률용으로 받기만)
    await p.evaluate(async () => { window.__db.vote_late.push({ id: "v4", player_id: "p2", kind: "abs", date: "2026-10-30", what: "out", reason: "x", created_at: "2026-10-30T09:00:00+09:00" }); await loadAll(); });
    const h = await p.evaluate(() => [lateNew().map(x => x.id).sort(), state.late.filter(x => x.date >= "2026-10-18").map(x => x.id).sort(), state.late.length]);
    assert.deepStrictEqual(h[0], h[1], "확인 사항은 최근 2주만"); assert.ok(h[0].includes("v4") && h[0].length < 4 && h[2] === 4, JSON.stringify(h));
    clean(a); await a.ctx.close();
  },
  // 출석률 화면 사진(SHOTDIR 있을 때만): 부원 10명 · 10월 불참 · 늦참 · 마감 후 변경 · 당일 변경
  async attshot(b) {
    const dir = process.env.SHOTDIR; if (!dir) return;
    for (const [w, tag] of [[390, "m"], [1200, "d"]]) {
      const a = await openApp(b, "coach", { width: w, height: w === 390 ? 844 : 900, fonts: true }), p = a.page;
      if (process.env.DARK) await p.emulateMedia({ colorScheme: "dark" });
      await p.evaluate(async () => { const db = window.__db, NM = ["김도현", "곽성현", "손수호", "이석훈", "박준서", "권병석", "기태원", "김세훈", "박혁찬", "이민재"];
        NM.forEach((n, i) => db.players.push({ id: "q" + i, name: n, pos: ["OH", "MB", "OP", "S", "L"][i % 5], sort: 10 + i, adjust: {} }));
        db.events.push({ id: "e9", name: "가을배", kind: "minor", start_date: "2026-10-18", end_date: "2026-10-18" });
        const td = attSessions("2026-10-01", "2026-10-31").filter(s => s.k === "team").map(s => s.d), ab = [], vl = [];
        const RS = ["class", "sick", "personal"];
        NM.forEach((n, i) => { for (let j = 0; j < i % 4 + (i === 7 ? 3 : 0); j++) { const d = td[(i * 3 + j * 2) % td.length]; ab.push({ id: `a${i}${j}`, player_id: "q" + i, date: d, reason: RS[j % 3], note: "", mode: "out" });
            if ((i + j) % 3 === 0) vl.push({ id: `l${i}${j}`, player_id: "q" + i, kind: "abs", date: d, what: "out", reason: "개인 사정", created_at: (j % 2 ? d : td[0]) + "T15:00:00+09:00" }); }
          if (i % 3 === 1) { const d = td[(i + 5) % td.length]; ab.push({ id: `p${i}`, player_id: "q" + i, date: d, reason: "class", note: "", mode: "late", at_time: "19:30" }); } });
        vl.push({ id: "lx", player_id: "q7", kind: "abs", date: td[9], what: "out", reason: "몸살", created_at: td[9] + "T16:20:00+09:00" });
        db.absences = ab; db.vote_late = vl;
        db.event_votes = [{ kind: "event", ref_id: "e9", player_id: "p1", going: true }, ...NM.map((n, i) => ({ kind: "event", ref_id: "e9", player_id: "q" + i, going: i % 4 !== 2, reason: i % 4 === 2 ? "personal" : null })).filter((x, i) => i !== 5)];
        await loadAll(); });
      await a.go("report"); await p.waitForTimeout(300);
      await p.click('[data-act="attper"][data-k="last"]'); await p.waitForTimeout(300);
      await p.screenshot({ path: `${dir}/${process.env.TAG || "att"}-${tag}.png`, fullPage: true });
      const r = await p.$('[data-act="attrow"][data-pid="q7"]'); if (r) { await r.click(); await p.waitForTimeout(300); await p.screenshot({ path: `${dir}/${process.env.TAG || "att"}-${tag}-open.png`, fullPage: true }); }
      await a.ctx.close();
    }
  },
  // 출석률(관리 → 리포트): 정규 훈련 = 불참 안 냈으면 참 · 대회 · 교류전 = 투표(사유 있어도 불참, 미응답도 전체) · 이번 달 / 지난달 / 시즌 · 누르면 빠진 날 · attend 권한만
  async attrate(b) {
    const a = await openApp(b, "coach", { width: 390, height: 844 }), p = a.page;
    await p.evaluate(async () => { const db = window.__db;
      db.events.push({ id: "e9", name: "가을배", kind: "minor", start_date: "2026-10-18", end_date: "2026-10-18" });
      const td = attSessions("2026-10-01", "2026-10-31").filter(s => s.k === "team").map(s => s.d);
      db.absences = [{ id: "ab1", player_id: "p2", date: td[0], reason: "class", note: "" }, { id: "ab2", player_id: "p2", date: td[1], reason: "sick", note: "" }];
      db.event_votes = [{ kind: "event", ref_id: "e9", player_id: "p1", going: true }, { kind: "event", ref_id: "e9", player_id: "p2", going: false, reason: "personal", note: "가족 행사" }];
      await loadAll(); });
    await a.go("report"); await p.waitForTimeout(300);
    assert.ok(await p.$(".att"), "출석률 칸");
    await p.click('[data-act="attper"][data-k="last"]'); await p.waitForTimeout(200);
    const r = await p.evaluate(() => attRows("last"));
    const p1 = r.rows.find(x => x.p.id === "p1"), p2 = r.rows.find(x => x.p.id === "p2"), nTeam = r.ss.filter(s => s.k === "team").length;
    assert.ok(nTeam > 5, "10월 정규 훈련 " + nTeam);
    assert.deepStrictEqual([p1.go, p1.no, p1.none, p1.pct], [nTeam + 1, 0, 0, 100], "최수혁 전부 참");
    assert.deepStrictEqual([p2.go, p2.no, p2.none], [nTeam - 2, 3, 0], "홍길동 불참 3(사유 상관없이)");
    assert.strictEqual(r.rows[0].p.id, "p1", "높은 순");
    const t = await a.text(".att"); assert.ok(/전체/.test(t) && /훈련/.test(t) && /교류전·대회/.test(t) && /100%/.test(t), t);
    assert.match(await p.$eval('[data-act="attrow"][data-pid="p2"]', e => e.textContent), new RegExp(`${nTeam - 2}/${nTeam + 1}`));
    // 종류 나눠 보기: 훈련만 = 정규 훈련 불참 2, 교류전 · 대회만 = 대회 불참 1
    const kinds = await p.evaluate(() => ["team", "match"].map(k => { const x = attRows("last", k).rows.find(y => y.p.id === "p2"); return [x.no, x.n]; }));
    assert.deepStrictEqual(kinds.map(x => x[0]), [2, 1], "종류별 불참");
    assert.strictEqual(kinds[0][1] + kinds[1][1], nTeam + 1, "종류 합 = 전체");
    await p.click('[data-act="attkind"][data-k="match"]'); await p.waitForTimeout(200);
    assert.match(await p.$eval('[data-act="attrow"][data-pid="p2"]', e => e.textContent), /홍길동0\/1[^]*0%1/);
    await p.click('[data-act="attkind"][data-k="all"]'); await p.waitForTimeout(200);
    await p.click('[data-act="attrow"][data-pid="p2"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.$$eval(".att-miss > div", l => l.length), 3, "빠진 날 3줄");
    assert.ok(/가을배/.test(await a.text(".att-miss")) && /수업/.test(await a.text(".att-miss")), "빠진 날 이름 · 사유");
    assert.match(await a.text(".att-miss"), /기타 · 가족 행사/, "예전 개인 사정 = 기타 · 적은 설명");
    if (process.env.SHOTDIR) await p.screenshot({ path: path.join(process.env.SHOTDIR, "attrate.png"), fullPage: true });
    // 자율 훈련은 따로: 전체 · 정규 훈련에 안 들어감 · 참여 횟수 / 열린 횟수 · 안 간 날은 빠진 날 아님
    await p.evaluate(async () => { const db = window.__db; db.open_sessions = [{ id: "o8", date: "2026-10-06", start_time: "19:00", end_time: "21:00" }, { id: "o9", date: "2026-10-13", start_time: "19:00", end_time: "21:00" }];
      db.open_votes = [{ session_id: "o8", player_id: "p2", going: true }, { session_id: "o9", player_id: "p2", going: false }]; await loadAll(); });
    { const o = await p.evaluate(() => { const x = attRows("last", "open").rows.find(y => y.p.id === "p2"), al = attRows("last").rows.find(y => y.p.id === "p2"); return [x.go, x.n, x.pct, x.miss.length, al.n]; });
      assert.deepStrictEqual(o, [1, 2, 50, 0, nTeam + 1], "자율 훈련 1/2 · 전체엔 안 셈"); }
    await p.click('[data-act="attkind"][data-k="open"]'); await p.waitForTimeout(200);
    assert.match(await p.$eval('[data-act="attrow"][data-pid="p2"]', e => e.textContent), /홍길동1\/2/);
    assert.match(await a.text(".att-kinds"), /자율 훈련 25%/);
    await p.click('[data-act="attkind"][data-k="all"]'); await p.waitForTimeout(200);
    // 미응답: 투표 안 하면 전체에 들어감
    await p.evaluate(async () => { window.__db.event_votes = [{ kind: "event", ref_id: "e9", player_id: "p1", going: true }]; await loadAll(); });
    const q = await p.evaluate(() => attRows("last").rows.find(x => x.p.id === "p2"));
    assert.deepStrictEqual([q.no, q.none], [2, 1], "미응답 1");
    // 대회 투표 대상 지정: 대상 아닌 사람은 그 대회가 출석률에서 빠짐 · 내 투표 칸도 없음
    await p.evaluate(async () => { window.__db.events.find(e => e.id === "e9").vote_to = ["p1"]; await loadAll(); });
    { const z = await p.evaluate(() => { const r = attRows("last"); return [r.rows.find(x => x.p.id === "p2"), r.rows.find(x => x.p.id === "p1")].map(x => [x.n, x.none]); });
      assert.deepStrictEqual(z, [[nTeam, 0], [nTeam + 1, 0]], "대상 아닌 홍길동은 대회 빠짐"); }
    await p.evaluate(() => { state.dirty = false; openEditForm("event", "e9"); }); await p.waitForTimeout(200);
    assert.ok(await p.$('#eventForm input[name="fr-to"][value="pick"]:checked'), "수정 창에 지정");
    await p.click('#eventForm button[type="submit"]'); await p.waitForTimeout(300);
    assert.deepStrictEqual((await a.writes("events")).at(-1)[2].vote_to, ["p1"]);
    await p.evaluate(async () => { window.__db.events.find(e => e.id === "e9").vote_to = null; state.dirty = false; await loadAll(); });
    // 권한: 훈련 담당(attend) = 출석률만, 피지컬 담당 = 출석률 없음
    await p.evaluate(() => { state.viewAs = "ops"; render(); }); await a.go("report");
    assert.ok(await p.$(".att") && !(await p.$('[data-act="xlsx"]')), "훈련 담당: 출석률만");
    await p.evaluate(() => { state.viewAs = "trainer"; render(); }); await a.go("report");
    assert.ok(!(await p.$(".att")) && !(await p.$('[data-act="xlsx"]')), "피지컬 담당: 리포트 없음");
    clean(a); await a.ctx.close();
    const m = await openApp(b, "player"); await m.go("report");
    assert.ok(!(await m.page.$(".att")) && /관리자 전용/.test(await m.text("main")), "부원은 못 봄");
    clean(m); await m.ctx.close();
  },
  async report(b) {
    const a = await openApp(b, "coach", { width: 1280, height: 900 }), p = a.page;
    await p.evaluate(() => { const db = window.__db, E = (i, o) => ({ id: "e" + i, match_id: "m1", set_no: 1, created_at: `2026-10-30T10:${String(i).padStart(2, "0")}:00Z`, ...o });
      let i = 0; const add = o => db.scout_events.push(E(i++, o));
      for (let k = 0; k < 6; k++) add({ side: "opp", opp_no: 12, skill: "attack", action: k < 4 ? "kill" : "aerr", grade: k < 4 ? "#" : "=", kind: "lo", x: 20 + k * 5, y: 60, zone: 5, opp_rot: 2, serve: "us", point: k < 4 ? "opp" : "us" });
      for (let k = 0; k < 5; k++) add({ side: "opp", opp_no: 11, skill: "serve", action: k === 0 ? "ace" : "s2", grade: k === 0 ? "#" : "!", kind: "jump", x: 50, y: 80, opp_rot: 3, serve: "opp", point: k === 0 ? "opp" : null });
      for (let k = 0; k < 4; k++) add({ side: "opp", opp_no: 13, skill: "receive", action: k < 3 ? "r1" : "r3", grade: "!", opp_rot: 2, serve: "us" });
      for (let k = 0; k < 4; k++) add({ side: "opp", opp_no: 14, skill: "receive", action: "r3", grade: "#", opp_rot: 2, serve: "us" });
      for (let k = 0; k < 4; k++) add({ side: "opp", opp_no: 11, skill: "receive", action: "rerr", grade: "=", opp_rot: 2, serve: "us", point: "us" }); // 세터(S)는 리시브가 나빠도 서브 타깃에서 빠짐
      for (let k = 0; k < 6; k++) db.scout_points.push({ id: "p" + k, match_id: "m1", set_no: 1, rot: 1, opp_rot: 1 + (k % 6), serve: k % 2 ? "us" : "opp", won: k % 3 === 0 }); });
    await a.go("scout"); await p.waitForTimeout(300);
    await p.click('[data-act="scltab"][data-k="report"]'); await p.waitForTimeout(400);
    assert.match(await a.text("main"), /리포트 없음/);
    await p.click('[data-act="rpnew"]'); await p.waitForTimeout(150);
    await p.selectOption("#rpn-opp", "B대"); await p.waitForTimeout(100);
    assert.match(await a.text("#rpn-n"), /B대 경기 1개/, "기간 안 경기 수");
    await p.click('#rpNewForm button[type="submit"]'); await p.waitForTimeout(500);
    const w = (await a.writes("scout_reports")).map(x => x[2])[0]; assert.ok(w && w.opponent === "B대" && w.kinds.includes("match"), "리포트 저장 " + JSON.stringify(w));
    const t = await a.text("main");
    for (const k of ["1. 팀 전반 요약", "2. 선수 스탯 요약", "3. 서브", "4. 공격", "5. 수비", "6. 우리 로테이션 플랜", "7. 교체", "8. 경기 중 체크리스트", "9. 목표 달성치", "10. 최종 요약"]) assert.ok(t.includes(k), "섹션 " + k);
    assert.match(t, /세터\s*#11/, "세터 = 라인업 S"); assert.match(t, /서브로 시작|캐치로 시작/);
    assert.match(await a.text(".rp-cards"), /#11[\s\S]*5개 · 에이스 1/, "서브 카드");
    assert.ok(await p.$(".rp-rot .rv-court.mini"), "로테 그림");
    assert.match(await a.text(".rp-sec:nth-of-type(6)"), /1순위[\s\S]*13/, "서브 타깃 1순위 = 리시브 가장 낮은 13번");
    assert.ok(!/(순위|피할 선수)\s*11\b/.test(await a.text(".rp-sec:nth-of-type(6) table")), "세터 11번은 서브 타깃 표에 없음");
    // 글 칸 저장
    await p.fill('textarea[data-rk="style"]', "빠른 토스"); await p.waitForTimeout(1100);
    assert.strictEqual(await p.evaluate(() => sc().rp.list[0].body.style), "빠른 토스", "글 칸 저장");
    // PPT: 표지 · 팀 개요 · 스탯 요약 · 선수(공격 · 서브 + 경기별 지도) · 로테이션 2장 · 경기 전 공유
    await p.fill('textarea[data-rk="atk.12"]', "스트레이트가 열리면 그쪽으로\n각은 안 냄"); await p.fill('input[data-rk="pn.12"]', "김공격"); await p.fill('textarea[data-rk="pnote.17"]', "블록 커버 잘함"); await p.waitForTimeout(1100);
    assert.ok(await p.$('[data-act="rpppt"]'), "PPT 만들기 버튼");
    const b64 = await p.evaluate(async () => { const pr = await rpPptx(sc().rp.list[0]); return pr.write({ outputType: "base64" }); });
    fs.writeFileSync("/tmp/snuvt-report.pptx", Buffer.from(b64, "base64"));
    const info = JSON.parse(require("child_process").execFileSync("python3", ["-c", `
import json; from pptx import Presentation
p = Presentation("/tmp/snuvt-report.pptx"); out = []
for s in p.slides:
  out.append({"t": " / ".join(sh.text_frame.text for sh in s.shapes if sh.has_text_frame), "img": sum(1 for sh in s.shapes if sh.shape_type == 13), "tbl": sum(1 for sh in s.shapes if sh.has_table)})
print(json.dumps(out, ensure_ascii=False))`]).toString());
    const all = info.map(x => x.t).join("\n");
    assert.ok(info.length >= 8, "슬라이드 " + info.length);
    assert.match(info[0].t, /B대/); assert.match(info[1].t, /세터는 11번/); assert.strictEqual(info[2].tbl, 1, "스탯 요약 표");
    const atk = info.find(x => /12번 김공격 · OH/.test(x.t) && /공격 습관/.test(x.t)); assert.ok(atk && /스트레이트가 열리면/.test(atk.t) && atk.img >= 1, "12번 공격 장 + 지도 " + JSON.stringify(atk));
    assert.ok(info.some(x => /11번/.test(x.t) && /서브 5회, 에이스 1/.test(x.t) && x.img >= 1), "11번 서브 장 + 지도");
    assert.ok(info.some(x => /리시브와 커버 특징/.test(x.t) && /17번/.test(x.t) && /블록 커버 잘함/.test(x.t)), "리베로 장 (글만 있어도)");
    assert.ok(!info.some(x => /13번 · MB/.test(x.t) && /관찰한 내용/.test(x.t)), "리시브만 몇 번 한 선수는 장 없음");
    assert.strictEqual(info.filter(x => /로테이션별 강약/.test(x.t)).length, 2, "로테이션 2장"); assert.ok(info.filter(x => /로테이션별 강약/.test(x.t)).every(x => x.img === 3));
    assert.match(info[info.length - 1].t, /실전 대응 포인트[\s\S]*서브 1순위는 13번/, "경기 전 공유");
    // 경기 빼기 → 숫자 칸 비움
    await p.click('input[data-rf="excl"]'); await p.waitForTimeout(300);
    assert.deepStrictEqual(await p.evaluate(() => sc().rp.list[0].excl), ["m1"]);
    assert.ok(!(await a.text("main")).includes("2. 선수 스탯 요약"), "뺀 경기만 있으면 분석 없음");
    if (process.env.SHOT) { await p.click('input[data-rf="excl"]'); await p.waitForTimeout(300); await p.screenshot({ path: process.env.SHOT, fullPage: true }); }
    clean(a); await a.ctx.close();
  },
  // Match Setup: 일정에서 고르면 종류 · 이름 · 상대 · 날짜 · 인원이 채워짐
  async scsched(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("scout"); await p.evaluate(() => openScoutForm()); await p.waitForTimeout(150);
    const opts = await p.$$eval("#scf-sched option", x => x.map(e => e.textContent.trim()));
    assert.ok(opts[0] === "직접 입력" && opts.some(t => /9인제 OO배/.test(t)) && opts.some(t => /교류전/.test(t)), "일정 목록 " + opts.join("|"));
    const fr = await p.$eval("#scf-sched", s => [...s.options].find(o => o.dataset.k === "friendly").value);
    await p.selectOption("#scf-sched", fr); await p.waitForTimeout(100);
    const v = await p.evaluate(() => ["scf-kind", "scf-title", "scf-opp", "scf-date"].map(id => document.getElementById(id).value));
    assert.strictEqual(v[0], "friendly"); assert.strictEqual(v[1], "연세대 교류전"); assert.strictEqual(v[2], "연세대", "상대 = 팀 이름만");
    assert.ok(opts.some(t => /^11\/8 연세대 교류전$/.test(t)) && !opts.some(t => /교류전 교류전|와 교류전/.test(t)), "교류전 두 번 안 붙음 " + opts.join("|")); assert.strictEqual(v[3], "2026-11-08");
    const ev = await p.$eval("#scf-sched", s => [...s.options].find(o => /9인제 OO배/.test(o.textContent)).value);
    await p.selectOption("#scf-sched", ev); await p.waitForTimeout(100);
    assert.deepStrictEqual(await p.evaluate(() => ["scf-kind", "scf-title", "scf-date", "scf-div"].map(id => document.getElementById(id).value)), ["match", "9인제 OO배", "2026-11-07", "6"]);
    clean(a); await a.ctx.close();
  },
  // 영상 분석: 공격 범실 Out → 아웃된 자리(코트 밖) 찍기 → 분석 지도에 빨간 점 · 고치기에서도
  async atkout(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(300);
    await p.click('.ct-court .ct-p.us[data-v="2"]'); await p.click('[data-act="ctcat"][data-v="attack"]'); await p.click('[data-act="ctact"][data-a="aerr"]'); await p.waitForTimeout(100);
    await p.click('[data-act="ctdet"][data-v="Out"]'); await p.waitForTimeout(150);
    assert.match(await a.text("#sheet"), /아웃된 자리/);
    const box = await (await p.$("#ctCourtTap")).boundingBox();
    await p.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.04); await p.waitForTimeout(200); // 뒤쪽 바깥
    const e = await p.evaluate(() => sc().events.m1.find(x => x.action === "aerr"));
    assert.ok(e.detail === "Out" && e.y > 100 && e.zone == null, "코트 밖 " + JSON.stringify([e.detail, e.x, e.y, e.zone]));
    assert.match(await p.evaluate(() => ctLabel(sc().events.m1.find(x => x.action === "aerr"))), /코트 밖/);
    // Into Net 은 자리 없이 바로
    await p.click('.ct-court .ct-p.us[data-v="2"]'); await p.click('[data-act="ctcat"][data-v="attack"]'); await p.click('[data-act="ctact"][data-a="aerr"]'); await p.waitForTimeout(100);
    await p.click('[data-act="ctdet"][data-v="Into Net"]'); await p.waitForTimeout(150);
    assert.ok(await p.evaluate(() => document.getElementById("sheet").hidden), "Into Net 은 바로 저장");
    // 분석 지도: 빨간 점 · 아웃 1
    await p.evaluate(() => ctFlush()); await p.waitForTimeout(200);
    await p.click('[data-act="sctab"][data-k="stats"]'); await p.waitForTimeout(200);
    assert.ok(await p.$(".ct-spot-team .lv-dot.gR"), "아웃 빨간 점"); assert.match(await a.text(".ct-spots"), /아웃 1/);
    clean(a); await a.ctx.close();
  },
  // 전력분석 경기 영상: 코트 탭에선 위에 고정, 분석 탭은 같이 올라감 · 고정 풀기 · 접기(소리 그대로)
  async dock(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("scout"); await p.evaluate(() => { sc().matches.find(m => m.id === "m1").yt = "https://youtu.be/dQw4w9WgXcQ"; });
    await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(400);
    const cls = () => p.$eval("#dock", e => (e.hidden ? "hidden " : "") + e.className);
    assert.match(await cls(), /pin/, "코트 탭 고정");
    assert.strictEqual(await p.$eval("#dock", e => getComputedStyle(e).position), "sticky");
    await p.click('[data-act="dockpin"]'); await p.waitForTimeout(100);
    assert.doesNotMatch(await cls(), /pin/); assert.strictEqual(await p.$eval("#dock", e => getComputedStyle(e).position), "relative", "고정 풀면 같이 올라감");
    await p.click('[data-act="dockmini"]'); await p.waitForTimeout(100);
    assert.match(await cls(), /mini/); assert.strictEqual(await p.$eval("#dock .vid-frame", e => e.getBoundingClientRect().height), 0, "접으면 영상 칸 0");
    assert.ok(await p.$("#dock .vid-frame iframe, #dock #scYt"), "플레이어는 그대로");
    // 접은 채로 분석 탭 · 코트 탭이 눌려야 함
    await p.click('[data-act="sctab"][data-k="stats"]', { timeout: 3000 }); await p.waitForTimeout(150);
    assert.strictEqual(await p.evaluate(() => sc().tab), "stats", "접은 채로 분석 탭");
    await p.click('[data-act="sctab"][data-k="court"]', { timeout: 3000 }); await p.waitForTimeout(150);
    await p.click('[data-act="dockmini"]'); await p.evaluate(() => { sc().dockPin = null; sc().tab = "stats"; state.dirty = false; render(); }); await p.waitForTimeout(100);
    assert.doesNotMatch(await cls(), /pin/, "분석 탭은 기본 고정 안 함");
    await p.click('[data-act="sctab"][data-k="court"]', { timeout: 3000 }); await p.waitForTimeout(100); // 펼친 채 고정 아닐 때도 탭이 안 가려짐
    clean(a); await a.ctx.close();
  },
  // 남녀부 바꾸기는 총관리자만 / 대회 엔트리 · Edit Lineup 에서 명단에 선수 바로 추가 (쓰던 칸은 그대로)
  async qpadd(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await p.evaluate(() => openSettings()); await p.waitForTimeout(200);
    assert.strictEqual(await p.$('input[name="teamsw"]'), null, "관리자 · 주장은 남녀부 못 바꿈");
    await p.evaluate(() => { closeSettings(); state.superAdmin = true; openSettings(); }); await p.waitForTimeout(200);
    assert.ok(await p.$('input[name="teamsw"]'), "총관리자는 남녀부 바꾸기");
    await p.evaluate(() => { closeSettings(); state.superAdmin = false; });
    await a.go("cup"); await p.click('[data-act="cupopen"][data-k="event:e1"]'); await p.waitForTimeout(200);
    await p.click('[data-act="cupedit"]'); await p.waitForTimeout(150);
    const first = await p.$eval('#cupEntryForm input[name="en"]', e => e.value);
    await p.check(`#cupEntryForm input[name="en"][value="${first}"]`);
    await p.click('#cupEntryForm [data-act="qpadd"]'); await p.waitForTimeout(150);
    await p.fill("#qp-name", "김여부"); await p.fill("#qp-num", "17"); await p.selectOption("#qp-pos", "S");
    await p.click("#qpForm button[type=submit]"); await p.waitForTimeout(300);
    const ins = (await a.writes("players")).find(x => x[1] === "insert");
    assert.ok(ins && ins[2].name === "김여부" && ins[2].number === 17 && ins[2].pos === "S", "players 에 넣음 " + JSON.stringify(ins));
    assert.match(await a.text("#cupEntryForm"), /김여부/);
    assert.ok(await p.$eval(`#cupEntryForm input[name="en"][value="${first}"]`, e => e.checked), "쓰던 체크 그대로");
    assert.ok(await p.evaluate(() => { const id = sortedPlayers().find(x => x.name === "김여부").id; return document.querySelector(`#cupEntryForm input[name="en"][value="${id}"]`).checked; }), "새 선수는 엔트리에 체크");
    clean(a); await a.ctx.close();
    const c = await openApp(b, "player"), q = c.page;
    await q.evaluate(() => openSettings()); await q.waitForTimeout(200);
    assert.strictEqual(await q.$('input[name="teamsw"]'), null, "부원은 남녀부 못 바꿈");
    clean(c); await c.ctx.close();
  },
  // 실시간 감독 요약: 두 팀 비교표(사이드아웃 · 브레이크 · 공격 효율 · 서브 · 리시브 · 범실) → 벤치 메모 → 선수 칸 → 자세한 기록
  async lvcoach(b) {
    const a = await openApp(b, "coach", { width: Number(process.env.W || 390) }), p = a.page;
    await p.evaluate(() => lvForm("event:e1")).catch(() => {}); await p.waitForTimeout(300);
    await p.evaluate(() => { document.getElementById("lv-opp").value = "B대"; }); await p.click("#lvForm button[type=submit]"); await p.waitForTimeout(300);
    await a.go("cup"); await p.waitForTimeout(200);
    await p.evaluate(() => { state.cup = state.cup || {}; state.cup.key = "event:e1"; state.live.open = (lv().games["event:e1"] || [])[0]?.id; render(); }); await p.waitForTimeout(400);
    await p.evaluate(() => {
      const L = lv(), g = lvGame(); let k = 7; const R = () => (k = (k * 9301 + 49297) % 233280) / 233280;
      const ids = sortedPlayers().map(x => x.id), opp = [1, 3, 7, 9, 12, 15];
      for (let i = 0; i < 34; i++) {
        const s = lvState(g, L.rallies[g.id] || [], 1); if (lvEnd(s, 1)) break;
        const sv = s.serve, rc = sv === "us" ? "opp" : "us", who = sd => { L.side = sd; L.pick = sd === "us" ? ids[Math.floor(R() * ids.length)] : String(opp[Math.floor(R() * 6)]); };
        who(sv); const x = R(); if (x < .1) { lvSave("srv:err"); continue; } if (x < .17) { lvSave("srv:ace"); continue; } lvSave("srv:s2");
        who(rc); lvSave("rcv:" + ["3", "2", "2", "1", "1", "0"][Math.floor(R() * 6)]); { const l = L.rallies[g.id]; if (l[l.length - 1].point) continue; }
        let atkSide = rc;
        for (let t = 0; t < 4; t++) { who(atkSide); L.atype = ["lo", "a", "ro", "pipe", "b"][Math.floor(R() * 5)]; const y = R();
          if (y < .4) { lvSave("atk:kill", { x: Math.round(R() * 100), y: Math.round(R() * 100), zone: 1 + Math.floor(R() * 6) }); break; }
          if (y < .55) { lvSave("atk:err", { miss: "atk" }); break; } if (y < .62) { lvSave("atk:blk"); break; }
          lvSave("atk:in"); atkSide = atkSide === "us" ? "opp" : "us"; who(atkSide); lvSave("dig:2"); }
      }
      state.dirty = false; render();
    });
    await p.waitForTimeout(300);
    if (process.env.SHOT) await (await p.$(".lv-cmp")).evaluate(el => el.closest("section")).then(async () => { const h = await p.$(".lv-cmp"); const sec = await h.evaluateHandle(el => el.closest("section")); await sec.asElement().screenshot({ path: process.env.SHOT }); });
    const txt = await a.text(".lv-page");
    for (const w of ["사이드아웃", "브레이크", "공격 효율", "리시브", "범실"]) assert.ok(txt.includes(w), w);
    clean(a); await a.ctx.close();
  },
  // 대회 메뉴 = 경기(대회 · 교류전 · 교내 대회 한 목록, 다가오는 → 지난) · 정산. 교내 대회 카드 → 교내 대회 화면(위 탭은 경기), ‹ 목록
  async campustab(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("cup"); await p.waitForTimeout(200);
    assert.deepStrictEqual(await p.$$eval("#tabs .seg-tab", x => x.map(e => e.textContent.trim())), ["경기", "정산"]);
    await p.evaluate(() => { state.cups = [{ id: "c1", name: "2026 종합체육대회", kind: "gen", start: "2026-11-26", end: "2026-11-29", teams: [{ id: "t1", name: "종보상점" }, { id: "t2", name: "서울대 배구부" }], matches: [], photos: [], avail: {}, picks: {} }]; state.dirty = false; render(); }); await p.waitForTimeout(200);
    const names = await p.$$eval("main .cup-card b", x => x.map(e => e.textContent.trim()));
    assert.deepStrictEqual(names.map(n => n.split(" ")[0]), ["9인제", "연세대와", "서울대배", "2026"], "날짜순: 11/7 대회 · 11/8 교류전 · 11/21 대회 · 11/26 교내 대회 " + names);
    await p.click('[data-act="cupadd"]'); await p.waitForTimeout(100);
    assert.deepStrictEqual(await p.$$eval("#sheet .role-opt", x => x.map(e => e.textContent.trim())), ["대회", "교류전", "교내 대회"]);
    await p.evaluate(() => closeSheet());
    await p.click('[data-act="cmpgo"][data-id="c1"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => state.view), "campus");
    assert.strictEqual(await a.text("#tabs .seg-tab.on"), "경기", "위 탭은 경기");
    assert.match(await a.text("main"), /2026 종합체육대회/);
    await p.click('main [data-act="view"][data-v="cup"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => state.view), "cup", "‹ 목록");
    clean(a); await a.ctx.close();
  },
  // 시즌 화면: 팀 카드(효율 .300 · 리시브 0~3 · 서브 0~4 · 세트당) · 예전 선수 × 경기 표 · 로테 · 공격 종류 · 패스 (번호로 넣은 서울대 경기 포함)
  // 분석 대상 팀 · 빠진 기록 감지: 대충 본 팀 기록은 팀별 · 시즌 · 리포트 통계에서 뺌
  async scfocus(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("scout"); await p.waitForTimeout(200);
    await p.evaluate(() => { const S = sc(), ev = [];
      S.matches.push({ id: "mx", title: "KUSF FINAL", date: "2026-10-31", team: "경희대", opponent: "경북대", division: "6", kind: "match", lineup: {} });
      for (let r = 1; r <= 20; r++) { const t = "2026-10-31T10:" + String(r).padStart(2, "0") + ":0";
        ev.push({ id: "s" + r, match_id: "mx", set_no: 1, rally: r, side: "us", opp_no: 1, skill: "serve", action: "s2", grade: "+", created_at: t + "0Z" });
        const opPt = r % 4 === 0;
        ev.push({ id: "a" + r, match_id: "mx", set_no: 1, rally: r, side: opPt ? "opp" : "us", opp_no: opPt ? 9 : 2, skill: "attack", action: "kill", grade: "#", point: opPt ? "opp" : "us", created_at: t + "5Z" }); }
      S.events.mx = ev; S.points.mx = []; S.all = true; state.dirty = false; render(); });
    const cov = () => p.evaluate(() => { const m = sc().matches.find(x => x.id === "mx"); return [ctCover(m, sc().events.mx, "us"), ctCover(m, sc().events.mx, "opp")]; });
    assert.deepStrictEqual(await cov(), ["", "low"], "득점 랠리 중 경북대 기록 25% → 기록 부족");
    await p.click('[data-act="scltab"][data-k="report"]'); await p.waitForTimeout(150);
    assert.ok(!(await p.$$eval("#scOppSel option", l => l.map(o => o.textContent))).includes("경북대"), "기록 부족 경기뿐인 팀은 팀별 기록 고르기에 없음");
    { // 팀별 기록 칩 숫자 = 고르기에 뜨는 팀 수, 0인 칩은 숨김 (2026-12-17)
      const ch = await p.$$eval(".sc-opp-sec [data-act=scmk]", l => l.map(b => [b.dataset.v, b.querySelector(".sc-n-in").textContent]));
      assert.ok(ch.length && ch.every(([, n]) => n !== "0"), "0인 칩 없음: " + JSON.stringify(ch));
      const on = await p.$eval(".sc-opp-sec [data-act=scmk].on, .sc-opp-sec [data-act=scmk][aria-pressed=true]", b => b.querySelector(".sc-n-in").textContent).catch(() => null);
      if (on != null) assert.strictEqual(on, String((await p.$$("#scOppSel option")).length), "칩 숫자 = 팀 수");
      // 교류전 경기가 있어도 분석된 팀이 없으면 교류전 칩 없음
      await p.evaluate(() => { sc().matches.push({ id: "fz", title: "빈 교류전", date: "2026-10-30", team: "서울대", opponent: "빈대", kind: "friendly", lineup: {} }); sc().events.fz = []; state.dirty = false; render(); });
      assert.strictEqual(await p.$('.sc-opp-sec [data-act=scmk][data-v="friendly"]'), null, "분석된 팀 없는 교류전 칩 숨김");
      await p.evaluate(() => { sc().matches = sc().matches.filter(m => m.id !== "fz"); state.dirty = false; render(); });
      // 명단으로 넣은 우리 경기(team 비움)도 "서울대배구부"로 모이고, 선수 줄은 등번호로
      const no = await p.evaluate(() => { const pl = sortedPlayers()[0]; if (pl.number == null) { state.players[pl.id].number = 77; pl.number = 77; } sc().matches.push({ id: "fr", title: "서울대배", date: "2026-10-29", team: null, opponent: "경희대", kind: "friendly", lineup: {} });
        sc().events.fr = [{ id: "fr1", match_id: "fr", set_no: 1, rally: 1, side: "us", player_id: pl.id, skill: "attack", action: "kill", grade: "#", point: "us", created_at: "2026-10-29T10:00:00Z" }]; state.dirty = false; render(); return pl.number; });
      await p.click('.sc-opp-sec [data-act=scmk][data-v="friendly"]'); await p.waitForTimeout(150);
      assert.deepStrictEqual(await p.$$eval("#scOppSel option", l => l.map(o => o.textContent)), ["서울대배구부"], "기록 없는 상대는 빠짐");
      assert.strictEqual(await p.$eval('.sc-opp-sec [data-act=scmk][data-v="friendly"] .sc-n-in', e => e.textContent), "1");
      await p.selectOption("#scOppSel", "서울대배구부"); await p.waitForTimeout(150);
      assert.match(await a.text(".sc-opp-sec"), new RegExp("#" + no + "\\b"), "우리 선수는 등번호 줄");
      await p.evaluate(() => { sc().matches = sc().matches.filter(m => m.id !== "fr"); sc().mk = "match"; state.dirty = false; render(); }); }
    await p.selectOption("#scOppSel", "경희대"); await p.waitForTimeout(150);
    { const t = await a.text("main"); assert.doesNotMatch(t, /제외/); assert.match(t, /#2/); }
    // 분석 대상 = 분석 팀만 → 상대는 대상 아님, 분석 탭에서 흐리게
    await p.evaluate(() => { sc().matches.find(x => x.id === "mx").focus = "us"; });
    assert.deepStrictEqual(await cov(), ["", "out"]);
    await p.click('[data-act="scopen"][data-id="mx"]'); await p.waitForTimeout(200);
    await p.click('[data-act="sctab"][data-k="stats"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.$$eval("section.ct-ref", l => l.length), 1); assert.match(await a.text("section.ct-ref h3"), /경북대.*대상 아님/);
    // Match Setup: 분석 대상 칸 저장
    await p.evaluate(() => openScoutForm("mx")); await p.waitForTimeout(100);
    assert.strictEqual(await p.$eval("#scf-focus", e => e.value), "us");
    await p.selectOption("#scf-focus", "opp"); await p.click('#scForm button[type="submit"]'); await p.waitForTimeout(400);
    const w = await p.evaluate(() => (window.__w || []).filter(x => x[0] === "scout_matches").map(x => x[2] && x[2].focus));
    assert.ok(w.includes("opp"), "focus 저장");
    clean(a); await a.ctx.close();
  },
  // 겹치는 화면 합치기(2026-12-11): 일정 = 일정 · 일정 관리(기타 일정), 관리 = 부원 · 출석률(이름 → 고치기), 전력분석 = 경기 · 시즌 · 리포트(팀별 기록 아래)
  async merge1211(b) {
    const a = await openApp(b, "coach"), p = a.page, tabs = () => p.$$eval("#tabs .seg-tab", x => x.map(e => e.textContent.trim()));
    await a.go("season"); assert.deepStrictEqual(await tabs(), ["일정", "일정 관리"]);
    assert.strictEqual(await p.$("main .ev-list"), null, "일정엔 대회 목록 없음");
    await a.go("sched"); assert.match(await a.text("main"), /기타 일정/); assert.ok(await p.$('main [data-act="addform"][data-f="event"]'), "+ 일정은 일정 관리");
    await a.go("roster"); assert.deepStrictEqual(await tabs(), ["부원", "출석률"]);
    await p.click('[data-act="pedit"][data-pid="p2"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => state.view), "intake"); assert.strictEqual(await a.text("#tabs .seg-tab.on"), "부원");
    assert.strictEqual(await p.$eval("#pf-name", e => e.value), "홍길동");
    await p.click('main [data-act="view"][data-v="roster"]'); await p.waitForTimeout(200); assert.strictEqual(await p.evaluate(() => state.view), "roster");
    await a.go("scout"); assert.deepStrictEqual(await p.$$eval('[data-act="scltab"]', x => x.map(e => e.textContent.trim())), ["경기", "시즌", "리포트"]);
    assert.match(await a.text(".sc-list"), /테스트 경기 영상/);
    await p.click('[data-act="scltab"][data-k="report"]'); await p.waitForTimeout(400);
    assert.match(await a.text("main"), /팀별 기록/);
    clean(a); await a.ctx.close();
    const m = await openApp(b, "player"); await m.go("season");
    assert.strictEqual(await m.page.$("#tabs .seg-tab"), null, "부원은 일정 탭 없이 한 화면");
    clean(m); await m.ctx.close();
  },
  // 전력분석 경기 정보: 영상 링크 한 칸 — 유튜브면 yt, 치지직이면 vod, 그 밖은 막음
  async sclink(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("scout"); await p.waitForTimeout(200);
    const save = async u => { await p.evaluate(() => openScoutForm("m1")); await p.waitForTimeout(100); assert.strictEqual(await p.$("#scf-yt"), null, "유튜브 칸 따로 없음"); await p.fill("#scf-link", u); await p.click('#scForm button[type="submit"]'); await p.waitForTimeout(300); const w = await p.evaluate(() => (window.__w || []).filter(x => x[0] === "scout_matches").pop()); return w && w[2]; };
    { const r = await save("https://youtu.be/abcdefghijk"); assert.strictEqual(r.yt, "https://youtu.be/abcdefghijk"); assert.strictEqual(r.vod, null); }
    { const r = await save("https://chzzk.naver.com/video/12345"); assert.strictEqual(r.yt, null); assert.strictEqual(r.vod, "https://chzzk.naver.com/video/12345"); }
    { const n = await p.evaluate(() => (window.__w || []).length); await p.evaluate(() => { const m = sc().matches.find(x => x.id === "m1"); m.yt = null; m.vod = "https://chzzk.naver.com/video/12345"; openScoutForm("m1"); }); await p.waitForTimeout(100); assert.strictEqual(await p.$eval("#scf-link", e => e.value), "https://chzzk.naver.com/video/12345", "저장한 링크 그대로"); await p.fill("#scf-link", "https://example.com/x"); await p.click('#scForm button[type="submit"]'); await p.waitForTimeout(300); assert.strictEqual(await p.evaluate(() => (window.__w || []).length), n, "모르는 주소는 저장 안 함"); }
    clean(a); await a.ctx.close();
  },
  async seasonview(b) {
    const a = await openApp(b, "coach", { width: Number(process.env.W || 390) }), p = a.page;
    await a.go("scout"); await p.waitForTimeout(300);
    await p.evaluate(() => {
      const S = sc(), names = ["김도현", "박준서", "이민재", "정우진", "한서준", "오지훈"], pos = ["OH", "MB", "OP", "OH", "MB", "Li"];
      names.forEach((n, i) => { state.players["px" + i] = { name: n, pos: pos[i], number: 2 + i * 3, sort: 10 + i }; });
      S.matches.push({ id: "m2", title: "KUSF", date: "2026-10-20", team: "경희대", opponent: "서울대", division: "6", lineup: {} }, { id: "m3", title: "교류전", date: "2026-10-25", team: null, opponent: "고려대", division: "6", lineup: {} });
      let t = Date.parse("2026-10-20T10:00:00Z"), k = 0;
      const R = () => (k = (k * 9301 + 49297) % 233280) / 233280;
      for (const [mid, sd] of [["m2", "opp"], ["m3", "us"]]) {
        const ev = [], pts = [], ot = sd === "us" ? "opp" : "us";
        for (const set of [1, 2]) for (let r = 0; r < 40; r++) {
          const i = Math.floor(R() * 5), who = mid === "m2" ? { opp_no: 2 + i * 3, player_id: null } : { player_id: "px" + i, opp_no: null };
          const pick = R(), kinds = ["lo", "lq", "a", "b", "bc", "pipe", "ro", null];
          const mk = (action, skill, grade, point, extra = {}) => ev.push({ id: mid + "-" + ev.length, match_id: mid, set_no: set, side: sd, action, skill, grade, point, created_at: new Date(t += 1000).toISOString(), ...who, ...extra });
          if (pick < .45) { const g = R(); mk(g < .45 ? "kill" : g < .7 ? "inplay" : "aerr", "attack", g < .45 ? "#" : g < .7 ? "!" : "=", g < .45 ? sd : g < .7 ? null : ot, { kind: kinds[Math.floor(R() * kinds.length)] }); }
          else if (pick < .65) { const g = R(); mk(g < .12 ? "ace" : g < .8 ? "s2" : "serr", "serve", g < .12 ? "#" : g < .8 ? "!" : "=", g < .12 ? sd : g < .8 ? null : ot); }
          else if (pick < .82) { const g = R(); mk(g < .4 ? "r3" : g < .7 ? "r2" : g < .9 ? "r1" : "rerr", "receive", g < .4 ? "#" : g < .7 ? "+" : g < .9 ? "!" : "=", g < .9 ? null : ot); }
          else if (pick < .93) { const g = R(); mk(g < .6 ? "dig" : "derr", "dig", g < .6 ? "+" : "=", g < .6 ? null : ot); }
          else mk("blk", "block", "#", sd);
          const won = R() < .52; pts.push({ id: mid + "p" + pts.length, match_id: mid, set_no: set, rot: 1 + Math.floor(R() * 6), opp_rot: 1 + Math.floor(R() * 6), serve: R() < .5 ? "us" : "opp", won });
        }
        S.events[mid] = ev; S.points[mid] = pts;
      }
      S.all = true; S.ltab = "season"; state.dirty = false; render();
    });
    await p.waitForTimeout(300);
    const txt = await a.text("main");
    for (const w of ["공격 효율", "공격 성공률", "리시브 점수", "서브 점수", "로테이션별 득실", "공격 종류별", "패스에 따른 공격", "김도현"]) assert.ok(txt.includes(w), w);
    assert.match(await a.text(".ss-kpis"), /공격 효율\s*-?\.\d{3}/, "공격 효율은 .300 꼴");
    assert.doesNotMatch(await a.text(".ss-kpis"), /공격 효율\s*-?\d+%/);
    assert.ok(txt.includes("2경기"), "번호 서울대 경기 + 명단 경기");
    await p.click('[data-act="scmetric"][data-v="rcv"]'); await p.waitForTimeout(150);
    assert.doesNotMatch(await a.text("main"), /0~3점 평균/, "부연 설명 없음");
    assert.match(await a.text(".sc-season .sc-team"), /\d\.\d\d/, "리시브 점수 2.15 꼴");
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT, fullPage: true });
    clean(a); await a.ctx.close();
  },
  // 시즌 달별 변화(2026-12-17): 달마다 팀 지표 + 지난달 대비 오름 · 내림. SHOTDIR 있으면 휴대폰 · 웹 사진(TAG=before|after)
  async seasonmonth(b) {
    const dir = process.env.SHOTDIR, tag = process.env.TAG || "after";
    for (const [w, wt] of [[390, "m"], [1280, "d"]]) {
      const a = await openApp(b, "coach", { width: w, height: w === 390 ? 844 : 860, fonts: true }), p = a.page;
      if (process.env.DARK) await p.emulateMedia({ colorScheme: "dark" });
      await a.go("scout"); await p.waitForTimeout(300);
      await p.evaluate(() => {
        const S = sc(), names = ["김도현", "박준서", "이민재", "정우진", "한서준", "오지훈"], pos = ["OH", "MB", "OP", "OH", "MB", "Li"];
        names.forEach((n, i) => { state.players["px" + i] = { name: n, pos: pos[i], number: 2 + i * 3, sort: 10 + i }; });
        let t = Date.parse("2026-09-01T10:00:00Z"), k = 7; const R = () => (k = (k * 9301 + 49297) % 233280) / 233280;
        // 달마다 실력: 공격 성공 · 리시브 · 서브 범실 (9월 → 11월 좋아짐, 리시브는 10월에 잠깐 떨어짐)
        const lv = { "09": [.34, .35, .25], "10": [.42, .25, .2], "11": [.5, .45, .12] };
        for (const [mid, date, opp] of [["q1", "2026-09-13", "경희대"], ["q2", "2026-09-27", "고려대"], ["q3", "2026-10-11", "한양대"], ["q4", "2026-11-08", "국민대"], ["q5", "2026-11-22", "연세대"]]) {
          const [pk, pr, pe] = lv[date.slice(5, 7)], ev = [], pts = [];
          S.matches.push({ id: mid, title: "대회", date, team: null, opponent: opp, division: "6", kind: "match", lineup: {} });
          for (const set of [1, 2]) for (let r = 0; r < 40; r++) {
            const who = { player_id: "px" + Math.floor(R() * 5), opp_no: null }, pick = R();
            const mk = (action, skill, grade, point) => ev.push({ id: mid + "-" + ev.length, match_id: mid, set_no: set, side: "us", action, skill, grade, point, created_at: new Date(t += 1000).toISOString(), ...who });
            if (pick < .45) { const g = R(); mk(g < pk ? "kill" : g < pk + .3 ? "inplay" : "aerr", "attack", g < pk ? "#" : g < pk + .3 ? "!" : "=", g < pk ? "us" : g < pk + .3 ? null : "opp"); }
            else if (pick < .65) { const g = R(); mk(g < .1 ? "ace" : g < 1 - pe ? "s2" : "serr", "serve", g < .1 ? "#" : g < 1 - pe ? "!" : "=", g < .1 ? "us" : g < 1 - pe ? null : "opp"); }
            else if (pick < .82) { const g = R(); mk(g < pr ? "r3" : g < pr + .3 ? "r2" : g < .92 ? "r1" : "rerr", "receive", g < pr ? "#" : g < pr + .3 ? "+" : g < .92 ? "!" : "=", g < .92 ? null : "opp"); }
            else if (pick < .93) { const g = R(); mk(g < .6 ? "dig" : "derr", "dig", g < .6 ? "+" : "=", g < .6 ? null : "opp"); }
            else mk("blk", "block", "#", "us");
            pts.push({ id: mid + "p" + pts.length, match_id: mid, set_no: set, rot: 1 + Math.floor(R() * 6), opp_rot: 1, serve: "us", won: R() < .5 });
          }
          S.events[mid] = ev; S.points[mid] = pts;
        }
        S.all = true; S.ltab = "season"; S.mk = "match"; state.dirty = false; render();
      });
      await p.waitForTimeout(300);
      if (tag === "after") {
        const t = await a.text(".ss-month");
        for (const x of ["9월", "10월", "11월", "공격 효율", "리시브 점수"]) assert.ok(t.includes(x), x);
        assert.ok(await p.$(".ss-month .up"), "오른 지표 표시"); assert.ok(await p.$(".ss-month .dn"), "내린 지표 표시");
      }
      if (dir) { await p.screenshot({ path: `${dir}/${tag}-${wt}.png`, fullPage: true }); }
      clean(a); await a.ctx.close();
    }
  },
  // 고치기에서 서브 · 공격 떨어진 자리 넣기 · 고치기 · 지우기 / 번호로 넣은 서울대(SNUVT) 쪽 기록도 시즌 누적에
  async spotedit(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(300);
    await p.click('.ct-court .ct-p.us[data-v="2"]'); await p.click('[data-act="ctcat"][data-v="attack"]'); await p.click('[data-act="ctact"][data-a="kill"]'); await p.click('[data-act="ctnospot"]'); await p.waitForTimeout(100);
    await p.evaluate(() => ctFlush()); await p.waitForTimeout(300);
    const id = await p.evaluate(() => sc().events.m1[0].id);
    await p.click('[data-act="ctrecall"]'); await p.waitForTimeout(100);
    await p.click(`[data-act="ctrec"][data-id="${id}"]`); await p.waitForTimeout(100); await p.click(`[data-act="ctedit"][data-id="${id}"]`); await p.waitForTimeout(150);
    assert.ok(!(await p.$eval("#cte-spotw", x => x.hidden)), "공격 득점이면 자리 칸");
    const box = await (await p.$("#cte-court svg")).boundingBox();
    await p.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.25); await p.waitForTimeout(100);
    assert.match(await a.text("#cte-spotn"), /번 자리/);
    await p.click("#ctEditForm button[type=submit]"); await p.waitForTimeout(300);
    const e1 = await p.evaluate(() => sc().events.m1[0]);
    assert.ok(Math.abs(e1.x - 50) <= 1 && Math.abs(e1.y - 90) <= 1 && e1.zone, "자리 저장 " + JSON.stringify([e1.x, e1.y, e1.zone]));
    assert.ok((await a.writes("scout_events")).some(x => x[1] === "update" && Math.abs(x[2].x - 50) <= 1), "서버에도");
    // 동작을 범실로 바꾸면 자리 칸 숨고 자리 지움
    await p.click('[data-act="ctrecall"]'); await p.waitForTimeout(100);
    await p.click(`[data-act="ctrec"][data-id="${id}"]`); await p.waitForTimeout(100); await p.click(`[data-act="ctedit"][data-id="${id}"]`); await p.waitForTimeout(150);
    await p.selectOption("#cte-act", "aerr"); assert.ok(await p.$eval("#cte-spotw", x => x.hidden));
    await p.click("#ctEditForm button[type=submit]"); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => sc().events.m1[0].x), null);
    // 시즌: 상대가 SNUVT(번호) → 그 쪽 기록이 등번호로 부원에 붙어 시즌 표에
    await p.evaluate(() => { const id = sortedPlayers().find(x => x.name === "최수혁").id; state.players[id].number = 12; sc().matches.find(m => m.id === "m1").opponent = "SNUVT"; });
    await p.click('.ct-court .ct-p.opp[data-v="12"]'); await p.click('[data-act="ctcat"][data-v="attack"]'); await p.click('[data-act="ctact"][data-a="kill"]'); await p.click('[data-act="ctnospot"]'); await p.waitForTimeout(100);
    await p.evaluate(() => ctFlush()); await p.waitForTimeout(300);
    assert.ok(await p.evaluate(() => scSnuSide(sc().matches.find(m => m.id === "m1")) === "opp"));
    const html = await p.evaluate(() => { sc().all = true; return scoutSeason(); });
    assert.match(html, /최수혁/, "SNUVT 쪽 #12 = 부원 최수혁 시즌 표에");
    assert.match(html, /A대/, "열 이름은 상대(분석 팀)");
    clean(a); await a.ctx.close();
  },
  // 라인업에서 번호를 고치면 이미 넣은 기록 번호도 바꿀지 묻고 바꿈 · 숫자 칸 휠은 값 안 바꿈
  async lurename(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await p.evaluate(() => { window.confirmDel = async () => true; });
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(300);
    await p.click('.ct-court .ct-p.us[data-v="1"]'); await p.click('[data-act="ctcat"][data-v="serve"]'); await p.click('[data-act="ctact"][data-a="foot"]'); await p.waitForTimeout(150);
    await p.evaluate(() => ctFlush()); await p.waitForTimeout(200);
    await p.click('[data-act="ctlineup"]'); await p.waitForTimeout(200);
    // 휠: 숫자 칸을 고르고 굴리면 칸에서 빠져나옴
    await p.focus("#ctn-0"); await p.mouse.move(0, 0); await p.$eval("#ctn-0", el => el.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, bubbles: true })));
    assert.notStrictEqual(await p.evaluate(() => document.activeElement && document.activeElement.id), "ctn-0", "휠이면 칸에서 빠짐");
    await p.fill("#ctn-0", "9"); await p.click("#ctLineupForm button[type=submit]"); await p.waitForTimeout(400);
    assert.deepStrictEqual(await p.evaluate(() => sc().events.m1.filter(e => e.action === "foot").map(e => e.opp_no)), [9], "기록 번호 1 → 9");
    assert.ok((await a.writes("scout_events")).some(x => x[1] === "update" && x[2].opp_no === 9), "서버도 바꿈");
    clean(a); await a.ctx.close();
  },
  // 끼워 넣기 · 지우기: 기록 ⋯ → "이 앞에 넣기" → 코트 · 점수가 그 자리 기준 → 기록하면 그 사이 시각으로 들어감 → 끝내기 → 뒤 기록 점수 다시 맞춤. 지우면 다시 맞춤
  async insert(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await p.evaluate(() => { window.confirmDel = async () => true; });
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(300);
    const kill = async (side, v) => { await p.click(`.ct-court .ct-p.${side}[data-v="${v}"]`); await p.click('[data-act="ctcat"][data-v="serve"]'); await p.click('[data-act="ctact"][data-a="ace"]'); await p.click('[data-act="ctnospot"]'); await p.waitForTimeout(120); }; // 서브 에이스 = 랠리 하나
    await kill("us", 2); await kill("opp", 12); await p.evaluate(() => ctFlush()); await p.waitForTimeout(300);
    await p.evaluate(() => sc().events.m1.forEach((e, i) => { e.created_at = new Date(Date.parse("2026-11-01T01:00:00Z") + i * 10000).toISOString(); })); // 시계가 멈춰 있어 시각을 벌려 둠
    const id2 = await p.evaluate(() => sc().events.m1.find(e => e.side === "opp").id);
    await p.click('[data-act="ctrecall"]'); await p.click(`[data-act="ctrec"][data-id="${id2}"]`); await p.click(`[data-act="ctins"][data-v="before"]`); await p.waitForTimeout(200);
    assert.ok(await p.$(".ct-ins"), "끼워 넣는 중 표시"); assert.match(await a.text(".ct-score"), /1 : 0/, "그 자리 점수");
    await kill("us", 3); await p.evaluate(() => ctFlush()); await p.waitForTimeout(300);
    assert.match(await a.text(".ct-score"), /2 : 0/);
    await p.click('[data-act="ctinsend"]'); await p.waitForTimeout(400);
    const ev = await p.evaluate(() => sc().events.m1.map(e => [e.side, e.opp_no, e.score]));
    assert.deepStrictEqual(ev, [["us", 2, "1:0"], ["us", 3, "2:0"], ["opp", 12, "2:1"]], "순서 · 뒤 기록 점수");
    const ins = (await a.writes("scout_events")).filter(x => x[1] === "insert").pop()[2];
    assert.ok(ins.created_at && Date.parse(ins.created_at) < Date.parse(await p.evaluate(id => sc().events.m1.find(e => e.id === id).created_at, id2)), "넣은 기록 시각이 뒤 기록보다 앞");
    assert.ok((await a.writes("scout_events")).some(x => x[1] === "update" && x[2].score === "2:1"), "서버도 점수 고침");
    // 좁은 틈(4ms)에도 30개를 차례로 넣을 수 있음 (µs 단위)
    const tight = await p.evaluate(() => { const S = sc(), save = S.ins, base = ctUs("2026-11-01T02:00:00.000Z"); S.ins = { mid: "m1", set: 1, cur: base, next: base + 4000, label: "t" }; const out = [];
      for (let i = 0; i < 30; i++) { const r = { match_id: "m1", set_no: 1, side: "us", skill: "fault", grade: "!", action: "unk" }; if (!ctPush(r, null)) break; out.push(ctUs(r.created_at)); }
      S.ins = save; const ok2 = out.every((t, i) => t > (i ? out[i - 1] : base) && t < base + 4000); S.events.m1 = S.events.m1.filter(e => e.action !== "unk"); ctQ.list = ctQ.list.filter(x => !x.ev || x.ev.action !== "unk"); return [out.length, ok2]; });
    assert.deepStrictEqual(tight, [30, true]);
    // 넣은 기록 지우기 → 뒤 기록 점수 다시 1:1
    const id3 = await p.evaluate(() => sc().events.m1.find(e => e.opp_no === 3).id);
    await p.click('[data-act="ctrecall"]').catch(() => {}); await p.waitForTimeout(100);
    if (!(await p.$(`[data-act="ctrec"][data-id="${id3}"]`))) await p.click('[data-act="ctrecall"]');
    await p.click(`[data-act="ctrec"][data-id="${id3}"]`); await p.click(`[data-act="ctdelrec"]`); await p.waitForTimeout(400);
    assert.deepStrictEqual(await p.evaluate(() => sc().events.m1.map(e => [e.opp_no, e.score])), [[2, "1:0"], [12, "1:1"]]);
    // 다른 기기에서 지금 기록 중(다른 사람 기록이 10분 안)이면: 그 사람 기록 ⋯ → 안내만, 지우기 · 끼워 넣기 · RESET 막힘
    await p.evaluate(() => { sc().events.m1.push({ id: "live1", match_id: "m1", set_no: 1, side: "us", player_id: null, opp_no: 4, action: "s2", skill: "serve", point: null, score: "1:1", author: "someone", created_at: new Date(Date.now() - 60000).toISOString() }); state.dirty = false; render(); });
    await p.click('[data-act="ctrec"][data-id="live1"]').catch(async () => { await p.click('[data-act="ctrecall"]'); await p.click('[data-act="ctrec"][data-id="live1"]'); }); await p.waitForTimeout(150);
    assert.match(await a.text("#sheet .ct-live-note"), /다른 기기에서 기록하는 중/);
    assert.strictEqual(await p.$('#sheet [data-act="ctdelrec"]'), null, "지우기 버튼 없음");
    await p.evaluate(() => closeSheet());
    await p.evaluate(() => ctDelRec("live1")); await p.waitForTimeout(150);
    assert.ok(await p.evaluate(() => sc().events.m1.some(e => e.id === "live1")), "남의 기록 안 지워짐");
    await p.evaluate(() => ctReset()); await p.waitForTimeout(150);
    assert.ok(await p.evaluate(() => sc().events.m1.length === 3), "RESET 막힘");
    clean(a); await a.ctx.close();
  },
  // 아마추어 규칙(3세트, 21 · 21 · 15) · 서울대라고 넣은 번호 팀은 부원 이름 · 포지션 · 분석 표 포지션 · 다른 기기 기록은 Undo 안 됨
  async rules(b) {
    const a = await openApp(b, "coach"), p = a.page;
    const r = await p.evaluate(() => ({ s1: setWinner(21, 19, 1), s1n: setWinner(21, 20, 1), s3: setWinner(15, 13, 3), s3n: setWinner(15, 14, 3), max: SET_MAX,
      lv: lvEnd({ us: 13, op: 15 }, 3), lv2: lvEnd({ us: 20, op: 22 }, 2) }));
    assert.deepStrictEqual(r, { s1: "us", s1n: null, s3: "us", s3n: null, max: 3, lv: "opp", lv2: "opp" });
    // 3판 2선승: 1 · 2세트를 한 팀이 다 이기면 3세트 칩 없음, 1 · 1이면 있음
    const sets = await p.evaluate(() => { const m = { id: "x", lineup: {} }, pts = (n, side, k) => Array.from({ length: k }, () => ({ set_no: n, action: "pt", side, point: side, skill: "fault" }));
      return [ctSetNos([...pts(1, "us", 21), ...pts(2, "us", 21)], m).join(), ctSetNos([...pts(1, "us", 21), ...pts(2, "opp", 21)], m).join(), ctSetNos(pts(1, "us", 21), m).join()]; });
    assert.deepStrictEqual(sets, ["1,2", "1,2,3", "1,2,3"]);
    await p.evaluate(() => { state.players.p1.number = 11; state.players.p1.pos = "OP"; });
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(300);
    await p.evaluate(() => { scMatch().opponent = "서울대"; const O = scMatch().lineup.opp; O.pos = ["", "", "", "", "", ""]; state.dirty = false; render(); }); await p.waitForTimeout(200);
    assert.match(await a.text('.ct-court .ct-p.opp[data-v="11"]'), /최수혁/, "서울대 번호 → 부원 이름");
    assert.match(await a.text('.ct-court .ct-p.opp[data-v="11"]'), /OP/, "부원 포지션");
    assert.deepStrictEqual(await p.$$eval('[data-act="scset"]', x => x.map(e => e.textContent.trim())), ["1", "2", "3"], "세트 1~3");
    // 기록 하나 → 분석 표에 배번 · 이름 · 포지션
    await p.click('.ct-court .ct-p.opp[data-v="11"]'); await p.click('[data-act="ctcat"][data-v="serve"]'); await p.click('[data-act="ctact"][data-a="foot"]'); await p.waitForTimeout(200);
    await p.evaluate(() => ctFlush()); await p.waitForTimeout(200);
    // 다른 기기 기록(이 기기 목록에 없음)은 Undo 로 안 지워짐
    await p.evaluate(() => { window.confirmDel = async () => true; sc().events.m1.push({ id: "other1", match_id: "m1", set_no: 1, side: "us", action: "foot", skill: "serve", point: "opp" }); });
    await p.evaluate(() => ctUndo()); await p.waitForTimeout(200);
    assert.ok(await p.evaluate(() => sc().events.m1.some(e => e.id === "other1")), "다른 기기 기록은 남음");
    assert.ok(await p.evaluate(() => !sc().events.m1.some(e => e.action === "foot" && e.side === "opp")), "이 기기 기록은 지워짐");
    await p.evaluate(() => { sc().events.m1 = sc().events.m1.filter(e => e.id !== "other1"); });
    await p.click('.ct-court .ct-p.opp[data-v="11"]'); await p.click('[data-act="ctcat"][data-v="serve"]'); await p.click('[data-act="ctact"][data-a="foot"]'); await p.waitForTimeout(200);
    await p.click('[data-act="sctab"][data-k="stats"]'); await p.waitForTimeout(300);
    const row = await p.evaluate(() => [...document.querySelectorAll(".ct-sheet tbody tr")].map(t => t.innerText.replace(/\s+/g, " ")).find(t => /^11 /.test(t)));
    assert.match(row || "", /^11 최수혁 OP/, "분석 표: 배번 · 이름 · 포지션 " + row);
    // 지운 기록 되살리기: Settings 에 사람 · 2분 안 묶음으로 보이고, 묶음째 되살림
    await p.evaluate(() => { const t0 = Date.parse("2026-11-02T06:15:00Z"), mk = (i, by, dt) => ({ id: "d" + i, deleted_at: new Date(t0 + dt * 1000).toISOString(), by_name: by, set_no: 1, score: `${i}:0`, action: "kill" });
      window.__rows = [mk(1, "최수혁", 0), mk(2, "최수혁", 30), mk(3, "최수혁", 90), mk(4, "이석훈", 400)];
      sb.rpc = async (n, a) => n === "scout_trash" ? { data: window.__rows, error: null } : n === "scout_restore" ? (window.__res = a, { data: a.ids.length, error: null }) : { data: null, error: null }; });
    await p.click('[data-act="sctab"][data-k="court"]'); await p.waitForTimeout(200);
    await p.click('[data-act="ctcfg"]'); await p.waitForTimeout(300);
    assert.strictEqual(await p.$$eval(".ct-trl li", x => x.length), 2, "두 묶음");
    assert.match(await a.text(".ct-trl li"), /최수혁 · 3개/);
    await p.click('[data-act="cttrashres"][data-i="0"]'); await p.waitForTimeout(300);
    assert.deepStrictEqual(await p.evaluate(() => window.__res.ids), ["d1", "d2", "d3"]);
    clean(a); await a.ctx.close();
  },
  // Undo · 되돌리기: 빨리 여러 번 눌러도, 지우기가 서버에 가기 전에 새로고침해도 다 지워짐 (지우기도 폰 대기열에 남음)
  async undo(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await p.evaluate(() => { window.confirmDel = async () => true; });
    // 전력분석: Foot Fault 4개 → 서버에 4개
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(300);
    for (const v of [1, 2, 3, 4]) { await p.click(`.ct-court .ct-p.us[data-v="${v}"]`); await p.click('[data-act="ctcat"][data-v="serve"]'); await p.click('[data-act="ctact"][data-a="foot"]'); await p.waitForTimeout(120); }
    await p.evaluate(() => ctFlush()); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => __db.scout_events.length), 4);
    // 인터넷 끊긴 채로 Undo 두 번 연달아 → 화면 2개, 폰 대기열에 지우기 2개
    await p.evaluate(async () => { window.__offline = true; await ctUndo(); await ctUndo(); }); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => sc().events.m1.length), 2, "Undo 두 번 → 화면 2개");
    assert.strictEqual(await p.evaluate(() => JSON.parse(localStorage.getItem("snuvt-ctq")).filter(x => x.del).length), 2, "지우기 2개가 폰에 남음");
    // 새로고침처럼 서버에서 다시 불러와도 지운 것은 안 보임
    await p.evaluate(() => scoutEvents("m1")); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => sc().events.m1.length), 2, "다시 불러와도 2개");
    await p.evaluate(() => { window.__offline = false; return ctFlush(); }); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => __db.scout_events.length), 2, "서버도 2개");
    // 실시간: 기록 3개 → 끊긴 채로 되돌리기 두 번 → 다시 불러와도 1개 → 서버도 1개
    await p.evaluate(() => lvForm("event:e1")); await p.waitForTimeout(200);
    await p.evaluate(() => { document.getElementById("lv-opp").value = "B대"; }); await p.click("#lvForm button[type=submit]"); await p.waitForTimeout(300);
    await a.go("cup"); await p.evaluate(() => lvLoadGames({ kind: "event", id: "e1" })); await p.evaluate(() => { cupState().key = "event:e1"; state.live.open = __db.live_games[0].id; state.dirty = false; render(); }); await p.waitForTimeout(300);
    await p.evaluate(() => { for (let i = 0; i < 3; i++) lvSave("blk:touch"); return lvFlush(); }); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => __db.live_rallies.length), 3);
    await p.evaluate(async () => { window.__offline = true; await lvUndo(); await lvUndo(); }); await p.waitForTimeout(300);
    const gid = await p.evaluate(() => lvGame().id);
    await p.evaluate(gid => lvLoadRallies(gid), gid); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(gid => lv().rallies[gid].filter(r => r.kind).length, gid), 1, "되돌리기 두 번 → 다시 불러와도 1개");
    await p.evaluate(() => { window.__offline = false; return lvFlush(); }); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => __db.live_rallies.length), 1, "서버도 1개");
    clean(a); await a.ctx.close();
  },
  // 디자인(2026-11-28): 섹션 이름 → 다이얼 · 탭과 같은 제목 숨김 · 스크롤해도 홈 버튼 그대로 · 홈은 미응답 투표가 공지 위 · 코트 버튼 영어 그대로, RESET은 설정 안
  async design(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("cup");
    assert.strictEqual(await a.text("#ltitle"), "대회");
    assert.ok(await p.$eval("main .sec-head h3", h => h.classList.contains("vh")), "대회 | 대회 제목 숨김");
    await a.go("season"); await p.mouse.wheel(0, 300); await p.waitForTimeout(300);
    assert.ok(await p.$eval("#amBtn", e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && getComputedStyle(e).visibility !== "hidden"; }), "스크롤해도 메뉴 버튼 그대로");
    await a.go("home");
    assert.ok(await p.evaluate(() => { const v = document.querySelector("main .home-votes"), n = document.querySelector("main .notices:not(.home-votes)"); return v && n && n.getBoundingClientRect().top < v.getBoundingClientRect().top; }), "투표는 공지 다음 따로");
    await a.go("scout"); await p.click('[data-act="scopen"][data-id="m1"]'); await p.waitForTimeout(400);
    assert.deepStrictEqual(await p.$$eval(".ct-btns .btn", l => l.map(x => x.textContent.trim())), ["Undo", "Settings", "Change Court", "Edit Lineup", "Export Excel"]);
    await p.click('[data-act="ctcfg"]'); await p.waitForTimeout(300);
    assert.match(await a.text("#sheet .ct-reset"), /RESET · 1세트 기록 모두 지우기/);
    clean(a); await a.ctx.close();
  },
  // 홈(2026-11-29): 맨 위 '오늘'(큰 날짜 · 일정 · 불참) → 할 일 한 구역(가입 승인 · 학사일정 · 미응답 투표) → 공지 → 달력(누른 날만 설명)
  async home(b) {
    const a = await openApp(b, "player", { now: new Date("2026-11-04T10:00:00+09:00") }), p = a.page;
    await a.go("home");
    assert.match(await a.text(".home-hero"), /11\.04 수요일 정규 훈련 · 18:00–22:00 · 71동\(구체육관\) B코트 불참 · 늦참/);
    assert.strictEqual(await p.$(".home-cal .cal-detail"), null, "오늘은 위에 있어서 달력 설명 없음");
    await p.click('.home-cal [data-d="2026-11-06"]'); await p.waitForTimeout(200);
    assert.match(await a.text(".home-cal .cal-detail"), /11월 6일/);
    // 훈련 계획 있는 날을 누르면 훈련 계획 화면으로 바로(미공개 계획은 부원에겐 그대로 설명)
    await p.evaluate(() => { state.practice["2026-11-09"] = { title: "리시브 집중", blocks: [{ title: "워밍업", minutes: 20, groups: [{ drills: [{ n: "패스", m: 20 }] }] }], published: true }; state.practice["2026-11-11"] = { blocks: [], published: false }; render(); });
    await p.click('.home-cal [data-d="2026-11-11"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => state.view), "home", "미공개 계획 날은 그대로");
    await p.click('.home-cal [data-d="2026-11-11"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => state.view), "home", "미공개 계획 날은 다시 눌러도 그대로");
    await p.click('.home-cal [data-d="2026-11-09"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => state.view), "home", "한 번 누르면 그날 설명");
    assert.match(await a.text(".home-cal .cal-detail"), /11월 9일/);
    await p.click('.home-cal [data-d="2026-11-09"]'); await p.waitForTimeout(400);
    assert.deepStrictEqual(await p.evaluate(() => [state.view, state.prDate]), ["practice", "2026-11-09"], "고른 날 다시 누르면 그날 훈련 계획");
    assert.match(await a.text("main"), /리시브 집중/);
    await a.go("home");
    // 교류전 · 팀 행사 날에도 댓글
    await p.evaluate(async () => { __db.events.push({ id: "e8", name: "크리스마스배", kind: "party", start_date: "2026-11-06", end_date: "2026-11-06" }); __db.vote_comments = [{ id: "c1", kind: "event", ref_id: "e8", player_id: "p1", body: "늦참", created_at: "2026-11-03T10:00:00+09:00" }]; state.dirty = false; await loadAll(); });
    await p.click('.home-cal [data-d="2026-11-08"]'); await p.waitForTimeout(200);
    assert.ok(await p.$('.home-cal .cal-detail [data-act="vcopen"][data-type="friendly"]'), "교류전 댓글");
    await p.click('.home-cal [data-d="2026-11-06"]'); await p.waitForTimeout(200);
    assert.strictEqual(await p.$eval('.home-cal .cal-detail [data-act="vcopen"][data-type="event"]', e => e.textContent), "댓글 1", "행사 댓글 수");
    await p.click('.home-cal [data-act="vcopen"][data-type="event"]'); await p.waitForTimeout(300);
    assert.match(await a.text("#sheet h3"), /크리스마스배/);
    await p.click('#sheet [data-act="sheetclose"]'); await p.waitForTimeout(200);
    await p.click('.hh-acts [data-act="absopen"]'); await p.waitForTimeout(300);
    assert.ok(await p.isVisible("#sheet"), "불참 창");
    clean(a); await a.ctx.close();
    const c = await openApp(b, "coach"), q = c.page;
    await c.go("home");
    assert.match(await c.text(".home-todo"), /^할 일 2 가입 승인 1명 대기 › 학사일정 2026 2학기 개강·종강 넣기 ›$/);
    assert.match(await c.text(".home-votes .nt-vote"), /9인제 OO배/, "투표는 공지 다음 따로");
    assert.strictEqual(await q.$(".pending-pill"), null, "회색 칸 없음");
    await q.click('.home-todo [data-act="view"][data-v="roster"]'); await q.waitForTimeout(300);
    assert.strictEqual(await q.evaluate(() => state.view), "roster");
    assert.match(await c.text("main"), /팀원 계정 2명 · 대기 1/, "가입 승인은 부원 화면 맨 위");
    clean(c); await c.ctx.close();
  },
  // 출석 투표 마감(2026-12-08): 그 주 훈련은 전주 일요일 23:59 마감 → 뒤에 바꾸면 사유 필수(vote_late), 훈련 담당 이상 홈 '할 일'에서 확인
  async votedue(b) {
    const a = await openApp(b, "player", { now: new Date("2026-11-04T10:00:00+09:00") }), p = a.page;
    await a.go("home");
    assert.deepStrictEqual(await p.evaluate(() => [voteLate("2026-11-04"), voteLate("2026-11-09"), dueTxt("2026-11-09"), dueTxt("2026-11-04")]), [true, false, "마감 11/8 (일) 23:59", "마감 11/1 (일) 23:59"]);
    assert.ok(await p.$('.hh-acts .vote-btn.locked svg.lk'), "마감 뒤 잠긴 모양");
    await p.click('.hh-acts [data-act="absopen"]'); await p.waitForTimeout(300);
    assert.match(await a.text("#sheet .vote-due.late"), /마감 11\/1 \(일\) 23:59/);
    await p.click('#absForm button[type="submit"]'); await p.waitForTimeout(300);
    assert.deepStrictEqual(await a.writes("absences"), [], "사유 없으면 안 냄");
    await p.fill("#abs-late", "병원 예약"); await p.click('#absForm button[type="submit"]'); await p.waitForTimeout(400);
    const w = await p.evaluate(() => window.__w.filter(x => ["vote_late", "absences"].includes(x[0])).map(x => [x[0], x[1], x[2] && (x[2].reason || "")]));
    assert.deepStrictEqual(w.map(x => x[0]), ["vote_late", "absences"], "사유 먼저");
    assert.strictEqual(w[0][2], "병원 예약");
    assert.deepStrictEqual(await p.evaluate(() => { const r = window.__w.find(x => x[0] === "vote_late")[2]; return [r.kind, r.date, r.what, r.player_id]; }), ["abs", "2026-11-04", "out", "p2"]);
    clean(a); await a.ctx.close();
    const c = await openApp(b, "coach", { now: new Date("2026-11-04T10:00:00+09:00") }), q = c.page;
    await q.evaluate(async () => { (window.__db.vote_late = window.__db.vote_late || []).push({ id: "vl1", player_id: "p2", kind: "abs", date: "2026-11-04", ref_id: null, what: "out", reason: "병원 예약", created_at: "2026-11-04T09:30:00+09:00", seen_at: null }); state.dirty = false; await loadAll(); });
    await c.go("home");
    assert.doesNotMatch(await c.text(".home-todo"), /마감 후/, "할 일 말고 확인 사항");
    assert.match(await c.text(".late-box"), /^확인 사항 1 확인 홍길동 불참 11\/4 \(수\) 정규 훈련 · 마감 후 변경 병원 예약/);
    await q.click('.late-box [data-act="lateseen"]'); await q.waitForTimeout(300);
    assert.strictEqual(await q.$(".late-box"), null);
    await c.go("season"); assert.match(await c.text("main"), /정규 훈련[^]*참석 \d+/, "일정에 참석 인원");
    await q.click('[data-act="attwho"]:not([data-id])'); await q.waitForTimeout(300);
    assert.match(await c.text("#sheet .vote-who"), /참석 \d+ .*최수혁/, "누르면 참석 명단");
    clean(c); await c.ctx.close();
  },
  // 교류전 · 대회 · 팀 행사 투표 마감(2026-12-17): 만들 때 마감(날짜 · 시각 또는 N일), 마감 뒤 변경은 사유 필수 → vote_late
  async evdue(b) {
    const c = await openApp(b, "coach"), q = c.page, ch = (id, v) => q.evaluate(([id, v]) => { const x = document.getElementById(id); x.value = v; x.dispatchEvent(new Event("change", { bubbles: true })); }, [id, v]);
    // 교류전: 날짜 넣으면 기본 3일(오늘+3 23:59), 경기 전날 넘지 않음
    await q.evaluate(() => openForm("friendly")); await q.waitForTimeout(200);
    await ch("fr-date", "2026-11-15"); assert.strictEqual(await q.evaluate(() => dueGetV()), "2026-11-04T23:59");
    await ch("fr-date", "2026-11-03"); assert.strictEqual(await q.evaluate(() => dueGetV()), "2026-11-02T23:59", "경기 전날까지");
    await ch("fr-date", "2026-11-15");
    if (process.env.SHOTDIR) { await q.fill("#fr-opp", "고려대"); const v = await q.$(".vdue"); await v.scrollIntoViewIfNeeded(); await q.screenshot({ path: process.env.SHOTDIR + "/evdue-form.png" }); }
    // 달력에서 날짜 고르기(마감 날짜 칸 달력은 경기 날까지만)
    await q.click("#vt-due-d + .dtp-btn"); await q.waitForTimeout(200);
    assert.ok(await q.$eval('.dtp-pop [data-v="2026-11-16"]', x => x.disabled), "경기 뒤 날짜는 못 고름");
    await q.click('.dtp-pop [data-v="2026-11-06"]'); assert.strictEqual(await q.evaluate(() => dueGetV()), "2026-11-06T23:59", "달력으로 고름 · 시각 그대로");
    // 마감 시각은 1분 단위(2026-12-20, 23:59 고를 수 있게) — 다른 시각 칸은 15분 그대로
    await q.click("#vt-due-t + .dtp-btn"); await q.waitForTimeout(300);
    { const ms = await q.evaluate(() => [...document.querySelectorAll('.dtp-col[data-k="m"] button')].map(x => x.textContent)); assert.strictEqual(ms.length, 60, "분 60칸"); assert.strictEqual(ms[59], "59"); }
    assert.strictEqual(await q.evaluate(() => document.querySelector('.dtp-col[data-k="m"] .sel').textContent), "59", "23:59 그대로 보임");
    await q.click(".dtp-pop [data-ok]"); await q.waitForTimeout(200); assert.strictEqual(await q.evaluate(() => dueGetV()), "2026-11-06T23:59");
    await q.fill("#fr-opp", "고려대"); await q.click("#friendlyForm button[type=submit]"); await q.waitForTimeout(300);
    assert.strictEqual((await c.writes("friendlies")).at(-1)[2].vote_due, new Date("2026-11-06T23:59:00+09:00").toISOString());
    // 마감이 경기보다 늦으면 저장 안 함
    await q.evaluate(() => { closeSheet(); openForm("friendly"); }); await q.waitForTimeout(200);
    await ch("fr-date", "2026-11-05"); await q.fill("#fr-opp", "한양대"); await ch("vt-due-d", "2026-11-06"); await ch("vt-due-t", "12:00");
    await q.click("#friendlyForm button[type=submit]"); await q.waitForTimeout(300);
    assert.strictEqual((await c.writes("friendlies")).length, 1, "경기 뒤 마감은 막음");
    // 대회: 경기 7일 전 23:59
    await q.evaluate(() => { closeSheet(); openForm("tour"); }); await q.waitForTimeout(200);
    await ch("ev-start", "2026-11-21"); assert.strictEqual(await q.evaluate(() => dueGetV()), "2026-11-14T23:59");
    // 일정 창: 팀 행사일 때만 마감 칸
    await q.evaluate(() => { closeSheet(); openForm("event"); }); await q.waitForTimeout(200);
    assert.strictEqual(await q.isVisible(".vdue"), false);
    await q.selectOption("#ev-kind", "party"); assert.strictEqual(await q.isVisible(".vdue"), true);
    // 수정 창: 저장된 마감 그대로
    await q.evaluate(async () => { window.__db.events.find(x => x.id === "e1").vote_due = "2026-11-10T21:00:00+09:00"; state.dirty = false; await loadAll(); closeSheet(); openEditForm("event", "e1"); }); await q.waitForTimeout(200);
    assert.strictEqual(await q.evaluate(() => dueGetV()), "2026-11-10T21:00");
    clean(c); await c.ctx.close();
    // 부원: 마감 전 = 홈 줄에 마감, 마감 뒤 = 잠금 + 사유 필수
    const a = await openApp(b, "player", { now: new Date("2026-11-05T10:00:00+09:00") }), p = a.page;
    await p.evaluate(async () => { const db = window.__db;
      db.friendlies.push({ id: "f9", team_id: "men", date: "2026-11-08", opponent: "고려대", format: "6", start_time: "14:00", end_time: "17:00", vote_to: null, vote_due: "2026-11-04T23:59:00+09:00" });
      db.events.find(x => x.id === "e1").vote_due = "2026-11-14T23:59:00+09:00"; state.dirty = false; await loadAll(); });
    await a.go("home");
    assert.match(await a.text('.home-votes .mv-open[data-id="e1"]'), /마감 11\/14 23:59/);
    if (process.env.SHOTDIR) { const n = await p.$(".home-votes"); await n.scrollIntoViewIfNeeded(); await n.screenshot({ path: process.env.SHOTDIR + "/evdue-home.png" }); }
    assert.ok(await p.$('.home-votes .vote-btn.locked[data-id="f9"] svg.lk'), "마감 지난 투표는 잠금 버튼");
    // 마감 24시간 안 · 미응답 → 나한테만 '투표 마감 임박' 카드, 투표하면 사라짐
    assert.strictEqual(await p.$(".nt-remind"), null, "24시간 밖이면 없음");
    await p.evaluate(async () => { window.__db.events.find(x => x.id === "e1").vote_due = "2026-11-06T09:00:00+09:00"; state.dirty = false; await loadAll(); });
    await a.go("home");
    assert.match(await a.text(".nt-remind"), /^투표 마감 임박 서울대배 .*마감 11\/6 \(금\) 09:00$/);
    if (process.env.SHOTDIR) { const n = await p.$(".nt-remind"); await n.scrollIntoViewIfNeeded(); await n.screenshot({ path: process.env.SHOTDIR + "/evdue-remind.png" }); }
    await p.click('.home-votes [data-act="votequick"][data-id="e1"][data-go="1"]'); await p.waitForTimeout(600);
    await p.evaluate(async () => { state.dirty = false; await loadAll(); }); await a.go("home");
    assert.strictEqual(await p.$(".nt-remind"), null, "투표하면 사라짐");
    await p.evaluate(() => openVote("friendly", "f9")); await p.waitForTimeout(300);
    assert.match(await a.text("#voteForm .vote-due.late"), /마감 11\/4 \(수\) 23:59/);
    await p.click('#voteForm input[name="vt-go"][value="0"]');
    if (process.env.SHOTDIR) await p.screenshot({ path: process.env.SHOTDIR + "/evdue-late.png" });
    await p.click("#voteForm .vote-save"); await p.waitForTimeout(300);
    assert.deepStrictEqual((await a.writes("event_votes")).filter(x => x[2].ref_id === "f9"), [], "사유 없으면 안 냄");
    await p.fill("#vt-late", "시험 일정"); await p.click("#voteForm .vote-save"); await p.waitForTimeout(400);
    assert.deepStrictEqual(await p.evaluate(() => window.__w.filter(x => ["vote_late", "event_votes"].includes(x[0]) && x[2].ref_id === "f9").map(x => x[0])), ["vote_late", "event_votes"], "사유 먼저");
    assert.deepStrictEqual(await p.evaluate(() => { const r = window.__w.find(x => x[0] === "vote_late")[2]; return [r.kind, r.ref_id, r.date, r.what, r.reason]; }), ["friendly", "f9", "2026-11-08", "out", "시험 일정"]);

    clean(a); await a.ctx.close();
    // 관리자 홈 확인 사항: 교류전 이름
    const d = await openApp(b, "coach", { now: new Date("2026-11-05T10:00:00+09:00") }), r = d.page;
    await r.evaluate(async () => { const db = window.__db; db.friendlies.push({ id: "f9", team_id: "men", date: "2026-11-08", opponent: "고려대", format: "6", vote_due: "2026-11-04T23:59:00+09:00" });
      (db.vote_late = db.vote_late || []).push({ id: "vl9", player_id: "p2", kind: "friendly", date: "2026-11-08", ref_id: "f9", what: "out", reason: "시험 일정", created_at: "2026-11-05T09:30:00+09:00", seen_at: null }); state.dirty = false; await loadAll(); });
    await d.go("home");
    assert.match(await d.text(".late-box"), /홍길동 불참 11\/8 \(일\) 고려대[^·]* · 마감 후 변경 시험 일정/);
    clean(d); await d.ctx.close();
  },
  // 알림 켜야 함(2026-12-17): 안 켠 기기는 닫을 수 없는 '알림 켜기' 창 · 아이폰 Safari는 홈 한 줄 · 설정 '알림 끄기'는 불이익 확인 창 · 끈 기기는 다시 안 뜸
  async pushgate(b) {
    const a = await openApp(b, "player"), p = a.page;
    await a.go("home");
    assert.strictEqual(await p.$("#pushGate"), null, "알림 미지원 기기는 창 없음");
    await p.evaluate(async () => { nudge.st = "ask"; await pushNudge(); });
    assert.ok(await p.isVisible('#pushGate [data-act="nudgeon"]'));
    assert.deepStrictEqual(await p.$$eval("#pushGate button", l => l.map(x => x.textContent)), ["알림 켜기"], "닫기 · 나중에 없음");
    if (process.env.SHOTDIR) await p.screenshot({ path: process.env.SHOTDIR + "/pushgate.png" });
    // 카카오톡 등 앱 안 브라우저(2026-12-18): 창 버튼 = 브라우저로 열기, 바깥으로 못 여는 곳(아이폰 다른 앱)은 홈 한 줄
    await p.evaluate(async () => { nudge.st = "inapp"; await pushNudge(); });
    assert.deepStrictEqual(await p.$$eval("#pushGate button", l => l.map(x => [x.textContent, x.dataset.act])), [["브라우저로 열기", "pushext"]]);
    // 삼성 인터넷 등에서 허락 · 등록이 막히면 창 버튼 = Chrome으로 열기
    await p.evaluate(async () => { nudge.st = "chrome"; await pushNudge(); });
    assert.deepStrictEqual(await p.$$eval("#pushGate button", l => l.map(x => [x.textContent, x.dataset.act])), [["Chrome으로 열기", "pushchrome"]]);
    await p.evaluate(async () => { nudge.st = "inappx"; await pushNudge(); });
    assert.strictEqual(await p.$("#pushGate"), null);
    assert.match(await a.text("#pushNudge"), /Safari로 열기/);
    // 아이폰 카톡은 바깥(기본 브라우저 = Chrome일 수 있음)으로 안 보냄
    assert.ok(await p.evaluate(() => { const d = Object.getOwnPropertyDescriptor(Navigator.prototype, "userAgent"); Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Safari/604.1 KAKAOTALK/26.10.3 (INAPP)", configurable: true }); const r = inApp() && !extOk(); let went = false; const h = location.href; openExt(); went = location.href !== h; delete navigator.userAgent; return r && !went; }));
    assert.ok(await p.evaluate(() => [/KAKAOTALK|; wv\)/.test("Mozilla/5.0 (Linux; Android 16; SM-S901N; wv) KAKAOTALK/26.11.0 (INAPP)"), typeof inApp === "function" && !inApp()].every(Boolean)));
    await p.evaluate(async () => { nudge.st = "ios"; await pushNudge(); });
    assert.strictEqual(await p.$("#pushGate"), null);
    assert.match(await a.text("#pushNudge"), /홈 화면에 추가/);
    await p.evaluate(() => openSettings()); await p.waitForTimeout(400);
    if (process.env.SHOTDIR) { await p.evaluate(() => { const b = document.getElementById("pushBox"); b.innerHTML = `<div class="push-kinds"><span class="small">켜짐</span><button class="btn link small" type="button" data-act="pushoff">알림 끄기</button></div>`; b.scrollIntoView({ block: "center" }); }); await p.screenshot({ path: process.env.SHOTDIR + "/push-settings.png" }); }
    // 알림 끄기 → 불이익 감수 확인 창, 아니요면 그대로
    await p.evaluate(() => { const b = document.getElementById("pushBox"); b.innerHTML = `<button class="btn link small" type="button" data-act="pushoff">알림 끄기</button>`; });
    await p.click('#pushBox [data-act="pushoff"]'); await p.waitForTimeout(300);
    assert.match(await a.text("#confirmBox"), /정말 알림을 끌까요\? 투표 · 공지를 못 봐서 생기는 불이익은 본인 책임/);
    if (process.env.SHOTDIR) await p.screenshot({ path: process.env.SHOTDIR + "/push-off.png" });
    await p.click('#confirmBox [data-cf="0"]'); await p.waitForTimeout(200);
    // 설정에서 직접 끈 기기는 창 다시 안 뜸
    await p.evaluate(async () => { closeSettings(); lsSet(PUSH_OFF(), 1); nudge.st = "ask"; await pushNudge(); });
    assert.strictEqual(await p.$("#pushGate"), null, "끈 기기는 창 없음");
    clean(a); await a.ctx.close();
  },
  // 날짜 · 시간 고르기 창 사진(SHOTDIR 있을 때만): 홈 달력 · 교류전 투표 마감 달력 · 시간
  async dtpshot(b) {
    if (!process.env.SHOTDIR) return;
    const D = process.env.SHOTDIR, T = process.env.TAG || "";
    for (const [w, h, n] of [[390, 844, "phone"], [1280, 800, "web"]]) {
      const c = await openApp(b, "coach", { width: w, height: h, fonts: true }), q = c.page;
      if (w < 600) { const cal = await q.$(".home-cal"); await cal.scrollIntoViewIfNeeded(); await cal.screenshot({ path: `${D}/${T}cal-home-${n}.png` }); }
      await q.evaluate(() => openForm("friendly")); await q.waitForTimeout(300);
      await q.evaluate(() => { const x = document.getElementById("fr-date"); x.value = "2026-11-15"; x.dispatchEvent(new Event("change", { bubbles: true })); });
      const due = await q.$("#vt-due-d") ? "#vt-due-d" : "#fr-date";
      await q.evaluate(s => document.querySelector(s).closest(".dtp, label, .fl").scrollIntoView({ block: "center" }), due);
      await q.click(`${due} + .dtp-btn`).catch(async () => { await q.click(`${due}`); }); await q.waitForTimeout(400);
      await q.screenshot({ path: `${D}/${T}dtp-date-${n}.png` });
      await q.keyboard.press("Escape");
      if (await q.$("#vt-due-t")) { await q.click("#vt-due-t + .dtp-btn"); await q.waitForTimeout(400); await q.screenshot({ path: `${D}/${T}dtp-time-${n}.png` }); }
      await c.ctx.close();
    }
  },
  // 새 스타일(하나뿐): 예전 화면 고르기 없음 · 홈 '다가오는 일정' 가로 카드 → 누르면 그 대회
  async soft(b) {
    // 예전 화면 고르기(?ui=court)는 없앰: 예전에 court를 저장한 기기도 새 화면, 저장 값은 지움
    const a = await openApp(b, "coach", { now: new Date("2026-11-04T10:00:00+09:00") }), p = a.page;
    await p.evaluate(() => localStorage.setItem("snuvt-ui", "court"));
    await p.goto("http://local.test/?ui=court#home", { waitUntil: "domcontentloaded" }); await p.waitForTimeout(1500);
    assert.deepStrictEqual(await p.evaluate(() => [document.documentElement.dataset.ui, localStorage.getItem("snuvt-ui")]), ["soft", null]);
    // 홈 다가오는 일정 카드 줄은 없앰(2026-12-17, 일정 하나 = 홈 한 곳: 투표 카드 · 달력)
    assert.strictEqual(await p.$("main .up-card, main .up-rail"), null);
    // 새 틀 홈: 안 한 투표는 공지 안 맨 위 카드로 (따로 '할 일'에 섞지 않음)
    assert.match(await a.text(".home-votes .nt-vote"), /9인제 OO배/);
    assert.doesNotMatch(await a.text(".home-todo").catch(() => ""), /9인제 OO배/);
    // 휴대폰 = apple.com처럼: 아래 탭 바 없음 · 오른쪽 위 두 줄 버튼 → 전체 화면 큰 글씨 메뉴(예전 메뉴 순서 그대로)
    assert.ok(await p.$eval("#tabbar", e => getComputedStyle(e).display === "none"), "아래 탭 바 없음");
    await p.click("#amBtn"); await p.waitForTimeout(300);
    assert.deepStrictEqual(await p.$$eval("#amenu .am-it", l => l.map(x => x.firstChild.textContent.trim())), ["홈", "일정", "훈련", "영상", "대회", "전력분석", "관리"]);
    // 화면이 여럿인 메뉴는 옆으로 하위 메뉴(‹ 뒤로) → 고르면 이동하고 닫힘
    await p.click('#amenu .am-it[data-s="practice"]'); await p.waitForTimeout(300);
    assert.deepStrictEqual(await p.$$eval("#amenu .am-sub .am-it", l => l.map(x => x.textContent.trim())), ["훈련 계획", "훈련 노트", "피지컬"]);
    await p.click("#amenu .am-back"); await p.waitForTimeout(200);
    assert.strictEqual(await p.$eval("#amenu", e => e.dataset.lv), "0", "뒤로 = 첫 메뉴");
    await p.click('#amenu .am-it[data-s="practice"]'); await p.waitForTimeout(300);
    await p.click('#amenu .am-it[data-v="notes"]'); await p.waitForTimeout(600);
    assert.deepStrictEqual(await p.evaluate(() => [state.view, document.getElementById("amenu").hidden]), ["notes", true]);
    assert.match(await a.text("#shAct"), /관리자/);
    assert.ok(await p.$("#shAct .theme-btn") && await p.$("#shAct #setBtn"), "밝기 · 설정 버튼이 오른쪽 위에");
    // 계정 동그라미: 등번호 없으면 이름 첫 글자, 있으면 등번호
    assert.strictEqual(await p.$eval("#setBtn .av", e => e.textContent), "최", "등번호 없으면 성");
    assert.deepStrictEqual(await p.evaluate(() => { state.players.p1.number = 7; softHead(SECTIONS[SECTION_OF[state.view]]); const e = document.querySelector("#setBtn .av"); return [e.textContent, e.classList.contains("no")]; }), ["7", true], "등번호 있으면 등번호");
    await p.evaluate(() => { state.players.p1.number = null; softHead(SECTIONS[SECTION_OF[state.view]]); });
    const th0 = await p.evaluate(() => document.documentElement.dataset.theme || "");
    await p.click("#shAct .theme-btn"); await p.waitForTimeout(200);
    assert.notStrictEqual(await p.evaluate(() => document.documentElement.dataset.theme), th0, "밝기 바뀜");
    await p.click("#shAct .sh-view"); await p.waitForTimeout(300);
    assert.match(await a.text("#sheet .role-list"), /부원/, "화면 보기 고르는 창");
    await p.click('#sheet [data-act="sheetclose"]'); await a.go("video");
    await p.click("#amBtn"); await p.waitForTimeout(200);
    assert.ok(await p.$eval('#amenu .am-it[data-s="video"]', e => e.classList.contains("on")), "메뉴에 지금 칸 표시");
    await p.click("#amBtn"); await p.waitForTimeout(200);
    await a.go("plan");
    assert.match(await a.text("#tabs"), /훈련 계획 훈련 노트 피지컬/);
    assert.strictEqual(await a.text("#ltitle"), "훈련");
    // 휴대폰 목록 화면: '+ 일정'은 빈 줄 없이 오른쪽 아래 둥근 버튼
    await a.go("cup");
    assert.strictEqual(await p.$eval("main .sec-head > .btn.add", e => getComputedStyle(e).position), "fixed");
    await a.go("home");
    // 투표 줄 이름 누르면 투표 창
    await p.click('.home-votes .mv-open[data-type="event"]'); await p.waitForTimeout(400);
    assert.match(await a.text("#voteForm .cf-h"), /9인제 OO배/);
    await p.click('#voteForm [data-cf="0"]');
    clean(a); await a.ctx.close();
    // 웹(넓은 화면): 위 메뉴 한 줄 · 예전 배치 그대로(피지컬 · 전력분석 따로)
    const w = await openApp(b, "coach", { width: 1280, height: 800 }), q = w.page;
    await w.go("home");
    assert.deepStrictEqual(await q.$$eval("#tabbar .bt", l => l.map(x => x.textContent.trim())), ["홈", "일정", "훈련", "영상", "대회", "전력분석", "관리"]);
    await w.go("plan");
    assert.match(await w.text("#tabs"), /훈련 계획 훈련 노트 피지컬/);
    assert.ok(await q.$eval("#tabbar", e => e.getBoundingClientRect().top < 80), "메뉴는 위");
    // 웹: 숨은 제목 줄의 추가 버튼은 위 칩 줄 오른쪽으로 · 홈은 두 칸 · 피지컬 오늘엔 내 지표 · 통증 칸 없음
    await w.go("video"); assert.match(await w.text("#tabAct"), /영상 추가/);
    assert.ok(await q.$eval("#tabs .seg", e => { const t = [...e.querySelectorAll(".seg-tab")], l = t[0].getBoundingClientRect().left, r = t.at(-1).getBoundingClientRect().right; return Math.abs((l + r) / 2 - innerWidth / 2) < 30; }), "웹 미니 메뉴는 가운데");
    assert.ok(await q.$eval("main .sec-head.to-head", e => getComputedStyle(e).display === "none"), "빈 줄 없음");
    await w.go("train"); assert.doesNotMatch(await w.text("main"), /내 지표|지금 아픈 곳/);
    // 웹 위 메뉴: '대회'를 누르면 바로 넘어가지 않고 아래로 펼침 → 고르면 이동 · 닫힘. 홈은 바로 이동
    await w.go("season"); assert.ok(await q.$eval("main .sched-cols > .sec:first-child", e => e.classList.contains("sched-cal")), "일정: 달력 먼저");
    await q.mouse.move(700, 600); await q.click('#tabbar [data-v="cup"]'); await q.waitForTimeout(150);
    assert.strictEqual(await q.evaluate(() => state.view), "season");
    assert.match(await w.text('#tabbar [data-v="cup"] + .nav-dd'), /경기 정산/);
    await q.click('.nav-i.open .dd-it[data-v="money"]'); await q.waitForTimeout(300);
    assert.strictEqual(await q.evaluate(() => state.view), "money"); assert.strictEqual(await q.$(".nav-i.open"), null);
    // 전력분석도 펼침(경기 · 실시간 · 시즌 · 팀별 · 리포트) · 웹 메뉴엔 '홈' 없음(로고가 홈)
    await q.mouse.move(700, 700); await q.click('#tabbar [data-v="scout"]'); await q.waitForTimeout(150);
    await q.click('.nav-i.open .dd-it[data-k="season"]'); await q.waitForTimeout(300);
    assert.deepStrictEqual(await q.evaluate(() => [state.view, sc().ltab]), ["scout", "season"]);
    assert.ok(!(await q.$eval('#tabbar [data-v="home"]', e => e.offsetParent)), "웹 메뉴에 홈 없음");
    // 마우스를 올리면 펼침 → 판으로 천천히 내려가도(사이 틈 포함) 닫히지 않음 → 메뉴 · 판 밖으로 나가면 닫힘
    const vb = await (await q.$('#tabbar [data-v="video"]')).boundingBox(), vx = vb.x + vb.width / 2;
    await q.mouse.move(vx, 500); await q.mouse.move(vx, vb.y + 10, { steps: 4 }); await q.waitForTimeout(250);
    assert.ok(await q.$('.nav-i.open [data-v="jp"]'), "올리면 펼침");
    const db = await q.$eval(".nav-i.open .nav-dd", e => e.getBoundingClientRect().bottom);
    for (let y = vb.y + 10; y < db - 4; y += 4) { await q.mouse.move(vx, y); await q.waitForTimeout(30); }
    await q.waitForTimeout(500); assert.ok(await q.$(".nav-i.open"), "판 위에선 계속 열림");
    await q.mouse.move(vx, 700, { steps: 3 }); await q.waitForTimeout(450); assert.strictEqual(await q.$(".nav-i.open"), null, "밖으로 나가면 닫힘");
    // 옆 메뉴로 옮기면 판은 그대로(등장 움직임 없이) 안의 이름만 바뀜 · 머리띠 빈 곳으로 나가도 닫힘
    const cb = await (await q.$('#tabbar [data-v="cup"]')).boundingBox();
    await q.mouse.move(vx, vb.y + 10, { steps: 3 }); await q.waitForTimeout(300);
    await q.mouse.move(cb.x + 10, cb.y + 10, { steps: 6 }); await q.waitForTimeout(20);
    assert.deepStrictEqual(await q.$eval(".nav-i.open", e => [e.querySelector(".bt").dataset.v, getComputedStyle(e.querySelector(".nav-dd")).animationName]), ["cup", "none"], "판 깜빡임 없음");
    await q.mouse.move(1000, 20, { steps: 4 }); await q.waitForTimeout(300); assert.strictEqual(await q.$(".nav-i.open"), null, "머리띠 빈 곳 = 밖");
    await w.go("home"); assert.strictEqual(await q.$$eval(".home-cols > .hc", l => l.filter(x => x.getBoundingClientRect().width > 300).length), 2, "웹 홈 두 칸");
    clean(w); await w.ctx.close();
  },
  // 메뉴 움직임(2026-11-29): 휴대폰 ≡ 메뉴 · 웹 위 메뉴 판 모두 닫을 때 바로 사라지지 않고 스르륵 → 끝나면 숨김 · 옆 메뉴로 옮길 땐 예전 판 바로 치움 · 움직임 줄이기면 바로
  async menumove(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await p.click("#amBtn"); await p.waitForTimeout(80);
    assert.ok(await p.$eval("#amenu", e => getComputedStyle(e).animationName === "amDown"), "펼치며 열림");
    await p.waitForTimeout(500); await p.click("#amBtn"); await p.waitForTimeout(60);
    assert.deepStrictEqual(await p.$eval("#amenu", e => [e.hidden, e.classList.contains("am-closing")]), [false, true], "닫을 때 바로 사라지지 않음");
    await p.waitForTimeout(600);
    assert.deepStrictEqual(await p.evaluate(() => [document.getElementById("amenu").hidden, document.documentElement.classList.contains("am-open")]), [true, false], "다 접힌 뒤 숨김");
    await p.click("#amBtn"); await p.waitForTimeout(400);
    await p.click('#amenu .am-it[data-s="practice"]'); await p.waitForTimeout(50);
    assert.strictEqual(await p.$eval("#amenu", e => e.dataset.dir), "in", "하위 메뉴는 오른쪽에서");
    await p.click("#amenu .am-back"); await p.waitForTimeout(50);
    assert.strictEqual(await p.$eval("#amenu", e => e.dataset.dir), "back", "뒤로는 왼쪽에서");
    clean(a); await a.ctx.close();
    const w = await openApp(b, "coach", { width: 1280, height: 800 }), q = w.page;
    const vis = sel => q.$eval(sel, e => getComputedStyle(e).visibility);
    await q.mouse.move(700, 600); await q.click('#tabbar [data-v="cup"]'); await q.waitForTimeout(600);
    assert.strictEqual(await vis('#tabbar [data-v="cup"] + .nav-dd'), "visible");
    await q.mouse.move(700, 700); await q.mouse.click(700, 700); await q.waitForTimeout(60);
    assert.strictEqual(await q.$(".nav-i.open"), null);
    assert.strictEqual(await vis('#tabbar [data-v="cup"] + .nav-dd'), "visible", "닫을 때 스르륵");
    await q.waitForTimeout(500); assert.strictEqual(await vis('#tabbar [data-v="cup"] + .nav-dd'), "hidden", "다 접히면 숨김");
    const vb = await (await q.$('#tabbar [data-v="video"]')).boundingBox(), cb = await (await q.$('#tabbar [data-v="cup"]')).boundingBox();
    await q.mouse.move(vb.x + 10, vb.y + 10, { steps: 3 }); await q.waitForTimeout(600);
    await q.mouse.move(cb.x + 10, cb.y + 10, { steps: 6 }); await q.waitForTimeout(20);
    assert.deepStrictEqual(await q.$eval('#tabbar [data-v="cup"] + .nav-dd', e => [getComputedStyle(e).opacity, getComputedStyle(e).visibility]), ["1", "visible"], "옆으로 옮기면 새 판 바탕은 바로(깜빡임 없음)");
    assert.strictEqual(await q.$eval('#tabbar [data-v="video"] + .nav-dd', e => getComputedStyle(e).backgroundColor), "rgba(0, 0, 0, 0)", "예전 판은 바탕 없이 글자만 빠짐");
    await q.waitForTimeout(300); assert.strictEqual(await vis('#tabbar [data-v="video"] + .nav-dd'), "hidden", "다 빠지면 숨김");
    assert.strictEqual(await vis('#tabbar [data-v="cup"] + .nav-dd'), "visible");
    clean(w); await w.ctx.close();
    // 움직임 줄이기: 바로 닫힘
    const r = await openApp(b, "coach"); await r.page.emulateMedia({ reducedMotion: "reduce" });
    await r.page.click("#amBtn"); await r.page.waitForTimeout(100); await r.page.click("#amBtn"); await r.page.waitForTimeout(30);
    assert.strictEqual(await r.page.$eval("#amenu", e => e.hidden), true, "움직임 줄이기면 바로");
    clean(r); await r.ctx.close();
  },
  // 피지컬 · 훈련 개편(2026-11-29): 이번 주(오늘 + 프로그램 합침) · 기록 칩 + 아래 창 · 훈련 계획 시간 흐름 · 훈련 노트 목록 먼저
  // 운동 동작 움짤(2026-11-29): 외부 링크 없이 직접 그린 막대 사람 SVG + 하는 법 + '이렇게 하지 않기'
  async motion(b) {
    const a = await openApp(b, "coach", { now: new Date("2026-10-26T10:00:00+09:00") }), p = a.page;
    if (process.env.DARK) await p.emulateMedia({ colorScheme: "dark" });
    // 모든 동작이 숫자 깨짐 없이 그려지고 움직임
    const bad = await p.evaluate(() => Object.keys(MO_LIB).filter(k => { const s = moSvg(k); return !/<animate /.test(s) || /NaN|undefined|Infinity/.test(s); }));
    assert.deepStrictEqual(bad, []);
    // 검토(2026-12-05): 어느 순간에도 손 · 발 · 머리가 바닥을 뚫지 않음
    const under = await p.evaluate(() => Object.keys(MO_LIB).filter(k => !MO_LIB[k].draw && moFrames(MO_LIB[k]).frames.some(f => { const J = moJoints(f, MO_LIB[k]); return [...J.leg.flat(), ...J.arm.flat(), J.hc].some(q => q[1] < -1.6); })));
    assert.deepStrictEqual(under, [], "바닥 뚫는 동작");
    // 미는 · 당기는 동작: 팔을 굽히면 팔꿈치는 어깨보다 뒤(발 쪽) — 머리 쪽으로 가면 틀린 자세
    const elbow = await p.evaluate(() => ["pushup", "kneepush", "clappush", "pikepush", "invrow"].filter(k => moFrames(MO_LIB[k]).frames.some(f => moJoints(f, MO_LIB[k]).arm.some(a => Math.hypot(a[2][0] - a[0][0], a[2][1] - a[0][1]) < 29 && a[1][0] > a[0][0] + 0.5))));
    assert.deepStrictEqual(elbow, [], "팔꿈치가 머리 쪽으로 가는 동작");
    // 검수(2026-11-29): 1년 동안 포지션 · 웨이트 경험마다 나오는 운동 + program.js 의 모든 운동 이름에 움짤과 하는 법이 다 있음
    const src = require("fs").readFileSync(ROOT + "js/program.js", "utf8"), stat = [...src.matchAll(/name:\s*"([^"]+)"/g)].map(x => x[1]);
    const miss = await p.evaluate(stat => { const out = new Set(stat), d0 = new Date("2026-02-23T12:00:00"), ps = [];
      for (const pos of ["OH", "MB", "OP", "S", "Li"]) for (const w of ["oly", "none", "basic"]) ps.push({ ...playerOf("p1"), pos, weight_exp: w });
      ps.push(playerOf("p2"));
      for (let i = 0; i < 371; i++) { const d = new Date(d0); d.setDate(d.getDate() + i); const ds = d.toISOString().slice(0, 10);
        [teamPlanOn(ds), ...ps.map(x => planOn(x, ds))].forEach(pl => pl.blocks.forEach(b => b.items.forEach(x => out.add(x.name)))); }
      const NOT = /^(통증 체크|세션 RPE|물·탄수화물|경기 사이 체온|세트 사이 체온|정규 훈련|팀 워밍업|교류전|대회|휴식|진료 먼저|서브·공격 정상|플라이오메트릭은|토스·디그|겨울 방학|서울대배|하체 · 가볍게)/;
      return [...out].filter(n => !NOT.test(n) && !(moKey(n) && exGuide(n))); }, stat);
    assert.deepStrictEqual(miss, [], "움짤 · 하는 법 없는 운동");
    // 프로그램에 나오는 운동 이름 어디에도 바깥 링크 없음
    assert.strictEqual(await p.evaluate(() => typeof exLink), "undefined");
    await a.go("train");
    const row = await p.$(`li.tap[data-act="ex"][data-n="고블릿 스쿼트"]`); assert.ok(row, "고블릿 스쿼트 줄"); await row.click(); await p.waitForTimeout(300);
    assert.ok(await p.$("#sheet:not([hidden]) .mo-box svg.mo animate"), "움짤");
    // 2D 마네킹(2026-12-04): 마디마다 살 있는 모양(몸통 · 팔다리 · 손발 · 머리) + 바닥 그림자, 먼 쪽은 옅은 묶음
    assert.ok(await p.$$eval("#sheet .mo-box svg.mo .mo-fill", l => l.length) >= 14, "마네킹 마디");
    assert.ok(await p.$("#sheet .mo-box svg.mo .mo-shadow"), "그림자");
    assert.ok(await p.$("#sheet .mo-box svg.mo g.mo-far .mo-fill"), "먼 쪽 팔다리");
    assert.match(await a.text("#sheet .ex-miss"), /이렇게 하지 않기.*뒤꿈치/);
    assert.strictEqual(await p.$$eval("#sheet a[href^='http']", l => l.length), 0, "바깥 링크 없음");
    if (process.env.SHOTDIR) { await p.waitForTimeout(900); await p.screenshot({ path: `${process.env.SHOTDIR}/motion-sheet${process.env.DARK ? "-dark" : ""}.png` }); }
    clean(a); await a.ctx.close();
  },
  // 피지컬 '이번 주' 정돈(2026-12-01): 웹은 두 칸(왼쪽 붙어 있는 요약 · 블록 순서 · 운동 시작 / 오른쪽 운동 표 이름 · 요령 · 처방) · 권장은 탭 안 · 괄호 설명은 작은 글씨
  async physlayout(b) {
    const a = await openApp(b, "coach", { width: 1440, height: 900, now: new Date("2026-10-27T10:00:00+09:00") }), p = a.page;
    await a.go("train");
    assert.ok(await p.$eval(".dv-side .run-head [data-act='runstart']", e => e.offsetParent !== null), "왼쪽 칸 운동 시작");
    assert.strictEqual(await p.$eval(".dv-side", e => getComputedStyle(e).position), "sticky", "왼쪽 칸 붙어 있음");
    assert.ok((await p.$$(".dv-index [data-act='blkgo']")).length >= 2, "블록 순서");
    assert.ok(await p.$eval(".dv-main .cue-w", e => e.offsetParent !== null), "웹은 요령 한 줄 보임");
    assert.ok(await p.$eval(".run-dock", e => getComputedStyle(e).display === "none"), "넓은 화면엔 아래 버튼 없음");
    const ws = await p.$$eval(".dayv .blk", l => [...new Set(l.map(e => Math.round(e.getBoundingClientRect().width)))]);
    assert.strictEqual(ws.length, 1, "블록 폭 모두 같음 " + ws);
    const em = await p.$eval(".pick em", e => { const r = e.getBoundingClientRect(), q = e.parentElement.getBoundingClientRect(); return r.top >= q.top && r.bottom <= q.bottom; }).catch(() => true);
    assert.ok(em, "권장이 탭 밖으로 안 나감");
    assert.strictEqual(await p.evaluate(() => rxCell({ name: "푸시업", rx: "3세트 (최대보다 2회 적게)" })), '<div class="rx">3세트<span class="rq">최대보다 2회 적게</span></div>');
    assert.strictEqual(await p.evaluate(() => rxCell({ name: "할로우 홀드 · 슈퍼맨", rx: "3×20초 · 2×10" }) + rxRest("3×20초 · 2×10", { name: "할로우 홀드 · 슈퍼맨", rx: "3×20초 · 2×10" })), '<div class="rx">20초 3세트 · 10회 2세트</div>');
    assert.deepStrictEqual(await p.evaluate(() => blkTitle({ title: "워밍업 5분" })), ["워밍업", 5]);
    clean(a); await a.ctx.close();
    const m = await openApp(b, "coach", { now: new Date("2026-10-27T10:00:00+09:00") });
    await m.go("train"); assert.ok(await m.page.$eval(".run-head", e => getComputedStyle(e).display === "none"), "휴대폰은 아래 버튼만");
    assert.ok(await m.page.$eval(".cue-w", e => getComputedStyle(e).display === "none"), "휴대폰은 요령 숨김");
    clean(m); await m.ctx.close();
  },
  // 여러 운동 묶은 줄(견갑 · 몸통 (V자 · 캣앤도그 · 밴드 Y·T)): 운동마다 움짤 칩, 누르면 바뀜
  async moparts(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("train");
    await p.evaluate(() => openSheet("견갑 · 몸통 (V자 가슴 열기 · 캣앤도그 · 밴드 Y·T)", "2분", "")); await p.waitForTimeout(200);
    assert.deepStrictEqual(await p.$$eval("#sheet .mo-parts .chip", l => l.map(x => x.textContent)), ["1 V자 가슴 열기", "2 캣앤도그", "3 밴드 Y·T"]);
    const svg = () => p.$eval("#sheet .mo-box", e => e.innerHTML);
    const s0 = await svg(); await p.click('#sheet .mo-parts [data-k="catcow"]'); await p.waitForTimeout(100);
    assert.notStrictEqual(await svg(), s0, "움짤 바뀜"); assert.ok(await p.$('#sheet .mo-parts [data-k="catcow"].on'));
    if (process.env.SHOTDIR) await p.screenshot({ path: `${process.env.SHOTDIR}/moparts.png` });
    assert.strictEqual(await p.evaluate(() => moParts("조깅 · 짧은 대시 (10m × 4)", exGuide("조깅 · 짧은 대시"))), null, "같은 움짤이면 하나");
    assert.strictEqual(await p.evaluate(() => moParts("견갑 · 몸통 (캣앤도그 · 밴드 Y·T, 통증 없는 범위)", exGuide("견갑 · 몸통")).length), 2, "이름에 있는 운동만");
    clean(a); await a.ctx.close();
  },
  // 무게 기준(2026-12-11): 피지컬은 훈련 안 탭 · '무게' → 2주 처방의 무게 운동 목록 → 운동 창에서 평소 무게 × 회 / 1RM · 처방 무게에 반영
  async wtbase(b) {
    for (const [w, tag] of [[390, "m"], [1280, "d"]]) {
      const a = await openApp(b, "player", { width: w, height: w === 390 ? 844 : 900, now: new Date("2026-10-26T10:00:00+09:00") }), p = a.page;
      if (process.env.DARK) await p.emulateMedia({ colorScheme: "dark" });
      await a.go("train"); await p.waitForTimeout(300);
      if (process.env.SHOTDIR) await p.screenshot({ path: `${process.env.SHOTDIR}/${tag}-train.png` });
      await p.click('[data-act="wtopen"]'); await p.waitForTimeout(300);
      const names = await p.$$eval("#sheet .wt-list .nm", l => l.map(x => x.textContent));
      assert.ok(names.length >= 2, "무게 운동 목록 " + names);
      if (process.env.SHOTDIR) await p.screenshot({ path: `${process.env.SHOTDIR}/${tag}-weights.png` });
      const i = names.indexOf("덤벨 벤치프레스"); assert.ok(i >= 0, "기준 있는 운동"); 
      assert.match(await p.$$eval("#sheet .wt-list .rx", (l, i) => l[i].textContent, i), /1RM 약 27kg/);
      await p.click(`#sheet .wt-list li:nth-child(${i + 1})`); await p.waitForTimeout(300);
      assert.deepStrictEqual(await p.evaluate(() => [document.getElementById("bw-kg").value, document.getElementById("bw-reps").value]), ["20", "8"], "지난 기준 채워 둠");
      const fit = await p.$eval("#baseForm", f => { const r = f.getBoundingClientRect(); return [...f.querySelectorAll("input,button")].every(e => { const q = e.getBoundingClientRect(); return q.right <= r.right + 1 && q.left >= r.left - 1; }); });
      assert.ok(fit, "입력 칸이 창 안에");
      if (process.env.SHOTDIR) { await p.$eval("#baseForm", e => e.scrollIntoView({ block: "center" })); await p.screenshot({ path: `${process.env.SHOTDIR}/${tag}-base.png` }); }
      await p.fill("#bw-kg", "24"); await p.fill("#bw-reps", "8"); await p.click('#baseForm button[type="submit"]'); await p.waitForTimeout(400);
      const row = (await a.writes("lift_sets")).at(-1)[2]; assert.deepStrictEqual([row.name, row.kg, row.reps, row.rir], ["덤벨 벤치프레스", 24, 8, 0]);
      assert.strictEqual(await p.evaluate(() => Math.round(e1rmNameMap("p2", "2026-10-26")["덤벨 벤치프레스"])), 30, "새 기준이 바로 반영");
      clean(a); await a.ctx.close();
    }
  },
  async physrec(b) {
    const a = await openApp(b, "coach", { now: new Date("2026-10-27T10:00:00+09:00") }), p = a.page;
    await a.go("train");
    assert.deepStrictEqual(await p.$$eval("#tabs .seg-tab", l => l.map(x => x.textContent.trim())), ["훈련 계획", "훈련 노트", "피지컬"], "피지컬은 훈련 안 탭");
    assert.strictEqual(await a.text(".dv-title"), "맨몸 상체"); assert.match(await a.text(".dv-date"), /10월 27일 \(화\) 오늘/);
    assert.ok(await p.$(".run-dock [data-act='runstart']"), "운동 시작은 아래 붙음");
    assert.ok(await p.$eval(".dv-title", e => getComputedStyle(e).fontWeight === "700"), "날짜 머리 굵기");
    // 관리자 바꾸기(백스쿼트 → 고블릿 스쿼트): 워밍업 줄은 '고블릿 스쿼트 워밍업', 한 블록에 같은 이름 두 줄 없음
    const nm = await p.evaluate(() => planOn(playerOf("p1"), "2026-10-26").blocks.map(b => b.items.map(x => x.name)));
    assert.ok(nm.every(l => new Set(l).size === l.length), JSON.stringify(nm)); assert.ok(nm.flat().includes("고블릿 스쿼트 워밍업"));
    // 처방 손보기(2026-11-29): 정규 훈련 없는 수요일(10/28)에 하체 웨이트 또 안 함(월요일과 48시간 안) · 블록마다 분 · 하체 날 75분 안 · 근력·파워 주 맨몸 상체 날 컨디셔닝
    const wk = await p.evaluate(() => { const pl = playerOf("p1"), f = d => planOn(pl, d); return { wed: f("2026-10-28").slot, mon: f("2026-10-26").minutes, mins: f("2026-10-26").blocks.every(b => b.min > 0), cond: f("2026-10-27").blocks.some(b => b.key === "cond"), drop: f("2026-10-26").blocks.flatMap(b => b.items).some(x => /드롭 점프/.test(x.name)) }; });
    assert.notStrictEqual(wk.wed, "gymA"); assert.ok(wk.mon <= 75 && wk.mins, JSON.stringify(wk)); assert.ok(wk.cond, "컨디셔닝"); assert.ok(!wk.drop, "포지션 점프 있는 날 드롭 점프 없음");
    // 기록 없앰(2026-12-11): RPE 탭 · 훈련 후 통증 체크 · 세션 RPE 줄 없음
    assert.strictEqual(await p.$(".rpe-tap"), null, "RPE 탭 없음");
    assert.ok(await p.evaluate(() => { const pl = playerOf("p1"); return [...Array(14)].every((_, i) => planOn(pl, dAdd("2026-10-26", i)).blocks.every(b => b.items.every(x => !/^(통증 체크|세션 RPE)/.test(x.name)))); }), "기록 줄 없음");
    // 무게 기준: 평소 무게 × 회 → 추정 1RM, 2주마다 자동 증량(상체 +2.5% · 하체 +4%, 6번까지)
    const pr = await p.evaluate(() => [26, 27, 41].map(n => Math.round(e1rmNameMap("p2", dAdd("2026-10-24", n))["덤벨 벤치프레스"] * 100) / 100));
    assert.deepStrictEqual(pr, [27.33, 27.33, 28], "2주마다 덤벨 벤치 +2.5%");
    assert.strictEqual(await p.evaluate(() => Math.round(e1rmNameMap("p2", "2027-12-01")["덤벨 벤치프레스"] * 100) / 100), 30.67, "12주 뒤엔 멈춤");
    assert.strictEqual(await p.evaluate(() => e1rmOf(100, 1, 0)), 100, "1RM은 그대로");
    await p.click('[data-act="wtopen"]'); await p.waitForTimeout(300);
    assert.match(await a.text("#sheet .wt-list"), /백스쿼트|고블릿/, "무게 기준 목록");
    await p.click("#sheet .wt-list li"); await p.waitForTimeout(300);
    assert.ok(await p.$("#sheet #baseForm"), "운동 창에 무게 기준");
    await p.click('#baseForm input[value="one"]'); assert.ok(await p.$eval("#baseForm .bw-reps", e => getComputedStyle(e).visibility === "hidden"), "1RM이면 회 숨김");
    await p.fill("#bw-kg", "100"); await p.click('#baseForm button[type="submit"]'); await p.waitForTimeout(400);
    const bw = (await a.writes("lift_sets")).at(-1)[2]; assert.deepStrictEqual([bw.date, bw.kg, bw.reps, bw.rir], ["2026-10-27", 100, 1, 0]);
    assert.ok(await p.$eval("#sheet", e => e.hidden), "저장하면 닫힘");
    await p.click('.day[data-d="6"]'); await p.waitForTimeout(200);
    assert.strictEqual(await a.text(".dv-title"), "휴식"); assert.doesNotMatch(await a.text(".dayv .blocks"), /^휴식/, "'휴식 —' 줄 없음");
    await a.go("home"); await a.go("plan"); assert.strictEqual(await p.evaluate(() => document.querySelector("#tabs .seg-tab.on").textContent.trim()), "피지컬", "예전 plan 주소도 같은 화면");
    await p.click('.day[data-d="6"]'); await a.go("home"); await p.evaluate(() => go("train")); await p.waitForTimeout(200); assert.match(await a.text(".dv-date"), /10월 27일/, "메뉴로 다시 들어오면 오늘");
    // 예전 기록 주소(#rec)는 피지컬로
    await p.evaluate(() => { location.hash = "rec"; }); await p.waitForTimeout(300);
    assert.notStrictEqual(await p.evaluate(() => state.view), "rec");
    assert.strictEqual(await p.evaluate(() => typeof viewRec), "undefined", "기록 화면 없음");
    clean(a); await a.ctx.close();
    // 훈련 계획: 보기 = 시작 시각 흐름, 편집은 따로 · 훈련 노트: 목록 먼저, 쓰기는 아래 창
    const c = await openApp(b, "coach"), q = c.page;
    await c.go("practice"); await q.click(".pr-day:not(.past)"); await q.waitForTimeout(200);
    await q.click('[data-act="prnew"][data-k="tpl"]'); await q.waitForTimeout(300);
    assert.ok(await q.$(".pr-list .bx"), "편집 화면"); await q.click('[data-act="predit"]'); await q.waitForTimeout(200);
    const times = await q.$$eval(".pr-tl .tl-t", l => l.map(x => x.textContent));
    assert.strictEqual(times[0], "18:00"); assert.strictEqual(times[1], "18:20"); assert.strictEqual(await q.$(".pr-tl .bx"), null, "보기엔 ✕ 없음");
    await c.go("notes"); assert.strictEqual(await q.$("main #noteForm"), null);
    await q.click('[data-act="noteopen"]'); await q.waitForTimeout(200);
    await q.fill("#nt-body", "리시브 발 먼저"); await q.click('#noteForm button[type="submit"]'); await q.waitForTimeout(500);
    assert.ok((await c.writes("training_notes")).length, "노트 저장");
    clean(c); await c.ctx.close();
  },
  // 훈련 계획: 기본 틀이 드릴 목록 이름과 맞고, 드릴 설명이 뜸
  // 일본 고교식 피지컬 (2026-11-29): 정규 훈련 날 보강 운동 · 발목 보호대 · 매일 유연성 · 맨몸 하체 민첩성 · 볼 많은 주 점프 줄임 · 연속 점프 RSI
  async jpphys(b) {
    const a = await openApp(b, "coach"), p = a.page;
    const r = await p.evaluate(() => {
      const pl = playerOf("p1"), d = iso(today()), c = ctxFor(pl, d);
      const team = slotPlan(c, "team", 1, {}), li = slotPlan(ctxFor({ ...pl, pos: "Li" }, d), "team", 1, {}), taper = slotPlan(c, "team", 5, {});
      const keys = s => slotPlan(c, s, 1, {}).blocks.map(x => x.key);
      const bwL = slotPlan(c, "bwL", 1, {}).blocks.flatMap(x => x.items.map(i => i.name));
      const busy = slotPlan(c, "gymA", 1, { ballDays: 3 }), calm = slotPlan(c, "gymA", 1, { ballDays: 2 });
      const sets = pl => pl.blocks.filter(x => x.key === "plyo").flatMap(x => x.items).map(i => i.rx).join("|");
      const rsiLow = slotPlan({ ...c, test: { ...(c.test || {}), rsi: 1.2 } }, "gymA", 1, {}).blocks.flatMap(x => x.items).find(i => i.name === "포고 점프");
      return { hok: (team.blocks.find(x => x.key === "hokyo") || {}).title, hokT: (taper.blocks.find(x => x.key === "hokyo") || {}).title, order: team.blocks.map(x => x.key).join(","),
        brace: team.notes.join("|"), liBrace: li.notes.join("|"), flex: ["gymA", "gymB", "bwU", "bwL"].map(s => keys(s).includes("flex")), agil: bwL.some(n => /민첩성/.test(n)),
        busy: busy.notes.join("|"), calm: calm.notes.join("|"), bs: sets(busy), cs: sets(calm), rsi: rsiLow && rsiLow.mod, warm: WARMUP.map(x => x.name).join("|") };
    });
    assert.equal(r.hok, "보강 운동 10분"); assert.match(r.hokT, /5분/, "대회 주 보강 운동 5분");
    assert.ok(r.order.indexOf("team") < r.order.indexOf("hokyo") && !r.order.includes("after"), "정규 훈련 → 보강 운동 (훈련 후 기록 줄 없음)");
    assert.ok(/발목 (보호대|테이핑)/.test(r.brace), "발목 보호대 권장"); assert.ok(!/보호대/.test(r.liBrace), "리베로는 보호대 안내 없음");
    assert.deepStrictEqual(r.flex, [true, true, true, true], "피지컬 날마다 유연성 5분");
    assert.ok(r.agil, "맨몸 하체 민첩성");
    assert.match(r.busy, /볼 연습 많은 주/); assert.ok(!/볼 연습 많은 주/.test(r.calm)); assert.notStrictEqual(r.bs, r.cs, "볼 많은 주 점프 세트 줄임");
    assert.strictEqual(r.rsi, "탄성 보완");
    assert.match(r.warm, /고관절 스윙/); assert.match(r.warm, /견갑 · 몸통/);
    clean(a); await a.ctx.close();
  },
  async practice(b) {
    const L = require("../js/library.js"), names = new Set(L.DRILL_LIB.map(x => x.n));
    for (const blk of L.PRACTICE_TEMPLATE()) for (const g of blk.groups) for (const d of g.drills) assert.ok(names.has(d.n), `기본 틀에 없는 드릴: ${d.n}`);
    assert.strictEqual(names.size, L.DRILL_LIB.length, "드릴 이름 중복");
    for (const c of ["기초", "9인제"]) assert.ok(L.DRILL_LIB.filter(x => x.c === c).length >= 5, c + " 드릴");
    assert.ok(L.PRACTICE_TEMPLATE()[2].groups.find(g => g.name === "미들").drills.some(d => /속공/.test(d.n)), "미들 레셉션 시간에 속공 타이밍");
    for (const x of L.DRILL_LIB) assert.ok(L.DRILL_SRC[x.src], `출처 없음: ${x.n}`);
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("practice"); await p.click(".pr-day:not(.past)"); await p.waitForTimeout(200);
    await p.click('[data-act="prnew"][data-k="tpl"]'); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => document.querySelectorAll(".pr-blk").length), L.PRACTICE_TEMPLATE().length);
    assert.ok(await p.evaluate(() => DRILL_LIB.every(x => !/출처/.test(drillInfoHtml(x)))), "드릴 설명에 출처 안 보임");
    // 기본 틀은 정규 훈련 18:00–22:00 을 꽉 채움 (빈 시간 알림 없음, 보기 흐름 끝 22:00)
    assert.strictEqual(L.PRACTICE_TEMPLATE().reduce((s, x) => s + x.minutes, 0), 240, "기본 틀 240분");
    assert.ok(!(await p.$(".pr-gap")), "꽉 채우면 빈 시간 알림 없음");
    await p.click('[data-act="predit"]'); await p.waitForTimeout(300);
    assert.strictEqual(await p.evaluate(() => [...document.querySelectorAll(".pr-tl .tl-t")].at(-1).textContent), "22:00");
    // 블록을 빼면 빈 시간 알림
    await p.click('[data-act="predit"]'); await p.waitForTimeout(300);
    await p.evaluate(() => prSave(prDateNow(), x => { x.blocks.pop(); })); await p.waitForTimeout(300);
    assert.match(await p.innerText(".pr-gap"), /21:50 종료 · 22:00까지 10분 남음/);
    await p.click('[data-act="prfit"]'); await p.waitForTimeout(300);
    assert.ok(!(await p.$(".pr-gap")), "채우면 알림 사라짐");
    assert.match(await p.innerText(".pr-list .pr-blk:last-child"), /게임형[\s\S]*85분/);
    // 그날 시간이 2시간이면 기본 틀이 그 길이에 맞춰짐
    assert.strictEqual(await p.evaluate(() => { const d = prDateNow(); state.ptimes[d] = { start: "19:00", end: "21:00" }; return prFit(PRACTICE_TEMPLATE(), d).reduce((s, x) => s + x.minutes, 0); }), 175, "게임형은 10분 아래로 안 줄임 (넘치면 알림)");
    assert.strictEqual(await p.evaluate(() => { const d = prDateNow(); state.ptimes[d] = { start: "18:00", end: "21:30" }; return prFit(PRACTICE_TEMPLATE(), d).reduce((s, x) => s + x.minutes, 0); }), 210);
    clean(a); await a.ctx.close();
  },
  // 년차: 명단에 년차 칸, 설정에서 년차 저장 (club_year 숫자)
  // 휴대폰 · 설치한 앱 글자 한 단계 작게(큰 날짜 · 구역 제목 · 이름 · 설명 차이는 그대로), 웹은 그대로
  async phonefont(b) {
    const fs = async a => a.page.evaluate(() => { const g = s => { const e = document.querySelector(s); return e ? parseFloat(getComputedStyle(e).fontSize) : 0; }; return { body: g("body"), d: g(".hh-d"), h3: g(".notices h3"), b: g(".mv-n > b") }; });
    const m = await openApp(b, "coach"), mf = await fs(m);
    assert.deepStrictEqual(mf, { body: 14, d: 68, h3: 17.5, b: 15 }, JSON.stringify(mf));
    assert.ok(mf.d > mf.h3 && mf.h3 > mf.b, "크기 차이"); clean(m); await m.ctx.close();
    const d = await openApp(b, "coach", { width: 1200, height: 900 }), df = await fs(d);
    assert.strictEqual(df.d, 96); assert.strictEqual(df.h3, 20); await d.ctx.close();
  },
  // 처음 로그인 소개 카드: 새 계정(intro_seen false)만 한 번, 넘기기 · 시작 · 건너뛰기, 본 뒤 다시 안 뜸
  async intro(b) {
    const old = await openApp(b, "player");
    assert.strictEqual(await old.page.$("#intro"), null, "이미 본 계정은 안 뜸"); clean(old); await old.ctx.close();
    for (const [w, h] of [[390, 844], [1200, 900]]) {
      const a = await openApp(b, "player", { width: w, height: h, init: () => { window.__intro = 1; } }), p = a.page;
      await p.evaluate(() => { window.__rpc = []; const o = sb.rpc.bind(sb); sb.rpc = (n, x) => { window.__rpc.push(n); return o(n, x); }; });
      assert.ok(await p.isVisible("#intro .intro"), "소개 카드");
      assert.deepStrictEqual(await p.$$eval("#intro .intro-s h2", l => l.map(x => x.textContent)), ["홈", "일정", "훈련", "영상", "대회", "전력분석", "설정"]);
      assert.ok(await p.$$eval("#intro .intro-l li", l => l.length) >= 16, "기능마다 설명 줄");
      assert.ok(!(await p.textContent("#intro .intro-track")).includes("일정 관리"), "부원은 일정 관리 줄 없음");
      assert.ok(await p.$$eval("#intro .intro-s", l => l.every(s => s.scrollHeight <= s.clientHeight + 1 && s.scrollWidth <= s.clientWidth + 1)), "장마다 스크롤 없이 다 보임");
      assert.ok(await p.$$eval("#intro .intro-pic", l => l.length === 7 && l.every(s => s.scrollHeight <= s.clientHeight + 1 && s.scrollWidth <= s.clientWidth + 1)), "그림이 칸 안에");
      const box = await p.$eval("#intro .intro", e => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
      if (w === 390) assert.ok(box[0] >= 370 && box[1] === 844, "휴대폰은 화면 전체 " + box); else assert.ok(box[0] === 480 && box[1] < 900, "웹은 가운데 카드");
      if (process.env.DARK) await p.emulateMedia({ colorScheme: "dark" });
      const shot = async n => { if (process.env.SHOTDIR) await p.screenshot({ path: path.join(process.env.SHOTDIR, `intro-${w === 390 ? "phone" : "web"}-${n}${process.env.DARK ? "-dark" : ""}.png`) }); };
      await p.waitForTimeout(400); await shot(1);
      for (let i = 0; i < 6; i++) { await p.click("#intro .intro-next"); await p.waitForTimeout(350); await shot(i + 2); }
      assert.strictEqual(await p.textContent("#intro .intro-next"), "시작");
      assert.strictEqual(await p.$$eval("#intro .intro-dots .on", l => l.length), 1);
      const vis = await p.$eval('#intro .intro-s[aria-hidden="false"]', e => { const r = e.getBoundingClientRect(); return Math.round(r.left); });
      assert.ok(vis >= 0 && vis < w, "마지막 장이 보임");
      // 닫기 · 시작 = 이번만 (저장 없음, 이번 화면에선 다시 안 뜸)
      if (w === 390) await p.click("#intro .intro-next"); else await p.click("#intro .intro-skip");
      await p.waitForTimeout(300);
      assert.strictEqual(await p.$("#intro"), null, "닫힘");
      assert.deepStrictEqual(await p.evaluate(() => window.__rpc), [], "이번만 닫으면 저장 안 함");
      await p.evaluate(() => render()); await p.waitForTimeout(100);
      assert.strictEqual(await p.$("#intro"), null, "같은 화면에선 다시 안 뜸");
      // 앱을 다시 열면 또 뜸 → 다시 보지 않기
      await p.evaluate(() => { intro.on = false; render(); }); await p.waitForTimeout(200);
      assert.ok(await p.isVisible("#intro .intro-never"), "다시 열면 또 뜸");
      await p.click("#intro .intro-never"); await p.waitForTimeout(300);
      assert.strictEqual(await p.$("#intro"), null, "닫힘");
      assert.deepStrictEqual(await p.evaluate(() => window.__rpc), ["intro_done"], "다시 보지 않기 = 저장");
      await p.evaluate(() => { intro.on = false; render(); }); await p.waitForTimeout(100);
      await p.evaluate(() => render()); await p.waitForTimeout(100);
      assert.strictEqual(await p.$("#intro"), null, "다시 안 뜸");
      clean(a); await a.ctx.close();
    }
    // 관리자는 다시 보지 않기 뒤에도 설정 → 소개 카드로 언제든, 부원은 버튼 없음
    const k = await openApp(b, "coach"), kp = k.page;
    assert.strictEqual(await kp.$("#intro"), null);
    await kp.evaluate(() => openSettings()); await kp.waitForTimeout(200);
    await kp.click('[data-act="introshow"]'); await kp.waitForTimeout(300);
    assert.ok(await kp.isVisible("#intro .intro"), "관리자 소개 카드 다시 보기");
    assert.deepStrictEqual(await kp.$$eval("#intro .intro-s h2", l => l.map(x => x.textContent)), ["홈", "일정", "훈련", "영상", "대회", "전력분석", "관리", "설정"], "관리자는 관리 장까지");
    for (const [w, h] of [[360, 660], [320, 568], [1200, 700]]) { // 작은 화면에서도 안 잘림
      await kp.setViewportSize({ width: w, height: h }); await kp.waitForTimeout(100);
      assert.ok(await kp.$$eval("#intro .intro-s", l => l.every(s => s.scrollHeight <= s.clientHeight + 1 && s.scrollWidth <= s.clientWidth + 1)), "작은 화면 " + w + "×" + h);
      if (process.env.SHOTDIR) await kp.screenshot({ path: path.join(process.env.SHOTDIR, `intro-small-${w}.png`) });
    }
    await kp.setViewportSize({ width: 390, height: 844 });
    assert.ok((await kp.textContent("#intro .intro-track")).includes("일정 관리"));
    if (process.env.SHOTDIR) { await kp.evaluate(() => introGo(6)); await kp.waitForTimeout(400); await kp.screenshot({ path: path.join(process.env.SHOTDIR, "intro-coach-7.png") }); }
    await kp.click("#intro .intro-skip"); await kp.waitForTimeout(300);
    assert.strictEqual(await kp.$("#intro"), null); clean(k); await k.ctx.close();
    const m2 = await openApp(b, "player"); await m2.page.evaluate(() => openSettings()); await m2.page.waitForTimeout(200);
    assert.strictEqual(await m2.page.$('[data-act="introshow"]'), null, "부원은 없음"); clean(m2); await m2.ctx.close();
    // 저장본(이 기기 화면 자료)으로 먼저 그린 뒤 프로필을 받아도 뜸 — 화면이 같아 다시 그리기를 건너뛸 때
    const c = await openApp(b, "player", { init: () => { window.__intro = 1; } }), q = c.page;
    await q.evaluate(() => { introEnd(true); lsDel(INTRO_KEY()); state.introSeen = false; intro.on = false; render(true); });
    await q.waitForTimeout(300);
    assert.ok(await q.isVisible("#intro .intro"), "다시 그리기를 건너뛰어도 뜸");
    clean(c); await c.ctx.close();
  },
  async nyear(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("roster");
    const head = await p.$$eval("table.roster thead th", l => l.map(x => x.textContent));
    assert.ok(head.includes("년차") && !head.includes("학년"), "명단 머리 년차");
    assert.match(await p.innerText("table.roster tbody"), /최수혁[\s\S]*4년차/, "최수혁 4년차");
    await p.evaluate(() => { window.__rpc = []; const o = sb.rpc.bind(sb); sb.rpc = (n, x) => { window.__rpc.push([n, x]); return o(n, x); }; openSettings(); });
    await p.waitForTimeout(200);
    assert.strictEqual(await p.inputValue("#pr-ny"), "4");
    await p.fill("#pr-ny", "5"); await p.click('#profileForm button[type="submit"]'); await p.waitForTimeout(500);
    const r = (await p.evaluate(() => window.__rpc)).find(x => x[0] === "update_my_profile");
    assert.ok(r, "저장"); assert.strictEqual(r[1].info.club_year, 5); assert.ok(!("year" in r[1].info), "학년 안 보냄");
    assert.strictEqual(await p.evaluate(() => [normNy("3년차"), normNy(""), normNy("12")].join()), "3,,");
    clean(a); await a.ctx.close();
  },
  // 1년차 = 전력분석 담당 기본(저장 안 함, 2년차면 빠짐) · 명단 아래 운영진 칸 없음
  async firstyear(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("roster");
    assert.ok(!/운영진/.test(await a.text("main")), "운영진 칸 없음");
    assert.ok(!/전력분석 담당/.test(await a.text("table.roster tbody")), "년차 없으면 직책 없음");
    await p.evaluate(() => { state.players.p2.ny = 1; render(); }); await p.waitForTimeout(300);
    assert.match(await a.text("table.roster tbody"), /홍길동.*전력분석 담당/, "1년차 전력분석");
    await p.click('[data-act="pedit"][data-pid="p2"]'); await p.waitForTimeout(300);
    await p.fill("#pf-ny", "1");
    assert.ok(await p.$eval('input[name="pf-t"][value="analyst"]', e => e.checked && !e.disabled), "고치기 칸 기본 체크 · 뺄 수 있음");
    await p.evaluate(() => { window.__rpc = []; const o = sb.rpc.bind(sb); sb.rpc = (n, x) => { window.__rpc.push([n, x]); return o(n, x); }; document.querySelector('input[name="pf-t"][value="analyst"]').checked = false; });
    if (!(await p.isChecked("#hf-consent"))) await p.check("#hf-consent");
    await p.click('#playerForm button[type="submit"]'); await p.waitForTimeout(500);
    const up = (await a.writes("players")).map(x => JSON.stringify(x)).join();
    assert.match(up, /"analyst_off":true/, "빼면 analyst_off 저장");
    assert.ok(!(await p.evaluate(() => window.__rpc)).some(x => x[0] === "set_member_titles"), "titles엔 저장 안 함");
    assert.ok(await p.evaluate(() => titlesOf({ ny: 1, analystOff: true, titles: [] }).length === 0 && titlesOf({ ny: 1, titles: [] }).join() === "analyst"), "뺀 1년차는 없음");
    assert.ok(await p.evaluate(() => titlesOf({ ny: 2, titles: [] }).length === 0 && titlesOf({ ny: 2, titles: ["analyst"] }).join() === "analyst"), "2년차는 직접 맡긴 것만");
    clean(a); await a.ctx.close();
    const m = await openApp(b, "player"), q = m.page;
    assert.ok(!(await q.evaluate(() => can("analysis"))), "년차 없는 부원은 권한 없음");
    clean(m); await m.ctx.close();
  },
  // 여자부는 키 · 몸무게 각각 비공개 → 칸 비우고 저장 안 함 (비공개 먼저 저장)
  async bodypriv(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await p.evaluate(() => openSettings()); await p.waitForTimeout(200);
    assert.strictEqual(await p.$("#pr-h-priv"), null, "남자부엔 비공개 없음");
    await p.evaluate(() => { closeSettings(); TEAM.id = "women"; window.__rpc = []; const o = sb.rpc.bind(sb); sb.rpc = (n, x) => { window.__rpc.push([n, x]); return o(n, x); }; openSettings(); });
    await p.waitForTimeout(200);
    assert.ok(await p.$("#pr-h-priv") && await p.$("#pr-w-priv"), "키 · 몸무게 비공개 칸");
    await p.fill("#pr-h", "170"); await p.check("#pr-h-priv");
    assert.ok(await p.$eval("#pr-h", e => e.disabled && e.value === "" && e.placeholder === "비공개"), "키 칸 잠김");
    assert.ok(!(await p.$eval("#pr-w", e => e.disabled)), "몸무게는 그대로");
    await p.click('#profileForm button[type="submit"]'); await p.waitForTimeout(500);
    const r = await p.evaluate(() => window.__rpc), hi = r.findIndex(x => x[0] === "set_height_private"), ui = r.findIndex(x => x[0] === "update_my_profile");
    assert.ok(hi >= 0 && ui > hi, "비공개 먼저 저장"); assert.strictEqual(r[hi][1].on_, true); assert.strictEqual(r[ui][1].info.height, "");
    clean(a); await a.ctx.close();
  },
  // 부상 · 통증 · 운동 강도 없앰(2026-12-17): 홈 통증 체크 · 설정 부상 · 부원 고치기 통증 · 부상 칸 · 운동 기록 알림 없음, 피지컬은 통증 · 부상 기록과 상관없이 같은 처방
  async nohealth(b) {
    const DEC = new Date("2026-12-09T10:00:00+09:00");
    const a = await openApp(b, "player", { now: DEC }), p = a.page;
    await a.go("home");
    assert.strictEqual(await p.$(".td-pain"), null, "홈 통증 체크 없음");
    assert.doesNotMatch(await a.text("main"), /통증|부상/);
    await p.evaluate(() => openSettings()); await p.waitForTimeout(300);
    assert.strictEqual(await p.$("#mi-inj"), null, "설정 부상 칸 없음");
    assert.strictEqual(await p.$("#pu-e"), null, "운동 기록 알림 없음");
    assert.doesNotMatch(await p.evaluate(() => document.body.innerText), /부상|통증|RPE/);
    assert.strictEqual(await p.evaluate(() => typeof openPainMonth + typeof injuryEditor + typeof painRows + typeof effectiveModules), "undefinedundefinedundefinedundefined");
    clean(a); await a.ctx.close();
    const c = await openApp(b, "coach"), q = c.page;
    // 가짜 표의 p2: 무릎 통증 · 무릎 재활 중 · 손가락 부상 → 처방은 기록 없는 것과 같음
    const r = await q.evaluate(() => { const pl = playerOf("p2"), out = [];
      for (let i = 0; i < 28; i++) { const d = dAdd("2026-10-26", i), x = planOn(pl, d); state.health.p2 = {}; const y = planOn(pl, d); state.health.p2 = undefined;
        out.push([JSON.stringify(x.blocks) === JSON.stringify(y.blocks), JSON.stringify([x.title, x.notes, x.blocks])]); }
      return out; });
    assert.ok(r.every(x => x[0]), "통증 · 부상 기록과 상관없음");
    assert.ok(r.every(x => !/통증|재활|부상 이력|RPE|발목 테이핑/.test(x[1])), "처방에 통증 · 재활 · RPE 없음");
    await c.go("roster"); await q.click('[data-act="pedit"][data-pid="p2"]'); await q.waitForTimeout(300);
    assert.strictEqual(await q.$(".pf-health"), null, "부원 고치기 통증 · 부상 칸 없음");
    assert.doesNotMatch(await c.text("main"), /통증|부상|발목 다친/);
    clean(c); await c.ctx.close();
  },
  // 홈 투표: 공지와 따로 한 카드 · 공지 다음 · 응답한 투표도 접지 않고 그대로(내 답 보임)
  async homevotes(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await a.go("home");
    const h = await p.evaluate(() => homeVotesHtml({ todo: [{ d: "2026-11-07", todo: true, html: "<b>가</b>" }], done: [{ d: "2026-11-08", todo: false, html: "<b>나</b> 참" }] }));
    assert.ok(/가[\s\S]*나[\s\S]*참/.test(h) && !/details/.test(h), "응답한 투표도 펼쳐서");
    assert.strictEqual(await p.$(".notices .mv-done"), null, "접는 칸 없음");
    assert.strictEqual(await p.$$eval(".home-votes .nt-vote .mv-row", l => l.length), 3, "투표 카드");
    if (process.env.SHOTDIR) await p.screenshot({ path: process.env.SHOTDIR + "/homevotes.png", fullPage: true });
    clean(a); await a.ctx.close();
  },
  // 팀 영상 연도 · 남녀부 함께 (보이는 범위는 DB 정책)
  async vidyear(b) {
    const a = await openApp(b, "coach"), p = a.page;
    await p.evaluate(() => openVidForm());
    await p.fill("#vd-url", "https://www.youtube.com/playlist?list=PLtest000000000001"); await p.fill("#vd-title", "2025 경기");
    await p.fill("#vd-year", "2025"); await p.check("#vd-both");
    await p.click('#vidForm button[type="submit"]'); await p.waitForTimeout(500);
    const w = (await a.writes("videos")).find(x => x[1] === "insert");
    assert.ok(w, "저장"); assert.strictEqual(w[2].year, 2025); assert.strictEqual(w[2].both_teams, true);
    // 연도 먼저 · 같은 해는 최근 업데이트 순(옛 재생목록이 최근에 업데이트돼도 아래)
    const order = await p.evaluate(() => { state.videos = [{ id: "a", kind: "playlist", cat: "match", title: "2024 옛날", yt: "PLa", year: 2024 }, { id: "b", kind: "playlist", cat: "match", title: "2026 대회", yt: "PLb", year: 2026 }, { id: "c", kind: "playlist", cat: "practice", title: "2026 훈련", yt: "PLc", year: 2026 }];
      state.ytUpd = { a: { updated: "2026-11-30" }, b: { updated: "2026-10-01" }, c: { updated: "2026-11-20" } }; ytUpdAt = Date.now(); state.vidCat = "all"; state.dirty = false; location.hash = "#video"; render();
      return [...document.querySelectorAll(".vid-head[data-id]")].map(h => h.dataset.id).join(); });
    assert.strictEqual(order, "c,b,a");
    // 연도 없으면 제목 맨 앞 해 · 그것도 없으면 유튜브 업데이트 날짜의 해, 제목은 연도로 시작
    assert.deepStrictEqual(await p.evaluate(() => [vidYearFix("경기", 2024), vidYearFix("2025 교류전", null), vidYearFix("훈련", null)]), [{ title: "2024 경기", year: 2024 }, { title: "2025 교류전", year: 2025 }, { title: "훈련", year: null }]);
    await p.evaluate(async () => { state.videos = [{ id: "n", kind: "playlist", cat: "camp", title: "전지훈련", yt: "PLn", year: null }]; state.ytUpd = { n: { updated: "2025-07-01" } }; await vidAutoYear(); });
    const u = (await a.writes("videos")).filter(x => x[1] === "update").at(-1);
    assert.ok(u && u[2].year === 2025 && u[2].title === "2025 전지훈련", "업데이트 날짜로 연도");
    clean(a); await a.ctx.close();
  },
  // 2027-01-01부터 2026(시험 운영) 기록은 안 보임 · 관리자만 설정에서 다시 봄 · 부원은 못 켬
  async vacjoint(b) { // 방학 합동 자율 훈련(남녀부 함께 · 월 수 목 금) + 대회 전 필참
    const a = await openApp(b, "coach", { now: new Date("2026-12-16T10:00:00+09:00"), }), p = a.page;
    await p.evaluate(async () => { __db.joint_votes = [{ date: "2026-12-16", team_id: "women", name: "김여울", going: true, mode: null, at_time: null }, { date: "2026-12-17", team_id: "women", name: "박나래", going: false, mode: null, at_time: null }]; await loadAll(true); });
    await p.waitForTimeout(800);
    const r = await p.evaluate(() => ({
      ens: (window.__rpcs || []).filter(x => x[0] === "joint_ensure").map(x => x[1].ds)[0] || [],
      opens: Object.keys(state.opens).sort(), lab: openLabel(state.opens["2026-12-16"][0]),
      tue: infoOn("2026-12-15").slot === "team" && !infoOn("2026-12-15").teamOff, wedTeam: isTeamDay(infoOn("2026-12-16")),
      before: vacOn("2026-12-14"), due: voteDue("2026-12-23", state.opens["2026-12-23"][0]).toISOString(),
    }));
    assert.deepStrictEqual(r.ens.slice(0, 6), ["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-21", "2026-12-23", "2026-12-24"], "월 · 수 · 목 · 금만");
    assert.ok(r.opens.includes("2026-12-16") && !r.opens.includes("2026-12-22") && !r.opens.includes("2026-12-19"), "만든 날 자율 훈련");
    assert.match(r.lab, /남녀 합동/); assert.ok(!r.tue && !r.wedTeam, "방학엔 정규 훈련 없음"); assert.strictEqual(r.before, null, "종강 전은 방학 아님");
    assert.strictEqual(r.due, "2026-12-20T15:00:00.000Z", "마감은 전주 일요일(늦게 만들어져도)");
    // 다른 팀 참석 수 · 이름
    await a.go("sched"); await p.waitForTimeout(300);
    // 360px 휴대폰: 날짜가 넓어도(12/28 (월)) '취소'가 다음 줄로 안 밀림
    await p.setViewportSize({ width: 360, height: 780 }); await p.waitForTimeout(200);
    const wrap = await p.evaluate(() => [...document.querySelectorAll(".op-list li")].map(li => { const a = li.querySelector(".num").getBoundingClientRect(), b = li.querySelector('[data-act="delopen"]').getBoundingClientRect(); return b.top < a.bottom && b.bottom > a.top && b.right <= innerWidth; }));
    assert.ok(wrap.length && wrap.every(Boolean), "자율 훈련 줄 취소 버튼 같은 줄");
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(200);
    const li = await p.evaluate(() => { const s = attendLi({ date: "2026-12-16", open: state.opens["2026-12-16"][0] }, playerOf(state.myPid)); return s; });
    assert.match(li, /참석 1/);
    if (/data-act="attwho"/.test(li)) { await p.evaluate(() => openAttWho("2026-12-16", state.opens["2026-12-16"][0].id)); assert.match(await a.text("#sheet"), /김여울/); await p.evaluate(() => { document.getElementById("sheet").hidden = true; document.body.classList.remove("noscroll"); }); } else assert.match(li, /김여울/);
    const who = await p.evaluate(() => voteWhoHtml("open", state.opens["2026-12-17"][0].id));
    assert.match(who, /<em>여<\/em>박나래/);
    // 대회 전 필참: 2027-01-20 대회 2주 전부터 그 학기 정규 훈련 요일(남자부 2학기 수 · 금) → 합동 자율 없음
    const m = await p.evaluate(() => { state.events.push({ id: "x", name: "신년배", kind: "major", start: "2027-01-20", end: "2027-01-20", must: null });
      const o = { wed6: isTeamDay(infoOn("2027-01-06")), tue: isTeamDay(infoOn("2027-01-12")), mon11: isTeamDay(infoOn("2027-01-11")), fri15: isTeamDay(infoOn("2027-01-15")), j11: vacJointOn("2027-01-11"), j4: vacJointOn("2027-01-04"), must: vacOn("2027-01-11").must };
      state.events.at(-1).must = 1; o.one11 = isTeamDay(infoOn("2027-01-11")); o.one13 = isTeamDay(infoOn("2027-01-13"));
      state.events.at(-1).must = 2; state.events.at(-1).mdays = [0, 3]; o.pick = [isTeamDay(infoOn("2027-01-11")), isTeamDay(infoOn("2027-01-13")), isTeamDay(infoOn("2027-01-14"))]; state.events.at(-1).mdays = null;
      state.events.at(-1).must = 0; o.none = isTeamDay(infoOn("2027-01-13")); state.events.pop(); return o; });
    assert.deepStrictEqual(m, { wed6: true, tue: false, mon11: false, fri15: true, j11: false, j4: true, must: "신년배", one11: false, one13: true, pick: [true, false, true], none: false });
    // 대회 추가 창: 대회 전 필참 칸 저장
    await p.evaluate(() => openForm("tour")); await p.fill("#ev-name", "신년배");
    await p.evaluate(() => { document.getElementById("ev-start").value = "2027-01-20"; }); await p.selectOption("#ev-must", "1");
    assert.deepStrictEqual(await p.evaluate(() => [...document.querySelectorAll("#ev-mdays input:checked")].map(x => x.value)), ["2", "4"], "필참 요일 기본 = 학기 요일");
    await p.click('#eventForm button[type="submit"]'); await p.waitForTimeout(500);
    assert.match(JSON.stringify(await a.writes("events")), /"must_weeks":1,"must_days":null/, "대회 전 필참 저장 · 학기 요일이면 null");
    await p.evaluate(() => openForm("tour")); await p.fill("#ev-name", "신년배2"); await p.evaluate(() => { document.getElementById("ev-start").value = "2027-01-27"; });
    await p.evaluate(() => document.querySelectorAll("#ev-mdays input").forEach(x => { x.checked = ["0", "3"].includes(x.value); }));
    await p.click('#eventForm button[type="submit"]'); await p.waitForTimeout(500);
    assert.match(JSON.stringify(await a.writes("events")), /"must_days":\[0,3\]/, "주장 합의 요일 저장");
    // 취소 = 두 팀 같이(joint_set), 다시 열기
    await p.evaluate(() => { confirmDel = async () => true; });
    await a.go("sched");
    await p.evaluate(id => document.body.insertAdjacentHTML("beforeend", `<button id="tdel" data-act="delopen" data-id="${id}"></button>`), await p.evaluate(() => state.opens["2026-12-18"][0].id));
    await p.click("#tdel"); await p.waitForTimeout(800);
    const c = await p.evaluate(() => ({ set: (window.__rpcs || []).filter(x => x[0] === "joint_set").map(x => x[1]), has: !!state.opens["2026-12-18"], off: Object.keys(state.jointOff) }));
    assert.deepStrictEqual(c.set[0], { d: "2026-12-18", st: null, en: null, cancel: true }); assert.ok(!c.has && c.off.includes("2026-12-18"), "취소된 날 숨김 · 다시 만들지 않음");
    assert.strictEqual(await p.evaluate(() => (window.__rpcs || []).filter(x => x[0] === "joint_ensure" && x[1].ds.includes("2026-12-18")).length), 1, "취소한 날 다시 안 만듦");
    // 합동 시간 바꾸기(두 팀 같이)
    await p.evaluate(id => document.body.insertAdjacentHTML("beforeend", `<button id="ttime" data-act="openedit" data-id="${id}"></button>`), await p.evaluate(() => state.opens["2026-12-21"][0].id));
    await p.click("#ttime"); await p.evaluate(() => { document.getElementById("op-s").value = "14:00"; document.getElementById("op-e").value = "18:00"; });
    assert.ok(await p.evaluate(() => document.getElementById("op-date").closest("label").hidden), "날짜 칸 숨김");
    await p.click('#openForm button[type="submit"]'); await p.waitForTimeout(500);
    assert.deepStrictEqual(await p.evaluate(() => (window.__rpcs || []).filter(x => x[0] === "joint_set").at(-1)[1]), { d: "2026-12-21", st: "14:00", en: "18:00", cancel: null });
    assert.deepStrictEqual(await a.writes("open_sessions"), [], "직접 쓰지 않음");
    // 자율 훈련 날도 훈련 계획(짜기 · 보기), 합동 날 다른 팀 공개 계획
    await p.evaluate(async () => { __db.joint_plans = [{ team_id: "women", date: "2026-12-17", title: "여자부 리시브", goal: "", blocks: [{ title: "리시브", minutes: 30, groups: [{ name: "전체", drills: [{ n: "리시브", m: 30 }] }] }] }]; await loadAll(true); });
    await a.go("practice"); await p.waitForTimeout(300);
    const pd = await p.evaluate(() => ({ days: practiceDays().map(x => x.date), now: prDateNow(), span: prSpan("2026-12-16") }));
    assert.ok(pd.days.includes("2026-12-16") && pd.days.includes("2026-12-17"), "자율 훈련 날도 계획 날"); assert.strictEqual(pd.now, "2026-12-16"); assert.strictEqual(pd.span, 180);
    assert.match(await a.text("main"), /남녀 합동/);
    await p.click('[data-act="prnew"][data-k="tpl"]'); await p.waitForTimeout(400);
    assert.match(JSON.stringify(await a.writes("practice_plans")), /2026-12-16/, "자율 훈련 날 계획 저장");
    await p.evaluate(() => { state.prEdit = false; state.prDate = "2026-12-17"; render(); }); await p.waitForTimeout(300);
    const jt = await a.text("main");
    assert.match(jt, /여자부 리시브/); assert.match(jt, /여자부 계획/); assert.match(jt, /복사해서 편집/);
    await p.click('[data-act="prnew"][data-k="joint"]'); await p.waitForTimeout(400);
    assert.match(JSON.stringify((await a.writes("practice_plans")).at(-1)), /여자부 리시브/, "복사해서 우리 계획");
    clean(a); await a.ctx.close();
  },
  async jointfrom(b) { // 방학 합동 훈련 시작일(terms.joint_from): 그 전엔 합동 자율 안 만들고 안 보임
    const a = await openApp(b, "coach", { now: new Date("2026-12-16T10:00:00+09:00") }), p = a.page;
    await p.waitForTimeout(500);
    const r = await p.evaluate(() => { state.terms = [{ id: "2026-2", start: "2026-09-01", end: "2026-12-14", jf: "2027-01-11" }];
      return { j8: vacJointOn("2027-01-08"), j11: vacJointOn("2027-01-11"), j16: vacJointOn("2026-12-16"), from: jointFrom("2027-01-04"), sep: jointFrom("2026-09-02") }; });
    assert.deepStrictEqual(r, { j8: false, j11: true, j16: false, from: "2027-01-11", sep: "" });
    await p.evaluate(() => openTermForm("2026-2"));
    assert.strictEqual(await p.inputValue("#tm-j"), "2027-01-11");
    await p.evaluate(() => { document.getElementById("tm-j").value = "2027-01-04"; });
    await p.click('#termForm button[type="submit"]'); await p.waitForTimeout(500);
    assert.match(JSON.stringify(await a.writes("terms")), /"joint_from":"2027-01-04"/, "시작일 저장");
    clean(a); await a.ctx.close();
  },
  async holiday(b) { // 빨간 날: 정규 훈련 · 합동 자율 기본 없음, 그날 시간을 넣으면 있음, 달력 빨간 숫자
    const a = await openApp(b, "coach", { now: new Date("2026-12-16T10:00:00+09:00") }), p = a.page;
    const r = await p.evaluate(() => {
      const o = { ens: (window.__rpcs || []).filter(x => x[0] === "joint_ensure").flatMap(x => x[1].ds), j25: vacJointOn("2026-12-25"), j1: vacJointOn("2027-01-01"), j24: vacJointOn("2026-12-24") };
      const i = infoOn("2026-10-09"); o.fri = [i.slot, !!i.teamOff, i.teamOffNote]; o.fri8 = isTeamDay(infoOn("2026-10-07"));
      state.ptimes["2026-10-09"] = { start: "10:00", end: "13:00", note: "" }; o.set = isTeamDay(infoOn("2026-10-09")); delete state.ptimes["2026-10-09"];
      return o; });
    assert.ok(!r.ens.includes("2026-12-25") && !r.ens.includes("2027-01-01") && r.ens.includes("2026-12-24"), "빨간 날 합동 자율 안 만듦");
    assert.deepStrictEqual([r.j25, r.j1, r.j24], [false, false, true]);
    assert.deepStrictEqual(r.fri, ["team", true, "한글날"], "학기 중 빨간 날 정규 훈련 없음"); assert.ok(r.fri8, "평소 수요일은 그대로");
    assert.ok(r.set, "그날 시간을 넣으면 정규 훈련 있음");
    await a.go("season"); await p.evaluate(() => { state.calMonth = "2026-12"; state.calDay = "2026-12-25"; render(); }); await p.waitForTimeout(300);
    const c = await p.evaluate(() => { const b = document.querySelector('.cd[data-d="2026-12-25"]'); return { hol: b.classList.contains("hol"), cl: (b.querySelector(".cl") || {}).textContent, red: getComputedStyle(b.querySelector(".n")).color, plain: getComputedStyle(document.querySelector('.cd[data-d="2026-12-24"] .n')).color, det: document.querySelector(".cal-detail").innerText }; });
    assert.ok(c.hol); assert.strictEqual(c.cl, "성탄절"); assert.notStrictEqual(c.red, c.plain, "빨간 숫자"); assert.match(c.det, /성탄절/);
    clean(a); await a.ctx.close();
  },
  // 설정 화면 밝기 바꿀 때 들썩임 없음(탭 · 칸 · 위 메뉴 자리 그대로, 설정 창 다시 안 그림)
  async themeswitch(b) {
    for (const w of [390, 1280]) {
      const a = await openApp(b, "coach", { width: w, height: 860 }), p = a.page;
      await p.evaluate(() => openSettings()); await p.waitForTimeout(500);
      await p.evaluate(() => { const t = document.querySelector('#setpanel [data-act="themeset"]'); t.scrollIntoView({ block: "center" }); });
      const snap = () => p.evaluate(() => [...document.querySelectorAll('#setpanel .set-sec, #setpanel [data-act="themeset"], header.top a, header.top button, #setpanel .setpanel-body')].map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)].join(","); }).concat(String(document.querySelector("#setpanel .setpanel").scrollTop)));
      const mark = () => p.evaluate(() => { document.querySelector("#setpanel .setpanel-body").__keep = 1; document.getElementById("pushBox").__keep = 1; });
      for (const t of ["dark", "light", "auto", "dark"]) {
        await mark(); const s0 = await snap();
        await p.click(`#setpanel [data-act="themeset"][data-t="${t}"]`);
        const kept = await p.evaluate(() => !!document.getElementById("pushBox").__keep);
        await p.waitForTimeout(60); const s1 = await snap(); await p.waitForTimeout(400); const s2 = await snap();
        assert.ok(kept, `${w} ${t}: 알림 칸 다시 안 그림`);
        assert.deepStrictEqual(s1, s0, `${w} ${t}: 누른 직후 자리 그대로`); assert.deepStrictEqual(s2, s0, `${w} ${t}: 끝나도 자리 그대로`);
        assert.strictEqual(await p.evaluate(() => document.documentElement.dataset.theme || "auto"), t);
        assert.deepStrictEqual(await p.evaluate(() => [...document.querySelectorAll('#setpanel [data-act="themeset"]')].filter(x => x.classList.contains("on")).map(x => x.dataset.t)), [t]);
      }
      clean(a); await a.ctx.close();
    }
  },
  async fresh(b) {
    const NY = new Date("2027-01-04T10:00:00+09:00");
    const a = await openApp(b, "coach", { now: NY }), p = a.page;
    const seen = () => p.evaluate(async () => { await scoutLoad(); return { ev: (state.events || []).map(e => e.name), no: state.notices.length, ab: Object.keys(state.absences).length, sc: sc().matches.length }; });
    let s = await seen();
    assert.deepStrictEqual(s.ev, [], "2026 일정 숨김"); assert.strictEqual(s.no, 0, "2026 공지 숨김"); assert.strictEqual(s.ab, 0, "2026 불참 숨김"); assert.ok(s.sc > 0, "전력분석은 안 숨김(2026-12-20)");
    assert.ok((await p.evaluate(() => (lsGet(snapKey()) || {}).events || [])).length > 0, "저장본엔 그대로");
    await p.evaluate(() => { openSettings(); });
    assert.match(await a.text("#setpanel"), /시즌[\s\S]*2027[\s\S]*2026/);
    await p.click('[data-act="arset"][data-v="1"]');
    await p.waitForFunction(() => typeof state !== "undefined" && state.loaded, null, { timeout: 15000 }); await p.waitForTimeout(1200);
    s = await seen();
    assert.ok(s.ev.includes("서울대배"), "관리자 2026 보기"); assert.ok(s.sc > 0, "전력분석도");
    await p.evaluate(() => openSettings()); await p.click('[data-act="arset"][data-v="0"]');
    await p.waitForFunction(() => typeof state !== "undefined" && state.loaded, null, { timeout: 15000 }); await p.waitForTimeout(1200);
    assert.deepStrictEqual((await seen()).ev, [], "다시 숨김");
    clean(a); await a.ctx.close();
    const m = await openApp(b, "player", { now: NY, init: () => localStorage.setItem("snuvt-ar2026", "true") }), q = m.page;
    assert.deepStrictEqual(await q.evaluate(() => (state.events || []).map(e => e.name)), [], "부원은 2026 못 봄");
    await q.evaluate(() => openSettings()); assert.doesNotMatch(await m.text("#setpanel"), /지난 기록/);
    clean(m); await m.ctx.close();
    const o = await openApp(b, "coach"), r = o.page; // 2026 안에서는 그대로
    assert.ok((await r.evaluate(() => state.events.map(e => e.name))).includes("서울대배"));
    await r.evaluate(() => openSettings()); assert.doesNotMatch(await o.text("#setpanel"), /지난 기록/);
    clean(o); await o.ctx.close();
  },
  // 홈 컴팩트(2026-12-17): 긴 공지 세 줄 → 누르면 전부 · 휴대폰 360px 투표 줄도 칸이 이름 옆(한 줄)
  async homecompact(b) {
    const a = await openApp(b, "player", { width: 360, height: 740 }), p = a.page;
    await p.evaluate(async () => { const db = window.__db;
      db.events.push({ id: "e8", name: "크리스마스배", kind: "party", start_date: "2026-11-06", end_date: "2026-11-06", start_time: "18:00", end_time: "20:00", info: "장소: 체육관" });
      db.notices = [{ id: "n1", title: "동계 훈련", body: "1\n2\n3\n4\n5", created_at: "2026-10-31T10:00:00+09:00" }, { id: "n8", title: "크리스마스배", body: "장소: 체육관", vote_kind: "event", vote_ref: "e8", created_at: "2026-10-31T10:00:00+09:00" }];
      state.dirty = false; await loadAll(); });
    await a.go("home");
    assert.deepStrictEqual(await p.$$eval(".notices:not(.home-votes) .nt-head b", l => l.map(x => x.textContent.trim())), ["동계 훈련"], "공지 카드엔 일반 공지만");
    const h = () => p.$eval(".notices .nbody", e => e.getBoundingClientRect().height);
    const h0 = await h(); await p.click(".notices .nbody"); await p.waitForTimeout(100); const h1 = await h();
    assert.ok(h1 > h0 * 1.4, `긴 공지 펼침 ${h0} → ${h1}`);
    const rows = await p.$$eval(".home-votes .mv-row", l => l.map(r => { const n = r.querySelector(".mv-n").getBoundingClientRect(), v = r.querySelector(".vote-seg").getBoundingClientRect(); return v.left >= n.right - 1 && v.right <= 360; }));
    assert.ok(rows.length >= 2 && rows.every(Boolean), "칸이 이름 옆 · 화면 안");
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 360), "옆으로 안 밀림");
    clean(a); await a.ctx.close();
  },
  // 홈 사진(SHOTDIR): 투표 공지 · 일반 공지 · 팀 행사가 있는 부원 홈, 휴대폰 · 웹 전체
  // 달력 고른 날 칸 사진(SHOTDIR 있을 때만): 정규 훈련(훈련 계획 · 댓글) · 팀 행사 · 교류전(댓글)
  // 버튼 위계 통일(2026-12-18): 테두리 버튼 없음 · 투표 참 = 파랑 채움 · 불참 = 연빨강 · 참석 N = 회색 · 추가 버튼 = 알약 (사진: SHOTDIR, TAG)
  async btnpolish(b) {
    const dir = process.env.SHOTDIR, tag = process.env.TAG || "after";
    for (const [w, k] of [[390, "m"], [1280, "d"]]) for (const role of ["player", "coach"]) {
      const a = await openApp(b, role, { width: w, height: 844, fonts: !!dir, now: new Date("2026-11-03T10:00:00+09:00") }), p = a.page;
      if (process.env.DARK) await p.emulateMedia({ colorScheme: "dark" });
      await a.go("home"); await p.waitForTimeout(400);
      const st = await p.evaluate(() => { const d = document.createElement("div"); d.innerHTML = voteBtn("event", "e1", "go") + voteBtn("event", "e1", "no") + voteBtn("event", "e1", null); document.querySelector("main").append(d);
        const r = [...d.children].map(e => { const c = getComputedStyle(e); return { bw: c.borderTopWidth, bg: c.backgroundColor, rad: parseFloat(c.borderTopLeftRadius) }; }); d.remove();
        const add = document.querySelector(".btn.add"); return { r, add: add ? parseFloat(getComputedStyle(add).borderTopLeftRadius) : 99 }; });
      if (tag === "after") { for (const x of st.r) { assert.strictEqual(x.bw, "0px", "투표 버튼 테두리 없음"); assert.ok(x.rad >= 14, "알약"); }
        assert.notStrictEqual(st.r[0].bg, st.r[2].bg, "참 ≠ 투표 색"); assert.ok(st.add >= 14, "추가 버튼 알약"); }
      if (tag === "after") { const cal = await p.evaluate(() => { const k = document.querySelector(".home-cal .cd.k-team"), t = document.querySelector(".home-cal .cd.today .n"); return { bar: getComputedStyle(k, "::after").content, tr: parseFloat(getComputedStyle(t).borderTopLeftRadius), tw: t.offsetWidth, th: t.offsetHeight }; });
        assert.strictEqual(cal.bar, "none", "달력 색 띠 없음"); assert.ok(cal.tr >= 16 && cal.tw === cal.th, "오늘 = 숫자 동그라미"); }
      if (dir) { await p.click('.home-cal [data-d="2026-11-04"]'); await p.waitForTimeout(300); await (await p.$(".home-cal")).screenshot({ path: `${dir}/${tag}-${role}-cal-${k}.png` });
        await p.screenshot({ path: `${dir}/${tag}-${role}-home-${k}.png`, fullPage: true }); }
      clean(a); await a.ctx.close();
    }
  },
  // 달력 오늘 + 고른 날(2026-12-24): 겹동그라미 고리가 숫자 동그라미 밖으로 안 나감 · 아래 글자('자율')와 안 겹침 · 한 주의 숫자 높이 같음 (사진: SHOTDIR, TAG)
  async calring(b) {
    const dir = process.env.SHOTDIR, tag = process.env.TAG || "after";
    for (const [w, k] of [[360, "s"], [390, "m"], [1280, "d"]]) {
      const a = await openApp(b, "player", { width: w, height: 844, fonts: !!dir, now: new Date("2026-11-04T10:00:00+09:00") }), p = a.page;
      if (process.env.DARK) await p.emulateMedia({ colorScheme: "dark" });
      for (const v of ["home", "season"]) {
        await a.go(v); if (v === "home") await p.click('.home-cal [data-d="2026-11-04"]'); await p.waitForTimeout(400);
        const r = await p.evaluate(() => { const c = document.querySelector("main .cal .cd.sel.today"), n = c.querySelector(".n"), l = c.querySelector(".cl"), q = c.getBoundingClientRect(), nr = n.getBoundingClientRect(), lr = l.getBoundingClientRect();
          return { sh: getComputedStyle(n).boxShadow, gap: lr.top - nr.bottom, w: nr.width, h: nr.height, inside: nr.top >= q.top && lr.bottom <= q.bottom }; });
        const rows = await p.evaluate(() => { const m = {}; document.querySelectorAll("main .cal .cd:not(.blank)").forEach(c => { const t = Math.round(c.getBoundingClientRect().top); (m[t] = m[t] || new Set()).add(Math.round(c.querySelector(".n").getBoundingClientRect().top * 10)); }); return Object.values(m).map(x => x.size); });
        if (tag === "after") assert.ok(rows.length >= 5 && rows.every(x => x === 1), "한 주의 숫자 높이 같음(글자 없는 날도) " + rows);
        if (dir) await (await p.$("main .cal")).screenshot({ path: `${dir}/${tag}-${v}-${k}.png` });
        if (tag === "after") { const sh = r.sh.split(/,(?![^(]*\))/); assert.ok(sh.length === 2 && sh.every(x => /inset/.test(x)), "고리는 동그라미 안쪽 " + r.sh);
          assert.ok(r.gap >= 2, "글자와 간격 " + JSON.stringify(r)); assert.ok(r.w === r.h && r.inside, "칸 안에 다 들어감 " + JSON.stringify(r)); }
      }
      clean(a); await a.ctx.close();
    }
  },
  // 달 · 주 넘기기(2026-12-24): 넘겨도 ‹ › 와 줄 높이 그대로 · 오늘 / 이번 주는 › 왼쪽 · 제목과 안 겹침 (사진: SHOTDIR)
  async navfix(b) {
    const dir = process.env.SHOTDIR;
    for (const [w, k] of [[360, "s"], [390, "m"], [1280, "d"]]) {
      const a = await openApp(b, "coach", { width: w, height: 844, fonts: !!dir }), p = a.page;
      for (const [v, sel, act, ti, lab] of [["home", ".cal-head", "calmonth", "h3", "오늘"], ["season", ".cal-head", "calmonth", "h3", "오늘"], ["train", ".wnav", "week", ".wcur b", "이번 주"]]) {
        await a.go(v); await p.waitForTimeout(300);
        const m = () => p.evaluate(([sel, ti]) => { const h = document.querySelector("main " + sel), R = e => e.getBoundingClientRect(), bs = [...h.querySelectorAll("button")], now = h.querySelector(".nav-now"), nx = bs[bs.length - 1];
          const tr = Math.max(...[...h.querySelectorAll(ti)].map(e => { const g = document.createRange(); g.selectNodeContents(e); return Math.min(R(g).right, R(e).right); }));
          return { l: R(bs[0]).left, r: R(nx).left, y: R(nx).top - R(h).top, h: R(h).height, now: now && now.textContent, ok: !now || (R(now).right <= R(nx).left + .5 && R(now).left >= tr + 2), d: now && [R(now).left, tr] }; }, [sel, ti]);
        const base = await m(); assert.strictEqual(base.now, null, v + " 처음엔 버튼 없음");
        for (const lb of ["다음", "다음", "이전", "이전", "이전"]) {
          await p.click(`main ${sel} [data-act="${act}"][aria-label^="${lb}"]`); await p.waitForTimeout(200);
          const x = await m(); for (const q of ["l", "r", "y", "h"]) assert.ok(Math.abs(x[q] - base[q]) < .6, `${v} ${w} ${q} 자리 그대로 ` + JSON.stringify([base, x]));
          assert.ok(x.ok, `${v} ${w} ${lab} = › 왼쪽 · 제목과 안 겹침 ` + JSON.stringify(x));
        }
        assert.strictEqual((await m()).now, lab);
        if (dir) await (await p.$("main " + sel)).screenshot({ path: `${dir}/nav-${v}-${k}.png` });
        await p.click(`main ${sel} .nav-now`); await p.waitForTimeout(200); assert.strictEqual((await m()).now, null, "누르면 지금으로");
      }
      clean(a); await a.ctx.close();
    }
  },
  // 휴대폰 일정 줄(2026-12-19): 칩이 많은 줄(팀 행사)도 제목이 한 줄 폭 유지 · 줄에 이름 목록 없음(칩을 눌러야 명단) · 부원도 참석 N 누르면 명단, 사유는 안 보임
  async agendarow(b) {
    const dir = process.env.SHOTDIR, tag = process.env.TAG || "after";
    const a = await openApp(b, "player", { width: 390, height: 844, fonts: !!dir, now: new Date("2026-11-03T10:00:00+09:00") }), p = a.page;
    await p.evaluate(async () => { const db = window.__db;
      db.events.push({ id: "e8", name: "크리스마스배", kind: "party", start_date: "2026-11-06", end_date: "2026-11-06", start_time: "18:00", end_time: "20:00" });
      state.dirty = false; await loadAll();
      state.evVotes["event:e8"] = { p1: { going: true }, p2: { going: false } }; state.absences.p1 = { ...(state.absences.p1 || {}), "2026-11-04": { id: "x", mode: "out", reason: "class", note: "" } }; render(); });
    await a.go("season"); await p.waitForTimeout(400);
    const r = await p.evaluate(() => { const li = [...document.querySelectorAll(".sched-list .attend > li")], row = li.find(x => /크리스마스배/.test(x.textContent)), w = row.querySelector(".at-when .small").getBoundingClientRect(), sd = row.querySelector(".at-side").getBoundingClientRect();
      return { names: document.querySelectorAll(".sched-list .at-names").length, w: w.width, h: w.height, below: sd.top >= w.bottom - 1, n: row.querySelectorAll(".at-side > *").length, tr: li.filter(x => x.querySelector('[data-act="attwho"]')).length }; });
    assert.strictEqual(r.names, 0, "줄에 이름 목록 없음"); assert.ok(r.n >= 3 && r.below, "칩 많은 줄은 제목 아래로 " + JSON.stringify(r)); assert.ok(r.w > 150 && r.h < 30, "제목 한 줄 " + JSON.stringify(r)); assert.ok(r.tr > 0, "훈련 줄 참석 N 버튼");
    if (dir) await p.screenshot({ path: `${dir}/${tag}-agenda-m.png`, fullPage: true });
    await p.click('.sched-list [data-act="attwho"][data-d="2026-11-04"]'); await p.waitForTimeout(300);
    const sh = await a.text("#sheet"); assert.match(sh, /불참 1/); assert.match(sh, /최수혁/); assert.doesNotMatch(sh, /수업/, "부원에게 사유 안 보임");
    if (dir) await p.screenshot({ path: `${dir}/${tag}-agenda-who-m.png` });
    clean(a); await a.ctx.close();
  },
  async calshot(b) {
    const dir = process.env.SHOTDIR; if (!dir) return;
    for (const [w, tag] of [[390, "m"], [1280, "d"]]) {
      const a = await openApp(b, "coach", { width: w, height: w === 390 ? 844 : 860, fonts: true, now: new Date("2026-11-03T10:00:00+09:00") }), p = a.page;
      if (process.env.DARK) await p.emulateMedia({ colorScheme: "dark" });
      await p.evaluate(async () => { const db = window.__db;
        db.events.push({ id: "e8", name: "크리스마스배", kind: "party", start_date: "2026-11-06", end_date: "2026-11-06", start_time: "18:00", end_time: "20:00" });
        state.dirty = false; await loadAll(); state.practice["2026-11-04"] = { title: "리시브", blocks: [], published: true }; });
      await a.go("home"); await p.waitForTimeout(400);
      for (const d of ["2026-11-04", "2026-11-06", "2026-11-07", "2026-11-08"]) {
        await p.click(`.home-cal [data-d="${d}"]`); await p.waitForTimeout(300);
        await (await p.$(".home-cal")).screenshot({ path: `${dir}/${process.env.TAG || "now"}-${d.slice(5)}-${tag}.png` });
      }
      await a.ctx.close();
    }
  },
  async homeshot(b) {
    const dir = process.env.SHOTDIR; if (!dir) return;
    for (const role of ["player", "coach"]) for (const [w, tag] of [[390, "m"], [1280, "d"]]) {
      const a = await openApp(b, role, { width: w, height: w === 390 ? 844 : 860, fonts: true }), p = a.page;
      if (process.env.DARK) await p.emulateMedia({ colorScheme: "dark" });
      await p.evaluate(async () => { const db = window.__db;
        db.events.push({ id: "e8", name: "크리스마스배", kind: "party", start_date: "2026-11-06", end_date: "2026-11-06", start_time: "18:00", end_time: "20:00", info: "날짜: 11월 6일 18:00\n장소: 체육관\n드레스코드: 빨강 초록" });
        Object.assign(db.friendlies.find(x => x.id === "f1"), { info: "9인제 · 네트 220\n늦참 · 조퇴는 댓글", vote_to: null });
        db.notices = [{ id: "n1", title: "동계 훈련 안내", body: "12/22부터 방학 합동 자율 훈련\n월 수 목 금 18:00", pinned: true, created_at: "2026-10-30T10:00:00+09:00" },
          { id: "n8", title: "크리스마스배", body: "", vote_kind: "event", vote_ref: "e8", created_at: "2026-10-31T10:00:00+09:00" },
          { id: "n7", title: "연세대와 교류전", body: "", vote_kind: "friendly", vote_ref: "f1", created_at: "2026-10-31T11:00:00+09:00" }];
        state.dirty = false; await loadAll(); });
      await a.go("home"); await p.waitForTimeout(600);
      await p.screenshot({ path: `${dir}/${process.env.TAG || "now"}-${role}-${tag}.png`, fullPage: true });
      await a.ctx.close();
    }
  },
  // 노션 훈련 → 훈련 계획: 12/16 주장 글 변환 · AI 답 변환 · 부원 이름 → 명단 칩(시작 18:00 · 참여 인원 뺌 · 특이사항 = 목표 · 시간 범위 = 분 · 빈 5분 = 휴식 · 아래 줄 = 드릴) · 날짜 찾기 · 앱에서 부르면 계획 채움 · 노션 계획은 편집 버튼 없음 · 노션 링크 설정
  async notion(b) {
    const { toPlan, findDays, parseDate } = await nsParse();
    const plan = toPlan("12월 16일", NS_SRC());
    assert.strictEqual(plan.start, "18:00");
    assert.strictEqual(plan.goal, "6인제 · 리베로 많으니 캐치/수비 위주로 훈련 · 다른 포지션들도 캐치/수비 연습하면서 본인 포지션 연습");
    assert.deepStrictEqual(plan.blocks.map(x => [x.title, x.minutes, x.groups[0].drills.length]), [["워밍업 + 맨투맨", 30, 0], ["3인 서브 + 캐치", 45, 2], ["휴식", 5, 0], ["공격 + 수비", 45, 6], ["휴식", 5, 0], ["이단", 45, 2], ["휴식", 5, 0], ["서브 연습 or 간단 게임", 30, 0]]);
    const now = new Date("2026-12-17T22:00:00+09:00");
    assert.strictEqual(parseDate("12월 16일", now), "2026-12-16"); assert.strictEqual(parseDate("1/5 (화)", now), "2027-01-05"); assert.strictEqual(parseDate("6:6 게임", now), null);
    const T = t => [{ t }];
    assert.deepStrictEqual(findDays({ blocks: [{ k: "page", id: "a", r: T("12월 16일"), d: "x" }, { k: "page", id: "b", r: T("공지") }, { k: "db", items: [{ id: "c", t: "훈련", d: "2026-12-18", e: "y" }] }, { k: "h2", r: T("12/19 (토)") }, { k: "ul", r: T("18:00 몸풀기") }] }, now).map(d => d.date), ["2026-12-16", "2026-12-18", "2026-12-19"]);
    // 실제 2027 노션 모양: '일정' 표에 항목(훈련 · 대회 · 행사) · 주체(남자부 · 여자부 · 남녀부) · 날짜(시각 포함) → 훈련 줄만, 팀 · 시작 시각
    const cal = findDays({ blocks: [{ k: "db", items: [{ id: "t1", t: "훈련", d: "2026-12-16T18:00:00.000+09:00", cat: "훈련", who: "남자부" }, { id: "t2", t: "훈련", d: "2027-03-05T18:00:00.000+09:00", cat: "훈련", who: "여자부" }, { id: "t3", t: "크리스마스배", d: "2026-12-25T18:00:00.000+09:00", cat: "훈련", who: "남녀부" }, { id: "x", t: "인제챔피언십", d: "2027-02-28", cat: "대회", who: "남자부" }, { id: "y", t: "71동 통제", d: "2026-12-17T09:00:00.000+09:00", cat: "체육관 통제", who: "진흥원" }] }] }, now);
    assert.deepStrictEqual(cal.map(d => [d.date, d.team, d.at]), [["2026-12-16", "men", "18:00"], ["2027-03-05", "women", "18:00"], ["2026-12-25", null, "18:00"]]);
    assert.strictEqual(plan.title, null, "제목 '훈련'만이면 기본 제목");
    // 머리 줄 아래 들여쓴 줄(실제 노션 모양) · 체크리스트 · 공지 글은 블록 아님
    const P2 = (t, ch) => ({ k: "p", r: T(t), ch }), nested = toPlan("훈련", [P2("⏰ 훈련 시간", [P2("19:00~21:00")]), P2("❗특이사항/훈련 목적", [P2("9인제")]), P2("✅ 체크리스트", [{ k: "todo", r: T("식당 예약 (~12/18)") }]), P2("시간: 18:00~20:00"), { k: "ul", r: T("리시브 (19:00~20:00)") }, { k: "ul", r: T("게임 (20:00~21:00)") }]);
    assert.deepStrictEqual([nested.start, nested.goal, nested.blocks.map(x => x.title)], ["19:00", "9인제", ["리시브", "게임"]]);
    // AI 변환: 원문 글(들여쓰기) · AI 답 → 계획(시각 → 분, 5분 빔 = 휴식, 설명 = 드릴 note, 이상한 답 = null)
    const { toText, fromAI } = await nsParse();
    assert.strictEqual(toText([{ k: "ul", r: T("워밍업 (18:00~18:30)"), ch: [{ k: "ul", r: T("맨투맨") }] }, { k: "hr" }]), "- 워밍업 (18:00~18:30)\n  - 맨투맨\n---");
    const ai = fromAI({ is_training: true, title: "12/16 훈련", goal: "캐치 위주", start: "", blocks: [{ title: "워밍업", start: "18:00", end: "18:30", minutes: 0, drills: [] }, { title: "리시브", start: "18:35", end: "", minutes: 45, drills: [{ name: "3인 캐치", minutes: 0, note: "코트 늦게 열리면 생략" }] }] });
    assert.deepStrictEqual([ai.title, ai.goal, ai.start, ai.blocks.map(x => [x.title, x.minutes])], [null, "캐치 위주", "18:00", [["워밍업", 30], ["휴식", 5], ["리시브", 45]]]);
    assert.strictEqual(ai.blocks[2].groups[0].drills[0].note, "코트 늦게 열리면 생략");
    assert.strictEqual(fromAI({ blocks: "x" }), null);
    // 부원 이름 → 명단 연결: '공격: 곽성현, …' 줄(규칙) · AI people → d.n = 역할, d.p = [{ i, n }]. 이름 없는 줄 · '전원' · 반 넘게 모르는 이름이면 그대로
    const { linkPeople, matchName } = await nsParse();
    const RO = [["p1", "최수혁"], ["p9", "이석훈"], ["k1", "곽성현"], ["k2", "김도현"], ["k3", "손수호"], ["k4", "박준서"]].map(([id, name]) => ({ id, name }));
    assert.strictEqual(matchName("수혁", RO).id, "p1"); assert.strictEqual(matchName("홍", RO), null);
    const linked = linkPeople(JSON.parse(JSON.stringify(plan)), RO), lk = linked.blocks[3].groups[0].drills;
    assert.deepStrictEqual(lk.map(d => [d.n, (d.p || []).map(x => x.i).join(",")]), [["한쪽 코트에 수비3 블락3, 반대 코트에 찬스 캐치1, 세터1, 공격1", ""], ["10개씩 때리고 체인지", ""], ["공격", "k1,k2,k3,k4"], ["블락", "k1,k2,k3,p9,p1,k4"], ["세터", "p9,p1"], ["수비: 전원", ""]]);
    const aiP = linkPeople(fromAI({ blocks: [{ title: "6:6", start: "", end: "", minutes: 30, drills: [{ name: "세터", minutes: 0, note: "", people: ["수혁", "김모름"] }] }] }), RO);
    assert.deepStrictEqual(aiP.blocks[0].groups[0].drills[0].p, [{ i: "p1", n: "최수혁" }, { i: null, n: "김모름" }]);
    for (const role of ["coach", "player"]) {
      const a = await openApp(b, role), p = a.page;
      await nsFakeSync(p, "2026-11-03", linked);
      await a.go("notes"); await a.go("practice"); await p.waitForTimeout(800);
      const t = await a.text("main");
      for (const w of ["워밍업 + 맨투맨", "18:00", "18:30", "3인 서브 + 캐치", "19:15", "휴식", "19:20", "공격 + 수비", "세터", "이석훈", "이단", "21:00", "서브 연습 or 간단 게임", "21:30", "6인제"]) assert.ok(t.includes(w), `${role} ${w}`);
      assert.ok(!t.includes("곽성현, 권병석"), "참여 인원 안 나옴");
      assert.ok(!t.includes("세터: 이석훈"), "이름은 칩으로");
      assert.strictEqual(await p.locator(".pr-who .chip.me").count(), role === "coach" ? 2 : 0, "내 이름 칩 강조(블락 · 세터)");
      assert.strictEqual(await p.evaluate(() => window.__nsCalls), 1, "한 번만 부름");
      assert.strictEqual(await p.locator('[data-act="predit"]').count(), role === "coach" ? 1 : 0, "노션 계획도 앱에서 편집(훈련 관리 권한)");
      if (role === "coach") {
        // 앱에서 고치면 notion_at '…|app'(동기화가 안 덮음), 지우면 행은 두고 hidden(동기화가 안 되살림)
        await p.evaluate(() => { window.__w = []; return prSave("2026-11-03", c => { c.title = "앱 수정"; }); });
        assert.strictEqual(await p.evaluate(() => window.__w.find(x => x[0] === "practice_plans")[2].notion_at), "x|app");
        await p.evaluate(() => { window.confirmDel = async () => true; window.__w = []; state.prDate = "2026-11-03"; state.prEdit = true; render(); });
        await p.click('[data-act="prwipe"]'); await p.waitForTimeout(300);
        assert.deepStrictEqual(await p.evaluate(() => window.__w.filter(x => x[0] === "practice_plans").map(x => [x[1], x[2] && x[2].hidden, x[2] && x[2].notion_at])), [["update", true, "x|app"]], "노션 계획 지우기 = 숨김");
        assert.ok(!(await p.evaluate(() => state.practice["2026-11-03"])), "화면에서 빠짐");
        assert.deepStrictEqual(await p.evaluate(() => Object.keys(prRows([{ date: "2026-11-05", blocks: [], notion_id: "a", hidden: true }, { date: "2026-11-06", blocks: [] }]))), ["2026-11-06"], "숨긴 계획은 안 받음");
        // 훈련이 없어진 날(자율 훈련 삭제 · 정규 훈련 없음) → 그날 노션 계획 숨김, 앱에서 만든 계획은 그대로
        await p.evaluate(async () => { window.__w = []; state.practice["2026-11-07"] = { title: "", goal: "", blocks: [], published: true, notion: true, nAt: "t|ai" }; state.practice["2026-11-08"] = { title: "", goal: "", blocks: [], published: true, notion: false }; await prNtHide("2026-11-07"); await prNtHide("2026-11-08"); });
        assert.deepStrictEqual(await p.evaluate(() => window.__w.filter(x => x[0] === "practice_plans").map(x => [x[1], x[2].hidden, x[2].notion_at])), [["update", true, "t|app"]]);
        assert.deepStrictEqual(await p.evaluate(() => [!!state.practice["2026-11-07"], !!state.practice["2026-11-08"]]), [false, true]);
      }
      clean(a); await a.ctx.close();
    }
    // 설정 화면엔 노션 칸 없음 · 링크 저장 함수 set_notion_url 은 남김
    const c = await openApp(b, "coach"), q = c.page;
    assert.ok(!(await q.evaluate(() => viewSettings())).includes("노션 훈련"), "설정 화면엔 노션 칸 없음(2026-12-17 사용자)");
    await q.evaluate(() => { sb.functions.invoke = async () => ({ data: { changed: 0 } }); document.body.insertAdjacentHTML("beforeend", nsSettingsHtml()); document.getElementById("nsUrl").value = "https://www.notion.so/x-42869527e1a280fea1faec3a360882a5"; document.querySelector('[data-act="nssave"]').click(); });
    await q.waitForTimeout(300);
    assert.deepStrictEqual(await q.evaluate(() => (window.__rpcs || []).filter(r => r[0] === "set_notion_url").map(r => r[1].u)), ["https://www.notion.so/x-42869527e1a280fea1faec3a360882a5"]);
    clean(c); await c.ctx.close();
    const d = await openApp(b, "player");
    assert.strictEqual(await d.page.evaluate(() => nsSettingsHtml()), "", "부원은 링크 칸 없음"); await d.ctx.close();
  },
  // 노션 계획 화면 사진 (SHOTDIR 있을 때만)
  async notionshot(b) {
    const dir = process.env.SHOTDIR; if (!dir) return;
    const { toPlan, linkPeople } = await nsParse(), plan = linkPeople(toPlan("12월 16일", NS_SRC()), [["p1", "최수혁"], ["p2", "이석훈"], ["k1", "곽성현"], ["k2", "김도현"], ["k3", "손수호"], ["k4", "박준서"]].map(([id, name]) => ({ id, name })));
    for (const [w, tag] of [[390, "m"], [1280, "d"]]) for (const role of ["player", "coach"]) {
      const a = await openApp(b, role, { width: w, height: w === 390 ? 844 : 860, fonts: true }), p = a.page;
      if (process.env.DARK) await p.emulateMedia({ colorScheme: "dark" });
      await nsFakeSync(p, "2026-11-03", plan);
      await a.go("notes"); await a.go("practice"); await p.waitForTimeout(900);
      await p.screenshot({ path: `${dir}/plan-${role}-${tag}${process.env.DARK ? "-dark" : ""}.png`, fullPage: true });
      await a.ctx.close();
    }
  },
  // 화면 보기: 주장(관리자 직책 없음)은 '관리자' 보기 없음 · 관리자는 그대로
  async capview(b) {
    const a = await openApp(b, "coach"), p = a.page;
    const r = await p.evaluate(() => {
      state.titles = ["captain"]; const cap = viewOptions();
      state.titles = ["admin"]; const adm = viewOptions();
      state.titles = ["captain"]; const pick = pickView();
      return { cap, adm, pick };
    });
    assert.ok(!r.cap.includes("admin") && r.cap.includes("captain") && r.cap.includes("vice") && r.cap.includes("player"), "주장 보기에 관리자 없음");
    assert.ok(r.adm.includes("admin") && r.adm.includes("captain"), "관리자는 그대로");
    assert.notStrictEqual(r.pick, "admin", "주장은 관리자 보기로 안 열림");
    await p.evaluate(() => { state.titles = ["captain"]; openRolePick(); });
    assert.doesNotMatch(await p.$eval(".role-list", e => e.textContent), /관리자/, "화면 보기 창에 관리자 없음");
    clean(a); await a.ctx.close();
  },
  // 포지션 여러 개: 주장(관리자)만 부원 고치기에서 정함 · 설정은 보기만 · 명단 칩
  async posmulti(b) {
    const a = await openApp(b, "player"), p = a.page;
    await p.evaluate(() => { window.__db.players.find(x => x.id === "p2").pos_more = ["OP"]; });
    await p.evaluate(async () => { state.dirty = false; await loadAll(); window.__rpc = []; const o = sb.rpc.bind(sb); sb.rpc = (n, x) => { window.__rpc.push([n, x]); return o(n, x); }; openSettings(); });
    await p.waitForTimeout(200);
    assert.strictEqual(await p.$$eval('#profileForm .pos-fl, #profileForm input[name^="pr-pos"]', e => e.length), 0, "설정에 포지션 고르기 없음");
    assert.match(await p.$eval('#profileForm', e => e.textContent), /포지션\s*MB · OP/, "설정에 포지션 보기");
    await p.click('#profileForm button[type="submit"]'); await p.waitForTimeout(500);
    const r = (await p.evaluate(() => window.__rpc)).find(x => x[0] === "update_my_profile");
    assert.ok(r, "저장"); assert.ok(!("pos" in r[1].info) && !("pos_more" in r[1].info), "포지션 안 보냄");
    clean(a); await a.ctx.close();
    const c = await openApp(b, "coach"), q = c.page;
    await q.evaluate(async () => { window.__db.players.find(x => x.id === "p2").pos_more = ["OP"]; state.dirty = false; await loadAll(); });
    await c.go("roster"); assert.match(await c.text("table.roster tbody"), /홍길동.*MB · OP/, "명단 칩에 다른 포지션");
    await q.click('[data-act="pedit"][data-pid="p2"]'); await q.waitForTimeout(300);
    assert.ok(await q.$eval('#pf-pos input[name="pf-pos-more"][value="OP"]', e => e.checked), "관리자 폼에 다른 포지션");
    await q.click('#pf-pos input[name="pf-pos-more"][value="S"]'); await q.check("#hf-consent");
    await q.click('#playerForm button[type="submit"]'); await q.waitForTimeout(600);
    const w = (await c.writes("players")).find(x => x[1] === "update");
    assert.ok(w, "players 저장"); assert.strictEqual(w[2].pos, "MB"); assert.deepStrictEqual(w[2].pos_more.sort(), ["OP", "S"]);
    clean(c); await c.ctx.close();
  },
  // 학번: 본인(설정) · 관리자(부원 고치기 · 명단 열)만, 숫자 9자리 → 2026-12345, 총무는 sid 권한 없음
  async sid(b) {
    const a = await openApp(b, "player"), p = a.page;
    await p.evaluate(() => openSettings()); await p.waitForTimeout(200);
    assert.strictEqual(await p.$eval("#pr-sid", e => e.value), "2025-54321", "내 학번");
    await p.fill("#pr-sid", "123"); await p.click('#profileForm button[type="submit"]'); await p.waitForTimeout(400);
    assert.strictEqual((await a.writes("player_sids")).length, 0, "틀린 학번은 저장 안 함");
    await p.fill("#pr-sid", "202612345"); await p.click('#profileForm button[type="submit"]'); await p.waitForTimeout(500);
    const w = await a.writes("player_sids");
    assert.strictEqual(w.length, 1); assert.strictEqual(w[0][2].player_id, "p2"); assert.strictEqual(w[0][2].sid, "2026-12345");
    assert.ok(await p.evaluate(() => STAFF_PERMS.vice.includes("sid") && !STAFF_PERMS.treasurer.includes("sid") && !STAFF_PERMS.ops.includes("sid")), "부주장만");
    clean(a); await a.ctx.close();
    const c = await openApp(b, "coach", { width: 1280, height: 860 }), q = c.page;
    await c.go("roster");
    assert.match(await c.text("table.roster thead"), /학번/);
    assert.match(await c.text("table.roster tbody"), /2023-12345[\s\S]*2025-54321/);
    await q.evaluate(() => { state.viewAs = "treasurer"; render(); }); await q.waitForTimeout(200);
    assert.doesNotMatch(await c.text("table.roster thead"), /학번/, "총무 화면엔 학번 열 없음");
    await q.evaluate(() => { state.viewAs = "admin"; render(); }); await q.waitForTimeout(200);
    await q.click('[data-act="pedit"][data-pid="p2"]'); await q.waitForTimeout(300);
    assert.strictEqual(await q.$eval("#pf-sid", e => e.value), "2025-54321");
    await q.fill("#pf-sid", "2025-11111"); await q.check("#hf-consent");
    await q.click('#playerForm button[type="submit"]'); await q.waitForTimeout(600);
    const w2 = await c.writes("player_sids");
    assert.strictEqual(w2.length, 1); assert.strictEqual(w2[0][2].sid, "2025-11111");
    clean(c); await c.ctx.close();
  },
  // 학번 사진(SHOTDIR): 설정 내 정보(휴대폰) · 명단(웹)
  // 휴대폰 명단: 표 대신 줄 목록 — 가로로 안 잘림(학번 보임) · 직책 글자는 이름과 같은 왼쪽선
  // 훈련 기본 장소: 자율 훈련 추가 창 장소 칸 미리 채움 · 장소 빈 자율 훈련 · 정규 훈련 줄에 기본 장소
  async trainplace(b) {
    const a = await openApp(b, "coach"), p = a.page, P = "71동(구체육관) B코트";
    await p.evaluate(() => openForm("open")); await p.waitForTimeout(200);
    assert.strictEqual(await p.evaluate(() => document.getElementById("op-place").value), P);
    assert.deepStrictEqual(await p.evaluate(() => [document.getElementById("op-s").value, document.getElementById("op-e").value]), ["18:00", "21:00"]);
    // 노션 계획 시간 → 정규 훈련 · 기본 시간 자율 훈련 시간
    const nt = await p.evaluate(() => { state.practice["2026-11-03"] = { title: "", goal: "", blocks: [{ title: "a", minutes: 90 }, { title: "b", minutes: 60 }], published: true, start: "18:30", end: null, notion: true };
      state.practice["2026-11-21"] = { title: "", goal: "", blocks: [], published: true, start: "17:00", end: "20:30", notion: true };
      state.opens["2026-11-21"] = [{ id: "opy", date: "2026-11-21", start: "18:00", end: "21:00", place: "", joint: false, votes: {}, part: {} }, { id: "opz", date: "2026-11-21", start: "19:00", end: "21:00", place: "", joint: false, votes: {}, part: {} }]; prNtOpens();
      return [teamTimeOn("2026-11-03"), state.opens["2026-11-21"].map(o => o.start + "-" + o.end)]; });
    assert.deepStrictEqual(nt, [{ start: "18:30", end: "21:00" }, ["17:00-20:30", "19:00-21:00"]]);
    assert.ok(await p.evaluate(P => tdLabel({ slot: "team", teamTime: "18:00–22:00" }).endsWith(P), P));
    assert.ok(await p.evaluate(P => { (window.__db.open_sessions = window.__db.open_sessions || []).push({ id: "opx", date: "2026-11-20", start_time: "18:00", end_time: "21:00", place: null, joint: false, canceled: false, created_at: "2026-11-01T00:00:00Z" }); return true; }, P));
    await p.evaluate(() => loadAll()); await p.waitForTimeout(400);
    assert.strictEqual(await p.evaluate(() => (Object.values(state.opens).flat().find(o => o.id === "opx") || {}).place), P);
    clean(a); await a.ctx.close();
  },
  async rosterm(b) {
    const a = await openApp(b, "coach", { width: Number(process.env.RW || 390), height: 844 }), p = a.page;
    await a.go("roster"); await p.evaluate(() => { state.players.p2.ny = 1; state.contacts = { p1: "010-1234-5678", p2: "010-9876-5432" }; render(); }); await p.waitForTimeout(300);
    const r = await p.evaluate(() => {
      const tw = document.querySelector("main .tw"), rows = [...document.querySelectorAll("table.roster tbody tr")];
      const row = rows.find(tr => /홍길동/.test(tr.textContent)), nm = row.querySelector(".r-name b"), t = row.querySelector(".t-inline"), sid = row.querySelector(".r-sid");
      const out = [...tw.querySelectorAll("td")].filter(td => td.offsetParent).some(td => td.getBoundingClientRect().right > tw.getBoundingClientRect().right + 0.5);
      return { over: tw.scrollWidth > tw.clientWidth + 1, out, head: getComputedStyle(document.querySelector("table.roster thead")).display, dx: Math.abs(nm.getBoundingClientRect().left - t.getBoundingClientRect().left), sid: sid && sid.offsetParent ? sid.textContent : "", ny: row.querySelector(".r-ny").innerText };
    });
    assert.ok(!r.over && !r.out, "가로로 안 잘림");
    assert.strictEqual(r.head, "none", "머리 줄 숨김");
    if (process.env.SHOTDIR) await p.screenshot({ path: `${process.env.SHOTDIR}/roster-m.png`, fullPage: true });
    assert.ok(r.dx < 1.5, "직책 = 이름 왼쪽선 " + r.dx);
    assert.strictEqual(r.sid, "2025-54321", "학번 보임");
    assert.strictEqual(r.ny, "1년차");
    if (process.env.SHOTDIR) await p.screenshot({ path: `${process.env.SHOTDIR}/roster-m.png`, fullPage: true });
    clean(a); await a.ctx.close();
  },
  async sidshot(b) {
    const dir = process.env.SHOTDIR; if (!dir) return;
    let a = await openApp(b, "player", { width: 390, height: 844, fonts: true }), p = a.page;
    await p.evaluate(() => openSettings()); await p.waitForTimeout(400);
    await p.evaluate(() => document.getElementById("pr-sid").scrollIntoView({ block: "center" })); await p.waitForTimeout(200);
    await p.screenshot({ path: `${dir}/sid-settings-m.png` }); await a.ctx.close();
    a = await openApp(b, "coach", { width: 1280, height: 860, fonts: true }); p = a.page;
    await a.go("roster"); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector("table.roster").scrollIntoView({ block: "center" })); await p.waitForTimeout(200);
    await p.screenshot({ path: `${dir}/sid-roster-d.png` }); await a.ctx.close();
  },
  // 학번 글꼴: 명단 칸 · 입력 칸 모두 숫자 너비가 같은 본문 글꼴(휴대폰 · 웹)
  async sidfont(b) {
    for (const width of [390, 1280]) {
      const a = await openApp(b, "coach", { width, height: 860, fonts: !!process.env.SHOTDIR }), p = a.page;
      const fam = sel => p.evaluate(s => getComputedStyle(document.querySelector(s)).fontFamily.split(",")[0].replace(/"/g, ""), sel);
      await a.go("roster");
      await p.evaluate(() => { state.sids = { p1: "2025-11145", p2: "2024-16500" }; state.contacts = { p1: "010-1111-1111", p2: "010-9876-5432" }; render(); }); await p.waitForTimeout(300);
      assert.strictEqual(await fam("table.roster td.r-sid"), "IBM Plex Sans KR", "명단 학번 글꼴 " + width);
      assert.strictEqual(await fam("table.roster .r-tel"), "IBM Plex Sans KR", "명단 전화 글꼴 " + width);
      if (process.env.SHOTDIR) {
        const w = await p.evaluate(async () => { await document.fonts.ready; return [...document.querySelectorAll("table.roster td.r-sid")].filter(t => /\d/.test(t.textContent)).map(t => { const r = document.createRange(); r.selectNodeContents(t); const q = r.getBoundingClientRect(); return [q.left, q.width]; }); });
        assert.ok(w.length === 2 && w.every(x => Math.abs(x[0] - w[0][0]) < 1 && Math.abs(x[1] - w[0][1]) < 1) || width < 641, "학번 너비 · 시작 같음 " + JSON.stringify(w));
        console.log(width, JSON.stringify(w)); await p.screenshot({ path: `${process.env.SHOTDIR}/sidfont-${width}.png` });
      }
      await p.click('[data-act="pedit"][data-pid="p2"]'); await p.waitForSelector("#pf-sid");
      assert.strictEqual(await fam("#pf-sid"), "IBM Plex Sans KR", "부원 고치기 학번 칸 글꼴 " + width);
      await p.evaluate(() => { state.dirty = false; });
      await p.evaluate(() => openSettings()); await p.waitForTimeout(300);
      assert.strictEqual(await fam("#pr-sid"), "IBM Plex Sans KR", "내 정보 학번 칸 글꼴 " + width);
      clean(a); await a.ctx.close();
    }
  },
  // 포지션 사진(SHOTDIR): 설정 내 정보(휴대폰) · 부원 고치기(웹) · 명단(웹)
  async posshot(b) {
    const dir = process.env.SHOTDIR; if (!dir) return; const T = process.env.TAG || "now";
    const more = async p => { await p.evaluate(async () => { window.__db.players.find(x => x.id === "p2").pos_more = ["OP"]; state.dirty = false; await loadAll(); }); };
    let a = await openApp(b, "player", { width: 390, height: 844, fonts: true }), p = a.page;
    if (T !== "before") await more(p);
    await p.evaluate(() => openSettings()); await p.waitForTimeout(400);
    if (process.env.SHOTDIR) { await p.evaluate(() => { const b = document.getElementById("pushBox"); b.innerHTML = `<div class="push-kinds"><span class="small">켜짐</span><button class="btn link small" type="button" data-act="pushoff">알림 끄기</button></div>`; b.scrollIntoView({ block: "center" }); }); await p.screenshot({ path: process.env.SHOTDIR + "/push-settings.png" }); }
    // 알림 끄기 → 불이익 감수 확인 창, 아니요면 그대로
    await p.evaluate(() => { const b = document.getElementById("pushBox"); b.innerHTML = `<button class="btn link small" type="button" data-act="pushoff">알림 끄기</button>`; });
    await p.click('#pushBox [data-act="pushoff"]'); await p.waitForTimeout(300);
    assert.match(await a.text("#confirmBox"), /정말 알림을 끌까요\? 투표 · 공지를 못 봐서 생기는 불이익은 본인 책임/);
    if (process.env.SHOTDIR) await p.screenshot({ path: process.env.SHOTDIR + "/push-off.png" });
    await p.click('#confirmBox [data-cf="0"]'); await p.waitForTimeout(200);
    await p.screenshot({ path: `${dir}/${T}-settings-m.png` }); await a.ctx.close();
    a = await openApp(b, "coach", { width: 1280, height: 860, fonts: true }); p = a.page;
    if (T !== "before") await more(p);
    await a.go("roster"); await p.waitForTimeout(400); await p.screenshot({ path: `${dir}/${T}-roster-d.png` });
    await p.click('[data-act="pedit"][data-pid="p2"]').catch(() => {}); await p.waitForTimeout(500);
    await p.screenshot({ path: `${dir}/${T}-player-d.png` }); await a.ctx.close();
  },
};

(async () => {
  const pick = process.argv.slice(2), names = pick.length ? pick : Object.keys(SUITES);
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  let fail = 0;
  for (const n of names) {
    if (!SUITES[n]) { console.log(`? ${n} (없는 테스트)`); fail++; continue; }
    const t0 = Date.now();
    try { await SUITES[n](browser); console.log(`✓ ${n} (${((Date.now() - t0) / 1000).toFixed(1)}s)`); }
    catch (e) { fail++; console.log(`✗ ${n}\n  ${String(e.message || e).split("\n").join("\n  ")}`); }
  }
  await browser.close();
  console.log(fail ? `\n${fail}개 실패` : "\n모두 통과");
  process.exit(fail ? 1 : 0);
})();
