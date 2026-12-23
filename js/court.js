/* ---------- 전력분석 · 코트 입력 ----------
   예전 전력분석 프로그램(VolleyballLogger)처럼: 두 팀 라인업을 코트에 두고 선수를 눌러 동작을 고르면
   점수 · 서브권 · 우리/상대 로테이션이 저절로 돌아감 → 상대가 어느 로테이션에서 강한지까지 봄.
   기록은 scout_events(동작·로테·점수까지) + 점수가 난 랠리는 scout_points(우리·상대 로테)로 저장. 6인제만 */
// 동작: [코드, 이름, 등급(# + ! - / =), 결과(earned 득점 · error 실점 · 없으면 이어짐), 범실 이유] — 이름·순서는 예전 프로그램(VolleyballLogger) 그대로
// 아마추어(대학) 경기 규칙: 3세트까지, 1 · 2세트 21점 · 3세트 15점 (2점 차) — 전력분석 · 실시간 기록 · 대회 세트 탭이 모두 씀
const SET_MAX = 3, setTarget = n => n === 3 ? 15 : 21;
const setWinner = (us, op, n) => Math.max(us, op) >= setTarget(n) && Math.abs(us - op) >= 2 ? (us > op ? "us" : "opp") : null;
// 전력분석 경기마다 세트 규칙 (scout_matches.rules): bo = 3판 2선승(경기 끝 · 3세트까지) / false = 세트 수 자유(교류전), to = 기본 점수, pts = 세트별 점수 {세트: 점수}
// 비어 있으면 대회는 3판 2선승 21 · 21 · 15, 교류전은 세트 수 자유 · 21점
const ctRules = m => { const r = (m && m.rules) || {}, fr = !!m && m.kind === "friendly";
  return { bo: r.bo != null ? !!r.bo : !fr, to: Number(r.to) || 21, pts: r.pts || {} }; };
const ctTarget = (m, n) => { const R = ctRules(m), p = Number(R.pts[n]); return p > 0 ? p : R.bo && n === 3 ? 15 : R.to; };
const ctWinner = (m, us, op, n) => Math.max(us, op) >= ctTarget(m, n) && Math.abs(us - op) >= 2 ? (us > op ? "us" : "opp") : null;
// 이 기기에서 넣은 기록 id (Undo 는 이것만 지움 — 다른 기기에서 보던 사람이 기록하는 사람 기록을 지우지 않게)
const MINE_N = 3000, mineLoad = k => { try { return new Set(JSON.parse(localStorage.getItem(k) || "[]")); } catch (e) { return new Set(); } };
const mineAdd = (set, k, id) => { if (id == null) return; set.add(String(id)); try { localStorage.setItem(k, JSON.stringify([...set].slice(-MINE_N))); } catch (e) {} };
const ctMine = mineLoad("snuvt-ctmine");
const CT_AE = ["Into Net", "Blocked", "Out"];
const CT_MENU = [
  ["serve", "Serve", [["ace", "Ace", "#", "earned"], ["s1", "1-serve", "-"], ["s2", "2-serve", "!"], ["s3", "3-serve", "+"], ["serr", "Serve Error", "=", "error", ["Net", "Out"]], ["foot", "Foot Fault", "=", "error"]]],
  ["receive", "Receive", [["rerr", "Receive Error", "=", "error"], ["rover", "Over Pass (Play)", "-"], ["r1", "1-Receive", "!"], ["r2", "2-Receive", "+"], ["r3", "3-Receive", "#"]]],
  ["attack", "Attack", [["kill", "Spike Kill", "#", "earned"], ["tip", "Tip Kill", "#", "earned"], ["dump", "Dump Kill", "#", "earned"], ["down", "Down Ball Kill", "#", "earned"], ["opk", "Over Pass Kill", "#", "earned"], ["inplay", "Hit In Play", "!"],
    ["aerr", "Spike Error", "=", "error", CT_AE], ["tiperr", "Tip Error", "=", "error", CT_AE], ["dumperr", "Dump Error", "=", "error", CT_AE], ["downerr", "Down Ball Error", "=", "error", CT_AE], ["backrow", "Back Row Fault", "=", "error"], ["bout", "Block Out Kill", "#", "earned"]]], // bout 은 맨 끝 (원래 단축키 번호 그대로),
  ["set", "Set", [["t1", "1-Set (In)", "!"], ["t2", "2-Set (In)", "+"], ["t3", "3-Set (In)", "#"], ["t1o", "1-Set (Out)", "!"], ["t2o", "2-Set (Out)", "+"], ["t3o", "3-Set (Out)", "#"], ["terr", "Set Error", "=", "error"]]],
  ["block", "Block", [["blk", "Block", "#", "earned"], ["bast", "Block Assist", "+"], ["binplay", "Block In Play", "!"], ["half", "half block", "!"], ["berr", "Block Error", "=", "error", ["Into Net", "Out"]]]],
  ["dig", "Dig", [["dtip", "Tip Dig", "+"], ["ddump", "Dump Dig", "+"], ["ddown", "Down Ball Dig", "+"], ["dig", "Spike Dig", "+"], ["dblk", "block dig", "+"],
    ["dtiperr", "Tip Dig Error", "=", "error"], ["ddumperr", "Dump Dig Error", "=", "error"], ["ddownerr", "Down Ball Dig Error", "=", "error"], ["derr", "Spike Dig Error", "=", "error"]]],
  ["free", "Pass", [["fbr", "F.B. Return In Play", "!"], ["fop", "Over Pass In Play", "-"], ["f1", "1-Free Ball Pass", "!"], ["f2", "2-Free Ball Pass", "+"], ["f3", "3-Free Ball Pass", "#"]]],
  ["fault", "Fault & Error", [["unk", "????", "!"], ["hand", "Ball Handling", "=", "error"], ["net", "Net Fault", "=", "error"], ["under", "Under Net", "=", "error"], ["over", "Over Net", "=", "error"], ["whose", "Whose Ball?", "=", "error"],
    ["bret", "Ball Return Err", "=", "error"], ["fbre", "Free Ball Recv Err", "=", "error"], ["rotf", "Out of Rotation", "=", "error"], ["outc", "Outside Court", "=", "error"]]],
];
const CT_ACT = Object.fromEntries(CT_MENU.flatMap(([sk, , l]) => l.map(a => [a[0], { skill: sk, code: a[0], name: a[1], grade: a[2], res: a[3] || "", det: a[4] || null }])));
const CT_NOLIB = ["serve", "attack", "block"]; // 리베로는 서브·공격·블로킹 없음
const CT_POS = ["OH", "MB", "OP", "S"];
const CT_PT = "pt"; // 누가 땄는지만 (선수 없이)
const CT_SUB = "sub"; // 교체 (zone = 바뀐 자리 1~6, kind = 들어온 선수 포지션, detail = 나간 선수)
const CT_LIB = "lib"; // 코트에 서는 리베로 바꾸기 (리베로 2명일 때)
const CT_CFG = "cfg"; // Settings: 경기 중 로테·서브·랠리 맞추기 (예전 프로그램 Game Settings)
// 예전 프로그램에 더한 것: 공격(득점 · Hit In Play)을 고르면 공이 떨어진 자리를 상대 코트 그림에서 누름 (건너뛰기 가능)
// x · y = 공격한 팀 쪽에서 네트를 보고 0~100 (y 0 = 네트), zone = 구역 (앞 4·3·2 / 가운데 7·8·9 / 뒤 5·6·1)
// 예전 프로그램에 더한 것 2: 서브 종류 (플로터 · 스파이크) — kind 칸에 float · jump. 선수마다 마지막에 고른 것을 기억
const CT_STYPE = [["float", "플로터", "f"], ["jump", "스파이크", "j"]];
const CT_STN = Object.fromEntries(CT_STYPE.map(x => [x[0], x[1]]));
// 예전 프로그램에 더한 것 4: 공격 종류(고르면, 안 골라도 됨) — 공격 동작을 고르는 창 위 칩. kind 칸에 저장 (실시간 기록과 같은 이름). 포지션에 맞는 것만 먼저, "더보기"로 전부
const CT_ATYPE = [["lo", "레프트 오픈"], ["lq", "레프트 퀵"], ["ro", "라이트 오픈"], ["rq", "라이트 퀵"], ["a", "A퀵"], ["b", "B퀵"], ["mv", "이동"], ["fc", "앞차"], ["bc", "백차"], ["pipe", "파이프"], ["back", "백어택"], ["dir", "다이렉트"], ["etc", "그 외"]];
const CT_ATN = Object.fromEntries(CT_ATYPE), CT_ATPOS = { OH: ["lo", "lq", "fc", "bc", "pipe", "dir"], OP: ["ro", "rq", "bc", "back", "dir"], MB: ["a", "b", "mv", "dir"] };
const ctStKey = c => `${c.side}:${c.v}`;
const ctStype = c => { const S = sc(); if (S.stypes && S.stypes[ctStKey(c)] !== undefined) return S.stypes[ctStKey(c)];
  const m = scMatch(), l = (S.events[m.id] || []).filter(e => e.skill === "serve" && e.side === c.side && ctSame(e.player_id != null ? e.player_id : e.opp_no, c.v) && e.kind); return l.length ? l[l.length - 1].kind : null; };
// 예전 프로그램에 더한 것 3: 서브(Ace · 1~3-serve)도 공격처럼 상대 코트에서 떨어진 자리를 누름. 범실은 자리 없이
// 강타 · 연타: Tip · Dump (득점 · 범실) = 연타, Hit In Play 는 떨어진 자리 단계에서 고름 (shot = "soft", 비면 강타)
const CT_SOFT = ["tip", "dump", "tiperr", "dumperr"], ctSoft = e => CT_SOFT.includes(e.action) || e.shot === "soft";
const CT_SHOT = [["", "강타", "h"], ["soft", "연타", "s"]];
const CT_SPOT = a => (a.skill === "attack" || a.skill === "serve") && !a.det && a.res !== "error";
const CT_ZROWS = [[4, 3, 2], [7, 8, 9], [5, 6, 1]];
const ctZone = (x, y) => CT_ZROWS[Math.min(2, Math.floor(y / 33.34))][Math.min(2, Math.floor(x / 33.34))];
const ctZoneXY = z => { for (let r = 0; r < 3; r++) { const c = CT_ZROWS[r].indexOf(z); if (c >= 0) return { x: c * 33 + 17, y: r * 33 + 17 }; } return null; };
// 공격 범실 중 아웃(Out)도 어디로 나갔는지 찍음 (코트 밖)
const ctOutAtk = (code, det) => { const a = CT_ACT[code]; return !!a && a.skill === "attack" && a.res === "error" && det === "Out"; };
// 코트 밖: 옆 · 뒤로 20%씩 (x -20~120, y 0~120). 누르는 코트(tap)나 밖 점이 있으면 바깥까지 그림
const CT_OUT = 20, ctOut = d => d.x < 0 || d.x > 100 || d.y > 100;
const ctTapXY = (svg, ev) => { const r = svg.getBoundingClientRect(), O = CT_OUT, fx = (ev.clientX - r.left) / r.width * (100 + 2 * O) - O, fy = (ev.clientY - r.top) / r.height * (100 + O) - O;
  return { x: Math.max(-O, Math.min(100 + O, Math.round(100 - fx))), y: Math.max(0, Math.min(100 + O, Math.round(100 - fy))) }; };
const ctSpotZone = p => ctOut(p) ? null : ctZone(p.x, p.y);
// 코트 그림 (300 × 300, 네트가 아래 = 공격한 팀 쪽에서 봄). dots: [{x, y, c}]
function ctCourtSvg(dots, tap) {
  const W = 300, M = CT_OUT * 3, wide = tap || (dots || []).some(ctOut);
  const g = `${wide ? `<rect x="${-M}" y="${-M}" width="${W + 2 * M}" height="${W + M}" class="lv-c-out"/><rect x="0" y="0" width="${W}" height="${W}" class="lv-c-in"/>` : ""}<rect x="1" y="1" width="${W - 2}" height="${W - 2}" class="lv-c-bd"/><line x1="0" y1="${W - 1}" x2="${W}" y2="${W - 1}" class="lv-c-net"/><line x1="0" y1="200" x2="${W}" y2="200" class="lv-c-al"/>
    <line x1="100" y1="0" x2="100" y2="${W}" class="lv-c-g"/><line x1="200" y1="0" x2="200" y2="${W}" class="lv-c-g"/><line x1="0" y1="100" x2="${W}" y2="100" class="lv-c-g"/>`;
  const pts = (dots || []).map(d => `<circle cx="${(100 - d.x) * 3}" cy="${(100 - d.y) * 3}" r="${tap ? 8 : 6}" class="lv-dot ${d.c || ""}"/>`).join("");
  return `<svg class="lv-c ${tap ? "big" : ""} ${wide ? "wide" : ""}" viewBox="${wide ? `${-M} ${-M} ${W + 2 * M} ${W + M}` : `0 0 ${W} ${W}`}" ${tap ? 'id="ctCourtTap"' : ""} role="img" aria-label="상대 코트">${g}${pts}</svg>`;
}
// 9인제 (예전 프로그램 그대로): 자리 고정, 로테이션 없음. 네트 쪽부터 C·S / L·FS·BS·R / LB·CB·RB
const CT_POS9 = ["C", "S", "L", "FS", "BS", "R", "LB", "CB", "RB"];
const CT_ROWS9 = [[0, 1], [2, 3, 4, 5], [6, 7, 8]];
const ctNine = m => !!m && m.division === "9";
const ctSame = (a, b) => a != null && b != null && String(a) === String(b);
// 이 리베로가 지금 코트 안에 서 있나 (그럼 옆 칸 리베로 줄엔 안 보임)
const ctLibOn = (s, side, v) => !s.nine && [1, 2, 3, 4, 5, 6].some(z => { const x = ctSideAt(s, side, z); return x.lib && ctSame(x.v, v); });
// 코트 옆 좁은 칸용 짧은 이름: 경상국립대학교 → 경상국립대
const ctShort = n => String(n || "").replace(/대학교(?=\s|$)/g, "대");
const ctLibs = (L, side) => ((L[side] || {}).libero || []).filter(x => x !== "" && x != null);
const ctIsLib = (L, v, side = "us") => ctLibs(L, side).some(x => ctSame(x, v));
const ctOther = s => s === "us" ? "opp" : "us";
// 분석 팀(us) · 상대 팀(opp). m.team이 있으면 분석 팀도 SNU가 아닌 팀 → 두 팀 다 등번호로 (SNU면 명단 선수)
const ctTA = m => (m && m.team) || SNU_NAME;
const ctTB = m => (m && m.opponent) || "상대";
const ctTN = (m, side) => side === "us" ? ctTA(m) : ctTB(m);
const ctRos = (m, side) => side === "us" && !(m && m.team);
const ctLu = m => m.lineup || {};
// 세트별 라인업: lineup.sets[n].us · .opp 가 있으면 그 세트부터 그 라인업 (다음에 바뀐 세트 전까지). 없으면 경기 라인업(lineup.us · opp)
const ctLuSrc = (L, side, n) => { let k = 0; for (const [x, v] of Object.entries(L.sets || {})) { const i = Number(x); if (i <= n && i > k && v && v[side]) k = i; } return k; };
const ctLuAt = (m, n) => { const L = ctLu(m), o = { ...L }; for (const side of ["us", "opp"]) { const k = ctLuSrc(L, side, n); if (k) o[side] = L.sets[k][side]; } return o; };
// 교류전(세트 수 자유)은 실제 대회처럼 세트마다 라인업: 2세트부터 그 세트 라인업이 없고 기록도 없으면 먼저 라인업을 넣음 (이전 세트 라인업 불러오기)
const ctLuOwn = (m, n) => n === 1 ? ctReady(m) : !!(((ctLu(m).sets || {})[n] || {}).us || ((ctLu(m).sets || {})[n] || {}).opp);
const ctLuNeed = (m, ev, n) => !ctNine(m) && !ctRules(m).bo && n > 1 && !ctLuOwn(m, n) && !ev.some(e => e.set_no === n && e.action);
// 교체 선수(번호 팀): lineup[side].bench = [{no, pos}] — Edit Lineup 에서 넣음. 들어올 때 · 분석 표 포지션은 이것 먼저
const ctBenchPos = (L, side, v) => { const b = ((L[side] || {}).bench || []).find(x => ctSame(x.no, v)); return b ? b.pos || "" : ""; };
// 분석용: 모든 세트 라인업을 합친 것 (포지션 · 리베로 찾기)
const ctLuAll = m => { const L = ctLu(m), o = { ...L }, ex = Object.values(L.sets || {}).filter(Boolean);
  for (const side of ["us", "opp"]) { const l = [L[side], ...ex.map(x => x[side])].filter(Boolean); if (l.length < 2) continue;
    o[side] = { slots: l.flatMap(x => x.slots || []), pos: l.flatMap(x => (x.slots || []).map((_, i) => (x.pos || [])[i] || "")), libero: [...new Set(l.flatMap(x => x.libero || []))], bench: l.flatMap(x => x.bench || []) }; }
  return o; };
