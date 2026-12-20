// 노션 훈련 글 → 앱 훈련 계획(practice_plans) 모양. 서버 함수 index.ts 와 tests/run.js(notion) 가 같이 씀
// 블록 모양(index.ts 가 노션 API를 줄여 만든 것): { k: "p"|"h1"|"h2"|"h3"|"ul"|"ol"|"todo"|"tg"|"q"|"co"|"hr"|"table"|"page"|"db", r: [{t}], ch: [...], rows: [[{t}]], head, id, items: [{id, t, d, e}] }
// 계획 모양: { title, goal, blocks: [{ title, minutes, groups: [{ name: "", drills: [{ n, m, note }] }] }] }

export const plain = (r) => (r || []).map((x) => x.t || "").join("").replace(/\s+/g, " ").trim();
const pad = (n) => String(n).padStart(2, "0");

// 글 속 날짜 → "YYYY-MM-DD". 연도 없으면 now 기준 가까운 해(6달 넘게 지났으면 다음 해)
export function parseDate(text, now) {
  const s = String(text || "");
  let m = s.match(/(20\d\d)\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
  if (m) return ok(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/(?:^|[^\d:])(\d{1,2})\s*월\s*(\d{1,2})\s*일/) || s.match(/(?:^|[^\d:.])(\d{1,2})\s*[/.]\s*(\d{1,2})(?![\d:]|\s*분)(?:\s*\.)?(?=\s*(?:\(|（|[월화수목금토일]|$|\s|[-·|]))/);
  if (!m) return null;
  const mo = Number(m[1]), d = Number(m[2]), n = now || new Date();
  let y = n.getFullYear();
  const cand = new Date(y, mo - 1, d);
  if (cand.getTime() < n.getTime() - 183 * 864e5) y += 1; else if (cand.getTime() > n.getTime() + 183 * 864e5) y -= 1;
  return ok(y, mo, d);
  function ok(y, mo, d) { if (mo < 1 || mo > 12 || d < 1 || d > 31) return null; const x = new Date(Date.UTC(y, mo - 1, d)); return x.getUTCMonth() === mo - 1 ? `${y}-${pad(mo)}-${pad(d)}` : null; }
}
// 날짜 · 요일 괄호를 뺀 제목
export function stripDate(text) {
  return String(text || "")
    .replace(/(20\d\d)\s*[-./년]\s*\d{1,2}\s*[-./월]\s*\d{1,2}\s*일?/, "")
    .replace(/\d{1,2}\s*월\s*\d{1,2}\s*일/, "")
    .replace(/(^|[^\d:])\d{1,2}\s*[/.]\s*\d{1,2}(?![\d:])\.?/, "$1")
    .replace(/[(（]\s*[월화수목금토일]\s*(요일)?\s*[)）]/g, "").replace(/\s[월화수목금토일]요일/, "")
    .replace(/^[\s\-–·|:,.]+|[\s\-–·|:,.]+$/g, "").replace(/\s{2,}/g, " ").trim();
}
const toMin = (h, m) => Number(h) * 60 + Number(m || 0);
// 한 줄: "18:00 몸풀기 15분", "18:00-18:20 토스", "서브 리시브 (30분)", "- 2인 패스 10'"
export function parseLine(text) {
  let s = String(text || "").trim(), start = null, end = null, min = null;
  // 줄 맨 앞 "19시" 같은 시각
  let m = s.match(/^(\d{1,2})\s*시\s*(?:(\d{2})\s*분?)?\s*(?:[-~–—]\s*(\d{1,2})\s*시\s*(?:(\d{2})\s*분?)?)?/);
  if (m && Number(m[1]) < 24) { start = toMin(m[1], m[2]); if (m[3]) end = toMin(m[3], m[4]); s = s.slice(m[0].length); }
  else if ((m = s.match(/[(（\[]?\s*(\d{1,2})\s*[:：]\s*(\d{2})\s*(?:[-~–—]\s*(\d{1,2})\s*[:：]\s*(\d{2}))?\s*[)）\]]?/)) && Number(m[1]) < 24) {
    start = toMin(m[1], m[2]); if (m[3]) end = toMin(m[3], m[4]); s = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length);
  }
  m = s.match(/[(（\[]?\s*(\d{1,3})\s*(?:분|min|mins|')\s*[)）\]]?/i);
  if (m && Number(m[1]) <= 240) { min = Number(m[1]); s = (s.slice(0, m.index) + " " + s.slice(m.index + m[0].length)); }
  if (min == null && start != null && end != null && end > start) min = end - start;
  const title = s.replace(/^[\s\-–·|:.)\]*•]+|[\s\-–·|:,(\[]+$/g, "").replace(/\s{2,}/g, " ").trim();
  return { title, start, end, min };
}
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const LISTY = new Set(["ul", "ol", "todo", "p", "tg"]), LIST = new Set(["ul", "ol", "todo"]);

// 표 → 블록 (머리: 시간 · 훈련/내용/드릴/메뉴 · 분/시간(분) · 비고/메모/포인트)
function fromTable(tb) {
  const rows = (tb.rows || []).map((r) => r.map((c) => plain([c])));
  if (rows.length < 1) return [];
  const head = tb.head || rows[0].some((c) => /시간|훈련|내용|드릴|메뉴|비고|분/.test(c)) ? rows[0] : null, body = head ? rows.slice(1) : rows;
  const col = (re) => head ? head.findIndex((c) => re.test(c)) : -1;
  let ti = col(/^\s*(시간|시각|time)\s*$/i), mi = col(/^\s*(분|소요|시간\s*\(?분\)?|min)/i), ni = col(/훈련|내용|드릴|메뉴|항목|이름|운동/), oi = col(/비고|메모|포인트|설명|노트|note/i);
  if (ti < 0) ti = body.length && body.every((r) => /^\s*\d{1,2}[:：]\d{2}/.test(r[0] || "")) ? 0 : -1;
  if (ni < 0) ni = [0, 1, 2].find((i) => i !== ti && i !== mi && i !== oi && body.some((r) => (r[i] || "").trim())) ?? 0;
  const out = body.map((r) => {
    const tl = ti >= 0 ? parseLine(r[ti] || "") : { start: null, end: null, min: null }, nl = parseLine(r[ni] || "");
    const mm = mi >= 0 ? Number((String(r[mi] || "").match(/\d{1,3}/) || [])[0]) || null : null;
    let note = oi >= 0 ? (r[oi] || "").trim() : "", nm = null;
    const only = note.match(/^\(?\s*(\d{1,3})\s*(?:분|min|')\s*\)?$/i); if (only) { nm = Number(only[1]); note = ""; }
    return { title: nl.title, start: tl.start ?? nl.start, end: tl.end ?? nl.end, min: mm ?? tl.min ?? nl.min ?? nm, drills: note ? [{ n: cut(note, 60), m: 0 }] : [] };
  }).filter((b) => b.title);
  return out;
}

// 하루치 블록들 → 계획
// 머리 줄: '⏰ 훈련 시간' 다음 줄 18:00~21:30 → 시작 시각 / '👤 참여 인원' 아래는 뺌(출석은 앱 투표) / '❗특이사항 · 훈련 목적' 아래 글 → 목표
// 시간이 든 목록 줄 = 블록, 그 아래 줄 = 드릴. 블록 사이 빈 시간은 '휴식' 블록 (보기의 시작 시각 흐름이 노션 시각과 맞게)
const SEC = [["time", /훈련\s*시간|시간\s*$/], ["people", /참여|인원|명단|참석|멤버/], ["goal", /특이\s*사항|목적|목표|메모|공지|포인트/]];
/** @param {any} title @param {any} src @param {number} [endAt] @param {number|null} [dateStart] */
export function toPlan(title, src, endAt = 22 * 60, dateStart = null) {
  let goal = [], cur = null, mode = null, start = null, end = null;
  // 머리 줄 아래 들여쓴 줄(노션 하위 블록)은 머리 다음 줄로 펼침, 끝나면 머리 효과 끝
  src = (src || []).flatMap((b) => { const h = plain(b.r).replace(/^[^\p{L}\p{N}]+/u, ""); return !LIST.has(b.k) && (b.ch || []).length && h.length <= 20 && SEC.some(([, re]) => re.test(h)) ? [{ ...b, ch: [] }, ...b.ch, { k: "_end" }] : [b]; });
  const raw = [];
  const push = (t, ln, drills = []) => { cur = { title: ln.title || t, start: ln.start, end: ln.end, min: ln.min, drills }; raw.push(cur); return cur; };
  const drillOf = (b) => { const ln = parseLine(plain(b.r)); return ln.title ? { n: cut(ln.title, 60), m: ln.min || 0 } : null; };
  const kids = (b) => (b.ch || []).filter((x) => LISTY.has(x.k)).flatMap((x) => [drillOf(x), ...((x.ch || []).filter((y) => LISTY.has(y.k)).map(drillOf))]).filter(Boolean);
  for (const b of src || []) {
    const t = plain(b.r);
    if (b.k === "_end") { mode = null; cur = null; continue; }
    if (b.k === "table") { raw.push(...fromTable(b)); cur = null; mode = null; continue; }
    if (!t) { if (b.k === "hr") cur = null; continue; }
    const g = t.match(/^(?:오늘의?\s*)?목표\s*[:：-]\s*(.+)$/);
    if (g) { goal.push(g[1]); continue; }
    const ln = parseLine(t), isList = b.k === "ul" || b.k === "ol" || b.k === "todo";
    const head = t.replace(/^[^\p{L}\p{N}]+/u, "");
    const sec = !isList && head.length <= 20 && SEC.find(([, re]) => re.test(head));
    if (sec) { mode = sec[0]; cur = null; if (mode === "time" && ln.start != null) { start = ln.start; end = ln.end; } const rest = head.split(/[:：]/).slice(1).join(":").trim(); if (mode === "goal" && rest) goal.push(rest); continue; }
    if (mode === "time" && !isList && ln.start != null && !ln.title) { start = ln.start; end = ln.end; continue; }
    if (mode === "people" && (!isList || ln.end == null)) continue; // 참여 인원 '박준서 (19:00)' 같은 늦참 시각은 블록 아님
    if (mode === "goal" && ln.start == null && ln.min == null) { goal.push(t); continue; }
    if (/^h[123]$/.test(b.k)) { mode = null; push(t, ln, kids(b)); cur.head = true; continue; }
    if (b.k === "q" || b.k === "co" || b.k === "page" || b.k === "db") continue;
    if (!LISTY.has(b.k)) continue;
    mode = null;
    if (cur && cur.head && ln.start == null) { const d = drillOf(b); if (d) cur.drills.push(d, ...kids(b)); continue; }
    if (b.k !== "ul" && b.k !== "ol") continue; // 블록은 목록 줄(•, 1.)만. 글줄 · 체크리스트는 설명으로 보고 뺌
    push(t, ln, kids(b));
  }
  if (end) endAt = end;
  // 분: 적힌 분 → 끝-시작 → 다음 블록 시작까지 → 드릴 합. 끝과 다음 시작 사이가 비면 휴식
  const blocks = [];
  raw.forEach((b, i) => {
    let m = b.min;
    const nx = raw.slice(i + 1).find((x) => x.start != null);
    if (m == null && b.start != null) { if (nx && nx.start > b.start) m = nx.start - b.start; else if (!nx && endAt > b.start) m = endAt - b.start; }
    if (m == null) { const s = b.drills.reduce((a, d) => a + (d.m || 0), 0); if (s) m = s; }
    if (b.title) blocks.push({ title: cut(b.title, 40), minutes: m || 0, groups: [{ name: "", drills: b.drills.slice(0, 30) }] });
    const gap = b.start != null && m && nx && nx === raw[i + 1] ? nx.start - (b.start + m) : 0;
    if (gap > 0 && gap <= 30) blocks.push({ title: "휴식", minutes: gap, groups: [{ name: "", drills: [] }] });
  });
  const first = raw.find((b) => b.start != null);
  const st = start ?? (first ? first.start : null) ?? dateStart;
  const tt = stripDate(title);
  return { title: /^(정규\s*)?(훈련|연습)$/.test(tt) ? null : cut(tt, 60) || null, goal: goal.length ? cut(goal.join(" · "), 200) : null, blocks: blocks.slice(0, 40), start: st != null ? `${pad(Math.floor(st / 60))}:${pad(st % 60)}` : null, end: end != null && end > (st ?? -1) ? `${pad(Math.floor(end / 60))}:${pad(end % 60)}` : null };
}

// 첫 페이지에서 날짜별 훈련 찾기
// - 표(데이터베이스) 줄: 날짜 속성 또는 제목 속 날짜 → { ref: 페이지 id }
// - 하위 페이지: 제목 속 날짜 → { ref }
// - 같은 페이지 안: 날짜가 든 제목(h1~h3) · 토글 아래 내용 → { src: 블록들 }
export function findDays(root, now) {
  const out = [];
  const walk = (blocks) => {
    for (let i = 0; i < (blocks || []).length; i++) {
      const b = blocks[i], t = plain(b.r);
      if (b.k === "db") {
        // 일정 표에 '항목'(훈련 · 대회 · 행사 …) 같은 고르기 칸이 있으면 훈련 줄만, '주체'(남자부 · 여자부 · 남녀부)로 팀
        const items = b.items || [], hasCat = items.some((it) => it.cat);
        for (const it of items) {
          if (hasCat && !/훈련|연습/.test(it.cat || "")) continue;
          const d = (it.d && it.d.slice(0, 10)) || parseDate(it.t, now); if (!d) continue;
          const tm = /남녀|합동|전체/.test(it.who || "") ? null : /여자/.test(it.who || "") ? "women" : /남자/.test(it.who || "") ? "men" : null;
          const at = it.d && /T(\d{2}):(\d{2})/.exec(it.d);
          out.push({ date: d, title: it.t, ref: it.id, edited: it.e, team: tm, at: at ? at[1] + ":" + at[2] : null });
        }
      }
      else if (b.k === "page") { const d = parseDate(t, now); if (d) out.push({ date: d, title: t, ref: b.id, edited: b.d }); }
      else if (/^h[123]$/.test(b.k) || b.k === "tg") {
        const d = parseDate(t, now);
        if (!d) { if (b.k === "tg") walk(b.ch); continue; }
        let src = [...(b.ch || [])];
        if (b.k !== "tg") { const lv = Number(b.k[1]); let j = i + 1; for (; j < blocks.length; j++) { const x = blocks[j]; if (x.k === "db" || (x.k === "page" && parseDate(plain(x.r), now)) || (/^h[123]$/.test(x.k) && (Number(x.k[1]) < lv || parseDate(plain(x.r), now)))) break; src.push(x); } i = j - 1; }
        out.push({ date: d, title: t, src });
      }
    }
  };
  walk(root.blocks);
  // 같은 날 여러 개면 먼저 나온 것
  return out;
}

// AI 변환용: 노션 블록 → 들여쓴 글 (AI가 읽을 원문)
export function toText(src, depth = 0) {
  const mark = { ul: "- ", ol: "1. ", todo: "[ ] ", h1: "# ", h2: "## ", h3: "### ", q: "> " };
  const out = [];
  for (const b of src || []) {
    const pre = "  ".repeat(depth);
    if (b.k === "hr") { out.push(pre + "---"); continue; }
    if (b.k === "table") { for (const r of b.rows || []) out.push(pre + "| " + r.map((c) => plain(c)).join(" | ") + " |"); continue; }
    const t = plain(b.r);
    if (t) out.push(pre + (mark[b.k] || "") + t);
    if ((b.ch || []).length) out.push(toText(b.ch, depth + 1));
  }
  return out.filter(Boolean).join("\n").slice(0, 20000);
}

// AI 답 { title, goal, start, blocks: [{ title, start, end, minutes, drills: [{ name, minutes, note }] }] } → 계획 모양. 이상하면 null
/** @param {any} o @param {number|null} [dateStart] */
export function fromAI(o, dateStart = null) {
  const hm = (s) => { const m = String(s || "").match(/^(\d{1,2}):(\d{2})$/); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; };
  if (!o || !Array.isArray(o.blocks)) return null;
  const raw = o.blocks.filter((b) => b && String(b.title || "").trim()).slice(0, 40).map((b) => {
    const s = hm(b.start), e = hm(b.end);
    let m = Number.isFinite(b.minutes) && b.minutes > 0 ? Math.round(b.minutes) : null;
    if (m == null && s != null && e != null && e > s) m = e - s;
    const drills = (Array.isArray(b.drills) ? b.drills : []).filter((d) => d && String(d.name || "").trim()).slice(0, 30)
      .map((d) => { const x = { n: cut(String(d.name).trim(), 60), m: Number.isFinite(d.minutes) && d.minutes > 0 ? Math.round(d.minutes) : 0 }; const note = String(d.note || "").trim(); if (note) x.note = cut(note, 120); const pp = (Array.isArray(d.people) ? d.people : []).map((n) => String(n).trim()).filter(Boolean); if (pp.length) x.p = pp.slice(0, 30); return x; });
    if (m == null) { const sum = drills.reduce((a, d) => a + d.m, 0); if (sum) m = sum; }
    return { title: cut(String(b.title).trim(), 40), start: s, min: Math.min(m || 0, 600), drills };
  });
  const blocks = [];
  raw.forEach((b, i) => {
    blocks.push({ title: b.title, minutes: b.min, groups: [{ name: "", drills: b.drills }] });
    const nx = raw[i + 1], gap = b.start != null && b.min && nx && nx.start != null ? nx.start - (b.start + b.min) : 0;
    if (gap > 0 && gap <= 30 && !/휴식|쉬는/.test(b.title + nx.title)) blocks.push({ title: "휴식", minutes: gap, groups: [{ name: "", drills: [] }] });
  });
  const st = hm(o.start) ?? (raw.find((b) => b.start != null) || {}).start ?? dateStart;
  const tt = stripDate(String(o.title || "").trim());
  const goal = String(o.goal || "").trim();
  return { title: !tt || /^(정규\s*)?(훈련|연습)$/.test(tt) ? null : cut(tt, 60), goal: goal ? cut(goal, 200) : null, blocks, start: st != null ? `${pad(Math.floor(st / 60))}:${pad(st % 60)}` : null };
}

// 드릴에 적힌 부원 이름 → 명단(players) 연결. roster: [{ id, name }]
// AI 답의 people(이름 목록) 또는 규칙 변환의 '공격: 곽성현, 김도현' 줄 → d.n = '공격', d.p = [{ i: 선수 id | null, n: 이름 }]
export function matchName(n, roster) {
  const s = String(n || "").replace(/\s+/g, "").replace(/\(.*?\)/g, "");
  if (s.length < 2) return null;
  const eq = roster.filter((r) => String(r.name).replace(/\s+/g, "") === s);
  if (eq.length === 1) return eq[0];
  const given = roster.filter((r) => { const x = String(r.name).replace(/\s+/g, ""); return x.length >= 3 && x.slice(1) === s; });
  return given.length === 1 ? given[0] : null;
}
/** @param {any} plan @param {any[]} roster */
export function linkPeople(plan, roster) {
  if (!plan || !roster || !roster.length) return plan;
  for (const b of plan.blocks || []) for (const g of b.groups || []) for (const d of g.drills || []) {
    let label = d.n, names = Array.isArray(d.p) ? d.p.map((x) => (typeof x === "string" ? x : x.n)) : null, fromColon = false;
    if (!names) { const m = String(d.n).match(/^([^:：]{1,12})\s*[:：]\s*(.+)$/); if (!m) continue; label = m[1].trim(); names = m[2].split(/\s*[,，、/·]\s*/); fromColon = true; }
    names = names.map((x) => String(x).trim()).filter(Boolean);
    const hit = names.map((n) => { const r = matchName(n, roster); return { i: r ? r.id : null, n: r ? r.name : n }; });
    const ok = hit.filter((x) => x.i).length;
    if (!hit.length || (fromColon && (!ok || ok * 2 < hit.length))) { delete d.p; continue; } // AI가 준 이름은 명단에 없어도 칩으로
    d.n = label; d.p = hit.slice(0, 30);
  }
  return plan;
}
