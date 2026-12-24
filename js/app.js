/* SNUVT — 서울대 배구부 관리 (피지컬 프로그램 규칙은 program.js) */

/* ---------- 기준값 ---------- */
// 일정표를 못 불러올 때만 쓰는 기본값
const DEFAULT_EVENTS = [{ name: "서울대배", kind: "major", start: "2026-11-21", end: "2026-11-22" }];
const LOG_TYPES = { A: ["웨이트 A (플라이오메트릭·하체)", 75], B: ["웨이트 B (상체·코어)", 60], team: ["정규 훈련", 240], act: ["활성화", 30], match: ["경기", 90], other: ["맨몸·기타", 35] };
// 웨이트 경험 4단계 (예전 값 lt6·gte6 도 읽음)
const WEXP = [
  ["none", "입문 · 웨이트 경험 없음"],
  ["machine", "초급 · 기구(머신) 경험"],
  ["free", "중급 · 기구 · 프리웨이트(스쿼트·데드리프트) 가능"],
  ["oly", "상급 · 파워 클린·행 클린·푸시 저크 등 역도 동작 가능"],
];
const wexpNorm = v => v === "lt6" ? "machine" : v === "gte6" ? "free" : v;
// 웨이트 경험: 고르는 칸에 단계 · 뜻을 한 줄로(아래 설명 줄 없음)
const wexpLabel = l => l.split(" · ")[0], wexpDesc = v => { const x = WEXP.find(w => w[0] === v); return x ? x[1].split(" · ").slice(1).join(" · ") : ""; };
const wexpSelect = (id, cur, required, blank = "고르기") => `<label class="fl wide">웨이트 경험<select id="${id}" class="wexp-sel" ${required ? "required" : ""}>${!cur || blank !== "—" ? `<option value="">${blank}</option>` : ""}${WEXP.map(([v, l]) => `<option value="${v}" ${wexpNorm(cur) === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
// 년차(배구부 몇 년차): 1–10 숫자만, 비우면 null
const normNy = v => { const n = parseInt(String(v || "").replace(/\D/g, ""), 10); return n >= 1 && n <= 10 ? n : null; };
// 지우기 버튼은 수정 창 맨 아래 따로 (수정·저장 버튼과 떨어지게)
const delZone = (attrs, label) => `<div class="del-zone"><button class="btn danger" type="button" ${attrs}>${label}</button></div>`;
// 아래 창(수정 창): 고정된 '저장' 옆에 두어 스크롤 없이 늘 보이게(2026-12-23)
const addDelZone = (attrs, label) => { const b = document.querySelector("#sheet .sheet-body"), s = b && b.querySelector('form > .row > button[type="submit"]'); if (!b) return;
  if (s) s.parentElement.insertAdjacentHTML("afterbegin", `<button class="btn danger row-del" type="button" ${attrs} aria-label="${label}">${label.replace(/^.* (?=삭제$)/, "")}</button>`); else b.insertAdjacentHTML("beforeend", delZone(attrs, label)); };
// 삭제 확인: 화면 가운데 창 (네 / 아니요)
// enter: true면 바로 Enter = 네 (되돌리기처럼 자주 쓰는 것)
function confirmDel(msg, yes = "네, 삭제", enter = false) {
  return new Promise(res => {
    let el = document.getElementById("confirmBox");
    if (!el) { el = document.createElement("div"); el.id = "confirmBox"; el.className = "cf-wrap"; document.body.appendChild(el); }
    const [head, ...rest] = String(msg).split("\n");
    el.innerHTML = `<div class="cf-card" role="alertdialog" aria-modal="true" aria-labelledby="cfH"><p id="cfH" class="cf-h">${esc(head)}</p>${rest.length ? `<p class="cf-b small muted">${esc(rest.join(" "))}</p>` : ""}<div class="cf-row"><button type="button" class="btn" data-cf="0">아니요</button><button type="button" class="btn danger-fill" data-cf="1">${esc(yes)}</button></div></div>`;
    el.hidden = false;
    const done = v => { el.hidden = true; el.onclick = null; document.removeEventListener("keydown", key); if (v && state.delFromSheet) closeSheet(); state.delFromSheet = false; res(v); };
    const key = e => { if (e.key === "Escape") done(false); else if (enter && e.key === "Enter") { e.preventDefault(); done(true); } };
    document.addEventListener("keydown", key);
    el.onclick = e => { e.stopPropagation(); const b = e.target.closest("[data-cf]"); if (b) done(b.dataset.cf === "1"); };
    el.querySelector(`[data-cf="${enter ? 1 : 0}"]`).focus();
  });
}
const DOW_KO = ["일", "월", "화", "수", "목", "금", "토"];
const VIEWS = ["home", "practice", "notes", "video", "jp", "scout", "train", "plan", "season", "comps", "cup", "fr", "campus", "money", "sched", "report", "roster", "intake"];
// 섹션 (위 탭 묶음): 훈련 · 피지컬 · 일정 · 대회 · 관리. 공지는 홈 맨 위, 설정은 오른쪽 위
const SECTIONS = {
  schedule: { label: "일정", views: [["season", "일정"], ["sched", "일정 관리", "attend"]] }, // 2026-12-11: 다가오는 + 전체 일정 → '일정' 하나(대회 목록은 대회 메뉴), 트라이아웃 · OB전 · 비시즌은 일정 관리
  cup: { label: "대회", views: [["cup", "경기"], ["money", "정산"]] }, // 2026-12-11: 대회 · 교류전 · 교내 대회 → 날짜순 한 목록
  analysis: { label: "전력분석", views: [["scout", "전력분석"]] },
  video: { label: "영상", views: [["video", "팀 영상"], ["jp", "일본 고교"]] },
  admin: { label: "관리", views: [["roster", "부원", "roster"], ["report", "출석률", "attend"]] }, // 2026-12-11: 명단 + 부원 하나(줄 → 고치기), 리포트 → 출석률
  practice: { label: "훈련", views: [["practice", "훈련 계획"], ["notes", "훈련 노트"], ["train", "피지컬"]] }, // 2026-12-11: 피지컬은 훈련 안 탭(기록 · 측정 없앰)
};
// 위 탭 없이 다른 탭 안에 들어간 화면 (지금은 없음 — 교내 대회도 '대회' 위 탭 하나)
const TAB_OF = { plan: "train", fr: "cup", campus: "cup", comps: "season", intake: "roster" };
const tabOf = v => TAB_OF[v] || v;
const SECTION_OF = { scout: "analysis", practice: "practice", notes: "practice", video: "video", jp: "video", train: "practice", plan: "practice", season: "schedule", comps: "schedule", cup: "cup", fr: "cup", campus: "cup", money: "cup", sched: "schedule", report: "admin", roster: "admin", intake: "admin" };
// 새 틀(?ui=soft): 앱 · 웹 모두 예전 메뉴 순서 그대로(묶지 않음). 앱 = 아래 탭, 웹(1024px~) = 위 메뉴 한 줄
// 직책: 관리자·주장 = 전체 / 부주장·훈련 담당·총무·피지컬 담당 = 맡은 일만 (서버 규칙 private.can 과 같게)
const TITLES = { admin: "관리자", captain: "주장", vice: "부주장", treasurer: "총무", ops: "훈련 담당", trainer: "피지컬 담당", analyst: "전력분석 담당", media: "영상 담당" };
// 한 사람이 직책을 여러 개 맡을 수 있음 (players.titles)
// 1년차(ny 1)는 전력분석 담당 기본 — titles에 저장 안 하고 년차로 셈(DB private.can 'analysis'도 같음), 2년차가 되면 빠짐.
// 관리자 · 주장이 부원 고치기에서 빼면 players.analyst_off
// 1년차 = 전력분석 기본. 1/1에 년차 +1 되고 새 1년차는 3월에 들어오니 1 · 2월은 2년차까지(DB private.can 같음, 2026-12-20)
const autoAnalyst = p => !!p && (p.ny === 1 || (p.ny === 2 && today().getMonth() < 2)) && !p.analystOff;
const titlesOf = p => Object.keys(TITLES).filter(k => ((p && p.titles) || []).includes(k) || (k === "analyst" && autoAnalyst(p)));
const titlesKo = ks => ks.length > 1 ? ks.map(k => TITLES[k].replace(/ 담당$/, "")).join("·") + (ks.some(k => / 담당$/.test(TITLES[k])) ? " 담당" : "") : ks.length ? TITLES[ks[0]] : "";
const titleChips = (p, cls = "") => titlesOf(p).map(k => `<span class="chip${cls}">${esc(TITLES[k])}</span>`).join("");
// sid = 학번 보기(관리자 · 주장 · 부주장, 본인 것은 누구나)
// attend = 정규 훈련 변경(시간·없음) · 자율 훈련 · 불참 확인
const STAFF_PERMS = { vice: ["schedule", "notice", "roster", "sid", "video", "attend", "money"], ops: ["practice", "attend"], treasurer: ["notice", "roster", "money"], trainer: ["training"], analyst: ["analysis"], media: ["video"] };
const myStaff = () => (state.titles || []).filter(k => STAFF_PERMS[k]);
// 화면 보기(viewAs): 관리자·주장은 모든 직책 화면으로 바꿔 볼 수 있고, 직책이 있으면 '내 직책(맡은 일 모두) ↔ 선수'
const VIEW_LABEL = k => k === "player" ? "부원" : k === "mine" ? titlesKo(myStaff()) : TITLES[k] || k;
function viewOptions() {
  // 주장(관리자 직책 없음)은 '관리자' 보기 없음 — 주장 화면이 맨 위
  const capOnly = (state.titles || []).includes("captain") && !(state.titles || []).includes("admin");
  const o = state.coach ? Object.keys(TITLES).filter(k => !(capOnly && k === "admin")) : myStaff().length ? ["mine"] : [];
  return [...o, "player"];
}
const can = perm => {
  if (!state.admin) return false;
  const v = state.viewAs;
  if (v === "admin" || v === "captain") return !!state.coach;
  if (perm === "full") return false;
  if (v === "mine") return myStaff().some(t => STAFF_PERMS[t].includes(perm));
  return (STAFF_PERMS[v] || []).includes(perm);
};
const secViews = sec => sec.views.filter(v => !v[2] || [].concat(v[2]).some(can));
const ICON = {
  physical: '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  home: '<path d="M4 11.5 12 4.5l8 7V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  more: '<circle cx="5.5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18.5" cy="12" r="1.4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  video: '<rect x="3" y="5.5" width="13" height="13" rx="2.5"/><path d="M16 10.5l5-3v9l-5-3z"/>',
  // 배구공 (lucide volleyball, ISC)
  ball: '<g transform="translate(1.2 1.2) scale(.9)"><circle cx="12" cy="12" r="10"/><path d="M11.1 7.1a16.55 16.55 0 0 1 10.9 4M12 12a12.6 12.6 0 0 1-8.7 5M16.8 13.6a16.55 16.55 0 0 1-9 7.5M20.7 17a12.8 12.8 0 0 0-8.7-5 13.3 13.3 0 0 1 0-10M6.3 3.8a16.55 16.55 0 0 0 1.9 11.5"/></g>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6"/>',
  record: '<path d="M8 4h8l1 2h2a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h2z"/><path d="M8.5 13l2.5 2.5 4.5-5"/>',
  schedule: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  notice: '<path d="M4 10.5v3a1 1 0 0 0 1 1h2.5l6.5 4.5V5L7.5 9.5H5a1 1 0 0 0-1 1z"/><path d="M17.5 9a4 4 0 0 1 0 6"/>',
  admin: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M15.5 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
  bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6.5 2.5 8 2.5 8h-17S6 15.5 6 9"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
};
const svg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

/* ---------- 날짜 ---------- */
const pad = n => String(n).padStart(2, "0");
const parseD = s => { const [y, m, d] = String(s).split("-").map(Number); return new Date(y, m - 1, d); };
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const md = d => `${d.getMonth() + 1}/${d.getDate()}`;
const today = () => parseD(iso(new Date()));
// 2026 = 시험 운영 → 2027-01-01부터 2026-12-21(SNUVT 시범 도입 = 2027 시즌 집계 시작) 전 기록은 화면에서 뺌(DB엔 그대로 · 관리자는 설정에서 2026 봄)
// 전력분석(영상 분석 · 실시간 · 리포트)은 안 뺌(2026-12-20 사용자)
const AR_FROM = "2026-12-21", AR_START = "2027-01-01", AR_KEY = "snuvt-ar2026";
const arOn = () => iso(today()) >= AR_START;
// 2027(기본) = 12/21부터 · 2026 = 12/20까지(관리자만, 이 기기)
const ar2026 = () => arOn() && state.coach && lsGet(AR_KEY) === true;
const arHide = () => arOn();
const arDay = v => !v ? "" : String(v).length > 10 ? iso(new Date(v)) : String(v);
const arKeep = (...vs) => { if (!arHide()) return true; const v = vs.find(x => x); return !v || (ar2026() ? arDay(v) < AR_FROM : arDay(v) >= AR_FROM); };
const arRows = (rows, f) => Array.isArray(rows) ? rows.filter(r => arKeep(...f(r))) : rows;
function arCut(raw) {
  if (!raw || !arHide()) return raw;
  const out = { ...raw }, by = (k, f) => { if (out[k]) out[k] = arRows(out[k], f); };
  for (const k of ["tests", "lift_sets", "day_picks", "friendlies", "absences", "team_off", "practice_plans", "training_notes", "open_sessions", "guest_votes", "vote_late"]) by(k, r => [r.date]);
  by("team_absent", r => [r.date]); by("joint_votes", r => [r.date]); if (out.team_part) out.team_part = out.team_part.filter(r => r.kind !== "abs" || arKeep(r.date));
  by("events", r => [r.end_date, r.start_date]); by("notices", r => [r.created_at]); by("cups", r => [r.end_date, r.start_date]);
  return out;
}
const daysBetween = (a, b) => Math.round((parseD(iso(a)) - parseD(iso(b))) / 86400000);
// 일정 = 팀 일정 + 학사일정(남녀 함께 쓰는 terms: 개강 · 종강(보강 끝))
const termEvents = () => (state.terms || []).flatMap(t => { const [y, n] = t.id.split("-"), lab = `${y} ${n}학기`;
  return [t.start ? { id: null, term: t.id, name: `${lab} 개강`, kind: "semstart", start: t.start, end: t.start } : null, t.end ? { id: null, term: t.id, name: `${lab} 종강 (보강 끝)`, kind: "termend", start: t.end, end: t.end } : null].filter(Boolean); });
const events = () => { const base = state.events || DEFAULT_EVENTS; return [...base, ...termEvents().filter(x => !base.some(e => e.kind === x.kind && e.start === x.start))]; };
const dowMon = date => (date.getDay() + 6) % 7; // 월요일 = 0
const shortDate = d => `${d.getMonth() + 1}/${d.getDate()} (${DOW_KO[d.getDay()]})`;
const longDate = d => `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW_KO[d.getDay()]})`;

/* ---------- 상태 ---------- */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const state = {
  view: "home", week: null, day: null, pid: null, editPid: null,
  players: {}, tests: {}, health: {}, inbody: {}, events: null,
  loaded: false, offline: false, admin: false, coach: false, canWrite: null, dirty: false, armed: null,
  session: null, role: null, myPid: null, email: "", profiles: [], authMode: "login", authMsg: "", authErr: false, booting: true,
  selfPlayer: null, selfHealth: null, editingSelf: false, openKeys: {}, lifts: {}, planCtx: null, teamOff: {}, picks: {}, friendlies: {}, absences: {}, part: {}, notices: [], entries: {}, ptimes: {}, contacts: {}, edits: [], title: null, staff: false, practice: {}, videos: [], notes: [], opens: {}, jointHave: new Set(), jointOff: {}, jointOther: {},
};
let sb = null;

// 군 복무 중인 부원은 리포트·팀 현황에서 뺀다
const activePlayers = () => sortedPlayers().filter(p => !p.military);
// 포지션 여러 개: pos = 주 포지션, posMore = 다른 포지션(대회 때 바꿔 뛰는 자리)
const posAll = p => p ? [p.pos, ...(p.posMore || []).filter(x => x !== p.pos)].filter(Boolean) : [];
const posTxt = p => posAll(p).join(" · ");
// 주 포지션 한 줄(라디오) + 다른 포지션 한 줄(체크)
function posPicker(id, main, more) {
  const mo = new Set(more || []);
  const row = (type, name, on) => `<div class="seg-pick pos-pick" role="${type === "radio" ? "radiogroup" : "group"}">${POS_ORDER.map(k => `<label><input type="${type}" name="${name}" value="${k}" ${on(k) ? "checked" : ""} ${type === "checkbox" && k === main ? "disabled" : ""}><span>${k === "Li" ? "L" : k}</span></label>`).join("")}</div>`;
  return `<div class="fl wide pos-fl" id="${id}"><span>주 포지션</span>${row("radio", id + "-main", k => k === main)}<span>다른 포지션</span>${row("checkbox", id + "-more", k => k !== main && mo.has(k))}</div>`;
}
function readPos(id) {
  const main = (document.querySelector(`#${id} input[name="${id}-main"]:checked`) || {}).value || "";
  return { pos: main, pos_more: [...document.querySelectorAll(`#${id} input[name="${id}-more"]:checked`)].map(x => x.value).filter(x => x !== main) };
}
// 주 포지션을 바꾸면 그 칸은 '다른 포지션'에서 잠금
document.addEventListener("change", e => { const x = e.target; if (!x || !x.name || !x.name.endsWith("-main") || !x.closest(".pos-fl")) return;
  x.closest(".pos-fl").querySelectorAll(`input[name="${x.name.replace(/-main$/, "-more")}"]`).forEach(c => { c.disabled = c.value === x.value; if (c.disabled) c.checked = false; }); });
function sortedPlayers() {
  return Object.entries(state.players).map(([id, p]) => ({ id, ...p }))
    .sort((a, b) => (POS_ORDER.indexOf(a.pos) - POS_ORDER.indexOf(b.pos)) || ((a.order ?? 99) - (b.order ?? 99)) || String(a.name).localeCompare(String(b.name), "ko"));
}
function runs(pid) { return [...((state.tests[pid] || {}).runs || [])].sort((a, b) => String(a.date).localeCompare(String(b.date))); }
// 측정은 날마다 일부 항목만 잴 수 있어서, 항목별로 가장 최근 값을 모은다 (코어만 잰 날이 점프·근력 값을 지우지 않게)
const EXTRA_KEYS = ["rsi", "ktwL", "ktwR", "irD", "irN", "erD", "erN", "hopL", "hopR"];
const TEST_KEYS = ["reach", "vert", "maxVert", "cmj", "block", "approach", "sideStep", "agility", "hsStage", "hsSec", "hsWalk", "squat", "rdl", "pull", "sideL", "sideR", "plank", ...EXTRA_KEYS];
// 버티컬(제자리 점프 높이) · 맥스 버티컬(도움닫기 점프 높이) — 직접 입력. 예전 도달 높이(block·approach)는 리치를 빼서 읽음
const vertOf = t => t && t.vert != null ? Number(t.vert) : t && t.reach != null && t.block != null ? Number(t.block) - Number(t.reach) : null;
const maxVertOf = t => t && t.maxVert != null ? Number(t.maxVert) : t && t.reach != null && t.approach != null ? Number(t.approach) - Number(t.reach) : null;
// 네트 위 높이 = 스탠딩 리치 + 점프 높이 − 네트
const overNet = (t, v) => t && t.reach != null && v != null ? Number(t.reach) + v - TEAM.net : null;
function latest(pid) {
  const r = runs(pid); if (!r.length) return null;
  const out = { date: r.at(-1).date };
  for (const t of r) for (const k of TEST_KEYS) if (t[k] != null) out[k] = t[k];
  return out;
}
// 다시 그려도 펼친 상태가 유지되게: <details data-keep="키">
const keepOpen = (key, dflt) => (state.openKeys[key] ?? dflt) ? "open" : "";
// 주는 월요일 날짜(YYYY-MM-DD)로 다룬다. 어떤 날의 프로그램은 일정표(대회·방학·학기)로 정해진다 (program.js seasonDay)
const thisMon = () => mondayOf(iso(today()));
const selMon = () => state.week ?? thisMon();
const selDay = () => state.day ?? (selMon() === thisMon() ? dowMon(today()) : 0);
// 정규 훈련 없는 날(관리자 지정)은 선수가 골라서 하는 날로
// 정규 훈련 시간: 그날만 바꾼 시간 → 기본 18:00–22:00 (2026-12-11)
const TEAM_TIME = { start: "18:00", end: "22:00" };
const TRAIN_PLACE = "71동(구체육관) B코트"; // 정규 · 자율 훈련 기본 장소(2026-12-20 사용자)
const OPEN_TIME = { start: "18:00", end: "21:00" }; // 자율 훈련 기본 시간(2026-12-20 사용자)
// 노션 훈련 시간: 노션에서 온 계획의 시작 · 끝(끝이 없으면 시작 + 블록 분 합). 그날만 바꾼 시간이 있으면 그게 먼저
const prNtTime = date => { const p = (state.practice || {})[date], ok = x => /^\d{2}:\d{2}$/.test(x || ""); if (!p || !p.notion || !ok(p.start)) return null;
  let end = ok(p.end) ? p.end : ""; if (!end) { const tot = (p.blocks || []).reduce((a, b) => a + (Number(b.minutes) || 0), 0), m = Number(p.start.slice(0, 2)) * 60 + Number(p.start.slice(3)) + tot; if (tot > 0 && m < 24 * 60) end = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; }
  return { start: p.start, end }; };
const teamTimeOn = date => state.ptimes[date] || prNtTime(date) || TEAM_TIME;
const prRow = r => ({ title: r.title || "", goal: r.goal || "", blocks: Array.isArray(r.blocks) ? r.blocks : [], published: r.published !== false, start: r.start_time ? String(r.start_time).slice(0, 5) : null, end: r.end_time ? String(r.end_time).slice(0, 5) : null, notion: !!r.notion_id, nAt: r.notion_at || "" });
// 노션 계획을 앱에서 고치거나 지우면 notion_at = 노션 수정 시각 + "|app" → 동기화가 안 덮음. 주장이 그 뒤 노션을 다시 고치면 노션 내용으로 바뀜(나중에 고친 쪽)
const prApp = p => p && p.notion ? { notion_at: String(p.nAt || "").split("|")[0] + "|app" } : {};
const prRows = rows => Object.fromEntries((rows || []).filter(r => !r.hidden).map(r => [r.date, prRow(r)])); // 지운 노션 계획(hidden)은 빼고
// 훈련이 없어진 날(자율 훈련 삭제 · 정규 훈련 없음) → 그날 노션 계획 숨김, 다시 열면 보임
async function prNtHide(date, on = true) { try { if (on) { const p = state.practice[date]; if (!p || !p.notion) return; ok(await sb.from("practice_plans").update({ hidden: true, ...prApp(p) }).eq("date", date)); delete state.practice[date]; }
  else ok(await sb.from("practice_plans").update({ hidden: false }).eq("date", date).eq("hidden", true)); } catch (e) { /* 다음에 */ } }
// 자율 훈련이 기본 시간(18:00–21:00, 예전 합동 18:00–22:00) 그대로면 노션 훈련 시간으로 보여 줌(직접 바꾼 시간은 그대로)
function prNtOpens() { for (const l of Object.values(state.opens || {})) for (const o of l) { if (o.s0 === undefined) { o.s0 = o.start; o.e0 = o.end; }
  const t = prNtTime(o.date), def = (!o.s0 || o.s0 === OPEN_TIME.start) && (!o.e0 || o.e0 === OPEN_TIME.end || o.e0 === TEAM_TIME.end);
  if (t && def) { o.start = t.start; o.end = t.end; } else { o.start = o.s0; o.end = o.e0; } } }
const timeTxt = o => o.start + (o.end ? "–" + o.end : "");
// 교류전(관리자 입력)이 있는 날은 교류전이 그날 훈련 (대회·트라이아웃 날은 그대로)
const friendlyOn = date => (state.friendlies[date] || [])[0] || null;
// OB전: 전원 참 (투표·불참 없음)
const partyOn = date => normEvents(events()).filter(e => e.id && e.kind === "party" && evOn(e, date));
const obOn = date => normEvents(events()).find(e => e.kind === "ob" && evOn(e, date)) || null;
// 일정 날짜 글: 띄엄띄엄이면 "12.13 · 12.20", 하루면 하루, 아니면 "12.13–12.15"
const evTime = e => e && e.t1 ? e.t1 + (e.t2 ? "–" + e.t2 : "") : ""; // 대회 · 일정 시각 (예: 09:00–18:00)
const evWhen = (e, one = d => shortDate(parseD(d)), sep = "–") => e.dates && e.dates.length > 1 ? e.dates.map(d => md(parseD(d))).join(" · ") : e.start === e.end ? one(e.start) : `${md(parseD(e.start))}${sep}${md(parseD(e.end))}`;
/* 방학(종강(보강 끝) 다음 날 ~ 다음 학기 개강 전날) = 자율 훈련: 남녀부 합동, 월 · 수 · 목 · 금, 정규 훈련 없음.
 * 대회(주요 · 기타) 전 N주(events.must_weeks, 기본 2) ~ 대회 끝은 필참: 정규 훈련(요일 events.must_days, 없으면 그 학기 정규 훈련 요일) */
const VAC_DOW = [0, 2, 3, 4];
const semTeamDays = date => weekOf(semesterOf(mondayOf(date))).map((x, k) => x === "team" ? k : -1).filter(k => k >= 0); // 그 학기 정규 훈련 요일(0 = 월)
let _vacKey = null, _vacR = null;
function vacRanges() {
  const evs = normEvents(events()), key = evs.map(e => e.kind + e.start + e.end + (e.must ?? "") + (e.mdays || "")).join(",");
  if (key === _vacKey) return _vacR;
  const te = evs.filter(e => e.kind === "termend").map(e => e.start), ss = evs.filter(e => e.kind === "semstart").map(e => e.start);
  const pick = (l, y, a, b) => l.filter(d => d.slice(0, 4) === String(y) && d.slice(5, 7) >= a && d.slice(5, 7) <= b).sort()[0];
  const out = [];
  for (let y = 2025; y <= 2035; y++) {
    const s1 = pick(te, y, "05", "08"), e1 = pick(ss, y, "08", "09"), s2 = pick(te, y, "11", "12"), e2 = pick(ss, y + 1, "02", "03");
    out.push({ start: s1 ? dAdd(s1, 1) : `${y}-06-22`, end: e1 ? dAdd(e1, -1) : `${y}-08-31` });
    out.push({ start: s2 ? dAdd(s2, 1) : `${y}-12-22`, end: e2 ? dAdd(e2, -1) : dAdd(`${y + 1}-03-01`, -1) });
  }
  for (const e of evs) if (e.kind === "off" && !e.auto) out.push({ start: e.start, end: e.end });
  const comps = evs.filter(e => e.kind === "major" || e.kind === "minor").map(e => ({ e, from: dAdd(e.start, -7 * (e.must ?? 2)), to: e.end }));
  _vacKey = key; _vacR = { out, comps };
  return _vacR;
}
// 그 날이 방학이면 { must: 필참 대회 이름 | "" }, 아니면 null
function vacOn(date) {
  const r = vacRanges();
  if (!r.out.some(v => v.start <= date && date <= v.end)) return null;
  const c = r.comps.find(x => x.from <= date && date <= x.to && (x.e.must ?? 2) > 0);
  return { must: c ? c.e.name : "", days: c ? c.e.mdays || semTeamDays(date) : [] };
}
// 방학 합동 자율 훈련 날(필참 · 대회 · 교류전 · 훈련 없음 아닌 월 · 수 · 목 · 금)
// 정규 훈련 날(훈련 없음 · 교류전 따지기 전): 방학엔 필참 주의 월 · 수 · 목 · 금만
const baseTeam = date => { const i = seasonDay(date, events()), v = ["match", "tryout"].includes(i.slot) ? null : vacOn(date); return v ? !!v.must && v.days.includes(i.d) : i.slot === "team"; };
const jointFrom = date => { const j = termOf(termIdOf(date)).jf || ""; return j && dDiff(j, date) <= 100 ? j : ""; }; // 방학 합동 훈련 시작일(terms.joint_from, 없으면 종강 다음 날)
const vacJointOn = date => { const v = vacOn(date); if (!v || v.must || date < jointFrom(date) || !VAC_DOW.includes(dDiff(date, mondayOf(date))) || holidayOn(date)) return false; const i = infoOn(date); return !i.cup && !i.ob && !["match", "tryout", "friendly"].includes(i.slot) && !state.teamOff[date]; };
const infoOn = date => {
  let i = seasonDay(date, events()); const off = state.teamOff[date], f = friendlyOn(date), cp = cupOn(date);
  // 교내 대회 주: 정규 훈련 대신 대회 (남녀 함께 운영)
  if (cp && !["match", "tryout"].includes(i.slot)) return i.slot === "team" ? { ...i, cup: cp, teamOff: true, teamOffNote: cupWeekName(cp), near: [seasonDay(dAdd(date, -1), events()).slot, seasonDay(dAdd(date, 1), events()).slot] } : { ...i, cup: cp };
  const ob = obOn(date);
  if (ob && !["match", "tryout"].includes(i.slot)) return { ...i, slot: "friendly", baseSlot: i.slot, friendly: { id: null, opponent: "OB전", format: "6", start: "", end: "", place: "", note: "" }, ob, measure: false };
  if (f && !["match", "tryout"].includes(i.slot)) return { ...i, slot: "friendly", baseSlot: i.slot, friendly: f, measure: false };
  const vc = ["match", "tryout"].includes(i.slot) ? null : vacOn(date);
  const hol = holidayOn(date);
  if (vc && vc.must && vc.days.includes(i.d)) i = { ...i, slot: "team", baseSlot: i.slot, vacMust: vc.must };
  else if (vc && i.slot === "team") return { ...i, teamOff: true, teamOffNote: hol || "방학", vac: true, holiday: hol, near: [seasonDay(dAdd(date, -1), events()).slot, seasonDay(dAdd(date, 1), events()).slot] };
  // 빨간 날: 정규 훈련 기본 없음(그날 시간을 따로 넣으면 있음)
  if (hol && i.slot === "team" && !off && !state.ptimes[date]) return { ...i, teamOff: true, teamOffNote: hol, holiday: hol, near: [seasonDay(dAdd(date, -1), events()).slot, seasonDay(dAdd(date, 1), events()).slot] };
  if (i.slot === "team" && !off) { const tt = teamTimeOn(date); return { ...i, teamTime: timeTxt(tt), teamTimeNote: state.ptimes[date] ? state.ptimes[date].note || "시간 바뀜" : "" }; }
  if (!off || i.slot !== "team") return i;
  return { ...i, teamOff: true, teamOffNote: off.note || "", near: [seasonDay(dAdd(date, -1), events()).slot, seasonDay(dAdd(date, 1), events()).slot] };
};
// 불참 (본인·관리자만 봄): 아파서면 회복, 아니면 그날은 골라서 하는 날
const ABS_REASONS = { class: "수업", exam: "시험", sick: "부상", etc: "기타" }; // 2026-12-17: 개인 사정 → 기타(설명 필수)
Object.defineProperty(ABS_REASONS, "personal", { value: "기타", enumerable: false }); // 예전 '개인 사정' 기록은 기타로 보임
Object.defineProperty(ABS_REASONS, "rest", { value: "휴식", enumerable: false }); // 2026-12-19: 선택 일정(교류전 · 팀 행사 · 교내 대회) 불참만, 설명 없음
const absOf = (pid, date) => (state.absences[pid] || {})[date] || null;
// 늦참 · 조퇴 (참으로 셈): 정규 훈련은 state.part, 자율 훈련은 o.part, 대회 · 교류전은 투표의 mode
const PART = { late: "늦참", early: "조퇴" };
const hhmm = t => t ? String(t).slice(0, 5) : "";
const partOf = (pid, date) => ((state.part || {})[pid] || {})[date] || null;
/* 정규 훈련 투표 (2026-12-18): TV_FROM 주부터는 기본 참 없음 — 직접 참 · 늦참 · 조퇴 · 불참(absences.mode 'in' = 참)
 * 열림 = 전 주 마지막 정규 훈련(교류전 포함)이 끝나는 시각(없으면 전 주 월요일 0시), 마감 = 전주 일요일 23:59(voteDue) */
const TV_FROM = "2026-12-21";
const tvOn = date => date >= TV_FROM;
const tinOf = (pid, date) => !!((state.tin || {})[pid] || {})[date];
// 정규 훈련 응답: go · late · early · no · ""(미응답). TV_FROM 전은 불참 안 냈으면 참
const tvCur = (pid, date) => absOf(pid, date) ? "no" : partOf(pid, date) ? partOf(pid, date).mode : tinOf(pid, date) || !tvOn(date) ? "go" : "";
function tvOpenAt(date) {
  const mon = mondayOf(date);
  for (let d = dAdd(mon, -1); d >= dAdd(mon, -7); d = dAdd(d, -1)) {
    const i = infoOn(d); if (!isTeamDay(i)) continue;
    const end = hhmm(i.slot === "friendly" && i.friendly ? i.friendly.end : teamTimeOn(d).end || TEAM_TIME.end);
    return new Date(`${d}T${/^\d{2}:\d{2}$/.test(end) ? end : "22:00"}:00+09:00`);
  }
  return new Date(`${dAdd(mon, -7)}T00:00:00+09:00`);
}
const tvGo = (p, date) => !absOf(p.id, date) && (!tvOn(date) || tinOf(p.id, date) || !!partOf(p.id, date));
const tvNone = (ps, date) => tvOn(date) ? ps.filter(p => !absOf(p.id, date) && !tvGo(p, date)).length : 0;
const tvOpen = date => tvOn(date) && Date.now() >= tvOpenAt(date).getTime();
const partTxt = x => x && x.mode ? `${x.at} ${x.mode === "late" ? "도착" : "조퇴"}` : "";
// 늦참 · 조퇴 시각은 그 훈련 · 경기 시간 안(시작 +15분 ~ 끝 −15분)
const mAdd = (t, n) => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ""); if (!m) return ""; const x = +m[1] * 60 + +m[2] + n; return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`; };
function partSpan(type, id, date) {
  let a = "", b = "";
  if (type === "abs") { const t = teamTimeOn(date); a = t.start; b = t.end || TEAM_TIME.end; }
  else if (type === "open") { const o = openById(id); if (o) { a = hhmm(o.start); b = hhmm(o.end); } }
  else if (type === "friendly") { const f = frById(id); if (f) { a = f.start; b = f.end; } }
  else if (type === "event") { const e = events().find(x => x.id === id); if (e) { a = e.t1; b = e.t2; } }
  return a && b && a < b ? { a, b, min: mAdd(a, 15), max: mAdd(b, -15) } : null;
}
const spanAttr = s => s ? ` min="${s.min}" max="${s.max}"` : "";
const spanBad = (s, t) => s && t && (t < s.min || t > s.max) ? `${s.a}–${s.b} 안에서 골라 주세요` : "";
// 대회 지역(시·도): 서울 · 경기 = 당일(trip day), 그 외 = 숙박(trip stay)
const EV_REGIONS = ["서울", "경기", "인천", "강원", "충북", "충남", "대전", "세종", "전북", "전남 · 광주", "경북", "대구", "경남", "부산", "울산", "제주"];
const EV_DAYTRIP = ["서울", "경기"];
// 대회: 서울 · 당일(trip day)이고 여러 날이면 날짜별 참 · 불참 (events.trip, event_votes.days)
const evById = id => events().find(x => x.id === id) || null;
// 예선 탈락(events.cut): 당일 대회는 cut 뒤 경기 날(본선)을 없앰 — 지방(숙박) 대회는 그대로. 원래 날은 full(수정 창 · 되돌리기)
const evAllDays = e => { if (e.dates) return e.dates; const o = []; for (let d = e.start; d <= e.end; d = dAdd(d, 1)) o.push(d); return o; };
const evCut = e => { if (!e.cut || e.trip !== "day") return e; const all = evAllDays(e), keep = all.filter(d => d <= e.cut);
  return !keep.length || keep.length === all.length ? e : { ...e, full: { end: e.end, dates: e.dates }, end: keep.at(-1), dates: keep }; };
// 예선 탈락 버튼: 당일 대회 · 경기 날 둘 이상 · 첫날부터
const evCutBox = id => { const e = (state.events || []).find(x => x.id === id); if (!e || e.trip !== "day") return "";
  if (e.full) return `<span class="chip warn">예선 탈락</span>${can("schedule") ? `<button class="btn link small" type="button" data-act="evcut" data-id="${esc(id)}" data-v="undo">되돌리기</button>` : ""}`;
  return can("schedule") && evAllDays(e).length > 1 && iso(today()) >= e.start ? `<button class="btn link small" type="button" data-act="evcut" data-id="${esc(id)}">예선 탈락</button>` : ""; };
async function evCutSet(id, undo) {
  const e = (state.events || []).find(x => x.id === id); if (!e) return;
  const t = iso(today()), all = evAllDays(e), cut = undo ? null : all.filter(d => d <= t).at(-1) || all[0];
  if (!undo && !await confirmDel("본선 일정을 없앨까요?\n" + all.filter(d => d > cut).map(d => md(parseD(d))).join(" · "), "네, 없애기")) return;
  try { ok(await sb.from("events").update({ cut }).eq("id", id)); toast(undo ? "되돌림" : "본선 일정 없앰"); } catch (err) { toast(failMsg(err)); }
  state.dirty = false; return loadAll();
}
const evPerDay = e => !!e && e.trip === "day" && evDays(e).length > 1;
const vCur = v => !v ? "" : !v.going ? "no" : v.mode || (v.days && v.ref && (e => evPerDay(e) && v.days.length < evDays(e).length)(evById(v.ref)) ? "some" : "go");
const oCur = (o, pid) => { const v = o && o.votes[pid]; return v === undefined ? "" : !v ? "no" : ((o.part || {})[pid] || {}).mode || "go"; };
const isTeamDay = i => (i.slot === "team" && !i.teamOff) || i.slot === "friendly";
function infoFor(pid, date) {
  const i = infoOn(date);
  if (pid && i.slot === "friendly" && i.friendly && !frIn(i.friendly, pid)) return { ...i, slot: "team", teamOff: true, teamOffNote: "교류전 대상 아님", near: [infoOn(dAdd(date, -1)).slot, infoOn(dAdd(date, 1)).slot] };
  let a = pid ? absOf(pid, date) : null;
  // 교류전에 불참 투표를 했으면 그날은 불참과 같게
  if (!a && pid && i.slot === "friendly" && i.friendly && i.friendly.id) { const v = evVotesOf("friendly", i.friendly.id)[pid]; if (v && !v.going) a = { reason: v.reason || "etc", note: v.note || "" }; }
  if (!a || !isTeamDay(i)) return i;
  if (a.reason === "sick") return { ...i, slot: "recover", absent: a, measure: false };
  return { ...i, slot: "team", teamOff: true, teamOffNote: "", absent: a, near: [infoOn(dAdd(date, -1)).slot, infoOn(dAdd(date, 1)).slot] };
}
function weekLabel(mon) {
  const infos = DAYS.map((_, d) => infoOn(dAdd(mon, d)));
  const ev = infos.find(i => /^(대회 주|컨디셔닝|트라이아웃|대회 뒤)/.test(i.label));
  if (ev) return ev.label;
  const i = infos[3];
  return i.optional ? i.label : `${i.label} · ${PHASE_NAMES[i.w]}`;
}
// 처방·기록 화면에서 보는 선수 (선수는 항상 본인)
function viewPid() {
  if (!can("training")) return state.myPid && state.players[state.myPid] ? state.myPid : null;
  if (state.pid && state.players[state.pid]) return state.pid;
  if (state.myPid && state.players[state.myPid]) return state.myPid;
  const ps = sortedPlayers(); return ps.length ? ps[0].id : null;
}

/* ---------- 프로그램 연결 ---------- */
const liftsOf = pid => state.lifts[pid] || [];
const LIFT_KO = { squat: "백스쿼트", rdl: "RDL", bench: "덤벨 벤치 (한 손)", hip: "힙 쓰러스트", clean: "행 파워 클린" };
const liftKey = n => ({ ...LIFT_OF, "행 파워 클린": "clean" })[String(n).trim()] || null;
// 세션 화면에서 무게를 적을 수 있는 운동 (기구·덤벨·바벨)
const LOADABLE = /바벨|덤벨|백스쿼트|고블릿|데드리프트|힙 쓰러스트|클린|스텝업|랜드마인|머신|레그 익스텐션|레그프레스/;
const NOT_LOAD = /점프|착지|등척성|외회전|손목|Y·T·W|들고 걷기|메디신볼|컨트라스트|동작 연습/;
const isLoadable = n => LOADABLE.test(n) && !NOT_LOAD.test(n);
// 무게 기준(2026-12-11): 운동마다 가장 최근 기준(본인이 넣은 1RM 또는 평소 무게 × 회, 예전 세트 기록 포함) → 추정 1RM
// 2주마다 자동 증량(5/3/1처럼 기준을 조금씩 올림): 하체 +4% · 상체 +2.5%, 12주(6번)까지. 기준을 다시 넣으면 그날부터 다시
const PROG_DAYS = 14, PROG_MAX = 6;
const LOWER_LIFT = /스쿼트|데드리프트|RDL|힙 쓰러스트|레그프레스|런지|스텝업|스플릿|클린|브리지/;
const progSteps = (from, date) => Math.min(PROG_MAX, Math.max(0, Math.floor(dDiff(date, from) / PROG_DAYS)));
const progPct = name => LOWER_LIFT.test(name || "") ? 0.04 : 0.025;
// 이름별 기준 한 줄: 가장 최근 날짜의 기록 중 추정 1RM이 가장 큰 것
function liftBase(pid, date) {
  const out = {};
  for (const l of liftsOf(pid)) {
    if (!(l.date <= date)) continue;
    const k = l.name || LIFT_KO[l.lift]; if (!k) continue;
    const v = e1rmOf(l.kg, l.reps, l.rir), o = out[k];
    if (!o || l.date > o.date || (l.date === o.date && v > o.e)) out[k] = { date: l.date, e: v, lift: l.lift || liftKey(k), kg: l.kg, reps: l.reps };
  }
  return out;
}
const progE = (b, name, date) => b.e * (1 + progPct(name) * progSteps(b.date, date));
function e1rmMap(pid, date) {
  const out = {};
  for (const [k, b] of Object.entries(liftBase(pid, date))) if (b.lift) { const v = progE(b, k, date); if (!out[b.lift] || v > out[b.lift]) out[b.lift] = v; }
  const t = latest(pid);
  if (t && t.date && t.date <= date) for (const [lk, nm] of [["squat", "백스쿼트"], ["rdl", "RDL"]]) if (!out[lk] && t[lk]) out[lk] = progE({ date: t.date, e: e1rmOf(t[lk], 5, 0) }, nm, date);
  return out;
}
function e1rmNameMap(pid, date) {
  const out = {};
  for (const [k, b] of Object.entries(liftBase(pid, date))) out[k] = progE(b, k, date);
  return out;
}
function ctxFor(p, date) {
  const h = state.health[p.id] || {};
  const d = date || iso(today());
  return {
    e1rm: e1rmMap(p.id, d), e1rmName: e1rmNameMap(p.id, d), custom: h.custom || {}, edits: state.edits.filter(e => !e.pid || e.pid === p.id),
    pick: (state.picks[p.id] || {})[d] || null,
    player: { ...p, adjust: {} }, test: (t => t && t.hsStage != null ? { hsStage: t.hsStage } : null)(latest(p.id)), // 2026-12-11: 측정 안 함 → 핸드스탠드 단계만
    weight: p.weight,
  };
}
// 그 주 흐름: 고른 것에 따라 남은 날 권장가 바뀜 (선수·주마다 계산, 다시 그릴 때 새로)
const flowCache = new Map();
function flowFor(pid, date) {
  const mon = mondayOf(date), k = pid + mon;
  if (!flowCache.has(k)) {
    const picks = state.picks[pid] || {};
    flowCache.set(k, weekFlow(DAYS.map((_, d) => { const dt = dAdd(mon, d), i = infoFor(pid, dt); return { slot: i.slot, base: i.baseSlot, off: !!i.teamOff, pick: picks[dt] || null, event: !!i.weekEvent }; })));
  }
  return flowCache.get(k)[dDiff(date, mon)];
}
// 그 주 볼 연습 날 수(정규 훈련 · 교류전) → 3번 이상이면 하체 날 점프 줄임 (2026-11-29)
const ballDaysOf = (pid, date) => { const mon = mondayOf(date); return DAYS.filter((_, d) => { const i = infoFor(pid, dAdd(mon, d)); return (i.slot === "team" && !i.teamOff) || i.slot === "friendly"; }).length; };
const planOn = (p, date) => planForDay(ctxFor(p, date), { ...infoFor(p.id, date), flow: flowFor(p.id, date), ballDays: ballDaysOf(p.id, date) });
const teamPlanOn = date => planForDay({ player: {}, edits: state.edits.filter(e => !e.pid) }, infoOn(date));
const playerOf = pid => pid && state.players[pid] ? { id: pid, ...state.players[pid] } : null;

/* ---------- 공통 조각 ---------- */
const chipsHtml = list => list.length ? `<div class="chips">${list.map(([c, t]) => `<span class="chip ${c}">${esc(t)}</span>`).join("")}</div>` : "";
const emptyLine = t => `<p class="empty-line">${t}</p>`;
const SHORT = { "플라이오메트릭 + 하체 근력": "하체", "상체·엉덩이·코어": "상체", "활성화 30분": "활성화", "정규 훈련": "훈련", "맨몸 상체·코어": "맨몸", "맨몸 하체·균형": "맨몸", "완전 휴식": "휴식", "대회": "대회", "대회 전날": "전날", "회복": "회복", "트라이아웃": "트라이", "고르기": "선택", "교류전": "교류전", };
function weeksHtml(mon) {
  const now = thisMon();
  return `<div class="wnav" role="group" aria-label="주">
    <button class="btn" type="button" data-act="week" data-m="${dAdd(mon, -7)}" aria-label="이전 주">‹</button>
    <div class="wcur"><b>${md(parseD(mon))}–${md(parseD(dAdd(mon, 6)))}${mon === now ? ' <i class="dot" title="이번 주"></i>' : ""}</b><span>${esc(weekLabel(mon))}</span></div>
    ${mon !== now ? `<button class="btn link small nav-now" type="button" data-act="week" data-m="${now}">이번 주</button>` : ""}
    <button class="btn" type="button" data-act="week" data-m="${dAdd(mon, 7)}" aria-label="다음 주">›</button></div>`;
}
// act: "day" (프로그램 화면 안에서 요일 바꾸기) 또는 "openday" (홈에서 프로그램 화면으로)
function daysHtml(mon, sel, planOf, act = "day", doneDates = new Set()) {
  const t = iso(today());
  return `<div class="days" role="group" aria-label="요일">${DAYS.map((lab, d) => {
    const date = dAdd(mon, d), plan = planOf(date);
    const cls = ["rest", "recover"].includes(plan.slot) ? "rest" : ["match", "prep", "tryout"].includes(plan.slot) ? "cup" : plan.slot === "team" ? "team" : "gym";
    return `<button type="button" class="day ${cls}${plan.optional ? " opt" : ""}" data-act="${act}" data-m="${mon}" data-d="${d}" aria-pressed="${sel === d}">
      <span class="dw">${lab}</span><span class="dt">${md(parseD(date))}</span><span class="kd">${esc(SHORT[plan.kind] || plan.kind)}</span>${doneDates.has(date) ? '<span class="ok" title="기록함">✓</span>' : ""}${date === t ? '<span class="tdy">오늘</span>' : ""}</button>`;
  }).join("")}</div>`;
}
// 완료율 5단계
const DONE_OPTS = [["all", "100%", 1], ["most", "75%", 0.75], ["part", "50%", 0.5], ["little", "25%", 0.25], ["none", "0%", 0]];
const doneVal = c => (DONE_OPTS.find(x => x[0] === c) || [0, 0, 0])[2];
const doneTxt = c => (DONE_OPTS.find(x => x[0] === c) || [0, ""])[1];
const doneSelect = (id, cur = "all") => `<select id="${id}">${DONE_OPTS.map(([v, l]) => `<option value="${v}" ${v === cur ? "selected" : ""}>${l}</option>`).join("")}</select>`;
function playerPicker(pid) {
  if (!can("training")) return "";
  return `<label class="fl picker">선수<select id="pp-select">${["plan", "train"].includes(state.view) ? `<option value="__team" ${pid === "__team" ? "selected" : ""}>공통 운동만 보기</option>` : ""}${sortedPlayers().map(x => `<option value="${esc(x.id)}" ${x.id === pid ? "selected" : ""}>${esc(x.name)} · ${esc(posTxt(x))}</option>`).join("")}</select></label>`;
}
function myName() {
  const p = (state.myPid && state.players[state.myPid]) || state.selfPlayer;
  return p && p.name ? p.name : (state.email || "").split("@")[0];
}
// 같은 내용이면 DOM을 건드리지 않음 (다시 그릴 때 깜빡임·잔상·불필요한 레이아웃 계산 줄이기)
const setHtml = (el, html) => { if (el && el._h !== html) { el.innerHTML = html; el._h = html; } };
function header() {
  document.getElementById("today").textContent = longDate(today());
  const nm = nextMajor(events(), iso(today()));
  const d = nm ? daysBetween(parseD(nm.start), today()) : null;
  setHtml(document.getElementById("dday"), !nm ? "" : d > 0 ? `<span class="dd-n">${esc(nm.name)}</span> <strong>D-${d}</strong>` : `<span class="dd-n">${esc(nm.name)}</span> <strong>${d === 0 ? "D-DAY" : "대회 중"}</strong>`);
  const who = document.getElementById("who");
  const roleKo = (state.titles || []).length ? titlesKo(titlesOf(state)) : state.coach ? "관리자" : state.role === "player" ? "선수" : "";
  const modeBtn = state.staff && state.loaded ? `<button class="btn mode ${state.admin ? "" : "on"}" type="button" data-act="rolepick" title="화면 보기">${VIEW_LABEL(state.viewAs)} 화면 ▾</button>` : "";
  setHtml(who, state.session ? `<span>${esc(myName())}${roleKo ? " " + roleKo : ""}</span>${modeBtn}<button class="btn link" type="button" data-act="logout">로그아웃</button>` : "");
  const ready = state.session && state.role && state.role !== "pending" && !state.offline && !needsSelfReg();
  document.getElementById("menuBtn").hidden = !ready; document.getElementById("setBtn").hidden = !ready;
  if (!state.session || !state.role || state.role === "pending" || state.offline || needsSelfReg()) { setHtml(document.getElementById("tabs"), ""); document.getElementById("tabs")._key = ""; document.getElementById("tabbar").hidden = true; document.body.classList.remove("has-bar"); return; }
  const secKey = SECTION_OF[state.view], sec = SECTIONS[secKey];
  const nav = document.getElementById("tabs"), bar = document.getElementById("tabbar");
  // 아래 탭 (휴대폰): 훈련 · 피지컬 · 홈(가운데) · 일정 · 대회. 한 번 만들고, 그다음엔 고른 칸 표시만 바꿈 (깜빡임 없음)
  const onOf = v => (SECTION_OF[state.view] || "home") === (SECTION_OF[v] || "home");
  const bt = (v, k, label, cls = "") => `<button type="button" class="bt ${cls} ${onOf(v) ? "on" : ""}" data-act="view" data-v="${v}" ${onOf(v) ? 'aria-current="page"' : ""}><span class="bi">${svg(k)}</span><span>${label}</span></button>`;
  softHead(sec);
  if (bar._built) {
    for (const b of bar.querySelectorAll(".bt")) { const on = onOf(b.dataset.v); b.classList.toggle("on", on); if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); }
  } else {
    const adm = secViews(SECTIONS.admin);
    bar.innerHTML = (bt("home", "home", "홈") + bt("season", "schedule", "일정") + bt("practice", "ball", "훈련") + bt("video", "video", "영상") + bt("cup", "trophy", "대회") + bt("scout", "chart", "전력분석") + (adm.length ? bt(adm[0][0], "admin", "관리") : "")).replace(/(<button type="button" class="bt [^]*?<\/button>)/g, `<div class="nav-i">$1<div class="nav-dd" role="menu"></div></div>`); // 새 틀: 앱 아래 탭 · 웹 위 메뉴(마우스를 올리면 아래로 펼침), 순서는 예전 그대로
    bar._built = true;
  }
  navDd(bar);
  bar.hidden = false; document.body.classList.add("has-bar");
  // 전력분석 목록(경기 · 시즌 · 리포트)도 다른 메뉴처럼 위 화면 탭으로(2026-12-11, 본문 밑줄 탭과 두 줄로 겹치지 않게). 경기 안에 들어가면 없음
  const scList = secKey === "analysis" && state.view === "scout" && !state.scoutId && !sc().live;
  const vs = scList ? SC_NAV : sec ? secViews(sec) : [], curK = scList ? ({ live: "match", opp: "report" }[sc().ltab] || sc().ltab || "match") : tabOf(state.view);
  if (!sec || vs.length < 2) { setHtml(nav, ""); nav._key = ""; nav.hidden = true; return; }
  nav.hidden = false;
  const key = secKey + "|" + vs.map(v => v[0] + v[1]).join(",");
  if (nav._key === key) {
    // 같은 섹션: 버튼은 그대로 두고 고른 탭만 바꿈 → 흰 칸이 부드럽게 미끄러짐
    for (const b of nav.querySelectorAll(".seg-tab")) { const on = (b.dataset.v || b.dataset.k) === curK; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); }
    placeThumb(nav, true);
  } else {
    nav.innerHTML = `<div class="seg" role="tablist"><span class="seg-thumb"></span>${vs.map(([k, l]) => `<button type="button" class="seg-tab ${curK === k ? "on" : ""}" role="tab" aria-selected="${curK === k}" ${scList ? `data-act="scltab" data-k="${k}"` : `data-act="view" data-v="${k}"`}>${l}</button>`).join("")}</div>`;
    nav._key = key; nav._h = null;
    placeThumb(nav, false);
  }
}

// 홈 큰 날짜가 위로 사라지면 머리띠에 작게 (큰 제목 접힘)
function heroTitle() {
  const t = document.getElementById("ltitle"); if (!t) return;
  if (state.view !== "home") { document.documentElement.classList.remove("hero-gone"); return; }
  const h = document.querySelector("main .hh-d"), gone = !!h && h.getBoundingClientRect().bottom < 56, v = gone ? h.textContent : "";
  if (t.textContent !== v) t.textContent = v;
  document.documentElement.classList.toggle("hero-gone", gone);
}
// 새 틀: 머리띠 큰 제목(섹션 이름, 스크롤하면 작아짐) · 설정 대신 내 등번호(없으면 이름 첫 글자) 동그라미
function softHead(sec) {
  const brand = document.querySelector("header.top .brand"); if (!brand) return;
  let t = document.getElementById("ltitle");
  if (!t) { t = document.createElement("h2"); t.id = "ltitle"; brand.querySelector(".home-link").after(t);
    addEventListener("scroll", () => { document.documentElement.classList.toggle("scrolled", scrollY > 8); heroTitle(); }, { passive: true }); }
  t.textContent = state.view === "home" ? "" : sec ? sec.label : "";
  document.documentElement.dataset.sec = SECTION_OF[state.view] || "home"; // 메뉴마다 색 포인트(--sec)
  // 동그라미: 등번호가 있으면 등번호(등번호 글꼴), 없으면(매니저 등) 이름 첫 글자
  const sb = document.getElementById("setBtn"), mp = (state.myPid && state.players[state.myPid]) || state.selfPlayer,
    no = mp && mp.number != null && mp.number !== "" ? String(mp.number) : "", ch = no || (myName() || "?").slice(0, 1);
  if (sb && sb.dataset.av !== ch) { sb.dataset.av = ch; sb.innerHTML = `<span class="av${no ? " no" : ""}">${esc(ch)}</span>`; sb.title = no ? `${myName()} · ${no}번` : myName(); }
  // 오른쪽 위: 화면 보기 · 밝기 · 이름 동그라미 한 줄
  let act = document.getElementById("shAct");
  if (!act && sb) { act = document.createElement("div"); act.id = "shAct"; act.className = "sh-act"; act.innerHTML = `<span id="shView"></span>`;
    act.append(document.querySelector("header.top .theme-btn"), sb); document.querySelector("header.top .top-row").after(act);
    act.insertAdjacentHTML("beforeend", `<button class="btn am-btn" id="amBtn" type="button" data-act="amenu" aria-label="메뉴" aria-expanded="false"><span></span><span></span></button>`); // 휴대폰: apple.com처럼 두 줄 메뉴 버튼
    const ta = document.createElement("div"); ta.id = "tabAct"; ta.className = "tab-act"; document.getElementById("tabs").after(ta); }
  if (act) setHtml(document.getElementById("shView"), state.staff && state.loaded ? `<button class="btn mode sh-view" type="button" data-act="rolepick" title="화면 보기">${esc(VIEW_LABEL(state.viewAs))}<span class="shv-x"> 화면</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>` : "");
}
// 새 틀 웹 위 메뉴(가운데): 마우스를 올리거나 누르면 그 메뉴의 화면들이 아래 판에 가로 한 줄로 펼쳐짐(apple.com처럼). 전력분석은 안의 탭을 펼침
function navDd(bar) {
  for (const it of bar.querySelectorAll(".nav-i")) {
    const b = it.querySelector(".bt"), sk = SECTION_OF[b.dataset.v], sec = SECTIONS[sk], vs = sec ? secViews(sec) : [];
    // 전력분석은 화면 하나라 그 안의 탭(경기 · 실시간 · 시즌 · 팀별 · 리포트)을 펼침
    const items = sk === "analysis" ? SC_NAV.map(([k, l]) => `<button type="button" class="dd-it ${state.view === "scout" && sc().ltab === k ? "on" : ""}" role="menuitem" data-act="navsc" data-k="${k}"><b>${l}</b></button>`)
      : vs.length < 2 ? [] : vs.map(([v, l]) => `<button type="button" class="dd-it ${tabOf(state.view) === v ? "on" : ""}" role="menuitem" data-act="view" data-v="${v}"><b>${l}</b></button>`);
    if (!items.length) { delete b.dataset.dd; setHtml(it.querySelector(".nav-dd"), ""); continue; }
    b.dataset.dd = "1"; b.setAttribute("aria-haspopup", "menu");
    setHtml(it.querySelector(".nav-dd"), `<div class="dd-in"><div class="dd-list">${items.join("")}</div></div>`); // 메뉴 이름 · 설명 없이 화면 이름만 가로 한 줄
  }
}
const SC_NAV = [["match", "경기"], ["season", "시즌"], ["report", "리포트"]]; // 2026-12-11: 실시간 → 경기 목록에, 팀별 → 리포트 아래
const navWide = () => matchMedia("(min-width: 1024px)").matches;
// 닫기: 판은 스르륵 접힘(CSS). cut = 옆 메뉴로 옮길 때라 예전 판은 움직임 없이 바로 치움
function navClose(cut) { for (const x of document.querySelectorAll(".nav-i.open")) { x.classList.toggle("cut", !!cut); if (!cut) x.classList.remove("sw"); x.classList.remove("open"); } }
// 웹 위 메뉴: 마우스를 메뉴 이름에 올리면 펼치고(처음엔 살짝 늦게, 이미 열려 있으면 바로 바꿈), 메뉴 · 판 밖으로 나가면 0.3초 뒤 닫음. 판 위에 있는 동안은 계속 열림(apple.com처럼)
let navT = 0;
// 펼친 판을 열어 두는 곳 = 메뉴 이름(.bt) 위 또는 펼친 판(.nav-dd, 위 틈 다리 포함) 위. 머리띠의 빈 곳 · 본문 · 창 밖으로 나가면 바로(0.15초) 닫힘
// 메뉴끼리 옮길 땐 판을 닫았다 다시 여는 게 아니라 판은 그대로 두고 안의 글자만 바뀜(.sw: 판 등장 움직임 없음)
function navHover(ev) {
  if (!navWide() || !matchMedia("(hover: hover)").matches) return;
  const tb = document.getElementById("tabbar"), open = document.querySelector(".nav-i.open");
  if (!tb) return;
  const bt = tb.contains(ev.target) ? ev.target.closest(".nav-i > .bt") : null;
  if (!bt && !(open && ev.target.closest(".nav-i.open > .nav-dd"))) { clearTimeout(navT); if (open) navT = setTimeout(navClose, 150); return; }
  clearTimeout(navT);
  if (!bt || tb.classList.contains("nohover")) return;
  const it = bt.parentElement; if (it.classList.contains("open")) return;
  if (!bt.dataset.dd) { if (open) navT = setTimeout(navClose, 150); return; }
  if (open) navSwap(it); else navT = setTimeout(() => navSwap(it), 120);
}
function navSwap(it) { const sw = !!document.querySelector(".nav-i.open"); navClose(sw); it.classList.remove("cut"); it.classList.toggle("sw", sw); it.classList.add("open"); }
document.addEventListener("mouseover", navHover);
document.documentElement.addEventListener("mouseleave", () => { clearTimeout(navT); if (document.querySelector(".nav-i.open")) navT = setTimeout(navClose, 150); });
// 새 틀 휴대폰 메뉴(iPhone 사파리의 apple.com처럼): 오른쪽 위 두 줄 버튼 → 화면 전체에 큰 글씨 메뉴, 화면이 여럿인 메뉴는 누르면 옆으로 밀려 들어가 그 화면들(‹ 뒤로)
const AM_SECS = [["home", null, "홈"], ["season", "schedule"], ["practice", "practice"], ["video", "video"], ["cup", "cup"], ["scout", "analysis"], ["roster", "admin"]];
function amItems(sk) {
  if (sk === "analysis") return SC_NAV.map(([k, l]) => `<button type="button" class="am-it ${state.view === "scout" && sc().ltab === k ? "on" : ""}" data-act="navsc" data-k="${k}">${l}</button>`);
  return secViews(SECTIONS[sk]).map(([v, l]) => `<button type="button" class="am-it ${tabOf(state.view) === v ? "on" : ""}" data-act="view" data-v="${v}">${l}</button>`);
}
function amRender(sk, dir) {
  const el = document.getElementById("amenu"); if (!el) return;
  if (dir) el.dataset.dir = dir; else delete el.dataset.dir; // in = 하위 메뉴로(오른쪽에서) · back = 뒤로(왼쪽에서)
  const list = sk ? `<div class="am-sub"><button type="button" class="am-back" data-act="amsec" data-s="" aria-label="뒤로">‹</button><span class="am-h">${esc(SECTIONS[sk].label)}</span><div class="am-list">${amItems(sk).join("")}</div></div>`
    : `<div class="am-list">${AM_SECS.map(([v, k, l]) => { if (!k) return `<button type="button" class="am-it ${state.view === "home" ? "on" : ""}" data-act="view" data-v="home">${l}</button>`;
        const n = k === "analysis" ? 2 : secViews(SECTIONS[k]).length; if (!n) return "";
        const on = SECTION_OF[state.view] === k;
        return n > 1 ? `<button type="button" class="am-it ${on ? "on" : ""}" data-act="amsec" data-s="${k}">${SECTIONS[k].label}<span class="am-go" aria-hidden="true">›</span></button>` : `<button type="button" class="am-it ${on ? "on" : ""}" data-act="view" data-v="${secViews(SECTIONS[k])[0][0]}">${SECTIONS[k].label}</button>`; }).join("")}</div>`;
  el.querySelector(".am-body").innerHTML = list; el.dataset.lv = sk ? "1" : "0";
}
function amOpen(on) {
  let el = document.getElementById("amenu");
  if (!el) { document.body.insertAdjacentHTML("beforeend", `<div class="amenu" id="amenu" hidden role="dialog" aria-label="메뉴"><div class="am-body"></div></div>`); el = document.getElementById("amenu"); }
  const root = document.documentElement, b = document.getElementById("amBtn");
  clearTimeout(amT); el.onanimationend = null;
  if (on) { el.classList.remove("am-closing"); root.classList.remove("am-closing"); amRender(null); el.hidden = false; root.classList.add("am-open"); document.body.classList.add("noscroll"); }
  else {
    if (el.hidden || el.classList.contains("am-closing")) return;
    // 닫기: 바로 없애지 않고 글자 → 판 순서로 스르륵 접은 뒤 숨김(움직임 줄이기면 바로)
    const done = () => { clearTimeout(amT); el.onanimationend = null; el.hidden = true; el.classList.remove("am-closing"); root.classList.remove("am-open", "am-closing"); };
    document.body.classList.remove("noscroll");
    if (reduceMotion()) done();
    else { el.classList.add("am-closing"); root.classList.add("am-closing"); el.onanimationend = e => { if (e.target === el) done(); }; amT = setTimeout(done, 500); }
  }
  if (b) b.setAttribute("aria-expanded", on);
}
let amT = 0;
// 화면 맨 위 제목이 바로 위 탭 이름과 같으면(대회 | 대회, 영상 → "영상") 눈에는 숨김 (읽어 주기 · 옆 버튼은 그대로)
function dupTitle(main) {
  const slot = document.getElementById("tabAct"); if (slot) slot.replaceChildren();
  const sec = SECTIONS[SECTION_OF[state.view]], vs = sec ? secViews(sec) : []; if (vs.length < 2) return;
  const lab = (vs.find(v => v[0] === tabOf(state.view)) || [])[1], h = main.querySelector(":scope > section.sec:first-of-type > .sec-head > :is(h2, h3), :scope > section.sec:first-of-type > h2");
  const t = h && h.textContent.trim(); if (!(t && (t === lab || t === sec.label))) return;
  h.classList.add("vh");
  // 새 틀 웹: 제목이 숨으면 그 줄의 '+ 영상 추가' 같은 버튼은 위 칩 줄 오른쪽으로 (빈 줄을 만들지 않음). 휴대폰은 오른쪽 아래 둥근 버튼(CSS)
  const hd = h.parentElement; if (!hd.classList.contains("sec-head")) return;
  if (hd.children.length === 1) return hd.classList.add("to-head"); // 숨은 제목뿐인 줄은 통째로 숨김
  if (!slot || !matchMedia("(min-width: 1024px)").matches) return;
  slot.append(...[...hd.children].filter(x => x !== h)); hd.classList.add("to-head");
}
// 위 탭 줄 왼쪽 섹션 이름: 누르면 다른 섹션으로 (휴대폰 = 다이얼, 넓은 화면 = 전체 메뉴)
// 하위 탭 밑의 흰 칸: 위치는 다음 프레임에 한 번만 잼 (그리는 도중에 강제로 레이아웃을 계산하지 않음)
function placeThumb(nav, animate) {
  requestAnimationFrame(() => {
    const on = nav.querySelector(".seg-tab.on"), th = nav.querySelector(".seg-thumb");
    if (!on || !th) return;
    if (!animate) th.style.transition = "none";
    th.style.width = on.offsetWidth + "px"; th.style.transform = `translateX(${on.offsetLeft}px)`;
    if (!animate) requestAnimationFrame(() => { th.style.transition = ""; });
  });
}
/* ---------- 훈련 계획 (주장·훈련 담당이 설계, 모두 봄) ---------- */
// 그날 정규 훈련 길이(분, 18:00–22:00 = 240)
const prOpen = date => isTeamDay(infoOn(date)) ? null : opensOn(date)[0] || null; // 자율 훈련 날(정규 훈련 · 교류전 아님)
const prSpan = date => { const o = prOpen(date), t = o && o.start ? { start: o.start, end: o.end } : teamTimeOn(date), m = x => { const r = String(x || "").match(/(\d{1,2}):(\d{2})/); return r ? Number(r[1]) * 60 + Number(r[2]) : null; }; const a = m(t.start), b = m(t.end); return a != null && b != null && b > a ? b - a : 240; };
// 기본 틀을 그날 훈련 시간에 꽉 맞춤: 모자라거나 넘치는 분은 게임형 블록(마지막 드릴)에서 늘리고 줄임
const prFit = (blocks, date) => { const span = prSpan(date), tot = blocks.reduce((a, b) => a + (Number(b.minutes) || 0), 0), g = blocks.find(b => b.title === "게임형") || blocks.at(blocks.length > 1 && /마무리/.test(blocks.at(-1).title) ? -2 : -1); if (!g || span === tot) return blocks; const add = Math.max(10 - (Number(g.minutes) || prMin(g)), span - tot); g.minutes = (Number(g.minutes) || prMin(g)) + add; const gg = (g.groups || [])[0], dr = gg && (gg.drills || []).at(-1); if (dr) dr.m = Math.max(5, (Number(dr.m) || 0) + add); return blocks; };
const prMin = b => (b.groups || []).reduce((mx, g) => Math.max(mx, (g.drills || []).reduce((a, d) => a + (Number(d.m) || 0), 0)), 0);
// 훈련 계획 날: 정규 훈련 + 자율 훈련
function practiceDays() { const t = iso(today()), out = teamDays(dAdd(t, -7), 35).filter(x => x.i.slot === "team");
  for (let k = 0; k < 35; k++) { const d = dAdd(t, k - 7); if (!out.some(x => x.date === d) && prOpen(d)) out.push({ date: d, i: infoOn(d), open: prOpen(d) }); }
  for (let k = 0; k < 35; k++) { const d = dAdd(t, k - 7); if (!out.some(x => x.date === d) && (state.practice[d] || {}).notion) out.push({ date: d, i: infoOn(d), open: null }); } // 노션 훈련 날(정규 · 자율 훈련 아닌 날도)
  return out.sort((a, b) => a.date.localeCompare(b.date)); }
// 합동 자율 훈련 날: 우리 계획이 없으면 다른 팀이 공개한 계획
const jointPlan = date => { const o = prOpen(date); return o && o.joint ? (state.jointPlans || {})[date] || null : null; };
function prDateNow() {
  const t = iso(today()), days = practiceDays();
  if (state.prDate && (days.some(d => d.date === state.prDate) || state.practice[state.prDate])) return state.prDate;
  return (days.find(d => d.date >= t) || days.at(-1) || {}).date || null;
}
function viewPractice() {
  const days = practiceDays(), date = prDateNow(), canEd = can("practice");
  nsSync();
  let edit = canEd && state.prEdit;
  if (!date) return emptyLine("앞으로 훈련 날 없음");
  const jp = !state.practice[date] && jointPlan(date), plan = state.practice[date] || jp || null, me = playerOf(state.myPid), info = infoOn(date), op = prOpen(date);
  if (jp) edit = false;
  // 날짜 띠: 피지컬 요일 띠와 같은 모양(요일 위 · 날짜 아래 · 계획 있으면 아래 띠 · 고른 날은 파랑)
  const t = iso(today());
  const chips = `<div class="pr-days">${days.map(d => `<button type="button" class="pr-day ${d.date === date ? "on" : ""} ${d.date < t ? "past" : ""} ${state.practice[d.date] ? "has" : ""}" data-act="prday" data-d="${d.date}" aria-pressed="${d.date === date}"><span>${DOW_KO[parseD(d.date).getDay()]}</span><b>${md(parseD(d.date))}</b>${d.date === t ? '<span class="tdy">오늘</span>' : ""}</button>`).join("")}</div>`;
  const right = canEd && jp ? `<button class="btn small" type="button" data-act="prnew" data-k="joint">복사해서 편집</button>` : canEd && plan ? `${edit ? `<label class="check"><input type="checkbox" data-act="prpub" ${plan.published ? "checked" : ""}> 선수에게 공개</label>` : ""}<button class="btn ${edit ? "primary" : ""} small" type="button" data-act="predit">${edit ? "완료" : "편집"}</button>` : "";
  // 장소는 계획이 있으면 아래 'N개 블록' 줄로(날짜 줄이 휴대폰에서 두 줄로 넘어가지 않게)
  const place = !plan ? "" : op ? op.place : info.slot === "friendly" ? "" : TRAIN_PLACE, noPlace = s => place ? s.split(" · ").filter(x => x !== place).join(" · ") : s;
  const head = dayHead(date, (plan && plan.title) || "훈련 계획", right, noPlace(op ? openLabel(op) + (jp ? ` · ${jp.team === "women" ? "여자부" : "남자부"} 계획` : "") : tdLabel(info)));
  if (!plan) return `${chips}<section class="sec dayv">${head}
    ${canEd ? `<div class="panel pr-empty"><p>훈련 계획 없음</p><div class="row"><button class="btn primary" type="button" data-act="prnew" data-k="tpl">기본 틀로 시작</button>${Object.keys(state.practice).some(d => d < date) ? `<button class="btn" type="button" data-act="prnew" data-k="copy">지난 훈련 복사</button>` : ""}<button class="btn" type="button" data-act="prnew" data-k="blank">빈 계획</button></div>
      </div>` : emptyLine("훈련 계획 미공개")}</section>`;
  const total = plan.blocks.reduce((a, b) => a + (Number(b.minutes) || prMin(b)), 0);
  // 보기: 시작 시각이 붙은 흐름(18:00 → 18:20 …)
  const m0 = (plan.start || (op && op.start) || info.teamTime || "18:00").match(/(\d{1,2}):(\d{2})/) || [0, 18, 0];
  let clock = Number(m0[1]) * 60 + Number(m0[2]);
  const hhmm = x => `${Math.floor(x / 60) % 24}:${String(x % 60).padStart(2, "0")}`;
  const blocks = plan.blocks.map((b, bi) => {
    const at = hhmm(clock); clock += Number(b.minutes) || prMin(b);
    const groups = b.groups || [];
    const gHtml = groups.map((g, gi) => {
      const mine = me && g.pos && g.pos.length && posAll(me).some(x => g.pos.includes(x));
      const drills = (g.drills || []).map((d, di) => edit
        ? `<div class="box"><span class="bn">${esc(d.n)}</span><span class="br">${d.m ? d.m + "분" : ""}</span><button type="button" class="bx" data-act="prdrop" data-b="${bi}" data-g="${gi}" data-i="${di}" aria-label="${esc(d.n)} 제외">✕</button></div>`
        : `<li ${drillOf(d.n) ? `class="tap" data-act="drinfo" data-n="${esc(d.n)}" role="button" tabindex="0"` : ""}><span class="nm">${esc(d.n)}${d.note ? `<span class="small muted"> · ${esc(d.note)}</span>` : ""}${prWho(d)}</span><span class="rx">${d.m ? d.m + "분" : ""}</span></li>`).join("");
      return `<div class="pr-grp ${mine ? "mine" : ""}">${groups.length > 1 || (g.pos && g.pos.length) ? `<div class="pr-gname">${esc(g.name || "그룹")}${mine ? ` <span class="tag-in">내 포지션</span>` : ""}</div>` : ""}
        ${edit ? `<div class="boxes">${drills}<button type="button" class="box add-box" data-act="prdrill" data-b="${bi}" data-g="${gi}">＋ 드릴 추가</button></div>` : drills ? `<ul class="pr-drills">${drills}</ul>` : plan.notion ? "" : `<ul class="pr-drills"><li class="small muted">드릴 없음</li></ul>`}</div>`;
    }).join("");
    if (!edit) return `<li class="pr-blk tl ${groups.length > 1 ? "split-blk" : ""}"><span class="tl-t num">${at}</span><div class="tl-b">
      <div class="pr-bh"><b>${esc(b.title)}</b><span class="small muted">${Number(b.minutes) || prMin(b)}분${groups.length > 1 ? " · 포지션별" : ""}</span></div>
      <div class="pr-groups">${gHtml}</div></div></li>`;
    return `<section class="pr-blk ${groups.length > 1 ? "split-blk" : ""}">
      <div class="pr-bh"><span class="pr-no">${bi + 1}</span><b>${esc(b.title)}</b><span class="small muted">${Number(b.minutes) || prMin(b)}분${groups.length > 1 ? " · 포지션별 동시에" : ""}</span>
        ${edit ? `<span class="pr-ctl"><button type="button" class="btn link small" data-act="prblk" data-b="${bi}">수정</button><button type="button" class="btn link small" data-act="prmove" data-b="${bi}" data-d="-1" ${bi ? "" : "disabled"} aria-label="위로">↑</button><button type="button" class="btn link small" data-act="prmove" data-b="${bi}" data-d="1" ${bi < plan.blocks.length - 1 ? "" : "disabled"} aria-label="아래로">↓</button></span>` : ""}</div>
      <div class="pr-groups">${gHtml}</div></section>`;
  }).join("");
  return `${chips}<section class="sec dayv">${head}
    ${edit ? `<form class="f panel pr-meta" id="prMetaForm" data-d="${date}"><div class="fields"><label class="fl">제목<input id="pr-title" maxlength="60" value="${esc(plan.title)}" placeholder="예: 리시브 집중"></label><label class="fl wide">목표<input id="pr-goal" maxlength="200" value="${esc(plan.goal)}" placeholder="예: 서브 리시브 A패스 60% 이상"></label></div><div class="row"><button class="btn" type="submit">저장</button><button class="btn link small danger" type="button" data-act="prwipe">계획 지우기</button></div></form>`
      : `${plan.goal ? `<p class="pr-goal"><span>목표</span>${esc(plan.goal)}</p>` : ""}`}
    <p class="small muted pr-meta-line">${place ? `${esc(place)} · ` : ""}${plan.blocks.length}개 블록 · 약 ${total}분${plan.published === false ? " · 선수에게 아직 안 보임" : ""}</p>
    ${canEd && !jp && (info.slot === "team" || op) && total !== prSpan(date) ? `<p class="pr-gap">${hhmm(clock)} 종료 · ${hhmm(clock + prSpan(date) - total)}까지 ${total < prSpan(date) ? `${prSpan(date) - total}분 남음` : `${total - prSpan(date)}분 초과`}${total < prSpan(date) && edit ? `<button type="button" class="btn link small" data-act="prfit">게임으로 채우기</button>` : ""}</p>` : ""}
    ${edit ? `<div class="pr-list">${blocks || emptyLine("블록 없음")}</div>` : blocks ? `<ol class="pr-tl">${blocks}<li class="tl-end"><span class="tl-t num">${hhmm(clock)}</span><span class="small muted">끝</span></li></ol>` : emptyLine("블록 없음")}
    ${state.videos.filter(v => v.date === date).map(v => vidCard(v, state.vidOpen === v.id)).join("")}
    ${me && date <= iso(today()) ? `<button class="btn" type="button" data-act="notego" data-d="${date}">이날 훈련 노트 쓰기</button>` : ""}
    ${edit ? `<button class="btn add" type="button" data-act="prblk" data-b="new">＋ 블록 추가</button>` : ""}
  </section>`;
}
async function prSave(date, fn) {
  const cur = state.practice[date] ? JSON.parse(JSON.stringify(state.practice[date])) : { title: "", goal: "", blocks: [], published: true };
  const next = fn(cur) || cur;
  try {
    ok(await sb.from("practice_plans").upsert({ team_id: TEAM.id, date, title: next.title || null, goal: next.goal || null, blocks: next.blocks, published: next.published !== false, ...prApp(next), updated_at: new Date().toISOString() }));
    if (next.notion) next.nAt = prApp(next).notion_at;
    state.practice[date] = next; state.dirty = false; render(); return true;
  } catch (e) { toast(failMsg(e)); return false; }
}
function openPrBlock(bi) {
  const date = prDateNow(), plan = state.practice[date] || { blocks: [] }, b = bi === "new" ? null : plan.blocks[Number(bi)];
  const split = b ? (b.groups || []).length > 1 : false;
  const el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${b ? "블록 수정" : "블록 추가"}</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <form class="f" id="prBlockForm" data-b="${bi}" data-close="1"><div class="fields">
      <label class="fl wide">이름<input id="pb-title" required maxlength="40" value="${esc(b ? b.title : "")}" placeholder="예: 서브 · 서브 리시브"></label>
      <label class="fl">시간 (분)<input id="pb-min" type="number" inputmode="numeric" min="0" max="240" value="${esc(b ? b.minutes ?? "" : "")}"></label>
      <label class="fl">누가<select id="pb-split"><option value="all" ${split ? "" : "selected"}>공통 (다 같이)</option><option value="pos" ${split ? "selected" : ""}>포지션별 (나눠서 동시에)</option></select></label>
    </div><div class="row"><button class="btn primary" type="submit">${b ? "저장" : "추가"}</button></div>
    </form>`;
  if (b) addDelZone(`data-act="prbdel" data-b="${esc(bi)}"`, "블록 삭제");
  el.hidden = false; document.body.classList.add("noscroll");
}
function openPrDrill(bi, gi) {
  const el = document.getElementById("sheet"), cats = [...new Set(DRILL_LIB.map(x => x.c))];
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>드릴 추가</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <form class="f" id="prDrillForm" data-b="${bi}" data-g="${gi}" data-close="1">
      <div class="fields"><label class="fl wide">드릴<input id="pd-name" required maxlength="60" placeholder="목록에서 고르거나 직접 쓰기"></label><label class="fl">시간 (분)<input id="pd-min" type="number" inputmode="numeric" min="0" max="120"></label><label class="fl wide">메모<input id="pd-note" maxlength="80" placeholder="예: 리시브 A패스만 카운트"></label></div>
      <div id="pd-info"></div>
      <div class="row"><button class="btn primary" type="submit">추가</button></div>
    </form>
    <input id="pd-q" class="bx-q" placeholder="찾기 (예: 리시브, 대인, 게임)" autocomplete="off">
    <div class="lib-cats">${cats.map((c, i) => `<button type="button" class="chip sc-chip ${i ? "" : "on"}" data-act="drcat" data-c="${esc(c)}">${esc(c)}</button>`).join("")}</div>
    <div class="lib" id="dlib">${drillList(cats[0], "")}</div>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
// 드릴 설명 (방법 · 포인트) — 출처는 코드(DRILL_SRC)에만, 화면엔 안 보임 (2026-11-29)
const drillInfoHtml = x => `<div class="dr-info"><span class="small muted">${x.m}분</span>${x.how ? `<p><b>방법</b> ${esc(x.how)}</p>` : ""}${x.pt ? `<p><b>포인트</b> ${esc(x.pt)}</p>` : ""}</div>`;
function openDrillInfo(n) {
  const x = drillOf(n); if (!x) return;
  const el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${esc(x.n)}</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>${drillInfoHtml(x)}`;
  el.hidden = false; document.body.classList.add("noscroll");
}
const drillList = (cat, q) => DRILL_LIB.filter(x => q ? x.n.includes(q) : x.c === cat).map(x => `<button type="button" class="box lib-box" data-act="drpick" data-n="${esc(x.n)}" data-m="${x.m}"><span class="bn">${esc(x.n)}</span><span class="br">${x.m}분</span></button>`).join("") || `<p class="small muted">없음</p>`;
/* ---------- 영상 (유튜브 재생목록·영상, 부원만) ---------- */
const VID_CATS = { practice: "훈련", friendly: "교류전", camp: "전지훈련", match: "대회", etc: "기타" };
const ytEmbed = v => v.kind === "playlist" ? `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(v.yt)}` : `https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.yt)}`;
const ytLink = v => v.kind === "playlist" ? `https://www.youtube.com/playlist?list=${encodeURIComponent(v.yt)}` : `https://www.youtube.com/watch?v=${encodeURIComponent(v.yt)}`;
// 붙여 넣은 유튜브 주소 → { kind, yt }
function parseYt(url) {
  const u = String(url || "").trim(), list = u.match(/[?&]list=([A-Za-z0-9_-]{6,64})/), v = u.match(/(?:[?&]v=|youtu\.be\/|\/shorts\/|\/embed\/)([A-Za-z0-9_-]{6,20})/);
  if (v && !/videoseries/.test(u)) return { kind: "video", yt: v[1] };
  if (list) return { kind: "playlist", yt: list[1] };
  return null;
}
// 재생목록: 유튜브 퍼가기(videoseries)는 재생목록에 넣은 영상이 늦게 보여서, yt-latest 가 읽어 온 영상 목록(최근 것 위)으로 고른 영상을 바로 틂
// 재생목록마다 넣는 순서가 달라서(최근 것 위 / 아래) 제목의 날짜로 정렬: 26.11.19 · 2026.03.12 · 26.5.19 · 10/9
// 같은 날은 1 → 2 → 3세트 순(제목의 마지막 숫자), 날짜 없는 제목은 재생목록에서 바로 옆 영상의 날짜
const vidDate = t => { let m = String(t || "").match(/(?:^|[^\d])(?:20)?(\d{2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})(?!\d)/);
  if (m) return { d: `20${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`, rest: t.replace(m[0], " ") };
  if ((m = String(t || "").match(/(?:^|[^\d])(\d{1,2})\/(\d{1,2})(?!\d)/))) { const td = iso(new Date()), y = Number(td.slice(0, 4)), md2 = `${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`; return { d: `${`${y}-${md2}` > td ? y - 1 : y}-${md2}`, rest: t.replace(m[0], " ") }; }
  return { d: "", rest: String(t || "") }; };
const vidList = v => { const u = (state.ytUpd || {})[v.id]; if (v.kind !== "playlist" || !u || !u.items || !u.items.length) return null;
  const l = u.items.map((x, i) => { const { d, rest } = vidDate(x.t), ns = rest.match(/\d+/g); return { ...x, i, d, n: ns ? Number(ns[ns.length - 1]) : 0 }; });
  for (const x of l) if (!x.d) { const nb = [l[x.i - 1], l[x.i + 1]].find(y => y && y.d); x.d = nb ? nb.d : ""; }
  return l.sort((a, b) => b.d.localeCompare(a.d) || a.n - b.n || a.i - b.i); };
const vidSelOf = v => { const l = vidList(v); if (!l) return null; const s = (state.vidSel || {})[v.id]; return l.find(x => x.id === s) || l[0]; };
// playlist= 를 주면 유튜브는 주소의 영상이 아니라 playlist 첫 영상부터 틂(2026-11 확인) → 고른 영상을 playlist 맨 앞에도 넣음
const vidSrc = v => { const l = vidList(v), cur = vidSelOf(v); if (!cur) return ytEmbed(v); const ids = [cur.id, ...l.filter(x => x.id !== cur.id).map(x => x.id)].slice(0, 150);
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(cur.id)}?rel=0&playlist=${ids.map(encodeURIComponent).join(",")}`; };
const vidItems = v => { const l = vidList(v), cur = vidSelOf(v); return !l ? "" : `<ol class="vid-items">${l.map(x => `<li><button type="button" class="${x.id === cur.id ? "on" : ""}" data-act="vidsel" data-id="${esc(v.id)}" data-v="${esc(x.id)}">${esc(x.t || "영상")}</button></li>`).join("")}</ol>`; };
const vidMeta = v => { const u = (state.ytUpd || {})[v.id]; return `${v.kind === "playlist" ? `재생목록${u && u.count ? " " + u.count + "개" : ""}` : "영상"} · ${VID_CATS[v.cat] || ""}${u && u.updated ? ` · ${md(parseD(u.updated))} 업데이트` : v.date ? ` · ${md(parseD(v.date))}` : ""}${v.note ? ` · ${esc(v.note)}` : ""}`; };
const vidCard = (v, open) => `<article class="panel vid ${open ? "open" : ""}">
    <button type="button" class="vid-head" data-act="vidopen" data-id="${esc(v.id)}" aria-expanded="${open}"><span class="vid-ic">${svg("video")}</span><span class="vid-t"><b>${esc(v.title)}</b><span class="small muted">${vidMeta(v)}</span></span><span class="vid-chev" aria-hidden="true">›</span></button>
    ${open ? `<div class="vid-body"><div class="vid-frame"><iframe src="${vidSrc(v)}" title="${esc(v.title)}" loading="lazy" allow="autoplay; accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>${vidItems(v)}
    <div class="row vid-foot"><a class="btn link small" href="${ytLink(v)}" target="_blank" rel="noopener noreferrer">유튜브에서 열기 ↗</a>${can("video") ? `<button class="btn link small" type="button" data-act="videdit" data-id="${esc(v.id)}">수정</button>` : ""}</div></div>` : ""}
  </article>`;
let ytApi = null;
function loadYtApi() {
  if (ytApi) return ytApi;
  ytApi = new Promise(res => {
    if (window.YT && window.YT.Player) return res(window.YT);
    const t = setTimeout(() => res(null), 8000);
    window.onYouTubeIframeAPIReady = () => { clearTimeout(t); res(window.YT); };
    const sc = document.createElement("script"); sc.src = "https://www.youtube.com/iframe_api"; sc.onerror = () => { clearTimeout(t); res(null); };
    document.head.appendChild(sc);
  });
  return ytApi;
}
// 재생목록마다 유튜브 '마지막 업데이트' 날짜 (서버 함수 yt-latest) → 최근에 올라온 재생목록이 위로
// 영상 화면을 열 때마다(1분 넘었으면) · 앱으로 돌아올 때 다시 받음 — 예전엔 앱을 켤 때 한 번뿐이라 켜 둔 앱엔 새 영상이 안 보였음
let ytUpdAt = 0, ytUpdBusy = false;
// 연도: 입력 → 제목 맨 앞 해 → 유튜브 업데이트 날짜의 해. 제목은 연도로 시작
const vidYearFix = (title, year) => { const y = year || Number((String(title).match(/^(20\d\d)/) || [])[1]) || null; return { title: y && !String(title).startsWith(String(y)) ? `${y} ${title}`.slice(0, 80) : title, year: y }; };
async function vidAutoYear() {
  if (!can("video")) return;
  for (const v of state.videos) { const u = (state.ytUpd || {})[v.id]; if (v.year || !u || !u.updated) continue;
    const x = vidYearFix(v.title, Number(u.updated.slice(0, 4)));
    try { ok(await sb.from("videos").update({ year: x.year, title: x.title }).eq("id", v.id)); v.year = x.year; v.title = x.title; } catch (e) { /* 다음에 다시 */ } }
}
async function loadYtUpd(force) {
  if (ytUpdBusy || (!force && state.ytUpd && Date.now() - ytUpdAt < 60000)) return;
  ytUpdBusy = true; ytUpdAt = Date.now(); if (!state.ytUpd) state.ytUpd = {};
  try { const r = await sb.functions.invoke("yt-latest", { body: {} });
    if (r.data && r.data.playlists) { const same = JSON.stringify(r.data.playlists) === JSON.stringify(state.ytUpd); state.ytUpd = r.data.playlists; vidAutoYear();
      if (!same && state.view === "video") { if (state.vidOpen) { // 보는 영상은 그대로 두고 글자만 바꿈
          for (const h of document.querySelectorAll(".vid-head[data-id]")) { const v = state.videos.find(x => x.id === h.dataset.id), t = h.querySelector(".vid-t .small"); if (v && t) t.innerHTML = vidMeta(v); }
          const l = document.querySelector(".vid.open .vid-items"), fr = document.querySelector(".vid.open .vid-frame"), v = state.videos.find(x => x.id === state.vidOpen);
          if (v && l) l.outerHTML = vidItems(v); else if (v && fr) fr.insertAdjacentHTML("afterend", vidItems(v)); } else if (!state.dirty) render(); } }
  } catch (e) { /* 못 읽으면 추가한 순서 */ } finally { ytUpdBusy = false; }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && state.view === "video") loadYtUpd(); });
const vidKey = v => { const u = (state.ytUpd || {})[v.id], d = (u && u.updated) || v.date || ""; return (v.year ? String(v.year) : d.slice(0, 4) || "0000") + d; }; // 연도 먼저(옛 재생목록에 영상이 새로 붙어도 아래), 그다음 최근 업데이트
function viewVideo() {
  loadYtUpd();
  const cat = state.vidCat || "all", list = state.videos.filter(v => cat === "all" || v.cat === cat).map((v, i) => [v, i]).sort((a, b) => vidKey(b[0]).localeCompare(vidKey(a[0])) || a[1] - b[1]).map(x => x[0]);
  const cats = ["all", ...Object.keys(VID_CATS).filter(k => state.videos.some(v => v.cat === k))];
  return `<section class="sec"><div class="sec-head"><h2>영상</h2>${can("video") ? `<button class="btn add" type="button" data-act="videdit" data-id="">＋ 영상 추가</button>` : ""}</div>
    ${cats.length < 3 ? "" : `<div class="lib-cats">${cats.map(k => `<button type="button" class="chip sc-chip ${k === cat ? "on" : ""}" data-act="vidcat" data-c="${k}">${k === "all" ? "전체" : VID_CATS[k]}</button>`).join("")}</div>`}
    <div class="vid-list">${list.length ? list.map(v => vidCard(v, state.vidOpen === v.id)).join("") : emptyLine("영상 없음")}</div></section>`;
}
function openVidForm(id) {
  const v = state.videos.find(x => x.id === id) || {}, el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${id ? "영상 수정" : "영상 추가"}</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <form class="f" id="vidForm" data-id="${esc(id || "")}" data-close="1"><div class="fields">
      <label class="fl wide">유튜브 주소<input id="vd-url" required maxlength="300" value="${v.yt ? esc(ytLink(v)) : ""}" placeholder="재생목록이나 영상 주소를 붙여 넣기"></label>
      <label class="fl wide">제목<input id="vd-title" required maxlength="80" value="${esc(v.title || "")}" placeholder="예: 11/6 훈련 · 서브 리시브"></label>
      <label class="fl">분류<select id="vd-cat">${Object.entries(VID_CATS).map(([k, l]) => `<option value="${k}" ${v.cat === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="fl">날짜<input id="vd-date" type="date" value="${esc(v.date || "")}"></label>
      <label class="fl">연도<input id="vd-year" type="number" inputmode="numeric" min="2000" max="2100" value="${esc(v.year ?? "")}"></label>
      <label class="check"><input type="checkbox" id="vd-both" ${v.both ? "checked" : ""}> 남녀부 함께</label>
      <label class="fl wide">메모<input id="vd-note" maxlength="200" value="${esc(v.note || "")}"></label>
    </div><div class="row"><button class="btn primary" type="submit">${id ? "저장" : "추가"}</button></div>
    </form>`;
  if (id) addDelZone(`data-act="viddel" data-id="${esc(id)}"`, "영상 삭제");
  el.hidden = false; document.body.classList.add("noscroll");
}
/* ---------- 일본 고교 배구: 채널 영상을 학교(현별)·대회로 모아 보기 (서버 jp-sync 가 매일 모음) ---------- */
const JP_PREF = { 北海道: ["홋카이도", 0], 青森: ["아오모리", 0], 岩手: ["이와테", 0], 宮城: ["미야기", 0], 秋田: ["아키타", 0], 山形: ["야마가타", 0], 福島: ["후쿠시마", 0],
  茨城: ["이바라키", 1], 栃木: ["도치기", 1], 群馬: ["군마", 1], 埼玉: ["사이타마", 1], 千葉: ["지바", 1], 東京: ["도쿄", 1], 神奈川: ["가나가와", 1],
  新潟: ["니가타", 2], 富山: ["도야마", 2], 石川: ["이시카와", 2], 福井: ["후쿠이", 2], 山梨: ["야마나시", 2], 長野: ["나가노", 2],
  岐阜: ["기후", 3], 静岡: ["시즈오카", 3], 愛知: ["아이치", 3], 三重: ["미에", 3],
  滋賀: ["시가", 4], 京都: ["교토", 4], 大阪: ["오사카", 4], 兵庫: ["효고", 4], 奈良: ["나라", 4], 和歌山: ["와카야마", 4],
  鳥取: ["돗토리", 5], 島根: ["시마네", 5], 岡山: ["오카야마", 5], 広島: ["히로시마", 5], 山口: ["야마구치", 5],
  徳島: ["도쿠시마", 6], 香川: ["가가와", 6], 愛媛: ["에히메", 6], 高知: ["고치", 6],
  福岡: ["후쿠오카", 7], 佐賀: ["사가", 7], 長崎: ["나가사키", 7], 熊本: ["구마모토", 7], 大分: ["오이타", 7], 宮崎: ["미야자키", 7], 鹿児島: ["가고시마", 7], 沖縄: ["오키나와", 7] };
const JP_REGIONS = ["홋카이도·도호쿠", "간토", "호쿠신에쓰", "도카이", "긴키", "주고쿠", "시코쿠", "규슈·오키나와"];
const JP_TOURN = { haruko: "하루코", ih: "인터하이", kokutai: "국민스포츠대회", sakura: "사쿠라 발리", block: "지역 대회", practice: "연습·탐방", univ: "대학", other: "기타" };
const JP_TOURN_Q = { haruko: "春高バレー", ih: "インターハイ バレー", kokutai: "国民スポーツ大会 バレー 少年", sakura: "さくらバレー 全国私立高等学校", block: "バレー 大会" };
// 위계: 전국 본선(결승 → 1회전) 다음에 현 예선. jp-sync 가 전국 대진표(jp_matches)로 나눠 둠
const JP_RND = [["F", "결승"], ["SF", "준결승 (4강)"], ["3rd", "3위 결정전"], ["QF", "준준결승 (8강)"], ["R5", "5회전"], ["R4", "4회전"], ["R3", "3회전 (16강)"], ["R2", "2회전"], ["R1", "1회전"], ["rep", "패자부활전"], ["group", "예선 리그"], ["", "본선 (라운드 모름)"], ["yosen", "현 예선"]];
const jpRndKey = v => { const r = (v.rnd || "").split(":"); if (r.includes("yosen")) return "yosen"; const k = JP_RND.find(([kk]) => kk && kk !== "yosen" && r.includes(kk)); return k ? k[0] : ""; };
// 현 예선 안에서는 결승·준결승 순
const jpPrefIdx = v => { const k = jpVidPref(v), i = k ? Object.keys(JP_PREF).indexOf(k) : -1; return i < 0 ? 99 : i; };
const jpYosenOrder = v => { const r = (v.rnd || "").split(":"); const i = JP_RND.findIndex(([kk]) => kk && kk !== "yosen" && r.includes(kk)); return i < 0 ? 99 : i; };
const jpYosenLab = tourn => tourn === "kokutai" ? "블록 예선" : "현 예선";
// 대진 이름 → 학교 (같은 현에서 이름·별칭으로). 국민스포츠대회는 「熊本(鎮西高)」 = 현 대표(단독 학교), 괄호 없으면 선발팀
function jpFindSchool(name, pref, g) {
  const J = jp(), n = jpNorm(name).replace(/(高等学校|高校|高)$/, ""); if (!n) return null;
  const c = J.schools.filter(s => (!pref || s.pref === pref) && jpGenderOk(g, s.gender));
  return c.find(s => jpNorm(s.name_ja).replace(/(高等学校|高校)$/, "") === n || (s.aliases || []).some(a => !a.startsWith("re:") && jpNorm(a) === n)) || c.find(s => (s.aliases || []).some(a => { if (!a.startsWith("re:")) return false; try { return new RegExp(a.slice(3)).test(name); } catch (e) { return false; } })) || null;
}
function jpTeamChip(name, pref, g, tourn, cls) {
  let sch = null, lab;
  if (tourn === "kokutai") { const m = String(name).match(/^(.+?)\((.+?)\)$/), pk = (JP_PREF[pref] || [pref || name])[0]; sch = m ? jpFindSchool(m[2], pref, g) : null; lab = `${pk} (${sch ? sch.name_ko : m ? m[2].replace(/高$/, "") : "선발"})`; }
  else { sch = jpFindSchool(name, pref, g); lab = sch ? sch.name_ko : name; }
  return sch ? `<button type="button" class="chip ${cls}" data-act="jpschool" data-id="${esc(sch.id)}">${esc(lab)}</button>` : `<span class="chip ${cls}">${esc(lab)}</span>`;
}
// 대회 결과 상자: 영상과 상관없이 검색으로 모은 결과로. 대진(jp_matches: 결승·3위전·4강·8강)을 먼저 쓰고, 빈 칸은 역대 결과표(jp_results: 우승·준우승·4강)로 채움
function jpResRows(tourn, yr, g) {
  const J = jp(), ms = (J.top || []).filter(m => m.tourn === tourn && m.year === yr && m.gender === g && m.a_sets != null && m.a_sets !== m.b_sets);
  const W = m => m.a_sets > m.b_sets ? [m.a_name, m.a_pref] : [m.b_name, m.b_pref], L = m => m.a_sets > m.b_sets ? [m.b_name, m.b_pref] : [m.a_name, m.a_pref];
  const res = (J.results || []).filter(r => r.tourn === tourn && r.gender === g && r.year === yr);
  const seen = new Set(), key = n => jpNorm(n).replace(/\(.*$/, "").replace(/(高等学校|高校|高)$/, "");
  const chip = (it, cls) => { const k = key(it.n); if (seen.has(k)) return ""; seen.add(k); if (it.sid) { const s = jpSchool(it.sid); return `<button type="button" class="chip ${cls}" data-act="jpschool" data-id="${esc(it.sid)}">${esc(s ? s.name_ko : it.n)}</button>`; } return jpTeamChip(it.n, it.p, g, tourn, cls); };
  const fromM = l => l.map(([n, p]) => ({ n, p })), fromR = pl => res.filter(r => r.place === pl).map(r => ({ n: r.name_ja || r.school_id, sid: r.school_id }));
  const f = ms.find(m => m.rnd === "F"), th = ms.find(m => m.rnd === "3rd"), sf = ms.filter(m => m.rnd === "SF"), qf = ms.filter(m => m.rnd === "QF");
  const rows = [];
  const add = (lab, items, cls) => { const h = items.map(it => chip(it, cls)).join(""); if (h) rows.push([lab, h]); };
  add("우승", f ? fromM([W(f)]) : fromR(1), "warn");
  add("준우승", f ? fromM([L(f)]) : fromR(2), "");
  if (th) { add("3위", fromM([W(th)]), ""); add("4위", fromM([L(th)]), ""); }
  else add("4강", sf.length ? fromM(sf.map(L)) : fromR(3), "");
  add("8강", fromM(qf.map(L)), "");
  return rows;
}
const jpResYears = (tourn, g) => { const J = jp(); return [...new Set([...(J.results || []), ...(J.top || [])].filter(r => r.tourn === tourn && r.gender === g).map(r => r.year))].sort((a, b) => b - a); };
function jpResultCard(tourn, yr, g, head) {
  const rows = jpResRows(tourn, yr, g);
  return rows.length ? `<div class="panel jp-honor"><b>${head || `${JP_TOURN[tourn]} ${yr} 결과`}${tourn === "kokutai" ? ` <span class="small muted">현 대표 (학교)</span>` : ""}</b>${rows.map(([lab, h]) => `<div class="jp-res"><span class="jp-rl">${lab}</span><div class="jp-chips">${h}</div></div>`).join("")}</div>` : "";
}
// 역대 결과: 해마다 한 상자
const jpResultHistory = (tourn, g) => { const ys = jpResYears(tourn, g); return ys.length ? `<div class="boxes box-cols">${ys.map(y => jpResultCard(tourn, y, g, `${y}`)).join("")}</div>` : emptyLine("모아 둔 결과 없음"); };
// 지역 대회: 제목의 지역 이름 → 없으면 나온 학교들의 지역
const JP_BLOCK_RG = { 北海道: 0, 東北: 0, 関東: 1, 北信越: 2, 東海: 3, 中部日本: 3, 近畿: 4, 中国: 5, 四国: 6, 九州: 7 };
function jpRegionOf(v) {
  const m = String(v.title || "").normalize("NFKC").match(/北海道|東北|関東|北信越|東海|中部日本|近畿|中国(?=大会|総体|新人|総合|選抜|ブロック|高校|地区)|四国|九州/); if (m) return JP_BLOCK_RG[m[0]];
  const rs = (v.schools || []).map(id => { const s = jpSchool(id); return s && JP_PREF[s.pref] ? JP_PREF[s.pref][1] : null; }).filter(x => x != null);
  return rs.length ? rs.sort((a, b) => rs.filter(x => x === b).length - rs.filter(x => x === a).length)[0] : null;
}
const JP_BLOCK_KIND = [["총체 (지역 인터하이)", /総体|インターハイ|(?<!新人|選抜)大会/], ["종합 선수권", /総合|選手権/], ["선발 대회", /選抜/], ["신인전", /新人/], ["기타", /./]];
const jpBlockKind = v => { const t = String(v.title || "").normalize("NFKC"); return (/新人/.test(t) ? JP_BLOCK_KIND[3] : /選抜/.test(t) ? JP_BLOCK_KIND[2] : /総合|選手権/.test(t) ? JP_BLOCK_KIND[1] : /総体|インターハイ|大会/.test(t) ? JP_BLOCK_KIND[0] : JP_BLOCK_KIND[4])[0]; };
function jpBlockResults(rg, yr, g) {
  const J = jp(), l = (J.blockTop || []).filter(r => JP_BLOCK_RG[r.region] === rg && r.gender === g && (!yr || r.year === yr));
  const kinds = [...new Set(l.map(r => r.kind + "|" + r.year))].sort((a, b) => b.split("|")[1] - a.split("|")[1]);
  return kinds.map(k => { const [kind, y] = k.split("|"), x = l.filter(r => r.kind === kind && String(r.year) === y);
    return `<div class="panel jp-honor"><b>${esc(jpKo(kind))} ${y}</b>${[[1, "우승", "warn"], [2, "준우승", ""], [3, "4강", ""]].map(([pl, lab, c]) => { const t = x.filter(r => r.place === pl); return t.length ? `<div class="jp-res"><span class="jp-rl">${lab}</span><div class="jp-chips">${t.map(r => { const s = r.school_id && jpSchool(r.school_id); return s ? `<button type="button" class="chip ${c}" data-act="jpschool" data-id="${esc(s.id)}">${esc(s.name_ko)}</button>` : `<span class="chip ${c}">${esc(r.name)}</span>`; }).join("")}</div></div>` : ""; }).join("")}</div>`; }).join("");
}
function jpRoundSections(l, national, tourn) {
  // national=false 면(사쿠라·지역 대회 등) 라운드만으로. 국민스포츠대회 예선은 블록 예선
  return JP_RND.map(([k, lab]) => [k === "yosen" ? jpYosenLab(tourn) : k === "" ? (national ? "본선 (라운드 모름)" : "기타") : lab, l.filter(v => jpRndKey(v) === k).sort((a, b) => k === "yosen" ? jpPrefIdx(a) - jpPrefIdx(b) || jpYosenOrder(a) - jpYosenOrder(b) : 0)]).filter(([, x]) => x.length);
}
const JP_GLOSS = [["春の高校バレー", "하루코"], ["春高バレー", "하루코"], ["春高", "하루코"], ["インターハイ", "인터하이"], ["インハイ", "인터하이"], ["国民スポーツ大会", "국민스포츠대회"], ["国スポ", "국민스포츠대회"], ["国民体育大会", "국민체육대회"], ["国体", "국민체육대회"], ["さくらバレー", "사쿠라 발리"], ["全国私立高等学校", "전국 사립고"],
  ["準々決勝", "준준결승"], ["準決勝", "준결승"], ["決勝戦", "결승"], ["決勝", "결승"], ["代表決定戦", "대표 결정전"], ["位決定戦", "위 결정전"], ["回戦", "회전"], ["予選", "예선"], ["グループ", "그룹"], ["トーナメント", "토너먼트"],
  ["九州ブロック", "규슈 블록"], ["全九州", "전규슈"], ["九州", "규슈"], ["近畿", "긴키"], ["東北", "도호쿠"], ["関東", "간토"], ["総体", "총체"], ["総合", "종합"], ["選抜", "선발"], ["新人戦", "신인전"], ["大会", "대회"],
  ["少年男子", "소년 남자"], ["成年男子", "성년 남자"], ["男子", "남자"], ["女子", "여자"], ["高校", "고교"], ["バレーボール", "배구"], ["バレー部", "배구부"], ["バレー", "배구"],
  ["第", "제"], ["セット", "세트"], ["フル", "풀영상"], ["ノーカット", "노컷"], ["ハイライト", "하이라이트"], ["スパイク練習", "스파이크 연습"], ["練習", "연습"], ["試合", "경기"], ["得点集", "득점 모음"], ["注目選手", "주목 선수"], ["プレー集", "플레이 모음"],
["練習風景", "연습 풍경"], ["風景", "풍경"], ["全て公開します", "전부 공개"], ["公開", "공개"], ["強さの秘訣に迫ります", "강함의 비결"], ["秘訣", "비결"], ["屈指の", "손꼽히는"], ["全国常連校", "전국 단골 학교"], ["常連", "단골"], ["王者", "챔피언"], ["直前", "직전"], ["開幕", "개막"], ["1日", "하루"], ["超強豪", "초강호"], ["天才", "천재"], ["設備", "시설"], ["母校凱旋", "모교 방문"], ["創部", "창단"], ["年目", "년 차"], ["本気", "진심"], ["対決", "대결"], ["最強", "최강"], ["伝説", "전설"], ["衝撃", "충격"], ["驚愕", "경악"], ["過酷", "혹독"], ["超貴重映像", "초귀중 영상"], ["映像", "영상"], ["選手", "선수"], ["監督", "감독"], ["メニュー", "메뉴"], ["種類", "종류"], ["全員", "전원"], ["高校1年生", "고1"],
  ["潜入してみた", "잠입해 봤다"], ["潜入", "잠입"], ["密着", "밀착"], ["前編", "전편"], ["後編", "후편"], ["強豪", "강호"], ["超名門", "초명문"], ["名門", "명문"], ["全国", "전국"], ["日本一", "일본 1위"], ["準優勝", "준우승"], ["優勝", "우승"], ["代表", "대표"], ["県", "현"], ["途中から", "중간부터"]];
const jp = () => state.jp || (state.jp = { loaded: false, schools: [], videos: [], sources: [], tab: "school", g: "m", school: null, tourn: "haruko", year: 0, open: null, search: null });
const jpSchool = id => jp().schools.find(s => s.id === id);
// 일본 고교 데이터: 한 번에 받기(영상은 jp_videos_pack 한 번) + 기기에 저장해 두었다가 다음엔 바로 보여 주고 뒤에서 새로 받음
const JP_CACHE = "snuvt-jp-v1";
function jpIdb() { return new Promise((ok, no) => { try { const r = indexedDB.open("snuvt", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch (e) { no(e); } }); }
async function jpCacheGet() { try { const db = await jpIdb(); return await new Promise(ok => { const q = db.transaction("kv").objectStore("kv").get(JP_CACHE); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); }); } catch (e) { return null; } }
async function jpCacheDel() { try { const db = await jpIdb(); db.transaction("kv", "readwrite").objectStore("kv").delete(JP_CACHE); } catch (e) { /* 없음 */ } }
async function jpCacheSet(d) { try { const db = await jpIdb(); db.transaction("kv", "readwrite").objectStore("kv").put(d, JP_CACHE); } catch (e) { /* 저장 못 해도 이번엔 보임 */ } }
// 서버는 한 번에 1000줄까지만 줌 → 1000줄씩 이어 받기 (jp_pref_top 2천 줄이 잘려 현 우승 학교가 빠졌음, 2026-12-18)
async function jpAll(mk) {
  let out = [];
  for (let i = 0; ; i += 1000) { const r = await mk().range(i, i + 999); if (r.error) return out.length ? { data: out } : r; out = out.concat(r.data || []); if (!r.data || r.data.length < 1000) return { data: out }; }
}
async function jpFetch() {
  const [s, src, res, pt, rk, st, mt, bt, vp] = await Promise.all([jpAll(() => sb.from("jp_schools").select("*").order("id")), sb.from("jp_sources").select("id,kind,ref,label,role,full_done,synced_at,off_at"), sb.from("jp_results").select("tourn,gender,year,place,school_id,name_ja"), jpAll(() => sb.from("jp_pref_top").select("pref,gender,tourn,year,name,place").order("tourn").order("year").order("gender").order("pref").order("place").order("name")), sb.from("jp_rank").select("school_id,gender,pts,rk,best_tourn,best_year,best_lvl,hist"), sb.from("jp_stars").select("school_id,gender,name,name_ko,roman,pos,team_pos,height,senior_year,tags"), sb.from("jp_matches").select("tourn,gender,year,rnd,a_name,a_pref,b_name,b_pref,a_sets,b_sets").in("rnd", ["F", "SF", "3rd", "QF"]), sb.from("jp_block_top").select("region,kind,year,gender,name,pref,place,school_id"), sb.rpc("jp_videos_pack")]);
  for (const r of [s, vp]) if (r.error) throw r.error;
  // 전국 대진표(jp_draw) · 현 대표(jp_nat_reps, 전국 대진에 나온 학교) · 대진표 해의 경기 결과 (2026-12-18)
  const [dr, nr] = await Promise.all([sb.from("jp_draw").select("tourn,gender,year,slot,seq,name,pref,src").order("slot").order("seq"), jpAll(() => sb.from("jp_nat_reps").select("tourn,year,gender,pref,name,school_id").order("tourn").order("year").order("gender").order("pref").order("name"))]);
  // 1~3회전 전부 (지난 대회는 경기 결과로 대진표를 만듦, 2026-12-18)
  const dm = await jpAll(() => sb.from("jp_matches").select("tourn,gender,year,rnd,a_name,a_pref,b_name,b_pref,a_sets,b_sets").in("tourn", ["haruko", "ih", "kokutai"]).in("rnd", ["R1", "R2", "R3"]).order("id"));
  return { at: Date.now(), schools: s.data || [], sources: src.data || [], results: res.data || [], prefTop: pt.data || [], rank: rk.data || [], stars: st.data || [], top: mt.data || [], blockTop: bt.data || [], vids: vp.data || [], draw: dr.data || [], natReps: nr.data || [], drawM: dm.data || [] };
}
// 전국 본선이 아직 안 열린 해(하루코 = 그해 1월 초, 인터하이 = 7월 말)의 영상은 라운드가 '결승'이어도 현 예선으로 (서버 태그가 틀려도 화면은 맞게)
const JP_NAT_START = { haruko: "-01-03", ih: "-07-20" };
const jpPreNat = v => { const st = JP_NAT_START[v.tourn], r = v.rnd || ""; if (!st || !v.year || iso(today()) >= v.year + st || r.split(":").includes("yosen")) return v.rnd; return ["yosen", ...r.split(":").filter(Boolean)].join(":"); };
// 경기 영상이 아닌 것: 리액션 · 같이 보기(同時視聴 · 生観戦 · BeeQuick LIVE配信) · 취주악부 (서버 트리거가 새로 안 넣고, 남은 건 화면에서 뺌)
const jpNotGame = v => /同時視聴|生観戦|リアクション|ウォッチパーティ|吹奏楽/.test(v.title || "") || (/beequick|ビークイック/i.test(v.ch || "") && /live|ライブ/i.test(v.title || ""));
const JP_VCOLS = ["id", "source", "title", "published", "year", "tourn", "gender", "rnd", "schools", "ch", "len", "noembed"];
// '본선 (라운드 모름)' 영상: 두 학교가 그해 전국 대회에서 만난 경기(jp_matches)로 라운드를 채움 · 두 번 만났으면 그대로.
// 경기 결과 없는 해는 제목의 패자부활전 · 그룹전만 (2026-12-18)
function jpFillRnd(J) {
  const need = (J.videos || []).filter(v => v.year && ["haruko", "ih", "kokutai"].includes(v.tourn) && !jpRndKey(v) && !jpIsYosen(v));
  if (!need.length) return;
  const want = new Set(need.map(v => `${v.tourn}|${v.year}|${jpG(v)}`)), mp = new Map(), RK = new Set(JP_RND.map(x => x[0]).filter(Boolean));
  for (const m of [...(J.drawM || []), ...(J.top || [])]) { const k = `${m.tourn}|${m.year}|${m.gender}`; if (!want.has(k) || !RK.has(m.rnd)) continue;
    const key = k + "|" + [jpDk(m.a_name, m.a_pref, m.gender, m.tourn), jpDk(m.b_name, m.b_pref, m.gender, m.tourn)].sort().join("|"), ex = mp.get(key);
    mp.set(key, ex === undefined || ex === m.rnd ? m.rnd : null); }
  const sk = (t, id) => { const s = jpSchool(id); return s ? (t === "kokutai" ? "pref:" + s.pref : s.id) : null; };
  for (const v of need) {
    const g = jpG(v), ids = (v.schools || []).map(id => sk(v.tourn, id));
    let r = ids.length === 2 && !ids.includes(null) && ids[0] !== ids[1] ? mp.get(`${v.tourn}|${v.year}|${g}|${ids.sort().join("|")}`) : null;
    if (!r && v.tourn === "ih") r = /敗者復活/.test(v.title || "") ? "rep" : /グループ戦|予選リーグ|予選グループ/.test(v.title || "") ? "group" : null;
    if (r) v.rnd = [...String(v.rnd || "").split(":").filter(Boolean), r].join(":");
  }
}
function jpApply(J, d) {
  J.results = d.results; J.prefTop = d.prefTop; J.draw = d.draw || []; J.natReps = d.natReps || []; J.drawM = d.drawM || []; J.stars = d.stars; J.top = d.top; J.blockTop = d.blockTop; J.rosters = J.rosters || {};
  J.rank = {}; for (const r of d.rank) J.rank[r.school_id + "|" + r.gender] = r;
  J.schools = d.schools; J.sources = d.sources; J._dk = new Map();
  J.draw = [...J.draw, ...jpDeriveDraws(J)];
  J.videos = d.vids.map(a => { const v = {}; JP_VCOLS.forEach((k, i) => { v[k] = a[i]; }); v.schools = v.schools || []; v.rnd = jpPreNat(v); return v; }).filter(v => !jpNotGame(v));
  jpFillRnd(J);
  jpLinkPref(J);
  // 한국어 제목용 바꾸기 목록 (긴 것부터)
  const rep = [];
  for (const x of J.schools) { for (const n of [x.name_ja, ...(x.aliases || [])]) { if (!n) continue; if (n.startsWith("re:")) { try { rep.push([new RegExp(n.slice(3), "g"), x.name_ko, 99]); } catch (e) {} } else rep.push([n, x.name_ko, n.length]); } }
  for (const [ja, [ko]] of Object.entries(JP_PREF)) rep.push([ja, ko, ja.length]);
  rep.push(["東京都", "도쿄도", 3]);
  J.rep = rep.sort((a, b) => b[2] - a[2]);
  J.loaded = true;
}
async function jpLoad() {
  const J = jp(); if (J.loading) return; J.loading = true;
  const show = () => { if (state.view === "jp") { state.dirty = false; render(); } };
  // 1) 기기에 저장해 둔 것이 있으면 바로
  const c = J.loaded ? null : await jpCacheGet();
  if (c && c.vids && !J.loaded) { try { jpApply(J, c); show(); } catch (e) { /* 저장본이 깨졌으면 새로 받음 */ } }
  // 2) 새로 받아서 바뀌었으면 다시 그림(영상을 보는 중이면 화면은 그대로 두고 데이터만)
  try {
    const d = await jpFetch();
    const same = c && c.vids.length === d.vids.length && (c.drawM || []).length === d.drawM.length && JSON.stringify(c.vids[0]) === JSON.stringify(d.vids[0]) && c.top.length === d.top.length && c.results.length === d.results.length && c.schools.length === d.schools.length;
    jpCacheSet(d);
    if (!same || !J.loaded) { jpApply(J, d); if (!J.open) show(); }
  } catch (e) { if (!J.loaded) J.err = failMsg(e); }
  J.loading = false; if (!J.loaded) show();
}
function jpKo(title) {
  let t = String(title || "").normalize("NFKC").replace(/#[^\s#]+/g, "").replace(/[｜|]\s*$/, "").replace(/\s+/g, " ").trim();
  const J = jp();
  for (const [a, b] of J.rep || []) t = typeof a === "string" ? t.split(a).join(` ${b} `) : t.replace(a, ` ${b} `);
  for (const [a, b] of JP_GLOSS) t = t.split(a).join(` ${b} `);
  // 남은 조사(の·に·が…)는 한글 사이에서 지움
  t = t.replace(/(?<=[\p{Script=Hangul}\s\]!！?？])[のにがをはでとへも](?=[\p{Script=Hangul}\s\[!！A-Za-z0-9])/gu, " ");
  return t.replace(/【\s*/g, "[").replace(/\s*】/g, "] ").replace(/\s+([!！?？,、。)\]])/g, "$1").replace(/\(\s+/g, "(").replace(/\s+/g, " ").trim();
}
const jpRnd = (r, tourn, pf) => { if (!r) return ""; return r.split(":").map(x => x === "yosen" ? (pf && JP_PREF[pf] ? JP_PREF[pf][0] + " 예선" : jpYosenLab(tourn)) : (JP_RND.find(y => y[0] === x) || ["", ""])[1]).filter(Boolean).join(" · "); };
// 현 예선 영상의 현: 제목의 「山梨県」「京都府代表」…, 없으면 나온 학교들의 현(모두 같을 때)
const JP_PREF_KEYS = () => jp()._pk || (jp()._pk = Object.keys(JP_PREF).sort((a, b) => b.length - a.length));
function jpVidPref(v) {
  if (v._pf !== undefined) return v._pf;
  const t = String(v.title || "").normalize("NFKC").replace(/\s+/g, "");
  let k = JP_PREF_KEYS().find(p => new RegExp(p + "(県|府|都|代表|予選|大会|決勝|男子|女子|新人)").test(t));
  if (!k) {
    // 학교 현이 하나면 그 현, 여럿이면 제목에 나온 현, 학교가 없으면 제목에 나온 현이 하나일 때 그 현
    const ps = [...new Set((v.schools || []).map(id => (jpSchool(id) || {}).pref).filter(Boolean))], tp = JP_PREF_KEYS().filter(p => t.includes(p));
    k = ps.length === 1 ? ps[0] : ps.length > 1 ? ps.find(p => tp.includes(p)) : tp.length === 1 ? tp[0] : null;
  }
  return (v._pf = k && JP_PREF[k] ? k : null);
}
const jpIsYosen = v => String(v.rnd || "").split(":").includes("yosen") && v.tourn !== "kokutai";
const jpMeta = v => [v.tourn && JP_TOURN[v.tourn] ? JP_TOURN[v.tourn] + (v.year ? " " + v.year : "") : (v.year || ""), jpRnd(v.rnd, v.tourn, jpIsYosen(v) ? jpVidPref(v) : null), v.schools && jpG(v) === "w" ? "여자" : "", v.ch || (jp().sources.find(s => s.id === v.source) || {}).label || ""].filter(Boolean).join(" · ");
// 같은 경기(같은 채널 · 같은 제목)가 세트·전후편으로 나뉜 영상은 하나로 묶음
const JP_PART = [/[\(（]?\s*第?\s*[0-9一二三四五]+(?:\s*[・,，.･•~～\-－と&]\s*[0-9一二三四五]+)*\s*セット(?:目)?(?:のみ|まで)?\s*[\)）]?/g, /(?:最終|ファイナル|ゴールデン)セット/g, /【?\s*(?:前編|中編|後編)\s*】?/g, /(?:その|Part\.?|part\.?|PART)\s*[0-9]+/g, /途中から~?|【?ノーカット版?】?|フル(?:バージョン)?/g];
function jpPartOf(title) {
  // 「洛南①…⑤」처럼 동그라미 숫자로 나눈 영상은 세트로 (NFKC 가 ①을 1로 바꾸기 전에)
  let t = String(title || "").replace(/[①②③④⑤⑥⑦⑧⑨]/g, c => ` 第${"①②③④⑤⑥⑦⑧⑨".indexOf(c) + 1}セット `).normalize("NFKC"), lab = [];
  // 「｜」 뒤는 보통 선수 이름이라 빼지만, 「第1セット｜金蘭会 - 就実…」처럼 앞이 세트 표시뿐이면 뒤까지 씀
  { const sg = t.split(/[｜|]/); t = sg.length > 1 && /^\s*(第?\s*[0-9一二三四五]+\s*セット目?|[0-9]+(st|nd|rd|th)?\s*set|フル|ノーカット)\s*$/i.test(sg[0]) ? sg[0] + " " + sg.slice(1).join(" ") : sg[0]; }
  for (const re of JP_PART) t = t.replace(re, m => { lab.push(m); return " "; });
  const key = t.replace(/[()（）【】\[\]]\s*[()（）【】\[\]]/g, "").replace(/\s+/g, "").trim();
  let label = lab.join(" ").replace(/[()（）【】]/g, "").trim();
  label = label.replace(/第?\s*([0-9一二三四五][0-9一二三四五・,，.･•~～\-－と&\s]*)\s*セット(?:目)?(?:のみ|まで)?/g, (m, n) => n.replace(/[・,，.･•と&]/g, "·").replace(/[～~\-－]/g, "~").replace(/\s/g, "") + "세트").replace(/最終セット|ファイナルセット/, "마지막 세트").replace(/ゴールデンセット/, "골든 세트").replace("前編", "전편").replace("中編", "중편").replace("後編", "후편").replace(/途中から~?/, "중간부터").replace(/ノーカット版?|フル(?:バージョン)?/, "풀");
  const n = Number(((label.match(/[0-9]/) || [])[0]) || (/전편/.test(label) ? 1 : /중편/.test(label) ? 2 : /후편/.test(label) ? 3 : /마지막/.test(label) ? 9 : 0));
  return { key, label: label || "", n, show: t.replace(/[()（）【】\[\]]\s*[()（）【】\[\]]/g, "").replace(/\s+/g, " ").trim() };
}
function jpGroups(l) {
  const m = new Map();
  for (const v of l) { const p = jpPartOf(v.title), k = v.source + "|" + p.key; if (!m.has(k)) m.set(k, []); m.get(k).push({ ...v, part: p }); }
  return [...m.values()].map(g => g.sort((a, b) => a.part.n - b.part.n));
}
// 채널 주인이 다른 사이트 재생을 막은 영상(noembed)은 앱 안에서 안 틀고 유튜브로 바로 엶
const jpYt = id => `https://www.youtube.com/watch?v=${esc(id)}`;
const jpPlay = (v, cls, inner, extra = "") => v.noembed ? `<a class="${cls}" href="${jpYt(v.id)}" target="_blank" rel="noopener noreferrer">${inner}</a>` : `<button type="button" class="${cls}" data-act="jpplay" data-id="${esc(v.id)}"${extra}>${inner}</button>`;
const jpYtMark = v => v.noembed ? ` <span class="jp-ytm">유튜브 ↗</span>` : "";
const jpFrame = cur => !cur ? "" : cur.noembed ? `<a class="btn small jp-ytb" href="${jpYt(cur.id)}" target="_blank" rel="noopener noreferrer">유튜브에서 보기 ↗</a>` : `<div class="vid-frame"><iframe src="https://www.youtube-nocookie.com/embed/${esc(cur.id)}?playsinline=1&rel=0&autoplay=1" title="${esc(cur.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div><a class="btn link small" href="${jpYt(cur.id)}" target="_blank" rel="noopener noreferrer">유튜브에서 열기 ↗</a>`;
function jpRow(g, head) {
  const J = jp(), v0 = g[0], cur = g.find(v => v.id === J.open && !v.noembed), multi = g.length > 1;
  const title = multi ? jpPartOf(v0.title).show : v0.title;
  const frame = jpFrame(cur);
  const parts = multi ? `<div class="jp-parts">${g.map((v, i) => jpPlay(v, `chip sc-chip ${J.open === v.id ? "on" : ""}`, esc(v.part.label || `영상 ${i + 1}`) + (v.noembed ? " ↗" : ""))).join("")}</div>` : "";
  const inner = `<span class="jp-ic">${svg("video")}</span><span class="jp-vt"><b>${esc(head || jpKo(title))}</b><span class="small muted">${esc(jpMeta(v0))}${multi ? ` · 영상 ${g.length}개` : v0.len ? " · " + esc(v0.len) : ""}${jpYtMark(v0)}</span></span>`;
  return `<li class="jp-v ${cur ? "open" : ""}">${multi && v0.noembed ? `<div class="jp-vh">${inner}</div>` : jpPlay(cur || v0, "jp-vh", inner)}${parts}${frame}</li>`;
}
// 같은 경기(같은 대회·연도·라운드·남녀·두 학교)를 여러 채널이 올렸으면 한 칸에 모아 골라 보게 함
// 현 예선은 제목마다 라운드 표기가 달라서(「代表決定戦」·「決勝」·없음) 라운드는 빼고 같은 해 같은 두 학교면 한 경기로
const jpMatchKey = v => { const sc = v.schools || []; if (sc.length !== 2 || !v.year || jpIsVisit(v) || !["haruko", "ih", "kokutai", "sakura", "block"].includes(v.tourn)) return null; const r = String(v.rnd || ""); return [v.tourn, v.year, r.startsWith("yosen") ? "yosen" : r, jpG(v), [...sc].sort().join("+")].join("|"); };
function jpMatches(l) {
  const m = new Map();
  for (const g of jpGroups(l)) { const k = jpMatchKey(g[0]) || "g|" + g[0].id; if (!m.has(k)) m.set(k, []); m.get(k).push(g); }
  // 같은 경기 안에서 같은 채널 영상은 제목이 조금 달라도(선수 이름 해시태그 등) 한 채널 칩으로 합쳐 세트 순서대로
  const merge = x => { const by = new Map(); for (const g of x) { const c = g[0].source + "|" + (g[0].ch || ""); if (!by.has(c)) by.set(c, []); by.get(c).push(...g); } return [...by.values()].map(g => g.sort((a, b) => a.part.n - b.part.n)); };
  // 한 영상으로 된 것(경기 통째)을 앞에, 나머지는 나뉜 개수가 많은 순
  return [...m.values()].map(x => (x.length > 1 ? merge(x) : x).sort((a, b) => (a.length === 1 ? 0 : 1) - (b.length === 1 ? 0 : 1) || b.length - a.length));
}
const jpCount = l => jpMatches(l).length;
function jpVerLab(g, i, all) {
  const v = g[0], src = jp().sources.find(x => x.id === v.source);
  let lab = v.ch || (src && v.source !== "search" ? src.label : "") || "유튜브";
  const same = all.filter(x => (x[0].ch || x[0].source) === (v.ch || v.source));
  if (same.length > 1) lab += " " + (same.indexOf(g) + 1);
  return lab + (g.length > 1 ? ` · ${g.length}개` : v.len ? ` · ${v.len}` : "");
}
// 경기 칸 제목: 「히가시야마 vs 라쿠난」 (제목에 나온 순서대로)
function jpVsName(v0) {
  const t0 = String(v0.title || "").normalize("NFKC"), pos = id => { const s = jpSchool(id); const i = s ? [s.name_ja, ...(s.aliases || [])].filter(n => n && !n.startsWith("re:")).map(n => t0.indexOf(n)).filter(i => i >= 0) : []; return i.length ? Math.min(...i) : 999; };
  return [...v0.schools].sort((a, b) => pos(a) - pos(b)).map(id => (jpSchool(id) || {}).name_ko || id);
}
// 현 예선은 제목 앞에 어느 현의 어느 라운드인지: 「야마나시 결승 · 니혼코쿠 vs 닛카와」
function jpHead(v0, names) {
  const vs = names.join(" vs ");
  if (!jpIsYosen(v0)) return vs;
  const pf = jpVidPref(v0), r = String(v0.rnd || "").split(":").find(x => x !== "yosen"), rl = r ? (JP_RND.find(y => y[0] === r) || ["", ""])[1].replace(/ \(.*\)$/, "") : "";
  const pre = [pf ? JP_PREF[pf][0] : "", rl].filter(Boolean).join(" ");
  return pre ? `${pre} · ${vs}` : vs;
}
function jpMatchRow(m) {
  if (m.length === 1) return jpRow(m[0], jpMatchKey(m[0][0]) ? jpHead(m[0][0], jpVsName(m[0][0])) : "");
  const J = jp(), all = m.flat(), v0 = all[0], cur = all.find(v => v.id === J.open), curG = cur ? m.find(g => g.includes(cur)) : null;
  const names = jpVsName(v0);
  // 라운드가 적힌 영상(「決勝」)을 대표로
  const vr = all.find(v => String(v.rnd || "").split(":").some(x => x && x !== "yosen")) || v0;
  const meta = jpMeta({ ...vr, source: null, ch: null });
  const play = cur && !cur.noembed ? cur : null;
  const frame = play ? jpFrame(play) : "";
  // 채널 칩: 막힌 영상 하나짜리는 바로 유튜브로, 나뉜 채널은 누르면 세트 칩이 나옴(J.open 을 그 채널 첫 영상으로)
  const vers = `<div class="jp-parts jp-vers">${m.map((g, i) => { const lab = esc(jpVerLab(g, i, m)), on = g === curG ? "on" : "", t = g === curG && cur ? cur : g[0];
    return g.length === 1 ? jpPlay(t, `chip sc-chip ${on}`, lab + (t.noembed ? " ↗" : ""), ' data-keep="1"') : `<button type="button" class="chip sc-chip ${on}" data-act="jpplay" data-id="${esc(t.id)}" data-keep="1">${lab}</button>`; }).join("")}</div>`;
  const parts = curG && curG.length > 1 ? `<div class="jp-parts">${curG.map((v, i) => jpPlay(v, `chip sc-chip ${J.open === v.id ? "on" : ""}`, esc(v.part.label || `영상 ${i + 1}`) + (v.noembed ? " ↗" : ""))).join("")}</div>` : "";
  const first = m.map(g => g[0]).find(v => !v.noembed);
  const inner = `<span class="jp-ic">${svg("video")}</span><span class="jp-vt"><b>${esc(jpHead(vr, names))}</b><span class="small muted">${esc(meta)} · 채널 ${m.length}곳</span></span>`;
  return `<li class="jp-v jp-m ${play ? "open" : ""}">${first || cur ? `<button type="button" class="jp-vh" data-act="jpplay" data-id="${esc((cur || first).id)}">${inner}</button>` : `<div class="jp-vh">${inner}</div>`}${vers}${parts}${frame}</li>`;
}
const jpList = l => l.length ? `<ul class="jp-list">${jpMatches(l).map(jpMatchRow).join("")}</ul>` : emptyLine("영상 없음");
// 대회 성적: 위키백과(일본어) 역대 결과표로 만든 jp_results (영상 제목으로 짐작하지 않음)
const JP_PLACE = { 1: "우승", 2: "준우승", 3: "4강" };
const JP_RECENT = 2019; // 학교 페이지: 이 해부터는 연도별로, 그 전은 '그 외'
// 고교 랭킹 (jp_rank): 전국대회에서 간 곳(16강·8강 포함) + 현 대회 4강 이상, 최근 결과일수록 크게
const JP_LVL = { 7: "우승", 6: "준우승", 5: "4강", 4: "8강", 3: "16강", 2: "32강", 1: "출전", 0: "출전" };
const jpRank = (id, g) => (jp().rank || {})[id + "|" + g] || null;
// 그 현에서 가장 높은 랭킹 (없으면 1e4)
const jpPrefBest = pf => { const J = jp(); return Math.min(1e4, ...J.schools.filter(s => s.pref === pf && jpGenderOk(J.g, s.gender)).map(s => (jpRank(s.id, J.g) || {}).rk || 1e4)); };
// 강호 (2026-12-18): 그해 전국 대회에 올라간 학교(대진표 · 현 대표)만. 1~4시드 먼저, 그다음 고교 랭킹 32위 안. 점수 = 시드 0.5 · 랭킹 순위
// 올라간 학교 목록이 아직 없는 해는 랭킹만. 시드는 손으로 넣은 대진표(src 있음)만 — 경기 결과로 만든 자리(jpDeriveDraws)는 시드 순서가 아님
// 1~4번 시드 자리: 1번 = 맨 위(왼쪽 위), 2번 = 맨 아래(오른쪽 아래), 3번 = 오른쪽 맨 위, 4번 = 왼쪽 맨 아래 → 1·4번이 4강, 2·3번이 4강에서 만남 (공식 조합표 · 기사로 확인, 2026-12-18)
const JP_SEED4 = [1, 32, 17, 16];
// 조합표가 없는 해의 시드(기사 · 공식 조합표에 나온 것만). [대회, 남녀, 연도, 1번, 2번, 3번, 4번] — 이름|현
const JP_SEEDS = [
  ["haruko", "m", 2024, "駿台学園|東京", "鎮西|熊本", "福井工大福井|福井", "習志野|千葉"], ["haruko", "w", 2024, "古川学園|宮城", "下北沢成徳|東京", "都市大塩尻|長野", "誠英|山口"],
  ["haruko", "m", 2022, "東福岡|福岡", "駿台学園|東京", "鎮西|熊本", "清風|大阪"], ["haruko", "w", 2022, "就実|岡山", "下北沢成徳|東京", "大阪国際滝井|大阪", "金蘭会|大阪"],
  ["haruko", "m", 2021, "東山|京都", "駿台学園|東京", "松本国際|長野", "清風|大阪"], ["haruko", "w", 2021, "東九州龍谷|大分", "古川学園|宮城", "金蘭会|大阪", "共栄学園|東京"],
  ["haruko", "m", 2026, "駿台学園|東京", "鎮西|熊本", "市立尼崎|兵庫", "東亜学園|東京"], ["haruko", "w", 2026, "金蘭会|大阪", "就実|岡山", "福岡女学院|福岡", "下北沢成徳|東京"],
  ["haruko", "m", 2025, "駿台学園|東京", "鎮西|熊本", "東福岡|福岡", "福井工大福井|福井"], ["haruko", "w", 2025, "就実|岡山", "金蘭会|大阪", "下北沢成徳|東京", "東九州龍谷|大分"],
  ["haruko", "m", 2023, "日本航空|山梨", "東山|京都", "鎮西|熊本", "東福岡|福岡"], ["haruko", "w", 2023, "金蘭会|大阪", "古川学園|宮城", "就実|岡山", "八王子実践|東京"],
  ["haruko", "m", 2019, "鎮西|熊本"],
  ["ih", "m", 2026, "鎮西|熊本", "東山|京都", "清風|大阪", "駿台学園|東京"], ["ih", "w", 2026, "金蘭会|大阪", "就実|岡山", "東九州龍谷|大分", "富士見|静岡"],
  ["ih", "m", 2025, "駿台学園|東京"], ["ih", "w", 2022, "就実|岡山"],
  ["ih", "w", 2019, "金蘭会|大阪", "下北沢成徳|東京", "東九州龍谷|大分", "鹿児島南|鹿児島"]];
// 그해 시드: 손으로 넣은 조합표(jp_draw)는 자리로, 아니면 JP_SEEDS → Map(학교 키 → 시드 번호)
function jpSeedMap(tourn, yr, g) {
  const J = jp(), m = new Map(), k = (n, p) => jpDk(n, p, g, tourn);
  const man = (J.draw || []).filter(d => d.tourn === tourn && d.year === yr && d.gender === g && !d.auto);
  if (man.length) { for (const d of man) { const i = JP_SEED4.indexOf(d.slot); if (i >= 0 && !man.some(x => x.slot === d.slot && x !== d)) m.set(k(d.name, d.pref), i + 1); } return m; }
  for (const key of ((J._sd0 || {})[`${tourn}|${yr}|${g}`] || [])) m.set(key, 0);
  const r = JP_SEEDS.find(x => x[0] === tourn && x[1] === g && x[2] === yr);
  if (r) r.slice(3).forEach((t, i) => { const [n, p] = t.split("|"); m.set(k(n, p), i + 1); });
  return m;
}
function jpQualified(tourn, yr, g) {
  const J = jp(); if (!tourn || !(yr > 0)) return null;
  const ids = new Set();
  for (const r of (J.natReps || [])) if (r.tourn === tourn && r.year === yr && r.gender === g) { const s = r.school_id && jpSchool(r.school_id) ? jpSchool(r.school_id) : jpFindSchool(r.name, r.pref, g); if (s) ids.add(s.id); }
  for (const d of (J.draw || [])) if (d.tourn === tourn && d.year === yr && d.gender === g) { const s = jpFindSchool(d.name, d.pref, g); if (s) ids.add(s.id); }
  return ids.size ? ids : null;
}
function jpContenders(pf, tourn, yr, g, q) {
  const J = jp(), out = new Map(); if (q === undefined) q = jpQualified(tourn, yr, g);
  if (tourn && yr > 0) for (const d of (J.draw || []).filter(d => d.tourn === tourn && d.year === yr && d.gender === g && d.pref === pf && !d.auto && JP_SEED4.includes(d.slot))) {
    const s = jpFindSchool(d.name, pf, g), id = s ? s.id : "n:" + d.name;
    out.set(id, { id: s && s.id, name: d.name, seed: JP_SEED4.indexOf(d.slot) + 1, sc: 0.5 }); }
  for (const s of J.schools.filter(s => s.pref === pf && jpGenderOk(g, s.gender) && (!q || q.has(s.id)))) { const r = jpRank(s.id, g); if (r && r.rk <= 32 && !out.has(s.id)) out.set(s.id, { id: s.id, name: s.name_ja, rk: r.rk, sc: r.rk }); }
  return [...out.values()].sort((a, b) => a.sc - b.sc);
}
const jpPrefScore = (pf, tourn, yr, g, q) => { if (q === undefined) q = jpQualified(tourn, yr, g); const c = jpContenders(pf, tourn, yr, g, q); if (c.length) return c[0].sc;
  if (!q) return Math.min(1e4, jpPrefBest(pf) + 100);
  const J = jp(); return Math.min(1e4, ...J.schools.filter(s => s.pref === pf && q.has(s.id)).map(s => ((jpRank(s.id, g) || {}).rk || 1e4) + 100)); };
// 국민스포츠대회는 현 선발팀이라 랭킹 점수에는 안 넣고 기록에만 (현 대표) 로 표시
const jpLvlTxt = (t, y, l) => `${JP_TOURN[t]}${t === "kokutai" ? "(현 대표)" : ""} ${y} ${JP_LVL[l]}`;
// 선수: 학년도는 4월에 바뀜. jp_stars = 대표·수상 선수(손으로 모음), jp_roster = 하루코 출전 명단(학교를 열 때 불러옴)
const jpSY = () => { const d = new Date(); return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; };
const jpStarsOf = (id, g) => (jp().stars || []).filter(x => x.school_id === id && (!g || x.gender === g) && (!x.senior_year || x.senior_year >= jpSY()));
const jpIsRep = x => x.tags.some(t => /대표/.test(t));
async function jpLoadRoster(id) {
  const J = jp(); if (J.rosters[id]) return; J.rosters[id] = "loading";
  const r = await sb.from("jp_roster").select("gender,tourn,year,no,name,grade,height,cap").eq("school_id", id);
  J.rosters[id] = r.error ? [] : r.data || []; if (state.view === "jp" && J.school === id) { state.dirty = false; render(); }
}
// 지금 학년 = 그 대회 학년 + 지난 학년도 수 (하루코 Y 는 Y-1 학년도에 열림). 졸업한 선수는 뺌
function jpRosterNow(id, g) {
  const l = (jp().rosters[id] || []); if (!Array.isArray(l)) return null;
  const mine = l.filter(r => r.gender === g); if (!mine.length) return { rows: [], year: 0 };
  const y = Math.max(...mine.map(r => r.year)), sy = y - 1;
  return { year: y, rows: mine.filter(r => r.year === y).map(r => ({ ...r, now: r.grade + jpSY() - sy })).filter(r => r.now <= 3).sort((a, b) => b.now - a.now || a.no - b.no) };
}
function jpPlayersHtml(s) {
  const J = jp(), gs = s.gender === "mw" ? ["m", "w"] : [s.gender];
  if (!J.rosters[s.id]) jpLoadRoster(s.id);
  return gs.map(g => {
    const two = gs.length > 1 ? (g === "w" ? "여자 " : "남자 ") : "", stars = jpStarsOf(s.id, g), ro = jpRosterNow(s.id, g);
    const byName = Object.fromEntries(((ro && ro.rows) || []).map(r => [r.name, r]));
    const grade = x => x.senior_year ? 3 - (x.senior_year - jpSY()) : byName[x.name] ? byName[x.name].now : null;
    const starBox = stars.sort((a, b) => jpIsRep(b) - jpIsRep(a) || (grade(b) || 0) - (grade(a) || 0)).map(x => { const r = byName[x.name], gr = grade(x), h = x.height || (r && r.height);
      return `<div class="panel jp-star"><div class="row between"><span class="jp-st"><b>${esc(x.name_ko || x.name)}</b>${x.name_ko && x.roman ? `<span class="jp-ja">${esc(x.roman)}</span>` : ""}</span><span class="small muted">${[gr ? gr + "학년" : "", x.team_pos && x.pos && x.team_pos !== x.pos ? `팀 ${x.team_pos} · 대표 ${x.pos}` : x.pos || x.team_pos || "", h ? h + "cm" : ""].filter(Boolean).join(" · ")}</span></div><div class="jp-chips">${x.tags.map(t => `<span class="chip ${/대표/.test(t) ? "warn" : ""}">${esc(t)}</span>`).join("")}</div></div>`; }).join("");
    const starSet = new Set(stars.map(x => x.name)), koOf = Object.fromEntries(stars.filter(x => x.name_ko).map(x => [x.name, x.name_ko]));
    const table = ro === null ? `<p class="small muted">명단 불러오는 중…</p>` : ro.rows.length ? `<div class="tw"><table class="roster jp-ro"><thead><tr><th class="num">번호</th><th>이름</th><th>지금</th><th>키</th></tr></thead><tbody>${ro.rows.map(r => `<tr${starSet.has(r.name) ? ' class="jp-hot"' : ""}><td class="num">${r.no}</td><td><b>${esc(r.name)}</b>${koOf[r.name] ? ` <span class="small muted">${esc(koOf[r.name])}</span>` : ""}${r.cap ? ` <span class="chip t-cap">주장</span>` : ""}${starSet.has(r.name) ? ` <span class="chip warn t-cap">★</span>` : ""}</td><td>${r.now}학년</td><td>${r.height || ""}</td></tr>`).join("")}</tbody></table></div>` : "";
    if (!starBox && !table && !(jpRank(s.id, g) || {}).best_tourn) return "";
    const ih = `<a class="btn link small" href="${jpGoogle(`site:getsuvolley.com インターハイ2026 ${g === "w" ? "女子" : "男子"} ${s.name_ja.replace(/高校$/, "")}`)}" target="_blank" rel="noopener noreferrer">인터하이 2026 명단 (월간배구) ↗</a>`;
    return `<section class="sec"><div class="row between"><h3>${two}선수</h3>${ih}</div>${starBox ? `<div class="boxes">${starBox}</div>` : ""}
      ${ro && ro.rows.length ? `<details class="jp-rod" ${starBox ? "" : "open"}><summary class="small muted">하루코 ${ro.year} 명단 · 지금 학년 기준 ${ro.rows.length}명</summary>${table}<a class="btn link small" href="${jpGoogle(`site:getsuvolley.com 春高${ro.year} ${g === "w" ? "女子" : "男子"} ${s.name_ja.replace(/高校$/, "")}`)}" target="_blank" rel="noopener noreferrer">포지션은 월간배구 명단에서 ↗</a></details>` : table}</section>`;
  }).join("");
}
const jpByRank = g => (a, b) => ((jpRank(a.id, g) || {}).rk || 1e4) - ((jpRank(b.id, g) || {}).rk || 1e4) || a.name_ko.localeCompare(b.name_ko, "ko");
// 현 대회(하루코·인터하이·지역대회 현 예선) 4강 이상: koko-volley 결과(jp_pref_top)의 학교 이름을 같은 현의 학교 사전과 맞춤
const JP_PREF_T = { haruko: "하루코", ih: "인터하이", block: "지역대회" };
const jpNorm = t => String(t || "").normalize("NFKC").replace(/\s+/g, "");
function jpLinkPref(J) {
  const by = {}; for (const x of J.schools) (by[x.pref] = by[x.pref] || []).push(x);
  const hit = (sc, n) => { const base = jpNorm(sc.name_ja).replace(/(高等学校|高校)$/, ""); if (base === n || jpNorm(sc.name_ja) === n) return true;
    return (sc.aliases || []).some(a => { if (a.startsWith("re:")) { try { return new RegExp(a.slice(3)).test(n); } catch (e) { return false; } } return jpNorm(a) === n || n.includes(jpNorm(a)) && jpNorm(a).length >= 4; }) || n.length >= 3 && base.length >= 3 && (n.includes(base) || base.includes(n)); };
  const cache = {}; J.prefRes = {};
  for (const r of J.prefTop || []) {
    const k = r.pref + "|" + r.name, n = jpNorm(r.name);
    if (!(k in cache)) { const c = (by[r.pref] || []).filter(sc => hit(sc, n)); cache[k] = c.length ? (c.find(sc => jpNorm(sc.name_ja).replace(/(高等学校|高校)$/, "") === n) || c[0]).id : null; }
    if (cache[k]) (J.prefRes[cache[k]] = J.prefRes[cache[k]] || []).push(r);
  }
  for (const id in J.prefRes) J.prefRes[id].sort((a, b) => b.year - a.year || a.place - b.place);
  J.prefSid = cache;
}
const jpPrefOf = (id, g) => ((jp().prefRes || {})[id] || []).filter(r => !g || r.gender === g);
const jpPrefTxt = r => `현 ${JP_PREF_T[r.tourn] || ""} ${r.year} ${JP_PLACE[r.place]}`;
const jpGoogle = q => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
const jpGenderOk = (g, x) => x === "mw" || x === g;
// 남녀부 다 있는 학교(mw)와 여자부만인 학교가 붙으면 여자 경기 (「城南 vs 富岡東」), 남자부만인 학교가 하나라도 있으면 남자
const jpG = v => { if (v.gender) return v.gender; const gs = (v.schools || []).map(id => (jpSchool(id) || {}).gender); return gs.includes("w") && !gs.includes("m") ? "w" : "m"; };
// 학교 탐방: 탐방 재생목록 + 다른 채널의 잠입·밀착 영상(「연습·탐방」 태그). 대회 목록에는 안 나옴
const jpIsVisit = v => v.tourn === "practice" || (jp().sources.find(s => s.id === v.source) || {}).role === "visit";
function jpSchoolCount() {
  const J = jp(); if (J._cnt && J._cntK === J.videos.length) return J._cnt;
  const cnt = {}; for (const g of jpMatches(J.videos)) for (const sid of new Set(g.flat().flatMap(v => v.schools || []))) cnt[sid] = (cnt[sid] || 0) + 1;
  J._cnt = cnt; J._cntK = J.videos.length; return cnt;
}
// 학교 한 줄 (박스): 이름 · 일본어 · 가장 좋은 전국/현 성적 · 영상 수
function jpSchoolRow(s, cnt) {
  const J = jp(), r = jpRank(s.id, J.g), pr = jpPrefOf(s.id, J.g)[0];
  const badge = r && r.best_tourn ? `<span class="chip ${r.best_lvl >= 6 ? "warn" : ""}">${esc(jpLvlTxt(r.best_tourn, r.best_year, r.best_lvl))}</span>` : pr ? `<span class="chip">${esc(jpPrefTxt(pr))}</span>` : "";
  const reps = jpStarsOf(s.id, J.g).filter(jpIsRep).length;
  return `<button type="button" class="panel jp-srow" data-act="jpschool" data-id="${esc(s.id)}"><span class="jp-rk ${r && r.rk <= 10 ? "top" : ""}">${r ? r.rk : "–"}</span><span class="jp-st"><b>${esc(s.name_ko)}</b>${J.pref ? "" : `<span class="jp-ja">${JP_PREF[s.pref] ? JP_PREF[s.pref][0] : ""}</span>`}${badge || reps ? `<span class="jp-bd">${badge}${reps ? `<span class="chip">대표 ${reps}명</span>` : ""}</span>` : `<span class="jp-bd" aria-hidden="true" style="visibility:hidden"><span class="chip">-</span></span>`}</span><span class="small muted jp-vc">영상 ${cnt[s.id] || 0}</span></button>`;
}
function jpSearchSchools(q) {
  const J = jp(); q = jpNorm(q); if (!q) return "";
  const cnt = jpSchoolCount();
  const byP = new Set((J.stars || []).filter(x => x.gender === J.g && [x.name, x.name_ko, x.roman].some(n => n && jpNorm(n).toLowerCase().includes(q.toLowerCase()))).map(x => x.school_id));
  const l = J.schools.filter(s => jpGenderOk(J.g, s.gender) && (byP.has(s.id) || jpNorm(s.name_ko).includes(q) || jpNorm(s.name_ko_old || "").includes(q) || jpNorm(s.kana || "").includes(q) || jpNorm(s.name_ja).includes(q) || (JP_PREF[s.pref] || [""])[0].includes(q) || s.pref.includes(q))).sort(jpByRank(J.g)).slice(0, 40);
  return l.length ? `<div class="boxes">${l.map(s => jpSchoolRow(s, cnt)).join("")}</div>` : emptyLine("찾는 학교 없음");
}
// 일본 지도(js/jpmap.js): 현마다 진하기 = 개수, 지역을 고르면 그 지역으로 확대 + 현 이름 (2026-12-17)
// info(k) → { n, has }, reg = 고른 지역(없으면 전국), mode = "y"(현 예선) | "s"(학교)
function jpMapHtml(info, reg, mode) {
  const M = typeof JPMAP === "undefined" ? null : JPMAP; if (!M) return "";
  const J = jp(), keys = Object.keys(JP_PREF).filter(k => M.p[k]), I = Object.fromEntries(keys.map(k => [k, info(k)])), max = Math.max(1, ...keys.map(k => I[k].n));
  let tf = "translate(0px, 0px) scale(1)", sc = 1;
  if (reg != null) {
    const ks = keys.filter(k => JP_PREF[k][1] === reg && k !== "沖縄"), bb = ks.reduce((a, k) => { const b = M.b[k]; return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; }, [1e9, 1e9, -1e9, -1e9]);
    const pad = 16, bw = bb[2] - bb[0] + pad * 2, bh = bb[3] - bb[1] + pad * 2;
    sc = Math.min(5, M.w / bw, M.h / bh);
    const tx = M.w / 2 - sc * (bb[0] + bb[2]) / 2, ty = M.h / 2 - sc * (bb[1] + bb[3]) / 2;
    tf = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${sc.toFixed(3)})`;
  }
  // 진하기 = 강호: 전국에 올라간 학교 중 1~4시드 · 랭킹 8위 안 3 · 32위 안 2 · 랭킹 있음 1 (2026-12-18, 영상 수 기준에서 바꿈, 지도에 개수 안 씀)
  const lv = k => { const r = I[k].best != null ? I[k].best : jpPrefBest(k); return r <= 8 ? 3 : r <= 32 ? 2 : r < 1e4 ? 1 : 0; };
  const paths = keys.map(k => { const inR = reg == null || JP_PREF[k][1] === reg, live = reg == null ? true : inR && (I[k].n || I[k].has);
    return `<path class="jm-p l${lv(k)}${inR ? "" : " dim"}${live ? " on" : ""}" d="${M.p[k]}"${live ? ` data-act="jpmap" data-k="${mode}" data-v="${k}"` : ""}><title>${JP_PREF[k][0]}</title></path>`; }).join("");
  const labels = reg == null ? "" : keys.filter(k => JP_PREF[k][1] === reg).map(k => { const [x, y] = M.c[k], fs = 21 / sc;
    return `<text class="jm-t${I[k].n || I[k].has ? "" : " no"}" x="${x}" y="${y}" font-size="${fs.toFixed(2)}">${JP_PREF[k][0]}</text>`; }).join("");
  const prev = J.mapTf && J.mapTf[mode] || tf;
  J.mapTf = { ...(J.mapTf || {}), [mode]: tf };
  requestAnimationFrame(jpMapAnim);
  const [bx, by, bw2, bh2] = M.box;
  return `<div class="jp-map"><svg viewBox="0 0 ${M.w} ${M.h}" role="img" aria-label="일본 지도"><g class="jm-g" style="transform:${prev}" data-tf="${tf}"><rect class="jm-box" x="${bx}" y="${by}" width="${bw2}" height="${bh2}" rx="8"/>${paths}${labels}</g></svg>
    ${reg != null ? `<button class="btn link small back jm-all" type="button" data-act="jpmapall" data-k="${mode}">전국</button><span class="jm-rn">${JP_REGIONS[reg]}</span>` : ""}</div>`;
}
function jpMapAnim() { document.querySelectorAll(".jm-g[data-tf]").forEach(g => { if (g.style.transform === g.dataset.tf) return; if (reduceMotion()) { g.style.transform = g.dataset.tf; return; } g.getBoundingClientRect(); g.classList.add("mv"); g.style.transform = g.dataset.tf; }); }
// 대회 탭: 고른 대회 · 연도 · 남녀로 보여 줄 영상 (연도 -2 = 역대 결과, -1 = 연도 모름)
const JP_T = ["haruko", "ih", "kokutai", "sakura", "block"];
function jpTournCtx() {
  const J = jp(), isB = J.tourn === "block", rg = isB && J.rg != null ? J.rg : null;
  const inT = J.videos.filter(v => v.tourn === J.tourn && jpG(v) === J.g && !jpIsVisit(v) && (rg == null || jpRegionOf(v) === rg));
  const resY = isB ? (J.blockTop || []).filter(r => r.gender === J.g && (rg == null || JP_BLOCK_RG[r.region] === rg)).map(r => r.year) : jpResYears(J.tourn, J.g);
  const drY = isB ? [] : (J.draw || []).filter(r => r.tourn === J.tourn && r.gender === J.g).map(r => r.year);
  const years = [...new Set([...inT.map(v => v.year), ...resY, ...drY].filter(Boolean))].sort((a, b) => b - a);
  const noYear = inT.some(v => !v.year), hasHist = !isB && resY.length > 1;
  const yr = J.year === -1 && noYear ? -1 : J.year === -2 && hasHist ? -2 : years.includes(J.year) ? J.year : years[0] || (noYear ? -1 : 0);
  const l = yr === -2 ? [] : inT.filter(v => yr === -1 ? !v.year : !yr || v.year === yr);
  // 하루코 · 인터하이는 전국 대회 | 현 예선 둘로. 기본은 전국 대회가 열렸으면 전국, 아니면 현 예선
  const split = ["haruko", "ih"].includes(J.tourn) && yr !== -2;
  const yosen = split ? l.filter(v => jpRndKey(v) === "yosen") : [], nat = split ? l.filter(v => jpRndKey(v) !== "yosen") : l;
  const started = yr > 0 && JP_NAT_START[J.tourn] && iso(today()) >= yr + JP_NAT_START[J.tourn];
  const hasPref = yr > 0 && [...(J.prefTop || []), ...(J.natReps || [])].some(r => r.tourn === J.tourn && r.year === yr && r.gender === J.g);
  const hasDraw = yr > 0 && (J.draw || []).some(r => r.tourn === J.tourn && r.year === yr && r.gender === J.g);
  const stage = !split ? null : J.stage === "nat" || J.stage === "yosen" ? J.stage : (started && nat.length) || hasDraw || (!yosen.length && !hasPref) ? "nat" : "yosen";
  const seg = split && (nat.length > 0 || hasDraw) && (yosen.length > 0 || hasPref);
  return { isB, rg, inT, years, noYear, hasHist, yr, l, split, seg, yosen, nat, stage, hasDraw };
}
const jpYearLab = y => y === -2 ? "역대 결과" : y === -1 ? "연도 모름" : y ? String(y) : "연도";
// 거르기: 웹은 한 줄(대회 칸 · 연도 · 남녀), 휴대폰은 요약 버튼 하나 → 아래 창
function jpFiltBar(c) {
  const J = jp(), ys = [...(c.hasHist ? [-2] : []), ...c.years, ...(c.noYear ? [-1] : [])];
  const seg = (act, opts, cur) => `<div class="seg" role="tablist">${opts.map(([k, lab]) => `<button type="button" class="seg-tab ${String(cur) === String(k) ? "on solid" : ""}" data-act="${act}" data-v="${k}">${lab}</button>`).join("")}</div>`;
  const sel = (id, opts, cur) => `<label class="jp-sel"><select id="${id}">${opts.map(([k, lab]) => `<option value="${k}" ${String(cur) === String(k) ? "selected" : ""}>${lab}</option>`).join("")}</select></label>`;
  const web = `<div class="jp-filt-w">${seg("jptourn", JP_T.map(k => [k, JP_TOURN[k]]), J.tourn)}${ys.length ? sel("jpYearSel", ys.map(y => [y, jpYearLab(y)]), c.yr) : ""}${c.isB ? sel("jpRgSel", [["", "전체 지역"], ...JP_REGIONS.map((n, i) => [i, n])], c.rg == null ? "" : c.rg) : ""}${seg("jpg", [["m", "남자"], ["w", "여자"]], J.g)}</div>`;
  const sum = [JP_TOURN[J.tourn], c.isB && c.rg != null ? JP_REGIONS[c.rg] : "", ys.length ? jpYearLab(c.yr) : "", J.g === "w" ? "여자" : "남자"].filter(Boolean).join(" · ");
  return `${web}<button type="button" class="jp-filt-m" data-act="jpfilt" aria-haspopup="dialog"><span>${esc(sum)}</span><span class="jp-filt-ic" aria-hidden="true">▾</span></button>`;
}
function jpFiltSheet() {
  const J = jp(), c = jpTournCtx(), ys = [...c.years, ...(c.noYear ? [-1] : []), ...(c.hasHist ? [-2] : [])];
  const grp = (lab, act, opts, cur, cls = "") => `<div class="jp-og"><span class="jp-ol">${lab}</span><div class="jp-opts ${cls}">${opts.map(([k, l2]) => `<button type="button" class="jp-opt ${String(cur) === String(k) ? "on" : ""}" data-act="${act}" data-v="${k}">${l2}</button>`).join("")}</div></div>`;
  const el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="jp-fs"><div class="row between"><h3>거르기</h3><button class="btn link" type="button" data-act="sheetclose">완료</button></div>
    ${grp("대회", "jptourn", JP_T.map(k => [k, JP_TOURN[k]]), J.tourn)}
    ${grp("남녀", "jpg", [["m", "남자"], ["w", "여자"]], J.g, "two")}
    ${c.isB ? grp("지역", "jprg", [["", "전체"], ...JP_REGIONS.map((n, i) => [i, n])], c.rg == null ? "" : c.rg) : ""}
    ${ys.length ? grp("연도", "jpyear", ys.map(y => [y, jpYearLab(y)]), c.yr, "yrs") : ""}</div>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
document.addEventListener("change", e => { const x = e.target; if (!x || !["jpYearSel", "jpRgSel"].includes(x.id)) return; const J = jp();
  if (x.id === "jpYearSel") { J.year = Number(x.value); J.stage = null; J.ypref = null; } else { J.rg = x.value === "" ? null : Number(x.value); J.year = 0; }
  J.search = null; state.dirty = false; render(); });
function viewJp() {
  const J = jp();
  if (!J.loaded) { if (!J.err) jpLoad(); return J.err ? `<div class="panel empty"><strong>불러오기 실패</strong><span>${esc(J.err)}</span></div>` : loaderHtml(); }
  if (J.school) return jpSchoolPage(jpSchool(J.school));
  const seg = `<div class="seg fill sc-tabs" role="tablist">${[["school", "학교"], ["tourn", "대회"], ["visit", "학교 탐방"]].map(([k, l]) => `<button type="button" class="seg-tab ${J.tab === k ? "on solid" : ""}" role="tab" aria-selected="${J.tab === k}" data-act="jptab" data-k="${k}">${l}</button>`).join("")}</div>`;
  const gsel = `<div class="sc-row">${[["m", "남자"], ["w", "여자"]].map(([k, l]) => `<button type="button" class="chip sc-chip ${J.g === k ? "on" : ""}" data-act="jpg" data-v="${k}">${l}</button>`).join("")}</div>`;
  let body = "";
  if (J.tab === "school") {
    // 지역 → 현 → 학교 순서로 한 단계씩. 이름으로 바로 찾기도
    const cnt = jpSchoolCount();
    const list = J.schools.filter(s => jpGenderOk(J.g, s.gender)).sort(jpByRank(J.g));
    const prefsOf = i => Object.keys(JP_PREF).filter(pf => JP_PREF[pf][1] === i);
    const inPref = pf => list.filter(s => s.pref === pf);
    const top = l => l.slice(0, 3).map(s => esc(s.name_ko)).join(" · ");
    const back = (act, v, lab) => `<button class="btn link small back" type="button" data-act="${act}" data-v="${v}">${lab}</button>`;
    let inner;
    if (J.pref && JP_PREF[J.pref]) {
      const l = inPref(J.pref), reg = JP_PREF[J.pref][1];
      inner = `<div class="row">${back("jpreg", reg, JP_REGIONS[reg])}</div><div class="jp-head"><h3>${JP_PREF[J.pref][0]}</h3><span class="small muted">${l.length}개교</span></div>
        ${l.length ? `<div class="boxes box-cols">${l.map(s => jpSchoolRow(s, cnt)).join("")}</div>` : emptyLine("이 현의 학교 없음")}`;
    } else {
      const regs = JP_REGIONS.map((name, i) => ({ i, name, l: list.filter(s => JP_PREF[s.pref] && JP_PREF[s.pref][1] === i) }));
      const ranked = list.filter(s => jpRank(s.id, J.g)), more = J.rankMore ? 100 : 20;
      const rg = J.reg != null && JP_REGIONS[J.reg] ? J.reg : null;
      const side = rg != null ? `<div class="boxes">${(ps => ps.some(pf => inPref(pf).length) ? ps.filter(pf => inPref(pf).length) : ps)(prefsOf(rg)).map(pf => { const l = inPref(pf); return `<button type="button" class="panel jp-box ${l.length ? "" : "jp-zero"}" data-act="jppref" data-v="${pf}"><b>${JP_PREF[pf][0]}</b><span class="small muted">${l.length ? `${l.length}개교 · ${top(l)}` : "학교 없음"}</span></button>`; }).join("")}</div>`
        : `<div class="boxes">${(regs.some(r => r.l.length) ? regs.filter(r => r.l.length) : regs).map(r => `<button type="button" class="panel jp-box ${r.l.length ? "" : "jp-zero"}" data-act="jpreg" data-v="${r.i}"><b>${r.name}</b><span class="small muted">${r.l.length ? `${r.l.length}개교 · ${top(r.l)}` : "학교 없음"}</span></button>`).join("")}</div>`;
      inner = `${ranked.length ? `<div class="jp-head"><h3>랭킹</h3><span class="small muted">최근 대회 성적</span></div>
        <div class="boxes box-cols">${ranked.slice(0, more).map(s => jpSchoolRow(s, cnt)).join("")}</div>` : ""}
        ${ranked.length > more ? `<div class="row"><button class="btn small" type="button" data-act="jprankmore">더 보기</button></div>` : ""}
        <div class="jp-head" id="jp-regs"><h3>지역별</h3></div>
        <div class="jp-mapwrap">${jpMapHtml(k => ({ n: inPref(k).length, has: false }), rg, "s")}${side}</div>`;
    }
    body = `<div class="row between">${gsel}</div>
      <label class="fl wide jp-q"><input id="jpq" type="search" placeholder="학교 · 선수 찾기" value="${esc(J.q || "")}" autocomplete="off"></label>
      <div id="jp-sres">${jpSearchSchools(J.q)}</div><div id="jp-browse" ${J.q ? "hidden" : ""}>${inner}</div>`;
  } else if (J.tab === "tourn") {
    // 2026-12-17 정리: 대회 · 연도 · 남녀는 거르기 하나(휴대폰 = 요약 버튼 → 아래 창, 웹 = 한 줄), 하루코 · 인터하이는 전국 대회 | 현 예선 두 칸
    const c = jpTournCtx(), { isB, yr, l } = c;
    const resCard = isB ? (c.rg != null && yr > 0 ? jpBlockResults(c.rg, yr, J.g) : "") : yr === -2 ? jpResultHistory(J.tourn, J.g) : yr > 0 && c.stage !== "yosen" ? jpResultCard(J.tourn, yr, J.g) : "";
    const RK = Object.fromEntries(JP_RND.map(([k], i) => [k, i]));
    let main;
    if (yr === -2) main = "";
    else if (c.stage === "yosen") main = jpYosenPref(c.yosen, J.tourn, yr, J.g);
    else {
      const src = c.stage === "nat" ? c.nat : l;
      const groups = isB ? JP_BLOCK_KIND.map(([lab]) => [lab, src.filter(v => jpBlockKind(v) === lab).sort((a2, b2) => (RK[jpRndKey(a2)] ?? 99) - (RK[jpRndKey(b2)] ?? 99))]).filter(([, x]) => x.length) : jpRoundSections(src, ["haruko", "ih", "kokutai"].includes(J.tourn), J.tourn);
      const brk = c.hasDraw && (c.stage === "nat" || (!c.split && J.tourn === "kokutai")) ? jpBracket(J.tourn, yr, J.g) : "";
      main = brk + (groups.length ? groups.map(([lab, x]) => `<section class="sec"><h3>${lab} <span class="small muted">${jpCount(x)}</span></h3>${jpList(x)}</section>`).join("") : brk ? "" : emptyLine("영상 없음"));
    }
    const stageSeg = c.seg ? `<div class="seg fill jp-stage" role="tablist">${[["nat", "전국 대회", c.nat], ["yosen", "현 예선", c.yosen]].map(([k, lab, x]) => `<button type="button" class="seg-tab ${c.stage === k ? "on solid" : ""}" role="tab" aria-selected="${c.stage === k}" data-act="jpstage" data-v="${k}">${lab} <span class="jp-sn">${x.length ? jpCount(x) : ""}</span></button>`).join("")}</div>` : "";
    const inPref = c.stage === "yosen" && J.ypref;
    body = `${inPref ? "" : `${jpFiltBar(c)}${stageSeg}`}${resCard}${main}
      ${inPref || yr === -2 ? "" : jpSearchBox(`${JP_TOURN_Q[J.tourn] || ""} ${yr > 0 ? yr : ""} ${J.g === "w" ? "女子" : "男子"}`)}`;
  } else {
    const l = J.videos.filter(jpIsVisit);
    const by = {}; for (const v of l) for (const s of (v.schools.length ? v.schools : ["?"])) (by[s] = by[s] || []).push(v);
    body = Object.entries(by).sort((a, b) => a[0] === "?" ? 1 : b[0] === "?" ? -1 : 0).map(([sid, x]) => { const s = jpSchool(sid);
      return `<section class="sec"><h3>${s ? `<button type="button" class="btn link" data-act="jpschool" data-id="${esc(s.id)}">${esc(s.name_ko)}</button> <span class="small muted">${JP_PREF[s.pref] ? JP_PREF[s.pref][0] : ""}</span>` : "기타"}</h3>${jpList(x)}</section>`; }).join("") || emptyLine("탐방 영상 없음");
  }
  return `<section class="sec"><div class="sec-head"><h2>일본 고교</h2></div>${seg}${body}</section>`;
}
function jpSchoolPage(s) {
  const J = jp(); if (!s) { J.school = null; return viewJp(); }
  const l = J.videos.filter(v => (v.schools || []).includes(s.id));
  const visit = l.filter(jpIsVisit), games = l.filter(v => !jpIsVisit(v));
  const order = ["haruko", "ih", "kokutai", "sakura", "block", "practice", "univ", "other", null];
  const isOld = v => v.year && v.year < JP_RECENT;
  const groups = order.map(k => [k, games.filter(v => (v.tourn || "other") === k && !isOld(v)).sort((a, b) => (b.year || 0) - (a.year || 0))]).filter(([, x]) => x.length);
  const olds = games.filter(isOld).sort((a, b) => b.year - a.year);
  if (olds.length) groups.push(["old", olds]);
  // 대회를 하나 골라서: 전국 본선(결승 → 1회전) → 현 예선 순
  const sel = groups.some(([k]) => k === J.stourn) ? J.stourn : (groups[0] || [])[0];
  const cur = groups.find(([k]) => k === sel), allL = cur ? cur[1] : [];
  // 연도 고르기 (그 대회 영상에 있는 연도만)
  const years = [...new Set(allL.map(v => v.year).filter(Boolean))].sort((a, b) => b - a);
  const yr = years.includes(J.syear) ? J.syear : null, curL = yr ? allL.filter(v => v.year === yr) : allL;
  const nat = ["haruko", "ih", "kokutai"].includes(sel);
  const secs = sel === "old" || !nat && !["kokutai", "sakura", "block"].includes(sel) ? [["", curL]] : jpRoundSections(curL, nat, sel);
  const q = s.name_ja.replace(/高校$/, "");
  return `<section class="sec"><div class="row"><button class="btn link small back" type="button" data-act="jpback">목록</button></div>
    <div class="jp-head"><h2 class="dyn">${esc(s.name_ko)}</h2><span class="small muted">${JP_PREF[s.pref] ? JP_PREF[s.pref][0] : esc(s.pref)}${s.gender === "w" ? " · 여자부" : s.gender === "mw" ? " · 남녀" : ""}</span></div>
    ${(() => { const gs = s.gender === "mw" ? ["m", "w"] : [s.gender], two = gs.length > 1;
      const hs = gs.flatMap(g => ((jpRank(s.id, g) || {}).hist || []).map(h => ({ ...h, g }))).sort((a, b) => b.y - a.y || b.l - a.l);
      const chip = h => `<span class="chip ${h.l >= 6 ? "warn" : ""}">${two ? (h.g === "w" ? "여 " : "남 ") : ""}${esc(jpLvlTxt(h.t, h.y, h.l))}</span>`;
      const now = hs.filter(h => h.y >= JP_RECENT), old = hs.filter(h => h.y < JP_RECENT);
      const rk = gs.map(g => [g, jpRank(s.id, g)]).filter(([, r]) => r).map(([g, r]) => `${two ? (g === "w" ? "여자 " : "남자 ") : ""}${r.rk}위`).join(" · ");
      return `<div class="panel jp-honor"><div class="row between"><b>대회 성적${rk ? ` <span class="chip on">랭킹 ${rk}</span>` : ""}</b><a class="btn link small" href="${jpGoogle(`${q} バレー 春高 インターハイ 結果`)}" target="_blank" rel="noopener noreferrer">구글에서 찾기 ↗</a></div>
        ${now.length ? `<div class="jp-chips">${now.map(chip).join("")}</div>` : `<span class="small muted">${JP_RECENT}년 이후 전국대회 기록 없음</span>`}
        ${old.length ? `<details><summary class="small muted">그 외 (${JP_RECENT - 1}년 이전) ${old.length}</summary><div class="jp-chips">${old.map(chip).join("")}</div></details>` : ""}
        ${(() => { const pr = jpPrefOf(s.id); return pr.length ? `<b class="jp-sub">현 대회</b><div class="jp-chips">${pr.map(r => `<span class="chip ${r.place === 1 ? "warn" : ""}">${s.gender === "mw" ? (r.gender === "w" ? "여 " : "남 ") : ""}${esc(jpPrefTxt(r))}</span>`).join("")}</div>` : ""; })()}</div>`; })()}
    ${jpPlayersHtml(s)}
    ${visit.length ? `<section class="sec"><h3>학교 탐방 <span class="small muted">${visit.length}</span></h3>${jpList(visit)}</section>` : ""}
    ${groups.length ? `<div class="sc-row jp-regs">${groups.map(([k, x]) => `<button type="button" class="chip sc-chip ${k === sel ? "on" : ""}" data-act="jpstourn" data-v="${k || ""}">${k === "old" ? `그 외 (${JP_RECENT - 1}년 이전)` : k ? JP_TOURN[k] : "기타"} <span class="small">${jpCount(x)}</span></button>`).join("")}</div>
      ${years.length > 1 ? `<div class="sc-row jp-years">${[[null, "전체"], ...years.map(y => [y, y + "년"])].map(([y, l2]) => `<button type="button" class="chip sc-chip ${y === yr ? "on" : ""}" data-act="jpsyear" data-v="${y || ""}">${l2}${y ? ` <span class="small">${jpCount(allL.filter(v => v.year === y))}</span>` : ""}</button>`).join("")}</div>` : ""}
      ${secs.map(([lab, x]) => `<section class="sec">${lab ? `<h3>${lab} <span class="small muted">${jpCount(x)}</span></h3>` : ""}${jpList(x)}</section>`).join("")}` : ""}
    ${!l.length ? emptyLine("모아 둔 영상 없음") : ""}
    ${jpSearchBox(`${q} バレー`, [["", "전체"], ["春高", "하루코"], ["インターハイ", "인터하이"], ["練習", "연습"]])}</section>`;
}
// 유튜브 검색 (서버 jp-search): 일본어 검색어는 앱이 만들어 줌
// 하루코 · 인터하이 현 예선: 지역별 현 목록(우승 학교 · 경기 수) → 현을 누르면 그 현 결과 · 경기 · 유튜브 찾기 (2026-12-17, 칩 대신 목록)
// 대진표 학교 키: 학교 사전에서 찾으면 학교 id, 아니면 이름(고교 · 工業/商業 → 工/商) — 출처마다 '県立岐阜商業' · '県岐阜商'처럼 이름이 달라도 같게
function jpDk(n, p, g, t) {
  if (t === "kokutai") return "pref:" + (p || String(n).replace(/\(.*$/, ""));
  const J = jp(), c = J._dk || (J._dk = new Map()), k = `${g}|${p || ""}|${n}`;
  if (!c.has(k)) { const b = jpNorm(n).replace(/(高等学校|高校|高)$/, "").replace(/(工|商)業$/, "$1"), s = [n, b, b.replace(/(工|商)$/, "$1業")].reduce((f, x) => f || jpFindSchool(x, p || null, g), null); c.set(k, s ? s.id : b); }
  return c.get(k);
}
// 지난 대회 대진표: 손으로 넣은 jp_draw 가 없는 해는 결승부터 거꾸로 경기 결과(jp_matches 1회전~결승)를 따라가 자리(slot)를 만듦 (2026-12-18)
// 한 경기라도 빠지면(2회전 이상에서 상대를 못 찾으면) 그해는 만들지 않음. 1회전이 없는 자리 = 2회전부터. 자리 순서는 공식 조합표가 아니라서 auto: true → 시드(강호)로 안 씀
const JP_DRS = ["R1", "R2", "R3", "QF", "SF", "F"];
// 대회별 회전 (국민스포츠대회는 3회전 없음: 1회전 · 2회전 · 8강 · 4강 · 결승, 2026-12-18)
const jpRounds = t => t === "kokutai" ? ["R1", "R2", "QF", "SF", "F"] : JP_DRS;
function jpDeriveDraws(J) {
  const have = new Set((J.draw || []).map(r => `${r.tourn}|${r.year}|${r.gender}`)), grp = {};
  for (const m of [...(J.drawM || []), ...(J.top || [])]) if (["haruko", "ih", "kokutai"].includes(m.tourn) && jpRounds(m.tourn).includes(m.rnd) && m.a_sets != null && m.a_sets !== m.b_sets) { const k = `${m.tourn}|${m.year}|${m.gender}`; if (!have.has(k)) (grp[k] = grp[k] || []).push(m); }
  const out = [];
  for (const [k, ms] of Object.entries(grp)) {
    const [tourn, ys, g] = k.split("|"), year = Number(ys), by = {}, RS = jpRounds(tourn), D = RS.length - 1;
    for (const m of ms) (by[m.rnd] = by[m.rnd] || []).push(m);
    const f = (by.F || [])[0]; if (!f) continue;
    const sub = (n, p, ri) => {
      if (ri < 0) return { n, p };
      const key = jpDk(n, p, g, tourn), m = (by[RS[ri]] || []).find(x => jpDk(x.a_name, x.a_pref, g, tourn) === key || jpDk(x.b_name, x.b_pref, g, tourn) === key);
      if (!m) return ri === 0 ? { n, p } : null;
      const a = sub(m.a_name, m.a_pref, ri - 1), b = sub(m.b_name, m.b_pref, ri - 1);
      return a && b ? { kids: [a, b] } : null;
    };
    const top = sub(f.a_name, f.a_pref, D); if (!top) continue;
    // 시드 아는 해는 공식 자리처럼 돌려 놓음: 1번 맨 위 · 2번 맨 아래 · 3번 오른쪽 맨 위 · 4번 왼쪽 맨 아래
    // 하루코 시드 자리 = 네 구역마다 2회전부터인 학교가 하나뿐인 쪽(1/8)의 그 학교 (공식 조합표 틀, 2018~2026 확인) → 번호 모르면 0
    const N = 1 << D, tg = [0, N - 1, N / 2, N / 2 - 1], lv = (nd, n) => n === 0 ? [nd] : nd.kids ? [...lv(nd.kids[0], n - 1), ...lv(nd.kids[1], n - 1)] : [];
    const dk = nd => jpDk(nd.n, nd.p, g, tourn), has = (nd, key) => nd.kids ? nd.kids.some(c => has(c, key)) : dk(nd) === key;
    if (tourn === "haruko" && D === 5) { const z = [];
      for (const q of lv(top, 2)) { const one = (q.kids || []).map(e => lv(e, D - 3).filter(u => !u.kids)).filter(b => b.length === 1); if (one.length === 1) z.push(dk(one[0][0])); }
      if (z.length) (J._sd0 = J._sd0 || {})[k] = z; }
    const sm = jpSeedMap(tourn, year, g);
    if (sm.size) { const done = new Set(), known = [...sm].filter(x => x[1] > 0).sort((a, b) => a[1] - b[1]);
      const orient = (nd, d) => { if (!nd.kids || d >= D) return;
        for (const [key, sd] of known) { if (done.has(nd)) break; const at = nd.kids.findIndex(c => has(c, key)); if (at < 0) continue; const want = (tg[sd - 1] >> (D - 1 - d)) & 1; if (at !== want) nd.kids.reverse(); done.add(nd); }
        nd.kids.forEach(c => orient(c, d + 1)); };
      orient(top, 0);
      // 번호 모르는 시드: 그 구역 바깥 끝(1 · 16 · 17 · 32)으로
      const goTo = (nd, d, key, t) => { if (!nd.kids || d >= D) return; const at = nd.kids.findIndex(c => has(c, key)), want = (t >> (D - 1 - d)) & 1; if (at < 0) return; if (at !== want) nd.kids.reverse(); goTo(nd.kids[want], d + 1, key, t); };
      lv(top, 2).forEach((q, qi) => { for (const [key, sd] of sm) if (sd === 0 && has(q, key)) goTo(q, 2, key, [0, N / 2 - 1, N / 2, N - 1][qi]); }); }
    const units = [], go = (nd, lv) => { if (lv === 0) units.push(nd); else { go(nd.kids[0], lv - 1); go(nd.kids[1], lv - 1); } };
    go(top, D);
    const pf = x => x.p || ((jpFindSchool(x.n, null, g) || {}).pref) || "";
    units.forEach((u, i) => (u.kids || [u]).forEach((x, j) => out.push({ tourn, year, gender: g, slot: i + 1, seq: j + 1, name: x.n, pref: pf(x), auto: true })));
  }
  return out;
}
// 전국 대진표(jp_draw) 한 장 트리: slot 1~32 = 2회전 자리(같은 slot 두 학교 = 1회전), 앞 절반 = 왼쪽 · 뒤 절반 = 오른쪽 → 가운데 결승.
// 이긴 쪽 선 파랑 · 진 학교 흐리게 · 학교 누르면 학교 화면 (2026-12-18)
// 휴대폰(520px 이하)은 한 장 대신 왼쪽 | 오른쪽 블록 한쪽씩 화면 폭 전체(.jh, J.bside, 2026-12-24) — 둘 다 그리고 CSS가 하나만 보임
function jpBracket(tourn, yr, g) {
  const J = jp(), d = (J.draw || []).filter(r => r.tourn === tourn && r.year === yr && r.gender === g).sort((a, b) => a.slot - b.slot || a.seq - b.seq); if (!d.length) return "";
  const nk = (n, p) => jpDk(n, p, g, tourn), kk = tourn === "kokutai", seeds = jpSeedMap(tourn, yr, g);
  const ms = [...(J.drawM || []), ...(J.top || [])].filter(m => m.tourn === tourn && m.year === yr && m.gender === g && m.a_sets != null && m.a_sets !== m.b_sets);
  const res = (rnd, x, y) => { if (!x || !y) return null; const k = [x, y].sort().join("|"), m = ms.find(m2 => m2.rnd === rnd && [nk(m2.a_name, m2.a_pref), nk(m2.b_name, m2.b_pref)].sort().join("|") === k); return m ? { w: m.a_sets > m.b_sets ? nk(m.a_name, m.a_pref) : nk(m.b_name, m.b_pref), sc: `${Math.max(m.a_sets, m.b_sets)}-${Math.min(m.a_sets, m.b_sets)}` } : null; };
  const sid = r => { const id = ((J.natReps || []).find(x => x.tourn === tourn && x.year === yr && x.gender === g && x.name === r.name && x.pref === r.pref) || {}).school_id; return id && jpSchool(id) ? id : (jpFindSchool(r.name, r.pref, g) || {}).id; };
  const max = Math.max(...d.map(r => r.slot)), half = Math.ceil(max / 2);
  // 선 x: 학교 칸 끝 0 → 1회전 · 2회전 · 3회전 · 8강 · 4강 → 가운데 500 (오른쪽은 1000 - x)
  const RND = ["", ...jpRounds(tourn).slice(0, -1)], NL = RND.length - 1, LX = NL === 5 ? [0, 70, 160, 250, 340, 425] : RND.map((_, i) => Math.round(425 * i / NL));
  const lost = new Set();
  // n = { x, y, w(이긴 학교), kids } — 이긴 쪽 선은 win
  const join = (o, kids, lv, side) => { const { lines } = o, X = LX[lv] * o.sx, x = side ? 1000 - X : X, r = kids.length === 2 ? res(RND[lv], kids[0].w, kids[1].w) : null, y = kids.reduce((s, k) => s + k.y, 0) / kids.length;
    for (const k of kids) { const win = r && k.w === r.w; if (r && k.w && !win) lost.add(k.w); lines.push([k.x, k.y, x, k.y, win]); lines.push([x, k.y, x, y, win]); }
    return { x, y, w: r ? r.w : null, sc: r && r.sc, kids }; };
  const sideTree = (o, from, to, side) => {
    const rows = d.filter(r => r.slot >= from && r.slot <= to), x0 = side ? 1000 : 0;
    const leaf = rows.map((r, i) => { const n = { x: x0, y: (i + .5) * o.RH, w: nk(r.name, r.pref), r, side, i }; o.teams.push(n); return n; });
    let lv = [];
    for (let s = from; s <= to; s++) { const t = leaf.filter(n => n.r.slot === s); if (!t.length) continue; lv.push(t.length > 1 ? join(o, t, 1, side) : t[0]); }
    for (let L = 2; L <= NL && lv.length > 1; L++) { const nx = []; for (let i = 0; i < lv.length; i += 2) nx.push(lv[i + 1] ? join(o, [lv[i], lv[i + 1]], L, side) : lv[i]); lv = nx; }
    return { top: lv[0], n: rows.length };
  };
  const web = { lines: [], teams: [], RH: 26, sx: 1 }, { lines } = web;
  const L = sideTree(web, 1, half, 0), R = sideTree(web, half + 1, max, 1), H = Math.max(L.n, R.n) * web.RH, cy = H / 2;
  // 결승: 양쪽 4강 승자 → 가운데
  const fin = res("F", L.top.w, R.top.w);
  for (const [t, s] of [[L.top, 0], [R.top, 1]]) { const win = fin && t.w === fin.w; lines.push([t.x, t.y, t.x, cy, win]); lines.push([t.x, cy, 500, cy, win]); }
  if (fin) for (const t of [L.top, R.top]) if (t.w && t.w !== fin.w) lost.add(t.w);
  const out = n => lost.has(n.w);
  const champ = fin && fin.w;
  const tHtml = (n, RH) => { const km = kk && String(n.r.name).match(/^(.+?)\((.+?)\)$/), id = kk ? km && (jpFindSchool(km[2], n.r.pref, g) || {}).id : sid(n.r), s = id && jpSchool(id), pk = JP_PREF[n.r.pref] ? JP_PREF[n.r.pref][0] : n.r.pref;
    const lab = kk ? pk : s ? s.name_ko : jpKo(n.r.name).replace(/(高等学校|高校|高)$/, ""), pf = kk ? (s ? s.name_ko : km ? jpKo(km[2]).replace(/(高等学校|高校|高)$/, "") : "선발") : pk;
    const cls = `jt-t ${n.side ? "r" : "l"}${out(n) ? " out" : ""}${champ === n.w ? " champ" : ""}`, st = `top:${n.i * RH}px`;
    const sd = seeds.get(n.w), inner = `${sd != null ? `<span class="jt-sd" title="${sd ? sd + "번 " : ""}시드">${sd || ""}</span>` : ""}<span class="jt-n">${esc(lab)}</span><span class="jt-p">${esc(pf)}</span>`;
    return s ? `<button type="button" class="${cls}" style="${st}" data-act="jpschool" data-id="${esc(id)}" title="${esc(lab)} · ${esc(pf)}">${inner}</button>` : `<span class="${cls}" style="${st}">${inner}</span>`; };
  const svgOf = (ls, w0, h) => `<svg class="jt-svg" viewBox="0 0 ${w0} ${h}" preserveAspectRatio="none" aria-hidden="true">${ls.map(([x1, y1, x2, y2, w]) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${w ? ' class="w"' : ""}/>`).join("")}</svg>`;
  // 휴대폰: 고른 블록만, 학교는 늘 왼쪽 · 결승은 오른쪽 끝 (선은 줄여서 끝에 '결승' 글자 자리를 남김)
  const bs = J.bside ? 1 : 0, ph = { lines: [], teams: [], RH: 36, sx: .88 }, B = bs ? sideTree(ph, half + 1, max, 0) : sideTree(ph, 1, half, 0), bw = !!fin && B.top.w === fin.w, PH = B.n * ph.RH;
  ph.lines.push([B.top.x, B.top.y, 500, B.top.y, bw]);
  const seg = `<div class="seg fill jh-seg" role="tablist">${["왼쪽 블록", "오른쪽 블록"].map((x, i) => `<button type="button" class="seg-tab ${bs === i ? "on solid" : ""}" role="tab" aria-selected="${bs === i}" data-act="jpbside" data-v="${i}">${x}</button>`).join("")}</div>`;
  // 양쪽 결승 학교가 정해지면 한 줄 (한쪽만 보여서 상대가 안 보이므로)
  const fz = t => { const n = web.teams.find(x => x.w === t.w); return `<div class="jh-fs">${tHtml({ ...n, side: t === L.top ? 0 : 1, i: 0 }, 0)}</div>`; };
  const finRow = L.top.w && R.top.w ? `<div class="jh-fin">${fz(L.top)}<b>${fin ? fin.w === L.top.w ? fin.sc.replace("-", " : ") : fin.sc.split("-").reverse().join(" : ") : "결승"}</b>${fz(R.top)}</div>` : "";
  return `<section class="sec"><div class="jh-head"><h3>대진표</h3>${seg}</div>
    <div class="jt" style="height:${H}px">${web.teams.map(n => tHtml(n, web.RH)).join("")}<div class="jt-mid">${svgOf(lines, 1000, H)}<span class="jt-f" style="top:${cy}px">${champ ? "우승" : "결승"}</span></div></div>
    <div class="jh">${finRow}<div class="jh-tree" style="height:${PH}px">${ph.teams.map(n => tHtml(n, ph.RH)).join("")}<div class="jt-mid">${svgOf(ph.lines, 500, PH)}<span class="jh-f${bw ? " w" : ""}" style="top:${B.top.y}px">${bw ? "우승" : "결승"}</span></div></div></div></section>`;
}
function jpYosenPref(l, tourn, yr, g) {
  const J = jp(), byP = {}; for (const v of l) { const k = jpVidPref(v) || "?"; (byP[k] = byP[k] || []).push(v); }
  // 현 대회 결과가 없는 현은 그해 전국 대진에 나온 학교(= 현 대표)로 채움 (2026-12-18)
  const res0 = yr > 0 ? (J.prefTop || []).filter(r => r.tourn === tourn && r.year === yr && r.gender === g) : [], won = new Set(res0.filter(r => r.place === 1).map(r => r.pref));
  const res = [...res0, ...(yr > 0 ? (J.natReps || []).filter(r => r.tourn === tourn && r.year === yr && r.gender === g && !won.has(r.pref)).map(r => ({ pref: r.pref, name: r.name, place: 1, sid: r.school_id && jpSchool(r.school_id) ? r.school_id : (jpFindSchool(r.name, r.pref, g) || {}).id })).filter((r, i, l) => l.findIndex(x => x.pref === r.pref && (r.sid ? x.sid === r.sid : x.name === r.name)) === i) : [])];
  const prefs = Object.keys(JP_PREF).filter(k => byP[k] || res.some(r => r.pref === k));
  const sel = J.ypref && (prefs.includes(J.ypref) || (J.ypref === "?" && byP["?"])) ? J.ypref : null;
  // 결과 학교 이름: 학교 사전과 맞춘 것(jpLinkPref)은 한글 이름, 아니면 제목 바꾸기 규칙
  const sidOf = (pf, n) => (J.prefSid || {})[pf + "|" + n] || (res.find(r => r.pref === pf && r.name === n && r.sid) || {}).sid, ko = (n, pf) => { const s = pf && sidOf(pf, n) && jpSchool(sidOf(pf, n)); return s ? s.name_ko : jpKo(n).replace(/(高等学校|高校|高)$/, ""); };
  if (!sel) {
    if (!prefs.length && !byP["?"]) return emptyLine("영상 없음");
    const row = k => { const n = byP[k] ? jpCount(byP[k]) : 0, w = res.filter(r => r.pref === k && r.place === 1), cs = k === "?" ? [] : jpContenders(k, tourn, yr, g, jq).slice(0, 2);
      return `<button type="button" class="jp-prow" data-act="jpypref" data-v="${esc(k)}"><b>${k === "?" ? "현 모름" : esc(JP_PREF[k][0])}</b><span class="jp-pw">${w.length ? `<span class="jp-pk">${w.length > 1 ? "대표" : "우승"}</span>${esc(w.map(r => ko(r.name, k)).join(" · "))}` : cs.length ? `<span class="jp-pk">강호</span>${esc(cs.map(c => c.id && jpSchool(c.id) ? jpSchool(c.id).name_ko : ko(c.name, k)).join(" · "))}` : ""}</span><span class="jp-pn">${n ? `${n}경기` : ""}</span><span class="jp-chev" aria-hidden="true">›</span></button>`; };
    const yr2 = J.yreg != null && JP_REGIONS[J.yreg] ? J.yreg : null;
    const jq = jpQualified(tourn, yr, g), psc = Object.fromEntries(prefs.map(k => [k, jpPrefScore(k, tourn, yr, g, jq)])), regs = JP_REGIONS.map((rn, i) => [rn, prefs.filter(k => JP_PREF[k][1] === i).sort((a, b) => psc[a] - psc[b]), i]).filter(([, x, i]) => x.length && (yr2 == null || i === yr2));
    if (byP["?"] && yr2 == null) regs.push(["기타", ["?"]]);
    const map = jpMapHtml(k => ({ n: byP[k] ? jpCount(byP[k]) : 0, has: res.some(r => r.pref === k), best: psc[k] != null ? psc[k] : jpPrefScore(k, tourn, yr, g, jq) }), yr2, "y");
    return `<div class="jp-mapwrap">${map}<div class="jp-pgrid">${regs.length ? regs.map(([rn, x]) => `<section class="jp-pgrp"><h4>${rn}</h4><div class="jp-plist">${x.map(row).join("")}</div></section>`).join("") : emptyLine("영상 없음")}</div></div>`;
  }
  const r = res.filter(x => x.pref === sel), name = sel === "?" ? "현 모름" : JP_PREF[sel][0];
  const cs = sel === "?" ? [] : jpContenders(sel, tourn, yr, g).slice(0, 4);
  const cRow = cs.length ? `<div class="jp-res"><span class="jp-rl">강호</span><div class="jp-chips">${cs.map(c => { const nm = c.id && jpSchool(c.id) ? jpSchool(c.id).name_ko : ko(c.name, sel), tag = c.seed ? `${c.seed}시드` : `${c.rk}위`; return c.id && jpSchool(c.id) ? `<button type="button" class="chip" data-act="jpschool" data-id="${esc(c.id)}">${esc(nm)} <span class="muted">${tag}</span></button>` : `<span class="chip">${esc(nm)} <span class="muted">${tag}</span></span>`; }).join("")}</div></div>` : "";
  const card = r.length || cRow ? `<div class="panel jp-honor">${cRow}${[[1, "우승", "warn"], [2, "준우승", ""], [3, "4강", ""]].map(([pl, lab, cl]) => { const t = r.filter(x => x.place === pl); return t.length ? `<div class="jp-res"><span class="jp-rl">${pl === 1 && t.length > 1 ? "대표" : lab}</span><div class="jp-chips">${t.map(x => { const id = sidOf(sel, x.name); return id && jpSchool(id) ? `<button type="button" class="chip ${cl}" data-act="jpschool" data-id="${esc(id)}">${esc(ko(x.name, sel))}</button>` : `<span class="chip ${cl}">${esc(ko(x.name, sel))}</span>`; }).join("")}</div></div>` : ""; }).join("")}</div>` : "";
  const q = sel === "?" ? "" : `${JP_TOURN_Q[tourn] || ""} ${sel} 予選 ${tourn === "haruko" && yr > 0 ? "代表決定戦 " : ""}${yr > 0 ? yr : ""} ${g === "w" ? "女子" : "男子"}`.replace(/\s+/g, " ").trim();
  return `<div class="row"><button class="btn link small back" type="button" data-act="jpprefback">현 예선</button></div>
    <div class="jp-head"><h3>${esc(name)}</h3><span class="small muted">${esc(JP_TOURN[tourn])}${yr > 0 ? " " + yr : ""} · ${g === "w" ? "여자" : "남자"}</span></div>
    ${card}${byP[sel] ? jpList([...byP[sel]].sort((x, y) => jpYosenOrder(x) - jpYosenOrder(y))) : emptyLine("영상 없음")}${q ? jpSearchBox(q) : ""}`;
}
// 유튜브 찾기: 버튼 하나(검색어는 앱이 만듦, 화면에 안 보임)
function jpSearchBox(base, extra) {
  const S = jp().search, on = S && S.base === base;
  return `<section class="sec jp-search"><div class="sc-row">${extra ? `<span class="sc-k">유튜브</span>` : ""}${(extra || [["", "유튜브에서 더 찾기"]]).map(([k, l]) => `<button type="button" class="${extra ? `chip sc-chip ${on && S.k === k ? "on" : ""}` : "btn small"}" data-act="jpsearch" data-base="${esc(base)}" data-k="${esc(k)}">${l}</button>`).join("")}</div>
    ${on ? S.loading ? loaderHtml(true) : S.err ? `<p class="small muted">${esc(S.err)}</p>` : S.items.length ? jpList(S.items.map(x => ({ ...x, ch: x.ch, tourn: null }))) : emptyLine("찾은 영상 없음") : ""}</section>`;
}
async function jpSearch(base, k) {
  const J = jp(), q = `${base} ${k || ""}`.trim();
  J.search = { base, k, q, loading: true, items: [] }; state.dirty = false; render();
  try { const r = await sb.functions.invoke("jp-search", { body: { q } }); if (r.error) throw r.error; J.search = { base, k, q, items: (r.data && r.data.items) || [] }; }
  catch (e) { J.search = { base, k, q, items: [], err: "검색 실패" }; }
  if (state.view === "jp") { state.dirty = false; render(); }
}
/* ---------- 훈련 노트 (쓰고 싶은 사람만, 기본은 나만 봄) ----------
 * 2026-11-29 개편: 지난 노트 목록 먼저, 쓰기는 '+ 오늘 노트' → 아래 창(그날 훈련 목표를 위에)
 * 2026-12-17: 잘된 것 · 고칠 것 · 다음 목표 칸 없앰 → 자유 메모 한 칸(body). 예전 칸 글은 줄바꿈으로 이어 보여 주고, 고쳐 저장하면 body로 합침 */
const noteText = n => [n.good, n.fix, n.next, n.body].filter(Boolean).join("\n");
function viewNotes() {
  const me = playerOf(state.myPid), t = iso(today());
  const mine = state.notes.filter(n => me && n.pid === me.id), shared = can("practice") ? state.notes.filter(n => n.shared && (!me || n.pid !== me.id)) : [];
  const month = mine.filter(n => n.date.slice(0, 7) === t.slice(0, 7)).length, has = mine.some(n => n.date === t);
  const noteCard = n => `<article class="note" ${n.pid === state.myPid ? `data-act="noteedit" data-d="${n.date}" role="button" tabindex="0"` : ""}><div class="nt-h"><b>${longDate(parseD(n.date))}${n.pid !== state.myPid ? ` · ${esc((playerOf(n.pid) || {}).name || "")}` : ""}</b>${n.shared && n.pid === state.myPid ? `<span class="chip">공유</span>` : ""}</div><p class="nbody">${esc(noteText(n))}</p></article>`;
  return `<section class="sec"><div class="sec-head"><h2>훈련 노트</h2>${me ? `<button class="btn add primary" type="button" data-act="noteopen" data-d="${t}">${has ? "오늘 노트 고치기" : "+ 오늘 노트"}</button>` : ""}</div>
    ${me && mine.length ? `<p class="small muted nt-count">이번 달 ${month}개 · 전체 ${mine.length}개</p>` : ""}
    ${mine.length ? `<div class="notes-list">${mine.slice(0, 30).map(noteCard).join("")}</div>` : me ? emptyLine("노트 없음") : ""}
    ${shared.length ? `<h3 class="sub-h">공유받은 노트</h3><div class="notes-list">${shared.slice(0, 40).map(noteCard).join("")}</div>` : ""}
  </section>`;
}
function openNote(d) {
  const me = playerOf(state.myPid); if (!me) return;
  const t = iso(today()); d = d && d <= t ? d : t;
  const cur = state.notes.find(n => n.pid === me.id && n.date === d) || {}, pr = state.practice[d];
  const ta = (id, l, v, ph, rows = 2, max = 500) => `<label class="fl wide">${l}<textarea id="${id}" rows="${rows}" maxlength="${max}" placeholder="${ph}">${esc(v || "")}</textarea></label>`;
  const el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>훈련 노트</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    ${pr && (pr.goal || pr.title) ? `<p class="pr-goal"><span>${pr.goal ? "이날 목표" : "이날 훈련"}</span>${esc(pr.goal || pr.title)}</p>` : ""}
    <form class="f note-form" id="noteForm" data-close="1">
      <div class="fields"><label class="fl">날짜<input type="date" id="nt-date" value="${d}" max="${t}" required></label></div>
      ${ta("nt-body", "메모", cur.id ? noteText(cur) : "", "", 8, 2000)}
      <label class="check"><input type="checkbox" id="nt-share" ${cur.shared ? "checked" : ""}> 주장·훈련 담당에게 공유</label>
      <div class="row"><button class="btn primary" type="submit">${cur.id ? "고치기" : "저장"}</button></div>
    </form>`;
  if (cur.id) addDelZone(`data-act="notedel" data-d="${d}"`, "노트 삭제");
  el.hidden = false; document.body.classList.add("noscroll");
}
/* ---------- 메뉴 (왼쪽에서 열림) ---------- */
function openDrawer() {
  const el = document.getElementById("drawer"); if (!el) return;
  const link = (v, l) => `<button type="button" class="dr-link ${state.view === v ? "on" : ""}" data-act="view" data-v="${v}">${l}</button>`;
  const group = (k, ic) => { const sec = SECTIONS[k]; return `<div class="dr-group"><div class="dr-h">${svg(ic)}<span>${sec.label}</span></div>${secViews(sec).map(([v, l]) => link(v, l)).join("")}</div>`; };
  el.querySelector(".drawer-body").innerHTML = `<div class="dr-top"><button type="button" class="dr-brand" data-act="view" data-v="home" aria-label="홈으로"><img class="logo logo-light" src="img/logo.png?v=6" alt="" width="31" height="32"><img class="logo logo-dark" src="img/logo-white.png?v=6" alt="" width="31" height="32"><b>SNUVT</b></button><button class="btn link" type="button" data-act="drawerclose" aria-label="닫기">닫기</button></div>
    ${state.staff ? `<div class="dr-group dr-view"><div class="dr-h"><span>화면 보기</span></div><div class="dr-roles"><select id="drViewAs" aria-label="화면 보기">${viewOptions().map(k => `<option value="${k}" ${state.viewAs === k ? "selected" : ""}>${VIEW_LABEL(k)}</option>`).join("")}</select></div></div>` : ""}
    <div class="dr-group">${link("home", "홈")}</div>
    ${group("practice", "ball")}${group("video", "video")}${group("schedule", "schedule")}${group("cup", "trophy")}${group("analysis", "chart")}${secViews(SECTIONS.admin).length ? group("admin", "admin") : ""}
    <div class="dr-group"><button type="button" class="dr-link" data-act="settings">설정</button></div>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
// 새 틀 '더보기': 아래에서 올라오는 창 — 영상 · 관리 · 화면 보기 · 설정
function closeDrawer() { const el = document.getElementById("drawer"); if (el && !el.hidden) { el.hidden = true; document.body.classList.remove("noscroll"); } }
/* ---------- 설정 ---------- */
function viewSettings() {
  const me = playerOf(state.myPid), email = (state.session && state.session.user && state.session.user.email) || "";
  const theme = document.documentElement.dataset.theme || "auto";
  return `<div class="set-head"><h2>설정</h2><button class="btn link" type="button" data-act="setclose">닫기</button></div>
    ${me ? `<form class="f" id="profileForm"><section class="panel set-sec"><h3>내 정보</h3>
      <div class="kv"><span>이름</span><b>${esc(me.name)}</b></div><div class="kv"><span>등번호</span><b>${me.number ?? "—"}</b></div>${me.pos ? `<div class="kv"><span>포지션</span><b>${esc(posTxt(me).replace(/\bLi\b/g, "L"))}</b></div>` : ""}${titlesOf(me).length ? `<div class="kv"><span>직책</span><b>${esc(titlesOf(me).map(k => TITLES[k]).join(" · "))}</b></div>` : ""}
      <div class="fields">
        <label class="fl">전화번호<input id="pr-phone" type="tel" inputmode="tel" maxlength="20" placeholder="010-0000-0000" value="${esc((state.contacts || {})[me.id] || "")}"></label>
        <label class="fl">학번<input id="pr-sid" inputmode="numeric" maxlength="10" placeholder="2026-12345" value="${esc((state.sids || {})[me.id] || "")}"></label>
        <label class="fl">년차<input id="pr-ny" type="number" inputmode="numeric" min="1" max="10" value="${esc(me.ny ?? "")}"></label>
        ${heightField("pr-h", me.height, me.heightPrivate)}
        ${weightField("pr-w", me.weight, me.weightPrivate)}
        <label class="fl">배구 경력 (년)<input id="pr-exp" type="number" inputmode="decimal" min="0" max="20" step="0.5" value="${esc(me.exp ?? "")}"></label>
        ${wexpSelect("pr-wexp", me.weightExp, false, "—")}
      </div>
    </section>
    <div class="row set-save"><button class="btn primary" type="submit">저장</button></div></form>` : ""}
    <section class="panel set-sec"><h3>알림</h3><div id="pushBox">${loaderHtml(true)}</div></section>
    <section class="panel set-sec"><h3>화면</h3>
      <div class="seg fill" role="radiogroup" aria-label="화면 밝기">${[["light", "밝게"], ["dark", "어둡게"], ["auto", "기기 따라"]].map(([v, l]) => `<button type="button" class="seg-tab ${theme === v ? "on solid" : ""}" data-act="themeset" data-t="${v}" aria-pressed="${theme === v}">${l}</button>`).join("")}</div>
    </section>
    ${state.coach && arOn() ? `<section class="panel set-sec"><h3>시즌</h3>
      <div class="seg fill" role="radiogroup" aria-label="시즌">${[[false, "2027"], [true, "2026"]].map(([v, l]) => `<button type="button" class="seg-tab ${(lsGet(AR_KEY) === true) === v ? "on solid" : ""}" data-act="arset" data-v="${v ? 1 : 0}" aria-pressed="${(lsGet(AR_KEY) === true) === v}">${l}</button>`).join("")}</div>
    </section>` : ""}
    <section class="panel set-sec"><h3>계정</h3>
      ${email ? `<div class="kv"><span>이메일</span><b>${esc(email)}</b></div>` : ""}
      ${canSwitchTeam() ? `<div class="kv"><span>팀</span><div class="seg-pick team-switch" role="radiogroup" aria-label="팀 바꾸기">${[["men", "남자부"], ["women", "여자부"]].map(([v, l]) => `<label><input type="radio" name="teamsw" value="${v}" ${TEAM.id === v ? "checked" : ""}><span>${l}</span></label>`).join("")}</div></div>` : ""}
      ${state.coach ? `<button type="button" class="menu-item" data-act="introshow"><span>소개 카드</span><span></span><span class="go">›</span></button>` : ""}
      ${state.staff ? `<button type="button" class="menu-item" data-act="rolepick"><span>화면 보기</span><span class="small muted">${VIEW_LABEL(state.viewAs)}</span><span class="go">›</span></button>` : ""}
      <button type="button" class="menu-item" data-act="pwchange"><span>비밀번호 바꾸기</span><span></span><span class="go">›</span></button>
      <button type="button" class="menu-item danger" data-act="logout"><span>로그아웃</span><span></span><span class="go">›</span></button>
      <button type="button" class="menu-item danger" data-act="leave"><span>팀 탈퇴</span><span class="go">›</span></button>
    </section>`;
}
// 설정은 지금 화면 위에 오른쪽에서 열리는 창으로
function openSettings() {
  const el = document.getElementById("setpanel"); if (!el) return;
  el.querySelector(".setpanel-body").innerHTML = viewSettings();
  el.hidden = false; document.body.classList.add("noscroll");
  fillPushBox();
}
function closeSettings() { const el = document.getElementById("setpanel"); if (el && !el.hidden) { el.hidden = true; document.body.classList.remove("noscroll"); } }
function refreshSettings() {
  const el = document.getElementById("setpanel");
  if (el && !el.hidden && state.session && state.loaded) { el.querySelector(".setpanel-body").innerHTML = viewSettings(); fillPushBox(); }
}
// 키 · 몸무게 칸 (여자부는 각각 "비공개"를 고를 수 있음 → 아예 저장하지 않음)
const wPrivOk = () => TEAM.id === "women";
const bodyField = (id, lab, min, max, v, priv) => `<div class="fl"><label for="${id}">${lab}</label><span class="w-row"><input id="${id}" type="number" inputmode="decimal" min="${min}" max="${max}" step="0.1" value="${priv ? "" : esc(v ?? "")}" ${priv ? "disabled" : ""} placeholder="${priv ? "비공개" : ""}">${wPrivOk() ? `<label class="w-priv"><input type="checkbox" id="${id}-priv" data-w="${id}" ${priv ? "checked" : ""}>비공개</label>` : ""}</span></div>`;
const weightField = (id, v, priv) => bodyField(id, "몸무게 (kg)", 40, 150, v, priv);
const heightField = (id, v, priv) => bodyField(id, "키 (cm)", 140, 220, v, priv);
document.addEventListener("change", e => { const c = e.target; if (!c || !c.dataset || !c.dataset.w) return; const i = document.getElementById(c.dataset.w); if (!i) return; i.disabled = c.checked; if (c.checked) { i.value = ""; i.placeholder = "비공개"; } else i.placeholder = ""; });
const wPrivOn = id => { const c = document.getElementById(id + "-priv"); return c ? c.checked : null; };
/* ---------- 홈 ---------- */
function viewHome() {
  if (!state.loaded) return loaderHtml();
  const me = playerOf(state.myPid);
  const tm = can("schedule") ? termsMissing() : [];
  // 큰 날짜 + 오늘 할 것 → 할 일(승인 대기 · 학사일정 · 미응답 투표 한 구역) → 공지 → 달력
  const jobs = [pendingHtml(), tm.length ? homeGo(`data-act="termedit" data-id="${tm[0]}"`, "학사일정", `${termLab(tm[0])} 개강·종강 넣기`) : ""].filter(Boolean);
  // 새 틀: 공지가 맨 위(관리자는 가입 승인 · 학사일정 '할 일' 다음), 투표는 공지 안에 같이
  return `${homeHero(me)}<div class="home-cols"><div class="hc">${jobs.length ? `<section class="panel my-votes home-todo"><div class="mv-head"><h3>할 일</h3><span class="chip warn">${jobs.length}</span></div><ul class="mv-list">${jobs.map(h => `<li class="mv-row">${h}</li>`).join("")}</ul></section>` : ""}${lateCheckHtml()}${remindHtml()}${noticesHtml()}${homeVotesHtml(myVoteRows())}<div id="pushNudge"></div></div><div class="hc"><section class="panel home-cal">${calHtml(me, true)}</section>${todayAbsHtml()}</div></div>`; // 새 틀: 남녀부 똑같이 — 선수로 등록 안 된 팀(관리자만)이어도 아래 기능 타일 없음(메뉴가 있음)
}
// 홈 '할 일' 한 줄: 이름 · 설명 · ›
const homeGo = (attrs, name, sub) => `<button type="button" class="mv-go" ${attrs}><span class="mv-n"><b>${esc(name)}</b> <span class="small muted">${esc(sub)}</span></span><span class="go" aria-hidden="true">›</span></button>`;
// 오늘 팀 일정 한 줄 (홈 맨 위)
function heroLine(t) {
  const i = infoOn(t), k = CAL_KIND(i, t);
  return { k, tm: k === "match" ? evTime(i.event) : "", line: k === "match" ? (i.event && i.event.name) || "대회" : isTeamDay(i) ? tdLabel(i) : i.cup ? (i.cup.name || "교내 대회") : k ? CAL_LABEL[k] : "팀 일정 없는 날" };
}
// 홈 맨 위: 큰 날짜(등번호 숫자) + 요일 · 오늘 팀 일정, 그 아래 오늘 할 것(훈련 계획 · 불참 · 피지컬)
function homeHero(me) {
  const d = today(), { k, line, tm } = heroLine(iso(d));
  return `<section class="home-today"><div class="home-hero"><b class="hh-d" aria-label="${longDate(d)}">${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}</b><span class="hh-t"><span class="hh-w">${["일", "월", "화", "수", "목", "금", "토"][d.getDay()]}요일</span><span class="hh-k${k ? " k-" + k : ""}">${esc(line)}${tm ? ` <span class="muted">${tm}</span>` : ""}</span></span>${me ? todoActs(me) : ""}</div>${me ? todoHtml(me) : ""}</section>`;
}
// 오늘 할 것 ① 팀 훈련 불참 — 큰 날짜 줄 오른쪽 빈자리에 (일정 이름은 날짜 옆에 있어서 다시 안 씀)
function todoActs(me) {
  const t = iso(today()), i = infoFor(me.id, t), acts = [];
  if (!isTeamDay(i)) return "";
  if (i.slot !== "friendly" && !i.ob) { const a = absOf(me.id, t); acts.push(absBtn(t, a, partOf(me.id, t))); }
  else if (i.absent) acts.push(`<span class="chip warn">불참</span>`);
  return acts.length ? `<span class="hh-acts">${acts.join("")}</span>` : "";
}
// 오늘 할 것 ② 줄: 오늘 훈련 계획 ›(공개됐을 때)
// 오늘 할 것: 오늘 훈련 계획 ›(공개됐을 때). 피지컬은 홈에 안 띄움(2026-12-17, 훈련 메뉴에서)
function todoHtml(me) {
  const t = iso(today()), i = infoFor(me.id, t);
  const pr = (isTeamDay(i) || prOpen(t)) && ((state.practice[t] && state.practice[t].published !== false) || jointPlan(t)) ? `<button type="button" class="td-row td-pr" data-act="prgo" data-d="${t}"><span>오늘 <b>훈련 계획</b></span><span class="go" aria-hidden="true">›</span></button>` : "";
  return pr ? `<div class="todo-card">${pr}</div>` : "";
}
// 오늘 할 것: 권장가 표시되고, 눌러서 바꿈 (권장를 다시 누르면 원래대로)
function picksHtml(plan, pid, date) {
  if (!plan.choices) return "";
  const can = pid && canEditSelf(playerOf(pid));
  return `<div class="picks" role="group" aria-label="오늘 할 것">${plan.choices.map(c => `<button type="button" class="pick${c.rec ? " rec" : ""}" aria-pressed="${!!c.sel}" ${can ? `data-act="pick" data-pid="${esc(pid)}" data-date="${esc(date)}" data-k="${c.key}" data-rec="${c.rec ? 1 : 0}"` : "disabled"}>${esc(c.label)}${c.rec ? "<em>권장</em>" : ""}</button>`).join("")}</div>`;
}
const hasRun = plan => ["gymA", "gymB", "bwU", "bwL", "act", "recover"].includes(plan.slot);
function runBtn(p, date, plan, inline) {
  if (!p || !canEditSelf(p) || !hasRun(plan)) return "";
  const saved = state.run || lsGet(RUN_KEY());
  const resume = saved && saved.pid === p.id && saved.date === date;
  const btn = `<button class="btn primary" type="button" data-act="${resume ? "runresume" : "runstart"}" data-pid="${esc(p.id)}" data-date="${esc(date)}">${resume ? "이어서 하기" : "운동 시작"}</button>`;
  return inline ? btn : `<div class="row runrow">${btn}</div>`;
}
// 아래에 붙는 '운동 시작' (스크롤해도 보임)
// 넓은 화면 왼쪽: 오늘 흐름 — 블록 순서 · 분 · 운동 수, 누르면 그 블록으로
function dayIndex(plan) {
  const bs = plan.blocks.map(b => ({ ...b, items: b.items.filter(x => x.name !== "휴식") })).filter(b => b.items.length);
  if (bs.length < 2) return "";
  const tot = bs.reduce((s, b) => s + (blkTitle(b)[1] || 0), 0), n = bs.reduce((s, b) => s + b.items.length, 0);
  return `<div class="dv-index"><div class="dvi-sum"><b class="num">${tot || plan.minutes || ""}</b><span>분</span><b class="num">${n}</b><span>운동</span></div><ol>${bs.map(b => { const [t, m] = blkTitle(b); return `<li><button type="button" data-act="blkgo" data-b="${esc(b.key)}"><span>${esc(t)}</span><span class="num">${m ? m + "분" : ""}</span></button></li>`; }).join("")}</ol></div>`;
}
// 넓은 화면: '운동 시작'은 제목 오른쪽 (아래 붙는 버튼은 휴대폰만)
const runHead = (p, date, plan) => { const b = runBtn(p, date, plan, true); return b ? `<span class="run-head">${b}</span>` : ""; };
const runDock = (p, date, plan) => { const b = runBtn(p, date, plan, true); return b ? `<div class="run-dock">${b}</div>` : ""; };
// 고른 날 머리: 작은 날짜 줄 + 큰 제목 (피지컬 · 훈련 계획 같은 모양)
// 노션 훈련 드릴의 부원(d.p = [{ i: 선수 id, n: 이름 }]) → 명단 이름 칩 · 포지션, 나는 강조
const prWho = d => Array.isArray(d.p) && d.p.length ? `<span class="pr-who">${d.p.map(x => { const p = x.i && state.players[x.i]; return `<span class="chip${x.i && x.i === state.myPid ? " me" : ""}${p ? "" : " off"}">${esc(p ? p.name : x.n)}${p && p.pos ? `<small>${esc(p.pos)}</small>` : ""}</span>`; }).join("")}</span>` : "";
// 가운뎃점으로 이은 짧은 글: 자리가 모자라면 낱말 중간이 아니라 항목째 다음 줄로
const nbSeg = s => String(s).split(" · ").map(x => `<span class="nb">${esc(x)}</span>`).join(" · ");
const dayHead = (date, title, right = "", sub = "") => `<div class="dv-head"><div class="dv-txt"><p class="dv-date"><span class="nb">${longDate(parseD(date))}</span>${date === iso(today()) ? ' <span class="dv-today">오늘</span>' : ""}${sub ? ` · ${nbSeg(sub)}` : ""}</p><h2 class="dv-title">${esc(title)}</h2></div>${right ? `<div class="dv-act">${right}</div>` : ""}</div>`;
// 명단: 등번호 · 이름 · 포지션 · 년차 · 직책 · 연락처 (관리자 · 부주장 · 총무) · 학번(관리자 · 주장 · 부주장)
function viewRoster() {
  if (!can("roster")) return `<div class="panel empty"><strong>명단 담당 전용</strong></div>`;
  const ps = sortedPlayers().slice().sort((a, b) => (a.number ?? 999) - (b.number ?? 999) || a.name.localeCompare(b.name, "ko"));
  const full = can("full"), nm = p => full ? `<button class="btn link r-name" type="button" data-act="pedit" data-pid="${esc(p.id)}"><b>${esc(p.name)}</b></button>` : `<b>${esc(p.name)}</b>`;
  return `${full ? membersHtml() : ""}<section class="sec"><div class="sec-head"><h3>부원 <span class="small muted">${ps.length}명</span></h3>${full ? `<button class="btn add" type="button" data-act="pedit" data-pid="__new">+ 새 선수</button>` : ""}</div>
    ${(() => { const hasT = ps.some(p => titlesOf(p).length || p.military), sidCol = can("sid"); const tel = p => state.contacts[p.id] ? `<a class="r-tel" href="tel:${esc(state.contacts[p.id].replace(/[^0-9+]/g, ""))}">${esc(state.contacts[p.id])}</a>` : `<span class="muted">—</span>`;
      return `<div class="tw"><table class="roster"><thead><tr><th class="num">번호</th><th>이름</th><th>포지션</th><th>년차</th>${hasT ? `<th class="c-title">직책</th>` : ""}<th>전화</th>${sidCol ? `<th class="num">학번</th>` : ""}</tr></thead><tbody>
      ${ps.map(p => `<tr><td class="num r-no">${p.number ?? `<span class="muted">—</span>`}</td><td class="r-nm">${nm(p)}${titleChips(p, " t-inline")}${p.military ? `<span class="chip mil t-inline">군</span>` : ""}</td><td class="r-pos"><span class="chip pos">${esc(posTxt(p))}</span></td><td class="r-ny">${p.ny != null ? `${p.ny}<span class="r-nyu">년차</span>` : `<span class="muted">—</span>`}</td>${hasT ? `<td class="c-title">${titleChips(p)}${p.military ? `<span class="chip mil">군 복무</span>` : ""}</td>` : ""}<td class="r-telc">${tel(p)}</td>${sidCol ? `<td class="num r-sid">${state.sids[p.id] ? esc(state.sids[p.id]) : `<span class="muted">—</span>`}</td>` : ""}</tr>`).join("")}
      </tbody></table></div>`; })()}</section>
    ${full ? alumniHtml() : ""}`;
}
// 리포트: 지난주 요약 + 선수별 리포트(최근 4주) + 엑셀
// 시즌 = 3월 → 다음 해 2월. 기록이 있는 첫 시즌부터 이번 시즌까지
const syOf = d => { const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); return m >= 3 ? y : y - 1; };
function viewReport() {
  if (!can("attend")) return `<div class="panel empty"><strong>관리자 전용</strong></div>`;
  return attendHtml(); // 2026-12-11: 피지컬 기록 요약 · 엑셀 없앰(기록 안 함)
}
/* ---------- 출석률 (관리 → 리포트, 관리자 · 주장 · 부주장 · 훈련 담당 = attend) ----------
   정규 훈련 = 직접 투표(TV_FROM 전은 불참 안 냈으면 참) · 교류전 · 대회 = 참 · 불참 투표. 사유가 있어도 불참, 미응답은 불참과 따로 세고(강조) 출석률엔 빠진 날로 넣음.
   지난 날(오늘까지)만, 명단에 들어온 날(players.created_at)부터. OB전은 안 셈.
   자율 훈련은 따로(전체에 안 넣음): 참 투표한 횟수 / 열린 횟수, 안 간 날은 빠진 날로 안 침 */
const ATT_PER = [["month", "이번 달"], ["last", "지난달"], ["season", "시즌"]];
// 출석률 종류: 전체(정규 훈련 + 교류전 · 대회) · 정규 훈련 · 교류전 · 대회 · 자율 훈련(따로)
const ATT_KIND = [["all", "전체"], ["team", "정규 훈련"], ["match", "교류전·대회"], ["open", "자율 훈련"]];
const attIn = (s, kind) => kind === "open" ? s.k === "open" : s.k !== "open" && (kind === "all" || (kind === "team" ? s.k === "team" : s.k !== "team"));
// 집계 시작(2026-12-18 사용자: SNUVT 시범 도입 12/21 주부터 출석률 · 투표율 셈, 그 전 투표는 안 셈 — 기록은 그대로 둠)
const ATT_FROM = () => state.attFrom ?? "2026-12-21";
function attRange(k) {
  const t = iso(today()), y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7)), cut = r => ({ from: r.from < ATT_FROM() ? ATT_FROM() : r.from, to: r.to });
  if (k === "last") return cut({ from: iso(new Date(y, m - 2, 1)), to: iso(new Date(y, m - 1, 0)) });
  if (k === "season") return cut({ from: seasonRange().from, to: t });
  return cut({ from: t.slice(0, 8) + "01", to: t });
}
function attSessions(from, to) {
  const out = [];
  for (let d = from; d <= to; d = dAdd(d, 1)) {
    const i = infoOn(d);
    if (i.slot === "team" && !i.teamOff) out.push({ d, k: "team", name: "정규 훈련" });
    else if (i.slot === "friendly" && i.friendly && i.friendly.id) out.push({ d, k: "friendly", f: i.friendly, name: frName(i.friendly.opponent) });
  }
  for (const e of events()) if (e.id && (e.kind === "major" || e.kind === "minor")) {
    if (evPerDay(e)) { for (const d of evDays(e)) if (d >= from && d <= to) out.push({ d, k: "event", id: e.id, day: d, name: e.name }); }
    else if (e.start >= from && e.start <= to) out.push({ d: e.start, k: "event", id: e.id, name: e.name });
  }
  for (const [d, os] of Object.entries(state.opens || {})) if (d >= from && d <= to) for (const o of os) out.push({ d, k: "open", o, name: "자율 훈련" });
  return out.sort((a, b) => a.d.localeCompare(b.d));
}
// 마감 후 변경(vote_late): 참 → 불참 · 늦참 · 조퇴처럼 빠지는 쪽만(참으로 바꾼 건 안 셈). 당일 = 그 훈련 · 경기 날 바꿈
const ATT_LK = { abs: "team", open: "open", friendly: "match", event: "match" };
const attLateIn = (x, kind) => kind === "open" ? x.kind === "open" : x.kind !== "open" && (kind === "all" || ATT_LK[x.kind] === kind);
const kstDay = t => { const d = new Date(new Date(t).getTime() + 9 * 36e5); return d.toISOString().slice(0, 10); };
function attRows(k, kind = "all") {
  const { from, to } = attRange(k), ss = attSessions(from, to).filter(s => attIn(s, kind));
  const lates = (state.late || []).filter(x => x.what !== "in" && x.date >= from && x.date <= to && attLateIn(x, kind));
  const rows = activePlayers().map(p => {
    const r = { p, go: 0, no: 0, fno: 0, none: 0, skip: 0, late: 0, early: 0, miss: [], chg: 0, day: 0 };
    for (const s of ss) {
      if (p.joined && s.d < p.joined) continue;
      let v, x = null;
      if (s.k === "open") { if (s.o.votes[p.id] !== true) { r.skip++; continue; } v = "go"; x = (s.o.part || {})[p.id] || null; }
      else if (s.k === "team") { x = absOf(p.id, s.d); v = x ? "no" : "go"; if (!x) x = partOf(p.id, s.d); if (!x && tvOn(s.d) && !tinOf(p.id, s.d)) v = "none"; }
      else { if (!frIn(s.k === "friendly" ? s.f : evById(s.id), p.id)) continue; x = evVotesOf(s.k, s.k === "friendly" ? s.f.id : s.id)[p.id]; v = x ? (x.going && (!s.day || !x.days || x.days.includes(s.day)) ? "go" : "no") : "none"; }
      // 교류전은 필참 아님(휴식 사유 · 2026-12-20): 불참은 출석률에 안 셈(빠진 날 목록엔 남김), 미응답은 셈
      const free = s.k === "friendly" && v === "no";
      if (free) r.fno++; else r[v]++;
      const pm = v === "go" && x && PART[x.mode] ? x.mode : "";
      if (pm) r[pm]++;
      if (v !== "go" || pm) r.miss.push({ free, d: s.d, k: s.k, ref: s.k === "friendly" ? s.f.id : s.k === "event" ? s.id : s.k === "open" ? s.o.id : null, name: s.name, v: pm || v, at: pm ? partTxt(x) : "", why: x && x.reason ? (ABS_REASONS[x.reason] || "") + (x.note ? " · " + x.note : "") : "" });
    }
    // 변경 기록: 같은 날 · 같은 일정의 마지막 변경 하나를 그 줄에 붙임
    for (const x of lates.filter(l => l.pid === p.id)) {
      const same = kstDay(x.at) === x.date; r.chg++; if (same) r.day++;
      const lk = ATT_LK[x.kind], m = r.miss.find(m => m.d === x.date && (lk === "team" ? m.k === "team" : lk === "open" ? m.k === "open" && (!x.ref || m.ref === x.ref) : m.k !== "team" && m.k !== "open" && (!x.ref || m.ref === x.ref)));
      const c = { same, at: x.at, why: x.reason };
      if (m) { if (!m.chg || m.chg.at < x.at) m.chg = c; }
      else r.miss.push({ d: x.date, name: x.kind === "abs" ? "정규 훈련" : x.kind === "open" ? "자율 훈련" : (x.kind === "friendly" ? (frById(x.ref) ? frName(frById(x.ref).opponent) : "교류전") : (evById(x.ref) || {}).name || "대회"), v: x.mode || "edit", at: x.mode ? PART[x.mode] : "변경", why: "", chg: c });
    }
    r.miss.sort((a, b) => a.d.localeCompare(b.d));
    r.n = r.go + r.no + r.none + r.skip; r.pct = r.n ? Math.round(100 * r.go / r.n) : null;
    return r;
  });
  const sk = ATT_SORT.some(x => x[0] === state.attSort) ? state.attSort : "pct", dir = state.attDir === "asc" ? 1 : -1;
  rows.sort((a, b) => dir * ((a[sk] ?? -1) - (b[sk] ?? -1)) || (b.pct ?? -1) - (a.pct ?? -1) || a.p.name.localeCompare(b.p.name, "ko"));
  return { rows, ss, from, to };
}
// 정렬 칸: 출석률 · 불참 · 미응답 · 마감 후 · 당일 (같은 칸 다시 누르면 반대로)
const ATT_SORT = [["pct", "출석률"], ["no", "불참"], ["none", "미응답"], ["chg", "마감 후"], ["day", "당일"]];
function attendHtml() {
  if (!can("attend")) return "";
  const k = ATT_PER.some(x => x[0] === state.attPer) ? state.attPer : "month", kind = ATT_KIND.some(x => x[0] === state.attKind) ? state.attKind : "all", { rows, ss, from, to } = attRows(k, kind);
  const avg = kk => { const r = kk === kind ? rows : attRows(k, kk).rows, g = r.reduce((a, x) => a + x.go, 0), n = r.reduce((a, x) => a + x.n, 0); return n ? Math.round(100 * g / n) : null; };
  const open = kind === "open", sk = ATT_SORT.some(x => x[0] === state.attSort) ? state.attSort : "pct", asc = state.attDir === "asc";
  const cols = open ? ATT_SORT.filter(([c]) => c !== "no" && c !== "none") : ATT_SORT;
  const n0 = (v, cls = "") => `<span class="num${v ? " " + cls : " z"}">${v || "–"}</span>`;
  const tabs = `<div class="att-kinds" role="tablist">${ATT_KIND.map(([kk, l]) => { const v = avg(kk); return `<button type="button" class="att-k${kk === kind ? " on" : ""}" role="tab" aria-selected="${kk === kind}" data-act="attkind" data-k="${kk}"><span>${l}</span><b class="num">${v == null ? "–" : v + "<small>%</small>"}</b></button>`; }).join("")}</div>`;
  const head = `<li class="att-h${open ? " o" : ""}"><span>이름</span><span class="w">${open ? "참여" : "참"}</span><span class="w">늦참 · 조퇴</span>${cols.map(([c, l]) => `<button type="button" class="${c === sk ? "on" : ""}" data-act="attsort" data-k="${c}">${l}${c === sk ? (asc ? "↑" : "↓") : ""}</button>`).join("")}</li>`;
  const row = r => { const op = state.attOpen === r.p.id && r.miss.length;
    return `<li class="att-r${open ? " o" : ""}${op ? " open" : ""}" data-act="attrow" data-pid="${esc(r.p.id)}" role="button" tabindex="0"><b class="nm">${esc(r.p.name)}</b><span class="num w">${r.go}/${r.n}</span><span class="w">${r.late || r.early ? `<span class="num">${[r.late && "늦참 " + r.late, r.early && "조퇴 " + r.early].filter(Boolean).join(" · ")}</span>` : `<span class="z">–</span>`}</span>
      <span class="pc"><b class="num">${r.pct == null ? "–" : r.pct + "%"}</b><i class="att-bar"><i style="width:${r.pct ?? 0}%"></i></i></span>${open ? "" : n0(r.no) + n0(r.none, "hi")}${n0(r.chg, "hi")}${n0(r.day, "hi")}</li>
    ${op ? `<li class="att-miss">${r.miss.map(m => `<div><span class="num">${shortDate(parseD(m.d))}</span><b>${esc(m.name)}</b><em class="${m.free ? "" : m.v}">${m.v === "no" ? "불참" : m.v === "none" ? "미응답" : esc(m.at)}</em>${m.chg ? `<i class="chip warn">${m.chg.same ? "당일 " + pad(new Date(m.chg.at).getHours()) + ":" + pad(new Date(m.chg.at).getMinutes()) : "마감 후"}</i>` : ""}${m.chg && m.chg.why ? `<small>${esc(m.chg.why)}</small>` : m.why ? `<small>${esc(m.why)}</small>` : ""}</div>`).join("")}</li>` : ""}`; };
  return `<section class="sec att"><div class="att-top"><h3>출석률</h3>${from <= to ? `<span class="small muted num">${md(parseD(from))} – ${md(parseD(to))}</span>` : ""}${scSeg("attper", ATT_PER, k)}</div>
    ${tabs}
    ${rows.length && ss.length ? `<ul class="att-list">${head}${rows.map(row).join("")}</ul>` : emptyLine(from > to ? `${md(parseD(from))}부터 집계` : "이 기간엔 훈련 · 경기 없음")}</section>`;
}
/* ---------- 프로그램 ---------- */
const rxMain = rx => fmtRx(rx).split(" · ")[0];
// 두 운동을 묶은 줄(할로우 홀드 · 슈퍼맨)은 처방도 둘 → 한 칸에 같이
const rxBoth = x => { const n = String(x.name).split(" · ").length, r = fmtRx(x.rx).split(" · "); return n > 1 && r.length === n && r.every(t => /\d/.test(t) && !/^(RIR|약|휴식)/.test(t)); };
const rxRest = (rx, x) => x && rxBoth(x) ? "" : fmtRx(rx).split(" · ").slice(1).map(t => /^약 [\d.]+kg$/.test(t) ? `<b>${esc(t)}</b>` : esc(t)).join(" · ");
// 처방 칸: 굵은 처방 + 끝의 (다리당 · 좌우 각 · 최대보다 2회 적게)는 아래 작은 글씨로
function rxCell(x) {
  const main = rxBoth(x) ? fmtRx(x.rx) : rxMain(x.rx), m = main.match(/^(.+?)\s*\(([^()]+)\)$/);
  return `<div class="rx">${esc(m ? m[1] : main)}${m ? `<span class="rq">${esc(m[2])}</span>` : ""}</div>`;
}
// 블록 제목 끝의 'N분'은 제목에서 떼어 옆에 작게 (워밍업 5분 → 워밍업 · 5분)
const blkTitle = b => { const m = String(b.title).match(/^(.*?)\s+(\d+)분$/); return m ? [m[1], b.min || Number(m[2])] : [b.title, /분/.test(b.title) ? 0 : b.min]; };
const NOEDIT_RE = /^(정규 훈련|휴식|교류전)$/;
// 편집 모드: 운동 하나하나가 박스. ✕로 빼고, 블록마다 '+ 박스'로 목록에서 골라 넣음
function blockHtml(b, edit) {
  if (edit) {
    const boxes = b.items.map(x => NOEDIT_RE.test(x.name) ? `<div class="box fixed"><span class="bn">${esc(x.name)}</span><span class="br">${esc(rxMain(x.rx))}</span></div>`
      : `<div class="box ${x.edit ? "added" : ""}"><span class="bn">${esc(x.name)}${x.mod ? ` <span class="mod">${esc(x.mod)}</span>` : ""}</span><span class="br">${esc(rxMain(x.rx))}</span><button type="button" class="bx" data-act="boxdel" data-b="${esc(b.key)}" data-n="${esc(x.name)}" ${x.edit ? `data-e="${esc(x.edit)}"` : ""} aria-label="${esc(x.name)} 빼기">✕</button></div>`).join("");
    return `<section class="blk b-${esc(b.key)} editing"><h4>${esc(b.title)}</h4><div class="boxes">${boxes}<button type="button" class="box add-box" data-act="boxadd" data-b="${esc(b.key)}">＋ 운동 추가</button></div></section>`;
  }
  const [bt, bm] = blkTitle(b), solo = b.items.length === 1 && b.items[0].name === bt; // 블록 제목 = 그 안 한 줄(정규 훈련 · 18:00–21:00)이면 제목은 생략
  return `<section class="blk b-${esc(b.key)}" id="blk-${esc(b.key)}">${solo ? "" : `<h4>${esc(bt)}${bm ? ` <span class="bmin">${bm}분</span>` : ""}</h4>`}<ul class="rows">${b.items.map(x => {
    const tap = exGuide(x.name) || exSeconds(x.rx) || moKey(x.name);
    return `<li${tap ? ` class="tap" data-act="ex" data-n="${esc(x.name)}" data-r="${esc(x.rx ?? "")}" data-c="${esc(x.cue || "")}" role="button" tabindex="0"` : ""}>
    <div class="nm">${esc(x.name)}${x.mod ? ` <span class="mod">${esc(x.mod)}</span>` : ""}</div>${x.cue ? `<div class="cue-w">${esc(x.cue)}</div>` : ""}${rxCell(x)}${rxRest(x.rx, x) ? `<div class="sub">${rxRest(x.rx, x)}</div>` : ""}</li>`; }).join("")}</ul>
    ${b.note ? `<p class="bnote">${esc(b.note).replace(/\n/g, "<br>")}</p>` : ""}</section>`;
}
/* ---------- 프로그램 박스 편집 (피지컬 담당) ---------- */
const SLOT_KO = { gymA: "하체 웨이트 날", gymB: "상체 웨이트 날", bwU: "맨몸 상체 날", bwL: "맨몸 하체 날", act: "활성화 날", team: "정규 훈련 날", recover: "회복 날", prep: "대회 전날" };
const editCtx = { slot: null, pid: null };
function editBar(plan, p) {
  if (!SLOT_KO[plan.slot]) return `<section class="panel edit-bar"><div class="row between"><b>프로그램 편집</b><button class="btn small" type="button" data-act="boxedit">완료</button></div><p class="small muted">이날(${esc(plan.kind || plan.slot)})은 편집 불가</p></section>`;
  const team = !p || state.editScope === "team";
  const rem = state.edits.filter(e => e.op === "remove" && e.slot === plan.slot && (team ? !e.pid : e.pid === p.id));
  return `<section class="panel edit-bar"><div class="row between"><b>프로그램 편집 · ${SLOT_KO[plan.slot]}</b><button class="btn small primary" type="button" data-act="boxedit">완료</button></div>
    ${p ? `<div class="seg fill" role="radiogroup" aria-label="적용 범위"><button type="button" class="seg-tab ${team ? "" : "on solid"}" data-act="boxscope" data-s="me">${esc(p.name)}만</button><button type="button" class="seg-tab ${team ? "on solid" : ""}" data-act="boxscope" data-s="team">팀 전체</button></div>` : ""}
    ${rem.length ? `<div class="removed"><span class="small muted">제외한 운동</span>${rem.map(e => `<button type="button" class="chip" data-act="boxundo" data-e="${esc(e.id)}" title="다시 넣기">${esc(e.name)} ↺</button>`).join("")}</div>` : ""}
  </section>`;
}
async function boxWrite(op, row) {
  try {
    if (op === "delete") ok(await sb.from("program_edits").delete().eq("id", row));
    else ok(await sb.from("program_edits").insert(row));
    await loadAll();
    return true;
  } catch (e) { toast(failMsg(e)); return false; }
}
function openBoxLib(block) {
  const el = document.getElementById("sheet"), cats = [...new Set(BOX_LIB.map(x => x.c))];
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>운동 추가</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <form class="f" id="boxForm" data-b="${esc(block)}" data-close="1">
      <div class="fields"><label class="fl wide">운동<input id="bx-name" required maxlength="80" placeholder="목록에서 고르거나 직접 쓰기"></label><label class="fl">세트×반복<input id="bx-rx" maxlength="40" placeholder="예: 3×8"></label></div>
      <div class="row"><button class="btn primary" type="submit">추가</button></div>
    </form>
    <input id="bx-q" class="bx-q" placeholder="찾기 (예: 홉, 스쿼트, 발목)" autocomplete="off">
    <div class="lib-cats">${cats.map((c, i) => `<button type="button" class="chip sc-chip ${i ? "" : "on"}" data-act="libcat" data-c="${esc(c)}">${esc(c)}</button>`).join("")}</div>
    <div class="lib" id="lib">${libList(cats[0], "")}</div>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
const libList = (cat, q) => BOX_LIB.filter(x => q ? x.n.includes(q) : x.c === cat).slice(0, 80).map(x => `<button type="button" class="box lib-box" data-act="libpick" data-n="${esc(x.n)}" data-r="${esc(x.r)}"><span class="bn">${esc(x.n)}</span><span class="br">${esc(rxMain(x.r))}</span></button>`).join("") || `<p class="small muted">없음</p>`;
function viewPlan() {
  if (!state.loaded) return loaderHtml();
  if (can("training") && state.pid === "__team") return viewTeamPlan();
  const pid = viewPid();
  if (!pid) return state.admin ? `<div class="panel empty"><strong>등록된 선수 없음</strong><button class="btn primary" data-act="view" data-v="intake">선수 등록하기</button></div>`
    : `<div class="panel empty"><strong>선수 미연결 계정</strong><span>관리자에게 연결 요청</span></div>`;
  const p = playerOf(pid);
  const mon = selMon(), d = selDay(), date = dAdd(mon, d);
  const plan = planOn(p, date);
  const notes = [...plan.notes], tr = can("training");
  state.planCtx = canEditSelf(p) ? { pid, date } : null; // 운동 창에서 무게 기준 넣기
  editCtx.slot = plan.slot; editCtx.pid = state.editScope === "team" ? null : pid;
  return `
  <section class="sec wk-sec">
    ${tr ? `<div class="sec-head"><h2 class="dyn">${esc(p.name)} <span class="chip pos">${esc(posTxt(p))}</span></h2>${playerPicker(pid)}</div>` : ""}
    ${weeksHtml(mon)}
    ${daysHtml(mon, d, x => planOn(p, x))}
  </section>
  <section class="sec dayv dv-2">
    <aside class="dv-side">
    ${dayHead(date, plan.title, state.boxEdit ? "" : `${canEditSelf(p) ? `<button class="btn small" type="button" data-act="wtopen" data-pid="${esc(pid)}">무게</button>` : ""}${tr ? `<button class="btn small" type="button" data-act="boxedit">편집</button>` : ""}`)}
    ${tr && state.boxEdit ? editBar(plan, p) : ""}
    ${notes.length ? `<ul class="notes callout">${notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
    ${picksHtml(plan, pid, date)}${state.boxEdit ? "" : dayIndex(plan) + runHead(p, date, plan)}
    </aside>
    <div class="dv-main">${scopedBlocks(plan, false, tr && state.boxEdit && !!SLOT_KO[plan.slot])}
    ${state.boxEdit ? "" : runDock(p, date, plan)}</div>
  </section>`;
}
// 공통(모두 같은 처방, 각자 해도 됨) / 개인(포지션 · 재활 · 예방)으로 나눠 보여 주기
// 비시즌은 '자율', 쉬는 날·대회 날은 나누지 않음
function scopedBlocks(plan, teamOnly, edit) {
  const bh = b => blockHtml(b, edit);
  // 보기: '휴식 —' 줄은 빼고 쉬는 날 카드로
  const blocks = edit ? plan.blocks : plan.blocks.map(b => ({ ...b, items: b.items.filter(x => x.name !== "휴식") })).filter(b => b.items.length || b.note);
  const team = blocks.filter(b => b.scope !== "me"), me = teamOnly ? [] : blocks.filter(b => b.scope === "me");
  const rest = !edit && plan.slot === "rest" ? (team.length ? "" : `<div class="rest-card">휴식 · 회복</div>`) : "";
  if (!edit && !me.length) return rest + (team.length ? `${plan.optional && plan.slot !== "rest" ? `<h3 class="scope-h">자율</h3>` : ""}<div class="blocks">${team.map(bh).join("")}</div>` : "");
  if (["rest", "recover", "match", "prep"].includes(plan.slot) && !me.length) return `<div class="blocks">${team.map(bh).join("")}</div>`;
  const teamH = plan.optional ? "자율" : "공통";
  if (teamOnly) return `<h3 class="scope-h">${teamH}</h3><div class="blocks">${team.map(bh).join("")}</div>${edit && !plan.blocks.some(b => b.key === "extra") ? `<button type="button" class="btn add" data-act="boxadd" data-b="extra">＋ 블록 추가</button>` : ""}`;
  const more = (key, label) => edit && !plan.blocks.some(b => b.key === key) ? `<button type="button" class="btn add" data-act="boxadd" data-b="${key}">+ ${label}</button>` : "";
  return `<div class="split"><div class="sp-col"><h3 class="scope-h">${teamH}</h3>${team.map(bh).join("")}${more("extra", "블록 추가 (공통)")}</div>
    <div class="sp-col"><h3 class="scope-h me">개인</h3>${me.length ? me.map(bh).join("") : edit ? "" : `<p class="small muted">오늘은 개인 운동 없음</p>`}${more("extra-me", "블록 추가 (개인)")}</div></div>`;
}
function viewTeamPlan() {
  const mon = selMon(), d = selDay(), date = dAdd(mon, d);
  state.planCtx = null;
  const plan = teamPlanOn(date);
  editCtx.slot = plan.slot; editCtx.pid = null;
  const ps = sortedPlayers();
  // 이날 개인 블록이 있는 선수 (관리자 확인용)
  const extra = ps.map(p => ({ p, b: planOn(p, date).blocks.filter(b => b.scope === "me") })).filter(x => x.b.length);
  return `
  <section class="sec">
    <div class="sec-head"><h2>공통 운동</h2>${playerPicker("__team")}</div>
    ${weeksHtml(mon)}
    ${daysHtml(mon, d, teamPlanOn)}
  </section>
  <section class="sec dayv">
    ${dayHead(date, plan.title, `${baseTeam(date) ? `<button class="btn small" type="button" data-act="teamoff" data-date="${esc(date)}">${state.teamOff[date] ? "정규 훈련 다시 있음" : "정규 훈련 없음으로"}</button>` : ""}${can("training") && !state.boxEdit ? `<button class="btn small" type="button" data-act="boxedit">편집</button>` : ""}`)}
    ${can("training") && state.boxEdit ? editBar(plan, null) : ""}
    ${scopedBlocks(plan, true, can("training") && state.boxEdit && !!SLOT_KO[plan.slot])}
    ${extra.length ? `<h3 class="scope-h me">개인 블록이 있는 선수</h3><ul class="watch">${extra.map(({ p, b }) => `<li><button type="button" class="btn link" data-act="open" data-pid="${esc(p.id)}">${esc(p.name)}</button>${chipsHtml(b.map(x => ["", x.title.replace(/ \(.*\)$/, "")]))}</li>`).join("")}</ul>` : ""}
  </section>`;
}
// 본인 기록: 선수 계정, 그리고 관리자가 '선수 화면'으로 볼 때의 자기 선수
const isMe = p => !!p && !!state.myPid && p.id === state.myPid && (state.role === "player" || state.coach);
function canEditSelf(p) { return can("full") || isMe(p); }
function viewAuth() {
  const login = state.authMode === "login";
  if (state.authMode === "reset") return `<section class="auth">
    <form class="f panel" id="resetForm">
      <div><h3>비밀번호 찾기</h3></div>
      <label class="fl">이메일<input type="email" id="rs-email" autocomplete="email" required></label>
      <div class="row"><button class="btn primary" type="submit">링크 보내기</button>
        <button class="btn link" type="button" data-act="authmode" data-m="login">로그인으로</button></div>
      ${state.authMsg ? `<p class="msg ${state.authErr ? "err" : ""}">${esc(state.authMsg)}</p>` : ""}
    </form></section>`;
  return `<section class="auth">
    <div class="auth-hero">
      <img class="logo logo-light" src="img/logo.png?v=6" alt="서울대학교 배구부 엠블럼" width="125" height="130">
      <img class="logo logo-dark" src="img/logo-white.png?v=6" alt="서울대학교 배구부 엠블럼" width="125" height="130">
      <h2>SNUVT</h2>
      <p>서울대학교 배구부</p>
    </div>
    <form class="f panel" id="authForm">
      <div><h3>${login ? "로그인" : "가입하기"}</h3></div>
      ${login ? "" : `<div class="seg-pick" role="radiogroup" aria-label="팀"><label><input type="radio" name="au-team" value="men" checked><span>남자부</span></label><label><input type="radio" name="au-team" value="women"><span>여자부</span></label></div>`}
      <label class="fl">이메일<input type="email" id="au-email" autocomplete="email" required></label>
      <label class="fl">비밀번호 (6자 이상)<input type="password" id="au-pw" autocomplete="${login ? "current-password" : "new-password"}" minlength="6" required></label>
      <div class="auth-actions"><button class="btn primary" type="submit">${login ? "로그인" : "가입하기"}</button>
        ${login ? `<button class="btn link small" type="button" data-act="authmode" data-m="reset">비밀번호 찾기</button>` : ""}</div>
      ${state.authMsg ? `<p class="msg ${state.authErr ? "err" : ""}">${esc(state.authMsg)}</p>` : ""}
      <div class="auth-alt"><button class="btn" type="button" data-act="authmode">${login ? "처음이면 가입하기" : "계정이 있으면 로그인"}</button></div>
    </form>
  </section>`;
}
// 새 비밀번호 (메일 링크로 들어왔을 때 · 로그인한 채 바꿀 때)
function viewNewPw() {
  return `<section class="auth"><form class="f panel" id="newPwForm">
    <div><h3>새 비밀번호</h3></div>
    <label class="fl">새 비밀번호 (6자 이상)<input type="password" id="np-1" autocomplete="new-password" minlength="6" required></label>
    <label class="fl">한 번 더<input type="password" id="np-2" autocomplete="new-password" minlength="6" required></label>
    <div class="row"><button class="btn primary" type="submit">바꾸기</button><button class="btn link danger" type="button" data-act="cancelpw">취소</button></div>
  </form></section>`;
}
function viewPending() {
  if (!state.myPid || state.editingSelf) return viewSelfReg();
  const p = state.selfPlayer || {};
  return `<section class="auth"><div class="panel empty"><strong>관리자 승인 대기 중</strong>
    <span>${esc(p.name || "")}${p.pos ? " · " + esc(POS[p.pos] || p.pos) : ""} 정보 제출됨</span>
    <div class="row center"><button class="btn primary" type="button" data-act="refresh">승인됐는지 확인</button><button class="btn" type="button" data-act="editself">정보 수정</button></div></div></section>`;
}
function viewSelfReg() {
  const p = state.selfPlayer || {}, h = state.selfHealth || {};
  const opt = (v, cur, l) => `<option value="${v}" ${String(cur ?? "") === String(v) ? "selected" : ""}>${l}</option>`;
  return `<section class="sec narrow">
    <div><h2>내 정보</h2><p class="lede">${state.role === "pending" ? "" : ""}</p></div>
    <form class="f panel" id="selfForm">
      <fieldset><legend>기본 정보</legend>
        <div class="fields">
          <label class="fl">이름<input id="sf-name" required maxlength="20" value="${esc(p.name || "")}"></label>
          ${posPicker("sf-pos", p.pos, p.posMore)}
          <label class="fl">년차<input id="sf-ny" type="number" inputmode="numeric" min="1" max="10" value="${esc(p.ny ?? "")}"></label>
          <label class="fl">등번호<input id="sf-num" type="number" inputmode="numeric" min="0" max="99" value="${esc(p.number ?? "")}"></label>
          <label class="fl">전화번호<input id="sf-phone" type="tel" inputmode="tel" maxlength="20" placeholder="010-0000-0000" value="${esc(state.myPhone || "")}"></label>
          <label class="fl">학번<input id="sf-sid" inputmode="numeric" maxlength="10" placeholder="2026-12345" value="${esc(state.mySid || "")}"></label>
          ${heightField("sf-height", p.height, p.heightPrivate)}
          ${weightField("sf-weight", p.weight, p.weightPrivate)}
          <label class="fl">배구 경력 (년)<input id="sf-exp" type="number" inputmode="decimal" min="0" max="20" step="0.5" value="${esc(p.exp ?? "")}"></label>
          ${wexpSelect("sf-wexp", p.weightExp, true)}
        </div>
      </fieldset>
      <label class="check"><input type="checkbox" id="sf-consent" ${h.consent ? "checked" : ""}> 트레이닝 프로그램 용도로만 사용 동의</label>
      <div class="row"><button class="btn primary" type="submit">${state.myPid ? "수정 내용 내기" : state.role === "pending" ? "제출" : "저장"}</button>
        ${state.editingSelf ? '<button class="btn danger" type="button" data-act="canceledit">취소</button>' : ""}</div>
    </form>
  </section>`;
}

/* ---------- 팀원 계정 · 선수 고치기 (관리자) ---------- */
function membersHtml() {
  const list = state.profiles.slice().sort((a, b) => (a.role === "pending" ? -1 : 0) - (b.role === "pending" ? -1 : 0));
  if (!list.length) return "";
  const roleOpt = (v, cur, l) => `<option value="${v}" ${v === cur ? "selected" : ""}>${l}</option>`;
  const nameOf = m => (m.player_id && state.players[m.player_id] && state.players[m.player_id].name) || "";
  const stOf = m => m.role === "player" && m.player_id && (state.players[m.player_id] || {}).military ? "military" : m.role;
  return `<details class="sec members" data-keep="members" ${keepOpen("members", list.some(m => m.role === "pending"))}><summary><h3>팀원 계정 <span class="muted small">${list.length}명${list.some(m => m.role === "pending") ? ` · 대기 ${list.filter(m => m.role === "pending").length}` : ""}</span></h3></summary>
    <ul class="mem-list">${list.map(m => `<li><div class="mem-who">${nameOf(m) ? `<b>${esc(nameOf(m))}</b>` : `<span class="muted">정보 없음</span>`}${m.role === "pending" ? ' <span class="chip warn">대기</span>' : ""}${stOf(m) === "military" ? ' <span class="chip mil">군 복무</span>' : ""}<span class="small muted">${esc(m.email || "")}</span></div>
      ${m.id === state.session.user.id ? '<span class="small muted">나 · 관리자</span>' : `<div class="mem-act"><select id="mr-${esc(m.id)}" aria-label="역할">${roleOpt("pending", stOf(m), "대기")}${roleOpt("player", stOf(m), "부원")}${roleOpt("military", stOf(m), "군 복무")}${roleOpt("coach", stOf(m), "관리자")}${m.player_id ? roleOpt("alumni", "", "졸업") : ""}</select>
        <button class="btn small" type="button" data-act="savemember" data-id="${esc(m.id)}">저장</button>
        <button class="btn small danger" type="button" data-act="delmember" data-id="${esc(m.id)}">삭제</button></div>`}</li>`).join("")}</ul></details>`;
}
function alumniHtml() {
  const l = state.alumni || [];
  if (!l.length) return "";
  return `<details class="sec members" data-keep="alumni" ${keepOpen("alumni", false)}><summary><h3>졸업생 <span class="muted small">${l.length}명</span></h3></summary>
    <ul class="watch">${l.map(x => `<li><b>${esc(x.name)}</b><span class="chip pos">${esc(x.pos || "")}</span><span class="small muted">${x.left ? esc(x.left) + " 졸업" : ""}</span><button class="btn link danger small" type="button" data-act="alumdel" data-pid="${esc(x.id)}">기록까지 삭제</button></li>`).join("")}</ul></details>`;
}
function viewIntake() {
  if (!can("full")) return `<div class="panel empty"><strong>관리자 전용</strong></div>`;
  const ps = sortedPlayers();
  const isNew = state.editPid === "__new" || !ps.length;
  const pid = isNew ? null : (state.editPid && state.players[state.editPid] ? state.editPid : ps[0].id);
  const p = pid ? { id: pid, ...state.players[pid] } : {};
  const h = (pid && state.health[pid]) || {};
  const opt = (v, cur) => `value="${v}" ${String(cur ?? "") === String(v) ? "selected" : ""}`;
  return `<div class="intake-wrap"><section class="sec"><div class="row"><button class="btn link small back" type="button" data-act="view" data-v="roster">부원</button></div><h2 class="dyn">${pid ? esc(p.name) : "새 선수"}</h2></section>
  <section class="intake-one">
    <div class="sec">
      <form class="f panel" id="playerForm" data-pid="${esc(pid || "")}">
        <fieldset><legend>기본 정보</legend>
          <div class="fields">
            <label class="fl">이름<input id="pf-name" required maxlength="20" value="${esc(p.name || "")}"></label>
            ${posPicker("pf-pos", p.pos || "OH", p.posMore)}
            <label class="fl">등번호<input id="pf-num" type="number" inputmode="numeric" min="0" max="99" value="${esc(p.number ?? "")}"></label>
            <div class="fl pf-tfl"><span>직책</span><details class="pf-tsel"><summary id="pf-tsum">${esc(titlesKo(titlesOf(p)) || "부원")}</summary><div class="pf-tpop">${Object.entries(TITLES).map(([k, l]) => `<label class="check"><input type="checkbox" name="pf-t" value="${k}" ${(p.titles || []).includes(k) ? "checked" : k === "analyst" && autoAnalyst(p) ? "checked" : ""}> ${l}</label>`).join("")}</div></details></div>
            <label class="fl">전화번호<input id="pf-phone" type="tel" inputmode="tel" maxlength="20" placeholder="010-0000-0000" value="${esc((state.contacts || {})[pid] || "")}"></label>
            <label class="fl">학번<input id="pf-sid" inputmode="numeric" maxlength="10" placeholder="2026-12345" value="${esc((state.sids || {})[pid] || "")}"></label>
            <label class="fl">년차<input id="pf-ny" type="number" inputmode="numeric" min="1" max="10" value="${esc(p.ny ?? "")}"></label>
            <label class="fl">키 (cm)<input id="pf-height" type="number" inputmode="decimal" min="140" max="220" step="0.1" value="${p.heightPrivate ? "" : esc(p.height ?? "")}" ${p.heightPrivate ? `disabled placeholder="비공개"` : ""}></label>
            <label class="fl">몸무게 (kg)<input id="pf-weight" type="number" inputmode="decimal" min="40" max="150" step="0.1" value="${p.weightPrivate ? "" : esc(p.weight ?? "")}" ${p.weightPrivate ? `disabled placeholder="비공개"` : ""}></label>
            <label class="fl">배구 경력 (년)<input id="pf-exp" type="number" inputmode="decimal" min="0" max="20" step="0.5" value="${esc(p.exp ?? "")}"></label>
            ${wexpSelect("pf-wexp", p.weightExp, false)}
          </div>
        </fieldset>
        <label class="check"><input type="checkbox" id="hf-consent" ${h.consent ? "checked" : ""} required> 선수가 프로그램 목적의 정보 사용에 동의함</label>
        <div class="row"><button class="btn primary" type="submit">${pid ? "저장" : "선수 추가"}</button></div>
        ${pid && pid !== state.myPid ? delZone(`data-act="retireall" data-pid="${esc(pid)}"`, "선수 삭제") : ""}
      </form>
    </div>
  </section></div>`;
}
function loadScript(src) {
  return new Promise((ok, no) => { const el = document.createElement("script"); el.src = src; el.onload = ok; el.onerror = no; document.head.appendChild(el); });
}

/* ---------- 일정 (1년: 3월 → 다음 해 2월) ---------- */
// 일정 섹션: 일정(달력 + 다가오는) · 일정 관리(담당). 추가는 '+' 버튼 → 아래에서 올라오는 창
const seasonRange = () => { const t = iso(today()), y = Number(t.slice(0, 4)), m = Number(t.slice(5, 7)), sy = m >= 3 ? y : y - 1; return { t, sy, from: `${sy}-03-01`, to: `${sy + 1}-02-28` }; };
const addBtn = (form, label) => `<button class="btn add" type="button" data-act="addform" data-f="${form}">+ ${label}</button>`;
function viewSeason() {
  // 달력 먼저, 다가오는 일정은 2주(줄은 촘촘하게)
  const n = 14, wk = "2주";
  const { t } = seasonRange(), me = playerOf(state.myPid), l = upcomingAll(t, n, me, true);
  const list = `<section class="sec sched-list"><h3>다가오는 일정 <span class="small muted">${wk}</span></h3>${l.length ? agendaHtml(l) : emptyLine(`${wk} 안에 일정 없음`)}</section>`, cal = `<section class="sec sched-cal">${calHtml(me)}</section>`;
  return `<div class="sched-cols">${cal + list}</div>`;
}
// 달력: 정규 훈련 · 자율 훈련 · 교류전 · 대회 색을 나눠서 한 달을 한눈에
const CAL_KIND = (i, d) => i.cup ? "cup" : i.ob ? "ob" : i.slot === "match" ? "match" : i.slot === "friendly" ? "fr" : i.slot === "tryout" ? "try" : partyOn(d).length ? "party" : i.slot === "team" && !i.teamOff ? "team" : state.guestMine && state.guestMine.has(d) && guestOn(d) ? "guest" : opensOn(d).length ? "open" : i.slot === "team" ? "off" : "";
const CAL_LABEL = { team: "정규 훈련", open: "자율 훈련", fr: "교류전", match: "대회", try: "트라이아웃", off: "훈련 없음", cup: "교내 대회", ob: "OB전", party: "팀 행사", guest: "다른 팀 훈련 참가" };
// 남자부에선 "여자부 훈련 참가", 여자부에선 "남자부 훈련 참가"
Object.defineProperty(CAL_LABEL, "guest", { get: () => `${state.guest ? state.guest.team.label : "다른 팀"} 훈련 참가`, enumerable: true });
const CAL_SHORT = (k, i) => k === "cup" ? CUP_SHORT[i.cup.kind] || "교내" : k === "guest" ? (state.guest ? state.guest.team.label : "같이") : { team: "훈련", open: "자율", fr: "교류전", match: "대회", try: "트라이", ob: "OB전", party: "행사" }[k] || "";
// home: 홈 달력은 고른 날이 없으면 아래 설명 없음(오늘은 맨 위 큰 날짜에 있음) — 날을 누르면 그날 일정
function calHtml(me, home) {
  const t = iso(today()), ym = state.calMonth || t.slice(0, 7), [y, m] = ym.split("-").map(Number);
  const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate(), lead = first.getDay();
  const sel = state.calDay && state.calDay.startsWith(ym) ? state.calDay : (t.startsWith(ym) && !home ? t : null);
  const cells = [];
  for (let k = 0; k < lead; k++) cells.push(`<span class="cd blank"></span>`);
  for (let d = 1; d <= days; d++) {
    const ds = `${ym}-${String(d).padStart(2, "0")}`, i = infoOn(ds), k = CAL_KIND(i, ds), a = me && absOf(me.id, ds), op = k !== "open" && opensOn(ds).length, hol = holidayOn(ds), cl = CAL_SHORT(k, i) || (hol ? holShort(hol) : "");
    cells.push(`<button type="button" class="cd ${k ? "k-" + k : ""} ${hol ? "hol" : ""} ${ds === t ? "today" : ""} ${ds === sel ? "sel" : ""} ${ds < t ? "past" : ""}" data-act="calday" data-d="${ds}" aria-pressed="${ds === sel}" aria-label="${longDate(parseD(ds))}${hol ? " " + hol : ""}${k ? " " + CAL_LABEL[k] : ""}${op ? " 자율 훈련" : ""}${a ? " 불참" : ""}"><span class="n">${d}</span><span class="cl" aria-hidden="true">${cl}</span>${a ? `<i class="abs" aria-hidden="true"></i>` : ""}${op ? `<i class="opn" aria-hidden="true"></i>` : ""}</button>`);
  }
  let detail = "";
  if (sel) {
    const i = infoOn(sel), k = CAL_KIND(i, sel), items = upcoming(sel, 1), pts = partyOn(sel), pt = pts.length ? `<ul class="attend cal-party">${pts.map(e => `<li><div class="at-when"><span class="small muted"><i class="dot k-party"></i>${esc(e.name)}${evTime(e) ? ` · ${evTime(e)}` : ""}</span><span class="at-links">${cmtBtn("event", e.id, sel)}</span></div><div class="at-side">${vtChips("event", e.id)}${me && !me.military && frIn(e, me.id) ? voteBtn("event", e.id, vCur(evVotesOf("event", e.id)[me.id])) : ""}</div></li>`).join("")}</ul>` : "";
    const line = k === "match" ? esc((i.event && i.event.name) || "대회") + (i.days > 1 ? ` · ${i.dayNo}/${i.days}일째` : "") + (evTime(i.event) ? ` · ${evTime(i.event)}` : "") : k === "try" ? "트라이아웃" : k === "off" ? `훈련 없음${i.teamOffNote ? " · " + esc(i.teamOffNote) : ""}` : "";
    detail = i.cup ? `<div class="cal-detail"><b>${longDate(parseD(sel))}</b>${cupDayHtml(i.cup, sel)}${items.length ? attendRows(items, me) : ""}</div>`
      : `<div class="cal-detail"><b>${longDate(parseD(sel))}${holidayOn(sel) && k !== "off" ? ` <span class="hol-name">${esc(holidayOn(sel))}</span>` : ""}</b>${line ? (k === "match" && i.event && i.event.id ? `<ul class="attend cal-party"><li><div class="at-when"><span class="small"><i class="dot k-match"></i>${line}</span></div><div class="at-side">${seeVotes("event", i.event.id) ? vtChips("event", i.event.id) : ""}${me && !me.military && frIn(i.event, me.id) ? voteBtn("event", i.event.id, vCur(evVotesOf("event", i.event.id)[me.id])) : ""}</div></li></ul>` : `<span class="small"><i class="dot k-${k}"></i>${line}</span>`) : ""}${pt}
      ${items.length ? attendRows(items, me) : line || pt ? "" : `<span class="small muted">일정 없음</span>`}</div>`;
  }
  const prev = new Date(y, m - 2, 1), next = new Date(y, m, 1), ymOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  return `<div class="cal-head"><button class="btn link" type="button" data-act="calmonth" data-m="${ymOf(prev)}" aria-label="이전 달">‹</button><h3>${y}년 ${m}월</h3>${ym !== t.slice(0, 7) ? `<button class="btn link small nav-now" type="button" data-act="calmonth" data-m="${t.slice(0, 7)}">오늘</button>` : ""}<button class="btn link" type="button" data-act="calmonth" data-m="${ymOf(next)}" aria-label="다음 달">›</button></div>
    <div class="cal">${DOW_KO.map((w, k) => `<span class="cw ${k === 0 ? "sun" : k === 6 ? "sat" : ""}">${w}</span>`).join("")}${cells.join("")}</div>${detail}`;
}
function viewSched() {
  if (!can("attend")) return `<div class="panel empty"><strong>관리자 전용</strong></div>`;
  const t = iso(today()), off = Object.entries(state.teamOff).filter(([d]) => d >= dAdd(t, -14)).sort();
  const days = Object.entries(state.ptimes).filter(([k]) => /^\d{4}/.test(k) && k >= dAdd(t, -14));
  const chg = [...days.map(([d, o]) => [d, o, false]), ...off.map(([d, o]) => [d, o, true])].sort((x, y) => x[0].localeCompare(y[0]));
  return `<div class="cols">
    <div class="col">
    <section class="sec"><div class="sec-head"><h3>정규 훈련 변경</h3>${addBtn("ptday", "추가")}</div>
      ${chg.length ? `<ul class="watch">${chg.map(([d, o, off]) => `<li><span class="num">${shortDate(parseD(d))}</span>${off ? `<span class="chip">훈련 없음</span>` : `<span>${esc(timeTxt(o))}</span>`}${o.note ? `<span class="small muted">${esc(o.note)}</span>` : ""}<button class="btn link danger" type="button" ${off ? `data-act="teamoff" data-date="${esc(d)}"` : `data-act="ptdel" data-key="${esc(d)}"`}>취소</button></li>`).join("")}</ul>` : emptyLine("바꾼 날 없음")}
    </section></div>
    <div class="col"><section class="sec"><div class="sec-head"><h3>자율 훈련</h3>${addBtn("open", "자율 훈련")}</div>
      ${(() => { const l = Object.values(state.opens).flat().filter(o => o.date >= t).sort((a, b) => a.date.localeCompare(b.date)); return l.length ? `<ul class="watch op-list">${l.map(o => `<li><span class="num">${shortDate(parseD(o.date))}</span><span>${nbSeg(openLabel(o).split(" · ").filter(x => x !== "자율 훈련" && x !== TRAIN_PLACE).join(" · "))}</span><span class="chip ok">참석 ${openGo(o)}</span>${o.joint ? `<button class="btn link" type="button" data-act="openedit" data-id="${esc(o.id)}">시간</button>` : `<button class="btn link" type="button" data-act="openedit" data-id="${esc(o.id)}">수정</button>`}<button class="btn link danger" type="button" data-act="delopen" data-id="${esc(o.id)}">삭제</button></li>`).join("")}</ul>` : emptyLine("자율 훈련 없음"); })()}
    </section></div>
  </div>${schedEtcHtml()}${termsHtml()}`;
}
// 대회 아닌 일정(트라이아웃 · OB전 · 비시즌): 올해 시즌(3월 ~ 다음 해 2월)
function schedEtcHtml() {
  const { t, from, to } = seasonRange(), l = normEvents(events()).filter(e => e.id && !["major", "minor"].includes(e.kind) && e.end >= from && e.start <= to);
  return `<section class="sec"><div class="sec-head"><h3>기타 일정</h3>${can("schedule") ? addBtn("event", "일정") : ""}</div>
    ${l.length ? `<ul class="watch">${l.map(e => `<li class="${e.end < t ? "past" : ""}"><span class="num">${esc(evWhen(e, undefined, " – "))}</span><span><b>${esc(e.name)}</b> <span class="chip">${esc(EVENT_KINDS[e.kind] || e.kind)}</span></span>${can("schedule") ? `<button class="btn link small" type="button" data-act="editevent" data-id="${esc(e.id)}">수정</button>` : ""}</li>`).join("")}</ul>` : emptyLine("기타 일정 없음")}
  </section>`;
}
/* ---------- 학사일정 (남녀 함께): 학기마다 개강 · 종강(보강 마지막 날) ----------
   서울대 학사일정 페이지는 자동 수집이 막혀 있어(robots) 1년에 한 번 보고 넣음. 비어 있으면 일정 담당에게 알림 */
const SNU_CAL = "https://www.snu.ac.kr/academics/resources/calendar";
const termIdOf = d => { const y = Number(d.slice(0, 4)), m = Number(d.slice(5, 7)); return m >= 3 && m <= 8 ? `${y}-1` : m >= 9 ? `${y}-2` : `${y - 1}-2`; };
const nextTermId = id => { const [y, n] = id.split("-").map(Number); return n === 1 ? `${y}-2` : `${y + 1}-1`; };
const termOf = id => (state.terms || []).find(t => t.id === id) || { id, start: "", end: "" };
const termLab = id => { const [y, n] = id.split("-"); return `${y} ${n}학기`; };
// 일정 담당: 이번·다음 학기 개강·종강 중 빈 게 있으면 (다음 학기는 시작 두 달 전부터)
// 일정 담당 알림: 이번 학기 종강이 없거나, 다음 학기 개강이 없을 때(시작 두 달 전부터)만
function termsMissing() {
  const t = iso(today()), cur = termIdOf(t), nx = nextTermId(cur), [ny, nn] = nx.split("-").map(Number), out = [];
  if (!termOf(cur).end) out.push(cur);
  if (dDiff(nn === 1 ? `${ny}-03-01` : `${ny}-09-01`, t) <= 60 && !termOf(nx).start) out.push(nx);
  return out;
}
// 일정 관리 맨 아래 한 줄
function termsHtml() {
  const t = iso(today()), cur = termIdOf(t), ids = [cur, nextTermId(cur)], adm = can("schedule");
  const txt = id => { const x = termOf(id), n = id.split("-")[1]; return `${n}학기 ${x.start || x.end ? `${x.start ? md(parseD(x.start)) : ""}~${x.end ? md(parseD(x.end)) : ""}` : adm ? "넣기" : "—"}`; };
  return `<p class="terms-line small"><span class="muted">학사일정</span>${ids.map(id => adm ? `<button type="button" class="btn link small" data-act="termedit" data-id="${id}">${txt(id)}</button>` : `<span>${txt(id)}</span>`).join("")}</p>`;
}
function openTermForm(id) {
  const x = termOf(id), el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${termLab(id)} 학사일정</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <form class="f" id="termForm" data-id="${id}" data-close="1"><div class="pair">
      <label class="fl">개강<input type="date" id="tm-s" value="${esc(x.start)}"></label>
      <label class="fl">종강 (보강 끝)<input type="date" id="tm-e" value="${esc(x.end)}"></label>
    </div><label class="fl">방학 합동 훈련 시작<input type="date" id="tm-j" value="${esc(x.jf || "")}"></label><p class="small"><a href="${SNU_CAL}" target="_blank" rel="noopener">서울대 학사일정</a></p>
    <div class="row"><button class="btn primary" type="submit">저장</button></div></form>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
// 추가 창 (아래에서 올라옴)
const DUE_FIELD = `<div class="pair vdue"><label class="fl">투표 마감<input type="date" id="vt-due-d"></label><label class="fl">마감 시각<input type="time" id="vt-due-t" data-mstep="1"></label></div>`;
const FORMS = {
  // 대회(주요 · 기타): 배구구에서 고르기 + 직접 입력, 방식 · 지역 · 경기 있는 날
  tour: ["대회 추가", `<form class="f" id="eventForm" data-tour="1" data-close="1"><div class="fields">
      <div class="bg-in"><button type="button" class="btn small" data-act="bglist">배구구에서 고르기</button><ul class="bg-list" id="bg-list" hidden></ul></div>
      <label class="fl wide">이름<input id="ev-name" required maxlength="40" placeholder="예: KUSF 중부 예선"></label>
      <label class="fl">방식<select id="ev-fmt"><option value="6">6인제</option><option value="9">9인제</option></select></label>
      <label class="fl">구분<select id="ev-kind"><option value="major">주요 대회</option><option value="minor">기타 대회</option></select></label>
      <label class="fl">지역<select id="ev-region">${EV_REGIONS.map(r => `<option value="${r}">${r}</option>`).join("")}</select></label>
      <label class="fl">대회 전 필참<select id="ev-must"><option value="2">2주</option><option value="1">1주</option><option value="0">없음</option></select></label>
      <div class="fl wide"><span>필참 요일</span><div id="ev-mdays" class="jp-chips">${DAYS.map((x, k) => `<label class="chip-check"><input type="checkbox" value="${k}" ${semTeamDays(iso(today())).includes(k) ? "checked" : ""}><span>${x}</span></label>`).join("")}</div></div>
      <div class="pair"><label class="fl">시작<input type="date" id="ev-start" required></label><label class="fl">끝<input type="date" id="ev-end"></label></div>
      <div class="fl wide ev-days"><label class="check"><input type="checkbox" id="ev-pick"> 경기 있는 날만 고르기</label><div id="ev-days" class="jp-chips" hidden></div></div>
      <div class="pair ev-times" hidden><label class="fl">시작 시간<input type="time" id="ev-t1"></label><label class="fl">끝 시간<input type="time" id="ev-t2"></label></div>
      <label class="fl wide">공지<textarea id="ev-info" rows="5" maxlength="1500"></textarea></label>
      ${DUE_FIELD}
      <div class="fl wide fr-to"><span>투표 대상</span>
        <div class="vote-pick sm" role="radiogroup" aria-label="투표 대상"><label><input type="radio" name="fr-to" value="all" checked><span>전체</span></label><label><input type="radio" name="fr-to" value="pick"><span>지정</span></label></div>
        <span class="small muted" id="fr-to-n"></span><div class="fr-to-tools" id="fr-to-tools" hidden></div><div id="fr-to-list" class="jp-chips" hidden></div></div>
      <div class="fl wide ev-files" id="ev-files" hidden></div>
    </div><div class="row"><button class="btn primary" type="submit">추가</button></div></form>`],
  // 그 밖의 일정(트라이아웃 · OB전 · 비시즌)
  event: ["일정 추가", `<form class="f" id="eventForm" data-close="1"><div class="fields">
      <label class="fl">이름<input id="ev-name" required maxlength="40" placeholder="예: 신입 트라이아웃"></label>
      <label class="fl">종류<select id="ev-kind">${Object.entries(EVENT_KINDS).filter(([k]) => !["semstart", "termend", "major", "minor"].includes(k)).map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label>
      <div class="pair"><label class="fl">시작<input type="date" id="ev-start" required></label><label class="fl">끝<input type="date" id="ev-end"></label></div>
      <div class="pair"><label class="fl">시작 시간<input type="time" id="ev-t1"></label><label class="fl">끝 시간<input type="time" id="ev-t2"></label></div>
      <label class="fl wide">공지<textarea id="ev-info" rows="5" maxlength="1500"></textarea></label>
      ${DUE_FIELD.replace('class="pair vdue"', 'class="pair vdue" hidden')}
    </div><div class="row"><button class="btn primary" type="submit">추가</button></div></form>`],
  friendly: ["교류전 추가", `<form class="f" id="friendlyForm" data-close="1"><div class="fields">
      <label class="fl">날짜<input type="date" id="fr-date" required></label>
      <label class="fl">상대<input id="fr-opp" required maxlength="60" placeholder="예: 연세대"></label>
      <label class="fl">방식<select id="fr-fmt"><option value="6">6인제</option><option value="9">9인제</option></select></label>
      <div class="pair"><label class="fl">시작<input type="time" id="fr-start"></label><label class="fl">끝<input type="time" id="fr-end"></label></div>
      <label class="fl">장소<input id="fr-place" maxlength="60" placeholder="예: 상대 학교 체육관"></label>
      <label class="fl wide">공지<textarea id="fr-info" rows="5" maxlength="1500"></textarea></label>
      ${DUE_FIELD}
      <div class="fl wide fr-to"><span>투표 대상</span>
        <div class="vote-pick sm" role="radiogroup" aria-label="투표 대상"><label><input type="radio" name="fr-to" value="all" checked><span>전체</span></label><label><input type="radio" name="fr-to" value="pick"><span>지정</span></label></div>
        <span class="small muted" id="fr-to-n"></span><div class="fr-to-tools" id="fr-to-tools" hidden></div><div id="fr-to-list" class="jp-chips" hidden></div></div>
    </div><div class="row"><button class="btn primary" type="submit">추가</button></div>
    </form>`],
  notice: ["공지 올리기", `<form class="f" id="noticeForm" data-close="1">
      <label class="fl">제목<input id="nt-title" required maxlength="80"></label>
      <label class="fl">내용<textarea id="nt-body" rows="5" maxlength="2000"></textarea></label>
      <div class="checks"><label class="check"><input type="checkbox" id="nt-pin"> 위에 고정</label><label class="check"><input type="checkbox" id="nt-push" checked> 휴대폰 알림 보내기</label></div>
      <div class="row"><button class="btn primary" type="submit">올리기</button></div>
      </form>`],
  ptday: ["정규 훈련 변경", `<form class="f" id="ptDayForm" data-close="1"><div class="fields">
      <label class="fl">날짜<input type="date" id="ptd-date" required></label>
      <div class="vote-pick chg-kind" role="radiogroup"><label><input type="radio" name="chg-kind" value="time" checked><span class="go">시간 변경</span></label><label><input type="radio" name="chg-kind" value="off"><span class="no">훈련 없음</span></label></div>
      <div class="pair" id="chgTimes"><label class="fl">시작<input type="time" id="ptd-s" required></label><label class="fl">끝<input type="time" id="ptd-e"></label></div>
      <label class="fl">메모<input id="ptd-note" maxlength="60" placeholder="예: 체육관 사정"></label>
    </div><div class="row"><button class="btn primary" type="submit">저장</button></div></form>`],
  open: ["자율 훈련", `<form class="f" id="openForm" data-close="1"><div class="fields">
      <label class="fl">날짜<input type="date" id="op-date" required></label>
      <div class="pair"><label class="fl">시작<input type="time" id="op-s" value="${OPEN_TIME.start}"></label><label class="fl">끝<input type="time" id="op-e" value="${OPEN_TIME.end}"></label></div>
      <label class="fl">장소<input id="op-place" maxlength="60" value="${TRAIN_PLACE}"></label>
      <label class="fl wide">메모<input id="op-note" maxlength="100"></label>
      ${DUE_FIELD}
    </div><div class="row"><button class="btn primary" type="submit">추가</button></div></form>`],
};
// 자율 훈련 수정: 추가 창을 열고 값 채우기. 방학 합동은 두 팀 같이라 시간만(joint_set)
function openEditOpen(id) {
  const o = openById(id); if (!o || !can("attend")) return;
  openForm("open");
  const f = document.getElementById("openForm"), set = (i, v) => { document.getElementById(i).value = v || ""; };
  set("op-date", o.date); set("op-s", o.start); set("op-e", o.end); set("op-place", o.place); set("op-note", o.note);
  f.dataset.s = o.start; f.dataset.e = o.end;
  if (o.joint) { f.dataset.joint = o.date; for (const i of ["op-date", "op-place", "op-note"]) { const x = document.getElementById(i); x.required = false; x.closest("label").hidden = true; } }
  else f.dataset.id = o.id;
  f.dataset.created = o.created; f.dataset.due = o.due || "";
  { const du = document.getElementById("vt-due-d"); du.max = o.date; if (o.due) { du.dataset.touched = "1"; dueSetV(dtLocal(new Date(o.due))); } else dueAuto(); }
  document.querySelector("#sheet h3").textContent = "자율 훈련 수정"; f.querySelector('button[type="submit"]').textContent = "저장";
  addDelZone(`data-act="delopen" data-id="${esc(o.id)}"`, "자율 훈련 삭제");
}
// 수정: 추가 창을 열고 값 채우기
function openEditForm(k, id) {
  const ev0 = k === "event" ? (state.events || []).find(x => x.id === id) : null;
  openForm(ev0 && (ev0.kind === "major" || ev0.kind === "minor") ? "tour" : k);
  const el = document.getElementById("sheet"), f = el.querySelector("form"), set = (i, v) => { const x = document.getElementById(i); if (x && v != null) x.value = v; };
  if (k === "event") { const e = (state.events || []).find(x => x.id === id); if (!e) return; set("ev-name", e.name); set("ev-kind", e.kind); set("ev-fmt", e.format || "6"); set("ev-region", e.region || (e.trip === "day" ? "서울" : "") || "서울"); set("ev-start", e.start); set("ev-end", e.full ? e.full.end : e.end); set("ev-info", e.info || e.note || ""); set("ev-t1", e.t1); set("ev-t2", e.t2); set("ev-must", String(e.must ?? 2)); { const md0 = e.mdays || semTeamDays(e.start); document.querySelectorAll("#ev-mdays input").forEach(x => { x.checked = md0.includes(Number(x.value)); }); } if (document.getElementById("fr-to-list")) frToInit(e.to, e.id, "event"); { const ds = e.full ? e.full.dates : e.dates; if (ds && document.getElementById("ev-pick")) { document.getElementById("ev-pick").checked = true; evDaysSync(ds); } } }
  else { let fr = null; for (const [d, fs] of Object.entries(state.friendlies)) { const x = fs.find(y => y.id === id); if (x) fr = { ...x, date: d }; } if (!fr) return;
    set("fr-date", fr.date); set("fr-opp", fr.opponent); set("fr-fmt", fr.format === "9" ? "9" : "6"); set("fr-start", fr.start); set("fr-end", fr.end); set("fr-place", fr.place); set("fr-info", fr.info || fr.note); frToInit(fr.to, fr.id); }
  { const x = k === "event" ? (state.events || []).find(y => y.id === id) : frById(id), du = document.getElementById("vt-due-d"); if (du) { du.dataset.touched = "1"; dueSetV(x && x.due ? dtLocal(new Date(x.due)) : ""); } dueSync(); }
  if (k === "event" && f.dataset.tour) { const tm = f.querySelector(".ev-times"); if (tm) tm.hidden = false; evFilesBox(id); }
  f.dataset.id = id; el.querySelector("h3").textContent = k === "event" ? (f.dataset.tour ? "대회 수정" : "일정 수정") : "교류전 수정"; f.querySelector('button[type="submit"]').textContent = "저장";
  addDelZone(`data-act="del${k}" data-id="${esc(id)}"`, k === "event" ? (f.dataset.tour ? "대회 삭제" : "일정 삭제") : "교류전 삭제");
}
// 일정 창 '경기 있는 날만 고르기': 시작~끝 날마다 칩(처음엔 시작 날과 같은 요일만 켬, 예: 2주간 일요일만)
// 배구구 다가오는 대회 목록에서 골라 이름 · 날짜 · 지역 · 방식 채움 (서버 함수 bg-event)
let bgLoading = null;
function bgFetch() {
  if (state.bgList && Date.now() - (state.bgAt || 0) < 10 * 60000) return Promise.resolve(state.bgList);
  if (!bgLoading) bgLoading = sb.functions.invoke("bg-event", { body: { list: true } }).then(({ data, error }) => {
    if (error || !data || data.error) throw new Error((data && data.error) || "불러오기 실패");
    state.bgList = data.list || []; state.bgAt = Date.now(); return state.bgList;
  }).finally(() => { bgLoading = null; });
  return bgLoading;
}
async function bgList(b) {
  const ul = document.getElementById("bg-list"); if (!ul) return;
  if (!ul.hidden) { ul.hidden = true; return; }
  if (!ul.dataset.ok) {
    if (!state.bgList) { b.disabled = true; ul.innerHTML = `<li class="small muted">불러오는 중…</li>`; ul.hidden = false; }
    try { await bgFetch(); } catch (e) { ul.hidden = true; b.disabled = false; return toast(failMsg(e)); }
    b.disabled = false;
    ul.innerHTML = state.bgList.length ? state.bgList.map((x, i) => `<li><button type="button" data-act="bgpick" data-i="${i}"><span class="num">${esc(md(parseD(x.start)))}${x.end && x.end !== x.start ? "–" + esc(md(parseD(x.end))) : ""}</span><b>${esc(x.name)}</b><small>${esc([x.region, x.format ? x.format + "인제" : ""].filter(Boolean).join(" · "))}</small></button></li>`).join("") : `<li class="small muted">다가오는 대회 없음</li>`;
    ul.dataset.ok = "1";
  }
  ul.hidden = false;
}
// 대진표(사진 · PDF): 대회 수정 창에서 올림, 대회 목록에서 열기 (비공개 버킷 event-files)
function evFilesBox(id) {
  const box = document.getElementById("ev-files"), e = (state.events || []).find(x => x.id === id); if (!box || !e) return;
  const fs = e.files || [];
  box.hidden = false;
  box.innerHTML = `<span>대진표</span><div class="ev-file-list">${fs.map((x, i) => `<span class="ev-file"><button type="button" class="btn link small" data-act="evfile" data-p="${esc(x.path)}">${esc(evFileLab(fs, i))}</button><button type="button" class="btn link small danger" data-act="evfiledel" data-id="${esc(id)}" data-i="${i}" aria-label="빼기">✕</button></span>`).join("")}<label class="btn small">파일 · 사진 올리기<input type="file" hidden accept="image/*,application/pdf" data-ev-up="${esc(id)}"></label></div>`;
}
const evFileLab = (fs, i) => (fs.length > 1 ? `대진표 ${i + 1}` : "대진표") + (/pdf$/i.test(fs[i].type || fs[i].path) ? " (PDF)" : "");
async function evFileOpen(path) {
  const w = window.open("", "_blank");
  try { const r = await sb.storage.from("event-files").createSignedUrl(path, 3600); if (r.error || !r.data) throw r.error || new Error("열기 실패"); if (w) w.location.href = r.data.signedUrl; else location.href = r.data.signedUrl; }
  catch (e) { if (w) w.close(); toast(failMsg(e)); }
}
async function evFilesSave(id, files) {
  ok(await sb.from("events").update({ files }).eq("id", id));
  const e = (state.events || []).find(x => x.id === id); if (e) e.files = files;
  evFilesBox(id);
}
document.addEventListener("change", async ev => {
  const el = ev.target; if (!el || !el.dataset || !el.dataset.evUp || !el.files || !el.files[0]) return;
  const id = el.dataset.evUp, fl = el.files[0], e = (state.events || []).find(x => x.id === id); if (!e) return;
  try {
    toast("올리는 중…");
    const pdf = fl.type === "application/pdf", big = !pdf && (fl.size > 8e6 || !/^image\/(jpeg|png|webp)$/.test(fl.type));
    const blob = big ? await shrinkImage(fl) : fl, ext = pdf ? "pdf" : big ? "jpg" : (fl.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
    const type = pdf ? "application/pdf" : big ? "image/jpeg" : fl.type;
    const path = `${TEAM.id}/${id}/${Date.now()}.${ext}`;
    const up = await sb.storage.from("event-files").upload(path, blob, { contentType: type }); if (up.error) throw up.error;
    await evFilesSave(id, [...(e.files || []), { path, type }]);
    toast("대진표 올림");
  } catch (err) { toast(failMsg(err)); }
});
function bgFill(data) {
  if (!data) return;
  const set = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
  set("ev-name", String(data.name || "").slice(0, 40)); set("ev-start", data.start); set("ev-end", data.end || data.start); set("ev-fmt", data.format);
  if (EV_REGIONS.includes(data.region)) set("ev-region", data.region);
  const k = document.getElementById("ev-kind"); if (k && !["major", "minor"].includes(k.value)) k.value = "minor";
  const pk = document.getElementById("ev-pick"); if (pk) { pk.checked = Array.isArray(data.dates) && data.dates.length > 0; evDaysSync(pk.checked ? data.dates : null); }
  const ul = document.getElementById("bg-list"); if (ul) ul.hidden = true;
  state.dirty = true;
}
function evDaysSync(pick) {
  const box = document.getElementById("ev-days"), on = document.getElementById("ev-pick"); if (!box || !on) return;
  const s = document.getElementById("ev-start").value, e = document.getElementById("ev-end").value || s;
  box.hidden = !on.checked; if (!on.checked) return;
  if (!s || e < s || dDiff(e, s) > 62) { box.innerHTML = `<span class="small muted">${s ? "시작 · 끝을 63일 안으로" : "시작 · 끝을 먼저 넣어 주세요"}</span>`; return; }
  const old = pick ? new Set(pick) : new Set([...box.querySelectorAll("input:checked")].map(x => x.value)), dow = parseD(s).getDay(), out = [];
  for (let d = s; d <= e; d = dAdd(d, 1)) out.push(d);
  const sel = old.size && out.some(d => old.has(d)) ? old : new Set(out.filter(d => parseD(d).getDay() === dow));
  box.innerHTML = out.map(d => `<label class="chip-check"><input type="checkbox" value="${d}" ${sel.has(d) ? "checked" : ""}><span>${md(parseD(d))} ${DOW_KO[parseD(d).getDay()]}</span></label>`).join("");
}
document.addEventListener("change", e => { const x = e.target; if (x && ["ev-pick", "ev-start", "ev-end"].includes(x.id)) evDaysSync(); });
// 교류전 투표 대상: 전체 / 지정 (주전·필요한 사람만). 지정이면 그 사람들만 투표하고, 나머지는 그날 교류전이 일정에 없음
function frToInit(sel, fid, kind = "friendly") {
  const box = document.getElementById("fr-to-list"); if (!box) return;
  const ps = sortedPlayers().filter(p => !p.military), on = new Set(sel || []);
  box.innerHTML = ps.map(p => `<label class="chip-check"><input type="checkbox" value="${esc(p.id)}" ${on.has(p.id) ? "checked" : ""}><span>${pNo(p)}${esc(p.name)}</span></label>`).join("");
  const en = fid ? entryOf(kind, fid) : new Set(), st = fid ? startersOf(kind, fid) : new Set();
  document.getElementById("fr-to-tools").innerHTML = [st.size ? `<button type="button" class="btn small" data-act="frtopick" data-ids="${esc([...st].join(","))}">주전 ${st.size}명</button>` : "", en.size ? `<button type="button" class="btn small" data-act="frtopick" data-ids="${esc([...en].join(","))}">엔트리 ${en.size}명</button>` : "", `<button type="button" class="btn link small" data-act="frtopick" data-ids="">모두 빼기</button>`].join("");
  const r = document.querySelector(`input[name="fr-to"][value="${sel ? "pick" : "all"}"]`); if (r) r.checked = true;
  frToSync();
}
function frToSync() {
  const box = document.getElementById("fr-to-list"), n = document.getElementById("fr-to-n"); if (!box || !n) return;
  const pick = (document.querySelector('input[name="fr-to"]:checked') || {}).value === "pick", c = box.querySelectorAll("input:checked").length;
  box.hidden = !pick; document.getElementById("fr-to-tools").hidden = !pick;
  n.textContent = pick ? `${c}명 지정` : "부원 모두 (군 복무 빼고)";
}
document.addEventListener("change", e => { const x = e.target; if (x && (x.name === "fr-to" || (x.closest && x.closest("#fr-to-list")))) frToSync(); });
const frById = id => { for (const fs of Object.values(state.friendlies || {})) { const f = fs.find(x => x.id === id); if (f) return f; } return null; };
const frIn = (f, pid) => !f || !f.to || f.to.includes(pid);
// 투표 대상 지정(교류전 · 대회): 대상 아닌 사람은 투표 · 출석률에서 빠짐
const vTgt = (kind, id) => kind === "friendly" ? frById(id) : kind === "event" ? evById(id) : null;
// 투표할 사람: 교류전은 지정했으면 그 사람만
const votersOf = (kind, id) => { const ps = sortedPlayers().filter(p => !p.military), f = vTgt(kind, id); return f && f.to ? ps.filter(p => f.to.includes(p.id)) : ps; };
function openForm(k) {
  const [title, html] = FORMS[k] || []; if (!title) return;
  const el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${title}</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>${html}`;
  el.hidden = false; document.body.classList.add("noscroll");
  if (k === "friendly" || k === "tour") frToInit(null, null);
  if (k === "tour") bgFetch().catch(() => {});
  const first = el.querySelector("input"); if (first && matchMedia("(min-width: 760px)").matches) first.focus();
}

/* ---------- 훈련·교류전 참석 (불참은 본인·관리자만) ---------- */
function teamDays(from, n) { const out = []; for (let k = 0; k < n; k++) { const d = dAdd(from, k), i = infoOn(d); if (isTeamDay(i)) out.push({ date: d, i }); } return out; }
// 정규 훈련·교류전 + 자율 훈련, 날짜순
const opensOn = d => state.opens[d] || [];
/* 다른 팀 정규 훈련 합류 (남자부 ↔ 여자부): 날짜마다 몇 시부터 몇 시까지 함께할지 남김
 * - 그 팀 일정은 guest_cal 로 날짜만 받아서 우리와 같은 규칙(seasonDay)으로 계산: 정규 훈련 날 − 훈련 없음 − 교류전·OB전·대회·교내 대회
 * - 우리 팀 일정(교류전·대회·교내 대회·OB전·정규 훈련)이 있는 날은 우리 일정이 먼저라 안 보임
 * - 누가 오는지는 그 팀의 관리자·주장·부주장·훈련 담당만 봄 (guest_list) */
function buildGuest(raw) {
  const c = raw.guest_cal, t = c && c.team;
  state.guest = t ? { team: t, events: (c.events || []).map(e => ({ id: e.id, name: e.name, kind: e.kind, start: e.start, end: e.end, dates: e.dates || null, trip: e.trip || "", cut: e.cut || null })).map(evCut), off: new Set(c.off || []), fr: new Set(c.fr || []),
    times: Object.fromEntries((c.times || []).map(x => [x.key, { start: x.start, end: x.end || "" }])) } : null;
  const hm = v => v ? String(v).slice(0, 5) : "";
  state.guestMine = new Map((raw.guest_votes || []).map(r => [r.date, { start: hm(r.start_time), end: hm(r.end_time) }]));
  const gl = {};
  for (const r of raw.guest_list || []) (gl[r.date] = gl[r.date] || []).push({ name: r.name, pos: r.pos, start: hm(r.start_time), end: hm(r.end_time) });
  state.guestList = gl;
}
const guestEvents = g => { const base = g.events; return [...base, ...termEvents().filter(x => !base.some(e => e.kind === x.kind && e.start === x.start))]; };
function guestOn(date) {
  const g = state.guest; if (!g || vacOn(date)) return null; // 방학은 남녀부 합동 자율 훈련
  const sw = TEAM.swap; let i;
  TEAM.swap = !!g.team.swap_days;
  try { i = seasonDay(date, guestEvents(g)); } finally { TEAM.swap = sw; }
  if (i.slot !== "team" || (holidayOn(date) && !g.times[date]) || g.off.has(date) || g.fr.has(date) || cupOn(date) || normEvents(g.events).some(e => e.kind === "ob" && evOn(e, date))) return null;
  const mine = infoOn(date);
  if (isTeamDay(mine) || mine.cup || ["match", "tryout"].includes(mine.slot)) return null;
  const tt = g.times[date] || TEAM_TIME;
  return { team: g.team.id, label: g.team.label, start: tt.start, end: tt.end, time: timeTxt(tt) };
}
const guestTime = x => x && x.start ? `${x.start}${x.end ? "–" + x.end : "~"}` : "";
// 합류 창: 그 팀 훈련 시간 안에서 몇 시부터 몇 시까지
function openGuest(date) {
  const g = guestOn(date); if (!g) return;
  const mine = state.guestMine.get(date), el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${esc(g.label)} 훈련 참가</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <p class="small muted">${longDate(parseD(date))} · ${esc(g.label)} 정규 훈련 ${esc(g.time)}</p>
    <form class="f" id="guestForm" data-d="${date}" data-team="${esc(g.team)}" data-close="1"><div class="fields">
      <div class="pair"><label class="fl">부터<input type="time" id="gs-s" required value="${esc((mine && mine.start) || g.start)}"></label><label class="fl">까지<input type="time" id="gs-e" value="${esc(mine ? mine.end : g.end)}"></label></div>
    </div>
    <div class="row"><button class="btn primary" type="submit">${mine ? "저장" : "참가"}</button></div></form>`;
  if (mine) addDelZone(`data-act="guestdel" data-d="${date}" data-team="${esc(g.team)}"`, "참가 취소");
  el.hidden = false; document.body.classList.add("noscroll");
}
const guestLabel = g => `${g.label} 정규 훈련 · ${g.time}`;
function upcoming(from, n) {
  const out = teamDays(from, n), me = playerOf(state.myPid);
  for (let k = 0; k < n; k++) {
    const d = dAdd(from, k);
    for (const o of opensOn(d)) out.push({ date: d, open: o });
    const g = me && guestOn(d); if (g) out.push({ date: d, guest: g });
  }
  const rank = x => x.open ? 1 : x.guest ? 2 : 0;
  return out.sort((a, b) => a.date.localeCompare(b.date) || rank(a) - rank(b));
}
const fmtKo = f => f.format === "9" ? "9인제" : "6인제";
const frTime = f => f.start ? `${f.start}${f.end ? "–" + f.end : ""}` : "";
const tdLabel = i => i.slot === "friendly" ? [frName(i.friendly.opponent), frTime(i.friendly)].filter(Boolean).join(" · ") : `정규 훈련 · ${i.teamTime || "18:00–22:00"} · ${TRAIN_PLACE}`;
// 방학 합동 자율 훈련: 다른 팀 투표(이름 · 시각만)
const jointOther = o => o && o.joint ? (state.jointOther || {})[o.date] || [] : [];
const openGo = o => Object.values(o.votes).filter(Boolean).length + jointOther(o).filter(x => x.going).length;
const openLabel = o => ["자율 훈련", o.joint ? "남녀 합동" : "", o.start ? `${o.start}${o.end ? "–" + o.end : ""}` : "", o.place].filter(Boolean).join(" · ");
// 2주 안 전체 일정: 훈련·자율·교류전·OB전 + 대회·트라이아웃 + 교내 대회 (날짜순)
function upcomingAll(from, n, me, raw) {
  const to = dAdd(from, n - 1), out = upcoming(from, n).map(x => ({ d: x.date, o: 1, html: attendLi(x, me) }));
  const row = (d, k, label, sub, side, more) => `<li><div class="at-when"><b>${longDate(parseD(d))}</b><span class="small"><i class="dot k-${k}"></i>${esc(label)}${sub ? ` <span class="muted">${esc(sub)}</span>` : ""}</span>${more || ""}</div><div class="at-side">${side || ""}</div></li>`;
  for (const e of normEvents(events())) if (e.id && ["major", "minor", "tryout"].includes(e.kind) && e.end >= from && e.start <= to) {
    const d = e.dates ? evNext(e, from) : e.start >= from ? e.start : from, v = me && evVotesOf("event", e.id)[me.id], vote = e.kind !== "tryout" && me && !me.military && frIn(e, me.id);
    out.push({ d, o: 0, html: row(d, e.kind === "tryout" ? "try" : "match", e.name, [evWhen(e, () => ""), evTime(e), e.region].filter(Boolean).join(" · "), (e.kind !== "tryout" && seeVotes("event", e.id) ? vtChips("event", e.id) : "") + (vote ? voteBtn("event", e.id, vCur(v)) : "")) });
  }
  for (const e of normEvents(events())) if (e.id && e.kind === "party" && e.end >= from && e.start <= to) {
    const d = e.start >= from ? e.start : from, v = me && evVotesOf("event", e.id)[me.id], vote = me && !me.military && frIn(e, me.id);
    out.push({ d, o: 0, html: row(d, "party", e.name, [evWhen(e, () => ""), evTime(e)].filter(Boolean).join(" · "), vtChips("event", e.id) + (vote ? voteBtn("event", e.id, vCur(v)) : "")) });
  }
  for (const c of state.cups || []) for (const d of cupDays(c)) if (d >= from && d <= to) {
    const ms = c.matches.filter(m => m.date === d), r = myRefs(c).find(x => x.m.date === d);
    out.push({ d, o: 0, html: row(d, "cup", c.name, ms.length ? `${ms.length}경기` : "", `${r ? `<span class="chip warn">내 ${r.role}</span>` : ""}${me ? availBtns(c, d) : ""}<button class="btn link small" type="button" data-act="view" data-v="campus">›</button>`) });
  }
  out.sort((a, b) => a.d.localeCompare(b.d) || a.o - b.o);
  return raw ? out : out.map(x => x.html).join("");
}
// 일정 목록(아젠다): 날짜는 왼쪽 열에 한 번(스크롤해도 붙어 있음), 그날 일정은 오른쪽에 차례로
function agendaHtml(rows) {
  const t = iso(today()), days = [];
  for (const r of rows) { const g = days.at(-1); if (g && g.d === r.d) g.l.push(r.html); else days.push({ d: r.d, l: [r.html] }); }
  return `<ul class="agenda">${days.map(({ d, l }) => { const x = parseD(d); return `<li class="ag-day${d === t ? " today" : ""}"><div class="ag-d" aria-label="${longDate(x)}"><b>${x.getDate()}</b><span>${d === t ? "오늘" : DOW_KO[x.getDay()]}</span></div><ul class="attend">${l.join("")}</ul></li>`; }).join("")}</ul>`;
}
const whyTxt = x => can("attend") && x && x.reason ? `${ABS_REASONS[x.reason] || ""}${x.note ? " · " + x.note : ""}` : "";
function attendRows(list, me) { return `<ul class="attend">${list.map(x => attendLi(x, me)).join("")}</ul>`; }
function attendLi({ date, i, open, guest }, me) {
  const t = iso(today());
  return (() => {
    if (guest) {
      const on = state.guestMine.get(date);
      return `<li class="guest"><div class="at-when"><b>${longDate(parseD(date))}</b><span class="small muted"><i class="dot k-guest"></i>${esc(guestLabel(guest))}</span></div>
        <div class="at-side">${on ? `<span class="chip ok">참가 ${esc(guestTime(on))}</span>` : ""}${me && date >= t ? `<button type="button" class="btn small vote-btn ${on ? "" : "primary"}" data-act="guestgo" data-d="${date}">${on ? "수정" : "참가"}</button>` : ""}</div></li>`;
    }
    const when = `<div class="at-when"><b>${longDate(parseD(date))}</b><span class="small muted">${esc(open ? openLabel(open) : tdLabel(i))}</span>${(() => { const l = (state.practice[date] || (open && jointPlan(date)) ? `<button type="button" class="btn link small pr-link" data-act="prgo" data-d="${date}">훈련 계획</button>` : "") + (open ? cmtBtn("open", open.id, date) : i && i.slot === "team" && !i.teamOff ? cmtBtn("train", date, date) : i && i.slot === "friendly" && !i.ob && i.friendly && i.friendly.id ? cmtBtn("friendly", i.friendly.id, date) : ""); return l ? `<span class="at-links">${l}</span>` : ""; })()}</div>`;
    if (open) {
      const going = sortedPlayers().filter(p => open.votes[p.id] === true), mine = me ? open.votes[me.id] : undefined;
      const btns = me && date >= t ? voteBtn("open", open.id, oCur(open, me.id)) : "";
      const og = jointOther(open).filter(x => x.going), names = [...going.map(p => esc(p.name) + ((open.part || {})[p.id] ? ` ${esc(partTxt(open.part[p.id]))}` : "")), ...og.map(x => `${esc(x.name)} <span class="muted">${x.team === "women" ? "여" : "남"}</span>${x.mode ? ` ${esc(partTxt(x))}` : ""}`)], n = going.length + og.length;
      return `<li class="open">${when}<div class="at-side"><button type="button" class="chip ok chip-btn" data-act="attwho" data-d="${date}" data-id="${esc(open.id)}">참석 ${n}</button>${btns}</div></li>`; // 명단은 '참석 N'을 누르면(attwho)
    }
    // 교류전은 참가 투표 (정규 훈련은 기본 참석 · 불참만)
    if (i.ob) return `<li>${when}<div class="at-side"><span class="chip ok">전원 참</span></div><p class="at-names small muted">못 오면 개별 연락</p></li>`;
    if (i.slot === "friendly" && i.friendly && i.friendly.id) {
      const fid = i.friendly.id, vs = evVotesOf("friendly", fid), ps = votersOf("friendly", fid), mineIn = me && frIn(i.friendly, me.id);
      const yes = ps.filter(p => vs[p.id] && vs[p.id].going), no = ps.filter(p => vs[p.id] && !vs[p.id].going), mine = me ? vs[me.id] : null;
      return `<li>${when}<div class="at-side">${!seeVotes() && i.friendly.to ? `<span class="chip">지정 ${i.friendly.to.length}명</span>` : ""}${vtChips("friendly", fid)}${mineIn && date >= t ? voteBtn("friendly", fid, vCur(mine)) : me && !mineIn ? `<span class="small muted">대상 아님</span>` : ""}</div></li>`; // 명단은 '참석 N'을 누르면(투표 창)
    }
    const abs = sortedPlayers().map(p => [p, absOf(p.id, date)]).filter(([, a]) => a), n = sortedPlayers().filter(p => !p.military && tvGo(p, date)).length, nn = tvNone(sortedPlayers().filter(p => !p.military), date);
    const cnt = `<button type="button" class="chip ok chip-btn" data-act="attwho" data-d="${date}">참석 ${n}</button>${abs.length ? `<button type="button" class="chip warn chip-btn" data-act="attwho" data-d="${date}">불참 ${abs.length}</button>` : ""}${nn ? `<button type="button" class="chip chip-btn" data-act="attwho" data-d="${date}">미응답 ${nn}</button>` : ""}`;
    if (can("attend")) {
      return `<li>${when}<div class="at-side">${cnt}</div></li>`; // 불참 · 늦참 · 조퇴 · 다른 팀 명단은 '참석 N'을 누르면(attwho)
    }
    const a = me && absOf(me.id, date), pp = me && partOf(me.id, date);
    return `<li>${when}<div class="at-side">${cnt}${me && (a || pp || date >= t) ? absBtn(date, a, pp) : ""}</div></li>`; // 이름은 칩을 눌러야(attwho)
  })();
}
/* ---------- 공지 ---------- */
const sortedNotices = () => [...state.notices].sort((a, b) => (b.pinned - a.pinned) || String(b.created).localeCompare(String(a.created)));
const SEEN_KEY = () => "snuvt-notice-seen-" + uid();
// 공지는 홈 맨 위: 고정 + 최근 2주, 나머지는 '지난 공지'로 접어 둠. 관리자는 여기서 올리고 고정·삭제
// 투표 공지(대회 · 교류전 · 팀 행사 글, n.vr)는 공지 카드에 안 띄움 → 투표 카드 그 줄에 글 첫 줄, 전문 · 댓글은 투표 창 (2026-12-17 한 일정 = 홈 한 곳)
// 홈 투표: 공지 다음 따로 한 카드 — 안 한 투표 먼저, 응답한 투표도 접지 않고 그대로(내 답 보이고 바로 바꿈)
function homeVotesHtml(votes) {
  const vt = votes ? votes.todo : [], vd = votes ? votes.done : [];
  if (!vt.length && !vd.length) return "";
  const vli = r => `<li class="mv-row${r.todo ? " mv-todo" : ""}">${r.html}</li>`;
  return `<section class="panel notices home-votes"><div class="row between"><h3>투표</h3>${vt.length ? `<span class="chip warn">미응답 ${vt.length}</span>` : ""}</div>
    <article class="notice nt-vote"><ul class="mv-list">${[...vt, ...vd].map(vli).join("")}</ul></article></section>`;
}
// 투표 마감 임박(2026-12-17): 마감 24시간 안 · 아직 투표 안 한 교류전 · 대회 · 팀 행사 → 나한테만 공지 카드, 투표하면 사라짐 (휴대폰 알림은 서버 vote_remind)
function remindHtml() {
  const me = playerOf(state.myPid); if (!me || me.military) return "";
  const l = voteItems().filter(x => { const d = evDue(x.kind, x.id); return d && !evDueLate(x.kind, x.id) && d.getTime() - Date.now() <= 864e5 && frIn(vTgt(x.kind, x.id), me.id) && !evVotesOf(x.kind, x.id)[me.id]; });
  return l.length ? `<section class="panel notices nt-remind"><div class="row between"><h3>투표 마감 임박</h3></div><div class="nt-list">${l.map(x => `<article class="notice pinned"><button type="button" class="mv-open" data-act="voteopen" data-type="${x.kind}" data-id="${esc(x.id)}"><b>${esc(x.name)}</b> <span class="small muted">${esc(x.when)}</span><span class="mv-info rm-due">${esc(dueFmt(evDue(x.kind, x.id)))}</span></button></article>`).join("")}</div></section>` : "";
}
function noticesHtml() {
  const list = sortedNotices().filter(n => !n.vr), t = Date.now(), seen = lsGet(SEEN_KEY()) || "";
  const recent = list.filter(n => n.pinned || t - new Date(n.created).getTime() < 14 * 864e5), old = list.filter(n => !recent.includes(n));
  if (list.length) setTimeout(() => lsSet(SEEN_KEY(), list.map(n => String(n.created)).sort().at(-1)), 0);
  if (!list.length && !can("notice")) return "";
  const isNew = n => !n.pinned && String(n.created) > seen;
  const card = n => `<article class="notice ${n.pinned ? "pinned" : ""} ${isNew(n) ? "new" : ""}">
      <div class="nt-head"><b>${n.pinned ? `${PIN_SVG}` : isNew(n) ? `<i class="nt-dot" aria-label="새 공지"></i>` : ""}${esc(n.title)}</b><span class="nt-meta"><span class="small muted">${md(new Date(n.created))}</span>${can("notice") ? `<button class="nt-more" type="button" data-act="ntmore" data-id="${esc(n.id)}" aria-label="공지 관리">${MORE_SVG}</button>` : ""}</span></div>
      ${n.body ? `<p class="nbody" data-act="ntbody">${esc(n.body)}</p>` : ""}
    </article>`;
  return `<section class="panel notices"><div class="row between"><h3>공지</h3>${can("notice") ? `<button class="btn add" type="button" data-act="addform" data-f="notice">+ 공지</button>` : ""}</div>
    ${recent.length ? `<div class="nt-list">${recent.map(card).join("")}</div>` : `<p class="small muted">${list.length ? "최근 공지 없음" : "공지 없음"}</p>`}
    ${old.length ? `<details data-keep="old-notices" ${keepOpen("old-notices", false)}><summary class="small muted">지난 공지 ${old.length}</summary><div class="nt-list">${old.map(card).join("")}</div></details>` : ""}
  </section>`;
}
/* ---------- 전력분석: 경기 영상을 보면서 플레이를 입력 → 선수별·상대 서브 분석 ----------
 * 등급(DataVolley 방식): # 최고(득점·완벽) · + 좋음 · ! 보통 · - 나쁨 · / 막힘 · = 범실(실패) */
const ZONES = [4, 3, 2, 5, 6, 1]; // 코트 위에서 본 배치 (네트 쪽 4·3·2, 뒤 5·6·1)
const sc = () => state.scout || (state.scout = { loaded: false, matches: [], events: {}, points: {}, all: false, sel: { set: 1, side: "us", pid: null, opp: "", skill: "serve", kind: null, len: null, zone: null, src: null, rot: 1, serve: "us" }, tab: "court", ltab: "match", fset: 0, flt: { side: "", pid: "", skill: "", grade: "" }, metric: "atk", sy: 0, oppSel: "" });
const scMatch = () => sc().matches.find(m => m.id === state.scoutId) || null;
// 경기 종류: 대회(match) · 교류전(friendly). 경기 목록 · 시즌 · 팀별 · 엑셀(전체)은 고른 종류만 — 교류전 스탯이 시즌 · 팀별에 섞이지 않게
const SC_KIND = [["match", "대회"], ["friendly", "교류전"]];
const scKindOf = m => m && m.kind === "friendly" ? "friendly" : "match";
const scMk = () => sc().mk === "friendly" ? "friendly" : "match"; // '비교'(cmp)는 시즌 탭에서만, 다른 탭은 대회로
const scMs = () => sc().matches.filter(m => scKindOf(m) === scMk());
async function scoutLoad() {
  const S = sc();
  try { const r = await sb.from("scout_matches").select("*").order("date", { ascending: false }); if (!r.error) S.matches = r.data || []; } catch (e) { /* 연결 없음 */ }
  S.loaded = true; if (state.view === "scout") render();
}
// 1000줄씩 끊어서 전부 가져오기 (PostgREST 기본 한도)
async function scPaged(table, q) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const r = await q(sb.from(table).select("*")).order("created_at").range(from, from + 999);
    if (r.error) throw r.error;
    out.push(...(r.data || [])); if ((r.data || []).length < 1000) return out;
  }
}
async function scoutEvents(mid) {
  const S = sc();
  try {
    const [ev, pt] = await Promise.all([scPaged("scout_events", q => q.eq("match_id", mid)), scPaged("scout_points", q => q.eq("match_id", mid))]);
    [S.events[mid], S.points[mid]] = ctQApply(mid, ev, pt);
  } catch (e) { S.events[mid] = S.events[mid] || []; S.points[mid] = S.points[mid] || []; }
  await scAuthors(mid);
  if (state.view === "scout" && state.scoutId === mid) render();
}
// 기록 로그에 누가 기록했는지: 이 경기 기록자 → 이름 (서버 scout_authors, 같은 팀만).
// 시즌 · 리포트에서 모든 경기를 한 번에 받으면 scoutEvents를 안 거치므로 ctBy가 모르는 기록자를 보면 여기로 다시 받음
async function scAuthors(mid, redraw) {
  const S = sc(); S.authorsBusy = S.authorsBusy || {}; if (S.authorsBusy[mid]) return; S.authorsBusy[mid] = true;
  let ch = false;
  try { const r = await sb.rpc("scout_authors", { mid }); if (!r.error && r.data) { const m = Object.fromEntries(r.data.map(x => [x.author, x.name])); ch = JSON.stringify(m) !== JSON.stringify((S.authors || {})[mid] || null); S.authors = Object.assign(S.authors || {}, { [mid]: m }); } } catch (e) { /* 이름 없이 */ }
  S.authorsBusy[mid] = false;
  if (redraw && ch && state.view === "scout" && state.scoutId === mid && document.getElementById("sheet").hidden) { state.dirty = false; render(); }
}
async function scoutAll() {
  const S = sc(); if (S.all === "loading") return; S.all = "loading";
  try {
    const [ev, pt] = await Promise.all([scPaged("scout_events", q => q), scPaged("scout_points", q => q)]);
    for (const m of S.matches) { S.events[m.id] = []; S.points[m.id] = []; }
    for (const e of ev) (S.events[e.match_id] = S.events[e.match_id] || []).push(e);
    for (const p of pt) (S.points[p.match_id] = S.points[p.match_id] || []).push(p);
    for (const mid of Object.keys(S.events)) [S.events[mid], S.points[mid]] = ctQApply(mid, S.events[mid], S.points[mid] || []);
    S.all = true;
  } catch (e) { S.all = false; toast(failMsg(e)); return; }
  if (state.view === "scout") render();
}
const pNo = p => p.number != null ? `${p.number} ` : "";
const scMeta = x => [x.date ? shortDate(parseD(x.date)) : "", scKindOf(x) === "friendly" && !/교류전/.test(x.stage || "") ? "교류전" : "", x.stage || "", x.opponent ? (x.team ? x.team + " " : "") + "vs " + x.opponent : x.team || "", x.division === "9" ? "9인제" : ""].filter(Boolean).map(esc).join(" · ");
const scSeg = (act, list, cur) => `<div class="seg fill sc-tabs" role="tablist">${list.map(([k, l]) => `<button type="button" class="seg-tab ${cur === k ? "on solid" : ""}" role="tab" aria-selected="${cur === k}" data-act="${act}" data-k="${k}">${l}</button>`).join("")}</div>`;
const scChip = (act, v, cur, l) => `<button type="button" class="chip sc-chip ${String(v) === String(cur) ? "on" : ""}" data-act="${act}" data-v="${esc(v)}">${l}</button>`;
const scPct = (a, b) => b ? Math.round(100 * a / b) + "%" : "—";
const scCnt = (l, sk, g) => l.filter(e => e.skill === sk && (!g || g.includes(e.grade))).length;
// 전력분석 = 예전 전력분석 프로그램(VolleyballLogger)을 그대로 옮기고 화면만 정리 + 공격이 떨어진 자리
// (실시간 경기 분석 live.js 는 전력분석 화면에서 뺌. 대회·교류전 페이지의 실시간 기록에만 남음)
function viewScout() {
  const S = sc();
  // 실시간 기록(대회 · 교류전에서 만든 것)도 여기서 열어 봄 — 열면 그 경기 실시간 화면(점수 · 기록 · 분석)
  if (S.live && lv().open) { const g = lvGame(), all = lv().games["scout:all"];
    if (!g && !all) { if (all === undefined) lvLoadAll(); return loaderHtml(); } // 새로고침 뒤: 경기 목록부터
    if (g) return lvPage(cupItems().find(y => y.kind === g.ref_kind && String(y.id) === String(g.ref_id)) || { kind: g.ref_kind, id: g.ref_id, name: "전력분석" }); }
  S.live = false; S.track = "video";
  if (!S.loaded) { scoutLoad(); return loaderHtml(); }
  const m = scMatch();
  if (!m && S.rp && S.rp.open && S.ltab === "report") return `<section class="sec rp-page">${scoutReport()}</section>`;
  if (!m) return scoutList();
  const ev = S.events[m.id];
  if (!ev) scoutEvents(m.id);
  return `<section class="sec sc-page"><div class="sc-top"><button class="btn link small back" type="button" data-act="scback">목록</button>
      <span class="row nowrap">${can("analysis") ? `<button class="btn link small" type="button" data-act="scedit" data-id="${esc(m.id)}">경기 정보</button>` : ""}</span></div>
    <div class="sc-title"><b>${esc(m.title)}</b><span class="small muted">${scMeta(m)}</span></div>
    ${m.yt || m.vod ? "" : `<p class="small muted">영상 링크 없음</p>`}${scVodHtml(m)}
    ${scSeg("sctab", [["court", "코트"], ["stats", "분석"]], S.tab)}
    ${!ev ? loaderHtml(true) : S.tab === "stats" ? scoutStats(ev, S.points[m.id] || []) : ctPad(m, ev)}</section>`;
}
// 칩 옆 숫자: 시즌 탭은 시즌 표에 실제로 들어가는 우리(SNU) 경기만 — 고른 시즌 · 기록 있는 경기
const lvKindOf = g => lvIsFr(g) ? "friendly" : "match"; // 실시간 기록: 교류전 / 그 밖(대회)
function scKindN(k) {
  const S = sc(), ms = S.matches.filter(m => scKindOf(m) === k);
  if (S.ltab === "match") return ms.length + (lv().games["scout:all"] || []).filter(g => lvKindOf(g) === k).length;
  if (S.ltab === "report") return scOppTeams(k).length;
  if (S.ltab !== "season") return ms.length;
  return ms.filter(m => scSnuSide(m) && (!S.sy || (m.date && syOf(m.date) === S.sy)) && (!S.events[m.id] || ctReal(S.events[m.id]).length && ctUse(m, scSnuSide(m)))).length;
}
function scoutList() {
  const S = sc(); if (S.ltab === "live") S.ltab = "match"; if (S.ltab === "opp") S.ltab = "report";
  const canV = can("analysis"), canL = lvCan(), lvAll = lv().games["scout:all"];
  const addM = canV && canL ? `<button class="btn add" type="button" data-act="scadd">+ 경기</button>` : canV ? `<button class="btn add" type="button" data-act="scnew">+ 경기</button>` : canL ? `<button class="btn add" type="button" data-act="scnewlv">+ 경기</button>` : "";
  const chips = () => { // 팀별 기록: 0인 칩은 숨김, 고른 종류가 0이면 다른 쪽으로
    if (S.ltab === "report") { const ks = SC_KIND.filter(([k]) => scKindN(k) > 0); if (!ks.length) return "";
      if (!ks.some(([k]) => k === scMk())) { S.mk = ks[0][0]; S.oppSel = ""; }
      return `<div class="sc-row sc-kind">${ks.map(([k, l]) => scChip("scmk", k, scMk(), `${l} <span class="sc-n-in">${scKindN(k)}</span>`)).join("")}</div>`; }
    return `<div class="sc-row sc-kind">${SC_KIND.map(([k, l]) => scChip("scmk", k, S.ltab === "season" && S.mk === "cmp" ? "cmp" : scMk(), `${l} <span class="sc-n-in">${scKindN(k)}</span>`)).join("")}${S.ltab === "season" ? scChip("scmk", "cmp", S.mk, "대회 vs 교류전") : ""}</div>`; };
  const xl = S.matches.length ? `<button class="btn link small sc-xl" type="button" data-act="scxlsx" data-id="">엑셀</button>` : "";
  const tabs0 = (S.ltab === "report" || !(S.matches.length || (S.ltab === "match" && (lvAll || []).length)) ? "" : chips());
  const tabs = tabs0 ? tabs0.replace(/<\/div>$/, xl + "</div>") : ""; // 엑셀은 대회 · 교류전 칩 줄 오른쪽(혼자 한 줄 X, 2026-12-20)
  const head = `<div class="sec-head"><h2 class="vh">전력분석</h2>${tabs ? "" : xl}${S.ltab === "report" ? (canV ? `<button class="btn add" type="button" data-act="rpnew">+ 리포트</button>` : "") : S.ltab === "match" ? addM : ""}</div>`;
  let body;
  if (S.ltab === "match") body = scoutMatchList();
  else if (S.ltab === "report") body = `${scoutReports()}${S.matches.length ? `<section class="sec sc-opp-sec"><h3>팀별 기록</h3>${S.all !== true ? (scoutAll(), loaderHtml(true)) : chips() + scoutOpp()}</section>` : ""}`;
  else if (!S.matches.length) body = emptyLine("분석할 경기 없음");
  else if (S.all !== true) { scoutAll(); body = loaderHtml(true); }
  else body = S.mk === "cmp" ? scoutCompare() : scoutSeason();
  return `<section class="sec">${head}${tabs}${body}</section>`;
}
// 경기 탭(2026-12-11): 영상 분석 경기 + 실시간 기록 경기(대회 · 교류전 화면에서 만든 것 포함) 한 목록, 경기 날짜 최근 것 먼저
function scoutMatchList() {
  const gs = lv().games["scout:all"]; if (gs === undefined) lvLoadAll();
  const ref = g => cupItems().find(y => y.kind === g.ref_kind && String(y.id) === String(g.ref_id));
  const vids = scMs().map(x => ({ d: x.date || "", c: x.created_at || "", html: `<button type="button" class="panel sc-card" data-act="scopen" data-id="${esc(x.id)}"><b>${esc(x.title)} <span class="chip">영상</span></b><span class="small muted">${scMeta(x)}</span><span class="go">›</span></button>` }));
  const lives = (gs || []).filter(g => lvKindOf(g) === scMk()).map(g => { const x = ref(g), d = lvDate(g);
    return { d: d || "", c: g.created_at || "", html: `<button type="button" class="panel sc-card" data-act="sclive" data-id="${esc(g.id)}"><b>${g.label ? `${esc(g.label)} · ` : ""}${esc(lvTA(g))} vs ${esc(g.opponent || "")} <span class="chip">실시간</span></b><span class="small muted">${[d ? shortDate(parseD(d)) : "", x ? x.name : lvIsFr(g) ? "교류전" : "대회"].filter(Boolean).map(esc).join(" · ")}</span><span class="go">›</span></button>` }; });
  const l = vids.concat(lives).sort((a, b) => b.d.localeCompare(a.d) || String(b.c).localeCompare(String(a.c)));
  if (!l.length) return gs === null ? loaderHtml(true) : emptyLine(scMk() === "friendly" ? "기록한 교류전 없음" : "기록한 대회 경기 없음");
  return `<div class="sc-list">${l.map(x => x.html).join("")}</div>`;
}
// 치지직 다시보기는 앱 안에 못 띄워서(퍼가기 없음) 새 창으로 열기만 (영상 시계는 2026-11-01 뺌)
const parseVod = u => { const x = /^(?:https?:\/\/)?(?:m\.)?chzzk\.naver\.com\/video\/(\d+)/.exec(String(u || "").trim()); return x ? `https://chzzk.naver.com/video/${x[1]}` : null; };
const scVodHtml = m => m.vod ? `<div class="sc-vod"><a class="btn small" href="${esc(m.vod)}" target="_blank" rel="noopener">영상 열기 ↗</a></div>` : "";
// 기록마다 영상 시간: 앱 안 유튜브 플레이어가 있을 때만 자동
const scNow = () => { try { if (scPlayer && scPlayer.getCurrentTime) return Math.round(scPlayer.getCurrentTime() * 10) / 10; } catch (e) {} return null; };
/* ---- 분석 ---- */
function scZoneMap(l) { const c = {}; for (const e of l) if (e.zone) c[e.zone] = (c[e.zone] || 0) + 1; const mx = Math.max(1, ...Object.values(c)); return `<div class="sc-court heat">${ZONES.map(z => `<span class="sc-z" style="--a:${((c[z] || 0) / mx).toFixed(2)}">${c[z] || ""}</span>`).join("")}</div>`; }
function scServeTable(l) {
  const groups = {};
  for (const e of l.filter(e => e.skill === "serve")) { const k = `${e.kind || "종류 없음"}${e.len ? " · " + (e.len === "long" ? "길게" : "짧게") : ""}`; (groups[k] = groups[k] || []).push(e); }
  return Object.keys(groups).length ? `<div class="tw"><table><thead><tr><th>종류 · 길이</th><th>시도</th><th>에이스</th><th>범실</th><th>흔듦</th></tr></thead><tbody>${Object.entries(groups).sort((a, b) => b[1].length - a[1].length).map(([k, g]) => `<tr><td>${esc(k)}</td><td class="num">${g.length}</td><td class="num">${g.filter(e => e.grade === "#").length}</td><td class="num">${g.filter(e => e.grade === "=").length}</td><td class="num">${scPct(g.filter(e => "#+".includes(e.grade)).length, g.length)}</td></tr>`).join("")}</tbody></table></div>` : emptyLine("서브 입력 없음");
}
function scPlayerSum(l) {
  const sv = scCnt(l, "serve"), at = scCnt(l, "attack"), rc = scCnt(l, "receive"), dg = scCnt(l, "dig");
  return { sv, sa: scCnt(l, "serve", "#"), se: scCnt(l, "serve", "="), rc, rg: scCnt(l, "receive", "#+"), re: scCnt(l, "receive", "="), at, ak: scCnt(l, "attack", "#"), ae: scCnt(l, "attack", "=/"), bk: scCnt(l, "block", "#"), dg, dok: scCnt(l, "dig", "#+!") };
}
// 공격 바로 앞 우리 리시브 · 디그 등급 → 그 공격의 패스 상황 (좋은 = 2·3점 / 보통 = 1점 / 나쁜 = 오버 · 범실 / 없음 = 패스 기록 없음)
function scSetterRows(ev) {
  const rows = [], bySet = {};
  for (const e of ev) (bySet[e.set_no] = bySet[e.set_no] || []).push(e);
  for (const l of Object.values(bySet)) {
    let pass = null;
    for (const e of l) {
      if (e.side !== "us") { pass = null; continue; }
      if (e.skill === "receive" || e.skill === "dig") pass = e.grade;
      else if (e.skill === "attack") { rows.push({ q: pass == null ? "?" : "#+".includes(pass) ? "good" : pass === "!" ? "ok" : "bad", kind: e.kind || "", grade: e.grade }); pass = null; }
    }
  }
  return rows;
}
// 공격 묶음 → 시도 · 성공률 · 효율 칸
const scAtkCells = l => { const n = l.length, k = l.filter(r => r.grade === "#").length, er = l.filter(r => "=/".includes(r.grade)).length, ef = n ? Math.round(100 * (k - er) / n) : null;
  return `<td class="num">${n}</td><td class="num">${scPct(k, n)}</td><td class="num ${ef == null ? "" : ef >= 30 ? "good" : ef < 10 ? "crit" : ""}">${scEff(k - er, n)}</td>`; };
function scAtkTypeTable(ev) {
  const rows = scSetterRows(ev); if (!rows.length) return emptyLine("공격 기록 없음");
  const kinds = [...CT_ATYPE.map(x => x[0]).filter(k => rows.some(r => r.kind === k)), ...(rows.some(r => !CT_ATN[r.kind]) ? [""] : [])];
  const tr = k => { const l = rows.filter(r => k ? r.kind === k : !CT_ATN[r.kind]); return `<tr><td>${k ? esc(CT_ATN[k]) : `<span class="muted">안 고름</span>`}</td><td class="num">${scPct(l.length, rows.length)}</td>${scAtkCells(l)}</tr>`; };
  return `<div class="tw"><table><thead><tr><th>공격 종류</th><th>비중</th><th>시도</th><th>성공률</th><th>효율</th></tr></thead><tbody>${kinds.map(tr).join("")}</tbody></table></div>`;
}
function scPassTable(ev) {
  const rows = scSetterRows(ev); if (!rows.length) return emptyLine("공격 기록 없음");
  const qs = [["good", "좋은 패스 (2·3점)"], ["ok", "보통 패스 (1점)"], ["bad", "나쁜 패스"], ["?", "패스 기록 없음"]];
  return `<div class="tw"><table><thead><tr><th>공격 직전 패스</th><th>시도</th><th>성공률</th><th>효율</th></tr></thead><tbody>${qs.map(([q, l]) => { const x = rows.filter(r => r.q === q); return x.length ? `<tr><td>${l}</td>${scAtkCells(x)}</tr>` : ""; }).join("")}</tbody></table></div>`;
}
// 로테이션별 득실: 사이드아웃(상대 서브 때) · 브레이크(우리 서브 때) · 득실. 3랠리 이상인 로테 중 가장 좋은 · 나쁜 로테 표시
function scRotTable(pts, m, side = "us") {
  if (!pts.length) return emptyLine("기록 없음");
  const rs = [1, 2, 3, 4, 5, 6].map(r => { const l = pts.filter(p => p.rot === r), so = l.filter(p => p.serve === "opp"), bp = l.filter(p => p.serve === "us"), w = l.filter(p => p.won).length; return { r, n: l.length, so, bp, d: w * 2 - l.length }; });
  const ok = rs.filter(x => x.n >= 3), best = ok.slice().sort((a, b) => b.d - a.d)[0], worst = ok.slice().sort((a, b) => a.d - b.d)[0];
  const pc = l => { const w = l.filter(p => p.won).length; return l.length ? `${scPct(w, l.length)} <span class="small muted">${w}/${l.length}</span>` : "—"; };
  return `<div class="tw"><table><thead><tr><th>로테</th><th>사이드아웃</th><th>브레이크</th><th>득실</th></tr></thead><tbody>${rs.map(x =>
    `<tr class="${best && x.r === best.r && best.d > 0 ? "ss-best" : worst && x.r === worst.r && worst.d < 0 ? "ss-worst" : ""}"><td>${ctRotBtn(m, side, x.r)}</td><td class="num">${pc(x.so)}</td><td class="num">${pc(x.bp)}</td><td class="num ${x.d > 0 ? "good" : x.d < 0 ? "crit" : ""}">${x.n ? (x.d > 0 ? "+" : "") + x.d : "—"}</td></tr>`).join("")}</tbody></table></div>`;
}
function scoutStats(ev, pts) {
  const S = sc(), m = scMatch(), all = S.fset ? ev.filter(e => e.set_no === S.fset) : ev, pl = S.fset ? pts.filter(p => p.set_no === S.fset) : pts;
  return `<div class="sc-row"><span class="sc-k">세트</span>${[0, ...ctSetNos(ev)].map(n => scChip("scfset", n, S.fset, n || "전체")).join("")}</div>
    ${["us", "opp"].map(sd => { const c = ctCover(m, ev, sd); return `<section class="sec${c ? " ct-ref" : ""}"><h3>${esc(sd === "us" ? ctTA(m) : (m && m.opponent) || "상대")} ${ctCoverChip(c)}</h3>${ctSheetTable(all, sd)}</section>`; }).join("")}
    <section class="sec"><h3>서브 종류</h3>${ctServeTypes(all)}</section>
    <section class="sec"><h3>공격 종류</h3>${ctAtkTypes(all)}</section>
    <section class="sec"><h3>공격이 떨어진 자리</h3>${ctSpotStats(all)}</section>
    <section class="sec"><h3>서브가 떨어진 자리</h3>${ctSpotStats(all, "serve")}</section>
    ${ctNine(m) ? "" : `<section class="sec"><h3>로테이션별 득실 · ${esc(ctTA(m))}</h3>${scRotTable(pl, m)}</section>
    <section class="sec"><h3>로테이션별 득실 · ${esc((m && m.opponent) || "상대")}</h3>${ctOppRotTable(pl, m)}</section>`}`;
}
// 시즌에 넣는 우리 경기 = 명단으로 넣은 경기 + 번호로 넣은 서울대 · SNU · SNUVT 팀이 있는 경기 (분석 팀이든 상대든)
const scSnuSide = m => !m.team ? "us" : ctSnuNo(m, "us") ? "us" : ctSnuNo(m, "opp") ? "opp" : null;
// 그 경기 기록 · 랠리 점수를 우리 쪽이 us 가 되게 바꿔 줌 (상대 쪽이었으면 팀 · 득실 · 로테 · 서브를 뒤집고, 번호는 부원으로)
function scAsSnu(m) {
  const S = sc(), fl = scSnuSide(m) === "opp", sw = x => !fl ? x : x === "us" ? "opp" : x === "opp" ? "us" : x;
  const ev = (S.events[m.id] || []).map(e => { const side = sw(e.side); return { ...e, side, point: sw(e.point), serve: sw(e.serve), player_id: side === "us" && m.team ? ((ctByNo(e.opp_no) || {}).id || null) : e.player_id }; });
  const pts = (S.points[m.id] || []).map(p => fl ? { ...p, won: !p.won, rot: p.opp_rot, opp_rot: p.rot, serve: sw(p.serve) } : p);
  return { ev, pts };
}
/* ---- 시즌 누적 · 경기별 ---- */
// 배구 기록 표기 (NCAA · 코칭 통계와 같게)
// 공격 효율 = (득점 − 범실) ÷ 시도 를 소수 셋째 자리(.300)로. .300 이상 좋음 · .100 밑이면 문제 · 마이너스 = 범실이 더 많음
// 리시브 점수 = 3점 리시브 3 · 2점 2 · 1점 1 · 오버 · 범실 0 의 평균(0~3). 2.0 이상 좋음
// 서브 점수 = 에이스 4 · 3-serve 3 · 2-serve 2 · 1-serve 1 · 범실 0 의 평균(0~4)
// 디그 · 블로킹 = 세트당 개수
const scEff = (a, b) => { if (!b) return "—"; const v = a / b; return (v < 0 ? "-" : "") + Math.abs(v).toFixed(3).replace(/^0/, ""); };
const scAvg = v => v == null ? "—" : v.toFixed(2);
const scPer = (a, n) => n ? (a / n).toFixed(1) : "—";
const scSum = l => { l = ctReal(l); return { ...ctSum(l), se: l.filter(e => CT_CNT.srv_err.includes(e.action)).length }; };
// 지표: [키, 이름, (합계, 세트 수) → [보일 값, 아래 작은 숫자, 색]]
const SC_METRICS = [
  ["atk", "공격 효율", s => s.at ? [scEff(s.ak - s.ae, s.at), s.at, (s.ak - s.ae) / s.at >= .3 ? "good" : (s.ak - s.ae) / s.at < .1 ? "crit" : ""] : null],
  ["kill", "공격 성공률", s => s.at ? [scPct(s.ak, s.at), s.at] : null],
  ["rcv", "리시브 점수", s => s.rc ? [scAvg(s.rs), s.rc, s.rs >= 2 ? "good" : s.rs < 1.5 ? "crit" : ""] : null],
  ["srv", "서브 점수", s => s.sv ? [scAvg(s.ss), s.sv] : null],
  ["dig", "디그", (s, n) => s.dok ? [scPer(s.dok, n), s.dok] : null],
  ["blk", "블로킹", (s, n) => s.bk ? [scPer(s.bk, n), s.bk] : null],
  ["pts", "득점", s => s.pts ? [String(s.pts), null] : null],
];
const SC_MNOTE = { atk: "(득점 − 범실) ÷ 시도 · .300 이상 좋음", kill: "득점 ÷ 시도", rcv: "0~3점 평균 · 2.0 이상 좋음", srv: "0~4점 평균 (에이스 4 · 범실 0)", dig: "세트당 · 아래는 개수", blk: "세트당 · 아래는 개수", pts: "공격 · 블로킹 · 에이스" };
// 시즌 비교: 같은 선수의 대회 vs 교류전 — 교류전에서만 잘하는(또는 대회에서 더 잘하는) 선수 찾기
// [키, 이름, 값(합계, 세트) → 숫자, 보이기, 표본(시도), 최소 표본, 의미 있는 차이]
const SC_CMP = [
  ["atk", "공격 효율", s => s.at ? (s.ak - s.ae) / s.at : null, v => scEff(v * 1000, 1000), s => s.at, 5, .15],
  ["kill", "공격 성공률", s => s.at ? s.ak / s.at : null, v => Math.round(v * 100) + "%", s => s.at, 5, .15],
  ["rcv", "리시브 점수", s => s.rc ? s.rs : null, v => v.toFixed(2), s => s.rc, 5, .4],
  ["srv", "서브 점수", s => s.sv ? s.ss : null, v => v.toFixed(2), s => s.sv, 5, .4],
  ["pts", "세트당 득점", (s, n) => n ? s.pts / n : null, v => v.toFixed(1), (s, n) => n, 2, 1],
  ["dig", "세트당 디그", (s, n) => n ? s.dok / n : null, v => v.toFixed(1), (s, n) => n, 2, 1],
];
function scoutCompare() {
  const S = sc(), all = S.matches.filter(m => scSnuSide(m)), sys = [...new Set(all.filter(m => m.date).map(m => syOf(m.date)))].sort((a, b) => b - a);
  if (S.sy && !sys.includes(S.sy)) S.sy = 0;
  const syRow = sys.length > 1 ? `<select id="scSy" class="sm-select" aria-label="시즌"><option value="0">전체</option>${sys.map(y => `<option value="${y}" ${S.sy === y ? "selected" : ""}>${y} 시즌</option>`).join("")}</select>` : "";
  const pick = k => all.filter(m => scKindOf(m) === k && (!S.sy || (m.date && syOf(m.date) === S.sy)) && ctUse(m, scSnuSide(m))).map(scAsSnu).map(x => x.ev.filter(e => e.side === "us"));
  const M = pick("match"), F = pick("friendly"), evM = M.flat(), evF = F.flat();
  if (!ctReal(evM).length || !ctReal(evF).length) return `<div class="sc-row">${syRow}</div>${emptyLine("비교할 기록 없음")}`;
  const nSets = l => new Set(ctReal(l).map(e => e.match_id + ":" + e.set_no)).size;
  // 선수가 뛴 세트 = 그 선수 기록이 있는 세트
  const one = (l, pid) => { const x = l.filter(e => e.player_id === pid); return [scSum(x), nSets(x)]; };
  const met = SC_CMP.find(x => x[0] === S.cmpMet) || SC_CMP[0], [, , val, fmt, smp, minN, gap] = met;
  const ps = sortedPlayers().filter(p => evM.some(e => e.player_id === p.id) || evF.some(e => e.player_id === p.id));
  const rows = ps.map(p => { const [sm, nm] = one(evM, p.id), [sf, nf] = one(evF, p.id), vm = val(sm, nm), vf = val(sf, nf), okM = vm != null && smp(sm, nm) >= minN, okF = vf != null && smp(sf, nf) >= minN;
    const d = okM && okF ? vf - vm : null, tag = d == null ? "" : d >= gap ? "fr" : d <= -gap ? "mt" : "";
    return { p, vm, vf, nm: smp(sm, nm) || 0, nf: smp(sf, nf) || 0, okM, okF, d, tag }; })
    .sort((a, b) => (b.d ?? -99) - (a.d ?? -99));
  const cell = (v, n, ok) => v == null ? "—" : `<span class="${ok ? "" : "muted"}">${fmt(v)}</span><span class="sc-n">${n}</span>`;
  const diff = r => r.d == null ? `<span class="muted">—</span>` : `<b class="${r.tag === "fr" ? "warn-t" : r.tag === "mt" ? "good" : ""}">${r.d > 0 ? "+" : r.d < 0 ? "−" : ""}${fmt(Math.abs(r.d))}</b>`;
  const [tm, tmN] = [scSum(evM), nSets(evM)], [tf, tfN] = [scSum(evF), nSets(evF)];
  const team = `<tr class="sc-team"><td><b>팀</b></td><td class="num">${cell(val(tm, tmN), smp(tm, tmN), true)}</td><td class="num">${cell(val(tf, tfN), smp(tf, tfN), true)}</td><td class="num">${val(tm, tmN) != null && val(tf, tfN) != null ? diff({ d: val(tf, tfN) - val(tm, tmN), tag: "" }) : "—"}</td></tr>`;
  return `<div class="sc-row">${syRow}<span class="small muted">대회 ${M.length}경기 · 교류전 ${F.length}경기</span></div>
    <div class="sc-row">${SC_CMP.map(([k, l]) => scChip("sccmp", k, met[0], l)).join("")}</div>
    <div class="tw"><table class="sc-season"><thead><tr><th>선수</th><th>대회</th><th>교류전</th><th>차이<br><small>교류전 − 대회</small></th></tr></thead><tbody>${team}${rows.map(r => `<tr><td><b>${pNo(r.p)}${esc(r.p.name)}</b></td><td class="num">${cell(r.vm, r.nm, r.okM)}</td><td class="num">${cell(r.vf, r.nf, r.okF)}</td><td class="num">${diff(r)}</td></tr>`).join("")}</tbody></table></div>`;
}
function scoutSeason() {
  const S = sc(), sys = [...new Set(scMs().filter(m => m.date).map(m => syOf(m.date)))].sort((a, b) => b - a);
  if (S.sy && !sys.includes(S.sy)) S.sy = 0;
  const msAll = scMs().filter(m => scSnuSide(m) && (!S.sy || (m.date && syOf(m.date) === S.sy))).slice().sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
  const ms = msAll.filter(m => ctUse(m, scSnuSide(m))), cut = msAll.filter(m => !ctUse(m, scSnuSide(m)) && ctReal(sc().events[m.id] || []).length).length;
  const as = ms.map(scAsSnu), evs = as.map(x => x.ev.filter(e => e.side === "us")), allUs = evs.flat();
  const syRow = sys.length > 1 ? `<select id="scSy" class="sm-select" aria-label="시즌"><option value="0">전체</option>${sys.map(y => `<option value="${y}" ${S.sy === y ? "selected" : ""}>${y} 시즌</option>`).join("")}</select>` : "";
  if (!ms.length || !ctReal(allUs).length) return `<div class="sc-row">${syRow}</div>${emptyLine("우리 팀 입력 없음")}`;
  const nSets = l => new Set(ctReal(l).map(e => e.match_id + ":" + e.set_no)).size;
  const T = scSum(allUs), sets = nSets(allUs);
  // 팀 한눈에: 값 + 실제 개수 한 줄
  const card = (label, val, sub, cls = "") => `<div class="ss-k"><span class="ss-kl">${label}</span><b class="ss-kv ${cls}">${val}</b><span class="ss-ks">${sub}</span></div>`;
  const ef = T.at ? (T.ak - T.ae) / T.at : null;
  const cards = [
    card("공격 효율", scEff(T.ak - T.ae, T.at), `득점 ${T.ak} · 범실 ${T.ae} · 시도 ${T.at}`, ef == null ? "" : ef >= .3 ? "good" : ef < .1 ? "crit" : ""),
    card("공격 성공률", scPct(T.ak, T.at), `득점 ${T.ak} / 시도 ${T.at}`),
    card("리시브 점수", scAvg(T.rs), `받은 서브 ${T.rc}`, T.rs == null ? "" : T.rs >= 2 ? "good" : T.rs < 1.5 ? "crit" : ""),
    card("서브 점수", scAvg(T.ss), `에이스 ${T.sa} · 범실 ${T.se} · 서브 ${T.sv}`),
    card("디그", `${scPer(T.dok, sets)}<small>/세트</small>`, `${T.dok}개`),
    card("블로킹", `${scPer(T.bk, sets)}<small>/세트</small>`, `${T.bk}개`),
  ].join("");
  // 달별 변화 (2026-12-17): 지표 × 달 + 지난달 대비. 두 달 이상일 때만
  const month = (() => {
    const byM = {}; ms.forEach((m, i) => { if (m.date) (byM[m.date.slice(0, 7)] = byM[m.date.slice(0, 7)] || []).push(evs[i]); });
    const ks = Object.keys(byM).sort(); if (ks.length < 2) return "";
    const yrs = new Set(ks.map(k => k.slice(0, 4))).size > 1, lab = k => (yrs ? k.slice(2, 4) + "." : "") + Number(k.slice(5)) + "월";
    const M = ks.map(k => { const l = byM[k].flat(); return { k, T: scSum(l), n: nSets(l), g: byM[k].length }; });
    const sg = (d, f) => (d > 0 ? "+" : d < 0 ? "−" : "") + f(Math.abs(d));
    const eff3 = v => (v < 0 ? "-" : "") + Math.abs(v).toFixed(3).replace(/^0/, "");
    // [이름, 값(합계, 세트), 보일 값, 차이 보일 값, 같다고 볼 폭]
    const rows = [
      ["공격 효율", (T) => T.at >= 5 ? (T.ak - T.ae) / T.at : null, eff3, eff3, .02],
      ["공격 성공률", (T) => T.at >= 5 ? T.ak / T.at : null, v => Math.round(v * 100) + "%", v => Math.round(v * 100) + "%p", .02],
      ["리시브 점수", (T) => T.rc >= 5 ? T.rs : null, v => v.toFixed(2), v => v.toFixed(2), .05],
      ["서브 점수", (T) => T.sv >= 5 ? T.ss : null, v => v.toFixed(2), v => v.toFixed(2), .05],
      ["디그", (T, n) => n ? T.dok / n : null, v => v.toFixed(1), v => v.toFixed(1), .2],
      ["블로킹", (T, n) => n ? T.bk / n : null, v => v.toFixed(1), v => v.toFixed(1), .2],
    ].map(([l, f, fv, fd, eq]) => { const v = M.map(x => f(x.T, x.n)), last = v.length - 1, prev = v.slice(0, last).map((x, i) => [x, i]).filter(([x]) => x != null).pop();
      const d = v[last] != null && prev ? v[last] - prev[0] : null, dir = d == null ? "" : d >= eq ? "up" : d <= -eq ? "dn" : "";
      const cells = v.map((x, i) => { const p = i ? v.slice(0, i).filter(y => y != null).pop() : null, c = x == null || p == null ? "" : x - p >= eq ? "up" : x - p <= -eq ? "dn" : "";
        return `<td class="num ${c}">${x == null ? "—" : fv(x)}</td>`; }).join("");
      return { l, dir, html: `<tr><td><b>${l}</b></td>${cells}<td class="num ss-d ${dir}">${d == null ? "—" : `${dir === "up" ? "▲" : dir === "dn" ? "▼" : ""} ${sg(d, fd)}`}</td></tr>` }; });
    const up = rows.filter(r => r.dir === "up").map(r => r.l), dn = rows.filter(r => r.dir === "dn").map(r => r.l);
    return `<section class="sec ss-month"><h3>달별 변화</h3>
      ${up.length || dn.length ? `<div class="ss-mv">${up.length ? `<span class="ss-mvl up">▲ 좋아짐</span>${up.map(x => `<span class="chip ok">${x}</span>`).join("")}` : ""}${dn.length ? `<span class="ss-mvl dn">▼ 떨어짐</span>${dn.map(x => `<span class="chip warn">${x}</span>`).join("")}` : ""}</div>` : ""}
      <div class="tw"><table class="sc-season"><thead><tr><th>지표</th>${M.map(x => `<th>${lab(x.k)}<br><small>${x.g}경기</small></th>`).join("")}<th>${lab(ks[ks.length - 1])} 변화</th></tr></thead><tbody>${rows.map(r => r.html).join("")}</tbody></table></div></section>`;
  })();
  // 경기별 (예전 표 그대로: 선수 × 경기 + 누적, 지표 칩)
  const met = SC_METRICS.find(x => x[0] === S.metric) || SC_METRICS[0];
  const cell = (l, n) => { const r = met[2](scSum(l), n); return r ? `<span class="${r[2] || ""}">${r[0]}</span>${r[1] != null ? `<span class="sc-n">${r[1]}</span>` : ""}` : "—"; };
  const setsOf = evs.map(nSets);
  const ps = sortedPlayers().filter(p => allUs.some(e => e.player_id === p.id));
  const vs = m => scSnuSide(m) === "opp" ? m.team : m.opponent || m.title;
  const team = `<tr class="sc-team"><td><b>팀</b></td>${evs.map((l, i) => `<td class="num">${cell(l, setsOf[i])}</td>`).join("")}<td class="num"><b>${cell(allUs, sets)}</b></td></tr>`;
  const rows = ps.map(p => `<tr><td><b>${pNo(p)}${esc(p.name)}</b></td>${evs.map((l, i) => `<td class="num">${cell(l.filter(e => e.player_id === p.id), setsOf[i])}</td>`).join("")}<td class="num"><b>${cell(allUs.filter(e => e.player_id === p.id), sets)}</b></td></tr>`).join("");
  const evAll = as.flatMap(x => x.ev);
  return `<div class="sc-row">${syRow}<span class="small muted">${ms.length}경기 · ${sets}세트${cut ? ` · 제외 ${cut}경기` : ""}</span></div>
    <div class="ss-kpis">${cards}</div>${month}
    <section class="sec"><div class="sc-row">${SC_METRICS.map(([k, l]) => scChip("scmetric", k, met[0], l)).join("")}</div>
      <div class="tw"><table class="sc-season"><thead><tr><th>선수</th>${ms.map(m => `<th><button type="button" class="btn link small" data-act="scopen" data-id="${esc(m.id)}">${m.date ? md(parseD(m.date)) : ""}<br>${esc(vs(m))}</button></th>`).join("")}<th>누적</th></tr></thead><tbody>${team}${rows}</tbody></table></div></section>
    <section class="sec"><h3>로테이션별 득실 (누적)</h3>${(() => { const lm = msAll.slice().reverse().find(x => ctReady(x) && !ctNine(x)); return scRotTable(msAll.map(scAsSnu).flatMap(x => x.pts), lm, lm ? scSnuSide(lm) : "us"); })()}</section>
    <div class="cols"><div class="col"><section class="sec"><h3>공격 종류별</h3>${scAtkTypeTable(evAll)}</section></div>
      <div class="col"><section class="sec"><h3>패스에 따른 공격</h3>${scPassTable(evAll)}</section></div></div>`;
}
/* ---- 상대 스카우팅 ---- */
// 팀별 기록에 뜨는 팀 = 그 종류(대회 · 교류전) 중 분석된 경기가 있는 팀. 칩 숫자도 이것 (2026-12-17)
function scOppTeams(k) {
  const S = sc(), okFor = (m, side) => ctUse(m, side) && (S.events[m.id] || []).some(e => e.side === side);
  return [...new Set(S.matches.filter(m => scKindOf(m) === k).flatMap(m => ["opp", "us"].map(sd => [scTeamOf(m, sd), sd]).filter(([n, sd]) => n && okFor(m, sd)).map(([n]) => n)))].sort((a, b) => a.localeCompare(b, "ko"));
}
// 경기의 그 쪽 팀 이름: 명단으로 넣은 우리 팀(team 비움)도 "서울대배구부"로 같이 모음
const scTeamOf = (m, side) => side === "opp" && !(m.opponent || "").trim() ? "" : teamNorm(ctTN(m, side));
function scoutOpp() {
  // 팀 고르기엔 제대로 분석된 경기(분석 대상 · 기록 부족 아님 · 그 팀 기록 있음)가 하나라도 있는 팀만 (2026-12-11)
  const S = sc(), opps = scOppTeams(scMk());
  if (!opps.length) return emptyLine("분석된 팀 없음");
  if (!opps.includes(S.oppSel)) S.oppSel = opps[0];
  // 그 팀이 분석 팀(us)이었던 경기 · 상대(opp)였던 경기를 같이 모음 (둘 다 등번호)
  const sideIn = m => scTeamOf(m, "us") === S.oppSel ? "us" : scTeamOf(m, "opp") === S.oppSel ? "opp" : null;
  // 명단 선수(player_id) 기록은 등번호로 바꿔서 같이 셈
  const noOf = (m, e) => ctRos(m, e.side) ? ((playerOf(e.player_id) || {}).number ?? null) : e.opp_no;
  const ms = scMs().filter(m => sideIn(m)), use = ms.filter(m => ctUse(m, sideIn(m))), opp = use.flatMap(m => (S.events[m.id] || []).filter(e => e.side === sideIn(m)).map(e => ({ ...e, opp_no: noOf(m, e) })));
  const nos = [...new Set(opp.map(e => e.opp_no))].sort((a, b) => (a ?? 999) - (b ?? 999));
  const prow = n => { const l = opp.filter(e => e.opp_no === n), s = scPlayerSum(l); if (!s.at && !s.sv && !s.bk) return "";
    const top = (() => { const c = {}; for (const e of l.filter(e => e.skill === "attack" && e.zone)) c[e.zone] = (c[e.zone] || 0) + 1; const k = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return k ? k[0] : "—"; })();
    return `<tr><td><b>${n == null ? "번호 없음" : "#" + n}</b></td><td class="num">${s.at ? `${s.at} · ${scPct(s.ak, s.at)}` : "—"}</td><td class="num">${s.at ? scPct(s.ak - s.ae, s.at) : "—"}</td><td class="num">${top}</td><td class="num">${s.sv ? `${s.sv} · ${s.sa}/${s.se}` : "—"}</td><td class="num">${s.bk || "—"}</td></tr>`; };
  const body = nos.map(prow).join("");
  return `<div class="sc-row"><select id="scOppSel" class="sm-select" aria-label="상대">${opps.map(o => `<option ${o === S.oppSel ? "selected" : ""}>${esc(o)}</option>`).join("")}</select><span class="small muted">${ms.length}경기 · ${opp.length}플레이${ms.length > use.length ? ` · 제외 ${ms.length - use.length}경기` : ""}</span></div>
    <section class="sec"><h3>선수</h3>${body ? `<div class="tw"><table><thead><tr><th>번호</th><th>공격</th><th>효율</th><th>주 코스</th><th>서브</th><th>블록</th></tr></thead><tbody>${body}</tbody></table></div>` : emptyLine("상대 입력 없음")}</section>
    ${(() => { // 시작 로테 · 로테별 득실 (이 팀)
      const sr = ms.flatMap(scStartRows).filter(r => teamNorm(r.Team) === S.oppSel), rr = ms.flatMap(scRotRows).filter(r => teamNorm(r.Team) === S.oppSel); if (!sr.length && !rr.length) return "";
      const cnt = {}; for (const r of sr) cnt[r["Start Rot"]] = (cnt[r["Start Rot"]] || 0) + 1;
      const agg = [1, 2, 3, 4, 5, 6].map(n => { const l = rr.filter(r => r.Rot === "R" + n); if (!l.length) return ""; const sum = k => l.reduce((a, r) => a + (Number(String(r[k]).split("/")[0]) || 0), 0), tot = k => l.reduce((a, r) => a + (Number(String(r[k]).split("/")[1]) || 0), 0), d = l.reduce((a, r) => a + r["+/-"], 0);
        return `<tr><td><b>R${n}</b></td><td class="num">${scPct(sum("Side-out"), tot("Side-out"))} <span class="small muted">${sum("Side-out")}/${tot("Side-out")}</span></td><td class="num">${scPct(sum("Break"), tot("Break"))} <span class="small muted">${sum("Break")}/${tot("Break")}</span></td><td class="num ${d > 0 ? "ct-up" : d < 0 ? "ct-dn" : ""}">${d > 0 ? "+" : ""}${d}</td></tr>`; }).join("");
      return `${sr.length ? `<section class="sec"><h3>시작 로테</h3><p class="small">${Object.entries(cnt).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<b>${k}</b> ${v}세트`).join(" · ")}</p>
        <div class="tw"><table><thead><tr><th>경기</th><th>세트</th><th>로테</th>${[4, 3, 2, 5, 6, 1].map(z => `<th>${z}</th>`).join("")}<th>서브</th></tr></thead><tbody>${sr.map(r => `<tr><td class="small">${esc([r.Date ? md(parseD(r.Date)) : "", r.Stage, "vs " + r.Opponent].filter(Boolean).join(" "))}</td><td class="num">${r.Set}</td><td class="num"><b>${r["Start Rot"]}</b></td>${[4, 3, 2, 5, 6, 1].map(z => `<td class="num small">${esc(r["Z" + z])}</td>`).join("")}<td class="num">${r["First Serve"]}</td></tr>`).join("")}</tbody></table></div></section>` : ""}
        ${agg ? `<section class="sec"><h3>로테별 득실 (누적)</h3><div class="tw"><table><thead><tr><th>로테</th><th>사이드아웃</th><th>브레이크</th><th>득실</th></tr></thead><tbody>${agg}</tbody></table></div></section>` : ""}`; })()}
    <section class="sec"><h3>서브</h3>${scServeTable(opp)}</section>
    <div class="cols"><div class="col"><section class="sec"><h3>공격 코스</h3>${scZoneMap(opp.filter(e => e.skill === "attack"))}</section></div>
      <div class="col"><section class="sec"><h3>서브 코스</h3>${scZoneMap(opp.filter(e => e.skill === "serve"))}</section></div></div>
    <section class="sec"><h3>경기</h3><div class="sc-list">${ms.map(x => `<button type="button" class="panel sc-card" data-act="scopen" data-id="${esc(x.id)}"><b>${esc(x.title)} ${ctCoverChip(ctCover(x, S.events[x.id], sideIn(x)))}</b><span class="small muted">${scMeta(x)}</span><span class="go">›</span></button>`).join("")}</div></section>`;
}
/* ---- 시작 로테 · 로테별 득실 (상대 전략 보기용, 엑셀 · 팀별 탭) ---- */
// 세트마다 두 팀 시작 로테 번호 + 자리 1~6 선수(등번호 · 포지션) + 리베로 + 첫 서브
function scStartRows(m) {
  const L0 = ctLu(m), out = []; if (ctNine(m)) return out;
  const ev = sc().events[m.id] || [], sets = [...new Set([...Object.keys(L0.sets || {}).map(Number), ...ev.map(e => e.set_no)])].filter(n => n >= 1).sort((a, b) => a - b);
  const base = { Date: m.date || "", Tournament: m.title || "", Stage: m.stage || "" };
  for (const n of sets) {
    const L = ctLuAt(m, n), cfg = ev.find(e => e.set_no === n && e.action === CT_CFG), st = (L.sets || {})[n] || (cfg ? { rot: cfg.rot, opp_rot: cfg.opp_rot, serve: cfg.serve } : {});
    for (const side of ["us", "opp"]) {
      const T = L[side] || {}, slots = T.slots || []; if (slots.length !== 6) continue;
      const r = (side === "us" ? st.rot : st.opp_rot) || 1, ros = ctRos(m, side);
      const lab = v => ros ? (p => p ? (p.number != null ? String(p.number) : p.name) : "")(playerOf(v)) : String(v ?? "");
      const row = { ...base, Team: ctTN(m, side), Opponent: ctTN(m, ctOther(side)), Set: n, "Start Rot": "R" + r, "First Serve": (st.serve || "us") === side ? "O" : "" };
      for (let z = 1; z <= 6; z++) { const i = ((z - 1) + (r - 1)) % 6, ps = (T.pos || [])[i] || ""; row["Z" + z] = lab(slots[i]) + (ps ? " " + ps : ""); }
      row.Libero = (T.libero || []).map(lab).filter(Boolean).join(", ");
      out.push(row);
    }
  }
  return out;
}
// 로테별 사이드아웃 · 브레이크 · 득실 (두 팀)
function scRotRows(m) {
  const pts = sc().points[m.id] || [], out = []; if (ctNine(m)) return out;
  for (const side of ["us", "opp"]) for (let r = 1; r <= 6; r++) {
    const l = pts.filter(p => (side === "us" ? p.rot : p.opp_rot) === r); if (!l.length) continue;
    const win = p => side === "us" ? p.won : !p.won, so = l.filter(p => p.serve !== side), br = l.filter(p => p.serve === side), w = l.filter(win).length;
    out.push({ Date: m.date || "", Tournament: m.title || "", Stage: m.stage || "", Team: ctTN(m, side), Opponent: ctTN(m, ctOther(side)), Rot: "R" + r,
      "Side-out": `${so.filter(win).length}/${so.length}`, "Side-out %": so.length ? Math.round(100 * so.filter(win).length / so.length) : "-",
      Break: `${br.filter(win).length}/${br.length}`, "Break %": br.length ? Math.round(100 * br.filter(win).length / br.length) : "-", Won: w, Lost: l.length - w, "+/-": 2 * w - l.length });
  }
  return out;
}
/* ---- 엑셀 (예전 프로그램 Export Excel 그대로: Logs + 팀별 기록지, 색 · 0은 "-") ---- */
const SC_T1 = SNU_NAME;
function scLogRows(m) {
  const ev = (sc().events[m.id] || []).slice().sort((a, b) => a.set_no - b.set_no || String(a.created_at).localeCompare(String(b.created_at)));
  const t2 = m.opponent || "Opponent", nine = ctNine(m), rows = [];
  const tm = x => x === "us" ? ctTA(m) : t2, hms = t => { try { return new Date(t).toLocaleTimeString("en-GB", { hour12: false }); } catch (e) { return ""; } };
  for (const set of [...new Set(ev.map(e => e.set_no))]) {
    const l = ev.filter(e => e.set_no === set), L = ctLuAt(m, set);
    l.forEach((e, k) => {
      const a = CT_ACT[e.action]; if (!a) return; // 플레이만 (교체 · Settings 제외)
      const pre = ctState(m, l.slice(0, k), set), post = ctState(m, l.slice(0, k + 1), set);
      const us = e.side === "us", v = e.player_id != null ? e.player_id : e.opp_no, slots = us ? pre.usSlots : pre.opSlots, i = slots.findIndex(x => ctSame(x, v));
      const pos = i >= 0 ? (us ? pre.usPos : pre.opPos)[i] : ctIsLib(L, v, e.side) ? "Li" : "";
      const p = us && !m.team ? playerOf(e.player_id) : null;
      rows.push({ Division: nine ? "9-people" : "6-people", Date: m.date || String(e.created_at || "").slice(0, 10), Timestamp: hms(e.created_at), Tournament: m.title || "", Stage: m.stage || "", "Set Number": set,
        Rotation: nine ? "10:10" : `${post.rot}:${post.orot}`, "Rally Count": e.rally || "", "Serving Team": tm(post.serve), "Player No": p ? (p.number != null ? String(p.number) : "") : String(e.opp_no ?? ""), "Player Name": p ? p.name : "", Position: pos,
        Category: (CT_MENU.find(x => x[0] === a.skill) || ["", ""])[1], Action: a.name, "Action Type": a.res === "earned" ? "earned" : a.res === "error" ? "error" : "in_rally", Detail: e.detail || "N/A", "Attack Type": e.skill === "attack" && CT_ATN[e.kind] ? CT_ATN[e.kind] : "", Score: e.score || "",
        "Point To": e.point ? tm(e.point) : "None", "Did Rotate": !nine && e.point && e.serve && e.serve !== e.point ? 1 : 0, Recorder: m.recorder || "" });
    });
  }
  return rows;
}
// 팀 기록지: 라인업 선수 + 기록에 나온 선수 (배번 순)
function scTeamRows(ms, side) {
  const ev = ms.flatMap(m => sc().events[m.id] || []), keys = new Map();
  if (side === "us" && ms.every(m => !m.team)) { for (const m of ms) { const U = ctLuAll(m).us || {}; for (const id of [...(U.slots || []), ...(U.libero || [])]) if (id) keys.set(id, 1); }
    for (const e of ev) if (e.side === "us" && e.player_id && CT_ACT[e.action]) keys.set(e.player_id, 1); }
  else { for (const m of ms) { const O = ctLuAll(m)[side] || {}; for (const n of [...(O.slots || []), ...(O.libero || [])]) if (n !== "" && n != null) keys.set(Number(n), 1); }
    for (const e of ev) if (e.side === side && e.opp_no != null && CT_ACT[e.action]) keys.set(e.opp_no, 1); }
  const m0 = ms[0], list = [...keys.keys()].map(k => typeof k === "string" ? (p => [k, p && p.number != null ? String(p.number) : "", p ? p.name : ""])(playerOf(k)) : [k, String(k), m0 && ctSnuNo(m0, side) ? ((ctByNo(k) || {}).name || "") : ""])
    .sort((a, b) => (Number(a[1]) || 999) - (Number(b[1]) || 999));
  return ctStatRows(ev, side, list).map((x, i) => ({ 배번: x.no, 선수명: x.name, 포지션: m0 ? ctPosOf(m0, side, list[i][0], ev) : "", 득점: x.득점, 공격: x.공격, "공격 성공률": x.성공률 ?? "-", "공격 효율": x.효율 ?? "-", "공격 점유율": x.s.at && x.점유율 != null ? x.점유율 : "-",
    서브: x.서브, "서브 점수": x.서브점수 == null ? "-" : Math.round(x.서브점수 * 100) / 100, 블로킹: x.블로킹, 디그: x.디그, 리시브: x.리시브, "리시브 점수": x.리시브점수 == null ? "-" : Math.round(x.리시브점수 * 100) / 100,
    세트: x.세트, "세트 점수": x.세트점수 == null ? "-" : Math.round(x.세트점수 * 100) / 100, 범실: x.범실 }));
}
async function scoutXlsx(mid) {
  const S = sc();
  toast("엑셀 만드는 중…");
  try {
    if (!window.ExcelJS) await loadScript("https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js");
    if (mid) { if (!S.events[mid] || !S.points[mid]) await scoutEvents(mid); } else if (S.all !== true) { await scoutAll(); if (S.all !== true) return; }
    const ms = mid ? S.matches.filter(m => m.id === mid) : scMs().slice().sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
    const logs = ms.flatMap(scLogRows);
    if (!logs.length) { toast("내보낼 기록 없음"); return; }
    const wb = new ExcelJS.Workbook();
    const sheet = (name, rows) => { const ws = wb.addWorksheet(name.replace(/[\\/?*[\]:]/g, "").slice(0, 31) || "Sheet");
      const cols = Object.keys(rows[0] || { "": "" }); ws.columns = cols.map(k => ({ header: k, key: k, width: Math.max(8, Math.min(28, k.length + 4)) }));
      rows.forEach(r => ws.addRow(r)); ws.getRow(1).font = { bold: true }; return ws; };
    sheet("Logs", logs);
    if (mid && ms[0].note) sheet("Memo", ms[0].note.split("\n").map(l => ({ Memo: l })));
    { const sr = ms.flatMap(scStartRows), rr = ms.flatMap(scRotRows); if (sr.length) sheet("Start Rotation", sr); if (rr.length) sheet("Rotation", rr); }
    const t2 = mid ? (ms[0].opponent || "Opponent") : "Opponents", t1 = mid ? ctTA(ms[0]) : SC_T1;
    let n1 = t1.slice(0, 31), n2 = t2.slice(0, 31); if (n1 === n2) { n1 += "_1"; n2 += "_2"; }
    const teams = [[n1, scTeamRows(mid ? ms : ms.filter(m => !m.team), "us")]]; if (mid) teams.push([n2, scTeamRows(ms, "opp")]);
    const red = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFCCCC" } }, green = { type: "pattern", pattern: "solid", fgColor: { argb: "FFCCFFCC" } }, yellow = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFCC" } };
    for (const [name, rows] of teams) {
      const ws = sheet(name, rows);
      ws.eachRow((row, i) => { if (i === 1) return;
        const succ = row.getCell(5), eff = row.getCell(6);
        if (typeof eff.value === "number") { if (eff.value < 0) eff.fill = red; else if (eff.value > 0) eff.fill = green; }
        if (typeof succ.value === "number" && succ.value >= 25) succ.fill = yellow;
        row.eachCell(c => { if (typeof c.value === "number") c.numFmt = Number.isInteger(c.value) ? '0;-0;"-"' : '0.00;-0.00;"-"'; }); });
    }
    const m0 = ms[0], ymd = (mid ? (m0.date || iso(today())) : iso(today())).replace(/-/g, "");
    const raw = mid ? `${ymd}_${m0.title || "Tournament"}_${m0.stage || "Stage"}_${t1} vs ${t2}` : `${ymd}_SNUVT 전력분석 ${scMk() === "friendly" ? "교류전" : "대회"} 전체`;
    const fname = raw.replace(/[\\/:*?"<>|]/g, "").slice(0, 120) + ".xlsx";
    const buf = await wb.xlsx.writeBuffer(), url = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a"); a.href = url; a.download = fname; document.body.appendChild(a); a.click(); setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
    toast(`Saved: ${fname}`);
  } catch (e) { toast(failMsg(e)); }
}
// 경기 영상: #main 밖(위)의 고정 칸에 둬서 버튼을 눌러 화면을 다시 그려도 끊기지 않음
let scPlayer = null;
/* ---------- 경기 메모 (전력분석 · 실시간 기록): 경기마다 자유 메모장 하나 ----------
 * 넓은 화면(1100px 이상)은 오른쪽 여백에 붙박이, 좁은 화면(휴대폰 · 패드 세로)은 오른쪽 아래 "메모" 버튼 → 아래에서 올라오는 창.
 * main 밖(#mnote)이라 기록할 때마다 화면을 다시 그려도 쓰던 글이 안 날아감. 쓰고 1초 쉬면 저절로 저장(match_note_save).
 * 여러 기기가 같이 쓰다 겹치면(판 번호 note_ver가 다름) 서버 글에 내가 더하고 뺀 줄을 합쳐 다시 저장. 보기 부원 모두, 쓰기는 그 기록을 넣을 수 있는 사람 */
const MN = { key: null, st: {}, busy: {}, poll: 0 };
function mnoteCtx() {
  if (state.view === "scout" && !sc().live && state.scoutId && document.querySelector("#main .sc-page")) { const m = scMatch(); if (m) return { kind: "scout", rec: m, can: !!state.role && state.role !== "pending" }; }
  if (document.querySelector("#main .lv-page")) { const g = lvGame(); if (g) return { kind: "live", rec: g, can: lvCan() }; }
  return null;
}
const mnoteRec = (kind, id) => kind === "scout" ? sc().matches.find(m => m.id === id) : (() => { for (const l of Object.values(lv().games || {})) { const g = (l || []).find(x => x.id === id); if (g) return g; } return null; })();
function mnoteMerge(base, mine, theirs) {
  const B = base.split("\n"), M = mine.split("\n"), T = theirs.split("\n"), cnt = a => a.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map());
  const added = [], removed = new Map();
  { const c = cnt(B); for (const x of M) { if ((c.get(x) || 0) > 0) c.set(x, c.get(x) - 1); else added.push(x); } }
  { const c = cnt(M); for (const x of B) { if ((c.get(x) || 0) > 0) c.set(x, c.get(x) - 1); else removed.set(x, (removed.get(x) || 0) + 1); } }
  const out = []; for (const x of T) { if ((removed.get(x) || 0) > 0) { removed.set(x, removed.get(x) - 1); continue; } out.push(x); }
  const tc = cnt(out); for (const x of added) { if ((tc.get(x) || 0) > 0) { tc.set(x, tc.get(x) - 1); continue; } out.push(x); }
  return out.join("\n").replace(/\n{3,}/g, "\n\n");
}
function mnoteEl() {
  let el = document.getElementById("mnote"); if (el) return el;
  document.body.insertAdjacentHTML("beforeend", `<aside id="mnote" class="mnote" hidden aria-label="경기 메모"><div class="mnote-h"><b>메모</b><span class="mnote-st" id="mnoteSt"></span><button type="button" class="btn link small mnote-x" id="mnoteX">닫기</button></div><textarea id="mnoteTa" placeholder="메모" spellcheck="false" maxlength="20000"></textarea></aside><button type="button" id="mnoteBtn" class="mnote-btn" hidden aria-label="메모 열기">메모</button>`);
  el = document.getElementById("mnote"); const ta = document.getElementById("mnoteTa");
  ta.addEventListener("input", () => { const x = MN.st[MN.key]; if (!x) return; x.text = ta.value; x.dirty = true; mnoteStatus("입력 중"); clearTimeout(x.timer); x.timer = setTimeout(() => mnoteSave(MN.key), 1000); });
  ta.addEventListener("blur", () => { if (MN.key) mnoteSave(MN.key); });
  document.getElementById("mnoteBtn").addEventListener("click", () => { document.body.classList.add("mnote-open"); setTimeout(() => ta.focus(), 50); });
  document.getElementById("mnoteX").addEventListener("click", () => { document.body.classList.remove("mnote-open"); if (MN.key) mnoteSave(MN.key); });
  return el;
}
function mnoteStatus(t) {
  const st = document.getElementById("mnoteSt"); if (!st) return;
  if (t) { st.textContent = t; return; }
  const x = MN.st[MN.key], r = x && mnoteRec(x.kind, x.id), d = r && r.note_at ? new Date(r.note_at) : null, p2 = n => String(n).padStart(2, "0");
  st.textContent = d && !isNaN(d) ? `${d.getMonth() + 1}/${d.getDate()} ${p2(d.getHours())}:${p2(d.getMinutes())} 저장` : "";
}
function mnoteSync() {
  const c = state.session ? mnoteCtx() : null, el = c || MN.key ? mnoteEl() : null; if (!el) return;
  const ta = document.getElementById("mnoteTa"), btn = document.getElementById("mnoteBtn");
  if (!c) { if (MN.key) mnoteSave(MN.key); MN.key = null; el.hidden = btn.hidden = true; document.body.classList.remove("has-note", "mnote-open"); return; }
  const key = c.kind + ":" + c.rec.id, r = c.rec;
  if (key !== MN.key) {
    if (MN.key) mnoteSave(MN.key);
    MN.key = key; const x = MN.st[key] || (MN.st[key] = { kind: c.kind, id: r.id, ver: r.note_ver || 0, base: r.note || "", text: r.note || "", dirty: false });
    if (!x.dirty && (r.note_ver || 0) > x.ver) Object.assign(x, { ver: r.note_ver, base: r.note || "", text: r.note || "" });
    ta.value = x.text; mnoteStatus();
  } else { const x = MN.st[key]; // 다른 기기에서 고친 것: 내가 안 쓰는 중이면 바로 바꿈
    if (x && !x.dirty && document.activeElement !== ta && (r.note_ver || 0) > x.ver) { Object.assign(x, { ver: r.note_ver, base: r.note || "", text: r.note || "" }); ta.value = x.text; mnoteStatus(); } }
  ta.readOnly = !c.can; ta.placeholder = c.can ? "경기 보면서 메모 · 저절로 저장" : "메모 없음";
  el.hidden = btn.hidden = false; document.body.classList.add("has-note");
  btn.textContent = ta.value.trim() ? "메모 ✎" : "메모";
  const hd = document.querySelector("header.top"); el.style.setProperty("--mn-top", ((hd ? hd.getBoundingClientRect().bottom : 0) + 12) + "px");
  if (!MN.poll) MN.poll = setInterval(mnotePoll, 20000);
}
async function mnoteSave(key) {
  const x = MN.st[key]; if (!x || !x.dirty || MN.busy[key]) return; clearTimeout(x.timer); MN.busy[key] = true;
  const txt = x.text, cur = () => MN.key === key; if (cur()) mnoteStatus("저장 중…");
  try {
    let r = await sb.rpc("match_note_save", { k: x.kind, rid: x.id, body: txt, ver: x.ver }); if (r.error) throw r.error;
    let d = (r.data || [])[0], sent = txt;
    if (d && !d.ok) { // 다른 기기에서 먼저 고침: 서버 글 + 내가 바꾼 줄
      sent = mnoteMerge(x.base, txt, d.note || "");
      r = await sb.rpc("match_note_save", { k: x.kind, rid: x.id, body: sent, ver: d.note_ver }); if (r.error) throw r.error; d = (r.data || [])[0];
      if (d && d.ok && x.text === txt) { x.text = sent; if (cur()) document.getElementById("mnoteTa").value = sent; }
      if (d && d.ok) toast("다른 사람 메모와 합쳐짐");
    }
    if (d && d.ok) {
      x.ver = d.note_ver; x.base = d.note || ""; x.dirty = x.text !== sent;
      const rec = mnoteRec(x.kind, x.id); if (rec) Object.assign(rec, { note: d.note, note_ver: d.note_ver, note_at: d.note_at });
      if (cur()) { mnoteStatus(); const b = document.getElementById("mnoteBtn"); if (b) b.textContent = x.text.trim() ? "메모 ✎" : "메모"; }
    } else if (cur()) mnoteStatus("저장 못 함 · 다시 시도");
  } catch (e) { if (cur()) mnoteStatus(e && e.code === "42501" ? "쓸 권한 없음" : "저장 못 함 · 다시 시도"); }
  MN.busy[key] = false;
  if (x.dirty) { clearTimeout(x.timer); x.timer = setTimeout(() => mnoteSave(key), 3000); }
}
// 다른 기기에서 고친 메모 받기 (20초마다, 보고 있을 때만)
async function mnotePoll() {
  const x = MN.st[MN.key]; if (!x || x.dirty || document.hidden) return;
  try { const r = await sb.from(x.kind === "scout" ? "scout_matches" : "live_games").select("note,note_ver,note_at").eq("id", x.id).maybeSingle();
    const rec = mnoteRec(x.kind, x.id); if (r.data && rec && (r.data.note_ver || 0) > (rec.note_ver || 0)) { Object.assign(rec, r.data); mnoteSync(); } } catch (e) { /* 다음에 */ }
}
window.addEventListener("pagehide", () => { for (const k of Object.keys(MN.st)) mnoteSave(k); });
async function scoutDock() {
  const dock = document.getElementById("dock"); if (!dock) return;
  // 영상: 전력분석 경기의 유튜브 (실시간 기록은 영상 없음)
  const m = state.view === "scout" && sc().track === "video" && !sc().live ? scMatch() : null, y = m && m.yt ? parseYt(m.yt) : null;
  if (!y) { if (dock.dataset.mid) { dock.innerHTML = ""; dock.dataset.mid = ""; scPlayer = null; } dock.hidden = true; return; }
  dock.hidden = false;
  // 고정(스크롤해도 위에 남음)은 코트에서 기록할 때만 기본, 분석 탭은 같이 올라감. 버튼으로 고정 · 접기 (접어도 소리는 이어짐)
  const S = sc(), pin = S.dockPin != null ? S.dockPin : S.tab === "court", mini = !!S.dockMini;
  dock.classList.toggle("pin", pin && !mini); dock.classList.toggle("mini", mini);
  // top 은 고정(sticky)일 때만: 고정이 아닐 때 top 이 남으면 relative 로 그만큼 내려가 아래 탭 · 버튼을 덮음
  const hd = document.querySelector("header.top"); dock.style.top = pin && !mini ? (hd ? hd.offsetHeight : 0) + "px" : "";
  const bar = `<div class="dock-bar"><button class="btn link small back" type="button" data-act="scback">목록</button>${can("analysis") ? `<button class="btn link small" type="button" data-act="scedit" data-id="${esc(m.id)}">경기 정보</button>` : ""}<button type="button" class="btn link small" data-act="dockpin">${pin ? "고정 풀기" : "위에 고정"}</button><button type="button" class="btn link small" data-act="dockmini">${mini ? "펼치기" : "접기"}</button></div>`;
  if (dock.dataset.mid === m.id) { const b = dock.querySelector(".dock-bar"); if (b) b.outerHTML = bar; return; }
  dock.dataset.mid = m.id; scPlayer = null;
  dock.innerHTML = `${bar}<div class="vid-frame"><div id="scYt"></div></div>`;
  const YT = await loadYtApi();
  if (!YT || dock.dataset.mid !== m.id) { if (!YT) dock.innerHTML = `${bar}<div class="vid-frame"><iframe src="${ytEmbed(y)}" title="경기 영상" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`; return; }
  new YT.Player("scYt", { host: "https://www.youtube-nocookie.com", width: "100%", height: "100%", ...(y.kind === "playlist" ? { playerVars: { listType: "playlist", list: y.yt, playsinline: 1, rel: 0 } } : { videoId: y.yt, playerVars: { playsinline: 1, rel: 0 } }),
    events: { onReady: e => { if (dock.dataset.mid === m.id) scPlayer = e.target; } } });
}
// Match Setup: 일정(대회 · 교류전)에서 고르면 종류 · 이름 · 상대 · 날짜 · 인원이 채워짐 (직접 입력도 그대로 됨)
function scSchedItems() {
  const t = iso(today()), lim = dAdd(t, 14), from = dAdd(t, -400), out = [];
  for (const e of normEvents(events())) if (e.id && (e.kind === "major" || e.kind === "minor") && e.start <= lim && e.end >= from)
    out.push({ k: "match", ref: `event:${e.id}`, s: e.start, e: e.end, d: evOn(e, t) ? t : e.dates ? evNext(e, t) : e.start, title: e.name || "대회", opp: "", fmt: e.format === "9" ? "9" : "6", lab: `${evWhen(e, d => md(parseD(d)))} ${e.name || "대회"}` });
  for (const [d, fs] of Object.entries(state.friendlies || {})) if (d >= from && d <= lim) for (const f of fs)
    { const o = String(f.opponent || "").trim(), title = o === "OB전" ? "OB전" : o ? `${o} 교류전` : "교류전"; // frName은 "국민대와 교류전"이라 상대 이름을 그대로 씀
      out.push({ k: "friendly", ref: `friendly:${f.id}`, s: d, e: d, d, title, opp: o === "OB전" ? "" : o, fmt: f.format === "9" ? "9" : "6", lab: `${md(parseD(d))} ${title}` }); }
  return out.sort((a, b) => b.d.localeCompare(a.d));
}
function scSchedSel(m) {
  const l = scSchedItems(); if (!l.length) return "";
  const cur = m.id ? l.findIndex(x => x.title === m.title && x.s <= (m.date || "") && (m.date || "") <= x.e) : -1;
  return `<label class="fl wide">일정에서 고르기<select id="scf-sched"><option value="">직접 입력</option>${l.map((x, i) => `<option value="${i}" ${i === cur ? "selected" : ""} data-k="${x.k}" data-s="${x.s}" data-e="${x.e}" data-d="${x.d}" data-t="${esc(x.title)}" data-o="${esc(x.opp)}" data-f="${x.fmt}">${esc(x.lab)}</option>`).join("")}</select></label>`;
}
// 종류를 바꾸면 세트 방식도: 교류전 = 세트 수 자유, 대회 = 3판 2선승
["change", "input"].forEach(t => document.addEventListener(t, e => { const x = e.target; if (!x || x.id !== "scf-kind") return; const b = document.getElementById("scf-bo"); if (b) b.value = x.value === "friendly" ? "0" : "1"; }));
document.addEventListener("change", e => {
  const x = e.target; if (!x || x.id !== "scf-sched") return;
  const o = x.selectedOptions[0], d = document.getElementById("scf-date"); if (!o || !o.value) { if (d) { d.removeAttribute("min"); d.removeAttribute("max"); } return; }
  const set = (id, v) => { const el = document.getElementById(id); if (el && v != null) { el.value = v; el.dispatchEvent(new Event("input", { bubbles: true })); } };
  set("scf-kind", o.dataset.k); set("scf-title", o.dataset.t); if (o.dataset.o) set("scf-opp", o.dataset.o); set("scf-div", o.dataset.f); set("scf-date", o.dataset.d);
  if (d) { d.min = o.dataset.s; d.max = o.dataset.e; d.dispatchEvent(new Event("change", { bubbles: true })); }
});
function openScoutForm(id) {
  const m = sc().matches.find(x => x.id === id) || {}, el = document.getElementById("sheet"), me = playerOf(state.myPid);
  const div = m.division || "6";
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${id ? "경기 수정" : "Match Setup"}</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <form class="f" id="scForm" data-id="${esc(id || "")}"><div class="fields">
      ${scSchedSel(m)}
      <label class="fl">종류<select id="scf-kind">${SC_KIND.map(([k, l]) => `<option value="${k}" ${(id ? scKindOf(m) : scMk()) === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="fl wide">대회명<input id="scf-title" required maxlength="80" value="${esc(m.title || "")}" placeholder="대회명 / 교류전 상대"></label>
      <label class="fl">스테이지<input id="scf-stage" maxlength="30" value="${esc(m.stage || "")}" placeholder="예선 · 16강 · 8강 · 4강 · 결승"></label>
      <label class="fl">분석 팀<input id="scf-team" maxlength="60" value="${esc(m.team || "")}" placeholder="서울대배구부"></label>
      <label class="fl">상대 팀<input id="scf-opp" maxlength="60" value="${esc(m.opponent || "")}"></label>
      <label class="fl">날짜<input type="date" id="scf-date" value="${esc(m.date || iso(today()))}"></label>
      <label class="fl">분석 대상<select id="scf-focus">${CT_FOCUS.map(([v, l]) => `<option value="${v}" ${(m.focus || "") === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="fl">기록자<input id="scf-rec" maxlength="30" value="${esc(m.recorder || (me ? me.name : ""))}"></label>
      <label class="fl">인원<select id="scf-div">${[["6", "6인제"], ["9", "9인제"]].map(([v, l]) => `<option value="${v}" ${div === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      ${(R => `<label class="fl">세트 방식<select id="scf-bo"><option value="1" ${R.bo ? "selected" : ""}>3판 2선승</option><option value="0" ${R.bo ? "" : "selected"}>세트 수 자유</option></select></label>
      <label class="fl">세트 점수<input id="scf-to" type="number" inputmode="numeric" min="1" max="99" value="${R.to}"></label>`)(ctRules(id ? m : { kind: scMk() }))}
      <label class="fl wide">영상 링크<input id="scf-link" maxlength="200" value="${esc(m.yt || m.vod || "")}" placeholder="유튜브 · 치지직 주소"></label>
    </div><div class="row"><button class="btn primary" type="submit">${id ? "저장" : "다음: 라인업"}</button></div></form>`;
  if (id) addDelZone(`data-act="scdel" data-id="${esc(id)}"`, "경기 삭제");
  el.hidden = false; document.body.classList.add("noscroll");
}
/* ---------- 대회·교류전 참가 투표 (불참은 사유) ---------- */
const evVotesOf = (kind, id) => (state.evVotes || {})[kind + ":" + id] || {};
function voteItems() {
  const t = iso(today()), out = [];
  for (const e of normEvents(events())) if (e.id && (e.kind === "major" || e.kind === "minor" || e.kind === "party") && e.end >= t) out.push({ kind: "event", id: e.id, name: e.name, when: [evWhen(e), e.kind === "party" ? evTime(e) : ""].filter(Boolean).join(" "), d: e.start });
  for (const [d, fs] of Object.entries(state.friendlies)) if (d >= t) for (const f of fs) out.push({ kind: "friendly", id: f.id, name: frName(f.opponent), when: shortDate(parseD(d)) + (f.start ? " " + f.start : ""), d });
  return out.sort((a, b) => a.d.localeCompare(b.d));
}
// 참·불참 숫자·명단은 일정·출석 담당과 관리자만 바로 보고, 일반 부원은 투표 창을 열어야 보임
// 팀 행사는 부원 모두 숫자 · 명단 봄(2026-12-17)
const seeVotes = (kind, id) => can("schedule") || can("attend") || isParty(kind, id);
// 교류전 · 대회 · 팀 행사 줄: '참석 N'(누르면 투표 창 명단) · 불참 · 미응답 칩 — 정규 · 자율 훈련 줄과 같은 모양
function vtChips(kind, id) {
  const vs = evVotesOf(kind, id), ps = votersOf(kind, id), go = ps.filter(p => vs[p.id] && vs[p.id].going).length, no = ps.filter(p => vs[p.id] && !vs[p.id].going).length, nn = ps.length - go - no;
  return `<button type="button" class="chip ok chip-btn" data-act="voteopen" data-type="${kind}" data-id="${esc(id)}">참석 ${go}</button>${no ? `<button type="button" class="chip warn chip-btn" data-act="voteopen" data-type="${kind}" data-id="${esc(id)}">불참 ${no}</button>` : ""}${nn ? `<button type="button" class="chip chip-btn" data-act="voteopen" data-type="${kind}" data-id="${esc(id)}">미응답 ${nn}</button>` : ""}`;
}
function voteBox(kind, id) {
  const vs = evVotesOf(kind, id), ps = votersOf(kind, id), mine = state.myPid ? vs[state.myPid] : null, f = vTgt(kind, id);
  if (f && f.to && !seeVotes(kind, id) && !f.to.includes(state.myPid)) return `<div class="ev-vote"><span class="small muted">투표 대상: 지정 ${f.to.length}명 (나는 대상 아님)</span></div>`;
  const yes = ps.filter(p => vs[p.id] && vs[p.id].going).length, no = ps.filter(p => vs[p.id] && !vs[p.id].going).length, none = ps.length - yes - no;
  // 명단은 투표 창에서 (목록에는 숫자만)
  if (!seeVotes(kind, id)) return state.myPid ? `<div class="ev-vote">${voteBtn(kind, id, vCur(mine))}</div>` : "";
  return `<div class="ev-vote">${f && f.to ? `<span class="chip">지정 ${f.to.length}명</span>` : ""}${state.myPid && frIn(f, state.myPid) ? voteBtn(kind, id, vCur(mine)) : ""}<button type="button" class="ev-cnt" data-act="voteopen" data-type="${kind}" data-id="${esc(id)}"><span class="c-go">참 ${yes}</span><span class="c-no">불참 ${no}</span><span class="muted">미응답 ${none}</span></button></div>`;
}
// 투표 창 아래 명단: 참 · 불참(사유는 일정 담당만) · 미응답
function voteWhoHtml(type, id) {
  let go = [], no = [], none = [];
  const rs = v => can("schedule") || can("attend") ? `${ABS_REASONS[v.reason] || ""}${v.note ? ` · ${v.note}` : ""}` : "";
  if (type === "cup") { const [cid, d] = id.split("|"), c = cupById(cid); if (!c) return "";
    const av = Object.values(availOf(c, d)).sort((a, b) => a.name.localeCompare(b.name, "ko")); go = av.filter(v => v.going).map(v => ({ n: v.name, t: v.team })); no = av.filter(v => !v.going).map(v => ({ n: v.name, t: v.team, r: rs(v) })); }
  else { const ps = sortedPlayers().filter(p => !p.military);
    if (type === "open") { const o = Object.values(state.opens).flat().find(x => x.id === id) || { votes: {} }; go = ps.filter(p => o.votes[p.id] === true).map(p => ({ n: p.name, m: ((o.part || {})[p.id] || {}).mode, r: partTxt((o.part || {})[p.id]) })); no = ps.filter(p => o.votes[p.id] === false).map(p => ({ n: p.name })); none = ps.filter(p => o.votes[p.id] === undefined).map(p => ({ n: p.name }));
      for (const x of jointOther(o)) (x.going ? go : no).push({ n: x.name, t: x.team, m: x.going ? x.mode : "", r: x.going ? partTxt(x) : "" }); }
    else { const vs = evVotesOf(type, id), ps2 = votersOf(type, id); go = ps2.filter(p => vs[p.id] && vs[p.id].going).map(p => { const v = vs[p.id], some = vCur(v) === "some"; return { n: p.name, m: v.mode, r: [partTxt(v), some ? v.days.map(d => md(parseD(d))).join(" · ") + "만" : "", v.mode || some ? rs(v) : ""].filter(Boolean).join(" · ") }; }); no = ps2.filter(p => vs[p.id] && !vs[p.id].going).map(p => ({ n: p.name, r: rs(vs[p.id]) })); none = ps2.filter(p => !vs[p.id]).map(p => ({ n: p.name })); } }
  const me = (playerOf(state.myPid) || {}).name;
  const chip = x => `<span class="who-c ${x.n === me ? "me" : ""}">${x.t === "women" ? "<em>여</em>" : x.t === "men" && (type === "cup" || type === "open") ? "<em>남</em>" : ""}${esc(x.n)}${x.r ? `<small>${esc(x.r)}</small>` : ""}</span>`;
  const grp = (cls, lab, l) => l.length ? `<div class="who-g ${cls}"><b>${lab} ${l.length}</b><div>${l.map(chip).join("")}</div></div>` : "";
  const late = go.filter(x => x.m === "late"), early = go.filter(x => x.m === "early"); go = go.filter(x => !PART[x.m]);
  return `<div class="vote-who">${grp("go", "참", go)}${grp("go part", "늦참", late)}${grp("go part", "조퇴", early)}${grp("no", "불참", no)}${grp("none", "미응답", none)}${!go.length && !late.length && !early.length && !no.length && !none.length ? `<p class="small muted">투표 없음</p>` : ""}</div>`;
}
// 관리자: 승인 대기는 홈 맨 위에 작게
function pendingHtml() {
  if (!can("full")) return "";
  const n = state.profiles.filter(m => m.role === "pending" && m.id !== state.session.user.id).length;
  return n ? homeGo('data-act="view" data-v="roster"', "가입 승인", `${n}명 대기`) : "";
}
// 주장·훈련 담당: 오늘 훈련 불참자 (정규 훈련·교류전·자율 훈련)
function todayAbsHtml() {
  if (!can("attend")) return "";
  const t = iso(today()), i = infoOn(t), opens = opensOn(t);
  if (!isTeamDay(i) && !opens.length) return "";
  const ps = sortedPlayers().filter(p => !p.military);
  const rows = [];
  if (isTeamDay(i)) {
    const fv = i.slot === "friendly" && i.friendly && i.friendly.id ? evVotesOf("friendly", i.friendly.id) : null;
    const abs = (fv ? ps.filter(p => frIn(i.friendly, p.id)) : ps).map(p => [p, fv ? (fv[p.id] && !fv[p.id].going ? fv[p.id] : null) : absOf(p.id, t)]).filter(([, a]) => a);
    const pool = fv ? ps.filter(p => frIn(i.friendly, p.id)) : ps;
    rows.push(`<div class="ta-h"><b>${esc(tdLabel(i))}</b>${fv ? `<button type="button" class="chip ok chip-btn" data-act="voteopen" data-type="friendly" data-id="${esc(i.friendly.id)}">참석 ${pool.filter(p => fv[p.id] && fv[p.id].going).length}</button>` : `<button type="button" class="chip ok chip-btn" data-act="attwho" data-d="${t}">참석 ${pool.filter(p => tvGo(p, t)).length}</button>`}${abs.length ? (fv ? `<button type="button" class="chip warn chip-btn" data-act="voteopen" data-type="friendly" data-id="${esc(i.friendly.id)}">불참 ${abs.length}</button>` : `<button type="button" class="chip warn chip-btn" data-act="attwho" data-d="${t}">불참 ${abs.length}</button>`) : ""}${!fv && tvNone(pool, t) ? `<button type="button" class="chip chip-btn" data-act="attwho" data-d="${t}">미응답 ${tvNone(pool, t)}</button>` : ""}</div>`); // 이름은 칩을 눌러야(2026-12-20)
  }
  for (const o of opens) {
    const go = ps.filter(p => o.votes[p.id] === true), no = ps.filter(p => o.votes[p.id] === false);
    rows.push(`<div class="ta-h"><b>${esc(openLabel(o))}</b><button type="button" class="chip ok chip-btn" data-act="attwho" data-d="${t}" data-id="${esc(o.id)}">참석 ${go.length}</button>${no.length ? `<button type="button" class="chip warn chip-btn" data-act="attwho" data-d="${t}" data-id="${esc(o.id)}">불참 ${no.length}</button>` : ""}</div>`);
  }
  return `<section class="panel today-abs"><h3>오늘 훈련 출석</h3>${rows.join("")}</section>`;
}
// 투표 버튼: 누르면 가운데 창에서 참가 / 불참 (불참은 사유)
const voteBtn = (type, id, cur) => { const o = type === "open" ? openById(id) : null, lk = (o && voteLate(o.date, o)) || evDueLate(type, id);
  return `<button type="button" class="btn small vote-btn ${cur ? "voted " + (PART[cur] || cur === "some" ? "go part" : cur) : "primary"}${lk ? " locked" : ""}" data-act="voteopen" data-type="${type}" data-id="${esc(id)}">${lk ? LOCK_SVG : ""}${cur === "go" ? "참" : cur === "no" ? "불참" : cur === "some" ? "일부 참" : PART[cur] || "투표"}</button>`; };
// 홈 투표 줄: 참 · 불참 두 칸 바로 누름 (참 = 바로 저장, 불참 = 사유 창). 마감 지난 자율 훈련은 예전 버튼
const voteSeg = (type, id, cur) => { const o = type === "open" ? openById(id) : null; if (type === "team" && voteLate(id)) return `<button type="button" class="btn small vote-btn ${cur ? "voted " + (PART[cur] ? "go part" : cur) : "primary"} locked" data-act="absopen" data-date="${esc(id)}">${LOCK_SVG}${cur === "go" ? "참" : cur === "no" ? "불참" : PART[cur] || "투표"}</button>`;
  if ((o && voteLate(o.date, o)) || evDueLate(type, id) || (type === "event" && evPerDay(evById(id)))) return voteBtn(type, id, cur);
  const four = type === "open" || type === "team" || type === "friendly" || isParty(type, id);
  const b = (go, l) => `<button type="button" class="${cur === go ? "on " + (PART[go] ? "go part" : go) : ""}" data-act="votequick" data-go="${VT_VAL[go]}" data-type="${type}" data-id="${esc(id)}" aria-pressed="${cur === go}">${l}</button>`;
  return `<span class="vote-seg${four ? " four" : ""}" role="group" aria-label="참 · 불참">${b("go", "참")}${four ? b("late", "늦참") + b("early", "조퇴") : ""}${b("no", "불참")}</span>`; };
const VT_VAL = { go: "1", late: "late", early: "early", no: "0" };
function voteQuick(type, id, go) {
  if (type === "team") return tvQuick(id, go);
  openVote(type, id);
  const box = document.getElementById("confirmBox"), f = box.querySelector("#voteForm"), r = f && f.querySelector(`input[name="vt-go"][value="${go}"]`); if (!r) return;
  r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true }));
  if (go === "1") { box.hidden = true; f.requestSubmit(); }
}
// 정규 훈련 홈 칸: 참 = 바로 저장, 늦참 · 조퇴 · 불참(또는 마감 뒤) = 출석 변경 창
async function tvQuick(date, go) {
  const m = { "1": "in", late: "late", early: "early", "0": "out" }[go] || "out";
  if (m !== "in" || voteLate(date)) return openAbsent(date, m);
  try { ok(await sb.from("absences").upsert({ player_id: state.myPid, date, mode: "in", at_time: null, reason: "etc", note: null, author: uid() }, { onConflict: "player_id,date" })); toast("참 응답됨"); await loadAll(); } catch (e) { toast(failMsg(e)); }
}
// 투표 창 '수정': 대회 · 교류전 · 팀 행사 = 일정 권한, 자율 훈련 = 훈련 관리 권한(attend, DB open_sessions 쓰기와 같음)
const voteEditOk = type => type === "open" ? can("attend") : (type === "event" || type === "friendly") && can("schedule");
function openVote(type, id) {
  let title = "", when = "", cur = null, withReason = type !== "open";
  if (type === "cup") { const [cid, d] = id.split("|"), c = cupById(cid) || {}; title = c.name || "교내 대회"; when = d ? dayKo(d) : ""; const v = c.id ? availOf(c, d)[state.myPid] : null; cur = v ? { going: v.going, reason: v.reason, note: v.note } : null; }
  else if (type === "open") { const o = Object.values(state.opens).flat().find(x => x.id === id) || {}; title = "자율 훈련"; when = `${o.date ? shortDate(parseD(o.date)) : ""} ${openLabel(o).replace(/^자율 훈련 · ?/, "")}`; const v = (o.votes || {})[state.myPid], pp = ((o.part || {})[state.myPid]) || {}; cur = v === undefined ? null : { going: v, mode: v ? pp.mode || "" : "", at: v ? pp.at || "" : "" }; }
  else { const it = voteItems().find(x => x.kind === type && x.id === id) || {}; title = it.name || ""; when = it.when || ""; cur = evVotesOf(type, id)[state.myPid] || null; }
  const el = document.getElementById("confirmBox") || (() => { const d = document.createElement("div"); d.id = "confirmBox"; d.className = "cf-wrap"; document.body.appendChild(d); return d; })();
  const ev = type === "event" ? evById(id) : null, pd = evPerDay(ev), ds = pd ? evDays(ev) : [];
  const no = cur && !cur.going, pv = cur && cur.going && cur.mode ? cur.mode : "", part = type === "open" || type === "friendly" || isParty(type, id), info = vcInfo(type, id);
  const dOn = d => cur ? !!cur.going && (!cur.days || cur.days.includes(d)) : null, why = no || (pv && withReason) || (pd && ds.some(d => dOn(d) === false));
  el.innerHTML = `<form class="cf-card vote-card" id="voteForm" data-type="${type}" data-id="${esc(id)}" role="dialog" aria-modal="true" aria-labelledby="vfH">
    <button type="button" class="vote-x" data-cf="0" aria-label="닫기">×</button>${voteEditOk(type) ? `<button type="button" class="btn link small vote-ed" data-act="voteedit" data-type="${type}" data-id="${esc(id)}">수정</button>` : ""}
    <p id="vfH" class="cf-h">${esc(title)}</p><p class="cf-b small muted">${esc(when)}</p>${info ? `<p class="vote-info">${esc(info)}</p>` : ""}${type === "open" && state.myPid ? (() => { const o = openById(id); return o ? dueHtml(o.date, o, "vt-late") : ""; })() : type === "event" || type === "friendly" ? evDueHtml(type, id) : ""}
    ${state.myPid ? "" : `<style>#voteForm .vote-pick, #voteForm .vote-acts { display: none; }</style>`}
    ${pd ? `<div class="vote-days">${ds.map(d => `<div class="vd-row"><span class="num">${esc(dayKo(d))}</span><span class="vote-pick sm" role="radiogroup" aria-label="${esc(dayKo(d))}"><label><input type="radio" name="vd-${d}" value="1" ${dOn(d) === true ? "checked" : ""}><span class="go">참</span></label><label><input type="radio" name="vd-${d}" value="0" ${dOn(d) === false ? "checked" : ""}><span class="no">불참</span></label></span></div>`).join("")}</div>` : ""}
    <div class="vote-pick${part ? " four" : ""}" ${pd ? "hidden" : ""} role="radiogroup" aria-label="참 · 불참"><label><input type="radio" name="vt-go" value="1" ${cur && cur.going && !pv ? "checked" : ""}><span class="go">참</span></label>${part ? `<label><input type="radio" name="vt-go" value="late" ${pv === "late" ? "checked" : ""}><span class="part">늦참</span></label><label><input type="radio" name="vt-go" value="early" ${pv === "early" ? "checked" : ""}><span class="part">조퇴</span></label>` : ""}<label><input type="radio" name="vt-go" value="0" ${no ? "checked" : ""}><span class="no">불참</span></label></div>
    ${part ? `<label class="fl vote-time" ${pv ? "" : "hidden"}><span>${pv === "early" ? "조퇴 시각" : "도착 시각"}</span><input type="time" id="vt-t"${spanAttr(type === "cup" ? null : partSpan(type, id))} value="${esc(pv ? cur.at || "" : "")}"></label>` : ""}
    ${withReason ? `<div class="vote-why" ${why ? "" : "hidden"}>${rsnHtml("vt", why ? cur.reason : "", why ? cur.note : "", voteRest(type, id))}</div>` : ""}
    <div class="vote-acts">${cur ? `<button type="button" class="btn danger" data-act="votedel" data-type="${type}" data-id="${esc(id)}">투표 취소</button>` : ""}<button type="submit" class="btn primary vote-save">저장</button></div>${voteWhoHtml(type, id)}${VC_KINDS.includes(type) ? vcBoxHtml(type, id) : ""}</form>`;
  el.hidden = false;
  const f = el.querySelector("#voteForm"); rsnRest(f, !pv);
  f.addEventListener("change", e => { if (e.target.name.startsWith("vd-")) { const w = f.querySelector(".vote-why"); if (w) w.hidden = !f.querySelector('.vote-days input[value="0"]:checked'); }
    if (e.target.name === "vt-go") { const v = e.target.value, w = f.querySelector(".vote-why"), t = f.querySelector(".vote-time"); if (w) w.hidden = v === "1"; rsnRest(f, v === "0"); if (t) { t.hidden = !PART[v]; t.querySelector("span").textContent = v === "early" ? "조퇴 시각" : "도착 시각"; } } });
  el.onclick = e => { if (e.target.closest('[data-cf="0"]')) { el.hidden = true; el.onclick = null; } }; // 바깥을 눌러도 안 닫힘 (닫기 버튼만)
  if (VC_KINDS.includes(type)) vcLoad(type, id);
}
/* ---------- 투표 공지 글 · 댓글 (2026-12-16): 대회 · 교류전 · 팀 행사 투표 창 아래, 부원 모두 보고 씀, 지우기는 내 댓글만 ---------- */
// 투표 공지: 공지 글이 있는 대회 · 교류전 · 팀 행사를 저장하면 홈 공지에도(notices.vote_kind · vote_ref, 처음 올릴 때 알림), 글은 일정의 info를 그대로 보여 줌
const vnRef = n => n.vk === "event" ? evById(n.vr) : n.vk === "friendly" ? frById(n.vr) : null;
async function vnSync(kind, id, title, info) {
  if (!id || !info) return "";
  const ex = state.notices.find(n => n.vr === id);
  try {
    if (ex) { if (ex.title !== title || ex.body !== info) ok(await sb.from("notices").update({ title, body: info }).eq("id", ex.id)); return ""; }
    ok(await sb.from("notices").insert({ title, body: info, pinned: false, notify: true, vote_kind: kind, vote_ref: id })); return " · 공지 올림";
  } catch (e) { return " · 공지 등록 실패"; }
}
const isParty = (type, id) => type === "event" && (evById(id) || {}).kind === "party";
const voteRest = (type, id) => type === "friendly" || type === "cup" || isParty(type, id); // 필참 아닌 일정: 불참 사유 '휴식' 고를 수 있음
const vcInfo = (type, id) => type === "event" ? (evById(id) || {}).info || "" : type === "friendly" ? (frById(id) || {}).info || "" : "";
const VC = { key: "", rows: null }, VC_KINDS = ["event", "friendly", "open", "train"];
// 사유: 한 줄 네 칸, 설명은 '기타'만(attend만 봄) — 2026-12-17 메모 칸 없앰(나머지는 댓글로)
// rest: 선택 일정(교류전 · 팀 행사 · 교내 대회)은 '휴식'(설명 없음)을 앞에 두고 기본으로 — 2026-12-19
const rsnHtml = (p, cur, note, rest) => { const r = cur === "personal" ? "etc" : cur === "rest" && rest ? "rest" : ABS_REASONS[cur] && cur !== "rest" ? cur : rest ? "rest" : "class";
  return `<div class="reasons" role="radiogroup" aria-label="사유">${[...(rest ? [["rest", ABS_REASONS.rest]] : []), ...Object.entries(ABS_REASONS)].map(([k, l]) => `<label class="rsn${k === "rest" ? " rsn-rest" : ""}"><input type="radio" name="${p}-r" value="${k}" ${r === k ? "checked" : ""}><span>${l}</span></label>`).join("")}</div>
    <input class="rsn-etc" id="${p}-note" maxlength="100" placeholder="기타 사유" aria-label="기타 사유" value="${esc(r === "etc" ? note || "" : "")}" ${r === "etc" ? "" : "hidden"}>`; };
// 늦참 · 조퇴엔 '휴식' 숨김(불참만) — 숨길 때 골라져 있으면 수업으로
const rsnRest = (f, on) => { const l = f.querySelector(".rsn-rest"); if (!l) return; l.hidden = !on; const i = l.querySelector("input"); if (!on && i.checked) { const c = f.querySelector('.reasons input[value="class"]'); if (c) c.checked = true; const e = f.querySelector(".rsn-etc"); if (e) e.hidden = true; } };
const rsnMiss = (r, p) => { const x = document.getElementById(p + "-note"); if (!r || r.value !== "etc" || !x || x.value.trim()) return false; toast("기타 사유를 적어 주세요"); x.focus(); return true; };
const rsnNote = (r, p) => { const x = document.getElementById(p + "-note"); return r && r.value === "etc" && x ? x.value.trim() || null : null; };
// 정규 · 자율 훈련 댓글(2026-12-17): 정규 = kind 'train' · ref 날짜, 자율 = 'open' · 세션 id
const vcBoxHtml = (type, id) => `<div class="vote-cmt" id="vcBox" data-type="${type}" data-id="${esc(id)}">${vcHtml(type, id)}</div>`;
const cmtBtn = (type, id, date) => { const n = (state.vcCnt || {})[type + ":" + id] || 0; return `<button type="button" class="btn link small pr-link" data-act="vcopen" data-type="${type}" data-id="${esc(id)}" data-d="${date}">댓글${n ? " " + n : ""}</button>`; };
function openCmt(type, id, date) {
  const o = type === "open" ? openById(id) : null, v = vTgt(type, id), el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${esc(o ? openLabel(o) : v ? (type === "friendly" ? frName(v.opponent) : v.name) : tdLabel(infoOn(date)))}</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <p class="small muted">${longDate(parseD(date))}</p>${vcBoxHtml(type, id)}`;
  el.hidden = false; document.body.classList.add("noscroll"); vcLoad(type, id);
}
const vcTime = s => { const d = new Date(s); return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
function vcHtml(type, id) {
  const rows = VC.key === type + ":" + id ? VC.rows : null;
  const li = c => `<li><div class="vc-h"><b>${esc((playerOf(c.player_id) || {}).name || "")}</b><span class="small muted">${vcTime(c.created_at)}</span>${c.player_id === state.myPid ? `<button type="button" class="btn link small danger" data-act="vcdel" data-cid="${esc(c.id)}" data-type="${type}" data-id="${esc(id)}">삭제</button>` : ""}</div><p>${esc(c.body)}</p></li>`;
  return `<b class="vc-n">댓글${rows && rows.length ? " " + rows.length : ""}</b>${rows && rows.length ? `<ul class="vc-list">${rows.map(li).join("")}</ul>` : ""}
    ${state.myPid ? `<div class="vc-add"><input id="vc-in" maxlength="300" placeholder="댓글" aria-label="댓글" autocomplete="off"><button type="button" class="btn small" data-act="vcadd" data-type="${type}" data-id="${esc(id)}">등록</button></div>` : ""}`;
}
async function vcLoad(type, id) {
  const key = type + ":" + id;
  try { const r = await sb.from("vote_comments").select("id,kind,ref_id,player_id,body,created_at").eq("kind", type).eq("ref_id", id).order("created_at"); ok(r);
    VC.key = key; VC.rows = (r.data || []).filter(c => c.kind === type && c.ref_id === id).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))); } catch (e) { return; }
  if (VC.key === key) { (state.vcCnt = state.vcCnt || {})[key] = VC.rows.length; }
  const box = document.getElementById("vcBox");
  if (!box || box.dataset.type !== type || box.dataset.id !== id) return;
  const v = (document.getElementById("vc-in") || {}).value || ""; box.innerHTML = vcHtml(type, id); const inp = document.getElementById("vc-in"); if (inp) inp.value = v;
}
async function vcAdd(type, id) {
  const inp = document.getElementById("vc-in"), body = inp ? inp.value.trim() : "";
  if (!body || !state.myPid) return;
  try { ok(await sb.from("vote_comments").insert({ kind: type, ref_id: id, player_id: state.myPid, body })); inp.value = ""; await vcLoad(type, id); const l = document.querySelector("#vcBox .vc-list"); if (l) l.lastElementChild.scrollIntoView({ block: "nearest" }); } catch (e) { toast(failMsg(e)); }
}
/* ---------- 엔트리 (대회·교류전 명단) ---------- */
const entryOf = (kind, id) => state.entries[kind + ":" + id] || new Set();
function openEntry(kind, id) {
  let title = "", date = "";
  if (kind === "event") { const e = (state.events || []).find(x => x.id === id); if (e) { title = e.name; date = e.start; } }
  else for (const [d, fs] of Object.entries(state.friendlies)) { const f = fs.find(x => x.id === id); if (f) { title = `${frName(f.opponent)} · ${fmtKo(f)}`; date = d; } }
  const set = entryOf(kind, id), ps = sortedPlayers(), el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>엔트리</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <p class="small">${esc(title)}${date ? ` · ${longDate(parseD(date))}` : ""}</p>
    ${can("schedule") ? `<form class="f" id="entryForm" data-kind="${kind}" data-id="${esc(id)}"><div class="checks entry-list">${ps.map(p => `<label class="check"><input type="checkbox" value="${esc(p.id)}" ${set.has(p.id) ? "checked" : ""}> ${esc(p.name)} <span class="chip pos">${esc(posTxt(p))}</span>${absOf(p.id, date) ? ` <span class="chip warn">불참</span>` : ""}</label>`).join("")}</div>
      <div class="row"><button class="btn primary" type="submit">저장</button><span class="small muted" id="en-n">${set.size}명</span></div></form>`
    : set.size ? `<ul class="entry-names">${ps.filter(p => set.has(p.id)).map(p => `<li class="${p.id === state.myPid ? "me" : ""}">${esc(p.name)} <span class="chip pos">${esc(posTxt(p))}</span></li>`).join("")}</ul>` : emptyLine("엔트리 없음")}`;
  el.hidden = false; document.body.classList.add("noscroll");
}
/* ---------- 대회: 대회·교류전마다 엔트리(주전·후보) · 9인제 서브 타순표 ---------- */
const cupItems = from => {
  const t = iso(today()), out = []; from = from || dAdd(t, -45);
  for (const e of normEvents(events())) if (e.id && (e.kind === "major" || e.kind === "minor") && e.end >= from) out.push({ kind: "event", id: e.id, name: e.name, d: e.start, end: e.end, fmt: e.format || (/9인제/.test(e.name) ? "9" : "6"), fmtSet: !!e.format, when: evWhen(e) });
  for (const [d, fs] of Object.entries(state.friendlies)) if (d >= from) for (const f of fs) out.push({ kind: "friendly", id: f.id, name: frName(f.opponent), d, end: d, fmt: f.format === "9" ? "9" : "6", fmtSet: true, when: shortDate(parseD(d)) + (f.start ? " " + f.start : "") });
  return out.sort((a, b) => a.d.localeCompare(b.d));
};
const startersOf = (kind, id) => (state.starters || {})[kind + ":" + id] || new Set();
const cupState = () => state.cup || (state.cup = { key: null, set: 1, edit: false, lineups: {} });
// 대회 · 교류전 · 교내 대회 한 목록(2026-12-11): 다가오는 것 날짜순 → 지난 경기(최근 먼저). '+ 추가'에서 종류 고름
const CUP_ITEM_KO = { event: "대회", friendly: "교류전", campus: "교내 대회" };
function viewCup() {
  const C = cupState(), { t, from } = seasonRange(), items = cupItems(from < dAdd(t, -45) ? from : dAdd(t, -45));
  const cur = C.key && items.find(x => x.kind + ":" + x.id === C.key);
  if (cur) return cupPage(cur);
  const card = x => { if (x.kind === "campus") return `<button type="button" class="panel sc-card cup-card ${x.end < t ? "past" : ""}" data-act="cmpgo" data-id="${esc(x.id)}"><b>${esc(x.name)} <span class="chip">교내 대회</span></b><span class="small muted">${esc(x.when)}</span><span class="go">›</span></button>`;
    const en = entryOf(x.kind, x.id), st = startersOf(x.kind, x.id), vs = evVotesOf(x.kind, x.id), go = Object.values(vs).filter(v => v.going).length;
    return `<button type="button" class="panel sc-card cup-card ${x.end < t ? "past" : ""}" data-act="cupopen" data-k="${esc(x.kind + ":" + x.id)}"><b>${esc(x.name)} <span class="chip">${CUP_ITEM_KO[x.kind]}</span> <span class="chip">${x.fmt === "9" ? "9인제" : "6인제"}</span></b><span class="small muted">${esc(x.when)}${seeVotes() ? ` · 참 ${go}` : ""} · 엔트리 ${en.size}${st.size ? ` · 주전 ${st.size}` : ""}</span><span class="go">›</span></button>`; };
  const all = items.concat((state.cups || []).filter(c => c.end >= from).map(c => ({ kind: "campus", id: c.id, name: c.name, d: c.start, end: c.end, when: c.start === c.end ? shortDate(parseD(c.start)) : `${md(parseD(c.start))} – ${md(parseD(c.end))}` })));
  const up = all.filter(x => x.end >= t).sort((a, b) => a.d.localeCompare(b.d)), past = all.filter(x => x.end < t).sort((a, b) => b.d.localeCompare(a.d));
  const add = can("schedule") ? `<button class="btn add" type="button" data-act="cupadd">+ 추가</button>` : "";
  return `<section class="sec"><div class="sec-head"><h3>경기</h3>${add}</div>${up.length ? `<div class="boxes">${up.map(card).join("")}</div>` : emptyLine("다가오는 경기 없음")}</section>
    ${past.length ? `<section class="sec"><h3>지난 경기</h3><div class="boxes">${past.map(card).join("")}</div></section>` : ""}`;
}
// '+ 추가' → 대회 · 교류전 · 교내 대회 고르기
function openCupAdd() {
  const el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>추가</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <div class="role-list"><button type="button" class="role-opt" data-act="addform" data-f="tour"><b>대회</b></button><button type="button" class="role-opt" data-act="addform" data-f="friendly"><b>교류전</b></button><button type="button" class="role-opt" data-act="cmpform" data-f="cup"><b>교내 대회</b></button></div>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
async function cupLoadLineups(kind, id) {
  const C = cupState(), key = kind + ":" + id;
  try { const r = await sb.from("lineups").select("set_no,data").eq("kind", kind).eq("ref_id", id); C.lineups[key] = Object.fromEntries((r.data || []).map(x => [x.set_no, x.data || {}])); }
  catch (e) { C.lineups[key] = C.lineups[key] || {}; }
  if ((state.view === "cup" || state.view === "fr")) { state.dirty = false; render(); }
}
function cupPage(x) {
  { const g = lv().open ? lvGame() : null; if (g && g.ref_kind === x.kind && String(g.ref_id) === String(x.id)) return lvPage(x); } // 실시간 경기 분석 중인 경기
  const C = cupState(), key = x.kind + ":" + x.id, en = entryOf(x.kind, x.id), st = startersOf(x.kind, x.id), vs = evVotesOf(x.kind, x.id);
  const ps = sortedPlayers().filter(p => !p.military), edit = can("schedule") && C.edit;
  const mark = p => vs[p.id] ? (vs[p.id].going ? `<span class="chip ok">참</span>` : `<span class="chip warn">불참</span>`) : `<span class="chip">미응답</span>`;
  const order = p => (st.has(p.id) ? 0 : en.has(p.id) ? 1 : 2) * 10 + (vs[p.id] ? (vs[p.id].going ? 0 : 2) : 1);
  const sorted = ps.slice().sort((a, b) => order(a) - order(b) || (a.number ?? 999) - (b.number ?? 999));
  const entry = edit
    ? `<form class="f" id="cupEntryForm" data-kind="${x.kind}" data-id="${esc(x.id)}"><table class="cup-tbl"><thead><tr><th>엔트리</th><th>주전</th><th>선수</th><th></th></tr></thead><tbody>${sorted.map(p => `<tr><td><input type="checkbox" name="en" value="${esc(p.id)}" ${en.has(p.id) ? "checked" : ""}></td><td><input type="checkbox" name="st" value="${esc(p.id)}" ${st.has(p.id) ? "checked" : ""}></td><td><b>${pNo(p)}${esc(p.name)}</b> <span class="chip pos">${esc(posTxt(p))}</span></td><td>${mark(p)}</td></tr>`).join("")}</tbody></table>
      <div class="row"><button class="btn primary" type="submit">저장</button>${qpBtn()}<button class="btn danger" type="button" data-act="cupedit">취소</button></div></form>`
    : en.size ? `<div class="cup-en"><p><span class="cup-k">주전</span>${[...st].map(id => playerOf(id)).filter(Boolean).map(p => `<span class="chip cup-p ${p.id === state.myPid ? "me" : ""}">${pNo(p)}${esc(p.name)}</span>`).join("") || `<span class="small muted">미정</span>`}</p>
        <p><span class="cup-k">후보</span>${[...en].filter(id => !st.has(id)).map(id => playerOf(id)).filter(Boolean).map(p => `<span class="chip cup-p ${p.id === state.myPid ? "me" : ""}">${pNo(p)}${esc(p.name)}</span>`).join("") || `<span class="small muted">없음</span>`}</p></div>`
    : emptyLine("엔트리 없음");
  // 세트별 출전(교류전) · 서브 타순(9인제 대회) · 라인업(6인제 대회: 로테이션 시작 위치 + 교체 명단): 세트마다 따로
  const six = x.kind === "event" && x.fmt !== "9", needSets = x.kind === "friendly" || x.fmt === "9" || six;
  const nSets = SET_MAX; // 아마추어 경기는 3세트까지
  let sets = "";
  if (needSets) {
    const L = C.lineups[key];
    if (C.set > nSets) C.set = 1;
    if (!L) { cupLoadLineups(x.kind, x.id); sets = loaderHtml(true); }
    else {
      const d = L[C.set] || {}, tabs = `<div class="sc-row">${Array.from({ length: nSets }, (_, i) => i + 1).map(n => `<button type="button" class="chip sc-chip ${C.set === n ? "on" : ""}" data-act="cupset" data-v="${n}">${n}세트${(L[n] && (L[n].members || []).length) ? ` <span class="small">${L[n].members.length}</span>` : six && L[n] && L[n].lu ? " ✓" : ""}</button>`).join("")}${six && L[C.set] && L[C.set].lu ? `<button type="button" class="btn small" data-act="lu6print">인쇄</button>` : ""}${x.fmt === "9" ? `<button type="button" class="btn small" data-act="cupprint">인쇄</button>` : ""}</div>`;
      sets = tabs + (x.kind === "friendly" ? setMembers(x, d, can("schedule")) : "") + (x.fmt === "9" ? `<h4 class="cup-sub">서브 타순</h4>${serveSheet(x, d, can("schedule"))}` : "") + (six ? lineup6(x, d, L[C.set - 1], can("schedule")) : "");
    }
  }
  return `<section class="sec"><div class="row"><button class="btn link small back" type="button" data-act="cupback">목록</button></div>
    <div class="jp-head"><h2 class="dyn">${esc(x.name)}</h2><span class="small muted">${esc(x.when)} · ${x.fmt === "9" ? "9인제" : "6인제"}</span>${(f => f.length ? `<span class="ev-file-list">${f.map((y, i) => `<button type="button" class="btn link small" data-act="evfile" data-p="${esc(y.path)}">${esc(evFileLab(f, i))}</button>`).join("")}</span>` : "")(x.kind === "event" ? ((normEvents(events()).find(e => e.id === x.id) || {}).files || []) : [])}${(c => c || can("schedule") ? `<span class="ev-acts">${c}${can("schedule") ? `<button class="btn link small" type="button" data-act="edit${x.kind}" data-id="${esc(x.id)}">수정</button>` : ""}</span>` : "")(x.kind === "event" ? evCutBox(x.id) : "")}</div>
    <div class="panel">${vcInfo(x.kind, x.id) ? `<p class="vote-info">${esc(vcInfo(x.kind, x.id))}</p>` : ""}${voteBox(x.kind, x.id)}</div>
    <section class="panel sec"><div class="sec-head"><h3>엔트리</h3>${can("schedule") && !C.edit ? `<button class="btn small" type="button" data-act="cupedit">선정</button>` : ""}</div>${entry}</section>
    ${lvSection(x)}
    ${needSets ? `<section class="panel sec"><div class="sec-head"><h3>세트별 ${x.kind === "friendly" ? "출전" : six ? "라인업" : "서브 타순"}</h3></div>${sets}</section>` : ""}</section>`;
}
// 6인제 대회 라인업 (세트마다 내는 것): 로테이션 시작 위치 I~VI(I = 1번 자리 서브) · 리베로 2 · 교체 명단(컴포지션).
// 저장 = lineups.data.lu { slots: 자리 1~6 선수, lib: [리베로], bench: [교체] }. 안 낸 세트는 앞 세트 그대로, 처음이면 주전을 명단 포지션으로 자동 배치
// 실시간 기록의 SNU 자동 코트도 이걸 먼저 씀(lvDefLu)
const LU6_ROMAN = ["I", "II", "III", "IV", "V", "VI"];
function lu6Pool(x) { const en = entryOf(x.kind, x.id); return sortedPlayers().filter(p => !p.military && (!en.size || en.has(p.id))).sort((a, b) => (a.number ?? 999) - (b.number ?? 999)); }
function lu6Auto(x) {
  const st = startersOf(x.kind, x.id), pool = lu6Pool(x), ord = [...pool.filter(p => st.has(p.id)), ...pool.filter(p => !st.has(p.id))];
  const slots = lvAutoArrange(ord.filter(p => lvNormPos(p.pos) !== "L").map(p => ({ v: p.id, pos: lvNormPos(p.pos) }))).map(o => o.v || "");
  const lib = ord.filter(p => lvNormPos(p.pos) === "L").slice(0, 2).map(p => p.id);
  return { slots, lib, bench: pool.map(p => p.id).filter(id => !slots.includes(id) && !lib.includes(id)) };
}
function lineup6(x, d, prev, canEdit) {
  const saved = d.lu, src = saved || (prev && prev.lu) || lu6Auto(x), sl = src.slots || [], lib = src.lib || [], bench = new Set(src.bench || []);
  const nm = id => { const p = playerOf(id); return p ? `${pNo(p)}${p.name}` : ""; }, pos = id => { const p = playerOf(id); return p ? lvNormPos(p.pos) : ""; };
  if (!canEdit) {
    if (!saved) return emptyLine("미제출");
    const cell = z => `<div class="lu6-c"><span>${LU6_ROMAN[z - 1]}${z === 1 ? " 서브" : ""}</span><b>${esc(nm(sl[z - 1]))}</b><small>${esc(pos(sl[z - 1]))}</small></div>`;
    return `<div class="lu6"><span class="ct-netl">네트</span><div class="lu6-g">${[4, 3, 2, 5, 6, 1].map(cell).join("")}</div></div>
      <p><span class="cup-k">리베로</span>${lib.map(id => `<span class="chip cup-p">${esc(nm(id))}</span>`).join("") || `<span class="small muted">없음</span>`}</p>
      <p><span class="cup-k">교체</span>${[...bench].map(id => `<span class="chip cup-p">${esc(nm(id))}</span>`).join("") || `<span class="small muted">없음</span>`}</p>`;
  }
  const pool = lu6Pool(x), opt = (cur, blank) => `<option value="">${blank}</option>${pool.map(p => `<option value="${esc(p.id)}" ${cur === p.id ? "selected" : ""}>${esc(pNo(p) + p.name)} · ${esc(posAll(p).map(lvNormPos).join(" · "))}</option>`).join("")}`;
  const cell = z => `<div class="ct-lu-c"><span class="ct-lu-n">${LU6_ROMAN[z - 1]}${z === 1 ? " 서브" : ""}</span><select id="lu6-${z}" aria-label="${LU6_ROMAN[z - 1]} 자리">${opt(sl[z - 1], "선택")}</select></div>`;
  return `<form class="f" id="lu6Form" data-kind="${x.kind}" data-id="${esc(x.id)}">
      <div class="ct-lu"><span class="ct-netl">네트</span>${[4, 3, 2, 5, 6, 1].map(cell).join("")}</div>
      <div class="pair"><label class="fl">리베로 1<select id="lu6-l0">${opt(lib[0], "없음")}</select></label><label class="fl">리베로 2<select id="lu6-l1">${opt(lib[1], "없음")}</select></label></div>
      <h4 class="cup-sub">교체 명단</h4><div class="jp-chips cup-mem">${pool.map(p => `<label class="chip-check" ${sl.includes(p.id) || lib.includes(p.id) ? "hidden" : ""}><input type="checkbox" class="lu6-b" value="${esc(p.id)}" ${bench.has(p.id) ? "checked" : ""}><span>${pNo(p)}${esc(p.name)}</span></label>`).join("")}</div>
      <div class="row"><button class="btn primary small" type="submit">${cupState().set}세트 저장</button><button class="btn small" type="button" data-act="lu6auto">주전으로 다시</button></div></form>`;
}
// 코트 · 리베로로 고른 사람은 교체 명단에서 숨김(체크도 풂), 빠진 사람은 다시 보이고 교체로 체크
function lu6Sync() {
  const f = document.getElementById("lu6Form"); if (!f) return;
  const on = new Set([...f.querySelectorAll('select[id^="lu6-"]')].map(x => x.value).filter(Boolean));
  f.querySelectorAll(".lu6-b").forEach(c => { const l = c.closest("label"), was = l.hidden; l.hidden = on.has(c.value); if (l.hidden) c.checked = false; else if (was) c.checked = true; });
}
document.addEventListener("change", e => { if (e.target && e.target.closest && e.target.closest("#lu6Form") && e.target.tagName === "SELECT") lu6Sync(); });
function lu6Print() {
  const C = cupState(), x = cupItems().find(y => y.kind + ":" + y.id === C.key); if (!x) return;
  const lu = ((C.lineups[C.key] || {})[C.set] || {}).lu; if (!lu) return;
  const row = id => { const p = playerOf(id); return `<td class="c">${p && p.number != null ? p.number : ""}</td><td>${p ? esc(p.name) : ""}</td><td class="c">${p ? esc(lvNormPos(p.pos)) : ""}</td>`; };
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>라인업 · ${esc(x.name)} ${C.set}세트</title><style>
    body{font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif;margin:24px;color:#000}h1{font-size:15px;margin:0 0 8px}h2{font-size:13px;margin:14px 0 4px}
    table{border-collapse:collapse;width:320px}th,td{border:1px solid #000;padding:5px 6px;font-size:13px;height:20px}th{font-weight:600;text-align:center;white-space:nowrap}td.c{text-align:center}
    @media print{body{margin:10mm}}</style></head><body><h1>${esc(x.name)} · ${esc(x.when)} · ${C.set}세트 라인업 (서울대학교)</h1>
    <table><tr><th>자리</th><th>등번호</th><th>선수</th><th>포지션</th></tr>${lu.slots.map((id, i) => `<tr><th>${LU6_ROMAN[i]}${i === 0 ? " (서브)" : ""}</th>${row(id)}</tr>`).join("")}</table>
    <h2>리베로</h2><table>${(lu.lib || []).length ? lu.lib.map(id => `<tr>${row(id)}</tr>`).join("") : "<tr><td>없음</td></tr>"}</table>
    <h2>교체</h2><table>${(lu.bench || []).length ? lu.bench.map(id => `<tr>${row(id)}</tr>`).join("") : "<tr><td>없음</td></tr>"}</table>
    <script>window.onload=()=>window.print()<\/script></body></html>`;
  const w = window.open("", "_blank"); if (!w) { toast("팝업 차단됨"); return; }
  w.document.write(html); w.document.close();
}
// 교류전 세트별 출전: 6인제 6명 · 9인제 9명. 고르기 목록 = 그 교류전 투표 참(늦참 · 조퇴 포함, 엔트리가 있으면 엔트리 안에서)
// 이미 이 세트에 넣은 사람은 참이 아니어도 목록에 남음(빼고 저장하면 사라짐)
function setMembers(x, d, canEdit) {
  const need = x.fmt === "9" ? 9 : 6, en = entryOf(x.kind, x.id), mem = new Set(d.members || []), vs = evVotesOf(x.kind, x.id);
  const pool = sortedPlayers().filter(p => !p.military && (!en.size || en.has(p.id))).sort((a, b) => (a.number ?? 999) - (b.number ?? 999));
  const pick = sortedPlayers().filter(p => mem.has(p.id) || (!p.military && (!en.size || en.has(p.id)) && vs[p.id] && vs[p.id].going)).sort((a, b) => (a.number ?? 999) - (b.number ?? 999));
  if (!canEdit) return mem.size ? `<div class="jp-chips cup-mem">${pool.concat(sortedPlayers().filter(p => mem.has(p.id) && !pool.includes(p))).filter(p => mem.has(p.id)).map(p => `<span class="chip cup-p ${p.id === state.myPid ? "me" : ""}">${pNo(p)}${esc(p.name)}</span>`).join("")}</div>` : emptyLine("미정");
  return `<form class="f" id="setMemForm" data-kind="${x.kind}" data-id="${esc(x.id)}"><div class="jp-chips cup-mem">${pick.length ? pick.map(p => `<label class="chip-check"><input type="checkbox" value="${esc(p.id)}" ${mem.has(p.id) ? "checked" : ""}><span>${pNo(p)}${esc(p.name)}</span></label>`).join("") : `<span class="small muted">참 투표 없음</span>`}</div>
    <div class="row"><button class="btn primary small" type="submit">${cupState().set}세트 저장</button><span class="small muted" id="sm-n">${mem.size} / ${need}명</span></div></form>`;
}
// 서브 타순표: 팀명 · 코트 · 감독 · 코치 · 코치 · 주장 · 1~15번 (등번호 · 선수 · 체크)
function serveSheet(x, d, canEdit) {
  const en = entryOf(x.kind, x.id), mem = new Set(d.members || []), pool = sortedPlayers().filter(p => mem.size ? mem.has(p.id) : en.size ? en.has(p.id) : !p.military).sort((a, b) => (a.number ?? 999) - (b.number ?? 999));
  const rows = Array.from({ length: 15 }, (_, i) => (d.rows || [])[i] || {});
  const pname = id => { const p = playerOf(id); return p ? p.name : ""; };
  if (!canEdit && !rows.some(r => r.pid)) return emptyLine("미입력");
  if (!canEdit) return `<table class="ss-tbl"><tbody>
      <tr><th>팀명</th><td colspan="2">${esc(d.team || "서울대학교")}</td><th>코트</th><td>${esc(d.court || "")}</td></tr>
      ${[["감독", d.coachHead], ["코치", d.coach1], ["코치", d.coach2], ["주장", pname(d.captain)]].map(([k, v]) => `<tr><th>${k}</th><td colspan="4">${esc(v || "")}</td></tr>`).join("")}
      <tr class="ss-h"><th></th><th>등번호</th><th colspan="2">선수</th><th>체크</th></tr>
      ${rows.map((r, i) => { const p = playerOf(r.pid); return `<tr><th>${i + 1}</th><td class="num">${p && p.number != null ? p.number : ""}</td><td colspan="2">${p ? esc(p.name) : ""}</td><td>${r.chk ? "✓" : ""}</td></tr>`; }).join("")}</tbody></table>`;
  const opt = (cur, blank = "—") => `<option value="">${blank}</option>${pool.map(p => `<option value="${esc(p.id)}" ${cur === p.id ? "selected" : ""}>${pNo(p)}${esc(p.name)}</option>`).join("")}`;
  return `<form class="f" id="serveForm" data-kind="${x.kind}" data-id="${esc(x.id)}"><table class="ss-tbl"><tbody>
      <tr><th>팀명</th><td colspan="2"><input id="ss-team" maxlength="30" value="${esc(d.team || "서울대학교")}"></td><th>코트</th><td><input id="ss-court" maxlength="10" value="${esc(d.court || "")}"></td></tr>
      <tr><th>감독</th><td colspan="4"><input id="ss-head" maxlength="20" value="${esc(d.coachHead || "")}"></td></tr>
      <tr><th>코치</th><td colspan="4"><input id="ss-c1" maxlength="20" value="${esc(d.coach1 || "")}"></td></tr>
      <tr><th>코치</th><td colspan="4"><input id="ss-c2" maxlength="20" value="${esc(d.coach2 || "")}"></td></tr>
      <tr><th>주장</th><td colspan="4"><select id="ss-cap">${opt(d.captain)}</select></td></tr>
      <tr class="ss-h"><th></th><th>등번호</th><th colspan="2">선수</th><th>체크</th></tr>
      ${rows.map((r, i) => { const p = playerOf(r.pid); return `<tr><th>${i + 1}</th><td class="num ss-no">${p && p.number != null ? p.number : ""}</td><td colspan="2"><select class="ss-p" data-i="${i}">${opt(r.pid)}</select></td><td><input type="checkbox" class="ss-chk" data-i="${i}" ${r.chk ? "checked" : ""}></td></tr>`; }).join("")}
    </tbody></table><div class="row"><button class="btn primary" type="submit">${C_SET_LABEL()}</button></div></form>`;
}
const C_SET_LABEL = () => `${cupState().set}세트 저장`;
function cupPrint() {
  const C = cupState(), x = cupItems().find(y => y.kind + ":" + y.id === C.key); if (!x) return;
  const d = (C.lineups[C.key] || {})[C.set] || {}, rows = Array.from({ length: 15 }, (_, i) => (d.rows || [])[i] || {});
  const cap = playerOf(d.captain);
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>서브 타순 · ${esc(x.name)} ${C.set}세트</title><style>
    body{font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif;margin:24px;color:#000}
    h1{font-size:15px;margin:0 0 8px}table{border-collapse:collapse;width:300px}th,td{border:1px solid #000;padding:5px 6px;font-size:13px;height:20px}
    th{font-weight:600;text-align:center;white-space:nowrap}td.c{text-align:center}.foot td{font-size:11px;color:#333}
    @media print{body{margin:10mm}}</style></head><body><h1>${esc(x.name)} · ${esc(x.when)} · ${C.set}세트</h1>
    <table><tr><th>팀명</th><td colspan="2">${esc(d.team || "서울대학교")}</td><th>코트</th><td class="c">${esc(d.court || "")}</td></tr>
    <tr><th>감독</th><td colspan="4">${esc(d.coachHead || "")}</td></tr><tr><th>코치</th><td colspan="4">${esc(d.coach1 || "")}</td></tr><tr><th>코치</th><td colspan="4">${esc(d.coach2 || "")}</td></tr>
    <tr><th>주장</th><td colspan="4">${cap ? esc(cap.name) : ""}</td></tr>
    <tr><th></th><th>등번호</th><th colspan="2">선수명</th><th>체크</th></tr>
    ${rows.map((r, i) => { const p = playerOf(r.pid); return `<tr><th>${i + 1}</th><td class="c">${p && p.number != null ? p.number : ""}</td><td colspan="2">${p ? esc(p.name) : ""}</td><td class="c">${r.chk ? "✓" : ""}</td></tr>`; }).join("")}
    <tr class="foot"><td colspan="5">경기부</td></tr></table><script>window.onload=()=>window.print()<\/script></body></html>`;
  const w = window.open("", "_blank"); if (!w) { toast("팝업 차단됨"); return; }
  w.document.write(html); w.document.close();
}
/* ---------- 출석 투표 마감 (2026-12-08): 그 주(월–일) 정규 훈련 불참 · 자율 훈련 투표는 전주 일요일 23:59 마감
 * 마감 뒤 바꾸면 사유를 남김(vote_late) → 훈련 담당 · 부주장 · 관리자 홈 '할 일' (DB 트리거 vote_late_guard 가 같은 규칙으로 막음) */
const openById = id => Object.values(state.opens).flat().find(x => x.id === id) || null;
// 정규 훈련 날이 마감 뒤에 생기면(빨간 날 그날 시간 · 대회 전 필참 대회를 늦게 올림) 자율 훈련처럼 만든 뒤 24시간과 시작 중 빠른 때 (DB private.vote_due 같음, 2026-12-20)
function tvMade(date) {
  const c = [];
  if (holidayOn(date) && state.ptimes[date] && state.ptimes[date].created) c.push(state.ptimes[date].created);
  if (infoOn(date).vacMust) for (const e of state.events || []) if (e.created && (e.kind === "major" || e.kind === "minor") && dAdd(e.start, -7 * (e.must ?? 2)) <= date && date <= ((e.full && e.full.end) || e.end || e.start)) c.push(e.created);
  return c.length ? c.map(x => new Date(x)).sort((a, b) => b - a)[0] : null;
}
function voteDue(date, open) {
  if (open && open.due) return new Date(open.due); // 만든 사람이 정한 마감(open_sessions.vote_due), 비우면 아래 기본
  const w = new Date(mondayOf(date) + "T00:00:00+09:00");
  if (!open) { const mk = tvMade(date); if (!mk || mk < w) return w;
    const st = /^\d{2}:\d{2}$/.test(teamTimeOn(date).start || "") ? teamTimeOn(date).start : "18:00";
    return new Date(Math.min(mk.getTime() + 864e5, new Date(`${date}T${st}:00+09:00`).getTime())); }
  if (open.joint || !open.created || new Date(open.created) < w) return w; // 합동 자율 훈련은 정규 훈련처럼
  const m = /^(\d{1,2}):(\d{2})/.exec(open.start || ""), st = new Date(`${date}T${m ? m[1].padStart(2, "0") + ":" + m[2] : "23:59"}:00+09:00`);
  return new Date(Math.min(new Date(open.created).getTime() + 864e5, st.getTime()));
}
const voteLate = (date, open) => date >= iso(today()) && Date.now() >= voteDue(date, open).getTime();
const dueTxt = (date, open) => { const d = new Date(voteDue(date, open).getTime() - (open && open.due ? 0 : 6e4)); return `마감 ${d.getMonth() + 1}/${d.getDate()} (${DOW_KO[d.getDay()]}) ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
/* 교류전 · 대회 · 팀 행사 투표 마감(2026-12-17): 만든 사람이 정함(friendlies · events.vote_due, 없으면 마감 없음)
 * 마감 뒤 바꾸면 정규 훈련처럼 사유(vote_late kind friendly · event) → attend 알림 · 홈 확인 사항 (DB 트리거 ev_vote_late_guard) */
const dueFmt = (d, short) => `마감 ${d.getMonth() + 1}/${d.getDate()}${short ? "" : ` (${DOW_KO[d.getDay()]})`} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const vDate = (type, id) => { if (type === "friendly") { for (const [d, fs] of Object.entries(state.friendlies || {})) if (fs.some(x => x.id === id)) return d; return null; } const e = type === "event" ? evById(id) : null; return e ? e.start : null; };
const vEnd = (type, id) => { const e = type === "event" ? evById(id) : null; return e ? (e.full ? e.full.end : e.end) || e.start : vDate(type, id); };
const evDue = (type, id) => { const x = (type === "friendly" || type === "event") && vTgt(type, id); return x && x.due ? new Date(x.due) : null; };
const evDueLate = (type, id) => { const d = evDue(type, id), e = vEnd(type, id); return !!d && !!e && e >= iso(today()) && Date.now() >= d.getTime(); };
const evDueHtml = (type, id) => { const d = evDue(type, id); if (!d) return "";
  return evDueLate(type, id) ? `<p class="vote-due late">${LOCK_SVG}${dueFmt(d)}</p><label class="fl late-why">변경 사유<input id="vt-late" maxlength="200"></label>` : `<p class="vote-due">${dueFmt(d)}</p>`; };
async function evLateLog(type, id, what, mode) {
  if (!evDueLate(type, id)) return true;
  const el = document.getElementById("vt-late"), reason = el ? el.value.trim() : "";
  if (!reason) { toast("변경 사유를 적어 주세요"); if (el) el.focus(); return null; }
  ok(await sb.from("vote_late").insert({ player_id: state.myPid, kind: type, date: vDate(type, id), ref_id: id, what, mode: mode || null, reason }));
  return true;
}
const evWhat = (prev, going) => !prev || prev.going !== going ? (going ? "in" : "out") : "edit";
// 일정 창 투표 마감 칸: 날짜 · 시각 + N일 버튼. 새로 만들 땐 경기 날짜에 맞춰 기본값(교류전 · 팀 행사 3일, 대회 경기 7일 전)
// 투표 마감 칸 = 날짜 + 시각 두 칸(앱 달력 · 시간 고르기), 값은 "YYYY-MM-DDTHH:MM"(시각 비우면 23:59)
const dueSetV = v => { const d = document.getElementById("vt-due-d"), t = document.getElementById("vt-due-t"); if (d) d.value = v ? v.slice(0, 10) : ""; if (t) t.value = v ? v.slice(11, 16) : ""; };
const dueGetV = () => { const d = document.getElementById("vt-due-d"), t = document.getElementById("vt-due-t"); return d && d.value ? `${d.value}T${(t && t.value) || "23:59"}` : ""; };
const dtLocal = d => `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dueEnd = n => { const d = addDays(today(), n); d.setHours(23, 59, 0, 0); return d; };
function dueAuto() {
  const el = document.getElementById("vt-due-d"), f = el && el.closest("form"); if (!el || el.dataset.touched) return;
  if (f.id === "openForm") { // 자율 훈련: 비우거나 안 바꾸면 기본 마감(그 주 전 일요일 23:59, 늦게 만들면 24시간)
    const od = document.getElementById("op-date").value;
    return dueSetV(od ? dtLocal(new Date(voteDue(od, { created: f.dataset.created || new Date().toISOString(), start: document.getElementById("op-s").value, joint: !!f.dataset.joint }).getTime() - 6e4)) : "");
  }
  const tour = f.dataset.tour, start = (document.getElementById(f.id === "friendlyForm" ? "fr-date" : "ev-start") || {}).value;
  if (!start || (f.id === "eventForm" && !tour && document.getElementById("ev-kind").value !== "party")) { dueSetV(""); return; }
  const cap = new Date(dAdd(start, -1) + "T23:59:00+09:00"), now = Date.now();
  let d = tour ? new Date(dAdd(start, -7) + "T23:59:00+09:00") : dueEnd(3);
  if (tour && d.getTime() <= now) d = dueEnd(3);
  if (d > cap) d = cap;
  dueSetV(d.getTime() > now ? dtLocal(d) : "");
}
function dueSync() { const f = document.getElementById("eventForm"), box = f && !f.dataset.tour && f.querySelector(".vdue"); if (box) box.hidden = document.getElementById("ev-kind").value !== "party"; }
document.addEventListener("change", e => { const x = e.target; if (!x) return; if (x.id === "vt-due-d" || x.id === "vt-due-t") { document.getElementById("vt-due-d").dataset.touched = "1"; const t = document.getElementById("vt-due-t"); if (x.id === "vt-due-d" && x.value && t && !t.value) t.value = "23:59"; } if (x.id === "op-date" || x.id === "op-s") { dueAuto(); if (x.id === "op-date") document.getElementById("vt-due-d").max = x.value || ""; } if (["fr-date", "ev-start", "ev-kind"].includes(x.id)) { dueSync(); dueAuto(); const d = document.getElementById("vt-due-d"); if (d && x.id !== "ev-kind") d.max = x.value || ""; } });
// 저장 전 확인: 마감은 경기 시작 전, 새로 만들 땐 지금 뒤
function dueRead(start, t, isNew) {
  const v = dueGetV(), box = document.querySelector(".vdue");
  if (!v || (box && box.hidden)) return { due: null };
  const d = new Date(v);
  if (isNaN(d)) return { err: "투표 마감을 확인해 주세요" };
  if (d > new Date(`${start}T${t || "23:59"}:00+09:00`)) return { err: `투표 마감이 ${document.getElementById("openForm") ? "훈련" : "경기"} 시작보다 늦음` };
  if (isNew && d.getTime() <= Date.now()) return { err: "투표 마감이 이미 지남" };
  return { due: d.toISOString() };
}
const PIN_SVG = '<svg class="nt-pin" viewBox="0 0 24 24" role="img" aria-label="고정"><path d="M9 3h6l-1 6 4 4v2h-5v6l-1 1-1-1v-6H6v-2l4-4z"/></svg>';
const MORE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
// 공지 ⋯ → 아래 창(고정 · 삭제)
function openNoticeMenu(id) {
  const n = state.notices.find(x => String(x.id) === String(id)); if (!n) return;
  const el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${esc(n.title)}</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <div class="act-list"><button type="button" data-act="ntpin" data-id="${esc(n.id)}" data-p="${n.pinned ? "0" : "1"}">${n.pinned ? "고정 풀기" : "맨 위에 고정"}</button><button type="button" class="danger" data-act="ntdel" data-id="${esc(n.id)}">삭제</button></div>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
const LOCK_SVG = '<svg class="lk" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
// 창 안: 마감 시각 한 줄, 마감 뒤엔 사유 칸(필수)
const dueHtml = (date, open, id) => voteLate(date, open)
  ? `<p class="vote-due late">${LOCK_SVG}${dueTxt(date, open)}</p><label class="fl late-why">변경 사유<input id="${id}" maxlength="200"></label>`
  : `<p class="vote-due">${dueTxt(date, open)}</p>`;
// 마감 뒤 변경: 사유 먼저 남기고(없으면 null = 멈춤) 그다음 투표를 씀
async function lateLog(kind, date, ref, what, inputId, given, mode) {
  const open = kind === "open" ? openById(ref) : null;
  if (!voteLate(date, open)) return true;
  const el = document.getElementById(inputId), reason = String(given ?? (el ? el.value : "")).trim();
  if (!reason) { toast("변경 사유를 적어 주세요"); if (el) el.focus(); return null; }
  ok(await sb.from("vote_late").insert({ player_id: state.myPid, kind, date, ref_id: ref || null, what, mode: mode || null, reason }));
  return true;
}
const absBtn = (date, a, pp) => { const lk = voteLate(date) ? " locked" : "", ic = lk ? LOCK_SVG : "";
  if (!a && !pp && tvOn(date)) return tinOf(state.myPid, date) ? `<span class="chip ok">참</span><button class="btn link small${lk}" type="button" data-act="absopen" data-date="${date}">${ic}수정</button>` : `<button class="btn small vote-btn primary${lk}" type="button" data-act="absopen" data-date="${date}">${ic}투표</button>`;
  if (!a && pp) return `<span class="chip ok part">${PART[pp.mode]} ${esc(pp.at)}</span><button class="btn link small${lk}" type="button" data-act="absopen" data-date="${date}">${ic}수정</button>`;
  return a ? `<span class="chip warn">불참</span><button class="btn link small${lk}" type="button" data-act="absopen" data-date="${date}">${ic}수정</button>` : `<button class="btn small vote-btn${lk}" type="button" data-act="absopen" data-date="${date}">${ic}불참 · 늦참</button>`; };
const LATE_WHAT = { out: "불참", in: "참석", edit: "수정" };
const lateOf = (pid, date) => (state.late || []).some(x => x.pid === pid && x.date === date);
const lateChip = (pid, date) => lateOf(pid, date) ? ` <span class="chip warn late-c">마감 후</span>` : "";
// 훈련 담당 · 부주장 · 관리자 · 주장 홈 '확인 사항': 마감 후 변경 줄 + [확인]
const lateNew = () => (state.late || []).filter(x => !x.seen && x.date >= iso(addDays(today(), -14))); // 확인 사항은 최근 2주만(출석률용으로 시즌 전체를 받음)
function lateCheckHtml() {
  if (!can("attend")) return "";
  const l = lateNew(), nr = nrNew();
  return l.length || nr.length ? `<section class="panel late-box"><div class="mv-head"><h3>확인 사항</h3><span class="chip warn">${l.length + nr.length}</span><button class="btn add" type="button" data-act="lateseen">${l.length + nr.length > 1 ? "모두 확인" : "확인"}</button></div><ul class="late-list">${nr.map(nrRow).join("")}${l.map(lateRow).join("")}</ul></section>` : "";
}
/* 마감 지난 미응답(2026-12-19 사용자: 미응답은 불참과 따로 집계 — 투표 안 한 잘못): 정규 훈련(TV_FROM부터) · 교류전 · 대회 · 팀 행사(마감 있는 것)
 * 최근 2주 ~ 이번 주, 일정마다 한 줄(미응답 N + 이름). [확인]은 이 기기에만 기억(localStorage, 일정 + 인원 수 — 새로 빠진 사람 생기면 다시 뜸) */
const nrSeen = () => state.nrSeen || [];
function nrAll() {
  const t = iso(today()), from = [dAdd(t, -14), TV_FROM, ATT_FROM()].sort().at(-1), now = Date.now(), ps = activePlayers(), out = [];
  const add = (key, d, name, pids) => { if (pids.length) out.push({ key, d, name, pids }); };
  const inOn = (p, d) => !p.joined || p.joined <= d;
  for (let d = from; d <= dAdd(t, 7); d = dAdd(d, 1)) { const i = infoOn(d); if (i.slot !== "team" || i.teamOff || now < voteDue(d).getTime()) continue;
    add("abs:" + d, d, "정규 훈련", ps.filter(p => inOn(p, d) && tvCur(p.id, d) === "").map(p => p.id)); }
  // 마감을 안 정한 교류전 · 대회는 경기 시작이 마감(출석률 미응답과 같은 기준, 2026-12-20)
  const at = (d, t) => new Date(`${d}T${/^\d{2}:\d{2}$/.test(t || "") ? t : "00:00"}:00+09:00`).getTime();
  for (const [d, fs] of Object.entries(state.friendlies || {})) for (const f of fs) if (f.id && d >= from && now >= (f.due ? new Date(f.due).getTime() : at(d, f.start))) {
    const v = evVotesOf("friendly", f.id); add("friendly:" + f.id, d, frName(f.opponent), ps.filter(p => inOn(p, d) && frIn(f, p.id) && !v[p.id]).map(p => p.id)); }
  for (const e of events()) if (e.id && ["major", "minor", "party"].includes(e.kind) && ((e.full && e.full.end) || e.end || e.start) >= from && now >= (e.due ? new Date(e.due).getTime() : at(e.start, e.t1))) {
    const v = evVotesOf("event", e.id); add("event:" + e.id, e.start, e.name, ps.filter(p => inOn(p, e.start) && frIn(e, p.id) && !v[p.id]).map(p => p.id)); }
  return out.sort((a, b) => a.d.localeCompare(b.d));
}
const nrNew = () => { const s = new Set(nrSeen()); return nrAll().filter(x => !s.has(x.key + "#" + x.pids.length)); };
// 이름은 칩을 눌러야(2026-12-20): 정규 훈련 = 참석 명단 창, 교류전 · 대회 · 팀 행사 = 투표 창 명단
const nrRow = x => { const [k, id] = x.key.split(":"), act = k === "abs" ? `data-act="attwho" data-d="${esc(x.d)}"` : `data-act="voteopen" data-type="${esc(k)}" data-id="${esc(id)}"`;
  return `<li class="nr-row"><button type="button" ${act}><span class="nr-t"><b>${esc(x.name)}</b><span class="small muted">${shortDate(parseD(x.d))}</span></span><span class="nr-n">미응답 ${x.pids.length}</span></button></li>`; };
const lateRow = x => { const p = playerOf(x.pid), o = x.kind === "open" ? openById(x.ref) : null, at = new Date(x.at), ev = x.kind === "friendly" ? frById(x.ref) : x.kind === "event" ? evById(x.ref) : null;
    return `<li><div class="lt-h"><b>${esc(p ? p.name : "")}</b><span class="chip ${x.what === "in" || x.mode ? "ok" : "warn"}">${PART[x.mode] || LATE_WHAT[x.what] || ""}</span><span class="small muted">${shortDate(parseD(x.date))} ${esc(o ? openLabel(o) : ev ? (x.kind === "friendly" ? frName(ev.opponent) : ev.name) : x.kind === "abs" ? "정규 훈련" : "")} · 마감 후 변경</span></div><p class="small">${esc(x.reason)}</p><p class="small muted">${md(at)} ${pad(at.getHours())}:${pad(at.getMinutes())}</p></li>`; };
// 참석 인원 누르면: 참석 · 불참(사유) · 미응답(자율 훈련) 명단
function openAttWho(date, oid) {
  const ps = sortedPlayers().filter(p => !p.military), el = document.getElementById("sheet"), o = oid ? openById(oid) : null;
  let go, no, none = [];
  if (o) { go = ps.filter(p => o.votes[p.id] === true).map(p => [p, null, (o.part || {})[p.id]]); no = ps.filter(p => o.votes[p.id] === false).map(p => [p]); none = ps.filter(p => o.votes[p.id] === undefined).map(p => [p]); }
  else { go = ps.filter(p => tvGo(p, date)).map(p => [p, null, partOf(p.id, date)]); no = ps.map(p => [p, absOf(p.id, date)]).filter(([, a]) => a); none = ps.filter(p => !absOf(p.id, date) && !tvGo(p, date)).map(p => [p]); }
  const grp = (cls, lab, l) => l.length ? `<div class="who-g ${cls}"><b>${lab} ${l.length}</b><div>${l.map(([p, a, x]) => `<span class="who-c">${esc(p.name)}${x ? `<small>${esc(partTxt(x))}${whyTxt(x) ? " · " + esc(whyTxt(x)) : ""}</small>` : ""}${a && can("attend") && (a.reason || a.note) ? `<small>${esc(ABS_REASONS[a.reason] || "")}${a.note ? " · " + esc(a.note) : ""}</small>` : ""}${can("attend") && lateOf(p.id, date) ? `<small>마감 후</small>` : ""}</span>`).join("")}</div></div>` : "";
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${esc(o ? openLabel(o) : tdLabel(infoOn(date)))}</h3><span class="row">${o && can("attend") ? `<button class="btn link small" type="button" data-act="openedit" data-id="${esc(o.id)}">수정</button>` : ""}<button class="btn link" type="button" data-act="sheetclose">닫기</button></span></div>
    <p class="small muted">${longDate(parseD(date))}</p><div class="vote-who">${grp("go", "참석", go)}${grp("no", "불참", no)}${grp("none", "미응답", none)}${(() => { const gs = o ? jointOther(o).filter(x => x.going).map(x => ({ name: x.name, pos: x.team === "women" ? "여" : "남", start: null, x })) : (state.guestList || {})[date] || []; return gs.length ? `<div class="who-g go"><b>${o ? "다른 팀" : esc(state.guest ? state.guest.team.label : "다른 팀")} ${gs.length}</b><div>${gs.map(x => `<span class="who-c">${esc(x.name)}${x.pos || x.start || (x.x && x.x.mode) ? `<small>${[x.pos, x.start ? guestTime(x) : "", x.x && x.x.mode ? partTxt(x.x) : ""].filter(Boolean).map(esc).join(" · ")}</small>` : ""}</span>`).join("")}</div></div>` : ""; })()}</div>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
function openAbsent(date, pick) {
  const i = infoOn(date), a = absOf(state.myPid, date) || partOf(state.myPid, date), tv = tvOn(date), m = pick || (a ? a.mode || "out" : tv && tinOf(state.myPid, date) ? "in" : tv ? "" : "out"), el = document.getElementById("sheet");
  const mb = (k, l) => `<label><input type="radio" name="abs-m" value="${k}" ${m === k ? "checked" : ""}><span class="${k === "out" ? "no" : k === "in" ? "go" : "part"}">${l}</span></label>`;
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${tv ? "정규 훈련 투표" : "출석 변경"}</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <p class="small">${longDate(parseD(date))} · ${esc(tdLabel(i))}</p>${dueHtml(date, null, "abs-late")}
    <form class="f" id="absForm" data-date="${esc(date)}">
      <div class="vote-pick ${tv ? "four" : "three"}" role="radiogroup" aria-label="${tv ? "참 · " : ""}늦참 · 조퇴 · 불참">${tv ? mb("in", "참") : ""}${mb("late", "늦참")}${mb("early", "조퇴")}${mb("out", "불참")}</div>
      <label class="fl abs-time" ${m === "late" || m === "early" ? "" : "hidden"}><span>${m === "early" ? "조퇴 시각" : "도착 시각"}</span><input type="time" id="abs-t"${spanAttr(partSpan("abs", null, date))} value="${esc(a && a.at || "")}"></label>
      <div class="abs-rsn" ${m === "in" || !m ? "hidden" : ""}>${rsnHtml("abs", a ? a.reason : "", a ? a.note : "")}</div>
      <div class="row"><button class="btn primary" type="submit">${a || tinOf(state.myPid, date) ? "저장" : "내기"}</button></div>
    </form>${vcBoxHtml("train", date)}`;
  if (a && !tv) addDelZone(`data-act="absdel" data-date="${esc(date)}"`, `${PART[m] || "불참"} 취소`);
  el.querySelector("#absForm").addEventListener("change", e => { if (e.target.name !== "abs-m") return; const t = el.querySelector(".abs-time"); t.hidden = e.target.value === "out" || e.target.value === "in"; el.querySelector(".abs-rsn").hidden = e.target.value === "in"; t.querySelector("span").textContent = e.target.value === "early" ? "조퇴 시각" : "도착 시각"; });
  el.hidden = false; document.body.classList.add("noscroll"); vcLoad("train", date);
}
// 교류전 (관리자가 추가 · 모두 봄)
/* ---------- 운동 설명 · 타이머 ---------- */
const timer = { total: 0, left: 0, running: false, startAt: 0, base: 0, h: null };
const fmtT = s => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;
function beep() {
  try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; o.connect(g); g.connect(a.destination); g.gain.value = 0.2; o.start(); o.stop(a.currentTime + 0.5); } catch (e) {}
  try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {}
}
function timerDraw() {
  const el = document.getElementById("t-time"); if (!el) return;
  const v = timer.total ? timer.left : timer.base + (timer.running ? (Date.now() - timer.startAt) / 1000 : 0);
  el.textContent = fmtT(Math.max(0, timer.total ? Math.ceil(v) : Math.floor(v)));
  document.getElementById("t-go").textContent = timer.running ? "멈춤" : "시작";
  document.getElementById("t-mode").textContent = timer.label || "";
}
function timerTick() {
  if (!timer.running) return;
  if (timer.total) {
    timer.left = Math.max(0, timer.base - (Date.now() - timer.startAt) / 1000);
    if (timer.left <= 0) { timer.running = false; clearInterval(timer.h); beep(); }
  }
  timerDraw();
}
function timerToggle() {
  if (timer.running) { timer.base = timer.total ? timer.left : timer.base + (Date.now() - timer.startAt) / 1000; timer.running = false; clearInterval(timer.h); }
  else { if (timer.total && timer.left <= 0) timer.left = timer.total; timer.base = timer.total ? timer.left : timer.base; timer.startAt = Date.now(); timer.running = true; timer.h = setInterval(timerTick, 200); }
  timerDraw();
}
function timerSet(sec) { clearInterval(timer.h); Object.assign(timer, { total: sec, left: sec, running: false, base: 0 }); timerDraw(); }
// 진행 중에도 남은 시간을 더하고 뺌
function timerAdd(d) {
  timer.total = Math.max(5, timer.total + d);
  if (timer.running) timer.base = Math.max(1, timer.base + d);
  timer.left = Math.max(0, timer.left + d);
  timerDraw();
}
// 기본 시간: 처방에 시간이 있으면 그 시간, 없으면 세트 사이 휴식(설명의 '세트 간 N분'), 그것도 없으면 60초
function defaultSeconds(rx, cue) {
  const s = exSeconds(rx);
  if (s) return [s, "운동 시간"];
  const m = String(cue || "").match(/세트 간\s*(\d+)\s*(분|초)/);
  if (m) return [Number(m[1]) * (m[2] === "분" ? 60 : 1), "세트 사이 휴식"];
  return [60, "세트 사이 휴식"];
}
// 무게 기준(2026-12-11): 세트 기록 대신 1RM 또는 평소 무게 × 회를 한 번 넣으면 처방 무게를 계산하고 2주마다 올림
const liftName = n => baseName(n).slice(0, 80);
function baseHtml(name) {
  const ctx = state.planCtx;
  if (!ctx || !isLoadable(name)) return "";
  const nm = liftName(name), b = liftBase(ctx.pid, iso(today()))[nm], one = b && Number(b.reps) === 1;
  const e = b ? Math.round(progE(b, nm, ctx.date)) : null;
  return `<form class="bw-form" id="baseForm" data-pid="${esc(ctx.pid)}" data-name="${esc(nm)}">
    <div class="bw-head"><b>무게 기준</b>${e ? `<span class="num">1RM 약 ${e}kg</span>` : ""}</div>
    <div class="bw-kind" role="radiogroup" aria-label="기준 종류"><label><input type="radio" name="bw-k" value="work" ${one ? "" : "checked"}><span>평소 무게</span></label><label><input type="radio" name="bw-k" value="one" ${one ? "checked" : ""}><span>1RM</span></label></div>
    <div class="bw-row">
      <label>무게 (kg)<input type="number" id="bw-kg" inputmode="decimal" step="0.5" min="1" max="400" value="${b ? esc(b.kg) : ""}" required></label>
      <label class="bw-reps">회<input type="number" id="bw-reps" inputmode="numeric" min="2" max="20" value="${b && !one ? esc(b.reps) : ""}"></label>
      <button class="btn primary" type="submit">저장</button>
    </div>
  </form>`;
}
// 무게 한곳에: 앞으로 2주 처방에 나오는 무게 운동 → 누르면 운동 창(기준 넣기)
function openWeights(pid) {
  const p = playerOf(pid); if (!p) return;
  const t = iso(today()), seen = new Map(), base = liftBase(pid, t);
  for (let i = 0; i < 14; i++) { let pl; try { pl = planOn(p, dAdd(t, i)); } catch (e) { continue; } for (const b of pl.blocks) for (const x of b.items) if (isLoadable(x.name) && !seen.has(liftName(x.name))) seen.set(liftName(x.name), x); }
  state.planCtx = { pid, date: t };
  const el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>무게 기준</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    ${seen.size ? `<ul class="rows wt-list">${[...seen].map(([nm, x]) => { const b = base[nm]; return `<li class="tap" data-act="ex" data-n="${esc(x.name)}" data-r="${esc(x.rx ?? "")}" data-c="${esc(x.cue || "")}" role="button" tabindex="0"><div class="nm">${esc(nm)}</div><div class="rx num">${b ? `1RM 약 ${Math.round(progE(b, nm, t))}kg` : "—"}</div></li>`; }).join("")}</ul>` : `<p class="small muted">무게 운동 없음</p>`}`;
  el.hidden = false; document.body.classList.add("noscroll");
}
async function saveBaseFrom(f) {
  const btn = f.querySelector('button[type="submit"]'); btn.disabled = true;
  const one = f.querySelector('input[name="bw-k"]:checked').value === "one", reps = one ? 1 : num("bw-reps");
  if (!one && !(reps >= 2)) { toast("회 입력"); btn.disabled = false; return; }
  const row = { player_id: f.dataset.pid, date: iso(today()), name: f.dataset.name, lift: liftKey(f.dataset.name), kg: num("bw-kg"), reps, rir: 0 };
  try {
    const w = await dbWrite("lift_sets", "insert", row);
    (state.lifts[row.player_id] = state.lifts[row.player_id] || []).push({ ...row, id: w.queued ? "q" : undefined, author: state.session.user.id });
    toast("저장됨"); closeSheet(); state.dirty = false; render();
  } catch (e) { toast(failMsg(e)); }
  finally { btn.disabled = false; }
}
// 핸드스탠드 단계: 측정 대신 운동 창에서 본인이 올림 (프로그램이 그 단계로 나옴)
function hsStageHtml(name) {
  const c = state.planCtx;
  if (!c || !/핸드스탠드|휠배로|파이크 홀드/.test(name) || /대신/.test(name)) return "";
  const cur = (latest(c.pid) || {}).hsStage || 1;
  return `<form class="f hs-form" id="hsForm" data-pid="${esc(c.pid)}"><div class="row"><label class="fl">내 핸드스탠드 단계<select id="hs-st">${HS_STAGES.slice(1).map((l, i) => `<option value="${i + 1}" ${i + 1 === cur ? "selected" : ""}>${i + 1}단계 · ${esc(l)}</option>`).join("")}</select></label><button class="btn" type="submit">바꾸기</button></div></form>`;
}
function openSheet(name, rx, cue) {
  const steps = exGuide(name) || [], [sec, label] = defaultSeconds(rx, cue), parts = moParts(name, steps), fig = parts ? moPartsFig(parts) : moFig(name);
  timer.label = label;
  const el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `
    <div class="row between"><h3>${esc(name)}</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    ${rx ? `<p class="sheet-rx">${esc(fmtRx(rx))}</p>` : ""}
    ${fig}
    ${steps.length ? `<ol class="sheet-steps">${steps.map(t => `<li>${esc(t)}</li>`).join("")}</ol>` : ""}
    ${cue ? `<p class="small muted">${esc(cue)}</p>` : ""}
    ${exMissHtml(name)}
    ${baseHtml(name)}${hsStageHtml(name)}
    <div class="timer"><div class="t-time" id="t-time">0:00</div><div class="small muted" id="t-mode"></div>
      <div class="row center"><button class="btn primary" type="button" id="t-go" data-act="tgo">시작</button><button class="btn" type="button" data-act="treset">다시</button></div>
      <div class="row center chips-t">${[-30, -15, 15, 30].map(v => `<button class="btn chip-t" type="button" data-act="tadd" data-s="${v}">${v > 0 ? "+" : "−"}${Math.abs(v)}초</button>`).join("")}</div></div>`;
  el.hidden = false; document.body.classList.add("noscroll");
  timer.def = sec;
  timerSet(sec);
}
/* ---------- 운동 따라가기 ----------
 * 그날 프로그램을 운동 하나씩: 세트를 누르면 다음 세트까지 휴식 타이머가 자동으로 돌고, 끝나면 세트 수 · 시간만 보여 줌(기록 저장 없음, 2026-12-11).
 * 중간에 닫아도 이어서 할 수 있음 (이 기기). */
const setsOf = rx => {
  const r = String(rx || "");
  const t = r.match(/(\d+)\s*(?:초|분)\s*×\s*(\d+)/); if (t) return Math.min(6, +t[2]);
  const a = r.match(/(\d+)\s*×/); if (a) return Math.min(6, +a[1]);
  const b = r.match(/(\d+)\s*세트/); if (b) return Math.min(6, +b[1]);
  return 1;
};
const restOf = (x, blk) => { const m = String(x.cue || "").match(/세트 간\s*(\d+)\s*(분|초)/); return m ? +m[1] * (m[2] === "분" ? 60 : 1) : ["str", "thu2"].includes(blk) ? 90 : 60; };
const RUN_KEY = () => "snuvt-run-" + uid();
function startRun(pid, date) {
  const plan = planOn(playerOf(pid), date);
  const steps = plan.blocks.flatMap(b => b.items.filter(x => !/^(정규 훈련|휴식)/.test(x.name)).map(x => ({ name: x.name, rx: x.rx ?? "", cue: x.cue || "", mod: x.mod || "", blk: b.key, title: b.title, sets: setsOf(x.rx) })));
  if (!steps.length) { toast("오늘은 따라갈 운동 없음"); return; }
  state.run = { pid, date, steps, i: 0, done: {}, start: Date.now(), logType: plan.logType, minutes: plan.minutes, title: plan.title };
  lsSet(RUN_KEY(), state.run);
  openRun();
}
function openRun() {
  const r = state.run; if (!r) return;
  state.planCtx = { pid: r.pid, date: r.date };
  const el = document.getElementById("sheet"), body = el.querySelector(".sheet-body");
  if (r.i >= r.steps.length) { body.innerHTML = runFinishHtml(); el.hidden = false; document.body.classList.add("noscroll"); return; }
  const x = r.steps[r.i], done = r.done[r.i] || 0, steps = exGuide(x.name) || [], work = exSeconds(x.rx);
  body.innerHTML = `<div class="run">
    <div class="row between"><span class="small muted">${esc(x.title)} · ${r.i + 1}/${r.steps.length}</span><button class="btn link" type="button" data-act="runclose">닫기</button></div>
    <div class="runbar"><span style="width:${Math.round(100 * r.i / r.steps.length)}%"></span></div>
    <h3>${esc(x.name)}${x.mod ? ` <span class="mod">${esc(x.mod)}</span>` : ""}</h3>
    ${x.rx ? `<p class="sheet-rx">${esc(fmtRx(x.rx))}</p>` : ""}
    ${(pp => pp ? moPartsFig(pp) : moFig(x.name))(moParts(x.name, steps))}
    ${steps.length ? `<details class="run-how"><summary class="small">하는 법</summary><ol class="sheet-steps">${steps.map(t => `<li>${esc(t)}</li>`).join("")}</ol>${exMissHtml(x.name)}${x.cue ? `<p class="small muted">${esc(x.cue)}</p>` : ""}</details>` : x.cue ? `<p class="small muted">${esc(x.cue)}</p>` : ""}
    <div class="setdots">${Array.from({ length: x.sets }, (_, k) => `<span class="${k < done ? "on" : ""}">${k + 1}</span>`).join("")}</div>
    <div class="row center"><button class="btn primary big" type="button" data-act="runset" ${done >= x.sets ? "disabled" : ""}>${done >= x.sets ? "완료" : `${done + 1}세트 완료`}</button></div>
    <div class="timer"><div class="t-time" id="t-time">0:00</div><div class="small muted" id="t-mode"></div>
      <div class="row center"><button class="btn" type="button" id="t-go" data-act="tgo">시작</button><button class="btn" type="button" data-act="treset">다시</button></div>
      <div class="row center chips-t">${[-30, -15, 15, 30].map(v => `<button class="btn chip-t" type="button" data-act="tadd" data-s="${v}">${v > 0 ? "+" : "−"}${Math.abs(v)}초</button>`).join("")}</div></div>
    <div class="row between runnav"><button class="btn" type="button" data-act="runprev" ${r.i ? "" : "disabled"}>이전</button><button class="btn primary" type="button" data-act="runnext">${r.i + 1 < r.steps.length ? "다음 운동" : "마치기"}</button></div></div>`;
  el.hidden = false; document.body.classList.add("noscroll");
  const sec = work || restOf(x, x.blk);
  timer.label = work ? "운동 시간" : "세트 사이 휴식"; timer.def = sec; timerSet(sec);
}
function runFinishHtml() {
  const r = state.run, total = r.steps.reduce((a, x) => a + x.sets, 0), did = r.steps.reduce((a, x, i) => a + Math.min(x.sets, r.done[i] || 0), 0);
  const mins = Math.max(1, Math.min(400, Math.round((Date.now() - r.start) / 60000)));
  return `<div class="row between"><h3>${esc(r.title)} 끝</h3><button class="btn link" type="button" data-act="runback">운동으로</button></div>
    <p class="run-sum num">${did}/${total}세트 · ${mins}분</p>
    <div class="row"><button class="btn primary" type="button" data-act="rundone">마침</button></div>`;
}
// 아래 창: 맨 위(손잡이 · 제목 줄)를 잡아 아래로 끌면 닫힘 (휴대폰)
function sheetDrag(sh) {
  if (!sh) return;
  let y0 = null, dy = 0;
  sh.addEventListener("touchstart", e => { const t = e.touches[0]; y0 = innerWidth < 700 && t.clientY - sh.getBoundingClientRect().top < 64 && !e.target.closest("input, select, textarea, button") ? t.clientY : null; dy = 0; }, { passive: true });
  sh.addEventListener("touchmove", e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); sh.style.transition = "none"; sh.style.transform = `translateY(${dy}px)`; }, { passive: true });
  const end = () => { if (y0 == null) return; y0 = null; sh.style.transition = "transform .2s ease"; sh.style.transform = "";
    if (dy > 90) closeSheet(); setTimeout(() => { sh.style.transition = ""; }, 220); };
  sh.addEventListener("touchend", end, { passive: true }); sh.addEventListener("touchcancel", end, { passive: true });
}
function closeSheet() { clearInterval(timer.h); timer.running = false; document.getElementById("sheet").hidden = true; document.body.classList.remove("noscroll"); }
document.addEventListener("keydown", ev => {
  if (ev.key === "Enter" && ev.target.id === "vc-in") { ev.preventDefault(); const b = document.getElementById("vcBox"); if (b) vcAdd(b.dataset.type, b.dataset.id); return; }
  if ((ev.key === "Enter" || ev.key === " ") && ev.target.closest && ev.target.closest('li.tap')) { ev.preventDefault(); ev.target.closest("li.tap").click(); }
});

document.addEventListener("change", ev => { const t = ev.target; if (!t.closest || !t.closest(".reasons")) return; const e = t.closest("form") && t.closest("form").querySelector(".rsn-etc"); if (e) { e.hidden = t.value !== "etc"; if (!e.hidden) e.focus(); } });
/* ---------- 렌더 ---------- */
function offlineHtml() {
  return `<div class="panel empty"><strong>팀 데이터 연결 실패</strong><span>인터넷 연결 확인 후 새로고침</span></div>`;
}
const savedMode = () => { try { return localStorage.getItem("snuvt-mode"); } catch (e) { return null; } };
function setView(k) {
  if (!viewOptions().includes(k)) return;
  state.viewAs = k; state.admin = k !== "player"; state.pid = null; state.editPid = null; state.dirty = false; state.boxEdit = false; state.prEdit = false;
  try { localStorage.setItem("snuvt-mode", k); } catch (e) {}
  // 지금 화면을 그 직책이 못 보면 홈으로
  const sec = SECTIONS[SECTION_OF[state.view]], ok = !sec || secViews(sec).some(v => v[0] === tabOf(state.view));
  if (!ok) state.view = "home";
  closeDrawer(); closeSheet(); render(); window.scrollTo(0, 0);
  toast(`${VIEW_LABEL(k)} 화면`);
}
// 저장된 보기 → 지금 가능한 것 중에서 (예전 값 admin/player 도 읽음)
function pickView() {
  const o = viewOptions(), saved = savedMode();
  if (saved && o.includes(saved)) return saved;
  const top = state.coach ? ((state.titles || []).includes("captain") && !(state.titles || []).includes("admin") ? "captain" : "admin") : "player";
  if (saved === "player") return "player";
  if (saved && o.includes("mine")) return "mine";
  if (saved === "admin" && o.length > 1) return state.coach ? top : o[0];
  return top;
}
function openRolePick() {
  const el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>화면 보기</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <div class="role-list">${viewOptions().map(k => `<button type="button" class="role-opt ${state.viewAs === k ? "on" : ""}" data-act="viewas" data-k="${k}"><b>${VIEW_LABEL(k)}</b></button>`).join("")}</div>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
const needsSelfReg = () => state.session && state.role === "player" && !state.myPid && state.loaded;
// soft = 뒤에서 다시 불러온 뒤: 화면이 그대로면 DOM을 갈아끼우지 않음(누르던 버튼이 사라져 두 번 눌러야 하는 일 막기)
let lastMain = "";
function render(soft) {
  flowCache.clear();
  header();
  if (state.dirty) return; // 입력 중인 폼은 덮어쓰지 않음
  let html;
  if (state.booting) html = loaderHtml();
  else if (state.offline) html = offlineHtml();
  else if (!state.session) html = viewAuth();
  else if (state.recovery) html = viewNewPw();
  else if (!state.role || state.role === "pending") html = viewPending();
  else if (needsSelfReg() || (state.coach && state.editingSelf)) html = viewSelfReg();
  else {
    const v = state.view;
    document.documentElement.dataset.view = v;
    html = v === "train" ? viewPlan() : v === "comps" ? viewSeason() : v === "cup" || v === "fr" ? viewCup() : v === "campus" ? viewCampus() : v === "money" ? viewMoney() : v === "sched" ? viewSched() : v === "report" ? viewReport() : v === "practice" ? viewPractice() : v === "notes" ? viewNotes() : v === "video" ? viewVideo() : v === "scout" ? viewScout() : v === "jp" ? viewJp() : v === "roster" ? viewRoster() : v === "plan" ? viewPlan() : v === "season" ? viewSeason() : v === "intake" ? viewIntake() : viewHome();
  }
  const q = state.session ? queue().length : 0;
  const bar = state.loaded && (state.net === false || q) ? `<div class="netbar">${state.net === false ? "오프라인 · 마지막으로 불러온 내용" : "기록 올리는 중"}${q ? ` · 올라갈 기록 ${q}건` : ""}</div>` : "";
  const main = document.getElementById("main"), out = bar + html;
  introCheck(); // 화면이 그대로라 아래에서 끝나도 소개 카드는 띄움(저장본으로 먼저 그린 뒤 프로필을 받았을 때)
  if (soft === true && out === lastMain && main.childElementCount) return;
  const bigLd = !!main.querySelector(":scope > .loader, :scope > * > .loader:not(.sm)");
  const smLd = [...main.querySelectorAll(".loader.sm")].map(e => lvPath(main, e.closest("section, .panel") || e.parentNode));
  main.innerHTML = lastMain = out;
  if (!main.querySelector(".loader:not(.sm)")) {
    if (bigLd) revealTop(main);
    else if (performance.now() - revealAt < REVEAL_MS + 8 * REVEAL_STEP) revealTop(main, revealAt);
    else smLd.forEach(p => { const e = lvAt(main, p); if (e && !e.querySelector(".loader")) reveal([e]); });
  }
  dupTitle(main);
  heroTitle();
  navSave();
  refreshSettings();
  scoutDock();
  mnoteSync();
  if (document.getElementById("rpForm")) rpFit();
  pushNudge();
  introCheck();
}
// 화면 넘김: 새 화면만 짧게 서서히 나타남 (투명도만 바꿔서 휴대폰에서도 가볍게)
const reduceMotion = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
// 불러오는 중: 돌아가는 공 대신 내용 자리에 옅은 회색 칸(스켈레톤). 0.2초 안에 오면 아예 안 보임(apple.com처럼)
const loaderHtml = small => small
  ? `<div class="loader sm" role="status" aria-label="불러오는 중"><i class="sk w60"></i><i class="sk w85"></i></div>`
  : `<div class="loader" role="status" aria-label="불러오는 중"><i class="sk sk-h"></i>${[3, 2, 3].map(n => `<div class="sk-card">${["w40", "w85", "w60"].slice(0, n).map(w => `<i class="sk ${w}"></i>`).join("")}</div>`).join("")}</div>`;
// 내용이 들어오면 위에서부터 차례로 살짝 떠오름. 움직임 줄이기 설정이면 바로
// 떠오르는 중에 새 자료가 와서 화면을 다시 그리면, 처음부터 다시 하거나 툭 튀지 않고 하던 지점부터 이어 감(revealAt)
let revealAt = 0;
const REVEAL_MS = 420, REVEAL_STEP = 55;
function reveal(els, from) {
  if (reduceMotion()) return;
  const gone = from ? performance.now() - from : 0;
  els.filter(e => e && e.animate && e.getClientRects().length).slice(0, 8).forEach((e, i) => {
    if (i * REVEAL_STEP + REVEAL_MS <= gone) return; // 이미 다 떠오른 칸
    // 안에 화면에 붙박인 것(가로 코트 · 메모 · '+' 둥근 버튼)이 있으면 위치가 흔들리지 않게 투명도만
    const pin = e.querySelector(".ct-wrap, .mnote, .mnote-btn, .btn.add");
    try { e.animate(pin ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: REVEAL_MS, delay: i * REVEAL_STEP - gone, easing: "cubic-bezier(.25, .1, .25, 1)", fill: "backwards" }); } catch (x) {}
  });
}
// 화면 맨 위 칸들(감싼 칸 하나뿐이면 그 안쪽 칸들)
function revealTop(m, from) {
  if (!from) revealAt = performance.now(); // 처음 떠오르기 시작한 때
  let box = m;
  while (box.children.length === 1 && box.firstElementChild.children.length > 1) box = box.firstElementChild;
  // 칸 없이 묶기만 하는 것(display: contents)은 안쪽 칸들로, 화면 위에서부터 순서대로
  const flat = l => l.flatMap(e => getComputedStyle(e).display === "contents" ? flat([...e.children]) : [e]);
  const top = e => { const r = e.getBoundingClientRect(); return r.top * 4 + r.left / 1000; };
  reveal(flat([...box.children]).filter(e => !e.classList.contains("netbar") && e.getClientRects().length).sort((x, y) => top(x) - top(y)), from);
}
// 작은 회색 칸이 있던 자리(main 기준 자식 번호 길)
const lvPath = (m, e) => { const p = []; while (e && e !== m) { p.unshift([...e.parentNode.children].indexOf(e)); e = e.parentNode; } return p; };
const lvAt = (m, p) => p.reduce((e, i) => e && e.children[i], m);
function go(view) {
  const from = state.view;
  state.view = view; state.dirty = false; state.armed = null;
  if (view === "train" && from !== "train" && from !== "plan") { state.week = null; state.day = null; } // 피지컬 '이번 주'는 들어올 때마다 오늘
  // 화면을 바꿀 때마다 기록을 쌓아 휴대폰 뒤로 가기(버튼·밀기)로 돌아올 수 있게
  try { if (from !== view) history.pushState(null, "", "#" + view); else history.replaceState(null, "", "#" + view); } catch (e) {}
  render(); window.scrollTo(0, 0);
  if (from === view || reduceMotion()) return;
  const m = document.getElementById("main");
  if (!m.querySelector(".loader:not(.sm)")) revealTop(m);
}
// 안쪽 화면(대회 하나 · 일본 고교 학교 · 전력분석 경기)에 들어갈 때도 기록을 하나 쌓음
const pushInner = () => { try { history.pushState({ inner: 1 }, "", "#" + state.view); } catch (e) {} };
function innerBack() {
  const v = state.view, C = state.cup;
  if ((v === "cup" || v === "fr") && state.live && state.live.open) { state.live.open = null; return true; }
  if ((v === "cup" || v === "fr") && C && C.key) { C.key = null; C.edit = false; return true; }
  if (v === "jp") { const J = jp(); if (J.school) { J.school = null; J.open = null; return true; } if (J.tab === "tourn" && J.ypref) { J.ypref = null; J.open = null; return true; } }
  if (v === "scout" && state.live && state.live.open) { state.live.open = null; return true; }
  if (v === "scout" && state.scoutId) { state.scoutId = null; return true; }
  if (v === "scout" && state.scout && state.scout.rp && state.scout.rp.open) { state.scout.rp.open = null; return true; }
  if (v === "money" && state.settle && state.settle.open) { state.settle.open = null; return true; }
  return false;
}
// ESC: 맨 위 창 하나만 닫기 (날짜 고르기 창은 picker.js가 닫음, 알림 켜기 창은 안 닫힘)
window.addEventListener("keydown", ev => {
  if (ev.key !== "Escape" || ev.isComposing || ev.defaultPrevented || document.querySelector(".dtp-bg")) return;
  const vis = id => { const el = document.getElementById(id); return el && !el.hidden ? el : null; };
  const stop = () => { ev.preventDefault(); ev.stopImmediatePropagation(); };
  const cf = vis("confirmBox");
  if (cf && cf.innerHTML) { stop(); const x = cf.querySelector('[data-cf="0"]'); if (x) x.click(); else cf.hidden = true; return; }
  if (vis("pushGate")) return stop();
  const ov = [["intro", () => introEnd()], ["sheet", () => closeSheet()], ["setpanel", () => closeSettings()], ["drawer", () => closeDrawer()]].find(([id]) => vis(id));
  if (ov) { stop(); return ov[1](); }
  if (document.documentElement.classList.contains("am-open")) { stop(); return amOpen(false); }
  if (document.querySelector(".nav-i.open")) { stop(); return navClose(); }
}, true);
// 뒤로 가기: 열린 창 닫기 → 안쪽 화면 나가기 → 이전 화면
let popN = 0, popAt = 0;
window.addEventListener("popstate", () => {
  // 같은 밀기 한 번에 뒤로 가기가 두 번 오면(기본 밀기 + 직접 만든 밀기) 두 번째는 무시
  const now = Date.now(); if (now - popAt < 450) { try { history.pushState(null, "", "#" + state.view); } catch (e) {} return; }
  popAt = now; popN++;
  const cf = document.getElementById("confirmBox");
  if (cf && !cf.hidden) { const x = cf.querySelector('[data-cf="0"]'); if (x) x.click(); else cf.hidden = true; try { history.pushState(null, "", "#" + state.view); } catch (e) {} return; }
  const ov = [["sheet", () => closeSheet()], ["setpanel", () => closeSettings()], ["drawer", () => closeDrawer()]].find(([id]) => { const el = document.getElementById(id); return el && !el.hidden; });
  if (ov) { ov[1](); try { history.pushState(null, "", "#" + state.view); } catch (e) {} return; }
  if (innerBack()) { state.dirty = false; render(); window.scrollTo(0, 0); return; }
  const h0 = (location.hash || "").replace("#", ""), h = h0 === "rec" ? "train" : h0, v = VIEWS.includes(h) ? h : "home";
  if (v !== state.view) { state.view = v; state.dirty = false; state.armed = null; render(); window.scrollTo(0, 0); }
});
// 아이폰 홈 화면 앱은 왼쪽 끝 밀기 뒤로 가기가 없어서 직접 만듦 (안드로이드·사파리는 기본 동작 사용)
(() => {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = navigator.standalone === true || (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
  if (!ios || !standalone) return;
  let sx = 0, sy = 0, on = false, el = null;
  const show = dx => { if (!el) { el = document.createElement("div"); el.id = "edgeBack"; el.textContent = "‹"; document.body.appendChild(el); } el.style.opacity = Math.min(1, dx / 70); el.style.transform = `translateX(${Math.min(dx, 80) - 40}px)`; };
  const hide = () => { if (el) { el.style.opacity = 0; el.style.transform = "translateX(-40px)"; } };
  document.addEventListener("touchstart", e => { const t = e.touches[0]; on = t.clientX <= 22; sx = t.clientX; sy = t.clientY; }, { passive: true });
  document.addEventListener("touchmove", e => { if (!on) return; const t = e.touches[0], dx = t.clientX - sx, dy = Math.abs(t.clientY - sy); if (dy > 30 && dy > dx) { on = false; hide(); return; } show(Math.max(0, dx)); }, { passive: true });
  // 아이폰이 이미 뒤로 갔으면(기본 밀기) 또 가지 않음
  document.addEventListener("touchend", e => { if (!on) return; on = false; const dx = e.changedTouches[0].clientX - sx; hide(); if (dx > 70) { const n = popN; setTimeout(() => { if (popN === n) history.back(); }, 380); } }, { passive: true });
  document.addEventListener("touchcancel", () => { on = false; hide(); }, { passive: true });
})();
// 전화번호: 숫자만 넣어도 하이픈 자동 (010-1234-5678 · 02-123-4567)
// 학번: 숫자 9자리 → 2026-12345, 빈칸 = ""(지움), 틀리면 null
const fmtSid = v => { const d = String(v || "").replace(/[^0-9]/g, ""); return !d ? "" : d.length === 9 ? `${d.slice(0, 4)}-${d.slice(4)}` : null; };
const saveSid = async (pid, raw) => { const sid = fmtSid(raw); if (sid === ((state.sids || {})[pid] || "")) return; const r = await sb.from("player_sids").upsert({ player_id: pid, sid: sid || null, updated_at: new Date().toISOString() }); if (r.error) throw r.error; (state.sids = state.sids || {})[pid] = sid; };
const fmtPhone = v => {
  const d = String(v || "").replace(/\D/g, "").slice(0, 11);
  if (d.startsWith("02")) return d.length <= 2 ? d : d.length <= 5 ? `${d.slice(0, 2)}-${d.slice(2)}` : d.length <= 9 ? `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}` : `${d.slice(0, 2)}-${d.slice(2, 6)}-${d.slice(6, 10)}`;
  if (d.length <= 3) return d;
  if (d.length <= 7) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return d.length === 10 && !d.startsWith("01") ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
};
document.addEventListener("input", e => { const el = e.target; if (el && el.type === "tel") { const f = fmtPhone(el.value); if (f !== el.value) el.value = f; } });
let toastT;
function toast(msg) {
  const t = document.getElementById("toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2800);
}
function failMsg(e) {
  const c = e && e.code;
  if (c === "42501") return "권한 없음";
  if (c === "23514") return "입력값이 허용 범위를 벗어남";
  if (e && e.message === "vote_late") return "마감 지남 · 변경 사유를 적어 주세요";
  return "저장 실패 · 다시 시도해 주세요" + (e && e.message ? ` (${e.message})` : "");
}
const ok = r => { if (r.error) throw r.error; return r.data; };

/* ---------- 이벤트 ---------- */
document.addEventListener("click", async ev => {
  const b = ev.target.closest("[data-act]");
  if (!b || b.tagName === "SELECT") return;
  const act = b.dataset.act;
  state.delFromSheet = !!b.closest(".del-zone");
  // 지우기·취소는 한 번 더 확인 (안에서 따로 묻는 것 빼고)
  const ASK = { ptdel: ["바꾼 시간을 취소할까요?\n원래 시간으로 복구", "네, 취소"], absdel: ["불참을 취소할까요?", "네, 취소"], scundo: ["이 플레이를 지울까요?", "네, 삭제"], canceledit: ["수정을 취소할까요?\n바꾼 내용은 저장되지 않음", "네, 취소"], cancelpw: ["비밀번호 바꾸기를 취소할까요?", "네, 취소"] };
  if (act === "absdel" && voteLate(b.dataset.date)) { const el = document.getElementById("abs-late"); if (el && !el.value.trim()) { toast("변경 사유를 적어 주세요"); el.focus(); return; } }
  if (ASK[act] && !await confirmDel(...ASK[act])) return;
  if (act === "teamoff" && state.teamOff[b.dataset.date] && !await confirmDel("훈련 없음을 취소할까요?\n정규 훈련 있음으로 복구", "네, 취소")) return;
  if (act === "cupedit" && cupState().edit && !await confirmDel("엔트리 선정을 취소할까요?\n바꾼 내용은 저장되지 않음", "네, 취소")) return;
  if (act === "amenu") { const r = document.documentElement.classList; return amOpen(!r.contains("am-open") || r.contains("am-closing")); }
  if (act === "amsec") return amRender(b.dataset.s || null, b.dataset.s ? "in" : "back");
  if (act === "navsc") { const S = sc(); S.ltab = b.dataset.k; state.scoutId = null; navClose(); amOpen(false); const tb = document.getElementById("tabbar"); tb.classList.add("nohover"); tb.addEventListener("mouseleave", () => tb.classList.remove("nohover"), { once: true }); if (state.view === "scout") { state.dirty = false; return render(); } return go("scout"); } // 웹 위 메뉴 → 전력분석 탭
  if (act === "view" && b.dataset.dd && navWide()) { ev.preventDefault(); const it = b.closest(".nav-i"), on = matchMedia("(hover: hover)").matches || !it.classList.contains("open"); clearTimeout(navT); b.closest(".tabbar")?.classList.remove("nohover"); if (on) navSwap(it); else navClose(); b.blur(); return; } // 웹 위 메뉴: 누르면 펼치기만
  if (act === "view") { ev.preventDefault(); closeDrawer(); navClose(); if (document.documentElement.classList.contains("am-open")) amOpen(false);
    if (navWide() && b.closest(".nav-i")) { const tb = document.getElementById("tabbar"); tb.classList.add("nohover"); tb.addEventListener("mouseleave", () => tb.classList.remove("nohover"), { once: true }); document.activeElement.blur(); } // 고른 뒤엔 펼친 메뉴 닫기
    return go(b.dataset.v); }
  if (act === "delinj") { b.closest(".inj-row").remove(); state.dirty = true; return; }
  if (act === "ex") return openSheet(b.dataset.n, b.dataset.r, b.dataset.c);
  if (act === "wtopen") return openWeights(b.dataset.pid);
  if (act === "blkgo") { const el = document.getElementById("blk-" + b.dataset.b); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if (act === "mopart") { const box = b.parentElement.nextElementSibling; for (const c of b.parentElement.children) { c.classList.toggle("on", c === b); c.setAttribute("aria-selected", c === b); } if (box) box.innerHTML = moSvg(b.dataset.k); return; }
  if (act === "attper") { state.attPer = b.dataset.k; state.attOpen = null; return render(); }
  if (act === "attkind") { state.attKind = b.dataset.k; state.attOpen = null; return render(); }
  if (act === "attsort") { const c = b.dataset.k; state.attDir = state.attSort === c || (!state.attSort && c === "pct") ? (state.attDir === "asc" ? "desc" : "asc") : "desc"; state.attSort = c; return render(); }
  if (act === "attrow") { state.attOpen = state.attOpen === b.dataset.pid ? null : b.dataset.pid; return render(); }
  if (act === "tadd") return timerAdd(Number(b.dataset.s));
  if (act === "pick") {
    const pid = b.dataset.pid, date = b.dataset.date;
    try {
      const back = b.dataset.rec === "1"; // 권장를 누르면 고른 걸 지우고 흐름대로
      if (back) ok(await sb.from("day_picks").delete().eq("player_id", pid).eq("date", date));
      else ok(await sb.from("day_picks").upsert({ player_id: pid, date, pick: b.dataset.k }, { onConflict: "player_id,date" }));
      const m = state.picks[pid] = state.picks[pid] || {};
      if (back) delete m[date]; else m[date] = b.dataset.k;
    } catch (e) { toast(failMsg(e)); }
    state.dirty = false; render(); return refreshSettings();
  }
  if (act === "teamoff") {
    const date = b.dataset.date;
    try {
      if (state.teamOff[date]) { ok(await sb.from("team_off").delete().eq("date", date)); delete state.teamOff[date]; await prNtHide(date, false); toast("정규 훈련 있음으로 복구됨"); }
      else { ok(await sb.from("team_off").insert({ date })); state.teamOff[date] = { note: "" }; await prNtHide(date); toast("정규 훈련 없음으로 지정됨"); }
    } catch (e) { toast(failMsg(e)); }
    state.dirty = false; return render();
  }
  if (act === "sheetclose") return closeSheet();
  if (act === "runstart") return startRun(b.dataset.pid, b.dataset.date);
  if (act === "runresume") { state.run = state.run || lsGet(RUN_KEY()); return openRun(); }
  if (act === "runclose") { closeSheet(); state.dirty = false; return render(); }
  if (act === "rundone") { state.run = null; lsDel(RUN_KEY()); closeSheet(); state.dirty = false; return render(); }
  if (state.run && ["runset", "runprev", "runnext", "runback"].includes(act)) {
    const r = state.run;
    if (act === "runset") {
      const x = r.steps[r.i]; r.done[r.i] = Math.min(x.sets, (r.done[r.i] || 0) + 1); lsSet(RUN_KEY(), r);
      const more = r.done[r.i] < x.sets, work = exSeconds(x.rx);
      openRun();
      if (more) { const rest = work ? restOf(x, x.blk) : timer.def; timer.label = "세트 사이 휴식"; timerSet(rest); timerToggle(); }
      return;
    }
    if (act === "runprev") r.i = Math.max(0, r.i - 1);
    if (act === "runnext") r.i = Math.min(r.steps.length, r.i + 1);
    if (act === "runback") r.i = r.steps.length - 1;
    lsSet(RUN_KEY(), r); return openRun();
  }
  if (act === "tgo") return timerToggle();
  if (act === "treset") return timerSet(timer.def || timer.total);
  if (act === "week") { state.week = b.dataset.m; state.day = null; state.dirty = false; return render(); }
  if (act === "day") { state.day = Number(b.dataset.d); state.dirty = false; return render(); }
  if (act === "openday") { state.week = b.dataset.m; state.day = Number(b.dataset.d); state.pid = state.myPid; return go("plan"); }
  if (act === "open") { state.pid = b.dataset.pid; state.week = null; state.day = null; return go("plan"); }
  if (act === "pedit") { state.editPid = b.dataset.pid; return go("intake"); }
  if (act === "edit") { state.editPid = b.dataset.pid; state.dirty = false; state.armed = null; return render(); }
  if (act === "authmode") { state.authMode = b.dataset.m || (state.authMode === "login" ? "signup" : "login"); state.authMsg = ""; state.dirty = false; return render(); }
  if (act === "pwchange") { closeSettings(); state.recovery = true; state.dirty = false; return render(); }
  if (act === "cancelpw") { state.recovery = false; state.dirty = false; return render(); }
  if (act === "leave") {
    if (!await confirmDel("팀에서 탈퇴할까요?\n계정, 연락처·키·몸무게, 무게 기준, 훈련 노트가 모두 지워지고 되돌릴 수 없음")) return;
    const r = await sb.rpc("leave_team");
    if (r.error) { toast(r.error.code === "42501" ? r.error.message : failMsg(r.error)); return; }
    closeSettings(); lsDel(snapKey()); jpCacheDel(); try { await sb.auth.signOut({ scope: "local" }); } catch (e) {} toast("탈퇴 완료"); return;
  }
  if (act === "jointback") {
    try { ok(await sb.rpc("joint_set", { d: b.dataset.d, st: null, en: null, cancel: false })); await prNtHide(b.dataset.d, false); toast("다시 열림"); } catch (e) { toast(failMsg(e)); }
    state.dirty = false; return loadAll();
  }
  if (act === "openedit") return openEditOpen(b.dataset.id);
  if (act === "delopen") {
    const jo = openById(b.dataset.id); if (!jo) return;
    const vn = Object.keys(jo.votes).length + jointOther(jo).length, sub = [shortDate(parseD(jo.date)), jo.joint ? "남녀부 모두" : "", vn ? `투표 ${vn}명` : ""].filter(Boolean).join(" · ");
    if (!await confirmDel(`이 자율 훈련을 삭제할까요?\n${sub}`)) return;
    try { ok(jo && jo.joint ? await sb.rpc("joint_set", { d: jo.date, st: null, en: null, cancel: true }) : await sb.from("open_sessions").delete().eq("id", b.dataset.id)); await prNtHide(jo.date); closeSheet(); toast("삭제됨"); } catch (e) { toast(failMsg(e)); }
    state.dirty = false; return loadAll();
  }
  if (act === "calmonth") { state.calMonth = b.dataset.m; state.calDay = null; state.dirty = false; return render(); }
  if (act === "calday") { const d = b.dataset.d, pl = state.practice[d], again = b.classList.contains("sel"); state.calDay = d; state.dirty = false; if (again && ((pl && (pl.published !== false || can("practice"))) || jointPlan(d))) { state.prDate = d; return go("practice"); } return render(); } // 한 번 = 그날 일정 · 투표 인원, 고른 날을 다시 누르면 훈련 계획 화면
  if (act === "frtopick") { const ids = new Set((b.dataset.ids || "").split(",").filter(Boolean)); document.querySelectorAll("#fr-to-list input").forEach(x => { x.checked = ids.has(x.value); }); frToSync(); return; }
  if (act === "guestgo") return openGuest(b.dataset.d);
  if (act === "guestdel") {
    if (!await confirmDel("참가를 취소할까요?", "네, 취소")) return;
    try { ok(await sb.from("guest_votes").delete().eq("host_team", b.dataset.team).eq("date", b.dataset.d).eq("player_id", state.myPid)); state.guestMine.delete(b.dataset.d); closeSheet(); render(); toast("참가 취소됨"); }
    catch (e) { toast(failMsg(e)); }
    return;
  }
  if (act === "alumdel") {
    const x = (state.alumni || []).find(y => y.id === b.dataset.pid) || {};
    if (!await confirmDel(`${x.name || "이 졸업생"}의 남은 기록까지 모두 지울까요?\n되돌릴 수 없음`)) return;
    const r = await sb.rpc("retire_member", { target: b.dataset.pid, wipe_all: true });
    toast(r.error ? (r.error.code === "42501" ? r.error.message : failMsg(r.error)) : "삭제됨");
    state.dirty = false; return loadAll();
  }
  if (act === "retireall") {
    const nm = (state.players[b.dataset.pid] || {}).name || "이 선수", all = act === "retireall";
    if (!await confirmDel(all ? `${nm}를 완전 삭제할까요?\n계정·개인정보·무게 기준이 모두 지워지고 되돌릴 수 없음` : `${nm}를 졸업 처리할까요?\n계정·개인정보 삭제, 이름과 경기 기록만 유지`, all ? "네, 완전 삭제" : "네, 졸업")) return;
    const r = await sb.rpc("retire_member", { target: b.dataset.pid, wipe_all: all });
    if (r.error) toast(r.error.code === "42501" ? r.error.message : failMsg(r.error));
    else { toast(all ? "모두 삭제됨" : "졸업 처리됨"); state.editPid = null; }
    state.dirty = false; return loadAll();
  }
  if (act === "logout") { closeSettings(); lsDel(snapKey()); jpCacheDel(); await pushOff(true); await sb.auth.signOut(); return; }
  if (act === "drawer") return openDrawer();
  if (act === "settings") { closeDrawer(); return openSettings(); }
  if (act === "setclose") return closeSettings();
  if (act === "drawerclose") return closeDrawer();
  if (act === "arset") { if (b.dataset.v === "1") lsSet(AR_KEY, true); else try { localStorage.removeItem(AR_KEY); } catch (e) {} location.reload(); return; }
  if (act === "themeset") {
    const r = document.documentElement, v = b.dataset.t;
    r.setAttribute("data-theme-transition", ""); setTimeout(() => r.removeAttribute("data-theme-transition"), 350);
    if (v === "auto") { delete r.dataset.theme; try { localStorage.removeItem("snuvt-theme"); } catch (e) {} }
    else { r.dataset.theme = v; try { localStorage.setItem("snuvt-theme", v); } catch (e) {} }
    // 다시 그리지 않고 탭만 바꿈(설정 창 · 화면이 들썩이지 않게)
    b.parentElement.querySelectorAll('[data-act="themeset"]').forEach(x => { const on = x === b; x.classList.toggle("on", on); x.classList.toggle("solid", on); x.setAttribute("aria-pressed", on); });
    return;
  }
  if (act === "absopen") return openAbsent(b.dataset.date);
  if (act === "attwho") return openAttWho(b.dataset.d, b.dataset.id);
  if (act === "lateseen") {
    const ids = lateNew().map(x => x.id);
    try { const nn = nrNew(); if (nn.length) { await sb.from("vote_nr_seen").upsert(nn.map(x => ({ team_id: TEAM.id, key: x.key, n: x.pids.length })), { onConflict: "team_id,key" }); state.nrSeen = nrSeen().concat(nn.map(x => x.key + "#" + x.pids.length)); }
      if (ids.length) ok(await sb.rpc("vote_late_seen", { ids })); state.late.forEach(x => { x.seen = true; }); toast("확인됨"); state.dirty = false; render(); } catch (e) { toast(failMsg(e)); }
    return;
  }
  if (act === "voteopen") { ev.preventDefault(); return openVote(b.dataset.type, b.dataset.id); }
  if (act === "votequick") { ev.preventDefault(); if (b.dataset.go === "1" && b.classList.contains("on")) return; return voteQuick(b.dataset.type, b.dataset.id, b.dataset.go); }
  if (act.startsWith("jp")) {
    const J = jp(), v = b.dataset.v;
    if (act === "jpplay") J.open = J.open === b.dataset.id && !b.dataset.keep ? null : b.dataset.id;
    else if (act === "jptab") { J.tab = b.dataset.k; J.open = null; }
    else if (act === "jpg") { J.g = v; J.stage = null; J.ypref = null; J.search = null; }
    else if (act === "jpreg") { J.reg = v === "" ? null : Number(v); J.pref = null; }
    else if (act === "jppref") J.pref = v;
    else if (act === "jprankmore") J.rankMore = true;
    else if (act === "jpstourn") { J.stourn = v || null; J.syear = null; }
    else if (act === "jpsyear") J.syear = v ? Number(v) : null;
    else if (act === "jpschool") { if (!J.school) pushInner(); J.school = b.dataset.id; J.open = null; J.stourn = null; J.syear = null; state.dirty = false; render(); window.scrollTo(0, 0); return; }
    else if (act === "jpback") { if (history.state && history.state.inner) return history.back(); J.school = null; J.open = null; state.dirty = false; render(); window.scrollTo(0, 0); return; }
    else if (act === "jptourn") { J.tourn = v; J.year = 0; J.stage = null; J.ypref = null; J.yreg = null; J.search = null; }
    else if (act === "jprg") { J.rg = v === "" ? null : Number(v); J.year = 0; }
    else if (act === "jpypref") { if (!J.ypref) pushInner(); J.ypref = v; J.search = null; J.open = null; state.dirty = false; render(); window.scrollTo(0, 0); return; }
    else if (act === "jpprefback") { if (history.state && history.state.inner) return history.back(); J.ypref = null; J.open = null; state.dirty = false; render(); window.scrollTo(0, 0); return; }
    else if (act === "jpyear") { J.year = Number(v); J.stage = null; J.ypref = null; J.search = null; }
    else if (act === "jpbside") J.bside = Number(v);
    else if (act === "jpstage") { J.stage = v; J.ypref = null; J.search = null; J.open = null; }
    else if (act === "jpfilt") return jpFiltSheet();
    else if (act === "jpmap") { const r = JP_PREF[v] ? JP_PREF[v][1] : null;
      if (b.dataset.k === "y") { if (J.yreg === r) { pushInner(); J.ypref = v; J.search = null; J.open = null; state.dirty = false; render(); window.scrollTo(0, 0); return; } J.yreg = r; }
      else { if (J.reg === r) J.pref = v; else { J.reg = r; J.pref = null; } } }
    else if (act === "jpmapall") { if (b.dataset.k === "y") J.yreg = null; else { J.reg = null; J.pref = null; } }
    else if (act === "jpsearch") return jpSearch(b.dataset.base, b.dataset.k);
    else if (act === "jpsync") { try { ok(await sb.rpc("jp_sync_now")); toast("가져오는 중 · 몇 분 뒤 반영"); } catch (e) { toast(failMsg(e)); } return; }
    else if (act === "jpsrcdel") {
      if (!await confirmDel("이 채널과 모은 영상을 뺄까요?")) return;
      try { ok(await sb.from("jp_sources").delete().eq("id", b.dataset.id)); J.sources = J.sources.filter(x => x.id !== b.dataset.id); J.videos = J.videos.filter(x => x.source !== b.dataset.id); } catch (e) { toast(failMsg(e)); }
    }
    state.dirty = false; render();
    if (b.closest(".jp-fs")) jpFiltSheet();
    // 학교 탭 지역별: 현 → 지역(뒤로) · 지도 눌러도 랭킹 맨 위로 튀지 않게 '지역별' 자리로, 현 화면은 그 맨 위로 (2026-12-18)
    if (J.tab === "school" && !J.school && (["jpreg", "jppref"].includes(act) || (["jpmap", "jpmapall"].includes(act) && b.dataset.k !== "y"))) {
      const el = document.getElementById(J.pref ? "jp-browse" : "jp-regs"), hd = document.querySelector("header.top");
      if (el) { const top = el.getBoundingClientRect().top, off = (hd ? hd.getBoundingClientRect().height : 0) + 8; if (top < off || top > innerHeight * 0.6) window.scrollTo(0, Math.max(0, scrollY + top - off)); }
    }
    return;
  }
  if (act.startsWith("ct")) return courtClick(b, act);
  if (act.startsWith("lv")) return liveClick(b, act);
  if (act.startsWith("rp")) return rpClick(b, act);
  if (act.startsWith("st")) return stClick(b, act);
  if (act.startsWith("ns")) return nsClick(b, act);
  if (act.startsWith("sc")) {
    const S = sc(), x = S.sel, v = b.dataset.v;
    if (act === "scnew") return openScoutForm("");
    if (act === "scadd") { const el = document.getElementById("sheet"); el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>경기 추가</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div><div class="role-list"><button type="button" class="role-opt" data-act="scnew"><b>영상 분석</b></button><button type="button" class="role-opt" data-act="scnewlv"><b>실시간 기록</b></button></div>`; el.hidden = false; document.body.classList.add("noscroll"); return; }
    if (act === "scnewlv") return lvForm("pick"); // 실시간 탭의 + 경기 = 실시간 기록 경기 (일정에서 고르거나 직접)
    if (act === "scedit") return openScoutForm(b.dataset.id);
    if (act === "sclive") { const L = lv(); pushInner(); S.live = true; L.open = b.dataset.id; L.set = 1; L.pick = null; L.side = "us"; L.scope = "set"; state.dirty = false; render(); window.scrollTo(0, 0);
      const g = lvGame(); if (g) lvLoadRallies(g.id).then(() => { const l = (L.rallies[g.id] || []).filter(r => r.kind); if (l.length) { L.set = Math.max(...l.map(r => r.set_no)); state.dirty = false; render(); } }); return; }
    if (act === "scopen") { pushInner(); state.scoutId = b.dataset.id; S.tab = "court"; state.dirty = false; render(); window.scrollTo(0, 0); return; }
    if (act === "scback" && S.ins) await ctInsEnd();
    if (act === "scback") { if (history.state && history.state.inner) return history.back(); state.scoutId = null; state.dirty = false; render(); window.scrollTo(0, 0); return; }
    if (act === "scxlsx") return scoutXlsx(b.dataset.id);
    if (act === "sctab") S.tab = b.dataset.k;
    else if (act === "scltab") S.ltab = b.dataset.k;
    else if (act === "scmk") { S.mk = b.dataset.v; S.sy = 0; S.oppSel = ""; }
    else if (act === "sccmp") S.cmpMet = v;
    else if (act === "scmetric") S.metric = v;
    else if (act === "scset") { if (S.ins) { toast("끼워 넣기를 끝내고 세트를 바꿔 주세요"); return; } x.set = Number(v); }
    else if (act === "scfset") S.fset = Number(v);
    else if (act === "scdel") {
      if (!await confirmDel("이 경기와 입력한 플레이를 모두 지울까요?")) return;
      try { ok(await sb.from("scout_matches").delete().eq("id", b.dataset.id)); S.matches = S.matches.filter(m => m.id !== b.dataset.id); state.scoutId = null; toast("삭제됨"); } catch (e) { toast(failMsg(e)); }
    }
    state.dirty = false; return render();
  }
  if (act === "dockpin" || act === "dockmini") { const S = sc(); if (act === "dockpin") S.dockPin = !document.getElementById("dock").classList.contains("pin"); else S.dockMini = !S.dockMini; return scoutDock(); }
  if (act === "qpadd") return qpForm(b);
  if (act === "qpcancel") return qpReturn(null);
  if (act.startsWith("cmp")) return campusClick(b, act);
  if (act === "entry") return openEntry(b.dataset.kind, b.dataset.id);
  if (act.startsWith("cup")) {
    const C = cupState();
    if (act === "cupadd") return openCupAdd();
    if (act === "cupopen") { if (state.live) state.live.open = null; C.key = b.dataset.k; C.edit = false; C.set = 1; pushInner(); state.dirty = false; render(); window.scrollTo(0, 0); return; }
    if (act === "cupback") { if (history.state && history.state.inner) return history.back(); C.key = null; C.edit = false; state.dirty = false; render(); window.scrollTo(0, 0); return; }
    if (act === "cupprint") return cupPrint();
    if (act === "lu6print") return lu6Print();
    if (act === "lu6auto") { const x = cupItems().find(y => y.kind + ":" + y.id === C.key), a = x && lu6Auto(x); if (!a) return;
      a.slots.forEach((id, i) => { const el = document.getElementById(`lu6-${i + 1}`); if (el) el.value = id; }); ["lu6-l0", "lu6-l1"].forEach((k, i) => { const el = document.getElementById(k); if (el) el.value = a.lib[i] || ""; });
      document.querySelectorAll(".lu6-b").forEach(c => { c.checked = a.bench.includes(c.value); }); lu6Sync(); return; }
    if (act === "cupedit") C.edit = !C.edit;
    else if (act === "cupset") C.set = Number(b.dataset.v);
    state.dirty = false; return render();
  }
  if (act === "addform") return openForm(b.dataset.f);
  if (act === "bglist") return bgList(b);
  if (act === "bgpick") return bgFill((state.bgList || [])[Number(b.dataset.i)]);
  if (act === "evfile") return evFileOpen(b.dataset.p);
  if (act === "evcut") return evCutSet(b.dataset.id, b.dataset.v === "undo");
  if (act === "evfiledel") { const e = (state.events || []).find(x => x.id === b.dataset.id); if (!e || !await confirmDel("이 대진표를 뺄까요?", "빼기")) return; try { await evFilesSave(e.id, (e.files || []).filter((_, i) => i !== Number(b.dataset.i))); toast("빠짐"); } catch (err) { toast(failMsg(err)); } return; }
  if (act === "termedit") return openTermForm(b.dataset.id);
  if (act === "voteedit") { const c = document.getElementById("confirmBox"); if (c) { c.hidden = true; c.onclick = null; } return b.dataset.type === "open" ? openEditOpen(b.dataset.id) : openEditForm(b.dataset.type, b.dataset.id); } // 투표 창 → 일정 수정(관리자 · 주장 등 일정 권한, 2026-12-20)
  if (act === "editevent" || act === "editfriendly") return openEditForm(act === "editevent" ? "event" : "friendly", b.dataset.id);
  if (act === "vcadd") return vcAdd(b.dataset.type, b.dataset.id);
  if (act === "vcopen") return openCmt(b.dataset.type, b.dataset.id, b.dataset.d);
  if (act === "vcdel") { const { type, id, cid } = b.dataset, inVote = !!b.closest("#voteForm"); const ok2 = await confirmDel("이 댓글을 지울까요?"); if (ok2) { try { ok(await sb.from("vote_comments").delete().eq("id", cid)); toast("삭제됨"); } catch (e) { toast(failMsg(e)); } } if (inVote) openVote(type, id); else vcLoad(type, id); return; }
  if (act === "votedel") {
    const type = b.dataset.type, id = b.dataset.id, o = type === "open" ? openById(id) : null;
    const why = (document.getElementById("vt-late") || {}).value;
    if (((o && voteLate(o.date, o)) || evDueLate(type, id)) && !(why || "").trim()) { const el = document.getElementById("vt-late"); toast("변경 사유를 적어 주세요"); if (el) el.focus(); return; }
    if (!await confirmDel("투표를 취소할까요?", "네, 취소")) return;
    try {
      if (type === "cup") { const [cid, d] = id.split("|"); ok(await sb.from("cup_avail").delete().eq("cup_id", cid).eq("date", d).eq("player_id", state.myPid)); }
      else if (type === "open") { if (!await lateLog("open", o.date, id, o.votes[state.myPid] ? "out" : "edit", "vt-late", why)) return; ok(await sb.from("open_votes").delete().eq("session_id", id).eq("player_id", state.myPid)); }
      else { if (!await evLateLog(type, id, evVotesOf(type, id)[state.myPid] && evVotesOf(type, id)[state.myPid].going ? "out" : "edit")) return; ok(await sb.from("event_votes").delete().eq("kind", type).eq("ref_id", id).eq("player_id", state.myPid)); }
      toast("투표 취소됨"); await loadAll();
    } catch (e) { toast(failMsg(e)); }
    return;
  }
  if (act === "vidcat") { state.vidCat = b.dataset.c; state.dirty = false; return render(); }
  if (act === "vidopen") { state.vidOpen = state.vidOpen === b.dataset.id ? null : b.dataset.id; state.dirty = false; return render(); }
  if (act === "vidsel") { state.vidSel = { ...(state.vidSel || {}), [b.dataset.id]: b.dataset.v }; const v = state.videos.find(x => x.id === b.dataset.id), card = b.closest(".vid");
    if (v && card) { const f = card.querySelector(".vid-frame iframe"); if (f) f.src = vidSrc(v) + "&autoplay=1"; card.querySelectorAll(".vid-items button").forEach(x => x.classList.toggle("on", x === b)); } return; }
  if (act === "videdit") return openVidForm(b.dataset.id);
  if (act === "viddel") { if (!await confirmDel("이 영상을 목록에서 지울까요? (유튜브 영상은 그대로)")) return; try { ok(await sb.from("videos").delete().eq("id", b.dataset.id)); toast("삭제됨"); await loadAll(); } catch (e) { toast(failMsg(e)); } return; }
  if (act === "noteedit" || act === "noteopen") return openNote(b.dataset.d);
  if (act === "notedel") { if (!await confirmDel("이 노트를 지울까요?")) return; try { ok(await sb.from("training_notes").delete().eq("player_id", state.myPid).eq("date", b.dataset.d)); state.noteDate = null; closeSheet(); toast("삭제됨"); await loadAll(); } catch (e) { toast(failMsg(e)); } return; }
  if (act === "notego") { go("notes"); return openNote(b.dataset.d); }
  if (act === "prgo") { state.prDate = b.dataset.d; return go("practice"); }
  if (act === "prday") { state.prDate = b.dataset.d; state.dirty = false; return render(); }
  if (act === "predit") { state.prEdit = !state.prEdit; state.dirty = false; return render(); }
  if (act === "prpub") { const d = prDateNow(), on = b.checked; return prSave(d, p => { p.published = on; }).then(r => r && toast(on ? "선수에게 공개됨" : "선수에게 비공개")); }
  if (act === "prnew") {
    const d = prDateNow(), k = b.dataset.k, prev = Object.keys(state.practice).filter(x => x < d).sort().at(-1);
    state.prEdit = true;
    if (k === "joint") { const jp = jointPlan(d); if (!jp) return; return prSave(d, p => { p.blocks = JSON.parse(JSON.stringify(jp.blocks)); p.title = jp.title; p.goal = jp.goal; }); }
    return prSave(d, p => { p.blocks = k === "tpl" ? prFit(PRACTICE_TEMPLATE(), d) : k === "copy" && prev ? JSON.parse(JSON.stringify(state.practice[prev].blocks)) : []; if (k === "copy" && prev) { p.title = state.practice[prev].title; p.goal = state.practice[prev].goal; } });
  }
  if (act === "prfit") return prSave(prDateNow(), p => { prFit(p.blocks, prDateNow()); });
  if (act === "prwipe") { if (!await confirmDel("이날 훈련 계획을 지울까요?")) return; const d = prDateNow(), p = state.practice[d]; try { ok(p && p.notion ? await sb.from("practice_plans").update({ hidden: true, ...prApp(p) }).eq("date", d) : await sb.from("practice_plans").delete().eq("date", d)); delete state.practice[d]; state.prEdit = false; render(); toast("삭제됨"); } catch (e) { toast(failMsg(e)); } return; }
  if (act === "prmove") { const i = Number(b.dataset.b), j = i + Number(b.dataset.d); return prSave(prDateNow(), p => { if (j < 0 || j >= p.blocks.length) return; [p.blocks[i], p.blocks[j]] = [p.blocks[j], p.blocks[i]]; }); }
  if (act === "prbdel") { if (!await confirmDel("이 블록을 지울까요?")) return; const i = Number(b.dataset.b); return prSave(prDateNow(), p => { p.blocks.splice(i, 1); }); }
  if (act === "prblk") return openPrBlock(b.dataset.b);
  if (act === "prdrill") return openPrDrill(b.dataset.b, b.dataset.g);
  if (act === "prdrop") { const [bi, gi, di] = [b.dataset.b, b.dataset.g, b.dataset.i].map(Number); return prSave(prDateNow(), p => { p.blocks[bi].groups[gi].drills.splice(di, 1); }); }
  if (act === "drcat") { document.querySelectorAll(".lib-cats .chip").forEach(x => x.classList.toggle("on", x === b)); document.getElementById("pd-q").value = ""; document.getElementById("dlib").innerHTML = drillList(b.dataset.c, ""); return; }
  if (act === "drpick") { document.getElementById("pd-name").value = b.dataset.n; document.getElementById("pd-min").value = b.dataset.m || ""; document.querySelectorAll(".lib-box").forEach(x => x.classList.toggle("on", x === b));
    const x = drillOf(b.dataset.n), box = document.getElementById("pd-info"); if (box) box.innerHTML = x ? drillInfoHtml(x) : ""; return; }
  if (act === "drinfo") return openDrillInfo(b.dataset.n);
  if (act === "boxedit") { state.boxEdit = !state.boxEdit; if (state.boxEdit && !state.editScope) state.editScope = "team"; state.dirty = false; return render(); }
  if (act === "boxscope") { state.editScope = b.dataset.s; state.dirty = false; return render(); }
  if (act === "boxadd") return openBoxLib(b.dataset.b);
  if (act === "boxundo") return boxWrite("delete", b.dataset.e);
  if (act === "boxdel") {
    if (b.dataset.e) return boxWrite("delete", b.dataset.e);
    return boxWrite("insert", { player_id: editCtx.pid, slot: editCtx.slot, block: b.dataset.b, op: "remove", name: b.dataset.n });
  }
  if (act === "libcat") { document.querySelectorAll(".lib-cats .chip").forEach(x => x.classList.toggle("on", x === b)); document.getElementById("bx-q").value = ""; document.getElementById("lib").innerHTML = libList(b.dataset.c, ""); return; }
  if (act === "libpick") { document.getElementById("bx-name").value = b.dataset.n; document.getElementById("bx-rx").value = b.dataset.r || ""; document.querySelectorAll(".lib-box").forEach(x => x.classList.toggle("on", x === b)); document.getElementById("bx-rx").focus(); return; }
  if (act === "ntmore") return openNoticeMenu(b.dataset.id);
  if (act === "ntbody") return b.classList.toggle("open"); // 긴 공지: 세 줄 → 전부
  if (act === "ntpin" || act === "ntdel" || act === "ptdel") {
    if (act !== "ptdel") closeSheet();
    try {
      if (act === "ntpin") ok(await sb.from("notices").update({ pinned: b.dataset.p === "1" }).eq("id", b.dataset.id));
      if (act === "ntdel") { if (!await confirmDel("이 공지를 지울까요?")) return; ok(await sb.from("notices").delete().eq("id", b.dataset.id)); toast("삭제됨"); }
      if (act === "ptdel") { ok(await sb.from("practice_times").delete().eq("key", b.dataset.key)); toast("원래 시간으로 복구됨"); }
      await loadAll();
    } catch (e) { toast(failMsg(e)); }
    return;
  }
  if (act === "absdel") {
    try { const pp = partOf(state.myPid, b.dataset.date); if (!await lateLog("abs", b.dataset.date, null, pp ? "edit" : "in", "abs-late")) return; ok(await sb.from("absences").delete().eq("player_id", state.myPid).eq("date", b.dataset.date)); closeSheet(); toast(`${pp ? PART[pp.mode] : "불참"} 취소됨`); await loadAll(); } catch (e) { toast(failMsg(e)); }
    return;
  }
  if (act === "delfriendly") {
    if (!await confirmDel("이 교류전을 지울까요?")) return;
    try { ok(await sb.from("friendlies").delete().eq("id", b.dataset.id)); cupState().key = null; toast("삭제됨"); await loadAll(); } catch (e) { toast(failMsg(e)); }
    return;
  }
  if (act === "theme") {
    const r = document.documentElement, dark = r.dataset.theme ? r.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    r.setAttribute("data-theme-transition", ""); setTimeout(() => r.removeAttribute("data-theme-transition"), 350);
    r.dataset.theme = dark ? "light" : "dark";
    try { localStorage.setItem("snuvt-theme", r.dataset.theme); } catch (e) { /* 저장 못 해도 이번엔 바뀜 */ }
    return;
  }
  if (act === "pushon") return pushOn();
  if (act === "pushoff") { if (await confirmDel("정말 알림을 끌까요?\n투표 · 공지를 못 봐서 생기는 불이익은 본인 책임", "끄기")) return pushOff(); return; }
  if (act === "intronext") return intro.i >= INTRO.length - 1 ? introEnd() : introGo(intro.i + 1);
  if (act === "introdot") return introGo(+b.dataset.i);
  if (act === "introend") return introEnd();
  if (act === "intronever") return introEnd(true);
  if (act === "introshow") { closeSettings(); return introCheck(true); } // 관리자: 설정 → 계정 → 소개 카드
  if (act === "nudgeon") return pushOn();
  if (act === "pushext") return openExt();
  if (act === "pushchrome") return openChrome();
  if (act === "rolepick") { closeDrawer(); closeSettings(); return openRolePick(); }
  if (act === "viewas") return setView(b.dataset.k);
  if (act === "refresh") { await loadProfile(); if (state.role === "pending") toast("아직 승인 전"); return; }
  if (act === "editself") { state.editingSelf = true; state.dirty = false; return render(); }
  if (act === "canceledit") { state.editingSelf = false; state.dirty = false; return render(); }
  if (act === "savemember") {
    const id = b.dataset.id;
    const v = document.getElementById("mr-" + id).value, m = state.profiles.find(x => x.id === id) || {};
    try {
      if (v === "alumni") {
        const nm = (state.players[m.player_id] || {}).name || "이 부원";
        if (!await confirmDel(`${nm}를 졸업 처리할까요?\n계정·개인정보 삭제, 이름과 경기 기록만 유지`, "네, 졸업")) { state.dirty = false; return render(); }
        ok(await sb.rpc("retire_member", { target: m.player_id, wipe_all: false })); toast("졸업 처리됨");
      } else {
        ok(await sb.from("profiles").update({ role: v === "military" ? "player" : v }).eq("id", id));
        if (m.player_id) ok(await sb.from("players").update({ military: v === "military" }).eq("id", m.player_id));
        toast("저장됨");
      }
    } catch (e) { toast(e && e.code === "42501" ? e.message : failMsg(e)); }
    state.dirty = false; return loadAll();
  }
  if (act === "delmember") {
    const m = state.profiles.find(x => x.id === b.dataset.id) || {};
    const who = (m.player_id && state.players[m.player_id] && state.players[m.player_id].name) || m.email || "이 계정";
    if (!await confirmDel(`${who} 계정을 삭제할까요?\n선수 정보와 기록도 함께 삭제`)) return;
    // 이 계정에만 연결된 선수 정보를 먼저 지운다 (측정·기록 등은 cascade 로 함께 삭제) → 그다음 계정 삭제
    if (m.player_id && !state.profiles.some(o => o.id !== m.id && o.player_id === m.player_id)) {
      const d = await sb.from("players").delete().eq("id", m.player_id);
      if (d.error) { toast(failMsg(d.error)); state.dirty = false; return loadAll(); }
    }
    const r = await sb.rpc("remove_member", { target: b.dataset.id });
    if (r.error) toast(r.error.code === "42501" ? r.error.message : failMsg(r.error));
    else toast("계정 삭제됨");
    state.dirty = false; return loadAll();
  }
  if (act === "delevent") {
    const msg = "이 일정을 삭제할까요?";
    if (!await confirmDel(msg)) return;
    try {
      ok(await sb.from("events").delete().eq("id", b.dataset.id));
      cupState().key = null;
      toast("삭제됨");
    } catch (e) { toast(failMsg(e)); }
    state.dirty = false; return loadAll();
  }
});
// 직책 고르기 창: 바깥을 누르면 닫힘
document.addEventListener("click", ev => { if (!ev.target.closest(".nav-i")) navClose(); });
document.addEventListener("keydown", ev => { if (ev.key === "Escape") navClose(); });
document.addEventListener("click", ev => { const d = document.querySelector(".pf-tsel[open]"); if (d && !d.contains(ev.target)) d.open = false; });
document.addEventListener("input", ev => { if (ev.target && ev.target.id === "scOpp") sc().sel.opp = ev.target.value; });
document.addEventListener("change", ev => {
  if (ev.target.name === "pf-t") { const sum = document.getElementById("pf-tsum"); if (sum) sum.textContent = titlesKo([...document.querySelectorAll('input[name="pf-t"]:checked')].map(x => x.value).sort((x, y) => Object.keys(TITLES).indexOf(x) - Object.keys(TITLES).indexOf(y))) || "부원"; return; }
  if (ev.target.id === "repSy") { state.repSy = Number(ev.target.value); return; }
  if (ev.target.id === "drViewAs") return setView(ev.target.value);
  if (ev.target.id === "scOpp") { sc().sel.opp = ev.target.value; return; }
  if (ev.target.id === "scSy") { sc().sy = Number(ev.target.value); state.dirty = false; return render(); }
  if (ev.target.id === "scOppSel") { sc().oppSel = ev.target.value; state.dirty = false; return render(); }
  if (ev.target.closest && ev.target.closest("#setMemForm")) { const f = ev.target.closest("#setMemForm"), n = f.querySelectorAll('input[type="checkbox"]:checked').length, el = f.querySelector("#sm-n"); if (el) el.textContent = el.textContent.replace(/^\d+/, n); return; }
  if (ev.target.classList.contains("ss-p")) { const p = playerOf(ev.target.value), c = ev.target.closest("tr").querySelector(".ss-no"); if (c) c.textContent = p && p.number != null ? p.number : ""; return; }
  if (ev.target.name === "chg-kind") { const off = ev.target.value === "off", w = document.getElementById("chgTimes"); if (w) { w.hidden = off; w.querySelector("#ptd-s").required = !off; } return; }
  if (ev.target.name === "teamsw") return switchTeam(ev.target.value);
  if (ev.target.classList && ev.target.classList.contains("wexp-sel")) { const d = document.getElementById(ev.target.id + "-desc"); if (d) d.textContent = wexpDesc(ev.target.value); return; }
  if (ev.target.id === "pp-select") { state.pid = ev.target.value; state.dirty = false; render(); return; }
});
document.addEventListener("toggle", ev => { const d = ev.target; if (d && d.dataset && d.dataset.keep) state.openKeys[d.dataset.keep] = d.open; }, true);
document.addEventListener("input", ev => {
  if (ev.target.id === "jpq") { const J = jp(); J.q = ev.target.value; document.getElementById("jp-sres").innerHTML = jpSearchSchools(J.q); document.getElementById("jp-browse").hidden = !!J.q.trim(); return; }
  if (ev.target.id === "pd-q") { const q = ev.target.value.trim(); const cat = (document.querySelector(".lib-cats .chip.on") || {}).dataset; document.getElementById("dlib").innerHTML = drillList(cat ? cat.c : "", q); return; }
  if (ev.target.id === "bx-q") { const q = ev.target.value.trim(); const cat = (document.querySelector(".lib-cats .chip.on") || {}).dataset; document.getElementById("lib").innerHTML = libList(cat ? cat.c : "", q); return; } const f = ev.target.closest("form.f"); if (f && f.id !== "authForm") state.dirty = true; });

const num = id => { const v = document.getElementById(id).value; return v === "" ? null : Number(v); };
const txt = id => document.getElementById(id).value.trim();

document.addEventListener("submit", async ev => {
  ev.preventDefault();
  const f = ev.target;
  if (!sb) return toast("서버 연결 안 됨");
  if (f.id === "qpForm") { await qpSave(); return; }
  if (f.id === "rpNewForm") { await rpNewSave(); return; }
  if (f.id === "rpForm") return;
  if (f.id === "stTripForm") return stTripSave(f);
  if (f.id === "stAdjForm") return stAdjSave(f);
  if (f.id === "stItemForm") return stItemSave(f);
  if (f.id === "stNoticeForm") return stNoticeSave(f);
  if (f.id === "guestForm") {
    const st = txt("gs-s"), en = txt("gs-e") || null, d = f.dataset.d, btn = f.querySelector('button[type="submit"]');
    if (en && en <= st) { toast("끝 시간이 시작보다 빠름"); return; }
    btn.disabled = true;
    try {
      ok(await sb.from("guest_votes").upsert({ host_team: f.dataset.team, date: d, player_id: state.myPid, start_time: st, end_time: en }, { onConflict: "host_team,date,player_id" }));
      const had = state.guestMine.has(d); state.guestMine.set(d, { start: st, end: en || "" });
      closeSheet(); render(); toast(had ? "참가 시간 변경됨" : `${state.guest ? state.guest.team.label : "다른 팀"} 훈련 참가 등록됨`);
    } catch (e) { toast(failMsg(e)); } finally { btn.disabled = false; }
    return;
  }
  if (f.id === "baseForm") { await saveBaseFrom(f); return; }
  const btn = f.querySelector('button[type="submit"]'); if (btn) btn.disabled = true;

  if (f.id === "selfForm") {
    const info = {
      name: txt("sf-name"), ...readPos("sf-pos"), club_year: normNy(txt("sf-ny")),
      height: wPrivOn("sf-height") ? "" : txt("sf-height"), weight: wPrivOn("sf-weight") ? "" : txt("sf-weight"), exp: txt("sf-exp"),
      weight_exp: document.getElementById("sf-wexp").value || null,
      consent: document.getElementById("sf-consent").checked, number: txt("sf-num"),
    };
    if (!info.pos) { toast("포지션을 골라 주세요."); if (btn) btn.disabled = false; return; }
    const phone = fmtPhone(txt("sf-phone"));
    if (phone && !/^[0-9+ -]{7,20}$/.test(phone)) { toast("전화번호를 확인해 주세요."); return; }
    if (fmtSid(txt("sf-sid")) == null) { toast("학번을 확인해 주세요."); if (btn) btn.disabled = false; return; }
    try {
      if (!info.consent) { toast("동의 후 제출 가능"); return; }
      const bodyPriv = async () => { for (const [k, id] of [["weight", "sf-weight"], ["height", "sf-height"]]) if (wPrivOn(id) != null) await sb.rpc(`set_${k}_private`, { on_: wPrivOn(id) }); };
      if (state.myPid) await bodyPriv();
      const r = await sb.rpc("submit_my_info", { info });
      if (r.error) { toast(r.error.code === "23514" || r.error.code === "42501" ? r.error.message : failMsg(r.error)); return; }
      if (phone && r.data) { await sb.from("player_contacts").upsert({ player_id: r.data, phone, updated_at: new Date().toISOString() }); state.myPhone = phone; }
      if (r.data) { await saveSid(r.data, txt("sf-sid")); state.mySid = fmtSid(txt("sf-sid")); }
      await bodyPriv();
      const wasPending = state.role === "pending";
      state.editingSelf = false; state.dirty = false;
      toast(wasPending ? "제출됨 · 승인 대기" : "저장됨");
      await loadProfile();
    } finally { if (btn) btn.disabled = false; }
    return;
  }

  if (f.id === "resetForm") {
    try {
      const r = await sb.auth.resetPasswordForEmail(txt("rs-email"), { redirectTo: location.origin + location.pathname });
      state.authErr = !!r.error;
      state.authMsg = r.error ? (/rate|seconds/i.test(r.error.message) ? "잠시 뒤에 다시 보내 주세요." : "보내기 실패: " + r.error.message) : "메일 발송됨 · 메일의 링크에서 새 비밀번호 설정";
    } finally { if (btn) btn.disabled = false; }
    state.dirty = false; render(); return;
  }
  if (f.id === "newPwForm") {
    const a = document.getElementById("np-1").value, b2 = document.getElementById("np-2").value;
    try {
      if (a !== b2) { toast("두 비밀번호가 다름"); return; }
      const r = await sb.auth.updateUser({ password: a });
      if (r.error) { toast(/different|same/i.test(r.error.message) ? "지금 비밀번호와 다르게 정해 주세요." : "변경 실패: " + r.error.message); return; }
      state.recovery = false; state.dirty = false; toast("비밀번호 변경됨"); render();
    } finally { if (btn) btn.disabled = false; }
    return;
  }
  if (f.id === "authForm") {
    const email = txt("au-email"), password = document.getElementById("au-pw").value;
    try {
      if (state.authMode === "login") {
        const r = await sb.auth.signInWithPassword({ email, password });
        if (r.error) {
          const m = r.error.message || "";
          state.authErr = true;
          state.authMsg = /confirm/i.test(m) ? "가입 확인 메일의 링크를 먼저 눌러 주세요." : /invalid/i.test(m) ? "이메일 또는 비밀번호 불일치" : "로그인 실패: " + m;
        } else { state.authMsg = ""; }
      } else {
        const tm = (document.querySelector('input[name="au-team"]:checked') || {}).value || "men";
        const r = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname, data: { team: tm } } });
        if (r.error) { state.authErr = true; state.authMsg = "가입 실패: " + r.error.message; }
        else if (!r.data.session) { // 이메일 확인이 켜져 있으면 세션이 없다 → 바로 로그인 시도
          const li = await sb.auth.signInWithPassword({ email, password });
          state.authMode = "login"; state.authErr = !!li.error;
          state.authMsg = li.error ? "가입 완료 · 확인 메일의 링크를 누른 뒤 로그인해 주세요." : "";
        }
        else { state.authMsg = ""; }
      }
    } finally { if (btn) btn.disabled = false; }
    state.dirty = false; render(); return;
  }

  try {
    if (f.id === "playerForm") {
      const name = txt("pf-name");
      if (!name) { toast("이름을 입력해 주세요."); return; }
      if (!document.getElementById("hf-consent").checked) { toast("정보 사용 동의를 받은 뒤 저장해 주세요."); return; }
      const prevPid = f.dataset.pid || null;
      const row = {
        name, ...readPos("pf-pos"), club_year: normNy(txt("pf-ny")),
        height: num("pf-height"), weight: num("pf-weight"), exp: num("pf-exp"),
        weight_exp: document.getElementById("pf-wexp").value, adjust: {}, number: num("pf-num"),
        sort: prevPid ? ((state.players[prevPid] || {}).order ?? 99) : Object.keys(state.players).length + 1,
      };
      // 1년차 전력분석은 기본(저장 안 함) → 체크를 빼면 analyst_off
      let titles = [...document.querySelectorAll('input[name="pf-t"]:checked')].map(x => x.value);
      if (row.club_year === 1 || (row.club_year === 2 && today().getMonth() < 2)) { row.analyst_off = !titles.includes("analyst"); titles = titles.filter(k => k !== "analyst"); } else row.analyst_off = false;
      let id = prevPid;
      if (prevPid) ok(await sb.from("players").update(row).eq("id", prevPid));
      else id = ok(await sb.from("players").insert(row).select("id").single()).id;
      ok(await sb.from("health").upsert({ player_id: id, consent: true, updated_at: new Date().toISOString() }));
      // 직책 (관리자·주장은 전체 권한) · 연락처
      if (titles.slice().sort().join() !== ((state.players[id] || {}).titles || []).slice().sort().join()) ok(await sb.rpc("set_member_titles", { target: id, new_titles: titles }));
      const phone = fmtPhone(txt("pf-phone"));
      if (fmtSid(txt("pf-sid")) == null) { toast("학번을 확인해 주세요."); return; }
      await saveSid(id, txt("pf-sid"));
      if (phone !== ((state.contacts || {})[id] || "")) ok(await sb.from("player_contacts").upsert({ player_id: id, phone: phone || null, updated_at: new Date().toISOString() }));
      state.editPid = id;
      toast(prevPid ? "저장됨" : `${name} 선수 추가됨`);
    } else if (f.id === "jpSrcForm") {
      const u = document.getElementById("jps-url").value.trim(), role = document.getElementById("jps-role").value;
      const pl = u.match(/[?&]list=([A-Za-z0-9_-]{10,64})/), ch = u.match(/youtube\.com\/(@[^/?#\s]+)/);
      let ref = null, kind = null;
      if (pl) { ref = pl[1]; kind = "playlist"; } else if (ch) { ref = decodeURIComponent(ch[1]); kind = "channel"; } else if (/^@\S+$/.test(u)) { ref = u; kind = "channel"; }
      if (!ref) { toast("유튜브 채널(@이름)이나 재생목록 주소를 넣어 주세요."); return; }
      const id = (kind === "playlist" ? "pl-" : "ch-") + ref.replace(/^@/, "").slice(0, 40);
      ok(await sb.from("jp_sources").insert({ id, kind, ref, label: kind === "channel" ? ref : "재생목록", role }));
      try { await sb.rpc("jp_sync_now"); } catch (e) { /* 다음 예약 때 */ }
      jp().loaded = false; toast("추가됨 · 영상은 몇 분 뒤 반영");
    } else if (f.id === "vidForm") {
      const y = parseYt(document.getElementById("vd-url").value);
      if (!y) { toast("유튜브 재생목록이나 영상 주소를 넣어 주세요."); return; }
      const row = { ...y, category: document.getElementById("vd-cat").value, title: txt("vd-title"), date: txt("vd-date") || null, note: txt("vd-note") || null, ...vidYearFix(txt("vd-title"), Number(txt("vd-year")) || null), both_teams: document.getElementById("vd-both").checked };
      if (f.dataset.id) ok(await sb.from("videos").update(row).eq("id", f.dataset.id)); else ok(await sb.from("videos").insert(row));
      state.ytUpd = null; toast(f.dataset.id ? "수정됨" : "영상 추가됨");
    } else if (f.id === "noteForm") {
      const row = { player_id: state.myPid, date: txt("nt-date"), good: null, fix: null, next: null, body: document.getElementById("nt-body").value.trim() || null, shared: document.getElementById("nt-share").checked, updated_at: new Date().toISOString() };
      if (!row.body) { toast("메모를 써 주세요."); return; }
      ok(await sb.from("training_notes").upsert(row, { onConflict: "player_id,date" }));
      state.noteDate = row.date; toast("노트 저장됨");
    } else if (f.id === "prMetaForm") {
      const title = txt("pr-title"), goal = txt("pr-goal");
      if (await prSave(f.dataset.d, p => { p.title = title; p.goal = goal; })) toast("저장됨");
      return;
    } else if (f.id === "prBlockForm") {
      const bi = f.dataset.b, title = txt("pb-title"), minutes = num("pb-min"), split = document.getElementById("pb-split").value === "pos";
      closeSheet();
      await prSave(prDateNow(), p => {
        const groupsFor = old => split ? PRACTICE_GROUPS.map(([name, pos]) => (old || []).find(g => g.name === name) || { name, pos, drills: [] }) : [{ name: "공통", pos: [], drills: (old || []).flatMap(g => g.drills || []) }];
        if (bi === "new") p.blocks.push({ title, minutes, groups: groupsFor(null) });
        else { const b = p.blocks[Number(bi)]; const was = (b.groups || []).length > 1; b.title = title; b.minutes = minutes; if (was !== split) b.groups = groupsFor(was ? null : b.groups); }
      });
      return;
    } else if (f.id === "prDrillForm") {
      const bi = Number(f.dataset.b), gi = Number(f.dataset.g), n = txt("pd-name"); if (!n) return;
      const d = { n, m: num("pd-min") || null, note: txt("pd-note") || undefined };
      closeSheet();
      if (await prSave(prDateNow(), p => { p.blocks[bi].groups[gi].drills.push(d); })) toast(`${n} 추가됨`);
      return;
    } else if (f.id === "boxForm") {
      const name = txt("bx-name"); if (!name) return;
      closeSheet();
      if (await boxWrite("insert", { player_id: editCtx.pid, slot: editCtx.slot, block: f.dataset.b, op: "add", name, rx: txt("bx-rx") || null })) toast(`${name} 추가됨`);
      return;
    } else if (f.id === "profileForm") {
      const phone = fmtPhone(txt("pr-phone"));
      if (phone && !/^[0-9+ -]{7,20}$/.test(phone)) { toast("전화번호를 확인해 주세요."); return; }
      if (fmtSid(txt("pr-sid")) == null) { toast("학번을 확인해 주세요."); return; }
      if (wPrivOn("pr-w") != null) ok(await sb.rpc("set_weight_private", { on_: wPrivOn("pr-w") }));
      if (wPrivOn("pr-h") != null) ok(await sb.rpc("set_height_private", { on_: wPrivOn("pr-h") }));
      ok(await sb.rpc("update_my_profile", { info: { club_year: normNy(txt("pr-ny")), height: wPrivOn("pr-h") ? "" : txt("pr-h"), weight: wPrivOn("pr-w") ? "" : txt("pr-w"), exp: txt("pr-exp"), weight_exp: document.getElementById("pr-wexp").value } }));
      if (phone !== ((state.contacts || {})[state.myPid] || "")) ok(await sb.from("player_contacts").upsert({ player_id: state.myPid, phone: phone || null, updated_at: new Date().toISOString() }));
      await saveSid(state.myPid, txt("pr-sid"));
      toast("내 정보 저장됨");
    } else if (f.id === "hsForm") {
      const st = Number(document.getElementById("hs-st").value);
      toast((await dbWrite("tests", "insert", { player_id: f.dataset.pid, date: iso(today()), hs_stage: st })).queued ? "연결되면 저장" : `핸드스탠드 ${st}단계 변경됨`);
    } else if (f.id === "eventForm") {
      let start = txt("ev-start"), end = txt("ev-end") || start, dates = null;
      if (end < start) { toast("끝 날짜가 시작보다 빠름"); return; }
      if (txt("ev-t1") && txt("ev-t2") && txt("ev-t2") <= txt("ev-t1")) { toast("끝 시간이 시작보다 빠름"); return; }
      const tour = !!f.dataset.tour, pickEl = document.getElementById("ev-pick"), rg = tour ? document.getElementById("ev-region").value : null;
      if (pickEl && pickEl.checked) {
        dates = [...document.querySelectorAll("#ev-days input:checked")].map(x => x.value).sort();
        if (!dates.length) { toast("경기 있는 날을 하나 이상 골라 주세요."); return; }
        start = dates[0]; end = dates.at(-1);
        if (dates.length === dDiff(end, start) + 1) dates = null; // 다 고르면 그냥 기간
      }
      const row = { name: txt("ev-name"), kind: document.getElementById("ev-kind").value, format: tour ? document.getElementById("ev-fmt").value : null, region: rg, trip: tour ? (EV_DAYTRIP.includes(rg) ? "day" : "stay") : null, start_date: start, end_date: end, dates, start_time: txt("ev-t1") || null, end_time: txt("ev-t1") && txt("ev-t2") || null, info: txt("ev-info") || null, note: null };
      if (tour) { row.must_weeks = Number(document.getElementById("ev-must").value); const md0 = [...document.querySelectorAll("#ev-mdays input:checked")].map(x => Number(x.value));
        if (row.must_weeks && !md0.length) { toast("필참 요일을 골라 주세요."); return; }
        row.must_days = md0.join() === semTeamDays(start).join() ? null : md0; }
      { const dr = tour || row.kind === "party" ? dueRead(start, row.start_time, !f.dataset.id) : { due: null }; if (dr.err) { toast(dr.err); return; } row.vote_due = dr.due; }
      if (tour) { const pick = (f.querySelector('[name="fr-to"]:checked') || {}).value === "pick"; row.vote_to = pick ? [...f.querySelectorAll("#fr-to-list input:checked")].map(x => x.value) : null; if (pick && !row.vote_to.length) { toast("투표 대상을 골라 주세요."); return; } }
      const er = f.dataset.id ? await sb.from("events").update(row).eq("id", f.dataset.id) : await sb.from("events").insert(row).select().maybeSingle(); ok(er);
      const vn = ["major", "minor", "party"].includes(row.kind) ? await vnSync("event", f.dataset.id || (er.data || {}).id, row.name, row.info) : "";
      toast((f.dataset.id ? "저장됨 · 프로그램 조정됨" : `${tour ? "대회" : "일정"} 추가됨 · 프로그램 조정됨`) + vn);
    } else if (f.id === "noticeForm") {
      ok(await sb.from("notices").insert({ title: txt("nt-title"), body: document.getElementById("nt-body").value.trim() || null, pinned: document.getElementById("nt-pin").checked, notify: document.getElementById("nt-push").checked }));
      toast(document.getElementById("nt-push").checked ? "공지 등록 · 알림 발송됨" : "공지 등록됨");
    } else if (f.id === "cupEntryForm") {
      const kind = f.dataset.kind, id = f.dataset.id, en = new Set([...f.querySelectorAll('input[name="en"]:checked')].map(x => x.value)), st = [...f.querySelectorAll('input[name="st"]:checked')].map(x => x.value);
      for (const p of st) en.add(p); // 주전은 엔트리에 자동 포함
      ok(await sb.from("entries").delete().eq("kind", kind).eq("ref_id", id));
      if (en.size) ok(await sb.from("entries").insert([...en].map(player_id => ({ kind, ref_id: id, player_id, starter: st.includes(player_id) }))));
      cupState().edit = false; toast(`엔트리 ${en.size}명 · 주전 ${st.length}명`);
    } else if (f.id === "setMemForm") {
      const C = cupState(), kind = f.dataset.kind, id = f.dataset.id, prev = ((C.lineups[kind + ":" + id] || {})[C.set]) || {};
      const data = { ...prev, members: [...f.querySelectorAll('input[type="checkbox"]:checked')].map(x => x.value) };
      ok(await sb.from("lineups").upsert({ team_id: TEAM.id, kind, ref_id: id, set_no: C.set, data, updated_at: new Date().toISOString() }));
      ((C.lineups[kind + ":" + id] = C.lineups[kind + ":" + id] || {}))[C.set] = data;
      toast(`${C.set}세트 ${data.members.length}명 저장`); state.dirty = false; render(); return;
    } else if (f.id === "lu6Form") {
      const C = cupState(), kind = f.dataset.kind, id = f.dataset.id, v = k => (document.getElementById(k) || {}).value || "";
      const slots = [1, 2, 3, 4, 5, 6].map(z => v(`lu6-${z}`)), lib = [v("lu6-l0"), v("lu6-l1")].filter(Boolean);
      if (slots.some(x => !x) || new Set(slots).size !== 6) { toast("I~VI 여섯 자리를 겹치지 않게 골라 주세요"); return; }
      if (new Set(lib).size !== lib.length) { toast("리베로 1 · 2를 다른 사람으로 골라 주세요"); return; }
      if (lib.some(x => slots.includes(x))) { toast("코트 6명은 리베로로 고를 수 없음"); return; }
      const bench = [...f.querySelectorAll(".lu6-b:checked")].map(x => x.value).filter(x => !slots.includes(x) && !lib.includes(x));
      const prev = ((C.lineups[kind + ":" + id] || {})[C.set]) || {}, data = { ...prev, lu: { slots, lib, bench } };
      ok(await sb.from("lineups").upsert({ team_id: TEAM.id, kind, ref_id: id, set_no: C.set, data, updated_at: new Date().toISOString() }));
      ((C.lineups[kind + ":" + id] = C.lineups[kind + ":" + id] || {}))[C.set] = data;
      toast(`${C.set}세트 라인업 저장 · 교체 ${bench.length}명`); state.dirty = false; render(); return;
    } else if (f.id === "serveForm") {
      const C = cupState(), kind = f.dataset.kind, id = f.dataset.id;
      const rows = Array.from({ length: 15 }, (_, i) => ({ pid: (f.querySelector(`.ss-p[data-i="${i}"]`) || {}).value || null, chk: !!(f.querySelector(`.ss-chk[data-i="${i}"]`) || {}).checked }));
      const prev = ((C.lineups[kind + ":" + id] || {})[C.set]) || {};
      const data = { ...prev, team: txt("ss-team"), court: txt("ss-court"), coachHead: txt("ss-head"), coach1: txt("ss-c1"), coach2: txt("ss-c2"), captain: document.getElementById("ss-cap").value || null, rows };
      ok(await sb.from("lineups").upsert({ team_id: TEAM.id, kind, ref_id: id, set_no: C.set, data, updated_at: new Date().toISOString() }));
      ((C.lineups[kind + ":" + id] = C.lineups[kind + ":" + id] || {}))[C.set] = data;
      toast(`${C.set}세트 서브 타순 저장됨`); state.dirty = false; render(); return;
    } else if (f.id === "entryForm") {
      const kind = f.dataset.kind, id = f.dataset.id, pids = [...f.querySelectorAll('input[type="checkbox"]:checked')].map(x => x.value);
      ok(await sb.from("entries").delete().eq("kind", kind).eq("ref_id", id));
      if (pids.length) ok(await sb.from("entries").insert(pids.map(player_id => ({ kind, ref_id: id, player_id }))));
      closeSheet(); toast(`엔트리 ${pids.length}명 저장`);
    } else if (f.id === "ptForm") {
      const rows = ["S1", "S2"].map(k => ({ team_id: TEAM.id, key: k, start_time: txt(`pt-${k}-s`), end_time: txt(`pt-${k}-e`) || null }));
      if (rows.some(r => r.end_time && r.end_time <= r.start_time)) { toast("끝 시간이 시작보다 빠름"); return; }
      ok(await sb.from("practice_times").upsert(rows));
      toast("정규 훈련 시간 저장됨");
    } else if (f.id === "ptDayForm") {
      const date = txt("ptd-date"), off = (f.querySelector('[name="chg-kind"]:checked') || {}).value === "off", note = txt("ptd-note") || null;
      if (!state.teamOff[date] && !state.ptimes[date] && !baseTeam(date)) { toast("정규 훈련 날이 아님"); return; }
      if (off) {
        ok(await sb.from("team_off").upsert({ team_id: TEAM.id, date, note }));
        if (state.ptimes[date]) ok(await sb.from("practice_times").delete().eq("key", date));
        await prNtHide(date); toast("그날 정규 훈련 없음으로 지정됨");
      } else {
        const st = txt("ptd-s"), en = txt("ptd-e") || null;
        if (!st) { toast("시작 시간을 넣어 주세요."); return; }
        if (en && en <= st) { toast("끝 시간이 시작보다 빠름"); return; }
        ok(await sb.from("practice_times").upsert({ team_id: TEAM.id, key: date, start_time: st, end_time: en, note }));
        if (state.teamOff[date]) { ok(await sb.from("team_off").delete().eq("date", date)); await prNtHide(date, false); }
        toast("그날 훈련 시간 변경됨");
      }
    } else if (f.id === "friendlyForm") {
      const st = txt("fr-start") || null, en = txt("fr-end") || null;
      if (st && en && en <= st) { toast("끝 시간이 시작보다 빠름"); return; }
      const pick = (f.querySelector('[name="fr-to"]:checked') || {}).value === "pick", to = pick ? [...f.querySelectorAll("#fr-to-list input:checked")].map(x => x.value) : null;
      if (pick && !to.length) { toast("투표할 사람을 골라 주세요."); return; }
      const row = { date: txt("fr-date"), opponent: teamNorm(txt("fr-opp")), format: document.getElementById("fr-fmt").value, start_time: st, end_time: en, place: txt("fr-place") || null, info: txt("fr-info") || null, note: null, vote_to: to };
      { const dr = dueRead(row.date, st, !f.dataset.id); if (dr.err) { toast(dr.err); return; } row.vote_due = dr.due; }
      const fr = f.dataset.id ? await sb.from("friendlies").update(row).eq("id", f.dataset.id) : await sb.from("friendlies").insert(row).select().maybeSingle(); ok(fr);
      const vn = await vnSync("friendly", f.dataset.id || (fr.data || {}).id, frName(row.opponent), row.info);
      toast((f.dataset.id ? "저장됨" : "교류전 추가됨 · 그 주 프로그램 조정됨") + vn);
    } else if (f.id === "openForm") {
      const st = txt("op-s") || null, en = txt("op-e") || null;
      if (st && en && en <= st) { toast("끝 시간이 시작보다 빠름"); return; }
      const dr = document.getElementById("vt-due-d").dataset.touched ? dueRead(txt("op-date"), st, !f.dataset.id && !f.dataset.joint) : { due: null }; if (dr.err) { toast(dr.err); return; }
      if (f.dataset.joint) { if (!st || !en) { toast("시작 · 끝 시간을 넣어 주세요."); return; } ok(await sb.rpc("joint_set", { d: f.dataset.joint, st, en, cancel: null }));
        if ((dr.due ? Date.parse(dr.due) : 0) !== (f.dataset.due ? Date.parse(f.dataset.due) : 0)) ok(await sb.rpc("joint_due", { d: f.dataset.joint, due: dr.due })); toast("저장됨"); }
      else if (f.dataset.id) { // 시간을 안 바꿨으면 시간은 안 씀(노션 훈련 시간 따라가던 것 유지)
        const row = { date: txt("op-date"), place: txt("op-place") || null, note: txt("op-note") || null, vote_due: dr.due };
        if ((st || "") !== f.dataset.s || (en || "") !== f.dataset.e) Object.assign(row, { start_time: st, end_time: en });
        ok(await sb.from("open_sessions").update(row).eq("id", f.dataset.id)); toast("저장됨");
      } else ok(await sb.from("open_sessions").insert({ date: txt("op-date"), start_time: st, end_time: en, place: txt("op-place") || null, note: txt("op-note") || null, vote_due: dr.due }));
      if (!f.dataset.joint && !f.dataset.id) toast("자율 훈련 추가됨");
    } else if (f.id === "termForm") {
      const st = txt("tm-s") || null, en = txt("tm-e") || null, jf = txt("tm-j") || null;
      if (st && en && en <= st) { toast("종강이 개강보다 빠름"); return; }
      if (jf && en && jf <= en) { toast("합동 훈련 시작이 종강보다 빠름"); return; }
      ok(await sb.from("terms").upsert({ id: f.dataset.id, start_date: st, end_date: en, joint_from: jf, updated_at: new Date().toISOString() }));
      toast("학사일정 저장됨 · 프로그램 조정됨");
    } else if (f.id === "lvForm" || f.id === "lvLineupForm" || f.id === "lvPtsForm") {
      await lvSubmit(f); return;
    } else if (f.id === "ctEditForm") {
      await ctEditSave(f); return;
    } else if (f.id === "ctPtsForm") {
      await ctPtsSave(); return;
    } else if (f.id === "ctCfgForm") {
      ctCfgSave(); return;
    } else if (f.id === "ctLineupForm") {
      await ctLineupSave(f); return;
    } else if (f.id === "scForm") {
      const link = txt("scf-link"), yt = link && parseYt(link) ? link : ""; // 영상 링크 한 칸: 유튜브면 yt, 치지직이면 vod
      let vodIn = yt ? "" : link;
      if (/^(?:https?:\/\/)?naver\.me\//.test(vodIn)) { // 공유 단축 주소 → 서버에서 풀어서 치지직 주소로
        const { data, error } = await sb.functions.invoke("resolve-link", { body: { url: /^https?:/.test(vodIn) ? vodIn : "https://" + vodIn } });
        if (error || !data || !data.url) { toast("영상 링크를 확인해 주세요"); return; }
        vodIn = data.url; }
      const vod = vodIn ? parseVod(vodIn) : null;
      if (vodIn && !vod) { toast("영상 링크를 확인해 주세요"); return; }
      const tmIn = teamNorm(txt("scf-team")), team = !tmIn || tmIn === SNU_NAME ? null : tmIn, old = f.dataset.id ? sc().matches.find(x => x.id === f.dataset.id) : null;
      if (old && !!old.team !== !!team && (ctReady(old) || (sc().events[old.id] || []).length)) { toast("라인업·기록이 있어서 서울대배구부 ↔ 다른 팀은 바꿀 수 없음"); return; }
      const R0 = old ? ctRules(old) : { pts: {} }, to = Math.round(Number(txt("scf-to"))) || 21;
      const rules = { bo: txt("scf-bo") !== "0", to: to >= 1 && to <= 99 ? to : 21, pts: R0.pts || {} };
      const row = { rules, title: txt("scf-title"), stage: txt("scf-stage") || null, date: txt("scf-date") || null, team, opponent: teamNorm(txt("scf-opp")) || null, recorder: txt("scf-rec") || null, division: txt("scf-div") === "9" ? "9" : "6", yt: yt || null, vod, kind: txt("scf-kind") === "friendly" ? "friendly" : "match", focus: ["us", "opp"].includes(txt("scf-focus")) ? txt("scf-focus") : null };
      sc().mk = row.kind; // 저장한 종류 목록으로
      const r = f.dataset.id ? await sb.from("scout_matches").update(row).eq("id", f.dataset.id).select().maybeSingle() : await sb.from("scout_matches").insert(row).select().maybeSingle(); ok(r);
      closeSheet(); toast("저장됨"); await scoutLoad();
      if (!f.dataset.id && r.data && r.data.id) { pushInner(); state.scoutId = r.data.id; sc().tab = "court"; sc().sel.set = 1; state.dirty = false; render(); if (can("analysis")) ctLineupForm(); } // Next: Lineup Setup
      return;
    } else if (f.id.startsWith("cmp")) {
      if (await campusSubmit(f) === false) return;
    } else if (f.id === "voteForm" && f.querySelector(".vote-days")) {
      const rows = [...f.querySelectorAll(".vd-row")].map(x => x.querySelector("input:checked"));
      if (rows.some(x => !x)) { toast("날짜마다 참 · 불참을 골라 주세요"); return; }
      const days = rows.filter(x => x.value === "1").map(x => x.name.slice(3)), going = days.length > 0, all = days.length === rows.length, r = f.querySelector('input[name="vt-r"]:checked');
      if (!all && rsnMiss(r, "vt")) return;
      { const prev = evVotesOf("event", f.dataset.id)[state.myPid]; if (!await evLateLog("event", f.dataset.id, evWhat(prev, going))) return; }
      ok(await sb.from("event_votes").upsert({ kind: "event", ref_id: f.dataset.id, player_id: state.myPid, going, days, mode: null, at_time: null, reason: all ? null : (r ? r.value : "etc"), note: all ? null : rsnNote(r, "vt"), updated_at: new Date().toISOString() }, { onConflict: "kind,ref_id,player_id" }));
      document.getElementById("confirmBox").hidden = true; toast(all ? "참 응답됨" : going ? `${days.map(d => md(parseD(d))).join(" · ")} 참 응답됨` : "불참 신청됨");
    } else if (f.id === "voteForm") {
      const g = f.querySelector('input[name="vt-go"]:checked');
      if (!g) { toast("참이나 불참을 골라 주세요"); return; }
      const going = g.value !== "0", mode = PART[g.value] ? g.value : null, at = mode ? txt("vt-t") : null, type = f.dataset.type, id = f.dataset.id, now = new Date().toISOString();
      if (mode && !at) { toast(mode === "late" ? "도착 시각을 넣어 주세요" : "조퇴 시각을 넣어 주세요"); const t = f.querySelector("#vt-t"); if (t) t.focus(); return; }
      if (mode && spanBad(partSpan(type, id), at)) { toast(spanBad(partSpan(type, id), at)); return; }
      if (type === "cup") { const [cid, d] = id.split("|"), r = f.querySelector('input[name="vt-r"]:checked'); if (!going && rsnMiss(r, "vt")) return; ok(await sb.from("cup_avail").upsert({ cup_id: cid, date: d, player_id: state.myPid, going, reason: going ? null : (r ? r.value : "etc"), note: going ? null : rsnNote(r, "vt") }, { onConflict: "cup_id,date,player_id" })); }
      else if (type === "open") { const o = openById(id), prev = o ? o.votes[state.myPid] : undefined, pp = o ? (o.part || {})[state.myPid] || {} : {};
        if (prev === going && (pp.mode || null) === mode && (pp.at || null) === at) { document.getElementById("confirmBox").hidden = true; return; }
        if (o && !await lateLog("open", o.date, id, prev === undefined || prev !== going ? (going ? "in" : "out") : "edit", "vt-late", undefined, mode)) return;
        ok(await sb.from("open_votes").upsert({ session_id: id, player_id: state.myPid, going, mode, at_time: at, updated_at: now }, { onConflict: "session_id,player_id" })); }
      else { const r = f.querySelector('input[name="vt-r"]:checked'), rs = !going || mode, prev = evVotesOf(type, id)[state.myPid];
        if (rs && rsnMiss(r, "vt")) return;
        if (evDueLate(type, id) && prev && prev.going === going && (prev.mode || null) === mode && (prev.at || prev.at_time || null) === at) { document.getElementById("confirmBox").hidden = true; return; }
        if (!await evLateLog(type, id, evWhat(prev, going), mode)) return;
        ok(await sb.from("event_votes").upsert({ kind: type, ref_id: id, player_id: state.myPid, going, mode, at_time: at, days: null, reason: rs ? (r ? r.value : "etc") : null, note: rs ? rsnNote(r, "vt") : null, updated_at: now }, { onConflict: "kind,ref_id,player_id" })); }
      document.getElementById("confirmBox").hidden = true; toast(mode ? PART[mode] + " 응답됨" : going ? "참 응답됨" : "불참 신청됨");
    } else if (f.id === "absForm") {
      const r = f.querySelector('input[name="abs-r"]:checked'), mi = f.querySelector('input[name="abs-m"]:checked'); if (!mi) { toast("참 · 늦참 · 조퇴 · 불참 중 골라 주세요"); return; }
      const mode = mi.value, at = mode === "out" || mode === "in" ? null : txt("abs-t");
      if (mode === "in") { const prev = tvCur(state.myPid, f.dataset.date);
        if (prev === "go" && tinOf(state.myPid, f.dataset.date)) { closeSheet(); return; }
        if (!await lateLog("abs", f.dataset.date, null, "in", "abs-late")) return;
        ok(await sb.from("absences").upsert({ player_id: state.myPid, date: f.dataset.date, mode: "in", at_time: null, reason: "etc", note: null, author: uid() }, { onConflict: "player_id,date" }));
        closeSheet(); toast("참 응답됨"); state.dirty = false; await loadAll(); return; }
      if (mode !== "out" && !at) { toast(mode === "late" ? "도착 시각을 넣어 주세요" : "조퇴 시각을 넣어 주세요"); const t = f.querySelector("#abs-t"); if (t) t.focus(); return; }
      if (mode !== "out" && spanBad(partSpan("abs", null, f.dataset.date), at)) { toast(spanBad(partSpan("abs", null, f.dataset.date), at)); return; }
      if (rsnMiss(r, "abs")) return;
      const had = absOf(state.myPid, f.dataset.date) || partOf(state.myPid, f.dataset.date);
      if (!await lateLog("abs", f.dataset.date, null, had || mode !== "out" ? (tinOf(state.myPid, f.dataset.date) && mode === "out" ? "out" : "edit") : "out", "abs-late", undefined, mode === "out" ? null : mode)) return;
      ok(await sb.from("absences").upsert({ player_id: state.myPid, date: f.dataset.date, mode, at_time: at, reason: r ? r.value : "etc", note: rsnNote(r, "abs"), author: uid() }, { onConflict: "player_id,date" }));
      closeSheet(); toast(mode === "out" ? "불참 신청됨" : PART[mode] + " 신청됨");
    }
    state.dirty = false;
    if (f.dataset.close) closeSheet();
    await loadAll();
  } catch (e) { toast(failMsg(e)); }
  finally { if (btn) btn.disabled = false; }
});

// 기기 시계 · 시간대가 틀리면(서버 시각과 5분 넘게 차이) 로그인 토큰이 바로 만료된 걸로 보여 계속 새로 받다가 막히고 로그인이 풀림 → 맨 위에 안내
// 서버 시각(server_now RPC)과 비교 (오가는 시간의 가운데로). 탭마다 한 번. 예전 토큰의 발급 시각으로 재면 저장된 토큰 나이만큼 틀리게 나와서 안 씀
let clockDone = false;
async function clockCheck() {
  if (clockDone || !sb) return; clockDone = true;
  try {
    const t0 = Date.now(), r = await sb.rpc("server_now"), t1 = Date.now(); if (r.error || !r.data) return;
    const srv = Date.parse(r.data), rtt = t1 - t0; if (!srv || rtt > 10000) { clockDone = false; return; } // 너무 느리면 다음에 다시
    const skew = ((t0 + t1) / 2 - srv) / 1000, old = document.getElementById("clockWarn");
    if (Math.abs(skew) < 300) { if (old) old.remove(); return; }
    if (old) return;
    const h = Math.abs(skew) / 3600, amt = h >= 1 ? `${Math.round(h)}시간` : `${Math.round(Math.abs(skew) / 60)}분`;
    document.body.insertAdjacentHTML("afterbegin", `<div id="clockWarn" class="clock-warn" role="alert"><b>이 기기 시계가 ${amt} ${skew > 0 ? "빠름" : "느림"}</b> — 로그인이 계속 풀릴 수 있음. 컴퓨터 날짜·시간 설정에서 "시간 자동 설정"을 켜고 시간대를 "서울"로 맞춘 뒤 새로고침해 주세요.</div>`);
  } catch (e) { clockDone = false; }
}
/* ---------- 데이터 ---------- */
async function loadProfile() {
  const { data } = await sb.auth.getSession();
  const session = data ? data.session : null;
  state.session = session;
  state.email = session && session.user ? (session.user.email || "") : "";
  if (!session) {
    { const tg = document.getElementById("teamTag"); if (tg) tg.textContent = ""; }
    Object.assign(state, { role: null, admin: false, myPid: null, players: {}, tests: {}, health: {}, inbody: {}, profiles: [], loaded: false, booting: false, dirty: false, selfPlayer: null, selfHealth: null, editingSelf: false });
    render(); return;
  }
  // 이 기기에 저장해 둔 화면 자료가 있으면 먼저 그걸로 보여 주고, 아래에서 새로 받아 조용히 바꿈
  if (!state.loaded) { const s0 = lsGet(snapKey()); if (s0 && s0.me && (s0.me.role === "coach" || s0.me.role === "player")) { try { applyMe(s0.me); buildState(withQueued(s0)); state.loaded = true; state.booting = false; render(); } catch (e) { state.loaded = false; } } }
  // 서버 왕복을 겹쳐서: 내 프로필 · 팀 설정을 한꺼번에, 저장본이 있으면 팀 자료도 바로 같이 받기 시작
  const early = state.loaded && !state.booting && state.canWrite ? loadAll(true) : null;
  let r;
  const [pr0, tm0] = await Promise.all([
    sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle().then(x => x, e => ({ error: e })),
    sb.from("teams").select("*").then(x => x, () => null),
  ]);
  r = pr0; teamRows = tm0 && Array.isArray(tm0.data) ? tm0.data : null;
  if (r.error) {
    // 연결이 없으면 이 기기에 저장해 둔 것으로
    const snap = isNetErr(r.error) ? lsGet(snapKey()) : null;
    if (!snap || !snap.me) { state.offline = true; state.booting = false; render(); return; }
    r = { data: { role: snap.me.role, player_id: snap.me.player_id, team_id: snap.me.team } };
  }
  await loadTeam(r.data ? r.data.team_id : "men");
  applyMe({ role: r.data ? r.data.role : "pending", super: !!(r.data && r.data.super), player_id: r.data ? r.data.player_id : null });
  state.introSeen = !(r.data && r.data.intro_seen === false);
  // 저장본으로 먼저 보여 줬는데 이제 권한이 없으면(승인 취소 등) 저장본을 지우고 처음부터
  if (!state.canWrite && state.loaded) { lsDel(snapKey()); location.reload(); return; }
  const again = !!state.loaded && !state.booting; // 로그인 상태 새로 고침(앱으로 돌아올 때 등): 화면이 같으면 그대로 둠
  if (state.canWrite) await (early || loadAll(again));
  else if (state.role === "pending" && state.myPid) await loadSelf();
  state.booting = false; render(again);
}
// 내 권한 (프로필·저장본 둘 다에서). team 이 있으면(저장본) 팀 설정도
function applyMe(me) {
  if (me.teamObj) { setTeam(me.teamObj); document.documentElement.dataset.team = TEAM.id; const tg = document.getElementById("teamTag"); if (tg) tg.textContent = TEAM.label; }
  state.role = me.role; state.superAdmin = !!me.super; state.myPid = me.player_id || null;
  state.coach = state.role === "coach";
  state.staff = state.coach || myStaff().length > 0;
  state.viewAs = pickView(); state.admin = state.viewAs !== "player";
  state.canWrite = state.role === "coach" || state.role === "player";
}
// 승인 대기 중인 사람이 자기가 낸 정보를 다시 불러올 때
async function loadSelf() {
  const [pl, hl, pp, sd] = await Promise.all([
    sb.from("players").select("*").eq("id", state.myPid).maybeSingle(),
    sb.from("health").select("consent").eq("player_id", state.myPid).maybeSingle(),
    sb.from("player_private").select("*").eq("player_id", state.myPid).maybeSingle(),
    sb.from("player_sids").select("sid").eq("player_id", state.myPid).maybeSingle(),
  ]);
  const r = pl.data, h = hl.data, q = (pp && pp.data) || {};
  state.mySid = (sd && sd.data && sd.data.sid) || "";
  state.selfPlayer = r ? { name: r.name, pos: r.pos, posMore: r.pos_more || [], ny: r.club_year ?? null, height: r.height ?? q.height ?? null, weight: r.weight ?? q.weight ?? null, weightPrivate: !!q.weight_private, heightPrivate: !!q.height_private, exp: r.exp, weightExp: wexpNorm(r.weight_exp), number: r.number } : null;
  state.selfHealth = h ? { consent: h.consent } : null;
}
/* ---------- 오프라인 ----------
 * 마지막으로 불러온 데이터를 이 기기에 저장해 두고(로그아웃하면 지움), 연결이 없으면 그걸로 화면을 보여 준다.
 * 연결이 없을 때 저장한 기록(세트·코어·측정)은 이 기기에 모아 뒀다가 연결되면 올린다. */
const uid = () => (state.session && state.session.user && state.session.user.id) || "anon";
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const lsDel = k => { try { localStorage.removeItem(k); } catch (e) {} };
const snapKey = () => "snuvt-snap-" + uid(), queueKey = () => "snuvt-queue-" + uid();
const queue = () => lsGet(queueKey()) || [];
const isNetErr = e => !navigator.onLine || /fetch|network|load failed|timed? ?out|aborted/i.test(String((e && (e.message || e.details)) || e || ""));
// 저장: 연결이 없으면 모아 둠 → { queued: true }
async function dbWrite(table, op, row, opts) {
  try {
    const q = sb.from(table), r = op === "upsert" ? await q.upsert(row, opts) : await q.insert(row);
    if (r.error) throw r.error;
    return { ok: true };
  } catch (e) {
    if (!isNetErr(e)) throw e;
    const list = queue(); list.push({ table, op, row, opts: opts || null, at: Date.now() }); lsSet(queueKey(), list);
    state.net = false;
    return { queued: true };
  }
}
let flushing = false;
async function flushQueue() {
  if (flushing || !sb || !state.session) return;
  let list = queue(); if (!list.length) return;
  flushing = true; let sent = 0;
  try {
    while (list.length) {
      const it = list[0];
      try {
        const q = sb.from(it.table), r = it.op === "upsert" ? await q.upsert(it.row, it.opts || undefined) : await q.insert(it.row);
        if (r.error && isNetErr(r.error)) break;
        if (r.error) toast("저장 실패한 기록 있음 (" + it.table + ")");
        else sent++;
      } catch (e) { if (isNetErr(e)) break; }
      list.shift(); lsSet(queueKey(), list);
    }
  } finally { flushing = false; }
  if (sent) { toast(`모아 둔 기록 ${sent}건 업로드됨`); await loadAll(); }
}
// 모아 둔 기록을 화면 데이터에 더하기 (올라가기 전에도 보이게)
function withQueued(raw) {
  const out = { ...raw };
  queue().forEach((it, i) => {
    if (!Array.isArray(out[it.table])) return;
    const row = { id: "q" + i, created_at: new Date(it.at).toISOString(), author: uid(), ...it.row };
    let arr = out[it.table];
    out[it.table] = [...arr, row];
  });
  return out;
}
/* 빠른 선수 추가 (가입 안 한 부원 · 여자부처럼 아직 아무도 없을 때): 이름 · 번호 · 포지션만, 관리자 · 주장(서버: 관리자만 players 씀)
   대회 엔트리 · 전력분석 Edit Lineup · 실시간 라인업 창에서. 쓰던 칸 값은 그대로 두었다가 창을 다시 열며 되살림 */
const canQuickAdd = () => can("full") || (!!state.coach && state.viewAs !== "player");
const QP_REOPEN = { cupEntryForm: () => { state.dirty = false; render(); }, ctLineupForm: () => ctLineupForm(), lvLineupForm: () => lvLineupForm() };
let qpBack = null;
const qpBtn = () => canQuickAdd() ? `<button type="button" class="btn small" data-act="qpadd">+ 명단에 선수 추가</button>` : "";
function qpCapture(f) { return f ? [...f.elements].filter(e => e.id || e.name).map(e => ({ id: e.id, name: e.name, type: e.type, value: e.value, checked: e.checked })) : []; }
function qpRestore(fid, snap) {
  const f = document.getElementById(fid); if (!f) return;
  for (const x of snap) { const el = x.id ? document.getElementById(x.id) : x.type === "checkbox" || x.type === "radio" ? [...f.querySelectorAll(`[name="${x.name}"]`)].find(e => e.value === x.value) : f.querySelector(`[name="${x.name}"]`);
    if (!el) continue; if (x.type === "checkbox" || x.type === "radio") el.checked = x.checked; else el.value = x.value; }
}
function qpForm(b) {
  const f = b && b.closest("form"), fid = f ? f.id : null;
  qpBack = fid && QP_REOPEN[fid] ? { fid, snap: qpCapture(f) } : null;
  const el = document.getElementById("sheet");
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>명단에 선수 추가 <span class="small muted">${esc(TEAM.label)}</span></h3><button class="btn link" type="button" data-act="qpcancel">닫기</button></div>
    <form class="f" id="qpForm"><div class="fields">
      <label class="fl">이름<input id="qp-name" required maxlength="20" autocomplete="off"></label>
      <label class="fl">번호<input id="qp-num" type="number" inputmode="numeric" min="0" max="99"></label>
      <label class="fl">포지션<select id="qp-pos">${[["OH", "OH 아웃사이드"], ["MB", "MB 미들"], ["OP", "OP 아포짓"], ["S", "S 세터"], ["Li", "L 리베로"]].map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select></label>
    </div><div class="row"><button class="btn primary" type="submit">추가</button></div></form>`;
  el.hidden = false; document.body.classList.add("noscroll");
  setTimeout(() => { const n = document.getElementById("qp-name"); if (n) n.focus(); }, 50);
}
function qpReturn(newId) {
  const back = qpBack; qpBack = null; closeSheet();
  if (!back) { state.dirty = false; render(); return; }
  QP_REOPEN[back.fid](); qpRestore(back.fid, back.snap);
  // 대회 엔트리에서 넣었으면 엔트리에 바로 체크
  if (newId && back.fid === "cupEntryForm") { const c = document.querySelector(`#cupEntryForm input[name="en"][value="${newId}"]`); if (c) c.checked = true; }
}
async function qpSave() {
  const name = (document.getElementById("qp-name").value || "").trim(); if (!name) return toast("이름을 넣어 주세요");
  const nv = document.getElementById("qp-num").value, number = nv === "" ? null : Number(nv), pos = document.getElementById("qp-pos").value;
  if (number != null && sortedPlayers().some(p => p.number === number)) { if (!await confirmDel(`${number}번은 이미 있음. 그래도 넣을까요?`, "네, 넣을게요")) return; }
  const r = await sb.from("players").insert({ name, pos, number, sort: Object.keys(state.players).length + 1 }).select("*").single();
  if (r.error) return toast(failMsg(r.error));
  const x = r.data; state.players[x.id] = { name, pos, ny: null, height: null, weight: null, exp: null, weightExp: wexpNorm(x.weight_exp), adjust: {}, order: x.sort ?? Object.keys(state.players).length + 1, titles: [], number, military: false };
  toast(`${name} 선수 추가됨`); qpReturn(x.id);
}
// 남자부·여자부 오가기: 총관리자만 (서버 switch_team 도 같은 규칙). 서버에서 내 팀을 바꾸고 처음부터 다시 불러옴
const canSwitchTeam = () => !!state.superAdmin;
async function switchTeam(t) {
  if (!canSwitchTeam()) return;
  if (t === TEAM.id) return;
  const r = await sb.rpc("switch_team", { t });
  if (r.error) { toast(r.error.code === "42501" ? r.error.message : failMsg(r.error)); return; }
  try { lsDel(snapKey()); } catch (e) {}
  // 팀마다 따로 불러오는 화면 자료(전력분석 · 실시간 기록 · 대회 라인업)도 비움 — 안 그러면 다른 팀 경기가 그대로 보임
  state.scout = null; state.live = null; state.cup = null; state.scoutId = null; state.settle = null;
  closeSettings(); toast(`${t === "women" ? "여자부" : "남자부"} 변경됨`);
  state.loaded = false; state.booting = true; render();
  return loadProfile();
}
// 팀 (남자부·여자부): 이름·네트 높이·정규 훈련 요일
const TEAMS_FALLBACK = { men: { id: "men", label: "남자부", net_cm: 243, swap_days: false }, women: { id: "women", label: "여자부", net_cm: 224, swap_days: true } };
let teamRows = null; // loadProfile 이 프로필과 같이 받아 둔 팀 목록(왕복 한 번 줄임)
async function loadTeam(id) {
  let t = teamRows ? teamRows.find(x => x.id === (id || "men")) || null : null; teamRows = null;
  if (!t) try { const q = await sb.from("teams").select("*").eq("id", id || "men").maybeSingle(); if (q.data) t = q.data; } catch (e) { /* 연결 없으면 기본값 */ }
  // 연결이 없으면: 저장본으로 이미 같은 팀을 맞춰 뒀으면 그대로, 아니면 기본값
  if (!t && TEAM.id !== (id || "men")) t = TEAMS_FALLBACK[id] || TEAMS_FALLBACK.men;
  if (t) setTeam(t); document.documentElement.dataset.team = TEAM.id; const tg = document.getElementById("teamTag"); if (tg) tg.textContent = TEAM.label;
}
async function loadAll(soft) {
  let raw = null;
  try {
    const q = [
      sb.from("players").select("*"),
      sb.from("tests").select("*").order("date"),
      sb.from("health").select("player_id, consent, custom"),
      sb.from("events").select("*").order("start_date"),
      sb.from("lift_sets").select("*").order("date"),
      sb.from("team_off").select("*"),
      sb.from("day_picks").select("*"),
      sb.from("friendlies").select("*").order("date"),
      sb.from("absences").select("*").gte("date", [iso(addDays(today(), -120)), seasonRange().from].sort()[0]), // 출석률(시즌)까지
      sb.from("notices").select("*").order("created_at", { ascending: false }).limit(60),
      sb.from("entries").select("*"),
      sb.from("practice_times").select("*"),
      sb.from("player_contacts").select("*"),
      sb.from("program_edits").select("*").order("created_at"),
      sb.from("player_private").select("*"),
      sb.from("practice_plans").select("*"),
      sb.from("videos").select("*").order("sort").order("created_at", { ascending: false }),
      sb.from("training_notes").select("*").order("date", { ascending: false }).limit(200),
      sb.from("open_sessions").select("*").gte("date", [iso(addDays(today(), -60)), seasonRange().from].sort()[0]).order("date"), // 출석률(시즌) 자율 훈련도
      sb.from("open_votes").select("*"),
      sb.from("event_votes").select("*"),
      sb.from("cups").select("*"),
      sb.from("cup_teams").select("*"),
      sb.from("cup_matches").select("*"),
      sb.from("cup_avail").select("*"),
      sb.from("cup_photos").select("*"),
      sb.from("terms").select("*"),
      sb.rpc("guest_cal"),
      sb.from("guest_votes").select("host_team,date,start_time,end_time").gte("date", iso(addDays(today(), -14))),
      sb.rpc("guest_list"),
      sb.from("vote_late").select("*").gte("date", [iso(addDays(today(), -14)), seasonRange().from].sort()[0]).order("created_at", { ascending: false }), // 출석률(시즌) 마감 후 · 당일 변경까지
      sb.rpc("team_absent", { since: [iso(addDays(today(), -120)), seasonRange().from].sort()[0] }), // 불참 명단(사유 없이)은 모두
      sb.rpc("team_votes"),
      sb.rpc("team_part", { since: [iso(addDays(today(), -120)), seasonRange().from].sort()[0] }), // 늦참 · 조퇴 명단(시각만)은 모두
      sb.rpc("joint_votes", { d1: iso(addDays(today(), -14)), d2: iso(addDays(today(), 60)) }), // 방학 합동 자율 훈련 다른 팀 투표
      sb.rpc("joint_plans", { d1: iso(addDays(today(), -14)), d2: iso(addDays(today(), 60)) }), // 그날 다른 팀 훈련 계획
      sb.from("player_sids").select("player_id,sid"), // 학번: 본인 것 · sid 권한이면 모두(RLS)
      sb.from("vote_comments").select("kind,ref_id").in("kind", ["open", "train", "friendly", "event"]).gte("created_at", addDays(today(), -45).toISOString()), // 훈련 줄 댓글 수
      sb.from("vote_nr_seen").select("key,n"), // 마감 지난 미응답 [확인] (attend 모두 같이, 2026-12-20)
    ];
    if (state.coach) q.push(sb.from("profiles").select("*").order("created_at"));
    const res = await Promise.all(q);
    const [pl, ts, hl, evq, lq, toq, dpq, frq, abq, nq, enq, ptq, ctq, peq, pvq, ppq, vdq, tnq, osq, ovq, vtq, cuq, ctmq, cmq, caq, cpq, tmq, gcq, gvq, glq, vlq, tabq, tvq, tpq, jvq, jpq, sdq, vcq, nsq] = res, pr = state.coach ? res[39] : null;
    for (const r of [pl, ts, hl]) if (r.error) throw r.error;
    const rows = r => r && !r.error && Array.isArray(r.data) ? r.data : [];
    raw = { players: pl.data, tests: ts.data, health: hl.data, events: evq && !evq.error ? evq.data : null,
      lift_sets: rows(lq), team_off: rows(toq), day_picks: rows(dpq), friendlies: rows(frq), absences: rows(abq), notices: rows(nq), entries: rows(enq), practice_times: rows(ptq), player_contacts: rows(ctq), program_edits: rows(peq), player_private: rows(pvq), practice_plans: rows(ppq), nr_seen: rows(nsq), vc_cnt: rows(vcq), videos: rows(vdq), training_notes: rows(tnq), open_sessions: rows(osq), open_votes: rows(ovq), event_votes: rows(vtq), cups: rows(cuq), cup_teams: rows(ctmq), cup_matches: rows(cmq), cup_avail: rows(caq), cup_photos: rows(cpq), terms: rows(tmq), guest_cal: gcq && !gcq.error ? gcq.data : null, guest_votes: rows(gvq), guest_list: rows(glq), vote_late: rows(vlq), team_absent: rows(tabq), team_votes: rows(tvq), team_part: rows(tpq), joint_votes: rows(jvq), joint_plans: rows(jpq), player_sids: rows(sdq), profiles: pr && !pr.error ? pr.data : [],
      me: { role: state.role, player_id: state.myPid, team: TEAM.id, super: !!state.superAdmin, teamObj: { id: TEAM.id, label: TEAM.label, net: TEAM.net, swap: TEAM.swap } } };
    // 기기에 남기는 사본에는 연락처와 다른 사람 키·몸무게를 넣지 않음
    lsSet(snapKey(), { ...raw, training_notes: (raw.training_notes || []).filter(r => r.player_id === state.myPid), player_contacts: (raw.player_contacts || []).filter(r => r.player_id === state.myPid), player_sids: (raw.player_sids || []).filter(r => r.player_id === state.myPid), player_private: (raw.player_private || []).filter(r => r.player_id === state.myPid) }); state.net = true;
  } catch (e) {
    raw = lsGet(snapKey());
    if (!raw) { state.offline = true; render(); return; }
    state.net = false;
  }
  buildState(arCut(withQueued(raw)));
  state.loaded = true; state.offline = false;
  render(soft === true);
  if (state.net && queue().length) flushQueue();
  if (state.net) { jointEnsure(); prNtOpenEnsure(); tvSync(); }
}
// 정규 훈련 투표 알림용: 다음 3주의 훈련 날 · 열림 시각을 서버에 적음(바뀌었을 때만, 서버 tv_push 가 알림)
let _tvSent = "";
async function tvSync() {
  if (!state.myPid) return;
  const mon = mondayOf(iso(today())), rows = [];
  for (let k = 1; k <= 3; k++) { const wk = dAdd(mon, 7 * k), dates = [];
    for (let j = 0; j < 7; j++) { const d = dAdd(wk, j), i = infoOn(d); if (tvOn(d) && i.slot === "team" && !i.teamOff) dates.push(d); }
    rows.push({ wk, dates, open: tvOpenAt(wk).toISOString() }); }
  const key = JSON.stringify(rows); if (key === _tvSent) return; _tvSent = key;
  try { await sb.rpc("tv_weeks_sync", { rows }); } catch (e) { _tvSent = ""; }
}
// 방학 합동 자율 훈련은 3주 앞까지 자동으로 만들어 둠(팀마다 한 줄, 서버 joint_ensure)
let _jointAsked = "";
async function jointEnsure() {
  const t = iso(today()), ds = [];
  for (let k = 0; k < 21; k++) { const d = dAdd(t, k); if (!state.jointHave.has(d) && vacJointOn(d)) ds.push(d); }
  const key = TEAM.id + ds.join(); if (!ds.length || key === _jointAsked) return; _jointAsked = key;
  try { const r = await sb.rpc("joint_ensure", { ds }); if (!r.error && r.data && r.data.length) loadAll(true); } catch (e) { /* 다음에 다시 */ }
}
// 노션 일정 훈련 줄(남녀부 = 두 팀) → 그날 자율 훈련(투표) 자동 생성. 정규 훈련 · 교류전 · 대회 · 팀 행사 · OB전 · 이미 자율 훈련 있는 날은 뺌(서버 notion_open_ensure)
let _ntOpenAsked = "";
async function prNtOpenEnsure() {
  const t = iso(today()), ds = Object.keys(state.practice || {}).filter(d => d >= t && state.practice[d].notion && !opensOn(d).length && !isTeamDay(infoOn(d)) && !["match", "tryout"].includes(infoOn(d).slot) && !partyOn(d).length && !obOn(d)).sort().slice(0, 60);
  const key = TEAM.id + ds.join(); if (!ds.length || key === _ntOpenAsked) return; _ntOpenAsked = key;
  try { const r = await sb.rpc("notion_open_ensure", { ds }); if (!r.error && r.data && r.data.length) loadAll(true); } catch (e) { /* 다음에 다시 */ }
}
function buildState(raw) {
  const n = v => v == null ? null : Number(v);
  const lif = {};
  for (const r of raw.lift_sets || []) (lif[r.player_id] = lif[r.player_id] || []).push({ id: r.id, date: r.date, name: r.name, lift: r.lift, kg: Number(r.kg), reps: r.reps, rir: r.rir, author: r.author, created: r.created_at });
  state.lifts = lif;
  state.teamOff = Object.fromEntries((raw.team_off || []).map(r => [r.date, { note: r.note }]));
  const fr = {};
  for (const r of raw.friendlies || []) (fr[r.date] = fr[r.date] || []).push({ id: r.id, opponent: r.opponent, format: r.format, start: r.start_time ? String(r.start_time).slice(0, 5) : "", end: r.end_time ? String(r.end_time).slice(0, 5) : "", place: r.place || "", note: r.note || "", info: r.info || "", due: r.vote_due || null, to: Array.isArray(r.vote_to) && r.vote_to.length ? r.vote_to : null });
  state.friendlies = fr;
  const op = {}, vt = {};
  const vp = {};
  for (const r of raw.open_votes || []) { (vt[r.session_id] = vt[r.session_id] || {})[r.player_id] = !!r.going; if (r.going && r.mode) (vp[r.session_id] = vp[r.session_id] || {})[r.player_id] = { mode: r.mode, at: hhmm(r.at_time) }; }
  state.jointHave = new Set(); state.jointOff = {};
  for (const r of raw.open_sessions || []) { if (r.joint) { state.jointHave.add(r.date); if (r.canceled) { state.jointOff[r.date] = r.id; continue; } }
    (op[r.date] = op[r.date] || []).push({ id: r.id, date: r.date, start: r.start_time || "", end: r.end_time || "", place: r.place || TRAIN_PLACE, note: r.note || "", created: r.created_at || "", due: r.vote_due || null, joint: !!r.joint, votes: vt[r.id] || {}, part: vp[r.id] || {} }); }
  state.opens = op;
  const jo = {};
  for (const r of raw.joint_votes || []) (jo[r.date] = jo[r.date] || []).push({ name: r.name, team: r.team_id, going: !!r.going, mode: r.going && r.mode || "", at: r.going ? hhmm(r.at_time) : "" });
  state.jointOther = jo;
  state.jointPlans = Object.fromEntries((raw.joint_plans || []).map(r => [r.date, { team: r.team_id, title: r.title || "", goal: r.goal || "", blocks: Array.isArray(r.blocks) ? r.blocks : [] }]));
  state.vcCnt = {}; for (const r of raw.vc_cnt || []) state.vcCnt[r.kind + ":" + r.ref_id] = (state.vcCnt[r.kind + ":" + r.ref_id] || 0) + 1;
  state.nrSeen = (raw.nr_seen || []).map(r => r.key + "#" + r.n);
  state.late = (raw.vote_late || []).map(r => ({ id: r.id, pid: r.player_id, kind: r.kind, date: r.date, ref: r.ref_id, what: r.what, mode: r.mode || "", reason: r.reason, at: r.created_at, seen: !!r.seen_at }));
  const ev = {};
  const evp = {};
  const evd = {};
  for (const r of raw.team_part || []) if (r.kind !== "abs") { const k = r.kind + ":" + r.ref_id + ":" + r.player_id; if (r.mode === "day") (evd[k] = evd[k] || []).push(r.date); else evp[k] = r; }
  for (const r of raw.team_votes || []) { const x = evp[r.kind + ":" + r.ref_id + ":" + r.player_id]; (ev[r.kind + ":" + r.ref_id] = ev[r.kind + ":" + r.ref_id] || {})[r.player_id] = { going: !!r.going, reason: "", note: "", mode: x && r.going ? x.mode : "", at: x && r.going ? hhmm(x.at_time) : "", days: evd[r.kind + ":" + r.ref_id + ":" + r.player_id] ? evd[r.kind + ":" + r.ref_id + ":" + r.player_id].sort() : null, ref: r.ref_id }; }
  for (const r of raw.event_votes || []) (ev[r.kind + ":" + r.ref_id] = ev[r.kind + ":" + r.ref_id] || {})[r.player_id] = { going: !!r.going, reason: r.reason || "", note: r.note || "", mode: r.going && r.mode || "", at: r.going ? hhmm(r.at_time) : "", days: Array.isArray(r.days) ? [...r.days].sort() : null, ref: r.ref_id };
  state.evVotes = ev;
  buildCups(raw);
  state.terms = (raw.terms || []).map(r => ({ id: r.id, start: r.start_date || "", end: r.end_date || "", jf: r.joint_from || "" })).sort((a, b) => a.id.localeCompare(b.id));
  buildGuest(raw);
  const ab = {}, pa = {}, ti = {};
  for (const r of raw.team_absent || []) (ab[r.player_id] = ab[r.player_id] || {})[r.date] = { id: null, reason: "", note: "" };
  for (const r of raw.team_part || []) if (r.kind === "abs" && r.mode === "in") (ti[r.player_id] = ti[r.player_id] || {})[r.date] = true; else if (r.kind === "abs") (pa[r.player_id] = pa[r.player_id] || {})[r.date] = { id: null, mode: r.mode, at: hhmm(r.at_time), reason: "", note: "" };
  for (const r of raw.absences || []) {
    if (r.mode === "in") { if (ab[r.player_id]) delete ab[r.player_id][r.date]; if (pa[r.player_id]) delete pa[r.player_id][r.date]; (ti[r.player_id] = ti[r.player_id] || {})[r.date] = true; continue; }
    if (ti[r.player_id]) delete ti[r.player_id][r.date];
    if (r.mode && r.mode !== "out") { if (ab[r.player_id]) delete ab[r.player_id][r.date]; (pa[r.player_id] = pa[r.player_id] || {})[r.date] = { id: r.id, mode: r.mode, at: hhmm(r.at_time), reason: r.reason, note: r.note || "" }; }
    else { if (pa[r.player_id]) delete pa[r.player_id][r.date]; (ab[r.player_id] = ab[r.player_id] || {})[r.date] = { id: r.id, reason: r.reason, note: r.note || "" }; }
  }
  state.absences = ab; state.part = pa; state.tin = ti;
  state.notices = (raw.notices || []).map(r => ({ id: r.id, title: r.title, body: r.body || "", pinned: !!r.pinned, created: r.created_at, vk: r.vote_kind || "", vr: r.vote_ref || "" }));
  const en = {};
  const stt = {};
  for (const r of raw.entries || []) { (en[r.kind + ":" + r.ref_id] = en[r.kind + ":" + r.ref_id] || new Set()).add(r.player_id); if (r.starter) (stt[r.kind + ":" + r.ref_id] = stt[r.kind + ":" + r.ref_id] || new Set()).add(r.player_id); }
  state.entries = en; state.starters = stt;
  state.ptimes = Object.fromEntries((raw.practice_times || []).map(r => [r.key, { start: String(r.start_time).slice(0, 5), end: r.end_time ? String(r.end_time).slice(0, 5) : "", note: r.note || "", created: r.created_at || null }]));
  const pk = {};
  for (const r of raw.day_picks || []) (pk[r.player_id] = pk[r.player_id] || {})[r.date] = r.pick;
  state.picks = pk;
  state.events = raw.events ? raw.events.map(r => ({ id: r.id, name: r.name, kind: r.kind, start: r.start_date, end: r.end_date, dates: r.dates && r.dates.length ? r.dates : null, t1: r.start_time ? String(r.start_time).slice(0, 5) : "", t2: r.end_time ? String(r.end_time).slice(0, 5) : "", note: r.note, info: r.info || "", format: r.format || null, trip: r.trip || "", region: r.region || "", files: Array.isArray(r.files) ? r.files : [], to: r.vote_to && r.vote_to.length ? r.vote_to : null, must: r.must_weeks ?? null, mdays: Array.isArray(r.must_days) && r.must_days.length ? r.must_days.map(Number) : null, cut: r.cut || null, due: r.vote_due || null, created: r.created_at || null })).map(evCut) : null;
  // 졸업생은 팀 명단에서 빼고 따로 둔다 (기록만 남음)
  state.alumni = (raw.players || []).filter(r => r.alumni).map(r => ({ id: r.id, name: r.name, pos: r.pos, left: r.left_on })).sort((a, b) => String(b.left || "").localeCompare(String(a.left || "")));
  state.players = Object.fromEntries((raw.players || []).filter(r => !r.alumni).map(r => [r.id, {
    name: r.name, pos: r.pos, posMore: r.pos_more || [], ny: r.club_year ?? null, height: r.height, weight: r.weight, exp: r.exp,
    weightExp: wexpNorm(r.weight_exp), adjust: r.adjust || {}, order: r.sort, titles: r.titles || [], analystOff: !!r.analyst_off, number: r.number ?? null, military: !!r.military, joined: r.created_at ? iso(new Date(r.created_at)) : "",
  }]));
  // 다른 팀을 보고 있는 총관리자는 그 팀에 내 선수 정보가 없음 → 관리자로만
  if (state.coach && state.myPid && !state.players[state.myPid]) state.myPid = null;
  // 내 직책 → 맡은 일 (관리자·주장은 role coach)
  const myT = titlesOf(state.players[state.myPid]);
  if (myT.join() !== (state.titles || []).join()) {
    state.titles = myT;
    state.staff = state.coach || myStaff().length > 0;
    state.viewAs = pickView();
    state.admin = state.viewAs !== "player";
  }
  state.sids = Object.fromEntries((raw.player_sids || []).filter(r => r.sid).map(r => [r.player_id, r.sid]));
  state.contacts = Object.fromEntries((raw.player_contacts || []).map(r => [r.player_id, fmtPhone(r.phone || "")]));
  for (const r of raw.player_private || []) if (state.players[r.player_id]) Object.assign(state.players[r.player_id], { height: r.height == null ? null : Number(r.height), weight: r.weight == null ? null : Number(r.weight), weightPrivate: !!r.weight_private, heightPrivate: !!r.height_private });
  state.videos = (raw.videos || []).map(r => ({ id: r.id, kind: r.kind, cat: r.category, title: r.title, yt: r.yt, date: r.date, note: r.note || "", year: r.year ?? null, both: !!r.both_teams }));
  state.notes = (raw.training_notes || []).map(r => ({ id: r.id, pid: r.player_id, date: r.date, good: r.good || "", fix: r.fix || "", next: r.next || "", body: r.body || "", shared: !!r.shared }));
  state.practice = prRows(raw.practice_plans); prNtOpens();
  state.edits = (raw.program_edits || []).map(r => ({ id: r.id, pid: r.player_id || null, slot: r.slot, block: r.block, op: r.op, name: r.name, rx: r.rx || "", cue: r.cue || "" }));
  const tests = {};
  for (const r of raw.tests || []) {
    (tests[r.player_id] = tests[r.player_id] || { runs: [] }).runs.push({
      id: r.id, date: r.date, reach: r.reach, cmj: r.cmj, approach: r.approach,
      vert: n(r.vert), maxVert: n(r.max_vert), hsStage: r.hs_stage, hsSec: r.hs_sec, hsWalk: n(r.hs_walk), squat: r.squat, rdl: r.rdl, pull: r.pull,
      sideL: r.side_l, sideR: r.side_r, plank: r.plank, author: r.author, block: n(r.block), sideStep: r.side_step, agility: n(r.pro_agility),
      rsi: n(r.rsi), ktwL: n(r.ktw_l), ktwR: n(r.ktw_r), irD: n(r.ir_d), irN: n(r.ir_n), erD: n(r.er_d), erN: n(r.er_n), hopL: n(r.hop_l), hopR: n(r.hop_r),
    });
  }
  for (const t of Object.values(tests)) t.runs.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  state.tests = tests;
  state.health = Object.fromEntries((raw.health || []).map(r => [r.player_id, {
    consent: r.consent,
    custom: r.custom && typeof r.custom === "object" ? r.custom : {},
  }]));
  state.profiles = raw.profiles || [];
  // 방학 합동 자율 훈련: 지금 일정으로 합동 날이 아니면(대회 전 필참 · 교류전 · 훈련 없음) 숨김
  for (const [d, os] of Object.entries(state.opens)) { const l = os.filter(o => !o.joint || vacJointOn(d)); if (l.length) state.opens[d] = l; else delete state.opens[d]; }
  pushRefresh();
}
/* ---------- 알림 (휴대폰 웹 푸시) ----------
 * 밤 10시: 운동 있는 날 기록이 없으면 (서버 예약 작업이 보냄) · 새 공지
 * 운동 있는 날은 앱이 앞으로 4주치를 계산해 하루 한 번 올려 둠 */
const pushOk = () => typeof navigator !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && location.protocol === "https:";
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
// 카카오톡 등 앱 안 브라우저(웹뷰)는 알림이 안 됨 → 바깥 브라우저로 열기(2026-12-18)
const inApp = () => /KAKAOTALK|Instagram|FBAN|FBAV|NAVER\(|Line\/|; wv\)/.test(navigator.userAgent);
const isAndroid = () => /Android/.test(navigator.userAgent);
const extOk = () => isAndroid(); // 아이폰은 바깥으로 안 보냄(기본 브라우저가 Chrome이면 Chrome으로 열려서, 2026-12-18) → 홈 한 줄만
// 안드로이드 Chrome 말고 다른 브라우저(삼성 인터넷 등)는 알림이 막히면 Chrome으로 열기(2026-12-18)
const notChrome = () => isAndroid() && !inApp() && /SamsungBrowser|Firefox|OPR\/|EdgA|Whale|YaBrowser|MiuiBrowser|HuaweiBrowser/.test(navigator.userAgent);
function openChrome() { const u = location.href; location.href = "intent://" + u.replace(/^https?:\/\//, "") + "#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=" + encodeURIComponent(u) + ";end"; }
const chromeBtn = () => `<button class="btn primary" type="button" data-act="pushchrome">Chrome으로 열기</button>`;
const tmo = (p, ms, tag) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(tag)), ms))]);
function openExt() {
  const u = location.href;
  if (!isAndroid()) return;
  if (/KAKAOTALK/.test(navigator.userAgent)) location.href = "kakaotalk://web/openExternal?url=" + encodeURIComponent(u);
  else if (isAndroid()) location.href = "intent://" + u.replace(/^https?:\/\//, "") + "#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=" + encodeURIComponent(u) + ";end";
}
// 서비스 워커 준비: 등록이 안 돼 있으면 등록하고, 10초 넘으면 실패
async function swReady() {
  if (!(await navigator.serviceWorker.getRegistration())) await navigator.serviceWorker.register("sw.js");
  return Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error("sw")), 10000))]);
}
// 알림 허락 묻기: 옛 방식(콜백) 브라우저도
function askPerm() {
  return tmo(new Promise(res => { try { const r = Notification.requestPermission(v => res(v)); if (r && r.then) r.then(res, () => res(Notification.permission)); } catch (e) { res(Notification.permission); } }), 20000, "perm").catch(() => "timeout");
}
const b64u = s => Uint8Array.from(atob((s + "=".repeat((4 - s.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
function trainDays(pid) {
  const p = playerOf(pid), t = iso(today()), out = [];
  if (!p) return out;
  for (let i = 0; i < 28; i++) { const d = dAdd(t, i); try { if (planOn(p, d).slot !== "rest") out.push(d); } catch (e) { /* 계산 실패한 날은 건너뜀 */ } }
  return out;
}
async function pushSub() {
  if (!pushOk()) return null;
  const reg = await swReady();
  return tmo(reg.pushManager.getSubscription(), 10000, "getsub");
}
// 설정 → 알림 칸 (기기마다)
async function fillPushBox() {
  const box = document.getElementById("pushBox"); if (!box) return;
  let msg = "", row = null;
  if (!playerOf(state.myPid)) msg = "선수 정보 없음";
  else if (inApp()) msg = "inapp";
  else if (!pushOk()) msg = "이 브라우저는 알림 미지원";
  else if (Notification.permission === "denied") msg = "denied";
  else {
    const sub = await pushSub().catch(() => null);
    if (sub) { const r = await sb.from("push_subs").select("endpoint").eq("endpoint", sub.endpoint).maybeSingle(); row = r.data || null; }
  }
  const el = document.getElementById("pushBox"); if (!el) return;
  // 알림은 켜야 함(2026-12-17): 켜짐 + 작은 '알림 끄기'(확인 창: 불이익 감수)
  el.innerHTML = msg === "denied" ? (notChrome() ? `<div class="push-kinds"><span class="small">알림 차단됨</span>${chromeBtn()}</div>` : `<p class="small">알림 차단됨</p>`) : msg === "inapp" ? (extOk() ? `<div class="row"><button class="btn primary" type="button" data-act="pushext">브라우저로 열기</button></div>` : `<p class="small">앱 안 브라우저 · 알림 미지원</p>`) : msg ? `<p class="small">${esc(msg)}</p>` : row ? `<div class="push-kinds"><span class="small">켜짐</span><button class="btn link small" type="button" data-act="pushoff">알림 끄기</button></div>` : `<div class="row"><button class="btn primary" type="button" data-act="pushon">알림 켜기</button></div>`;
}
// 알림 켜기: 공지 · 훈련 · 투표 다 켬
async function pushOn(o) {
  const g = id => document.getElementById(id);
  const e = false, eh = 22, nt = true, vt = true; // 켤 때는 다 켬, 끄는 건 설정 칩
  if (inApp()) return extOk() ? openExt() : toast("알림 꺼짐 · Safari로 열기");
  if (!pushOk()) { pushLog("no push api"); toast("이 브라우저는 알림 미지원"); if (notChrome()) openChrome(); return; }
  pushLog("tap");
  const perm = await askPerm();
  if (perm !== "granted") { pushLog("perm " + perm); toast(perm === "denied" ? "알림 차단됨" : "알림 허용 안 됨"); if (notChrome()) { nudge.st = "chrome"; pushNudge(); return fillPushBox(); } nudge.st = null; pushNudge(); return fillPushBox(); }
  try {
    let sub = await pushSub();
    if (!sub) {
      const k = await sb.rpc("push_pubkey");
      if (k.error || !k.data) throw new Error("key");
      const reg = await swReady();
      sub = await tmo(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(k.data) }), 20000, "subscribe");
    }
    const j = sub.toJSON();
    const r = await sb.from("push_subs").upsert({ endpoint: sub.endpoint, user_id: uid(), player_id: state.myPid, p256dh: j.keys.p256dh, auth: j.keys.auth, morning: false, evening: e, notice: nt, vote: vt, evening_at: eh, train_days: trainDays(state.myPid), updated_at: new Date().toISOString() }, { onConflict: "endpoint" });
    if (r.error) throw r.error;
    lsSet(PUSH_DAY(), iso(today())); lsDel(PUSH_OFF()); nudge.st = "none";
    toast("알림 켜짐");
    fillPushBox(); pushNudge();
  } catch (err) { pushLog("fail " + ((err && (err.name + " " + err.message)) || err)); toast("알림 켜기 실패 · 잠시 뒤 다시 해 주세요"); if (notChrome()) { nudge.st = "chrome"; pushNudge(); } }
}
// 알림 켜기 실패 원인 기록(client_errors, msg 'push: …', 2026-12-18 안드로이드 진단)
const pushLogged = new Set();
function pushLog(m) {
  try {
    if (!sb || !state.session || pushLogged.has(m) || pushLogged.size > 8) return;
    pushLogged.add(m);
    const ver = (((document.querySelector('script[src*="app.js"]') || {}).src || "").split("v=")[1] || "").slice(0, 20);
    sb.from("client_errors").insert({ view: "push", msg: ("push: " + m + " · perm " + (window.Notification ? Notification.permission : "-") + " · sw " + ("serviceWorker" in navigator ? (navigator.serviceWorker.controller ? "on" : "off") : "-") + " · pm " + ("PushManager" in window) + " · sa " + standalone()).slice(0, 300), ua: navigator.userAgent.slice(0, 200), ver }).then(() => {}, () => {});
  } catch (e) { /* 조용히 */ }
}
async function pushOff(quiet) {
  try {
    const sub = await pushSub();
    if (sub) { await sb.from("push_subs").delete().eq("endpoint", sub.endpoint); await sub.unsubscribe(); }
    if (!quiet) { lsSet(PUSH_OFF(), 1); toast("이 기기 알림 꺼짐"); fillPushBox(); }
  } catch (err) { if (!quiet) toast("끄기 실패"); }
}
const PUSH_DAY = () => "snuvt-pushday-" + uid();
// 알림은 무조건 켬(2026-12-17 사용자): 이 기기에서 안 켠 부원에게 닫을 수 없는 '알림 켜기' 창(브라우저가 누름 한 번은 꼭 요구).
// 차단했거나 아이폰 Safari(홈 화면에 추가 전)면 창 대신 홈 맨 아래 한 줄
const nudge = { st: null }, PUSH_OFF = () => "snuvt-pushoff-" + uid(); // 설정에서 직접 끈 기기는 창 다시 안 띄움
async function pushNudge() {
  let st = "none";
  if (playerOf(state.myPid) && !lsGet(PUSH_OFF())) {
    if (nudge.st == null || nudge.st === "denied") {
      if (inApp()) nudge.st = extOk() ? "inapp" : "inappx";
      else if (!pushOk()) { nudge.st = isIOS() && !standalone() ? "ios" : notChrome() ? "chrome" : "none"; if (isAndroid()) pushLog("open no push api"); }
      else if (Notification.permission === "denied") { if (nudge.st !== "denied") pushLog("denied at open"); nudge.st = "denied"; }
      else { const sub = await pushSub().catch(e => { pushLog("open " + (e && e.message)); return null; }); nudge.st = sub ? "none" : "ask"; if (!sub && isAndroid()) pushLog("open ask"); }
    }
    st = nudge.st;
  }
  const g = document.getElementById("pushGate");
  if ((st === "ask" || st === "inapp" || st === "chrome") && !document.getElementById("intro") && state.session) {
    const btn = st === "chrome" ? chromeBtn() : st === "inapp" ? `<button class="btn primary" type="button" data-act="pushext">브라우저로 열기</button>` : `<button class="btn primary" type="button" data-act="nudgeon">알림 켜기</button>`;
    if (g && g.dataset.st !== st) g.remove();
    if (!document.getElementById("pushGate")) document.body.insertAdjacentHTML("beforeend", `<div class="cf-wrap" id="pushGate" data-st="${st}"><div class="cf-card push-gate" role="dialog" aria-modal="true" aria-labelledby="pgH"><p id="pgH" class="cf-h">공지 · 투표 알림</p>${btn}</div></div>`);
  } else if (g) g.remove();
  const el = document.getElementById("pushNudge"); if (!el) return;
  el.innerHTML = st === "denied" ? `<section class="panel nudge"><b>알림 차단됨</b>${notChrome() ? chromeBtn() : ""}</section>`
    : st === "ios" ? `<section class="panel nudge"><b>알림 꺼짐 · 홈 화면에 추가</b></section>`
    : st === "inappx" ? `<section class="panel nudge"><b>알림 꺼짐 · Safari로 열기</b></section>` : "";
}
// 소개 카드: 앱을 열 때마다 뜨고, '다시 보지 않기'를 누르면 다시 안 뜸(profiles.intro_seen + 이 기기)
// [그림(INTRO_PIC), 메뉴 이름, 줄(이름 · 설명 · 볼 수 있는 권한)] — 메뉴 · 화면이 바뀌면 그림과 줄도 같이 고침
const introRow = (a, sub, r) => `<div class="ip-r"><span><b>${a}</b>${sub ? `<small>${sub}</small>` : ""}</span>${r || ""}</div>`;
const introSeg = (l, on) => `<span class="ip-seg">${l.map((x, i) => `<i${i === on ? ' class="on"' : ""}>${x}</i>`).join("")}</span>`;
const introDay = (d, t, c) => `<span${c ? ` class="${c}"` : ""}><b>${d}</b><small>${t || ""}</small></span>`;
const INTRO_PIC = {
  home: () => `<div class="ip-date">11.04<em>.</em></div>${introRow("정규 훈련", "18:00–22:00", introSeg(["참", "늦참", "조퇴", "불참"], 0))}${introRow("서울대배", "11/21–11/22", introSeg(["참", "불참"], -1))}`,
  schedule: () => `<div class="ip-cal">${["일", "월", "화", "수", "목", "금", "토"].map(x => `<small>${x}</small>`).join("")}${introDay(1)}${introDay(2)}${introDay(3)}${introDay(4, "훈련", "on")}${introDay(5)}${introDay(6, "훈련")}${introDay(7, "대회")}${introDay(8, "교류전")}${introDay(9)}${introDay(10)}${introDay(11, "훈련")}${introDay(12)}${introDay(13, "훈련")}${introDay(14)}</div>`,
  practice: () => [["18:00", "워밍업", 20], ["18:20", "리시브", 30], ["18:50", "블로킹", 30], ["19:20", "공격 연계", 40]].map(([t, n, m]) => `<div class="ip-r ip-t"><em>${t}</em><b>${n}</b><small>${m}분</small></div>`).join(""),
  video: () => `<div class="ip-v">${["팀 영상", "일본 고교"].map(t => `<span><i><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg></i><b>${t}</b></span>`).join("")}</div>`,
  cup: () => introRow("서울대배", "대회 6인제 · 11/21–11/22", "<em>참 14</em>") + introRow("연세대와 교류전", "교류전 6인제 · 11/8 (일)", "<em>참 12</em>") + introRow("총장배", "교내 대회", "<em>8팀</em>"),
  analysis: () => [["공격", 72], ["서브", 48], ["리시브", 61], ["블로킹", 35]].map(([n, v]) => `<div class="ip-b"><b>${n}</b><i><u style="width:${v}%"></u></i></div>`).join(""),
  admin: () => [["S", "4년차", 96], ["OH", "2년차", 91], ["MB", "1년차", 88]].map(([q, y, v]) => `<div class="ip-r ip-m"><em>${q}</em><b>부원</b><small>${y}</small><em>${v}%</em></div>`).join(""),
  gear: () => introRow("알림", "", "<em>켜짐</em>") + introRow("화면", "", introSeg(["밝게", "어둡게", "기기 따라"], 0)) + introRow("내 정보", "", "<small>›</small>"),
};
const INTRO_ALL = [
  ["home", "홈", [["오늘", "당일 일정 · 훈련 계획"], ["공지 · 투표", "팀 공지 · 참석 투표 · 댓글"], ["달력", "날짜별 일정 · 참석 명단"]]],
  ["schedule", "일정", [["일정", "월별 달력 · 2주 일정"], ["투표 마감", "훈련 전주 일요일 23:59"], ["일정 관리", "훈련 변경 · 자율 훈련 · 학사일정", "attend"]]],
  ["practice", "훈련", [["훈련 계획", "시간대별 훈련 · 내 포지션"], ["훈련 노트", "훈련 메모"], ["피지컬", "요일별 운동 처방 · 무게 자동 계산"]]],
  ["video", "영상", [["팀 영상", "연도별 경기 영상"], ["일본 고교", "학교 · 대회별 영상 · 대진표"]]],
  ["cup", "대회", [["경기", "대회 · 교류전 · 교내 대회"], ["대회 화면", "투표 · 엔트리 · 라인업 · 대진표"], ["정산", "대회 비용 정산"]]],
  ["analysis", "전력분석", [["경기", "영상 분석 · 실시간 기록"], ["시즌", "팀 · 선수 지표"], ["리포트", "상대 팀 분석 · 팀별 기록"]]],
  ["admin", "관리", [["부원", "가입 승인 · 명단 · 직책", "roster"], ["출석률", "참석 · 불참 · 미응답 집계", "attend"]]],
  ["gear", "설정", [["내 정보", "연락처 · 학번 · 년차"], ["알림", "공지 · 투표 마감 알림"], ["화면", "밝게 · 어둡게 · 기기 따라"]]],
];
// 지금 보기(직책)에서 들어갈 수 있는 화면만 — 부원은 '관리' 장 · '일정 관리' 줄 없음
const introCards = () => INTRO_ALL.map(([k, t, l]) => [k, t, l.filter(x => !x[2] || can(x[2]))]).filter(x => x[2].length);
let INTRO = [];
const INTRO_KEY = () => "snuvt-intro2-" + uid(), intro = { i: 0, on: false };
function introCheck(force) {
  if (document.querySelector("#intro:not(.out)")) return;
  document.querySelectorAll("#intro.out").forEach(e => e.remove());
  if (!force && (intro.on || state.introSeen !== false || !state.loaded || state.booting || state.recovery || !state.role || state.role === "pending" || needsSelfReg() || lsGet(INTRO_KEY()))) return;
  intro.on = true; intro.i = 0; INTRO = introCards();
  document.body.insertAdjacentHTML("beforeend", `<div class="intro-bg" id="intro"><div class="intro" role="dialog" aria-modal="true" aria-label="SNUVT">
    <button class="intro-skip" type="button" data-act="introend">닫기</button>
    <div class="intro-view"><div class="intro-track">${INTRO.map(([k, t, l], i) => `<section class="intro-s" aria-hidden="${i ? "true" : "false"}"><div class="intro-pic ip-${k}" aria-hidden="true">${INTRO_PIC[k]()}</div><h2>${t}</h2><ul class="intro-l">${l.map(([a, d]) => `<li><b>${a}</b><span>${d}</span></li>`).join("")}</ul></section>`).join("")}</div></div>
    <div class="intro-foot"><div class="intro-dots">${INTRO.map((x, i) => `<button type="button" data-act="introdot" data-i="${i}" aria-label="${i + 1}"></button>`).join("")}</div><button class="btn primary intro-next" type="button" data-act="intronext">다음</button><button class="intro-never" type="button" data-act="intronever">다시 보지 않기</button></div>
  </div></div>`);
  document.body.classList.add("noscroll");
  const el = document.querySelector("#intro .intro");
  let x0 = null;
  el.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; }, { passive: true });
  el.addEventListener("touchend", e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) introGo(intro.i + (dx < 0 ? 1 : -1)); }, { passive: true });
  introGo(0);
}
function introGo(i) {
  const bg = document.getElementById("intro"); if (!bg) return;
  intro.i = Math.max(0, Math.min(INTRO.length - 1, i));
  bg.querySelector(".intro-track").style.transform = `translateX(${-100 * intro.i}%)`;
  bg.querySelectorAll(".intro-s").forEach((s, k) => s.setAttribute("aria-hidden", k === intro.i ? "false" : "true"));
  bg.querySelectorAll(".intro-dots button").forEach((d, k) => d.classList.toggle("on", k === intro.i));
  bg.querySelector(".intro-next").textContent = intro.i === INTRO.length - 1 ? "시작" : "다음";
}
// 닫기 · 시작 = 이번만 닫음(앱을 다시 열면 또 뜸), 다시 보지 않기 = profiles.intro_seen + 이 기기
function introEnd(never) {
  const bg = document.querySelector("#intro:not(.out)");
  if (never) { lsSet(INTRO_KEY(), 1); state.introSeen = true; if (sb) sb.rpc("intro_done").then(() => {}, () => {}); }
  if (!bg) return;
  document.body.classList.remove("noscroll");
  bg.classList.add("out"); setTimeout(() => bg.remove(), reduceMotion() ? 0 : 200);
}
document.addEventListener("keydown", ev => {
  if (!document.getElementById("intro")) return;
  if (ev.key === "Escape") introEnd();
  else if (ev.key === "ArrowRight") introGo(intro.i + 1);
  else if (ev.key === "ArrowLeft") introGo(intro.i - 1);
});
// 하루 한 번: 앞으로 4주 운동 있는 날 갱신
async function pushRefresh() {
  if (!pushOk() || !state.myPid || !navigator.onLine || Notification.permission !== "granted" || lsGet(PUSH_DAY()) === iso(today())) return;
  try {
    const sub = await pushSub(); if (!sub) return;
    const r = await sb.from("push_subs").update({ train_days: trainDays(state.myPid), updated_at: new Date().toISOString() }).eq("endpoint", sub.endpoint).select("endpoint");
    if (!r.error) lsSet(PUSH_DAY(), iso(today()));
  } catch (e) { /* 다음에 다시 */ }
}

// 새로고침해도 보던 안쪽 화면(대회 하나 · 전력분석 경기 · 실시간 경기 분석 경기 · 세트)에 그대로 (탭마다, sessionStorage)
const NAV_KEY = "snuvt-nav";
function navSave() {
  try { const L = state.live || {}; sessionStorage.setItem(NAV_KEY, JSON.stringify({ v: state.view, tr: (state.scout || {}).track || null, sl: !!(state.scout || {}).live, sid: state.scoutId || null, ck: (state.cup || {}).key || null, lo: L.open || null, ls: L.set || 1, sc: L.scope || "set" })); } catch (e) {}
}
function navRestore() {
  let n = null; try { n = JSON.parse(sessionStorage.getItem(NAV_KEY) || "null"); } catch (e) {}
  if (!n || n.v !== state.view) return;
  if (n.tr) sc().track = n.tr;
  if (n.sl && state.view === "scout") sc().live = true;
  if (n.sid && state.view === "scout") state.scoutId = n.sid;
  if (n.ck && (state.view === "cup" || state.view === "fr")) cupState().key = n.ck;
  if (n.lo) { const L = lv(); L.open = n.lo; L.set = n.ls || 1; L.scope = n.sc || "set"; L.restored = true; }
}
function boot() {
  const h = (location.hash || "").replace("#", "");
  state.view = VIEWS.includes(h) ? h : h === "player" || h === "rec" ? "plan" : ["week", "load"].includes(h) ? "report" : "home";
  navRestore();
  render();
  const cfg = window.SNUVT_CONFIG || {};
  if (!window.supabase || !cfg.url || !cfg.anonKey || /YOUR/.test(cfg.url + cfg.anonKey)) {
    state.offline = true; state.booting = false; render(); return;
  }
  sb = window.supabase.createClient(cfg.url, cfg.anonKey);
  // 숫자 칸을 고른 채로 마우스 휠을 굴리면 값이 바뀌어 버림 → 휠이면 칸에서 빠져나와 화면만 스크롤
  document.addEventListener("wheel", e => { const t = e.target; if (t && t.tagName === "INPUT" && t.type === "number" && document.activeElement === t) t.blur(); }, { passive: true });
  // 앱 설치·오프라인 (서비스 워커) · 연결되면 모아 둔 기록 올리기
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
  window.addEventListener("online", () => { if (state.canWrite) { flushQueue(); loadAll(true); } });
  // 콜백 안에서 바로 Supabase 를 부르면 멈출 수 있어 다음 틱으로 넘긴다
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "INITIAL_SESSION" || event === "SIGNED_IN") setTimeout(clockCheck, 0);
    if (event === "PASSWORD_RECOVERY") { state.recovery = true; state.dirty = false; }
    if (["INITIAL_SESSION", "SIGNED_IN", "SIGNED_OUT", "USER_UPDATED"].includes(event)) setTimeout(loadProfile, 0);
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && state.canWrite && !state.dirty) loadAll(true);
  });
  // 날짜가 바뀌면 오늘·D-day를 갱신
  let shown = iso(today());
  setInterval(() => { const t = iso(today()); if (t !== shown) { shown = t; state.day = null; state.week = null; if (!state.dirty) render(); else header(); } }, 60 * 1000);
}
if (typeof document !== "undefined" && document.getElementById("main")) {
  document.body.insertAdjacentHTML("beforeend", `<div class="sheet-bg" id="sheet" hidden><div class="sheet" role="dialog" aria-modal="true" data-act="noop"><div class="sheet-body"></div></div></div>`);
  sheetDrag(document.querySelector("#sheet .sheet"));
  document.body.insertAdjacentHTML("beforeend", `<div class="setpanel-bg" id="setpanel" hidden><aside class="setpanel" aria-label="설정" data-act="noop"><div class="setpanel-body"></div></aside></div>`);
  document.body.insertAdjacentHTML("beforeend", `<div class="drawer-bg" id="drawer" hidden data-act="drawerclose"><aside class="drawer" aria-label="전체 메뉴" data-act="noop"><div class="drawer-body"></div></aside></div>`);
  boot();
}

/* ---------- 앱 오류 기록 (client_errors): 부원 휴대폰에서 난 화면 오류를 DB에 남김 (관리자만 봄, 60일 뒤 지움)
 * 우리 파일에서 난 것만 · 같은 오류는 한 번 · 한 번 켤 때 5개까지 · 인터넷 끊김·확장 프로그램 오류는 뺌 */
const errSeen = new Set();
function logClientError(msg, src, stack) {
  try {
    msg = String(msg || "").slice(0, 300);
    if (!msg || errSeen.size >= 5 || errSeen.has(msg) || /ResizeObserver loop|^Script error|Failed to fetch|NetworkError|Load failed|AbortError|NotAllowedError/i.test(msg)) return;
    errSeen.add(msg);
    if (!sb || !state.session || navigator.onLine === false) return;
    const ver = (((document.querySelector('script[src*="app.js"]') || {}).src || "").split("v=")[1] || "").slice(0, 20);
    sb.from("client_errors").insert({ view: String(state.view || "").slice(0, 30), msg, src: src ? String(src).slice(0, 200) : null, stack: stack ? String(stack).slice(0, 1500) : null, ua: navigator.userAgent.slice(0, 200), ver }).then(() => {}, () => {});
  } catch (e) { /* 기록 실패는 조용히 */ }
}
window.addEventListener("error", e => { if (e.filename && !e.filename.startsWith(location.origin)) return; logClientError(e.message, e.filename ? `${e.filename.replace(location.origin, "")}:${e.lineno}:${e.colno}` : "", e.error && e.error.stack); });
window.addEventListener("unhandledrejection", e => { const r = e.reason; logClientError(r && r.message ? r.message : String(r), "promise", r && r.stack); });
