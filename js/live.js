/* ---------- 실시간 경기 분석 (버튼판, Tactic 방식) ----------
   대회 · 교류전 페이지, 전력분석(실시간 경기 분석)에서 씀. 분석 팀(us)은 SNU가 아니어도 됨(team = 팀 이름, 번호로 기록)
   팀(분석 팀 · 상대) → 선수(번호) → 동작 버튼 하나. 랠리 흐름대로 다음 단계 · 팀 · 선수가 저절로 골라짐:
   서브(서브권 팀, 1번 자리) → 리시브(받는 팀, 리베로) → 세트(세터) → 공격(앞줄 OH) → 이어지면 상대 디그(리베로) · 연타/넘김이면 캐치 → 세트 → …
   득점 · 실점이 나면 다음 랠리 서브로. 점수 · 서브권 · 로테는 저절로 (두 팀에서 같은 랠리 끝을 같이 눌러도 점수는 한 번) */
// [동작, 이름, [[결과, 이름, 단축키, 색, 점수(me: 그 팀 · other: 상대 팀)]]]
// 단축키: 많이 쓰는 줄부터 왼쪽 끝에서 — Q줄 공격 · A줄 세트 · Z줄 리시브, 그다음 오른쪽으로 서브(G…) · 디그(B…) · 블로킹(Y…) · 캐치(K…) · 파울(P…)
const LV_BOARD = [
  ["srv", "서브", [["ace", "에이스", "h", "best", "me"], ["err", "범실", "j", "bad", "other"], ["in", "들어감", "g", "ok"]]],
  ["rcv", "리시브", [["3", "3 완벽", "z", "best"], ["2", "2", "x", "good"], ["1", "1", "c", "ok"], ["0", "0 실패", "v", "bad", "other"]]],
  ["set", "세트", [["3", "3 좋음", "a", "best"], ["2", "2", "s", "good"], ["1", "1", "d", "ok"], ["err", "범실", "f", "bad", "other"]]],
  ["atk", "공격", [["kill", "득점", "q", "best", "me"], ["err", "범실", "e", "bad", "other"], ["blk", "막힘", "r", "bad", "other"], ["in", "이어짐", "w", "ok"], ["over", "3단 넘김", "t", "ok"]]],
  ["blk", "블로킹", [["pt", "득점", "y", "best", "me"], ["touch", "원터치", "u", "good"], ["out", "블락아웃", "i", "bad", "other"], ["err", "범실", "o", "bad", "other"]]],
  ["dig", "디그", [["3", "3", "b", "best"], ["2", "2", "n", "good"], ["1", "1", "m", "ok"], ["0", "0 실패", ",", "bad", "other"]]],
  ["cat", "캐치", [["3", "3", "k", "best"], ["2", "2", "l", "good"], ["1", "1", ";", "ok"], ["0", "0 실패", "'", "bad", "other"]]],
  ["err", "파울", [["net", "네트 터치", "p", "bad", "other"], ["line", "라인 침범", "[", "bad", "other"]]],
];
// 공격 종류(토스 분배): 공격 전에 골라 두면 그 공격에 붙음 (안 골라도 됨)
const LV_ATYPE = [["lo", "레프트 오픈"], ["lq", "레프트 퀵"], ["ro", "라이트 오픈"], ["rq", "라이트 퀵"], ["a", "A퀵"], ["b", "B퀵"], ["mv", "이동"], ["fc", "앞차"], ["bc", "백차"], ["pipe", "파이프"], ["back", "백어택"], ["dir", "다이렉트"], ["etc", "그 외"]];
const LV_AT = { ...Object.fromEntries(LV_ATYPE), w4: "4번 윙", o2: "2번 아포짓", q3: "3번 속공" }; // 뒤 셋은 예전 기록
// 포지션별 선택지 (첫 번째 = 기본값). 나머지는 "기타"를 눌러야 보임. 상대 · 포지션 없음 = 전체
const LV_ATPOS = { OH: ["lo", "lq", "fc", "bc", "pipe", "dir"], OP: ["ro", "rq", "bc", "back", "dir"], MB: ["a", "b", "mv", "dir"] }; // 다이렉트 = 넘어온 공을 바로 공격
// 지도 색 묶음
const LV_ATG = { lo: "L", lq: "L", w4: "L", ro: "R", rq: "R", o2: "R", a: "M", b: "M", mv: "M", q3: "M", fc: "C", bc: "C", pipe: "B", back: "B", dir: "E", etc: "E" };
const LV_GRP = [["L", "레프트"], ["R", "라이트"], ["M", "A·B·이동"], ["C", "앞차·백차"], ["B", "파이프·백어택"], ["E", "다이렉트 · 그 외"]];
const LV_ATKEYS = ["v", "b", "n", "m", ",", ".", "/"];
// 코트 구역 (지키는 팀 쪽에서 네트를 보고: 앞 4·3·2 / 가운데 7·8·9 / 뒤 5·6·1, 각 3m)
const LV_ZROWS = [[4, 3, 2], [7, 8, 9], [5, 6, 1]];
const lvZone = (x, y) => LV_ZROWS[Math.min(2, Math.floor(y / 33.34))][Math.min(2, Math.floor(x / 33.34))];
// 타법: 스파이크 · 팁(페인트) · 밀어넣기(쳐내기) · 연타 (공격 득점 창에선 o · i · p · l)
const LV_SHOT = [["spike", "스파이크", "o"], ["tip", "팁", "i"], ["push", "밀어넣기", "p"], ["soft", "연타", "l"]];
const LV_SH = Object.fromEntries(LV_SHOT.map(x => [x[0], x[1]]));
const LV_SHKEY = Object.fromEntries(LV_SHOT.map(x => [x[2], x[0]]));
const lvShot = r => r.kind === "atk" && r.shot && r.shot !== "spike" ? LV_SH[r.shot] || "" : "";
// 지금 고른 선수 기준 공격 선택지 · 기본값
const lvAtList = () => { const L = lv(), g = lvGame(); if (!g || L.pick == null || L.pick === "") return null; return LV_ATPOS[lvPosOf(g, L.side, L.pick)] || null; };
const lvAtCur = () => lv().atype || (lvAtList() || [])[0] || null;
const lvShCur = () => lv().shot || "spike";
const lvAtVis = () => { const L = lv(), list = lvAtList(), cur = lvAtCur(), all = LV_ATYPE.map(x => x[0]);
  if (!list) return { ks: all, more: false }; const open = L.atMore || (cur && !list.includes(cur));
  return { ks: open ? list.concat(all.filter(k => !list.includes(k))) : list, more: !open }; };
const lvAtChips = (act, kb) => { const { ks, more } = lvAtVis(), cur = lvAtCur();
  return ks.map((k, i) => `<button type="button" class="chip sc-chip ${cur === k ? "on" : ""}" data-act="${act}" data-v="${k}">${LV_AT[k]}${kb && LV_ATKEYS[i] ? `<kbd>${LV_ATKEYS[i]}</kbd>` : ""}</button>`).join("") + (more ? `<button type="button" class="chip sc-chip" data-act="lvatmore">기타</button>` : ""); };
const lvShChips = (act, kb) => LV_SHOT.map(([k, l, key]) => `<button type="button" class="chip sc-chip ${lvShCur() === k ? "on" : ""}" data-act="${act}" data-v="${k}">${l}${kb ? `<kbd>${key}</kbd>` : ""}</button>`).join("");
const lvShortName = (g, side, v) => { if (lvSnu(g, side)) { const p = playerOf(v); return p ? (p.number != null ? String(p.number) : p.name) : "?"; } return String(v); };
const lvSetLbl = r => { if (r.kind === "set") return r.two ? " · 이단" : ""; if (r.kind !== "atk" || (!r.setter && !r.set_q)) return ""; const g = lvGame(), two = r.setter && lvPosOf(g, r.side, r.setter) !== "S";
  if (!two && !r.set_q) return ""; return ` · ${two ? `이단(${esc(lvShortName(g, r.side, r.setter))})` : "세트"}${r.set_q ? " " + r.set_q : ""}`; };
const LV_RES = {}; for (const [k, l, rs] of LV_BOARD) for (const r of rs) LV_RES[k + ":" + r[0]] = { kind: k, kname: l, res: r[0], name: r[1], key: r[2], cls: r[3], pt: r[4] || null };
// Lite (코치가 현장에서): 서브 에이스 · 범실 / 공격 그대로 / 블로킹 / 디그 했음 · 못함 / 파울. 랠리 흐름 자동 없음
const LV_BOARD_LITE = [
  ["srv", "서브", [["ace", "에이스", "h", "best", "me"], ["err", "범실", "j", "bad", "other"]]],
  LV_BOARD.find(x => x[0] === "atk"), LV_BOARD.find(x => x[0] === "blk"),
  ["dig", "디그", [["ok", "디그 성공", "b", "good"], ["err", "디그 실패", "n", "bad", "other"]]],
  LV_BOARD.find(x => x[0] === "err"),
];
const LV_KEYS_LITE = Object.fromEntries(LV_BOARD_LITE.flatMap(([k, l, rs]) => rs.map(r => [r[2], LV_RES[k + ":" + r[0]]])));
// 서브 들어감 → 점수 3 · 2 · 1 (예전 프로그램 3/2/1-serve), 안 고르면 그냥 들어감
const LV_SRV = [["s3", "3", "좋음"], ["s2", "2", "보통"], ["s1", "1", "약함"]];
for (const [k, l] of LV_SRV) LV_RES["srv:" + k] = { kind: "srv", kname: "서브", res: k, name: "들어감 " + l, key: "", cls: "ok", pt: null };
// 넘김(3단 처리 · 그냥 넘긴 공): 상대에게 어렵게 3 · 보통 2 · 쉽게 1
const LV_OVR = [["3", "어렵게"], ["2", "보통"], ["1", "쉽게"]];
for (const [k, l] of LV_OVR) LV_RES["ovr:" + k] = { kind: "ovr", kname: "3단 넘김", res: k, name: l, key: "", cls: "ok", pt: null };
// 막힘 → 블록 실점 / 블록 커버(막혔지만 우리 수비가 받아 이어감)
LV_RES["atk:bcov"] = { kind: "atk", kname: "공격", res: "bcov", name: "막힘 커버", key: "", cls: "ok", pt: null };
LV_RES["cov:ok"] = { kind: "cov", kname: "커버", res: "ok", name: "", key: "", cls: "good", pt: null }; // 막힌 공을 받아 낸 사람 (커버의 커버는 안 넣음)
// 예전 기록 (디그 성공 · 실패)
LV_RES["dig:ok"] = { kind: "dig", kname: "디그", res: "ok", name: "성공", key: "", cls: "good", pt: null };
// 점수만 (Lite: 놓친 랠리) — 누가 땄는지만, 로테별 득실에는 들어감
LV_RES["opt:pt"] = { kind: "opt", kname: "점수", res: "pt", name: "", key: "", cls: "best", pt: "me" };
LV_RES["dig:err"] = { kind: "dig", kname: "디그", res: "err", name: "실패", key: "", cls: "bad", pt: "other" };
const lvOther = s => s === "us" ? "opp" : "us";
// 두 팀에서 같은 랠리 끝을 같이 눌렀을 때 (점수 한 번만)
const LV_PAIR = [["atk:kill", "dig:0"], ["atk:kill", "dig:err"], ["atk:kill", "cat:0"], ["atk:kill", "blk:out"], ["atk:blk", "blk:pt"], ["srv:ace", "rcv:0"]];
const lvPairOf = (a, b) => LV_PAIR.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
// 번호로 기록하는 팀: 선수 = 등번호(7) 또는 이름표(OH1 · MB2 · Li · S2, 교류전처럼 번호를 모를 때)
const lvIdNum = v => /^\d{1,2}$/.test(String(v));
const lvNormId = v => { const t = String(v ?? "").trim(); if (lvIdNum(t)) return Number(t); const m = /^li(\d*)$/i.exec(t); return m ? "Li" + m[1] : t.toUpperCase(); };
const lvOkId = v => /^(\d{1,2}|[A-Za-z]{1,2}\d{0,2})$/.test(String(v).trim());
const lvIdOf = r => r.opp_no != null ? String(r.opp_no) : (r.tag || "");
const lvShowId = v => lvIdNum(v) ? "#" + v : String(v);
const lvTagPos = t => { const m = /^(OH|OP|MB|S|LI|L)\d*$/i.exec(String(t)); return m ? lvNormPos(m[1]) : ""; };
const LV_TAGO = ["S", "OH", "MB", "OP", "L"];
const lvIdSort = (a, b) => { const na = lvIdNum(a), nb = lvIdNum(b); if (na && nb) return a - b; if (na !== nb) return na ? -1 : 1;
  return (LV_TAGO.indexOf(lvTagPos(a)) - LV_TAGO.indexOf(lvTagPos(b))) || String(a).localeCompare(String(b), "en", { numeric: true }); };
const lvWho = r => { const g = lvGame(); if (lvSnu(g, r.side)) { const p = playerOf(r.player_id); return p ? `${pNo(p)}${esc(p.name)}` : SNU_NAME; } const id = lvIdOf(r); return `${esc(lvTN(g, r.side))}${id ? ` ${esc(lvShowId(id))}` : ""}`; };
const lvLabel = r => { const x = LV_RES[r.kind + ":" + r.res], sh = lvShot(r);
  return `${lvWho(r)} · ${x ? `${x.kind === "err" ? "" : x.kname}${x.kind !== "err" && x.name ? " " : ""}${x.name}` : esc(r.kind || "")}${r.atype ? ` · ${LV_AT[r.atype] || r.atype}` : ""}${sh ? ` · ${sh}` : ""}${lvSetLbl(r)}${r.miss ? ` · ${r.miss === "set" ? "토스 미스" : "공격 미스"}` : ""}${r.zone ? ` → ${r.zone}구역` : r.x != null && lvOut(r) ? " → 코트 밖" : ""}`; };