// 번호로 넣는 팀 이름이 서울대 · SNU · SNUVT 면 우리 부원 정보(이름 · 포지션)를 등번호로 붙이고 시즌 누적에도 넣음
const SNU_RE = /^\s*(서울대(학교)?|snu\s*vt|snu)(\s*배구부)?\s*$/i;
// 팀 이름 통일: 국민대 · 국민대학교 · KMU → "국민대 VAT", 서울대 · SNU · SNUVT → "서울대배구부" (입력할 때 자동으로 바꿈)
const SNU_NAME = "서울대배구부", KMU_RE = /^\s*(국민대(학교)?|kmu|kookmin)(\s*(vat|배구부))?\s*$/i;
const teamNorm = s => { const t = String(s || "").trim(); return !t ? t : SNU_RE.test(t) ? SNU_NAME : KMU_RE.test(t) ? "국민대 VAT" : t; };
const ctSnuNo = (m, side) => !!m && !ctRos(m, side) && SNU_RE.test(ctTN(m, side));
const ctByNo = n => n == null || n === "" ? null : sortedPlayers().find(p => p.number != null && String(p.number) === String(n)) || null;
const ctNoPos = (m, side, n) => { if (!ctSnuNo(m, side)) return ""; const p = ctByNo(n), q = p ? String(p.pos || "").toUpperCase() : ""; return CT_POS.includes(q) ? q : ""; };
const ctReady = m => { const L = ctLu(m), n = ctNine(m) ? 9 : 6; return L.us && (L.us.slots || []).length === n && L.us.slots.every(Boolean) && L.opp && (L.opp.slots || []).length === n && L.opp.slots.every(x => x !== "" && x != null); };
const ctRosterPos = id => { const p = playerOf(id) || {}; return CT_POS.includes(p.pos) ? p.pos : "OH"; }; // 명단 L 선수가 코트 6명이면 OH
// 리베로 자동 (우리·상대 둘 다): MB가 뒷줄(5·6, 그 팀 서브가 아닐 때 1)에 오면 그 자리에 리베로. 그 팀 서브 차례 1번 MB는 직접 서브
function ctSideAt(s, side, z) {
  const us = side === "us", r = us ? s.rot : s.orot, i = ((z - 1) + (r - 1)) % 6, slots = us ? s.usSlots : s.opSlots, pos = us ? s.usPos : s.opPos, lib = us ? s.lib : s.olib;
  const on = lib != null && !slots.some(x => ctSame(x, lib)) && pos[i] === "MB" && (z === 5 || z === 6 || (z === 1 && s.serve !== side));
  return on ? { v: lib, lib: true, pos: "L" } : { v: slots[i], lib: false, pos: pos[i] || "" };
}
// 세트 하나를 처음부터 다시 따라가며 지금 상태 계산 (되돌리기도 이걸로 맞음)
function ctState(m, ev, setNo) {
  const L = ctLuAt(m, setNo), st = (L.sets || {})[setNo] || {}, U = L.us || {}, O = L.opp || {}, nine = ctNine(m);
  const s = { n: setNo, nine, rot: nine ? null : st.rot || 1, orot: nine ? null : st.opp_rot || 1, serve: st.serve || "us", us: 0, op: 0, rally: 1, done: false, served: false, last: null, list: [],
    usSlots: [...(U.slots || [])], opSlots: [...(O.slots || [])],
    usPos: (U.slots || []).map((id, i) => nine ? CT_POS9[i] : (U.pos || [])[i] || (m.team ? ctNoPos(m, "us", id) : ctRosterPos(id))), opPos: (O.slots || []).map((n, i) => nine ? CT_POS9[i] : (O.pos || [])[i] || ctNoPos(m, "opp", n)),
    lib: nine ? null : ctLibs(L, "us")[0] ?? null, olib: nine ? null : ctLibs(L, "opp")[0] ?? null };
  for (const e of ev) {
    if (e.set_no !== setNo || !e.action) continue;
    s.list.push(e);
    const us = e.side === "us", v = us ? e.player_id : e.opp_no, slots = us ? s.usSlots : s.opSlots;
    if (e.action === CT_CFG) { if (!nine) { if (e.rot) s.rot = e.rot; if (e.opp_rot) s.orot = e.opp_rot; } if (e.serve) s.serve = e.serve; if (e.rally) s.rally = e.rally; s.done = false; s.served = false; s.last = null; continue; }
    if (e.action === CT_LIB) { if (ctIsLib(L, v, e.side) && !slots.some(x => ctSame(x, v))) { if (us) s.lib = v; else s.olib = v; } continue; }
    if (e.action === CT_SUB) { const i = (e.zone || 0) - 1;
      if (i >= 0 && i < slots.length) { slots[i] = v; if (!nine) (us ? s.usPos : s.opPos)[i] = (!ctRos(m, e.side) && ctBenchPos(L, e.side, v)) || e.kind || (ctRos(m, e.side) ? ctRosterPos(v) : ctNoPos(m, e.side, v) || (us ? s.usPos : s.opPos)[i]); }
      // 리베로(L)를 일반 선수(OH 등)로 넣으면 리베로 자리는 다른 리베로가 (없으면 리베로 없이)
      const cur = us ? s.lib : s.olib;
      if (ctSame(cur, v)) { const nx = ctLibs(L, e.side).find(x => !ctSame(x, v) && !slots.some(y => ctSame(y, x))) ?? null; if (us) s.lib = nx; else s.olib = nx; }
      continue; }
    if (e.skill === "serve") { s.serve = e.side; s.done = false; s.served = true; s.last = null; }
    // 리시브: 이 랠리에 아직 서브가 없으면 서브 리시브(서브 기록을 빼먹음) → 상대 서브로 새 랠리. 서브가 이미 있으면 랠리 중 받은 공이라 서브권은 그대로
    else if (e.skill === "receive" && !s.served) { s.serve = ctOther(e.side); s.done = false; s.served = true; s.last = null; }
    if (e.point) {
      if (e.point === "us") { s.us++; if (s.serve === "opp" && !nine) s.rot = s.rot % 6 + 1; s.serve = "us"; }
      else { s.op++; if (s.serve === "us" && !nine) s.orot = s.orot % 6 + 1; s.serve = "opp"; }
      s.rally++; s.done = true; s.served = false; s.last = null;
    } else if (e.action !== CT_PT && !s.done) s.last = e;
  }
  return s;
}
const ctName = (side, v) => { const m = scMatch(); if (ctRos(m, side)) { const p = playerOf(v); return p ? { no: p.number != null ? String(p.number) : "", nm: p.name } : { no: "", nm: "?" }; }
  const p = ctSnuNo(m, side) ? ctByNo(v) : null; return { no: String(v ?? ""), nm: p ? p.name : "" }; };
// 분석 표 포지션: 명단 선수는 명단 포지션, 번호 팀은 라인업 포지션 → 교체 때 고른 포지션 → (서울대면) 부원 포지션. 리베로는 L
function ctPosOf(m, side, v, ev) {
  const L = ctLuAll(m); if (ctIsLib(L, v, side)) return "L";
  if (ctRos(m, side)) { const p = playerOf(v); const q = p ? String(p.pos || "").toUpperCase() : ""; return q === "LI" ? "L" : q; }
  const T = L[side] || {}, i = (T.slots || []).findIndex(x => ctSame(x, v)); if (i >= 0 && (T.pos || [])[i]) return T.pos[i];
  { const bp = ctBenchPos(L, side, v); if (bp) return bp; }
  const sb = (ev || []).filter(e => e.action === CT_SUB && e.side === side && ctSame(e.opp_no, v) && e.kind).pop(); if (sb) return sb.kind;
  return ctNoPos(m, side, v);
}
function ctBtn(side, v, z, serving, lib, mini, pos) {
  const n = ctName(side, v);
  return `<button type="button" class="ct-p ${side} ${serving ? "srv" : ""} ${lib ? "lib" : ""} ${mini ? "mini" : ""}" data-act="ctpick" data-side="${side}" data-v="${esc(v)}" ${z ? `data-z="${z}"` : ""}><b>${esc(n.no || "–")}</b>${n.nm ? `<span>${esc(n.nm)}</span>` : ""}${z ? `<i>${z}</i>` : ""}${pos ? `<em>${esc(pos)}</em>` : ""}</button>`;
}
// 휴대폰을 옆으로 눕히면(가로) 예전 프로그램처럼 왼쪽 팀 | 네트 | 오른쪽 팀, 휴대폰 가로에선 화면을 꽉 채움 (세로는 위·아래)
const ctLand = () => matchMedia("(orientation: landscape)").matches;
matchMedia("(orientation: landscape)").addEventListener("change", () => { if (state.view === "scout" && sc().tab === "court" && scMatch() && document.getElementById("sheet").hidden) { state.dirty = false; render(); } });
const ctFlip = () => { try { return localStorage.getItem("snuvt-ctflip") === "1"; } catch (e) { return false; } };
// 세트 칩: 1~3세트 (예전 기록에 4 · 5세트가 있으면 그것도)
// 3판 2선승: 1 · 2세트를 한 팀이 다 이기면 3세트는 안 보임(3세트 기록이 있으면 보임). 예전 기록에 4 · 5세트가 있으면 그것도
// 세트 수 자유(교류전): 기록이 있는 세트까지 + (기록 화면) 고른 세트 · 끝난 마지막 세트 다음 세트
const ctLastSet = ev => ev.reduce((a, e) => e.action && e.set_no > a ? e.set_no : a, 0);
const ctSetWins = (m, ev) => { const w = { us: 0, opp: 0 }, by = {}, N = Math.max(3, ctLastSet(ev)); for (let n = 1; n <= N; n++) { const s = ctState(m, ev, n), x = ctWinner(m, s.us, s.op, n); by[n] = x; if (x) w[x]++; } return { w, by }; };
const ctMatchOver = (m, ev) => { if (!ctRules(m).bo) return null; const { w } = ctSetWins(m, ev); return w.us >= 2 ? "us" : w.opp >= 2 ? "opp" : null; };
const ctSetNos = (ev, m = scMatch(), rec = false) => {
  if (m && !ctRules(m).bo) { let N = Math.max(1, ctLastSet(ev)); if (rec) { N = Math.max(N, sc().sel.set || 1); const s = ctState(m, ev, N); if (ctWinner(m, s.us, s.op, N)) N++; } return Array.from({ length: N }, (_, i) => i + 1); }
  const { by } = m ? ctSetWins(m, ev) : { by: {} }, skip3 = by[1] && by[1] === by[2] && !ev.some(e => e.set_no === 3);
  return [...new Set([1, 2, ...(skip3 ? [] : [3]), ...ev.filter(e => e.set_no > SET_MAX).map(e => e.set_no)])].sort((a, b) => a - b); };
// 같이 보는 기기 맞추기: 경기를 열어 두면 15초마다 서버 기록을 다시 받아 다른 기기의 입력 · 지우기를 반영 (보낼 게 남아 있으면 건너뜀)
setInterval(async () => {
  if (state.view !== "scout" || !state.scoutId || sc().live || sc().ins || document.hidden || ctQ.busy || ctQ.list.length) return;
  const S = sc(), mid = state.scoutId, before = S.events[mid]; if (!before) return;
  try {
    const [ev, pt] = await Promise.all([scPaged("scout_events", q => q.eq("match_id", mid)), scPaged("scout_points", q => q.eq("match_id", mid))]);
    if (ctQ.busy || ctQ.list.length || S.events[mid] !== before) return;
    const sig = l => l.length + ":" + l.map(e => e.id).join(",");
    if (sig(ev) === sig(before)) return;
    [S.events[mid], S.points[mid]] = ctQApply(mid, ev, pt);
    if (document.getElementById("sheet").hidden) { state.dirty = false; render(); }
  } catch (e) { /* 다음에 다시 */ }
}, 15000);
// 코트 화면
function ctPad(m, ev) {
  const S = sc(), setNo = S.sel.set || 1, L = ctLuAt(m, setNo);
  if (!ctReady(m)) return `<div class="panel ct-empty"><b>라인업 없음</b>${can("analysis") ? `<button class="btn primary" type="button" data-act="ctlineup">라인업 넣기</button>` : ""}</div>`;
  if (!S.ins) ctAutoFix(m);
  ev = ctEv(m);
  if (ctLuNeed(m, ev, setNo)) return `<div class="panel ct-bar"><div class="sc-row"><span class="sc-k">세트</span>${ctSetNos(ev, m, true).map(n => scChip("scset", n, setNo, n)).join("")}</div></div>
    <div class="panel ct-empty"><b>${setNo}세트 라인업</b>${can("analysis") ? `<div class="row"><button class="btn primary" type="button" data-act="ctluprev">이전 세트 라인업 불러오기</button><button class="btn" type="button" data-act="ctlineup">새로 넣기</button></div>` : ""}</div>`;
  const s = ctState(m, ev, setNo), flip = ctFlip();
  // 아래 칸: 앞줄(네트) 4·3·2, 뒷줄 5·6·1 / 위 칸: 뒷줄 1·6·5, 앞줄 2·3·4 (영상 방향에 맞게 뒤집기)
  const half = (side, top) => { const srv = s.serve === side && !s.last;
    const rows = top ? [[1, 6, 5], [2, 3, 4]] : [[4, 3, 2], [5, 6, 1]];
    return `<div class="ct-half ${side}">${rows.map(row => `<div class="ct-row">${row.map(z => { const x = ctSideAt(s, side, z); return ctBtn(side, x.v, z, srv && z === 1, x.lib, false, x.pos); }).join("")}</div>`).join("")}</div>`; };
  // 리베로 줄 (작게): 지금 코트 리베로는 색칠, 일반 선수로 들어간 리베로는 빠짐
  const libRow = side => { const slots = side === "us" ? s.usSlots : s.opSlots, cur = side === "us" ? s.lib : s.olib;
    const l = ctLibs(L, side).filter(x => !slots.some(y => ctSame(y, x)) && !ctLibOn(s, side, x));
    if (s.nine) return `<div class="ct-lrow ${side}"><span class="sc-k">${esc(ctTN(m, side))}</span><button class="btn small ct-subbtn" type="button" data-act="ctsubopen" data-side="${side}">교체</button></div>`;
    return `<div class="ct-lrow ${side}"><span class="sc-k">${esc(ctTN(m, side))}</span>${l.length ? `<span class="ct-lk">L</span>${l.map(v => ctBtn(side, v, 0, false, ctSame(v, cur), true)).join("")}` : ""}<button class="btn small ct-subbtn" type="button" data-act="ctsubopen" data-side="${side}">교체</button></div>`; };
  const recent = s.list.slice(-6).reverse(), q = ctQ.list.length;
  // 9인제: 자리 고정 (위 칸은 뒤집어서)
  const half9 = (side, top) => { const slots = side === "us" ? s.usSlots : s.opSlots, pos = side === "us" ? s.usPos : s.opPos;
    const rows = top ? CT_ROWS9.slice().reverse().map(r => r.slice().reverse()) : CT_ROWS9;
    return `<div class="ct-half ${side} nine">${rows.map(r => `<div class="ct-row" style="grid-template-columns:repeat(${r.length},minmax(0,1fr))">${r.map(i => ctBtn(side, slots[i], 0, false, false, false, pos[i])).join("")}</div>`).join("")}</div>`; };
  const H = s.nine ? half9 : half, land = ctLand(), LS = flip ? "opp" : "us", RS = ctOther(LS);
  // 가로: 왼쪽 팀은 네트(오른쪽)를 보고 서서 위가 그 팀 왼쪽 → 열 = 뒷줄 5·6·1 | 앞줄 4·3·2, 오른쪽 팀은 반대 → 앞줄 2·3·4 | 뒷줄 1·6·5
  const colsH = (side, left) => { const srv = s.serve === side && !s.last;
    if (s.nine) { const slots = side === "us" ? s.usSlots : s.opSlots, pos = side === "us" ? s.usPos : s.opPos, cols = left ? CT_ROWS9.slice().reverse() : CT_ROWS9.map(r => r.slice().reverse());
      return `<div class="ct-hh" style="grid-template-columns:repeat(3,minmax(0,1fr))">${cols.map(c => `<div class="ct-col">${c.map(i => ctBtn(side, slots[i], 0, false, false, false, pos[i])).join("")}</div>`).join("")}</div>`; }
    return `<div class="ct-hh">${(left ? [[5, 6, 1], [4, 3, 2]] : [[2, 3, 4], [1, 6, 5]]).map(c => `<div class="ct-col">${c.map(z => { const x = ctSideAt(s, side, z); return ctBtn(side, x.v, z, srv && z === 1, x.lib, false, x.pos); }).join("")}</div>`).join("")}</div>`; };
  // 가로 양 끝: 그 팀 이름 · 리베로 · 교체 (예전 프로그램 SUB 칸 자리)
  const strip = side => { const slots = side === "us" ? s.usSlots : s.opSlots, cur = side === "us" ? s.lib : s.olib, l = s.nine ? [] : ctLibs(L, side).filter(x => !slots.some(y => ctSame(y, x)) && !ctLibOn(s, side, x));
    return `<div class="ct-side ${side}"><b class="ct-sname" title="${esc(ctTN(m, side))}">${esc(ctShort(ctTN(m, side)))}</b>${l.map(v => ctBtn(side, v, 0, false, ctSame(v, cur), true)).join("")}<button class="btn small ct-subbtn" type="button" data-act="ctsubopen" data-side="${side}">교체</button></div>`; };
  const court = land ? `${strip(LS)}${colsH(LS, true)}<div class="ct-netv" aria-hidden="true"><span>네트</span></div>${colsH(RS, false)}${strip(RS)}`
    : flip ? `${H("us", true)}<div class="ct-net"><span>네트</span></div>${H("opp", false)}` : `${H("opp", true)}<div class="ct-net"><span>네트</span></div>${H("us", false)}`;
  const tside = (side, right) => `<span class="ct-t ${right ? "opp" : "us"} ${s.serve === side ? "srv" : ""}">${right ? `${s.nine ? "" : `<small>R${side === "us" ? s.rot : s.orot}</small> `}${esc(ctTN(m, side))}` : `${esc(ctTN(m, side))}${s.nine ? "" : ` <small>R${side === "us" ? s.rot : s.orot}</small>`}`}</span>`;
  const score = land ? `${tside(LS, false)}<b class="num">${LS === "us" ? s.us : s.op} : ${LS === "us" ? s.op : s.us}</b>${tside(RS, true)}` : "";
  const insBar = S.ins && S.ins.mid === m.id ? `<div class="ct-ins" role="status"><span><b>끼워 넣는 중</b> · ${setNo}세트 ${esc(S.ins.label)} — 지금 코트 · 점수는 그 자리 기준</span><button class="btn primary small" type="button" data-act="ctinsend">끝내기</button></div>` : "";
  return `<div class="ct-wrap ${land ? "h" : ""}">${insBar}<div class="panel ct-bar">
      <div class="sc-row"><span class="sc-k">세트</span>${ctSetNos(ev, m, true).map(n => scChip("scset", n, setNo, n)).join("")}<span class="ct-tools">${q ? `<span class="chip warn" title="연결되면 저장">대기 ${q}</span>` : ""}</span></div>
      <div class="ct-score">${score || `<span class="ct-t us ${s.serve === "us" ? "srv" : ""}">${esc(ctTA(m))}${s.nine ? "" : ` <small>R${s.rot}</small>`}</span><b class="num">${s.us} : ${s.op}</b><span class="ct-t opp ${s.serve === "opp" ? "srv" : ""}">${s.nine ? "" : `<small>R${s.orot}</small> `}${esc(m.opponent || "상대")}</span>`}</div>
      <div class="ct-info small muted">Set ${setNo} ${can("analysis") ? `<button type="button" class="btn link small ct-pts" data-act="ctpts">${ctTarget(m, setNo)}점</button>` : `(${ctTarget(m, setNo)}점)`} · ${s.nine ? "9인제" : `Rot ${s.rot}:${s.orot}`} · Rally ${s.rally}</div>
      ${(w => { if (!w) return ""; const all = sc().events[m.id] || [], over = ctMatchOver(m, all), sw = ctSetWins(m, all).w;
        return `<div class="ct-end"><b>${setNo}세트 ${esc(ctTN(m, w))} 승 · ${s.us}:${s.op}${over ? ` — 경기 끝 ${esc(ctTN(m, over))} ${Math.max(sw.us, sw.opp)}:${Math.min(sw.us, sw.opp)}` : ""}</b>${!over && (setNo < SET_MAX || !ctRules(m).bo) ? `<button class="btn primary small" type="button" data-act="scset" data-v="${setNo + 1}">${setNo + 1}세트로</button>` : ""}</div>`; })(ctWinner(m, s.us, s.op, setNo))}
      <div class="ct-btns">
        <button class="btn small" type="button" data-act="ctundo" ${s.list.length ? "" : "disabled"}>Undo</button>
        <button class="btn small" type="button" data-act="ctcfg">Settings</button>
        <button class="btn small" type="button" data-act="ctflip">Change Court</button>
        ${can("analysis") ? `<button class="btn small" type="button" data-act="ctlineup">Edit Lineup</button>` : ""}
        <button class="btn small ct-more" type="button" data-act="scxlsx" data-id="${esc(m.id)}">Export Excel</button>
      </div>
    </div>
    <div class="ct-court ${land ? "h" : ""}">${court}</div>
    ${land ? `<div class="ct-last small">${recent[0] ? ctLabel(recent[0]) : "Ready… 선수를 눌러 기록"}</div>` : `<div class="ct-extra">${flip ? libRow("us") + libRow("opp") : libRow("opp") + libRow("us")}</div>`}
    <section class="sec ct-recs"><div class="sec-head"><h3>${S.recAll ? `${setNo}세트 전체 기록` : "방금 기록"} <span class="small muted">${s.list.length}개</span></h3>${s.list.length ? `<button class="btn link small" type="button" data-act="ctrecall">${S.recAll ? "접기" : "전체 기록 · 고치기"}</button>` : ""}</div>
      ${recent.length ? `<ul class="watch sc-recent ct-rec">${(S.recAll ? s.list.slice().reverse() : recent).map(e => `<li class="${e._pending ? "ct-pend" : ""}"><span class="num small">${esc(e.score || "")}</span><span class="small ct-l">${ctLabel(e)}<small class="ct-by">${esc(ctBy(e))}</small></span>${e.point ? `<span class="chip ${e.point === "us" ? "ok" : "warn"}">${esc(ctTN(m, e.point))} 점수</span>` : ""}${ctCanEdit(e) ? `<button class="btn link small ct-ed" type="button" data-act="ctrec" data-id="${esc(e.id)}" aria-label="고치기 · 지우기 · 넣기">⋯</button>` : ""}</li>`).join("")}</ul>` : emptyLine("기록 없음")}
    </section></div>`;
}
// 기록 줄 아래 작게: 누가 · 언제(시:분:초)
function ctBy(e) {
  const S = sc(), me = e.author && e.author === uid(), map = (S.authors || {})[e.match_id];
  const miss = S.authorsMiss = S.authorsMiss || {}, k = e.match_id + ":" + e.author;
  if (e.author && !me && e.match_id && !(map && e.author in map) && !miss[k]) { miss[k] = 1; setTimeout(() => scAuthors(e.match_id, true), 0); }
  const nm = me ? ((playerOf(state.myPid) || {}).name || "나") : ((map || {})[e.author] || "");
  const d = e.created_at ? new Date(e.created_at) : null, p2 = n => String(n).padStart(2, "0");
  return [nm, d && !isNaN(d) ? `${d.getMonth() + 1}/${d.getDate()} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}` : ""].filter(Boolean).join(" · ");
}
function ctLabel(e) {
  const m = scMatch(), a = CT_ACT[e.action], who = ctRos(m, e.side) ? (() => { const p = playerOf(e.player_id); return p ? `${pNo(p)}${esc(p.name)}` : SNU_NAME; })() : `${esc(ctTN(m, e.side))} #${e.opp_no ?? "?"}${(n => n ? ` ${esc(n)}` : "")(e.opp_no != null ? ctName(e.side, e.opp_no).nm : "")}`;
  if (e.action === CT_PT) return `${esc(ctTN(m, e.side))} 점수`;
  if (e.action === CT_LIB) return `리베로 바꿈 · ${who}`;
  if (e.action === CT_CFG) return `Settings · ${e.rot ? `Rot ${e.rot}:${e.opp_rot} · ` : ""}서브 ${esc(ctTN(m, e.serve === "opp" ? "opp" : "us"))} · Rally ${e.rally || 1}`;
  if (e.action === CT_SUB) return `교체 · ${who}${e.kind ? ` (${esc(e.kind)})` : ""} 들어감${e.detail ? ` ↔ ${esc(e.detail)}` : ""}`;
  return `${who} · ${a ? esc(a.name) : esc(e.action)}${e.skill === "serve" && CT_STN[e.kind] ? ` · ${CT_STN[e.kind]}` : ""}${e.skill === "attack" && CT_ATN[e.kind] ? ` · ${CT_ATN[e.kind]}` : ""}${e.action === "inplay" && e.shot === "soft" ? " · 연타" : ""}${e.detail ? ` (${esc(e.detail)})` : ""}${e.zone ? ` → ${e.zone}` : e.x != null && ctOut(e) ? " → 코트 밖" : ""}`;
}
// 지금 리베로로 뛰는 중인가 (코트 6명 칸이 아닌 리베로)
const ctLibActing = (m, s, side, v) => !s.nine && ctIsLib(ctLuAt(m, s.n), v, side) && !(side === "us" ? s.usSlots : s.opSlots).some(x => ctSame(x, v));
// 선수를 누르면: 동작 고르기 창
function ctOpen(side, v, z) {
  const S = sc(), m = scMatch(), s = ctState(m, ctEv(m), S.sel.set || 1);
  const slots = side === "us" ? s.usSlots : s.opSlots, i = slots.findIndex(x => ctSame(x, v)), libAct = ctLibActing(m, s, side, v);
  const cur = side === "us" ? s.lib : s.olib;
  if (i < 0 && (!libAct || !ctSame(v, cur))) return ctSubOpen(side, { inn: v }); // 벤치 · 안 뛰는 리베로 → 교체
  S.ct = { side, v, z: z || null, cat: null, act: null }; // 예전 프로그램처럼: 카테고리 → 결과 → 세부
  ctSheet();
}
function ctSubOpen(side, o) {
  const S = sc(), m = scMatch(), s = ctState(m, ctEv(m), S.sel.set || 1), slots = side === "us" ? s.usSlots : s.opSlots;
  const out = o.out != null ? o.out : null, pos = out != null ? (side === "us" ? s.usPos : s.opPos)[out] || null : null;
  S.ct = { side, v: o.v ?? null, cat: "sub", out, inn: o.inn ?? null, pos };
  if (o.inn != null && slots.some(x => ctSame(x, o.inn))) S.ct.inn = null;
  ctSheet();
}
// 교체 번호를 치면 교체 선수로 넣어 둔 번호의 포지션으로
document.addEventListener("input", e => { if (!e.target || e.target.id !== "ctSubNo") return; const S = sc(), m = scMatch(); if (!S.ct || !m) return;
  const bp = ctBenchPos(ctLuAt(m, S.sel.set || 1), S.ct.side, e.target.value.trim()); if (bp && bp !== S.ct.pos) { S.ct.inn = e.target.value.trim(); S.ct.pos = bp; document.querySelectorAll('#sheet [data-act="ctsubpos"]').forEach(x => x.classList.toggle("on", x.dataset.v === bp)); } });