const lv = () => state.live || (state.live = { games: {}, rallies: {}, open: null, set: 1, scope: "set", side: "us", pick: null, atype: null, shot: null, extra: {} });
const lvCan = () => can("analysis") || can("schedule");
const lvGame = () => { const L = lv(); for (const l of Object.values(L.games)) { const g = (l || []).find(x => x.id === L.open); if (g) return g; } return null; };
const lvView = () => state.view === "cup" || state.view === "fr" || (state.view === "scout" && !!sc().live);
// 분석 팀(us) · 상대 팀(opp). team이 비어 있으면 분석 팀 = SNU(명단 선수로 고름), 아니면 두 팀 다 번호로
const lvTA = g => (g && g.team) || SNU_NAME;
const lvTB = g => (g && g.opponent) || "상대";
const lvTN = (g, side) => side === "us" ? lvTA(g) : lvTB(g);
const lvSnu = (g, side) => side === "us" && !(g && g.team);
// 교류전 상대: 명단을 안 넣었으면 이름표로 시작 (OH1 · OH2 · MB1 · MB2 · OP · S · Li)
const LV_FR_ROS = [["S", "S"], ["OH1", "OH"], ["OH2", "OH"], ["MB1", "MB"], ["MB2", "MB"], ["OP", "OP"], ["Li", "L"]].map(([no, pos]) => ({ no, pos }));
const lvRos = (g, side) => { const r = ((g && g.roster) || {})[side]; if (r) return r; return g && side === "opp" && lvIsFr(g) ? LV_FR_ROS : []; }; // [{no, pos}]
const lvNos = (g, side) => [...new Set([...(lv().rallies[g.id] || []).filter(r => r.side === side).map(lvIdOf).filter(Boolean), ...lvRos(g, side).map(x => String(x.no))])].sort(lvIdSort);
const lvPosOf = (g, side, v) => lvSnu(g, side) ? lvNormPos((playerOf(v) || {}).pos) : lvNormPos((lvRos(g, side).find(x => String(x.no) === String(v)) || {}).pos) || lvTagPos(v);
const LV_POS = ["OH", "OP", "MB", "S", "L"];
// 번호 · 포지션 저장 (있으면 포지션만 바꿈)
function lvRosAdd(g, side, no, pos) {
  const ros = { us: [...lvRos(g, "us")], opp: [...lvRos(g, "opp")] }, l = ros[side], i = l.findIndex(x => String(x.no) === String(no));
  if (i >= 0) { if (!pos || l[i].pos === pos) return; l[i] = { no, pos }; } else l.push({ no, pos: pos || "" });
  g.roster = ros;
  sb.from("live_games").update({ roster: ros }).eq("id", g.id).then(r => { if (r.error) toast(failMsg(r.error)); });
}
// 코트 6명 (라인업 창 · 교체에서 넣음): sets[n].lu[side] = { rot: 넣을 때 로테, slots: 자리 1~6, lib }. 로테가 돌면 같이 돎
// 저장한 코트가 없으면: SNU(대회 · 교류전)는 그 세트 출전(교류전) 또는 주전으로 자동 배치, 교류전 상대는 이름표 기본 배치
const lvLu = (g, side, setNo) => ((((g.sets || {})[setNo] || {}).lu || {})[side]) || lvDefLu(g, side, setNo);
// 6인제 대회 세트 라인업(대회 화면에서 낸 것): { slots, lib, bench } 또는 null
const lvCupLu = (g, setNo) => { const d = ((cupState().lineups[g.ref_kind + ":" + g.ref_id] || {})[setNo] || {}).lu; return d && (d.slots || []).length === 6 && d.slots.every(Boolean) ? d : null; };
function lvDefLu(g, side, setNo) {
  if (!g) return null;
  const rot = (((g.sets || {})[setNo] || {})[side === "us" ? "rot" : "orot"]) || 1;
  if (side === "opp" && lvIsFr(g) && !(g.roster || {}).opp) return { rot, slots: ["S", "OH1", "MB1", "OP", "OH2", "MB2"], lib: "Li" };
  if (!lvSnu(g, side)) return null;
  { const c = lvCupLu(g, setNo); if (c) return { rot, slots: [...c.slots], lib: (c.lib || [])[0] || "" }; } // 대회에 낸 라인업 그대로
  const ps = lvSnuPool(g, setNo), court = ps.filter(p => lvNormPos(p.pos) !== "L").map(p => ({ v: p.id, pos: lvNormPos(p.pos) }));
  if (court.length < 6) return null;
  const lib = ps.find(p => lvNormPos(p.pos) === "L");
  return { rot, slots: lvAutoArrange(court).map(x => x.v), lib: lib ? lib.id : "" };
}
// SNU 자동 배치 후보 (앞에 있을수록 먼저): 그 세트 출전(교류전) → 주전 → 엔트리 → 나머지 부원. 포지션은 명단 포지션
function lvSnuPool(g, setNo) {
  const kind = g.ref_kind, id = g.ref_id, cup = kind === "friendly" || kind === "event";
  const sl = kind === "friendly" ? (cupState().lineups[kind + ":" + id] || {})[setNo] : null;
  const c6 = cup ? lvCupLu(g, setNo) : null; // 대회 라인업: 코트 → 리베로 → 교체 순으로 먼저
  const ids = [...((sl && sl.members) || []), ...(c6 ? [...c6.slots, ...(c6.lib || []), ...(c6.bench || [])] : []), ...(cup ? [...startersOf(kind, id), ...entryOf(kind, id)] : []), ...sortedPlayers().map(p => p.id)];
  return [...new Set(ids)].map(playerOf).filter(p => p && !p.military);
}
function lvCourtNow(g, side, s, setNo) {
  const lu = lvLu(g, side, setNo); if (!lu || !(lu.slots || []).some(x => x !== "" && x != null)) return null;
  const k = (((side === "us" ? s.rot : s.orot) - (lu.rot || 1)) % 6 + 6) % 6;
  return [1, 2, 3, 4, 5, 6].map(z => lu.slots[((z - 1) + k) % 6]);
}
// 리베로 (배구 규칙): MB가 뒷줄(5 · 6, 그 팀이 서브권이 없을 때는 1도)에 오면 리베로가 대신 섬. MB가 1번에서 서브할 때는 MB 그대로, 서브권을 잃으면 리베로가 들어오고 MB가 앞줄(4)로 올라가면 다시 MB
const lvLib = (g, side, setNo) => { const lu = lvLu(g, side, setNo); if (!lu) return null; if (lu.lib !== undefined) return lu.lib === "" ? null : lu.lib;
  if (lvSnu(g, side)) return null; const x = lvRos(g, side).find(r => lvNormPos(r.pos) === "L"); return x ? String(x.no) : null; };