// 교체 창: 나갈 선수(코트 6명) · 들어올 선수(벤치 · 리베로 / 상대는 번호) · 포지션 → 교체
function ctSubHtml(m, s) {
  const c = sc().ct, side = c.side, us = side === "us", L = ctLuAt(m, s.n), slots = us ? s.usSlots : s.opSlots, pos = us ? s.usPos : s.opPos, r = us ? s.rot : s.orot, cur = us ? s.lib : s.olib;
  const nm = v => { const n = ctName(side, v); return `${n.no ? "#" + n.no : ""} ${n.nm}`.trim(); };
  const outs = (s.nine ? CT_ROWS9.flat().map(i => [i, ""]) : [4, 3, 2, 5, 6, 1].map(z => [((z - 1) + (r - 1)) % 6, z])).map(([i, z]) => `<button type="button" class="ct-sb ${c.out === i ? "on" : ""}" data-act="ctsubout" data-i="${i}">${z ? `<i>${z}</i>` : ""}<b>${esc(nm(slots[i]))}</b><small>${esc(pos[i] || "")}</small></button>`).join("");
  const ins = ctRos(m, side) ? sortedPlayers().filter(p => !p.military && !slots.includes(p.id)).map(p => `<button type="button" class="ct-sb ${ctSame(c.inn, p.id) ? "on" : ""}" data-act="ctsubin" data-v="${esc(p.id)}"><b>${esc(pNo(p) + p.name)}</b><small>${esc(p.pos === "Li" ? "L" : p.pos || "")}</small></button>`).join("")
    : `<label class="fl sc-opp">번호<input id="ctSubNo" type="number" inputmode="numeric" min="0" max="99" value="${esc(c.inn ?? "")}"></label>${((L[side] || {}).bench || []).filter(b => !slots.some(y => ctSame(y, b.no))).map(b => `<button type="button" class="ct-sb ${ctSame(c.inn, b.no) ? "on" : ""}" data-act="ctsubin" data-v="${esc(b.no)}"><b>#${esc(b.no)}</b><small>${esc(b.pos || "")}</small></button>`).join("")}${ctLibs(L, side).filter(x => !slots.some(y => ctSame(y, x))).map(n => `<button type="button" class="ct-sb ${ctSame(c.inn, n) ? "on" : ""}" data-act="ctsubin" data-v="${esc(n)}"><b>#${esc(n)}</b><small>L</small></button>`).join("")}`;
  const libs = ctLibs(L, side).filter(x => !slots.some(y => ctSame(y, x)));
  return `${libs.length > 1 ? `<div class="sc-row"><span class="sc-k">코트 리베로</span>${libs.map(v => `<button type="button" class="chip sc-chip ${ctSame(v, cur) ? "on" : ""}" data-act="ctlib" data-side="${side}" data-v="${esc(v)}">${esc(nm(v))}</button>`).join("")}</div>` : ""}
    <div class="ct-subg"><div><p class="sc-k">나감</p><div class="ct-subl out">${outs}</div></div><div><p class="sc-k">들어옴</p><div class="ct-subl">${ins || `<span class="small muted">벤치 선수 없음</span>`}</div></div></div>
    ${s.nine ? "" : `<div class="sc-row"><span class="sc-k">포지션</span>${CT_POS.map(p => `<button type="button" class="chip sc-chip ${c.pos === p ? "on" : ""}" data-act="ctsubpos" data-v="${p}">${p}</button>`).join("")}</div>`}
    <div class="row"><button class="btn primary" type="button" data-act="ctsubok">교체</button></div>`;
}
function ctSheet() {
  const S = sc(), c = S.ct; if (!c) return;
  const m = scMatch(), el = document.getElementById("sheet"), s = ctState(m, ctEv(m), S.sel.set || 1);
  const noEl = document.getElementById("ctSubNo"); if (noEl && c.cat === "sub" && !ctRos(m, c.side) && noEl.value !== "") c.inn = noEl.value;
  const libAct = c.v != null && ctLibActing(m, s, c.side, c.v);
  const cls = a => a[3] === "earned" ? "g-best" : a[3] === "error" ? "g-err" : a[2] === "#" || a[2] === "+" ? "g-good" : "g-ok";
  const grid = items => `<div class="ct-acts">${items.map(([act, attrs, cl, label], i) => `<button type="button" class="btn sc-g ${cl}" data-act="${act}" ${attrs}>${i < 9 ? `<kbd>${i + 1}</kbd>` : ""}${esc(label)}</button>`).join("")}</div>`;
  const cats = CT_MENU.filter(([k]) => !(libAct && CT_NOLIB.includes(k)));
  const n = c.v != null ? ctName(c.side, c.v) : null, who = n ? `${esc(ctTN(m, c.side))} ${esc(n.no ? "#" + n.no : "")} ${esc(n.nm)}${libAct ? ` <span class="chip">L</span>` : ""}` : "";
  let body, title, back = "";
  if (c.spot) { const a = CT_ACT[c.spot], out = ctOutAtk(c.spot, c.spotDet);
    title = `${who} · ${esc(a.name)}${out ? " (Out)" : ""}`; back = `<button type="button" class="btn link small back" data-act="ctback">뒤로</button>`;
    body = `<p class="small muted ct-spot-h">${out ? "아웃된 자리" : a.skill === "serve" ? "서브가 떨어진 자리" : "공이 떨어진 자리"} · ${esc(ctTN(m, ctOther(c.side)))} 코트</p>
      ${c.spot === "inplay" ? `<div class="ct-stype" role="radiogroup" aria-label="강타 · 연타">${CT_SHOT.map(([k, l, key]) => `<button type="button" class="${(c.shot || "") === k ? "on" : ""}" role="radio" aria-checked="${(c.shot || "") === k}" data-act="ctshotin" data-v="${k}">${l}${matchMedia("(hover: hover)").matches ? ` <kbd>${key.toUpperCase()}</kbd>` : ""}</button>`).join("")}</div>` : ""}
      <div class="lv-cwrap ct-spot">${ctCourtSvg([], true)}</div>
      <div class="row"><button type="button" class="btn" data-act="ctnospot">건너뛰기</button></div>`; }
  else if (c.cat === "sub") { body = ctSubHtml(m, s); title = `${esc(ctTN(m, c.side))} 교체`; if (c.v != null && (libAct || (c.side === "us" ? s.usSlots : s.opSlots).some(x => ctSame(x, c.v)))) back = `<button type="button" class="btn link small back" data-act="ctback">뒤로</button>`; }
  else if (!c.cat) { title = who;
    body = `<div class="ct-catg">${grid(cats.map(([k, l]) => ["ctcat", `data-v="${k}"`, `ct-cat ${c.side}`, l]))}</div>${c.v != null ? `<div class="row"><button type="button" class="btn link small" data-act="ctcat" data-v="sub">교체</button></div>` : ""}`; }
  else { const cat = CT_MENU.find(x => x[0] === c.cat) || CT_MENU[0], det = c.act && CT_ACT[c.act].det;
    title = `${who} · ${esc(det ? CT_ACT[c.act].name : cat[1])}`; back = `<button type="button" class="btn link small back" data-act="ctback">뒤로</button>`;
    const st = c.cat === "serve" && !det ? ctStype(c) : null, kb = matchMedia("(hover: hover)").matches;
    const stRow = c.cat === "serve" && !det ? `<div class="ct-stype" role="radiogroup" aria-label="서브 종류">${CT_STYPE.map(([k, l, key]) => `<button type="button" class="${st === k ? "on" : ""}" role="radio" aria-checked="${st === k}" data-act="ctstype" data-v="${k}">${l}${kb ? ` <kbd>${key.toUpperCase()}</kbd>` : ""}</button>`).join("")}</div>` : "";
    // 공격 종류 칩 (공격 동작 · 범실 이유 단계 둘 다)
    const posNow = c.cat === "attack" && c.v != null ? (() => { const sl = c.side === "us" ? s.usSlots : s.opSlots, i = sl.findIndex(x => ctSame(x, c.v)); return (i >= 0 ? (c.side === "us" ? s.usPos : s.opPos)[i] : "") || ctPosOf(m, c.side, c.v, S.events[m.id] || []); })() : "";
    const atKeys = c.cat === "attack" ? (c.atMore || !CT_ATPOS[posNow] ? CT_ATYPE.map(x => x[0]) : [...CT_ATPOS[posNow], ...(c.atype && !CT_ATPOS[posNow].includes(c.atype) ? [c.atype] : [])]) : [];
    const atRow = atKeys.length ? `<div class="ct-atype" role="radiogroup" aria-label="공격 종류">${atKeys.map(k => `<button type="button" class="chip sc-chip ${c.atype === k ? "on" : ""}" role="radio" aria-checked="${c.atype === k}" data-act="ctatype" data-v="${k}">${esc(CT_ATN[k])}</button>`).join("")}${c.atMore || !CT_ATPOS[posNow] ? "" : `<button type="button" class="chip sc-chip" data-act="ctatmore">더보기</button>`}</div>` : "";
    body = stRow + atRow + (det ? grid(det.map(d => ["ctdet", `data-v="${esc(d)}"`, "g-err", d])) : grid(cat[2].map(a => ["ctact", `data-a="${a[0]}"`, cls(a), a[1]]))); }
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${title}</h3><span class="row nowrap">${back}<button class="btn link" type="button" data-act="sheetclose">닫기</button></span></div>${body}`;
  el.hidden = false; document.body.classList.add("noscroll");
  const svg = document.getElementById("ctCourtTap");
  if (svg) svg.addEventListener("click", e => { const p = ctTapXY(svg, e); ctSave(c.spot, c.spotDet || null, { ...p, zone: ctSpotZone(p) }); });
}
/* 저장: 화면에 먼저 넣고(바로 다음 입력) 서버에는 차례대로 보냄. 인터넷이 끊겨도 대기열에 남았다가 다시 보냄 */
const ctQ = { list: [], busy: false, timer: null };
const ctQKey = "snuvt-ctq";
// 대기열 한 줄 = 넣기 { ev, pt } 또는 지우기 { del: 기록 id, match_id } (Undo). 지우기도 대기열에 넣어야 새로고침 · 인터넷 끊김에도 끝까지 지워짐
const ctQSave = () => { try { localStorage.setItem(ctQKey, JSON.stringify(ctQ.list.map(x => x.del ? { del: x.del, match_id: x.match_id } : { ev: x.ev, pt: x.pt }))); } catch (e) {} };
try { ctQ.list = (JSON.parse(localStorage.getItem(ctQKey) || "[]") || []).filter(x => x && (x.ev || x.del)); } catch (e) { ctQ.list = []; }
// 서버에서 불러온 기록에 대기열을 얹음: 지우기 기다리는 건 빼고, 아직 안 올라간 건 붙임 (새로고침해도 화면이 Undo · 입력한 그대로)
function ctQApply(mid, ev, pt) {
  const del = new Set(ctQ.list.filter(x => x.del && x.match_id === mid).map(x => x.del));
  ev = ev.filter(e => !del.has(e.id)); pt = pt.filter(p => !del.has(p.event_id));
  for (const x of ctQ.list) if (x.ev && x.ev.match_id === mid && !ev.some(e => e.id === x.ev.id)) { ev.push({ ...x.ev, _pending: true }); if (x.pt && !pt.some(p => p.id === x.pt.id)) pt.push({ ...x.pt }); }
  return [ctSort(ev), pt];
}
// 기록 순서는 늘 시각(created_at) 순. 끼워 넣기 중이면 그 자리까지만 보고 상태(점수 · 로테 · 코트)를 셈
// 시각은 마이크로초(µs) 정수로 다룸 — DB 가 µs 까지 저장해서, 끼워 넣을 때 틈을 아주 잘게 나눠도 순서가 지켜짐
const ctUs = v => { const m = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d:\d\d)(?:\.(\d+))?(Z|[+-]\d\d(?::?\d\d)?)?$/.exec(String(v || "").trim()); if (!m) return 0;
  let tz = m[4] || "Z"; if (/^[+-]\d\d$/.test(tz)) tz += ":00"; else if (/^[+-]\d{4}$/.test(tz)) tz = tz.slice(0, 3) + ":" + tz.slice(3);
  const base = Date.parse(`${m[1]}T${m[2]}${tz}`); return isNaN(base) ? 0 : base * 1000 + Number(((m[3] || "") + "000000").slice(0, 6)); };
const ctIso = us => { const ms = Math.floor(us / 1000); return new Date(ms).toISOString().replace("Z", String(Math.round(us - ms * 1000)).padStart(3, "0") + "Z"); };
const ctT = e => ctUs(e.created_at);
const ctSort = l => l.sort((a, b) => ctT(a) - ctT(b));
const ctEv = m => { const S = sc(), l = S.events[m.id] || [], I = S.ins; return I && I.mid === m.id ? l.filter(e => ctT(e) <= I.cur) : l; };
const ctRetry = err => !err || !err.code || /fetch|network|timeout|JWT|PGRST301/i.test(`${err.message || ""} ${err.code || ""}`);
const ctClean = r => { const o = { ...r }; delete o.id; delete o._pending; delete o._done; if (!o._keepAt) delete o.created_at; delete o._keepAt; return o; }; // 끼워 넣은 기록은 시각을 그대로 보냄
async function ctFlush() {
  if (ctQ.busy || !ctQ.list.length) return;
  if (!uid() || (typeof navigator !== "undefined" && navigator.onLine === false)) { clearTimeout(ctQ.timer); ctQ.timer = setTimeout(ctFlush, 4000); return; }
  ctQ.busy = true; let changed = false;
  try {
    while (ctQ.list.length) {
      const it = ctQ.list[0];
      if (it.del) { // Undo: 서버에서 지우기 (랠리 점수 scout_points 는 같이 지워짐)
        const r = await sb.from("scout_events").delete().eq("id", it.del);
        if (r.error) { if (ctRetry(r.error)) { clearTimeout(ctQ.timer); ctQ.timer = setTimeout(ctFlush, 4000); break; } toast(failMsg(r.error)); }
        ctQ.list.shift(); ctQSave(); continue;
      }
      if (!it.ev._done) {
        const r = await sb.from("scout_events").insert(ctClean(it.ev)).select("id,created_at").maybeSingle();
        if (r.error) { if (ctRetry(r.error)) { clearTimeout(ctQ.timer); ctQ.timer = setTimeout(ctFlush, 4000); break; }
          toast(failMsg(r.error)); ctQ.list.shift(); ctDrop(it); changed = true; continue; }
        it.ev._done = true; ctQSave(); ctFix(it.ev, r.data && r.data.id, r.data && r.data.created_at); if (it.pt) it.pt.event_id = it.ev.id;
      }
      if (it.pt) {
        const q = await sb.from("scout_points").insert({ ...ctClean(it.pt), event_id: it.ev.id }).select("id").maybeSingle();
        if (q.error && ctRetry(q.error)) { clearTimeout(ctQ.timer); ctQ.timer = setTimeout(ctFlush, 4000); break; }
        if (!q.error) ctFixPt(it.pt, q.data && q.data.id);
      }
      ctQ.list.shift(); ctQSave(); changed = true;
    }
  } finally { ctQ.busy = false; }
  if (changed && state.view === "scout" && sc().tab === "court" && document.getElementById("sheet").hidden) { state.dirty = false; render(); }
}
// 서버 번호로 바꿔 끼움 (화면 기록 · 대기열 모두)
function ctFix(ev, id, at) { const tmp = ev.id; if (!id) return; mineAdd(ctMine, "snuvt-ctmine", id); for (const l of Object.values(sc().events)) for (const e of l) if (e.id === tmp) { e.id = id; delete e._pending; if (at) e.created_at = at; } ev.id = id; }
function ctFixPt(pt, id) { if (!id) return; for (const l of Object.values(sc().points)) for (const p of l) if (p.id === pt.id) p.id = id; pt.id = id; }
function ctDrop(it) { const S = sc(), mid = it.ev.match_id; if (S.events[mid]) S.events[mid] = S.events[mid].filter(e => e.id !== it.ev.id); if (it.pt && S.points[mid]) S.points[mid] = S.points[mid].filter(p => p.id !== it.pt.id); }
window.addEventListener("online", () => ctFlush());
window.addEventListener("beforeunload", e => { if (ctQ.list.length) { ctQSave(); e.preventDefault(); e.returnValue = ""; } });
setTimeout(ctFlush, 3000);
function ctPush(row, pr) {
  const S = sc(), tmp = "tmp" + Date.now() + Math.random().toString(36).slice(2, 6), I = S.ins && S.ins.mid === row.match_id ? S.ins : null;
  let at = Date.now() * 1000;
  // 끼워 넣기: 남은 틈의 2%(최대 1초)씩 → 4초 틈에도 수백 개를 차례로 넣을 수 있음
  if (I) { at = I.cur + Math.max(1, Math.min(1e6, Math.floor((I.next - I.cur) / 50))); if (!(at < I.next)) { toast("이 자리엔 더 넣을 틈 없음"); return false; } I.cur = at; row._keepAt = true; }
  row.created_at = ctIso(at); if (pr) pr.created_at = row.created_at;
  const ev = { ...row, id: tmp, _pending: true }; delete ev._keepAt; mineAdd(ctMine, "snuvt-ctmine", tmp);
  S.events[row.match_id] = ctSort([...(S.events[row.match_id] || []), ev]);
  let pt = null;
  if (pr) { pt = { ...pr, id: "tp" + tmp, event_id: null }; (S.points[row.match_id] = S.points[row.match_id] || []).push(pt); }
  ctQ.list.push({ ev: { ...row, id: tmp }, pt }); ctQSave();
  ctFlush(); return true;
}
function ctSave(code, detail, spot) {
  const S = sc(), m = scMatch(), c = S.ct || {}; if (!m) return;
  const a = code === CT_PT ? { skill: "fault", grade: "#", res: "earned" } : CT_ACT[code];
  const ev = ctEv(m), setNo = S.sel.set || 1, s = ctState(m, ev, setNo);
  // 서브를 누르면 그 팀 서브, 리시브면 상대 서브 (점수는 랠리에서 처음 난 것만)
  const serveBefore = a.skill === "serve" ? c.side : a.skill === "receive" && !s.served ? ctOther(c.side) : s.serve;
  const fresh = code === CT_PT || a.skill === "serve" || a.skill === "receive" || !s.done;
  const point = fresh && a.res ? (a.res === "earned" ? c.side : ctOther(c.side)) : null;
  const rot = s.rot, orot = s.orot, rally = Math.max(1, s.done && !["serve", "receive"].includes(a.skill) ? s.rally - 1 : s.rally); let us = s.us, op = s.op;
  if (point === "us") us++; else if (point === "opp") op++;
  const row = { match_id: m.id, set_no: setNo, side: c.side, player_id: ctRos(m, c.side) && code !== CT_PT ? c.v : null, opp_no: !ctRos(m, c.side) && code !== CT_PT && c.v !== "" && c.v != null ? Number(c.v) : null,
    skill: a.skill, grade: a.skill === "attack" && detail === "Blocked" ? "/" : a.grade, action: code, detail: detail || null, zone: spot ? spot.zone : c.zone || null, x: spot ? spot.x : null, y: spot ? spot.y : null, kind: a.skill === "serve" ? ctStype(c) || null : a.skill === "attack" ? c.atype || null : null, shot: code === "inplay" && c.shot === "soft" ? "soft" : null, rot, opp_rot: orot, rally, serve: serveBefore, point, score: `${us}:${op}`, t: scNow(), author: uid() };
  ctPush(row, point && !s.nine ? { match_id: m.id, set_no: setNo, rot, opp_rot: orot, serve: serveBefore, won: point === "us", t: row.t, author: uid() } : null);
  S.ct = null; closeSheet(); state.dirty = false; render();
}
function ctSubSave() {
  const S = sc(), m = scMatch(), c = S.ct || {}, setNo = S.sel.set || 1, s = ctState(m, ctEv(m), setNo), us = c.side === "us";
  const ros = ctRos(m, c.side), noEl = document.getElementById("ctSubNo"); if (!ros && noEl && noEl.value !== "") c.inn = noEl.value;
  const slots = us ? s.usSlots : s.opSlots, i = c.out, inV = c.inn;
  if (i == null) return toast("나갈 선수를 골라 주세요");
  if (inV === "" || inV == null) return toast(ros ? "들어올 선수를 골라 주세요" : "들어올 번호를 넣어 주세요");
  if (slots.some(x => ctSame(x, inV))) return toast("이미 코트에 있음");
  const on = ctName(c.side, slots[i]), pos = s.nine ? null : c.pos || (us ? s.usPos : s.opPos)[i] || (ros ? ctRosterPos(inV) : null);
  ctPush({ match_id: m.id, set_no: setNo, side: c.side, player_id: ros ? inV : null, opp_no: ros ? null : Number(inV), skill: "sub", grade: "!", action: CT_SUB, kind: pos || null,
    detail: `${on.no ? "#" + on.no + " " : ""}${on.nm}`.trim().slice(0, 30) || null, zone: i + 1, rot: s.rot, opp_rot: s.orot, serve: s.serve, point: null, score: `${s.us}:${s.op}`, t: scNow(), author: uid() }, null);
  S.ct = null; closeSheet(); state.dirty = false; render();
}
function ctLibSave(side, v) {
  const S = sc(), m = scMatch(), setNo = S.sel.set || 1, s = ctState(m, ctEv(m), setNo);
  if (ctSame(v, side === "us" ? s.lib : s.olib)) return;
  ctPush({ match_id: m.id, set_no: setNo, side, player_id: ctRos(m, side) ? v : null, opp_no: ctRos(m, side) ? null : Number(v), skill: "sub", grade: "!", action: CT_LIB, detail: null, zone: null, rot: s.rot, opp_rot: s.orot, serve: s.serve, point: null, score: `${s.us}:${s.op}`, t: scNow(), author: uid() }, null);
  S.ct = null; closeSheet(); state.dirty = false; render();
}
async function ctUndo() {
  const S = sc(), m = scMatch(); if (!m) return;
  const all = ctEv(m).filter(e => e.action && e.set_no === (S.sel.set || 1)), l = all.filter(e => e._pending || ctMine.has(String(e.id))), e = l[l.length - 1];
  if (!e) { if (all.length) toast("다른 기기에서 넣은 기록은 여기서 지울 수 없음"); return; }
  if (!await confirmDel(`방금 기록을 지울까요?\n${ctLabel(e).replace(/<[^>]+>/g, "")}`, "네, 지울게요", true)) return;
  if (!(S.events[m.id] || []).includes(e)) return; // 그새 지워짐 (두 번 눌림)
  const qi = ctQ.list.findIndex(x => x.ev && x.ev.id === e.id);
  if (qi >= 0) {
    if (qi === 0 && ctQ.busy) { toast("저장 중 · 잠깐 뒤에 다시 눌러 주세요"); return; }
    const it = ctQ.list.splice(qi, 1)[0]; ctDrop(it);
    if (!it.ev._done) { ctQSave(); state.dirty = false; return render(); } // 아직 서버에 안 간 것: 대기열에서 빼면 끝
  }
  // 서버에 있는 것: 화면에서 먼저 빼고, 지우기는 대기열로 (빨리 여러 번 눌러도 · 바로 새로고침해도 다 지워짐)
  S.events[m.id] = (S.events[m.id] || []).filter(x => x.id !== e.id); S.points[m.id] = (S.points[m.id] || []).filter(p => p.event_id !== e.id);
  ctQ.list.push({ del: e.id, match_id: m.id }); ctQSave(); state.dirty = false; render(); ctFlush();
}
// 기록 고치기: 내가 넣은 기록(이 기기 · 내 계정)만. 팀 · 선수 · 동작 · 이유를 바꾸면 그 세트 점수 · 서브 · 로테 · 랠리를 처음부터 다시 따라가 바뀐 줄만 서버에 고침
const ctOwn = e => !!e && (ctMine.has(String(e.id)) || (!!e.author && e.author === uid()));
// 지금 다른 기기에서 기록 중인가: 이 경기에 다른 사람(다른 기기) 기록이 10분 안에 들어왔으면 그 사람이 쓰는 중으로 봄 → 남의 기록 고치기 · 지우기 · 끼워 넣기 · RESET 막음
const CT_LIVE_MIN = 10;
function ctLiveBy(m) { const l = (sc().events[m.id] || []).filter(e => !e._pending && !ctOwn(e)); if (!l.length) return null;
  const last = l.reduce((a, b) => ctT(a) >= ctT(b) ? a : b), ago = (Date.now() * 1000 - ctT(last)) / 6e7; return ago < CT_LIVE_MIN ? { ago: Math.max(0, Math.round(ago)), last } : null; }
const ctLiveMsg = L => `지금 다른 기기에서 기록하는 중이라(마지막 기록 ${L.ago ? `${L.ago}분 전` : "방금"}) 다른 사람 기록 수정 · 삭제 불가 (${CT_LIVE_MIN}분 멈추면 가능)`;
const ctCanEdit = e => !!e && !e._pending && (ctOwn(e) || can("analysis")); // 내 기록 · 전력분석 담당 이상은 모든 기록 (다른 기기에서 쓰는 중이면 남의 기록은 ctBlocked)
const ctBlocked = (m, e) => !ctOwn(e) && ctLiveBy(m);
function ctEditForm(id) {
  const S = sc(), m = scMatch(), e = (S.events[m.id] || []).find(x => String(x.id) === String(id)); if (!ctCanEdit(e) || !CT_ACT[e.action]) return toast("수정할 수 없는 기록"); { const L = ctBlocked(m, e); if (L) return toast(ctLiveMsg(L)); }
  const el = document.getElementById("sheet"), s = ctState(m, S.events[m.id] || [], e.set_no);
  const who = side => { const slots = side === "us" ? s.usSlots : s.opSlots, libs = ctLibs(ctLuAt(m, e.set_no), side), cur = side === e.side ? (e.player_id ?? e.opp_no) : null;
    const vals = [...new Set([...slots, ...libs, ...(S.events[m.id] || []).filter(x => x.side === side && CT_ACT[x.action]).map(x => x.player_id ?? x.opp_no), ...(cur != null ? [cur] : [])].filter(x => x != null && x !== "").map(String))];
    return vals.map(v => { const n = ctName(side, v); return `<option value="${esc(v)}" ${String(cur) === v ? "selected" : ""}>${esc(`${n.no ? "#" + n.no : ""} ${n.nm}`.trim() || v)}</option>`; }).join(""); };
  const acts = CT_MENU.map(([sk, l, list]) => `<optgroup label="${esc(l)}">${list.map(a => `<option value="${a[0]}" ${a[0] === e.action ? "selected" : ""}>${esc(a[1])}</option>`).join("")}</optgroup>`).join("");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>기록 고치기</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <p class="small muted">${e.set_no}세트 · ${esc(e.score || "")} · ${ctLabel(e)}</p>
    <form class="f" id="ctEditForm" data-id="${esc(e.id)}"><div class="fields">
      <label class="fl">팀<select id="cte-side">${["us", "opp"].map(sd => `<option value="${sd}" ${sd === e.side ? "selected" : ""}>${esc(ctTN(m, sd))}</option>`).join("")}</select></label>
      <label class="fl">선수<select id="cte-who" data-us="${esc(who("us"))}" data-opp="${esc(who("opp"))}">${who(e.side)}</select></label>
      <label class="fl wide">동작<select id="cte-act">${acts}</select></label>
      <label class="fl" id="cte-detw">이유<select id="cte-det"></select></label>
      <div class="fl wide" id="cte-spotw"><p class="small muted ct-spot-h"><span id="cte-spoth"></span> · <span id="cte-spott"></span> 코트</p><div class="lv-cwrap ct-spot" id="cte-court"></div>
        <div class="row"><span class="small muted" id="cte-spotn"></span><button type="button" class="btn link small" id="cte-spotclr">자리 지우기</button></div></div>
      <label class="fl" id="cte-shotw">강타 · 연타<select id="cte-shot">${CT_SHOT.map(([k, l]) => `<option value="${k}" ${(e.shot || "") === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="fl" id="cte-atw">공격 종류<select id="cte-at"><option value="">안 고름</option>${CT_ATYPE.map(([k, l]) => `<option value="${k}" ${e.skill === "attack" && e.kind === k ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
    </div><div class="row"><button class="btn primary" type="submit">저장</button></div></form>`;
  addDelZone(`data-act="ctdelrec" data-id="${esc(e.id)}"`, "기록 삭제");
  el.hidden = false; document.body.classList.add("noscroll");
  const sideSel = document.getElementById("cte-side"), whoSel = document.getElementById("cte-who"), actSel = document.getElementById("cte-act"), det = document.getElementById("cte-det"), detw = document.getElementById("cte-detw");
  // 서브 · 공격(점수 · 이어짐): 떨어진 자리를 코트에서 찍거나 고침 (예전에 안 찍은 기록도 여기서 넣음)
  const form = document.getElementById("ctEditForm"), court = document.getElementById("cte-court");
  if (e.x != null && e.y != null) { form.dataset.x = e.x; form.dataset.y = e.y; }
  const drawSpot = () => { const has = form.dataset.x != null && form.dataset.x !== "";
    court.innerHTML = ctCourtSvg(has ? [{ x: Number(form.dataset.x), y: Number(form.dataset.y), c: "g" }] : [], true);
    document.getElementById("cte-spotn").textContent = has ? (ctOut({ x: Number(form.dataset.x), y: Number(form.dataset.y) }) ? "코트 밖" : `${ctZone(Number(form.dataset.x), Number(form.dataset.y))}번 자리`) : "코트 자리 선택";
    document.getElementById("cte-spotclr").hidden = !has;
    const svg = court.querySelector("svg"); svg.addEventListener("click", ev => { const p = ctTapXY(svg, ev); form.dataset.x = p.x; form.dataset.y = p.y; drawSpot(); }); };
  document.getElementById("cte-spotclr").addEventListener("click", () => { delete form.dataset.x; delete form.dataset.y; drawSpot(); });
  const spotHead = () => { const a = CT_ACT[actSel.value], out = ctOutAtk(actSel.value, det.value); document.getElementById("cte-spotw").hidden = !a || !(CT_SPOT(a) || out); document.getElementById("cte-spoth").textContent = out ? "아웃된 자리" : a && a.skill === "serve" ? "서브가 떨어진 자리" : "공이 떨어진 자리"; document.getElementById("cte-spott").textContent = ctTN(m, ctOther(sideSel.value)); };
  const fillDet = keep => { const a = CT_ACT[actSel.value], l = (a && a.det) || []; detw.hidden = !l.length; document.getElementById("cte-atw").hidden = !a || a.skill !== "attack"; document.getElementById("cte-shotw").hidden = actSel.value !== "inplay"; det.innerHTML = l.map(d => `<option ${keep && d === e.detail ? "selected" : ""}>${esc(d)}</option>`).join(""); spotHead(); };
  fillDet(true); drawSpot(); actSel.addEventListener("change", () => fillDet(false)); det.addEventListener("change", spotHead);
  sideSel.addEventListener("change", () => { whoSel.innerHTML = whoSel.dataset[sideSel.value]; spotHead(); });
}
// 세트를 처음부터 다시 따라가 점수 · 서브 · 로테 · 랠리(넣을 때 규칙 그대로: 랠리에서 처음 난 점수만)를 다시 셈 → 바뀐 기록 [{e, patch}]
function ctReplay(m, ev, setNo) {
  const out = [], l = ctSort(ev.filter(e => e.set_no === setNo && e.action).slice());
  for (let i = 0; i < l.length; i++) {
    const e = l[i]; if (e.action === CT_SUB || e.action === CT_LIB || e.action === CT_CFG) continue;
    const a = e.action === CT_PT ? { skill: "fault", res: "earned" } : CT_ACT[e.action]; if (!a) continue;
    const s = ctState(m, l.slice(0, i), setNo), other = e.side === "us" ? "opp" : "us";
    const serve = a.skill === "serve" ? e.side : a.skill === "receive" && !s.served ? other : s.serve, fresh = e.action === CT_PT || a.skill === "serve" || a.skill === "receive" || !s.done;
    const point = fresh && a.res ? (a.res === "earned" ? e.side : other) : null, rally = Math.max(1, s.done && !["serve", "receive"].includes(a.skill) ? s.rally - 1 : s.rally);
    const score = `${s.us + (point === "us" ? 1 : 0)}:${s.op + (point === "opp" ? 1 : 0)}`, want = { point, score, rot: s.rot, opp_rot: s.orot, rally, serve };
    const patch = {}; for (const k in want) if ((e[k] ?? null) !== (want[k] ?? null)) patch[k] = want[k];
    if (Object.keys(patch).length) { Object.assign(e, patch); out.push({ e, patch }); }
  }
  return out;
}
// 보낼 기록(넣기 · 지우기)이 다 올라갈 때까지 기다림 (최대 15초)
async function ctWaitQ() { for (let i = 0; i < 60 && (ctQ.busy || ctQ.list.length); i++) { ctFlush(); await new Promise(r => setTimeout(r, 250)); } return !(ctQ.busy || ctQ.list.length); }
// 세트를 다시 따라가 바뀐 기록 · 랠리 점수를 서버에 고침. extra = 같이 보낼 고친 칸 {id: patch}
async function ctFixSet(m, setNo, extra) {
  const S = sc(), ev = S.events[m.id] || [], fixes = ctReplay(m, ev, setNo), rows = new Map(Object.entries(extra || {}));
  for (const x of fixes) rows.set(String(x.e.id), { ...(rows.get(String(x.e.id)) || {}), ...x.patch });
  for (const [id, p] of rows) ok(await sb.from("scout_events").update(p).eq("id", id));
  // 랠리 점수(scout_points): 점수가 생기면 넣고, 없어지면 지우고, 바뀌면 고침
  if (!ctNine(m)) for (const [id] of rows) { const x = ev.find(y => String(y.id) === id); if (!x) continue; const pt = (S.points[m.id] || []).find(p => String(p.event_id) === id);
    if (x.point && !pt) { const r = await sb.from("scout_points").insert({ match_id: m.id, set_no: x.set_no, rot: x.rot, opp_rot: x.opp_rot, serve: x.serve, won: x.point === "us", t: x.t ?? null, event_id: x.id, author: uid(), created_at: x.created_at }).select("*").maybeSingle(); if (r.error) throw r.error; if (r.data) (S.points[m.id] = S.points[m.id] || []).push(r.data); }
    else if (!x.point && pt) { ok(await sb.from("scout_points").delete().eq("id", pt.id)); S.points[m.id] = S.points[m.id].filter(p => p !== pt); }
    else if (x.point && pt) { const up = { rot: x.rot, opp_rot: x.opp_rot, serve: x.serve, won: x.point === "us" }; if (Object.keys(up).some(k => pt[k] !== up[k])) { ok(await sb.from("scout_points").update(up).eq("id", pt.id)); Object.assign(pt, up); } } }
  return fixes.length;
}
async function ctEditSave(f) {
  const S = sc(), m = scMatch(), e = (S.events[m.id] || []).find(x => String(x.id) === String(f.dataset.id)); if (!ctCanEdit(e)) return;
  { const L = ctBlocked(m, e); if (L) return toast(ctLiveMsg(L)); }
  if (!await ctWaitQ()) return toast("저장 중인 기록 미업로드 · 인터넷을 확인하고 다시 눌러 주세요");
  const v = id => (document.getElementById(id) || {}).value || "", side = v("cte-side"), who = v("cte-who"), code = v("cte-act"), a = CT_ACT[code]; if (!a) return;
  const ros = ctRos(m, side), detail = a.det ? v("cte-det") || null : null, sp = (CT_SPOT(a) || ctOutAtk(code, detail)) && f.dataset.x != null && f.dataset.x !== "" ? { x: Number(f.dataset.x), y: Number(f.dataset.y) } : null;
  const patch = { side, player_id: ros ? who || null : null, opp_no: ros ? null : who === "" ? null : Number(who), action: code, skill: a.skill, grade: a.skill === "attack" && detail === "Blocked" ? "/" : a.grade, detail,
    kind: a.skill === "serve" ? (e.skill === "serve" ? e.kind || null : null) : a.skill === "attack" ? v("cte-at") || null : null, shot: code === "inplay" && v("cte-shot") === "soft" ? "soft" : null, x: sp ? sp.x : null, y: sp ? sp.y : null, zone: sp ? ctSpotZone(sp) : CT_SPOT(a) && e.x == null ? e.zone : null };
  const before = (S.events[m.id] || []).map(x => ({ ...x }));
  Object.assign(e, patch);
  try { const n = await ctFixSet(m, e.set_no, { [e.id]: patch }); toast(n ? `수정됨 · 뒤 기록 ${n}개 점수 · 로테도 맞춤` : "수정됨"); }
  catch (err) { S.events[m.id] = before; toast(failMsg(err)); await scoutEvents(m.id); return; }
  closeSheet(); state.dirty = false; render();
}
// 경기를 열면(전력분석 담당 이상, 다른 기기에서 쓰는 중이 아닐 때, 한 번) 세트마다 다시 따라가 저장된 점수 · 서브 · 로테 · 랠리 칸과 랠리 점수를 맞춤
// (계산 규칙이 바뀌었거나 — 예: 랠리 중 리시브로 서브권이 넘어가던 것 — 다른 기기에서 고친 뒤 어긋난 것)
async function ctAutoFix(m) {
  const S = sc(); S.fixed = S.fixed || {}; if (S.fixed[m.id] || !can("analysis") || ctQ.busy || ctQ.list.length || ctLiveBy(m)) return;
  const ev = S.events[m.id]; if (!ev || !ev.length) return; S.fixed[m.id] = true;
  let n = 0; try { for (const set of [...new Set(ev.map(e => e.set_no))]) n += await ctFixSet(m, set); } catch (e) { S.fixed[m.id] = false; return; }
  if (n) { toast(`저장된 점수 · 로테 칸 ${n}개 맞춤`); if (state.view === "scout" && document.getElementById("sheet").hidden) { state.dirty = false; render(); } }
}
// 기록 하나 누르면: 고치기 · 지우기 · 이 앞에 넣기 · 이 뒤에 넣기
function ctRecSheet(id) {
  const S = sc(), m = scMatch(), e = (S.events[m.id] || []).find(x => String(x.id) === String(id)); if (!ctCanEdit(e)) return;
  const el = document.getElementById("sheet"), L = ctBlocked(m, e);
  if (L) { el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>기록</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div><p class="small muted">${e.set_no}세트 · ${esc(e.score || "")} · ${ctLabel(e)}</p><p class="small ct-live-note">${esc(ctLiveMsg(L))}</p>`; el.hidden = false; document.body.classList.add("noscroll"); return; }
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>기록</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <p class="small muted">${e.set_no}세트 · ${esc(e.score || "")} · ${ctLabel(e)}</p>
    <div class="ct-recacts">${CT_ACT[e.action] ? `<button class="btn" type="button" data-act="ctedit" data-id="${esc(e.id)}">고치기</button>` : ""}<button class="btn" type="button" data-act="ctins" data-id="${esc(e.id)}" data-v="before">이 앞에 넣기</button><button class="btn" type="button" data-act="ctins" data-id="${esc(e.id)}" data-v="after">이 뒤에 넣기</button><button class="btn danger" type="button" data-act="ctdelrec" data-id="${esc(e.id)}">지우기</button></div>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
// 끼워 넣기 시작: 그 자리까지의 상태로 코트가 돌아가고, 새 기록은 그 자리에 차례로 들어감
function ctInsStart(id, where) {
  const S = sc(), m = scMatch(), all = ctSort((S.events[m.id] || []).slice()), i = all.findIndex(x => String(x.id) === String(id)); if (i < 0) return;
  const e = all[i], prev = all[i - 1], nx = all[i + 1];
  { const L = ctLiveBy(m); if (L) return toast(ctLiveMsg(L).replace("다른 사람 기록 수정 · 삭제 불가", "중간에 끼워 넣을 수 없음")); } // 넣으면 쓰는 사람 기록 점수가 바뀜
  S.ins = where === "before" ? { mid: m.id, set: e.set_no, cur: prev ? ctT(prev) : ctT(e) - 3600e6, next: ctT(e), label: `${e.score || ""} ${ctLabel(e).replace(/<[^>]+>/g, "")} 앞` }
    : { mid: m.id, set: e.set_no, cur: ctT(e), next: nx ? ctT(nx) : Infinity, label: `${e.score || ""} ${ctLabel(e).replace(/<[^>]+>/g, "")} 뒤` };
  S.sel.set = e.set_no; S.recAll = false; closeSheet(); state.dirty = false; render(); window.scrollTo(0, 0);
}
async function ctInsEnd() {
  const S = sc(), m = scMatch(), I = S.ins; S.ins = null; if (!I || !m) { state.dirty = false; return render(); }
  state.dirty = false; render();
  if (!await ctWaitQ()) return toast("넣은 기록 미업로드 · 연결 후 '전체 기록'에서 아무 기록이나 저장하면 점수 맞춤");
  try { const n = await ctFixSet(m, I.set); toast(n ? `뒤 기록 ${n}개 점수 · 로테 맞춤` : "끼워 넣기 완료"); } catch (err) { toast(failMsg(err)); await scoutEvents(m.id); }
  state.dirty = false; render();
}
// 기록 지우기 (고칠 수 있는 기록): 화면에서 빼고 지우기는 대기열로, 다 올라가면 그 세트 점수 · 로테를 다시 맞춤
async function ctDelRec(id) {
  const S = sc(), m = scMatch(), e = (S.events[m.id] || []).find(x => String(x.id) === String(id)); if (!ctCanEdit(e)) return;
  { const L = ctBlocked(m, e); if (L) return toast(ctLiveMsg(L)); }
  if (!await confirmDel(`이 기록을 지울까요?\n${ctLabel(e).replace(/<[^>]+>/g, "")}`, "네, 지울게요")) return;
  const qi = ctQ.list.findIndex(x => x.ev && x.ev.id === e.id);
  if (qi >= 0) { const it = ctQ.list.splice(qi, 1)[0]; ctDrop(it); ctQSave(); if (!it.ev._done) { closeSheet(); state.dirty = false; return render(); } }
  S.events[m.id] = (S.events[m.id] || []).filter(x => x.id !== e.id); S.points[m.id] = (S.points[m.id] || []).filter(p => p.event_id !== e.id);
  ctQ.list.push({ del: e.id, match_id: m.id }); ctQSave(); closeSheet(); state.dirty = false; render();
  if (!await ctWaitQ()) return toast("삭제됨 · 연결되면 서버에서도 삭제");
  try { const n = await ctFixSet(m, e.set_no); toast(n ? `삭제됨 · 뒤 기록 ${n}개 점수 · 로테도 맞춤` : "삭제됨"); } catch (err) { toast(failMsg(err)); }
  state.dirty = false; render();
}
// 라인업 · 세트 시작 로테 (전력분석 담당). 라인업 용지처럼 앞줄 4·3·2, 뒷줄 5·6·1 순서로 입력 (저장은 자리 1~6)
const CT_SHEET = [3, 2, 1, 4, 5, 0];
// SNU 라인업이 비어 있으면: 가장 가까운 대회·교류전 주전(→ 엔트리 → 나머지 부원)을 명단 포지션으로 자동 배치 (1 S · 2 OH · 3 MB · 4 OP · 5 OH · 6 MB = R1), 리베로는 L
function ctAutoUs(m) {
  const items = cupItems().filter(x => startersOf(x.kind, x.id).size >= 6).sort((a, b) => String(b.d).localeCompare(String(a.d)));
  const it = items.find(x => !m.date || x.d <= m.date) || items[0];
  const ids = it ? [...startersOf(it.kind, it.id), ...entryOf(it.kind, it.id)] : [];
  const pool = [...new Set([...ids, ...sortedPlayers().map(p => p.id)])].map(playerOf).filter(p => p && !p.military);
  const arr = lvAutoArrange(pool.filter(p => lvNormPos(p.pos) !== "L").map(p => ({ v: p.id, pos: lvNormPos(p.pos) })));
  if (arr.some(x => !x.v)) return null;
  return { slots: arr.map(x => x.v), pos: arr.map(x => CT_POS.includes(x.pos) ? x.pos : "OH"), libero: pool.filter(p => lvNormPos(p.pos) === "L").slice(0, 2).map(p => p.id) };
}
function ctLineupForm(src) {
  const S = sc(), m = scMatch(), setNo = S.sel.set || 1, L = ctLuAt(m, setNo), prev = (L.sets || {})[setNo - 1], free = !ctRules(m).bo;
  const st = (L.sets || {})[setNo] || (prev ? { rot: prev.rot, opp_rot: prev.opp_rot, serve: prev.serve === "opp" ? "us" : "opp" } : {});
  // 보이는 라인업: 이전 세트 불러오기 / 교류전 새 세트는 빈 칸 / 나머지는 이 세트 라인업
  const B = src === "prev" && setNo > 1 ? ctLuAt(m, setNo - 1) : ctLuNeed(m, S.events[m.id] || [], setNo) ? {} : L;
  const U0 = B.us || {}, auto = setNo === 1 && !m.team && !ctNine(m) && !(U0.slots || []).length ? ctAutoUs(m) : null;
  const ps = sortedPlayers().filter(p => !p.military), U = auto || U0, O = B.opp || {}, us = U.slots || [], op = O.slots || [];
  const posSel = (id, cur, blank) => `<select id="${id}" class="ct-pos" aria-label="포지션">${blank ? `<option value="">포지션</option>` : ""}${CT_POS.map(p => `<option ${p === cur ? "selected" : ""}>${p}</option>`).join("")}</select>`;
  const sel = i => `<div class="ct-lu-c"><span class="ct-lu-n">${i + 1}${i === 0 ? " 서브" : ""}</span><select id="ctu-${i}" aria-label="${i + 1}번 자리"><option value="">선택</option>${ps.map(p => `<option value="${p.id}" ${us[i] === p.id ? "selected" : ""}>${esc(pNo(p) + p.name)} · ${esc(p.pos === "Li" ? "L" : p.pos || "")}</option>`).join("")}</select>${posSel(`ctp-${i}`, (U.pos || [])[i] || (us[i] ? ctRosterPos(us[i]) : ""), !us[i])}</div>`;
  const lsel = k => `<label class="fl">리베로 ${k + 1}<select id="ctu-l${k}"><option value="">없음</option>${ps.map(p => `<option value="${p.id}" ${(U.libero || [])[k] === p.id ? "selected" : ""}>${esc(pNo(p) + p.name)}${p.pos === "Li" ? " · L" : ""}</option>`).join("")}</select></label>`;
  // 등번호 칸: 상대(cto · cop) / SNU 아닌 분석 팀(ctn · cnp)
  // 서울대 · SNU 라고 넣은 번호 팀은 등번호로 부원 포지션을 미리 채움
  const numc = (pre, ppre, sl, P, side) => i => `<div class="ct-lu-c"><span class="ct-lu-n">${i + 1}${i === 0 ? " 서브" : ""}</span><input id="${pre}-${i}" type="number" inputmode="numeric" min="0" max="99" placeholder="번호" value="${esc(sl[i] ?? "")}" aria-label="${i + 1}번 자리 번호">${posSel(`${ppre}-${i}`, (P.pos || [])[i] || ctNoPos(m, side, sl[i]), true)}</div>`;
  const onum = numc("cto", "cop", op, O, "opp"), unum = numc("ctn", "cnp", us, U, "us"), ros = !m.team;
  // 교체 선수 (번호 팀): 넣어 둔 것 + 이 팀 기록에 나왔는데 라인업에 없는 번호(교체로 들어온 선수)를 미리 채움
  const benchOf = (side, T) => { const have = (T.bench || []).map(b => ({ no: b.no, pos: b.pos || "" })), inL = n => [...(T.slots || []), ...(T.libero || [])].some(x => ctSame(x, n)) || have.some(b => ctSame(b.no, n));
    for (const e of (S.events[m.id] || []).filter(e => e.side === side && e.opp_no != null)) if (!inL(e.opp_no)) have.push({ no: e.opp_no, pos: e.action === CT_SUB ? e.kind || "" : "" });
    return have; };
  const benchRow = side => (b, i) => `<div class="ct-bench-r"><input class="ct-bno" data-bench="${side}" type="number" inputmode="numeric" min="0" max="99" placeholder="번호" value="${esc(b.no ?? "")}" aria-label="교체 선수 ${i + 1} 번호">${posSel(`ctb-${side}-${i}`, b.pos || "", true).replace('class="ct-pos"', `class="ct-pos ct-bpos" data-bench-pos="${side}"`)}</div>`;
  const bench = (side, T) => { const l = benchOf(side, T); while (l.length < Math.max(4, (T.bench || []).length + 2)) l.push({ no: "", pos: "" });
    return `<div class="ct-bench"><span class="sc-k">교체 선수</span><div class="ct-bench-l" id="ctb-${side}">${l.map(benchRow(side)).join("")}</div><button class="btn link small" type="button" data-act="ctbenchadd" data-side="${side}">+ 줄</button></div>`; };
  const num = (id, v, l) => `<label class="fl">${l}<input id="${id}" type="number" inputmode="numeric" min="0" max="99" value="${esc(v ?? "")}"></label>`;
  const el = document.getElementById("sheet");
  if (ctNine(m)) { // 9인제: 자리별 포지션 고정, 리베로·로테 없음
    const sel9 = i => `<div class="ct-lu-c"><span class="ct-lu-n">${CT_POS9[i]}</span><select id="ctu-${i}" aria-label="${CT_POS9[i]}"><option value="">선택</option>${ps.map(p => `<option value="${p.id}" ${us[i] === p.id ? "selected" : ""}>${esc(pNo(p) + p.name)}</option>`).join("")}</select></div>`;
    const num9p = (pre, sl) => i => `<div class="ct-lu-c"><span class="ct-lu-n">${CT_POS9[i]}</span><input id="${pre}-${i}" type="number" inputmode="numeric" min="0" max="99" placeholder="번호" value="${esc(sl[i] ?? "")}" aria-label="${CT_POS9[i]}"></div>`, num9 = num9p("cto", op);
    const grid9 = f => `<span class="ct-netl">네트</span>${CT_ROWS9.map(r => `<div class="ct-lu9" style="grid-template-columns:repeat(${r.length},minmax(0,1fr))">${r.map(f).join("")}</div>`).join("")}`;
    el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>Edit Lineup · 9인제</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
      <form class="f" id="ctLineupForm"><h4>${esc(ctTA(m))}${ros ? ` ${qpBtn()}` : ""}</h4><div class="ct-lu nine">${grid9(ros ? sel9 : num9p("ctn", us))}</div>
        <h4>${esc(m.opponent || "상대")}</h4><div class="ct-lu nine">${grid9(num9)}</div>
        <h4>${setNo}세트 시작</h4><div class="fields"><label class="fl">첫 서브<select id="cts-serve"><option value="us" ${st.serve !== "opp" ? "selected" : ""}>${esc(ctTA(m))}</option><option value="opp" ${st.serve === "opp" ? "selected" : ""}>${esc(m.opponent || "상대")}</option></select></label></div>
        <div class="row"><button class="btn primary" type="submit">저장</button></div></form>`;
    el.hidden = false; document.body.classList.add("noscroll"); return;
  }
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${setNo}세트 라인업</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    ${setNo > 1 ? `<div class="row"><button class="btn small" type="button" data-act="ctluprev">이전 세트 라인업 불러오기</button></div>` : ""}
    <form class="f" id="ctLineupForm">
      <h4>${esc(ctTA(m))}${ros ? ` ${qpBtn()}` : ""}</h4><div class="ct-lu"><span class="ct-netl">네트</span>${CT_SHEET.map(ros ? sel : unum).join("")}</div>
      <div class="pair">${ros ? lsel(0) + lsel(1) : num("ctn-l1", (U.libero || [])[0], "리베로 1") + num("ctn-l2", (U.libero || [])[1], "리베로 2")}</div>${ros ? "" : bench("us", U)}
      <h4>${esc(m.opponent || "상대")}</h4><div class="ct-lu"><span class="ct-netl">네트</span>${CT_SHEET.map(onum).join("")}</div>
      <div class="pair">${num("cto-l1", (O.libero || [])[0], "리베로 1")}${num("cto-l2", (O.libero || [])[1], "리베로 2")}</div>${bench("opp", O)}
      <h4>${setNo}세트 시작</h4><div class="fields">
        ${setNo > 1 && !free ? `<label class="fl wide">바꾼 라인업<select id="cts-from"><option value="set">${setNo}세트부터</option><option value="all">모든 세트</option></select></label>` : ""}
        <label class="fl">${esc(ctTA(m))} 로테<select id="cts-rot">${[1, 2, 3, 4, 5, 6].map(n => `<option ${n === (st.rot || 1) ? "selected" : ""}>${n}</option>`).join("")}</select></label>
        <label class="fl">${esc(ctTB(m))} 로테<select id="cts-orot">${[1, 2, 3, 4, 5, 6].map(n => `<option ${n === (st.opp_rot || 1) ? "selected" : ""}>${n}</option>`).join("")}</select></label>
        <label class="fl">첫 서브<select id="cts-serve"><option value="us" ${st.serve !== "opp" ? "selected" : ""}>${esc(ctTA(m))}</option><option value="opp" ${st.serve === "opp" ? "selected" : ""}>${esc(ctTB(m))}</option></select></label></div>
      <div class="row"><button class="btn primary" type="submit">저장</button></div></form>`;
  el.hidden = false; document.body.classList.add("noscroll");
  [["cto", "cop", "opp"], ["ctn", "cnp", "us"]].forEach(([pre, ppre, side]) => { if (!ctSnuNo(m, side)) return;
    el.querySelectorAll(`input[id^="${pre}-"]`).forEach(x => { const i = x.id.slice(pre.length + 1); if (!/^\d$/.test(i)) return; x.addEventListener("input", () => { const q = ctNoPos(m, side, x.value.trim()), ps = document.getElementById(`${ppre}-${i}`); if (q && ps) ps.value = q; }); }); });
  // 선수를 고르면 명단 포지션으로 채움 (바꿀 수 있음)
  el.querySelectorAll('select[id^="ctu-"]').forEach(x => { const i = x.id.slice(4); if (!/^\d$/.test(i)) return; x.addEventListener("change", () => { const p = document.getElementById(`ctp-${i}`); if (p && x.value) p.value = ctRosterPos(x.value); }); });
}
async function ctLineupSave(f) {
  const S = sc(), m = scMatch(), v = id => (document.getElementById(id) || {}).value || "", setNo = S.sel.set || 1;
  if (ctNine(m)) {
    const ros = !m.team, us = CT_POS9.map((x, i) => v(`${ros ? "ctu" : "ctn"}-${i}`)), op = CT_POS9.map((x, i) => v(`cto-${i}`));
    if (us.some(x => x === "") || new Set(us).size !== 9) { toast(ros ? "서울대배구부 9명을 겹치지 않게 골라 주세요" : `${ctTA(m)} 등번호 9개를 겹치지 않게 넣어 주세요`); return false; }
    if (op.some(x => x === "") || new Set(op).size !== 9) { toast("상대 등번호 9개를 겹치지 않게 넣어 주세요"); return false; }
    const L = { ...ctLu(m), us: { slots: ros ? us : us.map(Number), pos: CT_POS9, libero: [] }, opp: { slots: op.map(Number), pos: CT_POS9, libero: [] } };
    L.sets = { ...(L.sets || {}), [setNo]: { serve: v("cts-serve") || "us" } };
    const old9 = ctLu(m);
    ok(await sb.from("scout_matches").update({ lineup: L }).eq("id", m.id));
    m.lineup = L; closeSheet(); toast("라인업 저장됨"); state.dirty = false; render(); await ctLineupRename(m, old9, L); return false;
  }
  const ros = !m.team, us = [0, 1, 2, 3, 4, 5].map(i => v(`${ros ? "ctu" : "ctn"}-${i}`)), op = [0, 1, 2, 3, 4, 5].map(i => v(`cto-${i}`));
  if (us.some(x => x === "") || new Set(us).size !== 6) { toast(ros ? "서울대배구부 선수 6명을 겹치지 않게 골라 주세요" : `${ctTA(m)} 등번호 6개를 겹치지 않게 넣어 주세요`); return false; }
  const libs = (ros ? [v("ctu-l0"), v("ctu-l1")] : [v("ctn-l1"), v("ctn-l2")]).filter(x => x !== "");
  if (new Set(libs).size !== libs.length) { toast("리베로 1·2를 다른 사람으로 골라 주세요"); return false; }
  if (libs.some(x => us.includes(x))) { toast("코트 6명에 넣은 선수는 리베로로 고를 수 없음"); return false; }
  if (op.some(x => x === "")) { toast("상대 등번호 6개를 넣어 주세요"); return false; }
  if (new Set(op).size !== 6) { toast("상대 등번호 중복"); return false; }
  const olibs = [v("cto-l1"), v("cto-l2")].filter(x => x !== "");
  if (olibs.some(x => op.includes(x))) { toast("상대 코트 6명 번호는 리베로로 넣을 수 없음"); return false; }
  // 교체 선수: 번호가 있는 줄만, 코트 · 리베로 번호와 겹치는 것 · 같은 번호 두 번은 뺌
  const benchGet = (side, taken) => { const out = []; document.querySelectorAll(`#ctb-${side} .ct-bench-r`).forEach(r => { const n = (r.querySelector(".ct-bno") || {}).value, p = (r.querySelector(".ct-bpos") || {}).value || "";
    if (n === "" || n == null) return; const x = Number(n); if (taken.some(t => ctSame(t, x)) || out.some(b => b.no === x)) return; out.push({ no: x, pos: p }); }); return out; };
  const nu = ros ? { slots: us, pos: us.map((id, i) => v(`ctp-${i}`) || ctRosterPos(id)), libero: libs } : { slots: us.map(Number), pos: us.map((x, i) => v(`cnp-${i}`)), libero: libs.map(Number), bench: benchGet("us", [...us, ...libs]) };
  const no = { slots: op.map(Number), pos: op.map((x, i) => v(`cop-${i}`)), libero: olibs.map(Number), bench: benchGet("opp", [...op, ...olibs]) };
  // 1세트 · "모든 세트" = 경기 라인업, N세트부터 = 그 세트 라인업(앞 세트와 같으면 따로 안 둠)
  const old = ctLu(m), all = setNo === 1 || v("cts-from") === "all", L = { ...old, sets: {} }, same = (a, b) => JSON.stringify(a || {}) === JSON.stringify(b || {});
  for (const [k, x] of Object.entries(old.sets || {})) { const y = { ...x }; if (all && (Number(k) === 1 || v("cts-from") === "all")) { delete y.us; delete y.opp; } L.sets[k] = y; }
  const cur = L.sets[setNo] || {}, nx = { ...cur, rot: Number(v("cts-rot")) || 1, opp_rot: Number(v("cts-orot")) || 1, serve: v("cts-serve") || "us" };
  if (all) { L.us = nu; L.opp = no; delete nx.us; delete nx.opp; }
  else if (!ctRules(m).bo) { nx.us = nu; nx.opp = no; } // 교류전: 세트마다 라인업
  else { const pv = ctLuAt({ lineup: L }, setNo - 1); delete nx.us; delete nx.opp; if (!same(pv.us, nu)) nx.us = nu; if (!same(pv.opp, no)) nx.opp = no; }
  L.sets[setNo] = nx;
  // 번호 고치기: 이 저장으로 라인업이 바뀌는 세트의 기록만
  const hit = side => { const s0 = ctLuSrc(old, side, setNo); return n => v("cts-from") === "all" || (n >= (setNo === 1 ? 1 : setNo) && ctLuSrc(old, side, n) === s0); };
  const oldAt = ctLuAt(m, setNo);
  ok(await sb.from("scout_matches").update({ lineup: L }).eq("id", m.id));
  m.lineup = L; closeSheet(); toast("라인업 저장됨"); state.dirty = false; render();
  await ctLineupRename(m, oldAt, ctLuAt(m, setNo), { us: hit("us"), opp: hit("opp") });
  return false;
}
// 라인업에서 번호(선수)를 고쳤으면(같은 칸의 예전 번호가 새 라인업 어디에도 없고, 새 번호도 예전 라인업에 없음 = 잘못 적은 것) 이미 넣은 기록도 바꿀지 물어봄
// 바꾸면 그 팀 기록의 opp_no(번호 팀) · player_id(명단 팀)를 한꺼번에 고침 → 분석 · 엑셀에 바로 반영
async function ctLineupRename(m, oldL, newL, inSet) {
  const S = sc(), ev = S.events[m.id] || [], maps = [];
  for (const side of ["us", "opp"]) {
    const o = oldL[side] || {}, n = newL[side] || {}, ol = [...(o.slots || []), ...(o.libero || [])], nl = [...(n.slots || []), ...(n.libero || [])], mp = {};
    const pair = (a, b) => { if (a == null || a === "" || b == null || b === "" || ctSame(a, b)) return; if (nl.some(x => ctSame(x, a)) || ol.some(x => ctSame(x, b))) return; mp[String(a)] = b; };
    (o.slots || []).forEach((a, i) => pair(a, (n.slots || [])[i])); (o.libero || []).forEach((a, i) => pair(a, (n.libero || [])[i]));
    const key = ctRos(m, side) ? "player_id" : "opp_no", hit = ev.filter(e => e.side === side && e[key] != null && mp[String(e[key])] != null && (!inSet || inSet[side](e.set_no)));
    if (hit.length) maps.push({ side, key, mp, hit });
  }
  if (!maps.length) return;
  const nm = (side, v) => { const x = ctName(side, v); return `${x.no ? "#" + x.no : ""} ${x.nm}`.trim() || String(v); };
  const desc = maps.map(x => `${ctTN(m, x.side)}: ${Object.entries(x.mp).map(([a, b]) => `${nm(x.side, a)} → ${nm(x.side, b)}`).join(", ")} (기록 ${x.hit.length}개)`).join("\n");
  if (!await confirmDel(`라인업에서 바꾼 번호로 이미 넣은 기록도 바꿀까요?\n${desc}\n\n잘못 적은 번호를 고친 거면 "네". 선수가 실제로 바뀐 거면 "아니요"`, "네, 기록도 바꿀게요")) return;
  if (!await ctWaitQ()) return toast("보낼 기록 남음 · 잠깐 뒤에 라인업을 다시 저장해 주세요");
  try {
    for (const x of maps) { const by = {}; for (const e of x.hit) { const to = x.mp[String(e[x.key])]; (by[String(to)] = by[String(to)] || { to, ids: [] }).ids.push(e.id); }
      for (const g of Object.values(by)) { const val = x.key === "opp_no" ? Number(g.to) : g.to; ok(await sb.from("scout_events").update({ [x.key]: val }).in("id", g.ids)); for (const e of x.hit) if (g.ids.includes(e.id)) e[x.key] = val; } }
    toast(`기록 ${maps.reduce((a, x) => a + x.hit.length, 0)}개의 번호 변경됨`);
  } catch (err) { toast(failMsg(err)); await scoutEvents(m.id); }
  state.dirty = false; render();
}
// 세트 점수 · 세트 방식: 기록 화면 "Set N 21점"을 누르면 (전력분석 담당 이상)
function ctPtsForm() {
  const S = sc(), m = scMatch(), setNo = S.sel.set || 1, R = ctRules(m), cur = ctTarget(m, setNo), el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${setNo}세트 점수</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <form class="f" id="ctPtsForm"><div class="sc-row">${[15, 21, 25].map(n => `<button type="button" class="chip sc-chip ct-ptc ${n === cur ? "on" : ""}" data-act="ctptsv" data-v="${n}">${n}점</button>`).join("")}</div>
      <div class="fields"><label class="fl">점수<input id="ctr-pts" type="number" inputmode="numeric" min="1" max="99" value="${cur}"></label>
        <label class="fl">세트 방식<select id="ctr-bo"><option value="1" ${R.bo ? "selected" : ""}>3판 2선승</option><option value="0" ${R.bo ? "" : "selected"}>세트 수 자유</option></select></label></div>
      <div class="row"><button class="btn primary" type="submit">저장</button></div></form>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
async function ctPtsSave() {
  const S = sc(), m = scMatch(), setNo = S.sel.set || 1, v = id => (document.getElementById(id) || {}).value || "", R = ctRules(m);
  const p = Math.round(Number(v("ctr-pts"))); if (!(p >= 1 && p <= 99)) { toast("점수를 1~99로 넣어 주세요"); return false; }
  const bo = v("ctr-bo") !== "0", base = bo && setNo === 3 ? 15 : R.to, pts = { ...R.pts };
  if (p === base) delete pts[setNo]; else pts[setNo] = p;
  const rules = { bo, to: R.to, pts };
  ok(await sb.from("scout_matches").update({ rules }).eq("id", m.id));
  m.rules = rules; closeSheet(); toast("저장됨"); state.dirty = false; render(); return false;
}
// Settings (예전 프로그램 Game Settings): 세트 · 우리 로테 · 상대 로테 · 서브 팀 · 랠리
function ctCfgForm() {
  const S = sc(), m = scMatch(), setNo = S.sel.set || 1, s = ctState(m, ctEv(m), setNo), el = document.getElementById("sheet");
  const rot = (id, cur, l) => `<label class="fl">${l}<select id="${id}" ${s.nine ? "disabled" : ""}>${[1, 2, 3, 4, 5, 6].map(n => `<option ${n === cur ? "selected" : ""}>${n}</option>`).join("")}</select></label>`;
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>Settings</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <form class="f" id="ctCfgForm"><div class="fields">
      <label class="fl">Set<select id="ctc-set">${ctSetNos(S.events[m.id] || [], m, true).map(n => `<option ${n === setNo ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      ${s.nine ? "" : rot("ctc-rot", s.rot, "Our Rot") + rot("ctc-orot", s.orot, "Opp Rot")}
      <label class="fl">Serving<select id="ctc-serve"><option value="us" ${s.serve !== "opp" ? "selected" : ""}>${esc(ctTA(m))}</option><option value="opp" ${s.serve === "opp" ? "selected" : ""}>${esc(m.opponent || "상대")}</option></select></label>
      <label class="fl">Rally<input id="ctc-rally" type="number" inputmode="numeric" min="1" max="200" value="${s.rally}"></label>
    </div><div class="row"><button class="btn primary" type="submit">Confirm</button></div></form>
    ${can("analysis") ? `<div id="ctTrash" class="ct-trash"></div><div class="ct-reset"><button class="btn small danger" type="button" data-act="ctreset">RESET · ${setNo}세트 기록 모두 지우기</button></div>` : ""}`;
  el.hidden = false; document.body.classList.add("noscroll");
  if (can("analysis")) ctTrashLoad();
}
// 지운 기록 되살리기 (서버 휴지통 private.trash, 60일): 같은 사람이 2분 안에 연달아 지운 것끼리 묶어 보여 주고, 묶음째 되살림
async function ctTrashLoad() {
  const box = document.getElementById("ctTrash"), m = scMatch(); if (!box || !m) return;
  let rows = [];
  try { const r = await sb.rpc("scout_trash", { mid: m.id }); if (r.error) throw r.error; rows = r.data || []; } catch (e) { box.innerHTML = ""; return; }
  const g = []; for (const x of rows) { const last = g[g.length - 1], t = new Date(x.deleted_at).getTime();
    if (last && last.by === x.by_name && t - last.end <= 120000) { last.ids.push(x.id); last.end = t; last.rows.push(x); } else g.push({ by: x.by_name, start: t, end: t, ids: [x.id], rows: [x] }); }
  ctTrashLoad.groups = g;
  const hm = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
  const sets = l => [...new Set(l.map(x => x.set_no))].map(n => { const sc = l.filter(x => x.set_no === n).map(x => x.score).filter(Boolean); return `${n}세트${sc.length ? ` ${sc[0]}~${sc[sc.length - 1]}` : ""}`; }).join(" · ");
  box.innerHTML = g.length ? `<h4>지운 기록 되살리기</h4><ul class="ct-trl">${g.map((x, i) => `<li><span><b>${hm(x.start)}${x.end - x.start > 60000 ? `~${hm(x.end).slice(-5)}` : ""}</b> · ${esc(x.by)} · ${x.ids.length}개<br><small class="muted">${esc(sets(x.rows))}</small></span><button class="btn small" type="button" data-act="cttrashres" data-i="${i}">되살리기</button></li>`).join("")}</ul>` : "";
}
async function ctTrashRestore(i) {
  const x = (ctTrashLoad.groups || [])[i], m = scMatch(); if (!x || !m) return;
  if (!await confirmDel(`지운 기록 ${x.ids.length}개를 되살릴까요?`, "네, 되살릴게요")) return;
  try { const r = await sb.rpc("scout_restore", { mid: m.id, ids: x.ids }); if (r.error) throw r.error; toast(`${r.data ?? x.ids.length}개 복구됨`); } catch (e) { toast(failMsg(e)); return; }
  closeSheet(); await scoutEvents(m.id);
}
function ctCfgSave() {
  const S = sc(), m = scMatch(), v = id => (document.getElementById(id) || {}).value || "";
  const setNo = Number(v("ctc-set")) || 1, rally = Math.min(200, Math.max(1, Number(v("ctc-rally")) || 1)), nine = ctNine(m);
  S.sel.set = setNo;
  const s = ctState(m, ctEv(m), setNo);
  ctPush({ match_id: m.id, set_no: setNo, side: "us", player_id: null, opp_no: null, skill: "cfg", grade: "!", action: CT_CFG, detail: null, zone: null,
    rot: nine ? null : Number(v("ctc-rot")) || 1, opp_rot: nine ? null : Number(v("ctc-orot")) || 1, rally, serve: v("ctc-serve") || "us", point: null, score: `${s.us}:${s.op}`, t: scNow(), author: uid() }, null);
  closeSheet(); state.dirty = false; render(); return false;
}
// RESET: 이 세트 기록 모두 지우기 (선수는 그대로)
async function ctReset() {
  const S = sc(), m = scMatch(), setNo = S.sel.set || 1;
  { const L = ctLiveBy(m); if (L) return toast(ctLiveMsg(L).replace("다른 사람 기록 수정 · 삭제 불가", "RESET 불가")); }
  if (!await confirmDel(`${setNo}세트 기록을 모두 지울까요?`)) return;
  if (ctQ.busy) { toast("저장 중 · 잠깐 뒤에 다시 눌러 주세요"); return; }
  ctQ.list = ctQ.list.filter(x => x.del || !(x.ev.match_id === m.id && x.ev.set_no === setNo)); ctQSave();
  try {
    ok(await sb.from("scout_points").delete().eq("match_id", m.id).eq("set_no", setNo));
    ok(await sb.from("scout_events").delete().eq("match_id", m.id).eq("set_no", setNo));
    S.events[m.id] = (S.events[m.id] || []).filter(e => e.set_no !== setNo); S.points[m.id] = (S.points[m.id] || []).filter(p => p.set_no !== setNo);
    toast("Set Reset");
  } catch (e) { toast(failMsg(e)); }
  state.dirty = false; render();
}
function courtClick(b, act) {
  const S = sc();
  if (act === "ctrotview") return ctRotView(b.dataset.mid, b.dataset.side, Number(b.dataset.r));
  if (act === "ctpick") return ctOpen(b.dataset.side, b.dataset.v, b.dataset.z);
  if (act === "ctsubopen") return ctSubOpen(b.dataset.side, {});
  if (act === "ctcat") { if (b.dataset.v === "sub") { const m = scMatch(), s = ctState(m, ctEv(m), S.sel.set || 1), slots = S.ct.side === "us" ? s.usSlots : s.opSlots, i = slots.findIndex(x => ctSame(x, S.ct.v));
      return ctSubOpen(S.ct.side, i >= 0 ? { out: i, v: S.ct.v } : { inn: S.ct.v, v: S.ct.v }); }
    S.ct.cat = b.dataset.v; S.ct.act = null; return ctSheet(); }
  if (act === "ctback") { if (S.ct.spot) { S.ct.spot = null; S.ct.spotDet = null; } else if (S.ct.act) S.ct.act = null; else if (S.ct.cat === "sub") S.ct = { side: S.ct.side, v: S.ct.v, z: null, cat: null, act: null }; else S.ct.cat = null; return ctSheet(); }
  if (act === "ctsubout") { const m = scMatch(), s = ctState(m, ctEv(m), S.sel.set || 1), i = Number(b.dataset.i); S.ct.out = i; S.ct.pos = (S.ct.side === "us" ? s.usPos : s.opPos)[i] || S.ct.pos; return ctSheet(); }
  if (act === "ctsubin") { S.ct.inn = b.dataset.v; const n = document.getElementById("ctSubNo"); if (n) n.value = ""; const m = scMatch(), bp = !ctRos(m, S.ct.side) && ctBenchPos(ctLuAt(m, S.sel.set || 1), S.ct.side, b.dataset.v); if (bp) S.ct.pos = bp; return ctSheet(); }
  if (act === "ctsubpos") { S.ct.pos = b.dataset.v; return ctSheet(); }
  if (act === "ctsubok") return ctSubSave();
  if (act === "ctact") { const a = CT_ACT[b.dataset.a]; if (a.det) { S.ct.act = a.code; return ctSheet(); } if (CT_SPOT(a)) { S.ct.spot = a.code; return ctSheet(); } return ctSave(a.code, null); }
  if (act === "ctshotin") { S.ct.shot = b.dataset.v || null; return ctSheet(); }
  if (act === "ctshot") { S.spotShot = b.dataset.v || ""; state.dirty = false; return render(); }
  if (act === "ctnospot") return ctSave(S.ct.spot, S.ct.spotDet || null);
  if (act === "ctatype") { S.ct.atype = S.ct.atype === b.dataset.v ? null : b.dataset.v; return ctSheet(); }
  if (act === "ctatmore") { S.ct.atMore = true; return ctSheet(); }
  if (act === "ctstype") { const k = ctStKey(S.ct), cur = ctStype(S.ct); S.stypes = { ...(S.stypes || {}), [k]: cur === b.dataset.v ? null : b.dataset.v }; return ctSheet(); }
  if (act === "ctdet") { const d = b.dataset.v || null; if (ctOutAtk(S.ct.act, d)) { S.ct.spot = S.ct.act; S.ct.spotDet = d; return ctSheet(); } return ctSave(S.ct.act, d); }
  if (act === "ctlib") return ctLibSave(b.dataset.side || "us", b.dataset.v);
  if (act === "ctundo") return ctUndo();
  if (act === "ctrecall") { sc().recAll = !sc().recAll; state.dirty = false; return render(); }
  if (act === "ctedit") return ctEditForm(b.dataset.id);
  if (act === "ctrec") return ctRecSheet(b.dataset.id);
  if (act === "ctins") return ctInsStart(b.dataset.id, b.dataset.v);
  if (act === "ctinsend") return ctInsEnd();
  if (act === "ctdelrec") return ctDelRec(b.dataset.id);
  if (act === "ctlineup") return ctLineupForm();
  if (act === "ctluprev") return ctLineupForm("prev");
  if (act === "ctbenchadd") { const box = document.getElementById("ctb-" + b.dataset.side); if (box) { const k = box.children.length, sel = `<select class="ct-pos ct-bpos" data-bench-pos="${b.dataset.side}" aria-label="포지션"><option value="">포지션</option>${CT_POS.map(p => `<option>${p}</option>`).join("")}</select>`;
    box.insertAdjacentHTML("beforeend", [0, 1].map(j => `<div class="ct-bench-r"><input class="ct-bno" data-bench="${b.dataset.side}" type="number" inputmode="numeric" min="0" max="99" placeholder="번호" aria-label="교체 선수 ${k + j + 1} 번호">${sel}</div>`).join("")); } return; }
  if (act === "ctcfg") return ctCfgForm();
  if (act === "ctpts") return ctPtsForm();
  if (act === "ctptsv") { const x = document.getElementById("ctr-pts"); if (x) x.value = b.dataset.v; document.querySelectorAll(".ct-ptc").forEach(c => c.classList.toggle("on", c === b)); return; }
  if (act === "cttrashres") return ctTrashRestore(Number(b.dataset.i));
  if (act === "ctreset") { closeSheet(); return ctReset(); }
  if (act === "ctspotp") { S.spotPick = { ...(S.spotPick || {}), [b.dataset.side]: b.dataset.v }; state.dirty = false; return render(); }
  if (act === "ctflip") { try { localStorage.setItem("snuvt-ctflip", ctFlip() ? "0" : "1"); } catch (e) {} state.dirty = false; return render(); }
}
// 컴퓨터: 창이 열려 있으면 숫자 키로 바로 고르기 (예전 프로그램처럼) · 코트에서 Backspace = 되돌리기
document.addEventListener("keydown", ev => {
  if (state.view !== "scout" || sc().track !== "video" || sc().live || sc().tab !== "court" || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const t = ev.target; if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
  const sh = document.getElementById("sheet");
  const np = /^Numpad([1-9])$/.exec(ev.code || ""), dk = np ? np[1] : ev.key; // 숫자패드도
  if (sh && !sh.hidden && sc().ct && sc().ct.spot && /^[1-9]$/.test(dk)) { ev.preventDefault(); const p = ctZoneXY(Number(dk)); ctSave(sc().ct.spot, sc().ct.spotDet || null, { ...p, zone: Number(dk) }); }
  else if (sh && !sh.hidden && sc().ct && sc().ct.spot === "inplay" && /^[hs]$/i.test(ev.key)) { ev.preventDefault(); sc().ct.shot = ev.key.toLowerCase() === "s" ? "soft" : null; ctSheet(); }
  else if (sh && !sh.hidden && sc().ct && sc().ct.spot && ev.key === "Backspace") { ev.preventDefault(); sc().ct.spot = null; sc().ct.spotDet = null; ctSheet(); }
  else if (sh && !sh.hidden && sc().ct && sc().ct.cat === "serve" && /^[fj]$/i.test(ev.key)) { ev.preventDefault(); const x = sh.querySelector(`.ct-stype [data-v="${ev.key.toLowerCase() === "f" ? "float" : "jump"}"]`); if (x) x.click(); }
  else if (sh && !sh.hidden && sc().ct && /^[1-9]$/.test(dk)) { const bs = sh.querySelectorAll(".ct-acts .btn"), x = bs[Number(dk) - 1]; if (x) { ev.preventDefault(); x.click(); } }
  else if (sh && !sh.hidden && sc().ct && ev.key === "Backspace") { ev.preventDefault(); const c = sc().ct; if (c.act) c.act = null; else if (c.cat && c.cat !== "sub" || c.cat === "sub" && c.v != null) c.cat = null; else return closeSheet(); ctSheet(); } // 한 단계 뒤로
  else if (sh && sh.hidden && ev.key === "Backspace") { ev.preventDefault(); ctUndo(); }
  else if (sh && sh.hidden && /^Arrow(Up|Down|Left|Right)$/.test(ev.key)) { // 방향키로 선수 이동 · Enter로 기록 (예전 프로그램처럼)
    const bs = [...document.querySelectorAll(".ct-court .ct-p")]; if (!bs.length) return; ev.preventDefault();
    const cur = bs.includes(document.activeElement) ? document.activeElement : null;
    if (!cur) return bs[bs.length - 1].focus();
    const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2, d = ev.key.slice(5);
    let best = null, bd = 1e9;
    for (const x of bs) { if (x === cur) continue; const r = x.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
      const ok = d === "Up" ? dy < -5 : d === "Down" ? dy > 5 : d === "Left" ? dx < -5 : dx > 5; if (!ok) continue;
      const dist = d === "Up" || d === "Down" ? Math.abs(dy) * 1 + Math.abs(dx) * 2 : Math.abs(dx) + Math.abs(dy) * 2; if (dist < bd) { bd = dist; best = x; } }
    if (best) best.focus();
  }
});

/* ---------- 분석: 기록지 (예전 프로그램 엑셀 요약과 같은 항목) · 상대 로테이션별 ---------- */
const ctReal = l => l.filter(e => e.action !== CT_PT && e.action !== CT_SUB && e.action !== CT_LIB && e.action !== CT_CFG);
// 분석 대상 팀(scout_matches.focus: null 양 팀 · us · opp) + 빠진 기록 감지 → 그 팀 기록을 통계에 쓸지
// "out" = 대상 아님, "low" = 득점 랠리 중 그 팀 기록이 있는 랠리 80% 밑 또는 공격 수가 상대의 60% 밑(상대 20개 이상), "" = 씀
const CT_FOCUS = [["", "양 팀"], ["us", "분석 팀만"], ["opp", "상대 팀만"]];
function ctCover(m, ev, side) {
  if (!m) return "";
  if (m.focus && m.focus !== side) return "out";
  ev = ev || []; const keys = new Set(), hit = new Set();
  for (const e of ev) if (e.point && e.rally != null) keys.add(e.set_no + ":" + e.rally);
  if (keys.size < 10) return "";
  const real = ctReal(ev);
  for (const e of real) { const k = e.set_no + ":" + e.rally; if (e.side === side && keys.has(k)) hit.add(k); }
  if (hit.size / keys.size < .8) return "low";
  const atk = s => real.filter(e => e.side === s && e.skill === "attack").length, mine = atk(side), oth = atk(ctOther(side));
  return oth >= 20 && mine < oth * .6 ? "low" : "";
}
const ctUse = (m, side) => !ctCover(m, (sc().events || {})[m.id], side);
const ctCoverChip = c => c === "out" ? `<span class="chip ct-cov">대상 아님</span>` : c === "low" ? `<span class="chip warn ct-cov">기록 부족</span>` : "";
// 예전 프로그램 calculate_team_stats 그대로 (동작 이름으로 셈)
// bout = Block Out Kill: 공격이 블록 맞고 나감 → 공격수 득점 (2026-11-02 더함)
const CT_CNT = { att_pt: ["kill", "tip", "dump", "down", "opk", "bout"], att_err: ["aerr", "tiperr", "dumperr", "downerr", "backrow"], att_in: ["inplay"],
  blk_pt: ["blk"], blk_eff: ["bast", "binplay"], blk_half: ["half"], blk_err: ["berr"],
  ace: ["ace"], s3: ["s3"], s2: ["s2"], s1: ["s1"], srv_err: ["serr", "foot"],
  dig_ok: ["dtip", "ddump", "ddown", "dig", "dblk"], dig_err: ["dtiperr", "ddumperr", "ddownerr", "derr"],
  r3: ["r3"], r2: ["r2"], r1: ["r1"], r0: ["rover"], rec_err: ["rerr"],
  t3: ["t3", "t3o"], t2: ["t2", "t2o"], t1: ["t1", "t1o"], set_err: ["terr"],
  fault: ["hand", "net", "under", "over", "whose", "bret", "fbre", "rotf", "outc"] };
function ctSum(l) {
  const n = {}; for (const k in CT_CNT) n[k] = l.filter(e => CT_CNT[k].includes(e.action)).length;
  const at = n.att_pt + n.att_err + n.att_in, sv = n.ace + n.s3 + n.s2 + n.s1 + n.srv_err, dg = n.dig_ok + n.dig_err;
  const rc = n.r3 + n.r2 + n.r1 + n.r0 + n.rec_err, setOk = n.t3 + n.t2 + n.t1, st = setOk + n.set_err;
  return { pts: n.att_pt + n.blk_pt + n.ace, ak: n.att_pt, ae: n.att_err, at, sa: n.ace, sv, ss: sv ? (n.ace * 4 + n.s3 * 3 + n.s2 * 2 + n.s1) / sv : null,
    bk: n.blk_pt, bt: n.blk_pt + n.blk_eff + n.blk_half, dok: n.dig_ok, dg, r3: n.r3, rc, rs: rc ? (n.r3 * 3 + n.r2 * 2 + n.r1) / rc : null,
    setOk, st, ts: st ? (n.t3 * 3 + n.t2 * 2 + n.t1) / st : null,
    err: n.att_err + n.blk_err + n.srv_err + n.dig_err + n.rec_err + n.set_err + n.fault };
}
// 선수별 기록지 줄 (화면 · 엑셀 같이 씀). keys = [[키, 배번, 선수명]]
function ctStatRows(l, side, keys) {
  l = ctReal(l).filter(e => e.side === side);
  const teamAt = ctSum(l).at;
  return keys.map(([k, no, name]) => { const s = ctSum(l.filter(e => (e.player_id != null ? e.player_id : e.opp_no) === k));
    return { no, name, s, 득점: s.pts, 공격: `${s.ak}/${s.at}`, 성공률: s.at ? Math.round(100 * s.ak / s.at) : null, 효율: s.at ? Math.round(100 * (s.ak - s.ae) / s.at) : null, 점유율: teamAt ? Math.round(100 * s.at / teamAt) : null,
      서브: `${s.sa}/${s.sv}`, 서브점수: s.ss, 블로킹: `${s.bk}/${s.bt}`, 디그: `${s.dok}/${s.dg}`, 리시브: `${s.r3}/${s.rc}`, 리시브점수: s.rs, 세트: `${s.setOk}/${s.st}`, 세트점수: s.ts, 범실: s.err }; });
}
function ctSheetTable(l, side) {
  const r = ctReal(l).filter(e => e.side === side);
  const m = scMatch(), keys = ctRos(m, side) ? sortedPlayers().filter(p => r.some(e => e.player_id === p.id)).map(p => [p.id, p.number ?? "", p.name]) : [...new Set(r.map(e => e.opp_no))].sort((a, b) => (a ?? 999) - (b ?? 999)).map(n => [n, n ?? "", n == null ? "" : ctName(side, n).nm]);
  const evAll = sc().events[m.id] || [];
  if (!keys.length) return emptyLine(`${ctTN(m, side)} 기록 없음`);
  const d = v => v == null || v === 0 ? "—" : v, f2 = v => v == null ? "—" : v.toFixed(2), fr = (a, b) => b ? `${a}/${b}` : "—";
  const rows = ctStatRows(l, side, keys).map((x, i) => `<tr><td class="num">${esc(x.no)}</td><td><b>${esc(x.name)}</b></td><td class="ct-pos-c">${esc(keys[i][0] == null ? "" : ctPosOf(m, side, keys[i][0], evAll))}</td><td class="num">${d(x.득점)}</td><td class="num">${fr(x.s.ak, x.s.at)}</td>
    <td class="num ${x.성공률 != null && x.성공률 >= 25 ? "ct-hi" : ""}">${x.성공률 == null ? "—" : x.성공률}</td><td class="num ${x.효율 == null ? "" : x.효율 > 0 ? "ct-up" : x.효율 < 0 ? "ct-dn" : ""}">${x.효율 == null ? "—" : x.효율}</td><td class="num">${x.s.at ? x.점유율 : "—"}</td>
    <td class="num">${fr(x.s.sa, x.s.sv)}</td><td class="num">${f2(x.서브점수)}</td><td class="num">${fr(x.s.bk, x.s.bt)}</td><td class="num">${fr(x.s.dok, x.s.dg)}</td><td class="num">${fr(x.s.r3, x.s.rc)}</td><td class="num">${f2(x.리시브점수)}</td><td class="num">${fr(x.s.setOk, x.s.st)}</td><td class="num">${f2(x.세트점수)}</td><td class="num">${d(x.범실)}</td></tr>`).join("");
  return `<div class="tw"><table class="ct-sheet"><thead><tr><th>배번</th><th>선수명</th><th>포지션</th><th>득점</th><th>공격</th><th>공격 성공률</th><th>공격 효율</th><th>공격 점유율</th><th>서브</th><th>서브 점수</th><th>블로킹</th><th>디그</th><th>리시브</th><th>리시브 점수</th><th>세트</th><th>세트 점수</th><th>범실</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
/* ---- 로테이션별 득실의 R1~R6을 누르면: 그 로테에서 어떻게 서 있는지 (앞줄 4·3·2 / 뒷줄 5·6·1) ---- */
// 자리 z(1~6)에 서는 선수 = 라인업 slots[(z-1 + r-1) % 6] (코트 화면과 같은 규칙). 교체 전 처음 라인업 기준
const ctRotBtn = (m, side, r) => m && !ctNine(m) && ctReady(m) ? `<button type="button" class="btn link small rv-r" data-act="ctrotview" data-mid="${esc(m.id)}" data-side="${side}" data-r="${r}" aria-label="R${r} 서 있는 자리 보기">R${r}</button>` : `<b>R${r}</b>`;
function ctRotView(mid, side, r) {
  const S = sc(), m = S.matches.find(x => x.id === mid); if (!m) return;
  const team = side === "us" ? ctTA(m) : (m.opponent || "상대"), el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${esc(team)} 로테 R${r}</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <div class="sc-row">${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="chip sc-chip ${n === r ? "on" : ""}" data-act="ctrotview" data-mid="${esc(m.id)}" data-side="${side}" data-r="${n}">R${n}</button>`).join("")}</div>
    ${ctRotCourt(m, side, r)}`;
  el.hidden = false; document.body.classList.add("noscroll");
}
// 그 로테 자리 그림 (창 · 상대 분석 리포트 같이 씀)
function ctRotCourt(m, side, r, mini) {
  const L = ctLu(m), st = ctState(m, [], 1), slots = side === "us" ? st.usSlots : st.opSlots, pos = side === "us" ? st.usPos : st.opPos, lib = ctLibs(L, side)[0];
  const who = v => { if (v == null || v === "") return { no: "", nm: "?" }; if (ctRos(m, side)) { const p = playerOf(v); return p ? { no: p.number != null ? String(p.number) : "", nm: p.name } : { no: "", nm: "?" }; }
    const p = ctSnuNo(m, side) ? ctByNo(v) : null; return { no: String(v), nm: p ? p.name : "" }; };
  const at = z => ((z - 1) + (r - 1)) % 6, back = z => z === 1 || z === 5 || z === 6;
  const cell = z => { const i = at(z), w = who(slots[i]), ps = pos[i] || "", li = ps === "MB" && back(z) && lib != null ? who(lib) : null;
    return `<div class="rv-c ${ps === "S" ? "rv-s" : ""}"><span class="rv-z">${z}${z === 1 ? " 서브" : ""}</span><b class="rv-p">${esc(ps || "—")}</b><span class="rv-n">${w.no ? "#" + esc(w.no) + " " : ""}${esc(w.nm)}</span>${li ? `<span class="rv-l">받을 때 리베로${li.nm || li.no ? ` ${li.no ? "#" + esc(li.no) + " " : ""}${esc(li.nm)}` : ""}</span>` : ""}</div>`; };
  return `<div class="rv-court ${mini ? "mini" : ""}"><span class="ct-netl">네트</span>${[4, 3, 2, 5, 6, 1].map(cell).join("")}</div>`;
}
// 상대 로테이션별: 상대가 서브 받을 때(사이드아웃) · 서브할 때(브레이크) 얼마나 따는지
function ctOppRotTable(pts, m) {
  const l = pts.filter(p => p.opp_rot);
  if (!l.length) return emptyLine("기록 없음");
  const rows = [1, 2, 3, 4, 5, 6].map(r => { const x = l.filter(p => p.opp_rot === r), so = x.filter(p => p.serve === "us"), br = x.filter(p => p.serve === "opp"), w = x.filter(p => !p.won).length;
    return { r, so, br, w, n: x.length, d: w - (x.length - w) }; });
  const best = rows.filter(x => x.n >= 3).sort((a, b) => b.d - a.d)[0], worst = rows.filter(x => x.n >= 3).sort((a, b) => a.d - b.d)[0];
  return `<div class="tw"><table><thead><tr><th>상대 로테</th><th>상대 사이드아웃</th><th>상대 브레이크</th><th>상대 득실</th></tr></thead><tbody>${rows.map(x => `<tr class="${best && x.r === best.r ? "ct-strong" : worst && x.r === worst.r && worst.d < 0 ? "ct-weak" : ""}"><td>${ctRotBtn(m, "opp", x.r)}</td><td class="num">${x.so.length ? `${scPct(x.so.filter(p => !p.won).length, x.so.length)} <span class="small muted">${x.so.filter(p => !p.won).length}/${x.so.length}</span>` : "—"}</td><td class="num">${x.br.length ? `${scPct(x.br.filter(p => !p.won).length, x.br.length)} <span class="small muted">${x.br.filter(p => !p.won).length}/${x.br.length}</span>` : "—"}</td><td class="num">${x.n ? (x.d > 0 ? "+" : "") + x.d : "—"}</td></tr>`).join("")}</tbody></table></div>
    ${best && best.d > 0 ? `<p class="small">상대가 가장 강한 로테: <b>R${best.r}</b>${worst && worst.d < 0 ? ` · 가장 약한 로테: <b>R${worst.r}</b>` : ""}</p>` : ""}`;
}
// 분석 탭: 공이 떨어진 자리 (팀마다 상대 코트). 공격 = 득점 칠한 점 · Hit In Play 빈 점
// 서브 = 등급별 색 (Ace 파랑 · 3-serve 초록 · 2-serve 주황 · 1-serve 회색). 선수 칩으로 골라 보기
const CT_SCOL = { ace: "gL", s3: "gM", s2: "gB", s1: "gE" };
const CT_SLEG = [["gL", "Ace"], ["gM", "3-serve"], ["gB", "2-serve"], ["gE", "1-serve"]];
function ctSpotStats(l, skill = "attack") {
  const S = sc(), m = scMatch(), srv = skill === "serve", pk = srv ? "s:" : "", f = S.spotPick || {}, sh = srv ? "" : S.spotShot || "";
  const shOk = e => !sh || (sh === "soft") === ctSoft(e);
  const team = side => {
    const a = ctReal(l).filter(e => e.side === side && e.skill === skill && e.x != null && shOk(e));
    if (!a.length) return `<div class="ct-spot-team"><h4>${esc(ctTN(m, side))}</h4>${emptyLine(srv ? "낙구 위치 서브 기록 없음" : sh ? `${sh === "soft" ? "연타" : "강타"} 기록 없음` : "낙구 위치 공격 기록 없음")}</div>`;
    const key = e => String(e.player_id != null ? e.player_id : e.opp_no), ks = [...new Set(a.map(key))];
    const nm = k => { const n = ctName(side, k); return `${n.no ? "#" + n.no : ""} ${n.nm}`.trim() || "?"; };
    const pick = f[pk + side] && ks.includes(f[pk + side]) ? f[pk + side] : "", sel = pick ? a.filter(e => key(e) === pick) : a;
    const good = sel.filter(e => CT_ACT[e.action] && CT_ACT[e.action].res === "earned").length;
    const res = e => CT_ACT[e.action] ? CT_ACT[e.action].res : null, outN = srv ? 0 : sel.filter(e => res(e) === "error").length;
    const dot = e => srv ? { x: e.x, y: e.y, c: CT_SCOL[e.action] || "gE" } : { x: e.x, y: e.y, c: res(e) === "earned" ? "gL" : res(e) === "error" ? "gR" : "gE tip" };
    return `<div class="ct-spot-team"><h4>${esc(ctTN(m, side))} ${srv ? "서브" : "공격"} <span class="small muted">${esc(ctTN(m, ctOther(side)))} 코트 · ${srv ? "에이스" : "득점"} ${good} / ${sel.length}${outN ? ` · 아웃 ${outN}` : ""}</span></h4>
      <div class="sc-row">${[["", "전체"], ...ks.map(k => [k, nm(k)])].map(([k, lab]) => `<button type="button" class="chip sc-chip ${k === pick ? "on" : ""}" data-act="ctspotp" data-side="${pk}${side}" data-v="${esc(k)}">${esc(lab)}</button>`).join("")}</div>
      <div class="lv-cwrap sm">${ctCourtSvg(sel.map(dot), false)}</div></div>`;
  };
  const leg = srv ? CT_SLEG.map(([c, t]) => `<span><i class="lv-dot-k ${c}"></i>${t}</span>`).join("") : `<span><i class="lv-dot-k gL"></i>득점</span><span><i class="lv-dot-k ct-k-in"></i>Hit In Play</span><span><i class="lv-dot-k gR"></i>아웃 범실</span>`;
  const all = srv ? [] : ctReal(l).filter(e => e.skill === "attack" && e.x != null), shRow = all.length ? `<div class="sc-row ct-shotf">${[["", "전체", all.length], ["hard", "강타", all.filter(e => !ctSoft(e)).length], ["soft", "연타", all.filter(ctSoft).length]].map(([k, t, n]) => `<button type="button" class="chip sc-chip ${sh === k ? "on" : ""}" data-act="ctshot" data-v="${k}">${t} <small>${n}</small></button>`).join("")}</div>` : "";
  return `${shRow}<div class="ct-spots">${team("us")}${team("opp")}</div><p class="small muted lv-leg">${leg}</p>`;
}
// 분석 탭: 공격 종류별 (고른 것만) — 시도 · 득점 · 범실(막힘 포함) · 효율, 팀마다
function ctAtkTypes(l) {
  const m = scMatch(), team = side => { const a = ctReal(l).filter(e => e.side === side && e.skill === "attack" && CT_ATN[e.kind]); if (!a.length) return "";
    const rows = CT_ATYPE.map(([k, lab]) => { const x = a.filter(e => e.kind === k); if (!x.length) return ""; const kk = x.filter(e => CT_CNT.att_pt.includes(e.action)).length, er = x.filter(e => CT_CNT.att_err.includes(e.action)).length;
      return `<tr><td><b>${esc(lab)}</b></td><td class="num">${x.length}</td><td class="num">${kk || "—"}</td><td class="num">${er || "—"}</td><td class="num">${Math.round(100 * (kk - er) / x.length)}%</td></tr>`; }).join("");
    return `<div><h4>${esc(ctTN(m, side))} <span class="small muted">${a.length}개 고름</span></h4><div class="tw"><table><thead><tr><th>종류</th><th>시도</th><th>득점</th><th>범실</th><th>효율</th></tr></thead><tbody>${rows}</tbody></table></div></div>`; };
  const h = team("us") + team("opp");
  return h ? `<div class="ct-spots">${h}</div>` : emptyLine("공격 종류를 고른 기록 없음");
}
// 분석 탭: 서브 종류별 (플로터 · 스파이크 · 안 고름) — 서브 수 · 에이스 · 범실 · 서브 점수(예전 기록지 셈과 같음)
function ctServeTypes(l) {
  const m = scMatch(), team = side => { const a = ctReal(l).filter(e => e.side === side && e.skill === "serve"); if (!a.length) return "";
    const rows = [...CT_STYPE.map(x => [x[0], x[1]]), [null, "안 고름"]].map(([k, lab]) => { const x = a.filter(e => (e.kind || null) === k); if (!x.length) return "";
      const s = ctSum(x); return `<tr><td><b>${lab}</b></td><td class="num">${s.sv}</td><td class="num">${s.sa || "—"}</td><td class="num">${x.filter(e => CT_CNT.srv_err.includes(e.action)).length || "—"}</td><td class="num">${s.ss == null ? "—" : s.ss.toFixed(2)}</td></tr>`; }).join("");
    return `<div><h4>${esc(ctTN(m, side))}</h4><div class="tw"><table><thead><tr><th>종류</th><th>서브</th><th>에이스</th><th>범실</th><th>서브 점수</th></tr></thead><tbody>${rows}</tbody></table></div></div>`; };
  const h = team("us") + team("opp");
  return h ? `<div class="ct-spots">${h}</div>` : emptyLine("서브 기록 없음");
}