function lvCourtOn(g, side, s, setNo) {
  const base = lvCourtNow(g, side, s, setNo); if (!base) return null;
  const lib = lvLib(g, side, setNo), libZ = [];
  if (lib == null || base.some(v => String(v) === String(lib))) return { vals: base, libZ };
  const vals = base.map((v, i) => { const z = i + 1; if (lvPosOf(g, side, v) === "MB" && (z === 5 || z === 6 || (z === 1 && s.serve !== side))) { libZ.push(z); return lib; } return v; });
  return { vals, libZ };
}
const LV_FIX = [3, 2, 1, 4, 5, 0]; // 자리 고정 칸 순서 = 라인업 자리 4 · 3 · 2 / 5 · 6 · 1
const lvFix = () => { try { return localStorage.getItem("snuvt-lvfix") === "1"; } catch (e) { return false; } };
const lvNormPos = p => { p = String(p || "").toUpperCase(); return p === "LI" ? "L" : p; };
// 라인업 (전력분석 Edit Lineup 처럼): 두 팀 코트 6자리(라인업 용지 순서 앞줄 4·3·2 / 뒷줄 5·6·1) · 리베로 · 이 세트 시작 로테 · 첫 서브를 한 창에서.
// 칸은 세트 시작 자리. SNU(분석 팀 칸이 비어 있음)는 명단 선수로 고르고, 저장한 게 없으면 주전 → 엔트리 → 부원을 명단 포지션으로 자동 배치(lvDefLu)한 채로 열림
// 다른 팀은 번호(교류전 상대는 이름표 S · OH1 … 그대로 써도 됨) + 포지션. 한 팀 6칸을 다 비우면 그 팀은 코트 없이 번호로만 기록
function lvLineupForm(src) {
  const L = lv(), g0 = lvGame(), setNo = L.set;
  // 이전 세트 라인업 불러오기: 이 세트 칸에 앞 세트 코트 · 리베로를 채움 (저장해야 반영)
  const g = src === "prev" && setNo > 1 ? { ...g0, sets: { ...(g0.sets || {}), [setNo]: { ...((g0.sets || {})[setNo] || {}), lu: { us: lvLu(g0, "us", setNo - 1), opp: lvLu(g0, "opp", setNo - 1) } } } } : g0, sets = g.sets || {}, prev = sets[setNo - 1], st = sets[setNo] || (prev ? { rot: prev.rot, orot: prev.orot, serve: prev.serve === "opp" ? "us" : "opp" } : {});
  const start = { rot: st.rot || 1, orot: st.orot || 1, serve: st.serve || "us" }, ps = sortedPlayers().filter(p => !p.military), el = document.getElementById("sheet");
  const posSel = (id, cur) => `<select id="${id}" class="ct-pos" aria-label="포지션"><option value="">포지션</option>${LV_POS.map(p => `<option ${p === cur ? "selected" : ""}>${p}</option>`).join("")}</select>`;
  const team = side => {
    const snu = lvSnu(g, side), now = lvCourtNow(g, side, start, setNo) || [], lib = lvLib(g, side, setNo);
    const cell = z => { const v = now[z - 1], id = `lvl-${side}-${z}`;
      return `<div class="ct-lu-c"><span class="ct-lu-n">${z}${z === 1 ? " 서브" : ""}</span>${snu
        ? `<select id="${id}" aria-label="${z}번 자리"><option value="">선택</option>${ps.map(p => `<option value="${esc(p.id)}" ${v === p.id ? "selected" : ""}>${esc(pNo(p) + p.name)} · ${esc(lvNormPos(p.pos))}</option>`).join("")}</select>`
        : `<input id="${id}" maxlength="4" autocapitalize="characters" autocomplete="off" placeholder="번호" value="${esc(v ?? "")}" aria-label="${z}번 자리 번호">${posSel(`lvp-${side}-${z}`, v != null && v !== "" ? lvPosOf(g, side, v) : "")}`}</div>`; };
    const libF = snu
      ? `<select id="lvl-${side}-l"><option value="">없음</option>${ps.slice().sort((a, b) => (lvNormPos(b.pos) === "L") - (lvNormPos(a.pos) === "L")).map(p => `<option value="${esc(p.id)}" ${String(lib ?? "") === String(p.id) ? "selected" : ""}>${esc(pNo(p) + p.name)}${lvNormPos(p.pos) === "L" ? " · L" : ""}</option>`).join("")}</select>`
      : `<input id="lvl-${side}-l" maxlength="4" autocapitalize="characters" autocomplete="off" placeholder="번호" value="${esc(lib ?? "")}">`;
    return `<h4>${esc(lvTN(g, side))}${snu ? ` <span class="small muted">명단 포지션으로 자동 배치</span> ${qpBtn()}` : ""}</h4><div class="ct-lu"><span class="ct-netl">네트</span>${[4, 3, 2, 5, 6, 1].map(cell).join("")}</div>
      <div class="fields"><label class="fl">리베로${libF}</label></div>`;
  };
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${setNo}세트 라인업</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    ${setNo > 1 ? `<div class="row"><button class="btn small" type="button" data-act="lvluprev">이전 세트 라인업 불러오기</button></div>` : ""}
    <form class="f" id="lvLineupForm">${team("us")}${team("opp")}
      <div class="row"><button class="btn primary" type="submit">저장</button></div></form>`;
  el.hidden = false; document.body.classList.add("noscroll");
  // 번호 칸에 이름표(OH3 · Li …)를 치면 포지션도 따라감
  el.querySelectorAll('input[id^="lvl-"]').forEach(x => x.addEventListener("input", () => { const m = /^lvl-(us|opp)-(\d)$/.exec(x.id); if (!m) return; const ps2 = document.getElementById(`lvp-${m[1]}-${m[2]}`), tp = lvTagPos(x.value.trim()); if (ps2 && tp) ps2.value = tp; }));
}
async function lvLineupSave() {
  const L = lv(), g = lvGame(), setNo = L.set, v = id => ((document.getElementById(id) || {}).value || "").trim();
  const sets = { ...(g.sets || {}) }, st = { ...(sets[setNo] || {}) }, lu = { ...(st.lu || {}) }, roster = { us: [...lvRos(g, "us")], opp: [...lvRos(g, "opp")] };
  st.rot = st.rot || 1; st.orot = st.orot || 1; // 로테 번호는 안 받음: 넣은 자리가 그 세트 시작 자리(R1), 첫 서브는 기록 화면에서
  for (const side of ["us", "opp"]) {
    const snu = lvSnu(g, side), nm = lvTN(g, side), raw = [1, 2, 3, 4, 5, 6].map(z => v(`lvl-${side}-${z}`)), libRaw = v(`lvl-${side}-l`);
    if (!snu && [...raw, libRaw].some(x => x !== "" && !lvOkId(x))) { toast(`${nm}: 번호는 숫자, 이름표는 OH1 · Li 처럼 넣어 주세요`); return; }
    const slots = raw.map(x => x === "" ? "" : snu ? x : lvNormId(x)), filled = slots.filter(x => x !== ""), lib = libRaw === "" ? "" : snu ? libRaw : lvNormId(libRaw);
    if (filled.length && filled.length < 6) { toast(`${nm} 코트 6자리를 다 넣거나 다 비워 주세요`); return; }
    if (new Set(filled.map(String)).size !== filled.length) { toast(`${nm} 코트에 같은 선수가 두 번 있어요`); return; }
    if (lib !== "" && filled.some(x => String(x) === String(lib))) { toast(`${nm} 리베로는 코트 6명과 다른 선수로 넣어 주세요`); return; }
    if (filled.length) lu[side] = { rot: side === "us" ? st.rot : st.orot, slots, lib }; else delete lu[side];
    if (!snu) { // 번호 · 포지션을 명단에 (있으면 포지션만 바꿈)
      const list = roster[side].map(x => ({ ...x })), add = (no, pos) => { const i = list.findIndex(x => String(x.no) === String(no)); pos = pos || lvTagPos(no); if (i >= 0) { if (pos) list[i].pos = pos; } else list.push({ no, pos: pos || "" }); };
      slots.forEach((no, i) => { if (no !== "") add(no, v(`lvp-${side}-${i + 1}`)); });
      if (lib !== "") add(lib, "L");
      roster[side] = list.sort((a, b) => lvIdSort(String(a.no), String(b.no)));
    }
  }
  st.lu = lu; sets[setNo] = st;
  try { ok(await sb.from("live_games").update({ roster, sets }).eq("id", g.id)); } catch (e) { toast(failMsg(e)); return; }
  g.roster = roster; g.sets = sets; closeSheet(); toast("라인업을 저장했어요"); state.dirty = false; render();
}
// 기본 로테: 1 S · 2 OH · 3 MB · 4 OP · 5 OH · 6 MB (모자라면 남는 선수로 채움)
function lvAutoArrange(list) {
  const pool = list.filter(x => x.v !== "" && x.pos !== "L"), take = pos => { const i = pool.findIndex(x => x.pos === pos); return i >= 0 ? pool.splice(i, 1)[0] : null; };
  const want = ["S", "OH", "MB", "OP", "OH", "MB"], out = want.map(take);
  return out.map(x => x || pool.shift() || { v: "", pos: "" });
}
// 교체: 나감(지금 코트, 리베로 포함) · 들어옴(벤치 또는 새 번호 · 이름표) → 이 세트 코트를 바꿔 저장 (로테는 그대로)
// 교체: 나감(지금 코트, 리베로 포함) → 들어옴(벤치 선수를 누르거나, 새 번호를 숫자로) → 포지션(나간 선수 포지션이 기본, 칩으로 바꿈) → 교체
// 번호를 모르면 비워 두고 교체 → 그 포지션 다음 이름표(OH3 · MB3 · S2 · OP2 · Li2)로 들어감. 이 세트 코트를 바꿔 저장(로테는 그대로)
const lvSubPos = (g, side, on6, c) => { if (c.pos) return c.pos; if (c.inn != null && c.inn !== "") { const p = lvPosOf(g, side, c.inn); if (p) return p; }
  if (!c.out) return ""; return on6.libZ.includes(c.out) ? "L" : lvPosOf(g, side, on6.vals[c.out - 1]) || ""; };
function lvNextTag(g, side, pos, vals) {
  const used = new Set([...lvNos(g, side), ...vals].map(String)), base = pos === "L" ? "Li" : pos;
  if (pos === "OH" || pos === "MB") { let n = 1; while (used.has(base + n)) n++; return base + n; }
  let t = base; for (let n = 2; used.has(t); n++) t = base + n; return t;
}
function lvSubSheet() {
  const L = lv(), g = lvGame(), side = L.side, snu = lvSnu(g, side), s = lvState(g, L.rallies[g.id] || [], L.set), on6 = lvCourtOn(g, side, s, L.set), el = document.getElementById("sheet");
  if (!on6) return lvLineupForm();
  const c = L.sub || (L.sub = { out: null, inn: null }), vals = on6.vals, ne0 = document.getElementById("lvSubNew"); if (ne0 && !c.fresh) c.typed = ne0.value; c.fresh = false; // 새로 연 창은 지난번 칸 값을 안 읽음
  const nm = v => { if (snu) { const p = playerOf(v); return p ? `${pNo(p)}${p.name}` : "?"; } return lvShowId(v); };
  const outs = [4, 3, 2, 5, 6, 1].map(z => `<button type="button" class="ct-sb ${c.out === z ? "on" : ""}" data-act="lvsubout" data-v="${z}"><i>${z}</i><b>${esc(nm(vals[z - 1]))}</b><small>${on6.libZ.includes(z) && !lvTagPos(vals[z - 1]) ? "L" : lvTagPos(vals[z - 1]) ? "" : esc(lvPosOf(g, side, vals[z - 1]))}</small></button>`).join("");
  const bench = (snu ? lvSnuPool(g, L.set).map(p => p.id) : lvNos(g, side)).filter(v => !vals.some(x => String(x) === String(v)));
  // 잘못 넣은 번호는 ✕로 명단에서 지움 (기록에 쓰인 번호는 못 지움)
  const used = new Set([...(L.rallies[g.id] || []).filter(r => r.side === side).map(lvIdOf).filter(Boolean), // 기록에 쓰였거나 어느 세트 코트 · 리베로에 있는 번호는 못 지움
    ...[...Object.values(g.sets || {}).map(x => (x.lu || {})[side]), lvLu(g, side, L.set)].filter(Boolean).flatMap(x => [...(x.slots || []), x.lib])].filter(x => x != null && x !== "").map(String));
  const canDel = v => !snu && !used.has(String(v)) && lvRos(g, side).some(x => String(x.no) === String(v));
  const ins = bench.map(v => `<div class="lv-sbw"><button type="button" class="ct-sb ${String(c.inn) === String(v) ? "on" : ""}" data-act="lvsubin" data-v="${esc(v)}"><b>${esc(nm(v))}</b><small>${lvTagPos(v) ? "" : esc(lvPosOf(g, side, v))}</small></button>${canDel(v) ? `<button type="button" class="lv-sbx" data-act="lvsubdel" data-v="${esc(v)}" aria-label="${esc(nm(v))} 명단에서 지우기">✕</button>` : ""}</div>`).join("");
  const pos = snu ? "" : lvSubPos(g, side, on6, c);
  // 새 번호 칸 바로 옆에서 포지션 고르기 (나간 선수 포지션이 기본)
  const newRow = snu ? "" : `<div class="lv-subnew"><input id="lvSubNew" inputmode="numeric" maxlength="4" autocapitalize="characters" autocomplete="off" enterkeyhint="done" placeholder="새 번호" value="${esc(c.typed || "")}" aria-label="새 번호"><select id="lvSubPos" aria-label="포지션">${LV_POS.map(p => `<option ${pos === p ? "selected" : ""}>${p}</option>`).join("")}</select></div>
    <p class="small muted lv-subhint">번호를 모르면 비워 두면 ${esc(pos ? lvNextTag(g, side, pos, vals) : "OH3")}</p>`;
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${esc(lvTN(g, side))} 교체</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <div class="ct-subg"><div><p class="sc-k">나감</p><div class="ct-subl out">${outs}</div></div><div><p class="sc-k">들어옴</p><div class="ct-subl">${newRow}${ins || ""}</div></div></div>
    <div class="row"><button class="btn primary" type="button" data-act="lvsubok">교체</button></div>`;
  el.hidden = false; document.body.classList.add("noscroll");
  const ne = document.getElementById("lvSubNew");
  if (ne) ne.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); lvSubSave(); } }); // 번호 치고 Enter = 교체
  const pe = document.getElementById("lvSubPos"); if (pe) pe.addEventListener("change", () => { c.pos = pe.value; lvSubSheet(); });
  if (ne) ne.addEventListener("input", () => { if (c.inn != null) { c.inn = null; el.querySelectorAll('[data-act="lvsubin"].on').forEach(x => x.classList.remove("on")); } }); // 번호를 치면 고른 벤치 선수는 풀림
}
async function lvSubSave() {
  const L = lv(), g = lvGame(), side = L.side, snu = lvSnu(g, side), s = lvState(g, L.rallies[g.id] || [], L.set), on6 = lvCourtOn(g, side, s, L.set), c = L.sub || {};
  const ne = document.getElementById("lvSubNew"), typed = ne && ne.value.trim();
  if (typed && !lvOkId(typed)) return toast("번호는 숫자로 넣어 주세요");
  if (!c.out) return toast("나갈 선수를 골라 주세요");
  const pos = snu ? "" : typed ? (c.pos || (lvRos(g, side).find(x => String(x.no) === String(lvNormId(typed))) || {}).pos || lvSubPos(g, side, on6, { ...c, inn: null })) : lvSubPos(g, side, on6, c);
  let inn = typed ? lvNormId(typed) : c.inn;
  if ((inn == null || inn === "") && !snu && pos) inn = lvNextTag(g, side, pos, on6.vals); // 번호 모름 → 이름표
  if (inn == null || inn === "") return toast(snu ? "들어올 선수를 골라 주세요" : "들어올 번호를 넣거나 포지션을 골라 주세요");
  if (on6.vals.some(x => String(x) === String(inn))) return toast("이미 코트에 있어요");
  const lu0 = lvLu(g, side, L.set), lu = { rot: lu0.rot || 1, slots: [...lu0.slots], lib: lu0.lib === undefined ? (lvLib(g, side, L.set) ?? "") : lu0.lib };
  if (on6.libZ.includes(c.out)) lu.lib = inn; // 리베로 교체
  else { const k = (((side === "us" ? s.rot : s.orot) - lu.rot) % 6 + 6) % 6; lu.slots[((c.out - 1) + k) % 6] = inn; }
  const sets = { ...(g.sets || {}) }, st = { ...(sets[L.set] || {}) }; st.lu = { ...(st.lu || {}), [side]: lu }; sets[L.set] = st;
  const roster = { us: [...lvRos(g, "us")], opp: [...lvRos(g, "opp")] };
  if (!snu) { const i = roster[side].findIndex(x => String(x.no) === String(inn)), p = pos || lvTagPos(inn);
    if (i < 0) roster[side].push({ no: inn, pos: p }); else if (p && roster[side][i].pos !== p) roster[side][i] = { ...roster[side][i], pos: p }; }
  try { ok(await sb.from("live_games").update({ roster, sets }).eq("id", g.id)); } catch (e) { toast(failMsg(e)); return; }
  g.roster = roster; g.sets = sets; L.sub = null; closeSheet(); toast(`교체했어요 · ${lvShowId(inn)} 들어옴`); state.dirty = false; render();
}
const lvRefOf = g => g.ref_kind === "scout" ? { kind: "scout", id: "-", name: "목록" } : (cupItems().find(y => y.kind === g.ref_kind && String(y.id) === String(g.ref_id)) || { kind: g.ref_kind, id: g.ref_id, name: "목록" });
// 세트 하나 다시 따라가기: 점수 · 서브권 · 우리 로테 · 연속 득실
function lvState(g, rs, setNo) {
  const st = (g.sets || {})[setNo] || {}, s = { rot: st.rot || 1, orot: st.orot || 1, serve: st.serve || "us", us: 0, op: 0, run: 0, list: [], last: null, phase: "start" };
  for (const r of rs) {
    if (r.set_no !== setNo || !r.kind) continue; s.list.push(r);
    s.phase = r.point ? "start" : r.kind === "srv" ? "served" : "rally"; // 랠리 단계: 처음(서브 전) → 서브 들어감 → 랠리
    r._sit = s.us > s.op ? "lead" : s.us < s.op ? "trail" : "tie"; // 점수 상황 (우리 기준, 이 플레이 전)
    r._orot = s.orot;
    if (r.kind === "srv") s.serve = r.side || "us"; else if (r.kind === "rcv") s.serve = lvOther(r.side || "us");
    if (r.point === "us") { s.us++; if (s.serve === "opp") s.rot = s.rot % 6 + 1; s.serve = "us"; s.run = s.run > 0 ? s.run + 1 : 1; s.last = r; }
    else if (r.point === "opp") { s.op++; if (s.serve === "us") s.orot = s.orot % 6 + 1; s.serve = "opp"; s.run = s.run < 0 ? s.run - 1 : -1; s.last = r; }
  }
  return s;
}
// 대회: 3판 2선승 21 · 21 · 15 (court.js) / 교류전: 세트 수 자유, 세트마다 21점(sets[n].to 로 바꿈) · "+ 세트"로 늘림
// 교류전 실시간 기록: 교류전 화면에서 만든 것 + 전력분석 실시간 탭에서 "직접 입력 · 교류전"으로 만든 것(ref_kind scout · ref_id friendly)
const lvIsFr = g => !!g && (g.ref_kind === "friendly" || (g.ref_kind === "scout" && g.ref_id === "friendly"));
const lvFree = lvIsFr;
const lvTarget = (g, n) => Number((((g && g.sets) || {})[n] || {}).to) || (lvFree(g) ? 21 : setTarget(n));
const lvEnd = (s, setNo, g = lvGame()) => Math.max(s.us, s.op) >= lvTarget(g, setNo) && Math.abs(s.us - s.op) >= 2 ? (s.us > s.op ? "us" : "opp") : null;
const lvMine = mineLoad("snuvt-lvmine"); // 이 기기에서 넣은 기록 (되돌리기는 이것만)
async function lvLoadGames(x) {
  const L = lv(), key = x.kind + ":" + x.id; L.games[key] = L.games[key] || null;
  try { const r = await sb.from("live_games").select("*").eq("ref_kind", x.kind).eq("ref_id", String(x.id)).order("created_at"); L.games[key] = r.data || []; }
  catch (e) { L.games[key] = []; }
  if (lvView()) { state.dirty = false; render(); }
}
// 전력분석: 모든 실시간 경기 (대회 · 교류전에서 만든 것까지)
async function lvLoadAll() {
  const L = lv(); L.games["scout:all"] = L.games["scout:all"] || null;
  try { const r = await sb.from("live_games").select("*").order("created_at", { ascending: false }); L.games["scout:all"] = r.data || []; }
  catch (e) { L.games["scout:all"] = []; }
  if (state.view === "scout") { state.dirty = false; render(); }
}
// 기록 줄마다 누가 · 언제: 기록자 → 부원 이름 (서버 live_authors, 같은 팀만). 모르는 기록자(다른 기기 새 기록)가 보이면 한 번 더 받음
async function lvAuthors(gid) {
  const L = lv(); L.authors = L.authors || {}; if (L.authorsBusy) return; L.authorsBusy = true;
  let ch = false;
  try { const r = await sb.rpc("live_authors", { gid }); if (!r.error && r.data) { const m = Object.fromEntries(r.data.map(x => [x.author, x.name])); ch = JSON.stringify(m) !== JSON.stringify(L.authors[gid] || null); L.authors[gid] = m; } } catch (e) { /* 이름 없이 시각만 */ }
  L.authorsBusy = false; if (ch && lvView() && document.getElementById("sheet").hidden) { state.dirty = false; render(); }
}
function lvBy(gid, r) {
  const L = lv(), me = r.author && r.author === uid(), map = (L.authors || {})[gid];
  const miss = L.authorsMiss = L.authorsMiss || {}, k = gid + ":" + r.author;
  if (r.author && !me && !(map && r.author in map) && !L.authorsBusy && !miss[k]) { miss[k] = 1; setTimeout(() => lvAuthors(gid), 0); }
  const nm = me ? ((playerOf(state.myPid) || {}).name || "나") : ((map || {})[r.author] || "");
  const d = r.created_at ? new Date(r.created_at) : null, p2 = n => String(n).padStart(2, "0");
  return [nm, d && !isNaN(d) ? `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}` : ""].filter(Boolean).join(" · ");
}
async function lvLoadRallies(gid, quiet) {
  const L = lv();
  try {
    const r = await sb.from("live_rallies").select("*").eq("game_id", gid).order("created_at"); if (r.error) throw r.error;
    // 지우기 기다리는 건 빼고, 아직 안 올라간 것(화면 · 새로고침 뒤엔 폰 대기열)은 붙임
    const del = new Set(lvQ.list.filter(x => x.del).map(x => x.del)), data = (r.data || []).filter(x => !del.has(x.id)), ids = new Set(data.map(x => x.id));
    const pend = [...(L.rallies[gid] || []).filter(x => x._pending), ...lvQ.list.filter(x => !x.del && x.game_id === gid).map(x => ({ ...x, _pending: true }))].filter((x, i, a) => !ids.has(x.id) && a.findIndex(y => y.id === x.id) === i);
    L.rallies[gid] = [...data, ...pend];
  } catch (e) { L.rallies[gid] = L.rallies[gid] || []; }
  lvAuthors(gid);
  if (!quiet || lvView() && L.open === gid && document.getElementById("sheet").hidden) { state.dirty = false; render(); }
}
// 보는 사람도 바로 보이게: 경기를 열어 두면 Supabase Realtime으로 다른 사람 기록이 오자마자 다시 불러옴 (안 되면 6초마다)
const lvRt = { ch: null, gid: null, ok: false, t: null, last: 0 };
function lvSub(gid) {
  if (lvRt.gid === gid || !sb || !sb.channel) return;
  lvUnsub(); lvRt.gid = gid;
  const kick = () => { clearTimeout(lvRt.t); lvRt.t = setTimeout(() => { const L = lv(); if (L.open === gid) { lvRt.last = Date.now(); lvLoadRallies(gid, true); } }, 200); };
  lvRt.ch = sb.channel("lv-" + gid)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "live_rallies", filter: `game_id=eq.${gid}` }, p => { const l = lv().rallies[gid]; if (p.new && !(l || []).some(x => x.id === p.new.id)) kick(); })
    .on("postgres_changes", { event: "DELETE", schema: "public", table: "live_rallies" }, p => { const l = lv().rallies[gid]; if (p.old && (l || []).some(x => x.id === p.old.id)) kick(); })
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "live_games", filter: `id=eq.${gid}` }, p => { const g = lvGame(); if (g && g.id === gid && p.new) { Object.assign(g, { sets: p.new.sets, roster: p.new.roster, team: p.new.team, opponent: p.new.opponent, label: p.new.label, date: p.new.date, note: p.new.note, note_ver: p.new.note_ver, note_at: p.new.note_at }); if (document.getElementById("sheet").hidden && lvView()) { state.dirty = false; render(); } } })
    .subscribe(st => { lvRt.ok = st === "SUBSCRIBED"; if (lvRt.ok) kick(); });
}
function lvUnsub() { if (lvRt.ch) { try { sb.removeChannel(lvRt.ch); } catch (e) {} } lvRt.ch = null; lvRt.gid = null; lvRt.ok = false; }
setInterval(() => { const L = state.live; if (!L || !L.open || !lvView()) { if (lvRt.ch) lvUnsub(); return; }
  if (document.visibilityState !== "visible" || lvQ.busy) return;
  if (lvRt.ok && Date.now() - lvRt.last < 30000) return; // 실시간이 붙어 있으면 30초마다만 맞춰 봄
  lvRt.last = Date.now(); lvLoadRallies(L.open, true); }, 6000);
/* 저장: 화면에 먼저, 서버엔 차례대로 (끊기면 폰에 남겨 뒀다가 다시) */
const lvQ = { list: [], busy: false };
try { lvQ.list = JSON.parse(localStorage.getItem("snuvt-lvq") || "[]") || []; } catch (e) { lvQ.list = []; }
const lvQSave = () => { try { localStorage.setItem("snuvt-lvq", JSON.stringify(lvQ.list)); } catch (e) {} };
async function lvFlush() {
  if (lvQ.busy || !lvQ.list.length) return;
  if (!uid() || navigator.onLine === false) { setTimeout(lvFlush, 4000); return; }
  lvQ.busy = true;
  try {
    while (lvQ.list.length) {
      if (lvQ.list[0].del) { // 되돌리기: 서버에서 지우기 (대기열에 있어야 새로고침해도 끝까지 지워짐)
        const d = await sb.from("live_rallies").delete().eq("id", lvQ.list[0].del);
        if (d.error) { if (!d.error.code || /fetch|network|JWT/i.test(d.error.message || "")) { setTimeout(lvFlush, 4000); break; } toast(failMsg(d.error)); }
        lvQ.list.shift(); lvQSave(); continue;
      }
      const it = lvQ.list[0], row = { ...it }; if (String(row.id).startsWith("tmp")) delete row.id; delete row._pending; delete row.created_at;
      let r = await sb.from("live_rallies").insert(row).select("id,created_at").maybeSingle();
      if (r.error && r.error.code === "23505" && row.id) r = { data: { id: row.id, created_at: it.created_at }, error: null }; // 끊겼다 다시 보낸 것: 이미 들어가 있음
      if (r.error) { if (!r.error.code || /fetch|network|JWT/i.test(r.error.message || "")) { setTimeout(lvFlush, 4000); break; } toast(failMsg(r.error)); }
      const l = lv().rallies[it.game_id] || [], loc = l.find(x => x.id === it.id);
      if (loc) { if (r.error) lv().rallies[it.game_id] = l.filter(x => x !== loc); else { if (loc.id !== r.data.id && lvMine.has(String(loc.id))) mineAdd(lvMine, "snuvt-lvmine", r.data.id); loc.id = r.data.id; loc.created_at = r.data.created_at || loc.created_at; delete loc._pending; } }
      lvQ.list.shift(); lvQSave();
    }
  } finally { lvQ.busy = false; }
  if (lvView() && document.getElementById("sheet").hidden) { state.dirty = false; render(); }
}
window.addEventListener("online", () => lvFlush());
setTimeout(lvFlush, 3500);
// 이단: 세터(S)가 아닌 사람이 올림 · 바로 앞 리시브/디그/캐치가 1이면 세터가 올려도 이단
function lvTwo(g, s, side, pk) {
  const prev = [...s.list].reverse().find(r => r.side === side);
  if (prev && ["rcv", "dig", "cat"].includes(prev.kind) && prev.res === "1") return true;
  return pk != null && pk !== "" ? lvPosOf(g, side, pk) !== "S" : false;
}
// 첫 서브: 라인업을 넣은 뒤 그 세트 첫 기록 전에 고름 (안 골라도 첫 기록이 서브 · 리시브면 그걸로 저장)
async function lvFirstServe(v, quiet) {
  const L = lv(), g = lvGame(); if (!g || (v !== "us" && v !== "opp")) return;
  const sets = { ...(g.sets || {}), [L.set]: { ...((g.sets || {})[L.set] || {}), serve: v } }; g.sets = sets;
  if (!quiet) { L.side = v; L.pick = null; state.dirty = false; render(); }
  try { ok(await sb.from("live_games").update({ sets }).eq("id", g.id)); } catch (e) { toast(failMsg(e)); }
}
// 팀 바꾸기 (그 팀이 지금 단계면 기본 선수까지)
function lvSideTo(v) {
  const L = lv(); L.side = v; L.atype = null; L.shot = null; L.atMore = false; L.pick = null;
}
function lvSave(code, extra) {
  const L = lv(), g = lvGame(), x = LV_RES[code]; if (!g || !x) return;
  const rs = L.rallies[g.id] || [], s = lvState(g, rs, L.set), side = L.side, pk = L.pick;
  const serve = x.kind === "srv" ? side : x.kind === "rcv" ? lvOther(side) : s.serve;
  let point = x.pt === "me" ? side : x.pt === "other" ? lvOther(side) : null;
  // 바로 앞 점수 기록이 같은 랠리의 짝이면(상대 팀 쪽에서 같은 끝을 누름) 점수는 한 번만
  const prev = s.list[s.list.length - 1];
  if (point && prev && prev.point === point && prev.side !== side && lvPairOf(prev.kind + ":" + prev.res, code)) point = null;
  // id는 폰에서 만들어 보냄 → 서버 줄과 화면 줄이 같은 id라 실시간으로 온 내 기록을 다시 안 불러옴
  const row = { id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : "tmp" + Date.now() + Math.random().toString(36).slice(2, 5), game_id: g.id, set_no: L.set, side, rot: s.rot, serve, kind: x.kind, res: x.res,
    player_id: lvSnu(g, side) && pk ? pk : null, opp_no: !lvSnu(g, side) && pk != null && pk !== "" && lvIdNum(pk) ? Number(pk) : null, tag: !lvSnu(g, side) && pk != null && pk !== "" && !lvIdNum(pk) ? String(pk) : null, point, won: point ? point === "us" : null,
    atype: x.kind === "atk" ? lvAtCur() : null, shot: x.kind === "atk" ? lvShCur() : null, miss: null, two: x.kind === "set" ? lvTwo(g, s, side, pk) : null, stype: null, x: null, y: null, zone: null, ...(extra || {}),
    author: uid(), created_at: new Date().toISOString(), _pending: true };
  if (!s.list.length && !((g.sets || {})[L.set] || {}).serve && (x.kind === "srv" || x.kind === "rcv")) lvFirstServe(serve, true);
  (L.rallies[g.id] = rs).push(row); mineAdd(lvMine, "snuvt-lvmine", row.id); const q = { ...row }; delete q._sit; lvQ.list.push(q); lvQSave();
  L.pick = null; L.atype = null; L.shot = null; L.stype = null; L.atkOpen = false; L.atMore = false; L.spot = null;
  if (code === "atk:in" || (x.kind === "ovr" && !x.pt)) lvSideTo(lvOther(side)); // 공격 이어짐 · 3단 넘김 → 공이 넘어갔으니 다음은 상대 팀 화면
  closeSheet(); state.dirty = false; render(); lvFlush();
}
// 코트 그림 (지키는 팀 코트). x·y는 지키는 팀 기준(네트 쪽 y=0). flip = 공격한 팀 쪽에서 봄(네트가 아래, 180° 돌림) — 득점 자리는 늘 이렇게. dots = [{x,y,c}]
// 코트 밖(터치아웃 등): 옆 · 뒤로 20%씩 더 그림 (x -20~120, y 0~120). 누르는 코트(big)나 밖 점이 있으면 바깥까지
const LV_OUT = 20, lvOut = d => d.x < 0 || d.x > 100 || d.y > 100;
function lvCourt(dots, big, flip) {
  const W = 300, M = LV_OUT * 3, wide = big || (dots || []).some(lvOut), vb = !wide ? `0 0 ${W} ${W}` : flip ? `${-M} ${-M} ${W + 2 * M} ${W + M}` : `${-M} 0 ${W + 2 * M} ${W + M}`;
  const ny = flip ? W - 1 : 1, ay = flip ? 200 : 100, lines = `${wide ? `<rect x="${-M}" y="${flip ? -M : 0}" width="${W + 2 * M}" height="${W + M}" class="lv-c-out"/><rect x="0" y="0" width="${W}" height="${W}" class="lv-c-in"/>` : ""}<rect x="1" y="1" width="${W - 2}" height="${W - 2}" class="lv-c-bd"/><line x1="0" y1="${ny}" x2="${W}" y2="${ny}" class="lv-c-net"/><line x1="0" y1="${ay}" x2="${W}" y2="${ay}" class="lv-c-al"/>
    <line x1="100" y1="0" x2="100" y2="${W}" class="lv-c-g"/><line x1="200" y1="0" x2="200" y2="${W}" class="lv-c-g"/><line x1="0" y1="200" x2="${W}" y2="200" class="lv-c-g"/>`;
  const labs = "";
  const pts = (dots || []).map(d => `<circle cx="${(flip ? 100 - d.x : d.x) * 3}" cy="${(flip ? 100 - d.y : d.y) * 3}" r="${big ? 7 : 6}" class="lv-dot ${d.c || ""}"/>`).join("");
  return `<svg class="lv-c ${big ? "big" : ""} ${wide ? "wide" : ""}" viewBox="${vb}" ${big ? 'id="lvCourtTap"' : ""} role="img" aria-label="코트">${lines}${labs}${pts}</svg>`;
}
// 고른 선수 이름
const lvWhoPick = () => { const L = lv(), g = lvGame(); if (lvSnu(g, L.side)) { const p = playerOf(L.pick); return p ? `${pNo(p)}${esc(p.name)}` : SNU_NAME; } return `${esc(lvTN(g, L.side))}${L.pick != null && L.pick !== "" ? ` ${esc(lvShowId(L.pick))}` : ""}`; };
const lvKb = () => matchMedia("(hover: hover) and (pointer: fine)").matches;
// 공격 득점 → 종류 · 떨어진 자리 고르기
function lvSpotSheet(code) {
  const L = lv(), g = lvGame(), side = L.side, el = document.getElementById("sheet"), kb = lvKb();
  L.spot = { code };
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${lvWhoPick()} 공격 득점</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <div class="sc-row lv-at2">${lvAtChips("lvatype2", kb)}</div>
    <div class="sc-row">${lvShChips("lvshot2", kb)}</div>
    <p class="small muted">${esc(lvTN(g, lvOther(side)))} 코트 · 터치아웃은 코트 밖을 눌러요</p>
    <div class="lv-cwrap">${lvCourt([], true, true)}</div>
    <div class="row"><button type="button" class="btn link small" data-act="lvnospot">코스 모름</button></div>`;
  el.hidden = false; document.body.classList.add("noscroll");
  const svg = document.getElementById("lvCourtTap");
  // 늘 공격한 팀 쪽에서 봄 (네트가 아래). 그림은 옆 · 위(뒤)로 20%씩 넓음 → 코트 기준 % 로 바꿈 (밖이면 구역 없음)
  svg.addEventListener("click", e => { const r = svg.getBoundingClientRect(), O = LV_OUT, fx = (e.clientX - r.left) / r.width * (100 + 2 * O) - O, fy = (e.clientY - r.top) / r.height * (100 + O) - O;
    const x = Math.max(-O, Math.min(100 + O, Math.round(100 - fx))), y = Math.max(0, Math.min(100 + O, Math.round(100 - fy)));
    lvSave(code, { x, y, zone: lvOut({ x, y }) ? null : lvZone(x, y) }); });
}
// 공격 범실 → 공격 미스 / 토스 미스 / 3단 처리 미스(3번째 공을 넘기다 범실 — 공격이 아니라 3단 넘김 미스로 기록, 공격 효율에 안 들어감)
LV_RES["ovr:err"] = { kind: "ovr", kname: "3단 처리", res: "err", name: "미스", key: "", cls: "bad", pt: "other" };
function lvMissSheet() {
  const L = lv(), el = document.getElementById("sheet"), kb = lvKb();
  L.spot = { code: "atk:err", miss: true };
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${lvWhoPick()} 공격 범실</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <div class="lv-miss">${[["atk", "공격 미스", "1"], ["set", "토스 미스", "2"], ["ovr", "3단 처리 미스", "3"]].map(([v, l, key]) => `<button type="button" class="btn lv-b bad" data-act="lvmiss" data-v="${v}">${l}${kb ? `<kbd>${key}</kbd>` : ""}</button>`).join("")}</div>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
// 막힘 → 블록 실점 / 커버해서 이어감
function lvBlkSheet() {
  const L = lv(), el = document.getElementById("sheet"), kb = lvKb();
  L.spot = { code: "atk:blk", blkd: true };
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${lvWhoPick()} 공격 막힘</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <div class="lv-miss">${[["blk", "블록 실점", "1", "bad"], ["bcov", "커버 · 이어감", "2", "ok"]].map(([v, l, key, c]) => `<button type="button" class="btn lv-b ${c}" data-act="lvblkd" data-v="${v}">${l}${kb ? `<kbd>${key}</kbd>` : ""}</button>`).join("")}</div>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
// 공격 대신 넘김 → 상대에게 어렵게 · 보통 · 쉽게
function lvOverSheet() {
  const L = lv(), el = document.getElementById("sheet"), kb = lvKb();
  L.spot = { code: "ovr", over: true };
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${lvWhoPick()} 3단 넘김</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <div class="lv-miss lv-srv">${LV_OVR.map(([k, l]) => `<button type="button" class="btn lv-b ${k === "3" ? "best" : k === "2" ? "good" : "ok"}" data-act="lvover" data-v="${k}"><b>${l}</b>${kb ? `<kbd>${k}</kbd>` : ""}</button>`).join("")}</div>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
// 서브 들어감 → 점수 고르기
function lvSrvSheet() {
  const L = lv(), el = document.getElementById("sheet"), kb = lvKb();
  L.spot = { code: "srv:in", srv: true };
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${lvWhoPick()} 서브 들어감</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <div class="lv-miss lv-srv">${LV_SRV.map(([k, l, d]) => `<button type="button" class="btn lv-b ${k === "s3" ? "best" : k === "s2" ? "good" : "ok"}" data-act="lvsrv" data-v="${k}"><b>${l}</b> <small>${d}</small>${kb ? `<kbd>${l}</kbd>` : ""}</button>`).join("")}</div>
    <div class="row"><button type="button" class="btn link small" data-act="lvsrv" data-v="in">점수 없이${kb ? " <kbd>0</kbd>" : ""}</button></div>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
async function lvUndo() {
  const L = lv(), g = lvGame(); if (!g) return;
  const all = (L.rallies[g.id] || []).filter(r => r.set_no === L.set && r.kind), l = all.filter(r => r._pending || lvMine.has(String(r.id))), r = l[l.length - 1];
  if (!r) { if (all.length) toast("다른 기기에서 넣은 기록은 여기서 지울 수 없어요"); return; }
  if (!await confirmDel(`마지막 기록을 지울까요?\n${lvLabel(r).replace(/<[^>]+>/g, "")}`, "네, 지울게요", true)) return;
  if (!(L.rallies[g.id] || []).includes(r)) return; // 그새 지워짐 (두 번 눌림)
  const qi = lvQ.list.findIndex(x => !x.del && x.id === r.id);
  if (qi >= 0) { if (qi === 0 && lvQ.busy) { toast("저장 중이에요. 잠깐 뒤에 다시 눌러 주세요"); return; } lvQ.list.splice(qi, 1); lvQSave(); } // 아직 안 올라간 것
  else { lvQ.list.push({ del: r.id, game_id: g.id }); lvQSave(); } // 서버에 있는 것: 화면에서 먼저 빼고 지우기는 대기열로
  L.rallies[g.id] = L.rallies[g.id].filter(x => x !== r); state.dirty = false; render(); lvFlush();
}
// 로테별 득실의 R1~R6을 누르면 그 로테에서 어떻게 서 있는지 (전력분석 ctRotView 와 같은 그림). 지금 고른 세트 라인업 기준
const lvRotLu = (g, side) => { const lu = lvLu(g, side, lv().set); return lu && (lu.slots || []).filter(x => x !== "" && x != null).length === 6 ? lu : null; };
const lvRotBtn = (g, side, r) => lvRotLu(g, side) ? `<button type="button" class="btn link small rv-r" data-act="lvrotview" data-side="${side}" data-r="${r}" aria-label="R${r} 서 있는 자리 보기">R${r}</button>` : `<b>R${r}</b>`;
function lvRotView(side, r) {
  const g = lvGame(), lu = g && lvRotLu(g, side); if (!lu) return;
  const k = ((r - (lu.rot || 1)) % 6 + 6) % 6, lib = lvLib(g, side, lv().set), snu = lvSnu(g, side), back = z => z === 1 || z === 5 || z === 6;
  const who = v => { if (v == null || v === "") return { no: "", nm: "?" }; if (snu) { const p = playerOf(v); return p ? { no: p.number != null ? String(p.number) : "", nm: p.name } : { no: "", nm: "?" }; } return { no: String(v), nm: "" }; };
  const cell = z => { const v = lu.slots[((z - 1) + k) % 6], w = who(v), ps = lvPosOf(g, side, v) || "", li = ps === "MB" && back(z) && lib != null ? who(lib) : null;
    return `<div class="rv-c ${ps === "S" ? "rv-s" : ""}"><span class="rv-z">${z}${z === 1 ? " 서브" : ""}</span><b class="rv-p">${esc(ps || "—")}</b><span class="rv-n">${w.no ? (lvTagPos(w.no) ? esc(w.no) : "#" + esc(w.no)) + " " : ""}${esc(w.nm)}</span>${li ? `<span class="rv-l">받을 때 리베로${li.nm || li.no ? ` ${li.no ? (lvTagPos(li.no) ? esc(li.no) : "#" + esc(li.no)) + " " : ""}${esc(li.nm)}` : ""}</span>` : ""}</div>`; };
  const el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${esc(lvTN(g, side))} 로테 R${r}</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <div class="sc-row">${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="chip sc-chip ${n === r ? "on" : ""}" data-act="lvrotview" data-side="${side}" data-r="${n}">R${n}</button>`).join("")}</div>
    <div class="rv-court"><span class="ct-netl">네트</span>${[4, 3, 2, 5, 6, 1].map(cell).join("")}</div>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
// 교류전 세트 점수 (15 · 21 · 25 · 직접): sets[n].to
function lvPtsForm() {
  const L = lv(), g = lvGame(), cur = lvTarget(g, L.set), el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${L.set}세트 점수</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <form class="f" id="lvPtsForm"><div class="sc-row">${[15, 21, 25].map(n => `<button type="button" class="chip sc-chip lv-ptc ${n === cur ? "on" : ""}" data-act="lvptsv" data-v="${n}">${n}점</button>`).join("")}</div>
      <div class="fields"><label class="fl">점수<input id="lvr-pts" type="number" inputmode="numeric" min="1" max="99" value="${cur}"></label></div>
      <div class="row"><button class="btn primary" type="submit">저장</button></div></form>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
async function lvPtsSave() {
  const L = lv(), g = lvGame(), p = Math.round(Number((document.getElementById("lvr-pts") || {}).value)); if (!(p >= 1 && p <= 99)) { toast("점수를 1~99로 넣어 주세요"); return; }
  const sets = { ...(g.sets || {}) }, st = { ...(sets[L.set] || {}) }; if (p === 21) delete st.to; else st.to = p; sets[L.set] = st;
  try { ok(await sb.from("live_games").update({ sets }).eq("id", g.id)); } catch (e) { toast(failMsg(e)); return; }
  g.sets = sets; closeSheet(); toast("저장했어요"); state.dirty = false; render();
}
// 대회 · 교류전 페이지 안 목록
function lvSection(x) {
  const L = lv(), key = x.kind + ":" + x.id, gs = L.games[key];
  if (gs === undefined) { lvLoadGames(x); return `<section class="panel sec"><div class="sec-head"><h3>실시간 기록</h3></div>${loaderHtml(true)}</section>`; }
  // 교류전은 경기 이름 없이 순서대로 1경기 · 2경기
  const list = (gs || []).map((g, i) => `<button type="button" class="box lv-g" data-act="lvopen" data-id="${esc(g.id)}"><span class="bn"><b>${esc(g.label || `${i + 1}경기`)}</b> ${g.team ? `${esc(g.team)} ` : ""}vs ${esc(g.opponent)}</span><span class="go">›</span></button>`).join("");
  return `<section class="panel sec"><div class="sec-head"><h3>실시간 기록</h3>${lvCan() ? `<button class="btn add" type="button" data-act="lvnew" data-k="${esc(key)}">+ 경기</button>` : ""}</div>${list ? `<div class="boxes">${list}</div>` : emptyLine("아직 기록한 경기가 없어요.")}</section>`;
}
// 경기 날짜: 저장한 날(live_games.date) → 고른 일정의 날(교류전 날 · 대회 기간이면 오늘, 아니면 첫날) → 만든 날
function lvRefDate(kind, id) {
  if (kind === "friendly") { for (const [d, fs] of Object.entries(state.friendlies || {})) if ((fs || []).some(f => String(f.id) === String(id))) return d; return ""; }
  if (kind === "event") { const e = normEvents(events()).find(x => String(x.id) === String(id)); if (!e) return ""; const t = iso(today()); return evOn(e, t) ? t : e.dates ? evNext(e, t) : e.start; }
  return "";
}
const lvDate = g => (g && (g.date || lvRefDate(g.ref_kind, g.ref_id) || (g.created_at ? iso(new Date(g.created_at)) : ""))) || "";
function lvForm(key, gid) {
  // 전력분석 실시간 탭의 + 경기(key "pick"): 일정(대회 · 교류전)에서 고르거나 직접 입력(대회 / 교류전)
  if (key === "pick") {
    const items = scSchedItems(), t = iso(today()), mk = scMk(), def = items.find(x => x.k === mk && x.s <= t && t <= x.e) || items.find(x => x.s <= t && t <= x.e);
    key = def ? def.ref : `scout:${mk}`;
    const pick = `<label class="fl wide">일정에서 고르기<select id="lv-ref">${[["scout:match", "직접 입력 · 대회"], ["scout:friendly", "직접 입력 · 교류전"]].map(([v, l]) => `<option value="${v}" ${key === v ? "selected" : ""}>${l}</option>`).join("")}${items.map(x => `<option value="${esc(x.ref)}" data-o="${esc(x.opp)}" data-d="${x.d}" data-s="${x.s}" data-e="${x.e}" ${key === x.ref ? "selected" : ""}>${esc(x.lab)}</option>`).join("")}</select></label>`;
    lvForm(key); const f = document.getElementById("lvForm"); if (!f) return;
    f.querySelector(".fields").insertAdjacentHTML("afterbegin", pick);
    const sel = document.getElementById("lv-ref"), sync = () => { const o = sel.selectedOptions[0], v = sel.value, fr = v.startsWith("friendly:") || v === "scout:friendly";
      f.dataset.k = v; const lb = document.getElementById("lv-label"); if (lb) lb.closest("label").hidden = fr; if (o && o.dataset.o) document.getElementById("lv-opp").value = o.dataset.o;
      const dt = document.getElementById("lv-date"); if (dt) { if (o && o.dataset.d) { dt.value = o.dataset.d; dt.min = o.dataset.s; dt.max = o.dataset.e; } else { dt.removeAttribute("min"); dt.removeAttribute("max"); } dt.dispatchEvent(new Event("change", { bubbles: true })); } };
    if (!document.getElementById("lv-label")) f.querySelector(".fields").insertAdjacentHTML("beforeend", `<label class="fl">경기<input id="lv-label" maxlength="40" placeholder="예선 1경기 · 8강"></label>`);
    sel.addEventListener("change", sync); sync(); return;
  }
  const [kind, id] = key.split(":"), g = gid ? lvGame() : null;
  const fr = kind === "friendly" ? ((state.friendlies && Object.values(state.friendlies).flat().find(f => String(f.id) === id)) || {}) : {};
  const el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${g ? "경기 수정" : "경기 추가"}</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <form class="f" id="lvForm" data-k="${esc(key)}" data-id="${esc(gid || "")}"><div class="fields">
      ${kind === "friendly" ? "" : `<label class="fl">경기<input id="lv-label" maxlength="40" value="${esc(g ? g.label || "" : "")}" placeholder="예선 1경기 · 8강"></label>`}
      <label class="fl">분석 팀<input id="lv-team" maxlength="60" value="${esc(g ? g.team || "" : "")}" placeholder="서울대배구부"></label>
      <label class="fl">상대 팀<input id="lv-opp" required maxlength="60" value="${esc(g ? g.opponent : fr.opponent || "")}"></label>
      <label class="fl">날짜<input type="date" id="lv-date" value="${esc(g ? lvDate(g) : lvRefDate(kind, id) || iso(today()))}"></label>
    </div><div class="row"><button class="btn primary" type="submit">${g ? "저장" : "시작"}</button></div></form>`;
  if (g) addDelZone(`data-act="lvdel" data-id="${esc(g.id)}"`, "경기 삭제");
  el.hidden = false; document.body.classList.add("noscroll");
}
async function lvSubmit(f) {
  const L = lv(), v = id => (document.getElementById(id) || {}).value || "";
  if (f.id === "lvForm") {
    const [kind, id] = f.dataset.k.split(":"), tm = teamNorm(v("lv-team")), team = !tm || tm === SNU_NAME ? null : tm;
    if (f.dataset.id) { const g = lvGame();
      if (g && !!g.team !== !!team && (L.rallies[g.id] || []).some(r => r.kind)) { toast("기록이 있어서 서울대배구부 ↔ 다른 팀은 바꿀 수 없어요"); return; }
      ok(await sb.from("live_games").update({ label: v("lv-label").trim() || null, team, opponent: teamNorm(v("lv-opp")), date: v("lv-date") || null }).eq("id", f.dataset.id)); }
    else {
      const r = await sb.from("live_games").insert({ ref_kind: kind, ref_id: id, label: v("lv-label").trim() || null, team, opponent: teamNorm(v("lv-opp")), date: v("lv-date") || null, mode: "lite" /* 실시간 기록은 Lite 만 (전체 · 영상 분석 방식은 2026-11-01 뺌) */, sets: { 1: { rot: 1, orot: 1 } } }).select().maybeSingle(); ok(r);
      if (r.data) { L.open = r.data.id; L.set = 1; L.side = "us"; L.pick = null; L.rallies[r.data.id] = []; pushInner(); if (state.view === "scout") sc().live = true; }
    }
    closeSheet();
    if (kind === "scout" || state.view === "scout") { await lvLoadAll(); return; }
    const x = cupItems().find(y => y.kind === kind && String(y.id) === id); if (x) await lvLoadGames(x); if (L.games["scout:all"]) lvLoadAll(); return;
  }
  if (f.id === "lvLineupForm") return lvLineupSave();
  if (f.id === "lvPtsForm") return lvPtsSave();
}
const lvPct = (a, b) => b ? Math.round(100 * a / b) + "%" : "—";
const lvGrade = r => r.res === "ok" ? 2 : r.res === "err" ? 0 : Number(r.res) || 0;
const lvAvg = l => l.length ? (l.reduce((a, r) => a + lvGrade(r), 0) / l.length).toFixed(2) : "—";
// 팀 하나 선수별 표 (서브 · 리시브 · 공격 · 블로킹 · 디그)
function lvTeam(rs, side, g) {
  const snu = lvSnu(g, side), l = rs.filter(r => r.side === side), key = r => snu ? r.player_id || "" : lvIdOf(r);
  const ks = [...new Set(l.map(key))].sort((a, b) => (snu ? ((playerOf(a) || {}).number ?? 999) - ((playerOf(b) || {}).number ?? 999) : a === "" ? 1 : b === "" ? -1 : lvIdSort(a, b)));
  if (!ks.length) return emptyLine("기록이 없어요.");
  const nm = k => snu ? (playerOf(k) ? `${pNo(playerOf(k))}${esc(playerOf(k).name)}${lvPosOf(g, side, k) ? ` <small>${esc(lvPosOf(g, side, k))}</small>` : ""}` : "선수 없음") : k === "" ? "번호 없음" : esc(lvShowId(k)) + (lvPosOf(g, side, k) && !lvTagPos(k) ? ` <small>${esc(lvPosOf(g, side, k))}</small>` : "");
  const d = v => v || "—", hasCov = l.some(r => r.kind === "cov"); // 커버한 사람은 이제 안 넣음 (예전 기록이 있을 때만 칸)
  const row = k => { const m = l.filter(r => key(r) === k), c = (kd, rr) => m.filter(r => r.kind === kd && (!rr || r.res === rr)).length;
    const at = c("atk"), ak = c("atk", "kill"), ae = c("atk", "err") + c("atk", "blk"), rc = m.filter(r => r.kind === "rcv"), st = m.filter(r => r.kind === "set" && r.res !== "err"), dgl = m.filter(r => r.kind === "dig"), ct = m.filter(r => r.kind === "cat"), fl = c("err");
    return `<tr><td><b>${nm(k)}</b></td><td class="num">${c("srv") ? `${c("srv", "ace")}/${c("srv", "err")}` : "—"}</td><td class="num">${rc.length ? `${lvAvg(rc)} <small>${rc.length}</small>` : "—"}</td>
      <td class="num">${c("set") ? `${st.length ? lvAvg(st) : "—"} <small>${c("set")}${c("set", "err") ? ` · 범실 ${c("set", "err")}` : ""}</small>` : "—"}</td>
      <td class="num">${at ? `${ak}/${at}` : "—"}</td><td class="num">${d(c("atk", "err"))}</td><td class="num">${d(c("atk", "blk"))}</td><td class="num"><b>${at ? lvEff(ak, ae, at) : "—"}</b></td>
      <td class="num">${c("blk") ? `${c("blk", "pt")}/${c("blk", "touch")}` : "—"}</td><td class="num">${dgl.length ? `${dgl.filter(r => lvGrade(r) > 0).length}/${dgl.length}` : "—"}</td><td class="num">${ct.length ? `${lvAvg(ct)} <small>${ct.length}</small>` : "—"}</td>${hasCov ? `<td class="num">${d(c("cov"))}</td>` : ""}<td class="num">${d(fl)}</td><td class="num"><b>${d(ak + c("blk", "pt") + c("srv", "ace"))}</b></td></tr>`; };
  return `<div class="tw"><table class="lv-t"><thead><tr><th>선수</th><th>서브 <small>에이스/범실</small></th><th>리시브 <small>평균</small></th><th>세트 <small>평균</small></th><th>공격 <small>득점/시도</small></th><th>범실</th><th>막힘</th><th>효율</th><th>블로킹 <small>득점/원터치</small></th><th>디그 <small>성공/시도</small></th><th>캐치 <small>평균</small></th>${hasCov ? "<th>커버</th>" : ""}<th>파울</th><th>득점</th></tr></thead><tbody>${ks.map(row).join("")}</tbody></table></div>`;
}
// 공격 종류(토스 분배) · 득점 자리 (두 팀)
function lvAtk(rs, g) {
  const team = side => { const a = rs.filter(r => r.side === side && r.kind === "atk"); if (!a.length) return "";
    const tot = a.length, rows = [...LV_ATYPE.map(x => x[0]), "w4", "o2", "q3"].map(k => [k, LV_AT[k]]).map(([k, l]) => { const l2 = a.filter(r => r.atype === k); if (!l2.length) return ""; const kk = l2.filter(r => r.res === "kill").length, e = l2.filter(r => r.res === "err" || r.res === "blk").length;
      return `<tr><td><b>${l}</b></td><td class="num">${l2.length} <small>${lvPct(l2.length, tot)}</small></td><td class="num">${kk}</td><td class="num">${e}</td><td class="num"><b>${lvEff(kk, e, l2.length)}</b></td></tr>`; }).join("");
    const kills = a.filter(r => r.res === "kill" && r.x != null), zc = {}; for (const r of kills) { const z = lvOut(r) ? "코트 밖" : r.zone ? r.zone + "구역" : null; if (z) zc[z] = (zc[z] || 0) + 1; }
    const ft = a.filter(r => r.shot === "tip"), ftk = ft.filter(r => r.res === "kill").length;
    return `<div class="col"><h4>${esc(lvTN(g, side))} 공격</h4>${rows ? `<div class="tw"><table class="lv-t"><thead><tr><th>종류</th><th>시도 <small>분배</small></th><th>득점</th><th>범실·막힘</th><th>효율</th></tr></thead><tbody>${rows}</tbody></table></div>` : ""}
      ${kills.length ? `<p class="small muted">득점 자리 · ${esc(lvTN(g, lvOther(side)))} 코트${kills.some(r => r.shot === "tip") ? ` · ○ 팁` : ""}</p><div class="lv-cwrap sm">${lvCourt(kills.map(r => ({ x: r.x, y: r.y, c: "g" + (LV_ATG[r.atype] || "E") + (r.shot === "tip" ? " tip" : "") })), false, true)}</div>
        <p class="small">${Object.entries(zc).sort((a, b) => b[1] - a[1]).map(([z, n]) => `${z} ${n}`).join(" · ")}</p>` : ""}${ft.length ? `<p class="small">팁 ${ft.length} · 득점 ${ftk}</p>` : ""}${a.some(r => r.miss === "set") ? `<p class="small">범실 중 토스 미스 ${a.filter(r => r.miss === "set").length}</p>` : ""}</div>`; };
  const u = team("us"), o = team("opp");
  return u || o ? `<div class="cols lv-two">${u}${o}</div><p class="small muted lv-leg">${LV_GRP.map(([k, l]) => `<i class="lv-dot-k g${k}"></i>${l}`).join(" ")}</p>` : "";
}
// 세트: 메이킹(세터, 앞 패스 2 이상) · 이단 · 사람별 — 세트 점수와 바로 다음 공격 결과
function lvSets(rs, g) {
  const link = new Map(); let pend = {};
  for (const r of rs) { if (r.kind === "set" && r.res !== "err") pend[r.side] = r; else if (r.kind === "atk" && pend[r.side]) { link.set(pend[r.side], r); pend[r.side] = null; } if (r.point) pend = {}; }
  const team = side => {
    const snu = lvSnu(g, side), who = r => snu ? r.player_id || "" : lvIdOf(r);
    const items = [...rs.filter(r => r.side === side && r.kind === "set").map(r => ({ who: who(r), two: !!r.two, q: r.res === "err" ? null : Number(r.res), err: r.res === "err", atk: link.get(r) })),
      ...rs.filter(r => r.side === side && r.kind === "atk" && (r.setter || r.set_q)).map(r => ({ who: r.setter || "", two: r.setter ? lvPosOf(g, side, r.setter) !== "S" : false, q: r.set_q || null, err: false, atk: r }))]; // 예전 기록
    if (!items.length) return "";
    const row = (lab, l) => { if (!l.length) return ""; const a = l.map(x => x.atk).filter(Boolean), kk = a.filter(r => r.res === "kill").length, e = a.filter(r => r.res === "err" || r.res === "blk").length, q = l.filter(x => x.q);
      return `<tr><td><b>${lab}</b></td><td class="num">${l.length}</td><td class="num">${q.length ? (q.reduce((x, y) => x + y.q, 0) / q.length).toFixed(2) : "—"}</td><td class="num">${l.filter(x => x.err).length || "—"}</td><td class="num">${a.length ? `${lvPct(kk, a.length)} <small>${kk}/${a.length}</small>` : "—"}</td><td class="num"><b>${a.length ? lvEff(kk, e, a.length) : "—"}</b></td></tr>`; };
    const whos = [...new Set(items.map(x => x.who).filter(Boolean))];
    const rows = [row("메이킹", items.filter(x => !x.two)), row("이단", items.filter(x => x.two)), ...whos.map(w => row(esc(lvShortName(g, side, w)) + (lvPosOf(g, side, w) && !lvTagPos(w) ? ` <small>${esc(lvPosOf(g, side, w))}</small>` : ""), items.filter(x => x.who === w)))].join("");
    return `<div class="col"><h4>${esc(lvTN(g, side))} 세트</h4><div class="tw"><table class="lv-t"><thead><tr><th>세트</th><th>수</th><th>점수</th><th>범실</th><th>공격 득점%</th><th>효율</th></tr></thead><tbody>${rows}</tbody></table></div></div>`; };
  const u = team("us"), o = team("opp");
  return u || o ? `<div class="cols lv-two">${u}${o}</div>` : "";
}
// 점수 상황별 (리드 · 동점 · 추격) — 우리 기준
function lvSit(rs, g) {
  const rows = [["lead", "리드"], ["tie", "동점"], ["trail", "추격"]].map(([k, l]) => { const l2 = rs.filter(r => r._sit === k), pts = l2.filter(r => r.point), so = pts.filter(r => r.serve === "opp"), br = pts.filter(r => r.serve === "us");
    const a = l2.filter(r => r.side === "us" && r.kind === "atk"), kk = a.filter(r => r.res === "kill").length, e = a.filter(r => r.res === "err" || r.res === "blk").length;
    return pts.length ? `<tr><td><b>${l}</b></td><td class="num">${lvPct(so.filter(r => r.point === "us").length, so.length)} <small>${so.filter(r => r.point === "us").length}/${so.length}</small></td><td class="num">${lvPct(br.filter(r => r.point === "us").length, br.length)} <small>${br.filter(r => r.point === "us").length}/${br.length}</small></td><td class="num">${lvEff(kk, e, a.length)}</td></tr>` : ""; }).join("");
  return rows ? `<h4>점수 상황별 (${esc(lvTA(g))})</h4><div class="tw"><table class="lv-t"><thead><tr><th>상황</th><th>사이드아웃</th><th>브레이크</th><th>공격 효율</th></tr></thead><tbody>${rows}</tbody></table></div>` : "";
}
// 결과: 이번 세트 / 경기 전체
// 감독용 요약 (맨 위). 경기 중 감독이 먼저 보는 순서(점수 → 사이드아웃 · 브레이크 → 공격 → 범실 → 로테 · 사람)대로
// 1) 두 팀 비교표: 사이드아웃 · 브레이크 · 공격 효율(.300 꼴) · 서브 · 리시브 · 블로킹 · 범실 — 나은 쪽 굵게
// 2) 벤치 메모: 지금 로테 사이드아웃, 서브 노릴 사람(상대 리시브 최저), 상대 주 공격수 · 주 공격, 우리 범실 많은 것
// 3) 사람: 공격수 · 리시브(낮은 순) · 지금 로테 · 상대 공격 분배
const lvEff = (k, e, n) => { if (!n) return "—"; const v = (k - e) / n; return (v < 0 ? "-" : "") + Math.abs(v).toFixed(3).replace(/^0/, ""); };
function lvCoach(rs, g, cur) {
  const pts = rs.filter(r => r.point), T = sd => esc(lvTN(g, sd));
  const won = (l, sd) => l.filter(r => r.point === sd).length;
  const team = sd => { const m = rs.filter(r => r.side === sd), c = (kd, rr) => m.filter(r => r.kind === kd && (!rr || r.res === rr)).length;
    const so = pts.filter(r => r.serve !== sd), br = pts.filter(r => r.serve === sd), at = c("atk"), ak = c("atk", "kill"), ae = c("atk", "err") + c("atk", "blk"), rc = m.filter(r => r.kind === "rcv");
    const err = { 서브: c("srv", "err"), 공격: c("atk", "err"), 막힘: c("atk", "blk"), 세트: c("set", "err"), 블로킹: c("blk", "err") + c("blk", "out"), "3단 처리": c("ovr", "err"), 파울: c("err") };
    return { so: [won(so, sd), so.length], br: [won(br, sd), br.length], at, ak, ae, ef: at ? (ak - ae) / at : null, ace: c("srv", "ace"), se: c("srv", "err"), sv: c("srv"),
      rcN: rc.length, rcAvg: rc.length ? rc.reduce((a, r) => a + lvGrade(r), 0) / rc.length : null, rc0: rc.filter(r => r.res === "0").length, bk: c("blk", "pt"), err, errT: Object.values(err).reduce((a, b) => a + b, 0) - err.막힘 };
  };
  const U = team("us"), O = team("opp"), pc = ([a, b]) => b ? Math.round(100 * a / b) : null;
  // [이름, 작은 설명, 우리 [값, 아래 줄], 상대 [값, 아래 줄], 비교값(우리, 상대), 클수록 좋음 1 · 작을수록 -1]
  const fr = ([a, b]) => b ? `${pc([a, b])}% <small>${a}/${b}</small>` : "—";
  const pv = x => x[1] ? [pc(x) + "%", `${x[0]}/${x[1]}`] : ["—", ""];
  const rows = [
    ["사이드아웃", "상대 서브 때", pv(U.so), pv(O.so), [pc(U.so), pc(O.so)], 1],
    ["브레이크", "우리 서브 때", pv(U.br), pv(O.br), [pc(U.br), pc(O.br)], 1],
    ["공격 효율", "(득점−범실)÷시도", U.at ? [lvEff(U.ak, U.ae, U.at), `${U.ak}/${U.at}`] : ["—", ""], O.at ? [lvEff(O.ak, O.ae, O.at), `${O.ak}/${O.at}`] : ["—", ""], [U.ef, O.ef], 1],
    ["서브", "에이스 · 범실", U.sv ? [`${U.ace} · ${U.se}`, `${U.sv}개`] : ["—", ""], O.sv ? [`${O.ace} · ${O.se}`, `${O.sv}개`] : ["—", ""], [U.sv ? U.ace - U.se : null, O.sv ? O.ace - O.se : null], 1],
    ["리시브", "0~3 평균", U.rcN ? [U.rcAvg.toFixed(2), `${U.rcN}개${U.rc0 ? ` · 실패 ${U.rc0}` : ""}`] : ["—", ""], O.rcN ? [O.rcAvg.toFixed(2), `${O.rcN}개${O.rc0 ? ` · 실패 ${O.rc0}` : ""}`] : ["—", ""], [U.rcAvg, O.rcAvg], 1],
    ["블로킹 득점", "", [String(U.bk), ""], [String(O.bk), ""], [U.bk, O.bk], 1],
    ["범실", "준 점수", [String(U.errT), ""], [String(O.errT), ""], [U.errT, O.errT], -1],
  ];
  const win = ([u, o], dir) => u == null || o == null || u === o ? "" : (u - o) * dir > 0 ? "us" : "opp";
  const cell = ([v, d], on) => `<td class="${on ? "win" : ""}"><b>${v}</b>${d ? `<small>${d}</small>` : ""}</td>`;
  const cmp = `<div class="tw"><table class="lv-cmp"><thead><tr><th></th><th class="us">${T("us")}</th><th class="opp">${T("opp")}</th></tr></thead><tbody>${rows.map(([l, sub, u, o, v, dir]) => { const w = win(v, dir);
    return `<tr><th>${l}${sub ? `<small>${sub}</small>` : ""}</th>${cell(u, w === "us")}${cell(o, w === "opp")}</tr>`; }).join("")}</tbody></table></div>`;
  // 사람별 묶음
  const by = (sd, kind) => { const snu = lvSnu(g, sd), m = new Map(); for (const r of rs) if (r.side === sd && r.kind === kind) { const k = snu ? r.player_id || "" : lvIdOf(r); if (!k) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return [...m.entries()]; };
  const nm = (sd, k) => lvSnu(g, sd) ? (p => p ? `${pNo(p)}${esc(p.name)}` : "?")(playerOf(k)) : esc(lvShowId(k));
  const effL = l => lvEff(l.filter(r => r.res === "kill").length, l.filter(r => r.res === "err" || r.res === "blk").length, l.length);
  const rotOf = (sd, R) => { const l = pts.filter(r => (sd === "us" ? r.rot : r._orot) === R), a = l.filter(r => r.serve !== sd), b = l.filter(r => r.serve === sd); return { a: [won(a, sd), a.length], b: [won(b, sd), b.length] }; };
  // 벤치 메모
  const memo = [], ro = rotOf("us", cur.rot);
  if (ro.a[1] >= 2) memo.push([pc(ro.a) < 50 ? "bad" : "", `우리 지금 로테 <b>R${cur.rot}</b> 사이드아웃 <b>${pc(ro.a)}%</b> <small>${ro.a[0]}/${ro.a[1]}</small>`]);
  const orc = by("opp", "rcv").filter(([, l]) => l.length >= 2).map(([k, l]) => [k, l, l.reduce((a, r) => a + lvGrade(r), 0) / l.length]).sort((a, b) => a[2] - b[2])[0];
  if (orc) memo.push(["", `서브 노릴 사람 <b>${T("opp")} ${nm("opp", orc[0])}</b> 리시브 ${orc[2].toFixed(2)} <small>${orc[1].length}개</small>`]);
  const oat = by("opp", "atk").sort((a, b) => b[1].length - a[1].length)[0], oa = rs.filter(r => r.side === "opp" && r.kind === "atk");
  if (oat && oat[1].length >= 2) { const tp = (() => { const c = {}; for (const r of oa) if (r.atype) c[r.atype] = (c[r.atype] || 0) + 1; const t = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return t ? ` · 주 공격 ${LV_AT[t[0]] || t[0]} ${Math.round(100 * t[1] / oa.length)}%` : ""; })();
    memo.push(["", `상대 주 공격수 <b>${nm("opp", oat[0])}</b> ${oat[1].length}번(${Math.round(100 * oat[1].length / oa.length)}%) · 효율 ${effL(oat[1])}${tp}`]); }
  const ue = Object.entries(U.err).sort((a, b) => b[1] - a[1])[0];
  if (ue && ue[1] >= 3) memo.push(["bad", `우리 범실 가장 많은 것 <b>${ue[0]} ${ue[1]}</b>`]);
  // 사람 칸
  const atkers = sd => by(sd, "atk").sort((a, b) => b[1].length - a[1].length).slice(0, 3).map(([k, l]) => `<div class="lv-cl"><b>${nm(sd, k)}</b><span>${l.filter(r => r.res === "kill").length}/${l.length} · ${effL(l)}</span></div>`).join("") || `<span class="small muted">—</span>`;
  const rcvs = sd => by(sd, "rcv").map(([k, l]) => [k, l, l.reduce((a, r) => a + lvGrade(r), 0) / l.length]).sort((a, b) => a[2] - b[2]).slice(0, 3).map(([k, l, v]) => `<div class="lv-cl"><b>${nm(sd, k)}</b><span>${v.toFixed(2)} <small>${l.length}개${l.filter(r => r.res === "0").length ? ` · 실패 ${l.filter(r => r.res === "0").length}` : ""}</small></span></div>`).join("") || `<span class="small muted">—</span>`;
  const rot = (sd, R) => { const x = rotOf(sd, R); return `<div class="lv-cl"><b>${T(sd)} R${R}</b><span>사이드아웃 ${fr(x.a)} · 브레이크 ${fr(x.b)}</span></div>`; };
  const dist = (() => { const c = {}; for (const r of oa) if (r.atype) c[r.atype] = (c[r.atype] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${LV_AT[k] || k} ${lvPct(v, oa.length)}`).join(" · "); })();
  const zones = (() => { const c = {}; for (const r of oa) if (r.res === "kill" && (r.zone || lvOut(r))) { const z = r.zone ? r.zone + "구역" : "코트 밖"; c[z] = (c[z] || 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([z, v]) => `${z} ${v}`).join(" · "); })();
  return `${cmp}
    ${memo.length ? `<div class="panel lv-memo"><h4>벤치 메모</h4><ul>${memo.map(([c, t]) => `<li class="${c}">${t}</li>`).join("")}</ul></div>` : ""}
    <div class="lv-coach">
      <div class="panel"><h4>공격 <small>득점/시도 · 효율</small></h4><div class="cols lv-two"><div class="col"><p class="sc-k">${T("us")}</p>${atkers("us")}</div><div class="col"><p class="sc-k">${T("opp")}</p>${atkers("opp")}</div></div></div>
      <div class="panel"><h4>리시브 <small>낮은 순 · 0~3</small></h4><div class="cols lv-two"><div class="col"><p class="sc-k">${T("us")}</p>${rcvs("us")}</div><div class="col"><p class="sc-k">${T("opp")}</p>${rcvs("opp")}</div></div></div>
      <div class="panel"><h4>지금 로테</h4>${rot("us", cur.rot)}${rot("opp", cur.orot)}</div>
      ${dist || zones ? `<div class="panel"><h4>${T("opp")} 공격</h4>${dist ? `<p class="small">${dist}</p>` : ""}${zones ? `<p class="small">득점 자리 ${zones}</p>` : ""}</div>` : ""}
    </div>`;
}
function lvStats(rs, g) {
  const pts = rs.filter(r => r.point);
  const src = winner => { const l = pts.filter(r => r.point === winner), m = {};
    for (const r of l) { const x = LV_RES[r.kind + ":" + r.res], nm = (r.side === winner ? `${x.kname} ${x.name}` : `상대 ${x.kname} ${x.name}`).trim(); m[nm] = (m[nm] || 0) + 1; }
    const tot = l.length; return `<div class="lv-bars">${Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="lv-bar ${winner}"><span>${esc(k)}</span><i style="--w:${tot ? Math.round(100 * v / tot) : 0}%"></i><b class="num">${v}</b></div>`).join("") || `<span class="small muted">—</span>`}</div>`; };
  const orot = [1, 2, 3, 4, 5, 6].map(nr => { const l = pts.filter(r => r._orot === nr), a = l.filter(r => r.serve === "us"), b = l.filter(r => r.serve === "opp"), w = l.filter(r => r.point === "opp").length, dd = w * 2 - l.length;
    return `<tr><td>${lvRotBtn(g, "opp", nr)}</td><td class="num">${a.length ? `${lvPct(a.filter(r => r.point === "opp").length, a.length)} <small>${a.filter(r => r.point === "opp").length}/${a.length}</small>` : "—"}</td><td class="num">${b.length ? `${lvPct(b.filter(r => r.point === "opp").length, b.length)} <small>${b.filter(r => r.point === "opp").length}/${b.length}</small>` : "—"}</td><td class="num ${dd > 0 ? "good" : dd < 0 ? "crit" : ""}">${l.length ? (dd > 0 ? "+" : "") + dd : "—"}</td></tr>`; }).join("");
  const rot = [1, 2, 3, 4, 5, 6].map(nr => { const l = pts.filter(r => r.rot === nr), a = l.filter(r => r.serve === "opp"), b = l.filter(r => r.serve === "us"), dd = l.filter(r => r.point === "us").length * 2 - l.length;
    return `<tr><td>${lvRotBtn(g, "us", nr)}</td><td class="num">${a.length ? `${lvPct(a.filter(r => r.point === "us").length, a.length)} <small>${a.filter(r => r.point === "us").length}/${a.length}</small>` : "—"}</td><td class="num">${b.length ? `${lvPct(b.filter(r => r.point === "us").length, b.length)} <small>${b.filter(r => r.point === "us").length}/${b.length}</small>` : "—"}</td><td class="num ${dd > 0 ? "good" : dd < 0 ? "crit" : ""}">${l.length ? (dd > 0 ? "+" : "") + dd : "—"}</td></tr>`; }).join("");
  return `
    <div class="cols lv-two"><div class="col"><h4>${esc(lvTA(g))} 득점 ${pts.filter(r => r.point === "us").length}</h4>${src("us")}</div><div class="col"><h4>${esc(g.opponent)} 득점 ${pts.filter(r => r.point === "opp").length}</h4>${src("opp")}</div></div>
    <h4>${esc(lvTA(g))}</h4>${lvTeam(rs, "us", g)}<h4>${esc(g.opponent)}</h4>${lvTeam(rs, "opp", g)}
    ${lvAtk(rs, g)}
    ${lvSets(rs, g)}
    ${lvSit(rs, g)}
    <h4>로테별 (${esc(lvTA(g))})</h4><div class="tw"><table class="lv-t"><thead><tr><th>로테</th><th>사이드아웃</th><th>브레이크</th><th>득실</th></tr></thead><tbody>${rot}</tbody></table></div>
    ${Object.values(g.sets || {}).some(x => x.orot || (x.lu || {}).opp) ? `<h4>로테별 (${esc(lvTB(g))})</h4><div class="tw"><table class="lv-t"><thead><tr><th>로테</th><th>사이드아웃</th><th>브레이크</th><th>득실</th></tr></thead><tbody>${orot}</tbody></table></div>` : ""}`;
}
function lvPage(x) {
  const L = lv(), g = lvGame();
  if (!g) { L.open = null; return ""; }
  lvSub(g.id);
  if (!L.rallies[g.id]) { lvLoadRallies(g.id); return loaderHtml(); }
  const rs = L.rallies[g.id], free = lvFree(g), lastSet = Math.max(1, ...rs.map(r => r.set_no), ...Object.keys(g.sets || {}).map(Number).filter(n => n >= 1 && n <= 30));
  const sets = Array.from({ length: Math.max(5, lastSet + 1, L.set) }, (_, i) => ({ n: i + 1, s: lvState(g, rs, i + 1) })), cur = sets[L.set - 1].s, end = lvEnd(cur, L.set, g);
  const won = sets.filter(({ n, s }) => lvEnd(s, n, g) === "us").length, lost = sets.filter(({ n, s }) => lvEnd(s, n, g) === "opp").length;
  // 3판 2선승: 한 팀이 2세트를 먼저 이기면 다음 세트 칩은 안 나옴
  const decided = !free && (won >= 2 || lost >= 2);
  const shown = free ? Math.max(lastSet, L.set) : Math.min(Math.max(SET_MAX, lastSet), lastSet + (lvEnd(sets[lastSet - 1].s, lastSet, g) && !decided ? 1 : 0));
  const chips = sets.filter(({ n }) => n <= shown).map(({ n, s }) => `<button type="button" class="chip sc-chip ${n === L.set ? "on" : ""}" data-act="lvset" data-v="${n}">${n}세트${s.list.length ? ` <span class="num">${s.us}:${s.op}</span>` : ""}</button>`).join("")
    + (free && lvCan() ? `<button type="button" class="chip sc-chip lv-addset" data-act="lvaddset" data-v="${shown + 1}" aria-label="세트 늘리기">+ 세트</button><button type="button" class="btn link small lv-pts" data-act="lvpts">${L.set}세트 ${lvTarget(g, L.set)}점</button>` : "");
  // 교류전: 그 세트 출전 명단 · 6인제 대회: 그 세트 라인업(코트 · 리베로 · 교체)이 있으면 그 사람들이 주전으로
  const cupK = (x.kind === "friendly" || x.kind === "event") && !g.team, lu = cupK ? cupState().lineups[x.kind + ":" + x.id] : null;
  if (cupK && !lu) cupLoadLineups(x.kind, x.id);
  const d6 = lu && lu[L.set], mem = d6 && (d6.members || []).length ? new Set(d6.members) : d6 && d6.lu ? new Set([...d6.lu.slots, ...(d6.lu.lib || []), ...(d6.lu.bench || [])]) : null;
  const me = lvCan(), en = entryOf(x.kind, x.id), st = mem || startersOf(x.kind, x.id), kb = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const ps = sortedPlayers().filter(p => !p.military && (st.size ? st.has(p.id) || en.has(p.id) : en.size ? en.has(p.id) : true)).sort((a, b) => (st.has(b.id) - st.has(a.id)) || (a.number ?? 999) - (b.number ?? 999));
  // 기록이 하나 늘 때마다(다른 기기 것도) 고른 선수 · 공격 종류를 비움
  const lastR = cur.list[cur.list.length - 1], pkey = `${g.id}:${L.set}:${cur.list.length}:${lastR ? lastR.id : ""}`;
  if (L.phKey !== pkey) { L.phKey = pkey; L.atype = null; L.shot = null; L.atMore = false; L.atkOpen = false; L.pick = null; }
  const side = L.side;
  const nos = lvSnu(g, side) ? null : lvNos(g, side), on6 = lvCourtOn(g, side, cur, L.set), now = on6 && on6.vals;
  const nb = (v, z) => { const on = String(L.pick) === String(v), pos = nos ? lvPosOf(g, side, v) : "", lb = z && on6 && on6.libZ.includes(z) ? " lib" : "";
    if (!nos) { const p = playerOf(v); return `<button type="button" class="lv-n us ${on ? "on" : ""}${lb}" data-act="lvpick" data-v="${esc(v)}">${z ? `<i>${z}</i>` : ""}<b>${esc(p && p.number != null ? p.number : "–")}</b><span>${esc(p ? p.name : "?")}${lb ? " · L" : ""}</span></button>`; }
    return `<button type="button" class="lv-n ${side} ${on ? "on" : ""}${lb}" data-act="lvpick" data-v="${esc(v)}">${z ? `<i>${z}</i>` : ""}<b>${esc(v)}</b>${pos && !lvTagPos(v) ? `<span>${esc(pos)}</span>` : ""}</button>`; };
  const rosBtn = me ? `${now ? `<button type="button" class="btn small" data-act="lvsub">교체</button>` : ""}<button type="button" class="btn small" data-act="lvros">라인업</button>` : "";
  // 자리 고정(이 기기 설정): 세트 시작 라인업 그대로(앞줄 4·3·2 / 뒷줄 5·6·1) 6칸 + 아래 리베로 한 칸, 로테가 돌아도 칸이 안 움직임. 교체는 그 칸에 반영
  const fixLu = now && lvFix() ? lvLu(g, side, L.set) : null, fixLib = fixLu ? lvLib(g, side, L.set) : null;
  const fixBtn = me && now ? `<button type="button" class="btn small ${fixLu ? "primary" : ""}" data-act="lvfix" aria-pressed="${!!fixLu}">자리 고정</button>` : "";
  const players = fixLu
    ? `<div class="lv-c6 fix">${LV_FIX.map(i => nb(fixLu.slots[i])).join("")}</div>${fixLib != null ? `<div class="lv-c6 fix lv-libr"><span></span>${nb(fixLib).replace('class="lv-n', 'class="lv-n lib')}<span></span></div>` : ""}<div class="lv-ns">${(nos ? nos.filter(n => !fixLu.slots.some(v => String(v) === String(n)) && String(n) !== String(fixLib)) : ps.filter(p => !fixLu.slots.includes(p.id) && p.id !== fixLib).map(p => p.id)).map(v => nb(v).replace('class="lv-n', 'class="lv-n sub')).join("")}${fixBtn}${rosBtn}</div>`
    : now
    ? `<div class="lv-c6">${[4, 3, 2, 5, 6, 1].map(z => nb(now[z - 1], z)).join("")}</div><div class="lv-ns">${(nos ? nos.filter(n => !now.some(v => String(v) === String(n))) : ps.filter(p => !now.includes(p.id)).map(p => p.id)).map(v => nb(v).replace('class="lv-n', 'class="lv-n sub')).join("")}${fixBtn}${rosBtn}</div>`
    : !nos
    ? ps.map(p => `<button type="button" class="lv-n us ${L.pick === p.id ? "on" : ""} ${st.has(p.id) ? "" : "sub"}" data-act="lvpick" data-v="${esc(p.id)}"><b>${esc(p.number ?? "–")}</b><span>${esc(p.name)}</span></button>`).join("")
    : nos.map(n => nb(n)).join("");
  const shRow = `<div class="lv-row"><span class="lv-rk">타법</span><div class="lv-rb lv-at">${lvShChips("lvshot", false)}</div></div>`;
  const atRow = `<div class="lv-row"><span class="lv-rk">종류</span><div class="lv-rb lv-at">${lvAtChips("lvatype", false)}</div></div>`;
  const atkOpen = L.atkOpen || L.atype || L.shot;
  const board = LV_BOARD_LITE.map(([k, l, rs2]) => `<div class="lv-row ${k === "atk" ? "gap" : ""}">${k === "atk" ? `<button type="button" class="lv-rk lv-rkb ${atkOpen ? "on" : ""}" data-act="lvatkopen">${l}<i>${atkOpen ? "▴" : "▾"}</i></button>` : `<span class="lv-rk">${l}</span>`}<div class="lv-rb ${rs2.length > 4 ? "c5" : ""}" style="grid-template-columns:repeat(${rs2.length <= 2 ? 2 : Math.max(4, rs2.length)},minmax(0,1fr))">${rs2.map(r => `<button type="button" class="btn lv-b ${r[3]}" data-act="lvcode" data-v="${k}:${r[0]}">${esc(r[1])}${kb ? `<kbd>${r[2]}</kbd>` : ""}</button>`).join("")}</div></div>${k === "atk" && atkOpen ? atRow + shRow : ""}`).join("");
  const pad = me && !end ? `<div class="panel lv-pad ${side}">
      <div class="seg fill lv-side">${[["us", esc(lvTA(g))], ["opp", esc(g.opponent)]].map(([v, l]) => `<button type="button" class="seg-tab ${side === v ? "on solid" : ""}" data-act="lvside" data-v="${v}">${l}${kb ? ` <kbd>Tab</kbd>` : ""}</button>`).join("")}</div>
      ${!cur.list.length ? (() => { const fs = ((g.sets || {})[L.set] || {}).serve; return `<div class="lv-first"><span class="lv-rk">첫 서브</span>${[["us", esc(lvTA(g))], ["opp", esc(g.opponent)]].map(([v, l]) => `<button type="button" class="btn small ${fs === v ? "primary" : ""}" data-act="lvfirst" data-v="${v}">${l}</button>`).join("")}${fs ? "" : `<span class="small muted">고르거나 바로 서브를 누르면 돼요</span>`}</div>`; })() : ""}
      ${now ? players : `<div class="lv-ns">${players}${rosBtn}</div>`}
      ${board}
      <div class="row between"><button type="button" class="btn small" data-act="lvundo" ${cur.list.length ? "" : "disabled"}>되돌리기${kb ? " <kbd>⌫</kbd>" : ""}</button><span class="row nowrap">${lvQ.list.length ? `<span class="chip warn">대기 ${lvQ.list.length}</span>` : ""}</span></div>
    </div>` : "";
  const endBox = end ? `<div class="panel lv-end"><b>${L.set}세트 ${esc(lvTN(g, end))} 승 · ${cur.us}:${cur.op}${decided ? ` — 경기 끝 ${won}:${lost}` : ""}</b>${me && (free || (L.set < SET_MAX && !decided)) ? `<button class="btn primary small" type="button" data-act="lvnext">${L.set + 1}세트 시작</button>` : ""}</div>` : "";
  const scope = L.scope === "all" ? rs.filter(r => r.kind) : cur.list;
  // Lite: 놓친 랠리는 점수판 팀 이름 옆 + 로 점수만 (컴퓨터 = 우리 · - 상대)
  const plus = sd => me && !end ? `<button type="button" class="lv-plus" data-act="lvpt" data-v="${sd}" aria-label="${esc(lvTN(g, sd))} 점수만 +1" title="점수만 +1${kb ? ` (${sd === "us" ? "=" : "-"})` : ""}">+</button>` : "";
  return `<section class="sec lv-page"><div class="row between"><button class="btn link small" type="button" data-act="lvback">‹ ${esc(x.name)}</button><span class="row nowrap"><button class="btn link small" type="button" data-act="lvxlsx">엑셀</button>${me ? `<button class="btn link small" type="button" data-act="lvedit">수정</button>` : ""}</span></div>
    <div class="jp-head"><h2 class="dyn">${g.label ? `${esc(g.label)} · ` : ""}${esc(lvTA(g))} vs ${esc(g.opponent)}</h2><span class="small muted">${lvDate(g) ? `${esc(shortDate(parseD(lvDate(g))))} · ` : ""}세트 ${won} : ${lost}</span></div>
    <div class="sc-row">${chips}</div>
    <div class="panel lv-score"><span class="lv-t1 ${cur.serve === "us" ? "srv" : ""}">${esc(lvTA(g))} <small>R${cur.rot}</small>${plus("us")}</span><b class="num">${cur.us} : ${cur.op}</b><span class="lv-t2 ${cur.serve === "opp" ? "srv" : ""}">${plus("opp")}<small>R${cur.orot}</small> ${esc(g.opponent)}</span>
      ${cur.run <= -3 ? `<span class="chip warn lv-run">${-cur.run}연속 실점</span>` : cur.run >= 3 ? `<span class="chip ok lv-run">${cur.run}연속 득점</span>` : ""}</div>
    ${endBox}${pad}
    ${cur.list.length ? `<section class="sec"><div class="row between"><h4>최근 기록</h4>${cur.list.length > 2 ? `<button type="button" class="btn link small" data-act="lvrecall">${L.recAll ? "접기" : `펼치기 (${cur.list.length})`}</button>` : ""}</div><ul class="watch sc-recent">${cur.list.map((r, i) => ({ r, sc: (() => { let u = 0, o = 0; for (const y of cur.list.slice(0, i + 1)) { if (y.point === "us") u++; else if (y.point === "opp") o++; } return `${u}:${o}`; })() })).slice(L.recAll ? 0 : -2).reverse().map(({ r, sc }) =>
      `<li class="${r._pending ? "ct-pend" : ""}"><span class="num small">${sc}</span><span class="small ct-l">${lvLabel(r)}<small class="ct-by">${esc(lvBy(g.id, r))}</small></span>${r.point ? `<span class="chip ${r.point === "us" ? "ok" : "warn"}">${esc(lvTN(g, r.point))}</span>` : ""}</li>`).join("")}</ul></section>` : ""}
    <section class="sec"><div class="seg fill">${[["set", `${L.set}세트`], ["all", "경기 전체"]].map(([k, l]) => `<button type="button" class="seg-tab ${L.scope === k ? "on solid" : ""}" data-act="lvscope" data-v="${k}">${l}</button>`).join("")}</div>
      ${scope.length ? lvCoach(scope, g, cur) + lvStats(scope, g) : emptyLine(me ? "팀 · 선수를 고르고 동작 버튼을 눌러요." : "아직 기록이 없어요.")}</section>
  </section>`;
}
// 점수만 올리기: 그 팀 점수 (선수 없음)
function lvPt(sd) { const L = lv(), back = L.side; L.side = sd; L.pick = null; lvSave("opt:pt"); L.side = back; state.dirty = false; render(); }
// 동작 버튼 · 단축키 → 창이 필요한 것은 창으로
const lvCode = c => c === "atk:kill" ? lvSpotSheet(c) : c === "atk:err" ? lvMissSheet() : c === "srv:in" ? lvSrvSheet() : c === "atk:over" ? lvOverSheet() : c === "atk:blk" ? lvBlkSheet() : lvSave(c);
async function liveClick(b, act) {
  const L = lv();
  if (act === "lvnew") return lvForm(b.dataset.k, null);
  if (act === "lvopen") { L.open = b.dataset.id; L.set = 1; L.pick = null; L.side = "us"; L.scope = "set"; pushInner();
    const g = lvGame(); state.dirty = false; render(); window.scrollTo(0, 0);
    if (g) lvLoadRallies(g.id).then(() => { const l = (L.rallies[g.id] || []).filter(r => r.kind); if (l.length) { L.set = Math.max(...l.map(r => r.set_no)); state.dirty = false; render(); } }); return; }
  if (act === "lvback") { if (history.state && history.state.inner) return history.back(); L.open = null; state.dirty = false; render(); window.scrollTo(0, 0); return; }
  if (act === "lvedit") { const g = lvGame(); return lvForm(`${g.ref_kind}:${g.ref_id}`, g.id); }
  if (act === "lvdel") { const g = lvGame(); if (!g) return;
    try { ok(await sb.from("live_games").delete().eq("id", g.id)); for (const k in L.games) if (L.games[k]) L.games[k] = L.games[k].filter(x => x.id !== g.id); L.open = null; closeSheet(); toast("지웠어요"); } catch (e) { toast(failMsg(e)); }
    state.dirty = false; return render(); }
  if (act === "lvset") { L.set = Number(b.dataset.v); L.pick = null; state.dirty = false; return render(); }
  if (act === "lvfix") { try { localStorage.setItem("snuvt-lvfix", lvFix() ? "0" : "1"); } catch (e) {} state.dirty = false; return render(); }
  if (act === "lvaddset") { L.set = Number(b.dataset.v); L.pick = null; state.dirty = false; return render(); }
  if (act === "lvpts") return lvPtsForm();
  if (act === "lvrotview") return lvRotView(b.dataset.side, Number(b.dataset.r));
  if (act === "lvptsv") { const x = document.getElementById("lvr-pts"); if (x) x.value = b.dataset.v; document.querySelectorAll(".lv-ptc").forEach(c => c.classList.toggle("on", c === b)); return; }
  if (act === "lvluprev") return lvLineupForm("prev");
  if (act === "lvnext") { L.set = L.set + 1; L.pick = null; state.dirty = false; return render(); } // 첫 서브는 그 세트 기록 화면에서 고름
  if (act === "lvfirst") return lvFirstServe(b.dataset.v);
  if (act === "lvside") { lvSideTo(b.dataset.v); state.dirty = false; return render(); }
  if (act === "lvpick") { const v = b.dataset.v; L.pick = String(L.pick) === String(v) ? null : v; L.atype = null; L.atMore = false; state.dirty = false; return render(); }
  if (act === "lvros") return lvLineupForm();
  if (act === "lvsub") { L.sub = { out: null, inn: null, fresh: true }; return lvSubSheet(); }
  if (act === "lvsubout") { L.sub.out = Number(b.dataset.v); L.sub.pos = null; return lvSubSheet(); }
  if (act === "lvsubin") { L.sub.inn = String(L.sub.inn) === String(b.dataset.v) ? null : b.dataset.v; L.sub.pos = null; const ne = document.getElementById("lvSubNew"); if (ne) ne.value = ""; L.sub.typed = ""; return lvSubSheet(); }
  if (act === "lvsubdel") { const g = lvGame(), side = L.side, v = b.dataset.v, roster = { us: [...lvRos(g, "us")], opp: [...lvRos(g, "opp")] };
    roster[side] = roster[side].filter(x => String(x.no) !== String(v));
    try { ok(await sb.from("live_games").update({ roster }).eq("id", g.id)); } catch (e) { toast(failMsg(e)); return; }
    g.roster = roster; if (String(L.sub.inn) === String(v)) L.sub.inn = null; toast(`${lvShowId(v)} 지웠어요`); return lvSubSheet(); }
  if (act === "lvsubok") return lvSubSave();
  if (act === "lvaddno") { const i = document.getElementById("lvAddNo"), n = Number(i && i.value); if (!i || i.value === "" || n < 0 || n > 99) return toast("번호를 넣어 주세요");
    const g = lvGame(), ps = document.getElementById("lvAddPos"); lvRosAdd(g, L.side, n, ps ? ps.value : ""); L.pick = String(n); L.atype = null; state.dirty = false; return render(); }
  if (act === "lvcode") return lvCode(b.dataset.v);
  if (act === "lvsrv") return lvSave("srv:" + b.dataset.v);
  if (act === "lvmiss") return b.dataset.v === "ovr" ? lvSave("ovr:err") : lvSave("atk:err", { miss: b.dataset.v });
  if (act === "lvatmore") { L.atMore = true; if (L.spot && !document.getElementById("sheet").hidden) return lvSpotSheet(L.spot.code); state.dirty = false; return render(); }
  if (act === "lvatkopen") { const o = !(L.atkOpen || L.atype || L.shot); L.atkOpen = o; if (!o) { L.atype = null; L.shot = null; } state.dirty = false; return render(); }
  if (act === "lvover") return lvSave("ovr:" + b.dataset.v);
  if (act === "lvblkd") return lvSave(b.dataset.v === "bcov" ? "atk:bcov" : "atk:blk");
  if (act === "lvshot" || act === "lvshot2") { L.shot = b.dataset.v === "spike" ? null : b.dataset.v; if (act === "lvshot2") return lvSpotSheet(L.spot.code); state.dirty = false; return render(); }
  if (act === "lvatype" || act === "lvatype2") { const v = b.dataset.v; L.atype = lvAtCur() === v && !lvAtList() ? null : v === (lvAtList() || [])[0] ? null : v; if (act === "lvatype2") return lvSpotSheet(L.spot.code); state.dirty = false; return render(); }
  if (act === "lvnospot") return lvSave(L.spot ? L.spot.code : "atk:kill");
  if (act === "lvundo") return lvUndo();
  if (act === "lvscope") { L.scope = b.dataset.v; state.dirty = false; return render(); }
  if (act === "lvxlsx") { const g = lvGame(); return g && lvXlsx(g); }
  if (act === "lvpt") return lvPt(b.dataset.v);
  if (act === "lvrecall") { L.recAll = !L.recAll; state.dirty = false; return render(); }
}
// 컴퓨터 단축키: 동작 글자 · 숫자 = 선수 번호(이어서 치면 두 자리) · Tab = 팀 · Backspace = 되돌리기
document.addEventListener("keydown", ev => {
  const L = state.live; if (!L || !L.open || !lvView() || !lvCan() || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const t = ev.target; if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
  const np = /^Numpad([0-9])$/.exec(ev.code || ""); // 숫자패드도 (Num Lock이 꺼져 있어도) 숫자로
  const sh = document.getElementById("sheet"), k = np ? np[1] : ev.code === "NumpadEnter" ? "enter" : ev.key.toLowerCase();
  if (sh && !sh.hidden) { // 득점 자리 창: 숫자 1~9 = 그 구역 가운데, 0 = 코스 모름
    if (L.spot && L.spot.blkd) { if (k === "1" || k === "2") { ev.preventDefault(); return lvSave(k === "1" ? "atk:blk" : "atk:bcov"); } return; }
    if (L.spot && L.spot.over) { if (/^[1-3]$/.test(k)) { ev.preventDefault(); return lvSave("ovr:" + k); } return; }
    if (L.spot && L.spot.srv) { if (/^[0-3]$/.test(k)) { ev.preventDefault(); const c = k === "0" ? "srv:in" : "srv:s" + k; return lvSave(c); } return; }
    if (L.spot && L.spot.miss) { if (k === "1" || k === "2") { ev.preventDefault(); return lvSave("atk:err", { miss: k === "1" ? "atk" : "set" }); } if (k === "3") { ev.preventDefault(); return lvSave("ovr:err"); } return; }
    if (L.spot && /^[0-9]$/.test(k)) { ev.preventDefault(); if (k === "0") return lvSave(L.spot.code); const z = Number(k), ri = LV_ZROWS.findIndex(r => r.includes(z)), ci = LV_ZROWS[ri].indexOf(z); return lvSave(L.spot.code, { x: ci * 33 + 17, y: ri * 33 + 17, zone: z }); }
    if (L.spot && LV_SHKEY[k]) { ev.preventDefault(); L.shot = LV_SHKEY[k] === "spike" ? null : LV_SHKEY[k]; return lvSpotSheet(L.spot.code); }
    const ai = LV_ATKEYS.indexOf(k), av = ai >= 0 ? lvAtVis().ks[ai] : null;
    if (L.spot && av) { ev.preventDefault(); L.atype = av === (lvAtList() || [])[0] ? null : av; return lvSpotSheet(L.spot.code); }
    return; }
  const g = lvGame(); if (!g || !L.rallies[g.id]) return;
  if (k === "tab") { ev.preventDefault(); lvSideTo(lvOther(L.side)); state.dirty = false; return render(); }
  if (k === "backspace") { ev.preventDefault(); return lvUndo(); }
  if (/^[0-9]$/.test(k)) { ev.preventDefault(); const z = Number(k); if (z < 1 || z > (lvFix() ? 7 : 6)) return; // 숫자 1~6 = 코트 그 자리 선수 (자리 고정이면 1~6 = 칸 순서, 7 = 리베로)
    const cur = lvState(g, L.rallies[g.id] || [], L.set), on = lvCourtOn(g, L.side, cur, L.set); if (!on) return;
    const fl = lvFix() ? lvLu(g, L.side, L.set) : null, v = fl ? (z === 7 ? lvLib(g, L.side, L.set) : fl.slots[LV_FIX[z - 1]]) : on.vals[z - 1]; if (v == null || v === "") return; L.pick = lvSnu(g, L.side) ? v : String(v); L.atype = null;
    state.dirty = false; return render(); }
  if (k === "=" || k === "-") { ev.preventDefault(); return lvPt(k === "=" ? "us" : "opp"); }
  const x = LV_KEYS_LITE[k]; if (x) { ev.preventDefault(); return lvCode(x.kind + ":" + x.res); }
});
/* ---------- 엑셀 (기존 영상 분석과 같은 형식): Logs · 두 팀 기록지 · Start Rotation · Rotation ---------- */
// 실시간 기록 → 예전 프로그램(VolleyballLogger) 동작 코드 · 세부
function lvCtAct(r) {
  const k = r.kind, v = r.res;
  if (k === "srv") return v === "ace" ? ["ace"] : v === "err" ? ["serr"] : v === "s3" ? ["s3"] : v === "s1" ? ["s1"] : ["s2"];
  if (k === "rcv") return v === "0" ? ["rerr"] : ["r" + v];
  if (k === "set") return v === "err" ? ["terr"] : ["t" + v];
  if (k === "atk") return v === "kill" ? [r.shot === "tip" ? "tip" : "kill"] : v === "err" ? ["aerr", null] : v === "blk" ? ["aerr", "Blocked"] : ["inplay"];
  if (k === "ovr") return v === "err" ? ["bret"] : ["fbr"]; // 3단 처리 미스 = Ball Return Err
  if (k === "blk") return v === "pt" ? ["blk"] : v === "touch" ? ["binplay"] : v === "out" ? ["berr", "Out"] : ["berr", "Into Net"];
  if (k === "dig") return lvGrade(r) > 0 ? ["dig"] : ["derr"];
  if (k === "cat") return v === "0" ? ["fbre"] : ["f" + v];
  if (k === "cov") return ["dblk"];
  if (k === "err") return v === "line" ? ["under"] : ["net"];
  return [null];
}
async function lvXlsx(g) {
  const L = lv(), rs = (L.rallies[g.id] || []).filter(r => r.kind).slice().sort((a, b) => a.set_no - b.set_no || String(a.created_at).localeCompare(String(b.created_at)));
  if (!rs.length) return toast("내보낼 기록이 없어요");
  toast("엑셀 만드는 중…");
  try {
    if (!window.ExcelJS) await loadScript("https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js");
    const tA = lvTA(g), tB = lvTB(g), tm = sd => sd === "us" ? tA : tB, ref = lvRefOf(g), date = lvDate(g) || iso(today());
    const who = r => lvSnu(g, r.side) ? (p => [p && p.number != null ? String(p.number) : "", p ? p.name : ""])(playerOf(r.player_id)) : [lvIdOf(r), ""];
    const hms = t => { const d = new Date(t); return t && !isNaN(d) ? d.toLocaleTimeString("en-GB", { hour12: false }) : ""; };
    const logs = [], ev = [], rot = [];
    for (const n of [...new Set(rs.map(r => r.set_no))]) {
      const l = rs.filter(r => r.set_no === n), st = (g.sets || {})[n] || {}; lvState(g, l, n); // _orot 채움
      let r1 = st.rot || 1, r2 = st.orot || 1, serve = st.serve || "us", us = 0, op = 0, rally = 1;
      for (const r of l) {
        const [code, det] = lvCtAct(r), a = CT_ACT[code], sideNo = r.side;
        if (r.kind === "srv") serve = r.side; else if (r.kind === "rcv") serve = lvOther(r.side);
        const before = serve, rc = rally;
        if (r.point === "us") { us++; if (serve === "opp") r1 = r1 % 6 + 1; serve = "us"; rally++; } else if (r.point === "opp") { op++; if (serve === "us") r2 = r2 % 6 + 1; serve = "opp"; rally++; }
        if (r.point) rot.push({ side: "us", R: r.rot, srv: before, won: r.point === "us" }, { side: "opp", R: r._orot, srv: before, won: r.point === "opp" });
        if (!a) continue;
        const [no, nm] = who(r), pos = lvPosOf(g, sideNo, lvSnu(g, sideNo) ? r.player_id : lvIdOf(r));
        logs.push({ Division: "6-people", Date: date, Timestamp: hms(r.created_at), Tournament: ref.name && ref.name !== "목록" ? ref.name : g.label || "", Stage: g.label || "", "Set Number": n,
          Rotation: `${r1}:${r2}`, "Rally Count": rc, "Serving Team": tm(serve), "Player No": no, "Player Name": nm, Position: pos === "L" ? "Li" : pos,
          Category: (CT_MENU.find(x => x[0] === a.skill) || ["", ""])[1], Action: a.name, "Action Type": a.res === "earned" ? "earned" : a.res === "error" ? "error" : "in_rally", Detail: det || "N/A",
          Score: `${us}:${op}`, "Point To": r.point ? tm(r.point) : "None", "Did Rotate": r.point && before !== r.point ? 1 : 0, Recorder: "" });
        ev.push({ side: sideNo, action: code, player_id: lvSnu(g, sideNo) ? r.player_id : null, opp_no: lvSnu(g, sideNo) ? null : (lvIdNum(lvIdOf(r)) ? Number(lvIdOf(r)) : lvIdOf(r) || null) });
      }
    }
    const team = side => { const snu = lvSnu(g, side), r0 = ev.filter(e => e.side === side && CT_ACT[e.action]);
      const keys = snu ? [...new Set(r0.map(e => e.player_id).filter(Boolean))].map(id => (p => [id, p && p.number != null ? String(p.number) : "", p ? p.name : ""])(playerOf(id))).sort((a, b) => (Number(a[1]) || 999) - (Number(b[1]) || 999))
        : [...new Set(r0.map(e => e.opp_no).filter(x => x != null))].sort((a, b) => lvIdSort(String(a), String(b))).map(k => [k, String(k), ""]);
      return ctStatRows(ev, side, keys).map((x, i) => ({ 배번: x.no, 선수명: x.name, 포지션: lvPosOf(g, side, keys[i][0]) || "", 득점: x.득점, 공격: x.공격, "공격 성공률": x.성공률 ?? "-", "공격 효율": x.효율 ?? "-", "공격 점유율": x.s.at && x.점유율 != null ? x.점유율 : "-",
        서브: x.서브, "서브 점수": x.서브점수 == null ? "-" : Math.round(x.서브점수 * 100) / 100, 블로킹: x.블로킹, 디그: x.디그, 리시브: x.리시브, "리시브 점수": x.리시브점수 == null ? "-" : Math.round(x.리시브점수 * 100) / 100,
        세트: x.세트, "세트 점수": x.세트점수 == null ? "-" : Math.round(x.세트점수 * 100) / 100, 범실: x.범실 })); };
    // 시작 로테: 세트마다 두 팀 R · 자리 1~6 · 리베로 · 첫 서브
    const starts = [];
    for (const n of [...new Set(rs.map(r => r.set_no))]) { const st = (g.sets || {})[n] || {};
      for (const side of ["us", "opp"]) { const lu = lvLu(g, side, n); if (!lu || !(lu.slots || []).some(x => x !== "" && x != null)) continue;
        const R = (side === "us" ? st.rot : st.orot) || 1, k = ((R - (lu.rot || 1)) % 6 + 6) % 6, nm = v => lvSnu(g, side) ? (p => p ? (p.number != null ? String(p.number) : p.name) : "")(playerOf(v)) : String(v ?? "");
        const row = { Date: date, Tournament: g.label || "", Team: tm(side), Opponent: tm(lvOther(side)), Set: n, "Start Rot": "R" + R, "First Serve": (st.serve || "us") === side ? "O" : "" };
        for (let z = 1; z <= 6; z++) { const v = lu.slots[((z - 1) + k) % 6], p = lvPosOf(g, side, v); row["Z" + z] = nm(v) + (p ? " " + p : ""); }
        row.Libero = lu.lib != null && lu.lib !== "" ? nm(lu.lib) : ""; starts.push(row); } }
    const rots = []; for (const side of ["us", "opp"]) for (let R = 1; R <= 6; R++) { const l = rot.filter(x => x.side === side && x.R === R); if (!l.length) continue;
      const so = l.filter(x => x.srv !== side), br = l.filter(x => x.srv === side), w = l.filter(x => x.won).length;
      rots.push({ Team: tm(side), Opponent: tm(lvOther(side)), Rot: "R" + R, "Side-out": `${so.filter(x => x.won).length}/${so.length}`, "Side-out %": so.length ? Math.round(100 * so.filter(x => x.won).length / so.length) : "-",
        Break: `${br.filter(x => x.won).length}/${br.length}`, "Break %": br.length ? Math.round(100 * br.filter(x => x.won).length / br.length) : "-", Won: w, Lost: l.length - w, "+/-": 2 * w - l.length }); }
    const wb = new ExcelJS.Workbook();
    const sheet = (name, rows) => { const ws = wb.addWorksheet(name.replace(/[\\/?*[\]:]/g, "").slice(0, 31) || "Sheet");
      const cols = Object.keys(rows[0] || { "": "" }); ws.columns = cols.map(k => ({ header: k, key: k, width: Math.max(8, Math.min(28, k.length + 4)) }));
      rows.forEach(r => ws.addRow(r)); ws.getRow(1).font = { bold: true }; return ws; };
    sheet("Logs", logs);
    if (g.note) sheet("Memo", g.note.split("\n").map(l => ({ Memo: l })));
    const red = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFCCCC" } }, green = { type: "pattern", pattern: "solid", fgColor: { argb: "FFCCFFCC" } }, yellow = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFCC" } };
    let n1 = tA.slice(0, 31), n2 = tB.slice(0, 31); if (n1 === n2) { n1 += "_1"; n2 += "_2"; }
    for (const [name, rows] of [[n1, team("us")], [n2, team("opp")]]) { if (!rows.length) continue; const ws = sheet(name, rows);
      ws.eachRow((row, i) => { if (i === 1) return; const succ = row.getCell(5), eff = row.getCell(6);
        if (typeof eff.value === "number") { if (eff.value < 0) eff.fill = red; else if (eff.value > 0) eff.fill = green; }
        if (typeof succ.value === "number" && succ.value >= 25) succ.fill = yellow;
        row.eachCell(c => { if (typeof c.value === "number") c.numFmt = Number.isInteger(c.value) ? '0;-0;"-"' : '0.00;-0.00;"-"'; }); }); }
    if (starts.length) sheet("Start Rotation", starts);
    if (rots.length) sheet("Rotation", rots);
    const fname = `${date.replace(/-/g, "")}_${g.label || "Live"}_${tA} vs ${tB}`.replace(/[\\/:*?"<>|]/g, "").slice(0, 120) + ".xlsx";
    const buf = await wb.xlsx.writeBuffer(), url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a"); a.href = url; a.download = fname; document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
    toast(`Saved: ${fname}`);
  } catch (e) { toast(failMsg(e)); }
}
