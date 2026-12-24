// 2027 주장 노션 훈련 → 앱 훈련 계획(practice_plans) 자동 채우기
// 팀(teams.notion_url) 노션 페이지에서 날짜별 훈련(날짜 든 제목 · 하위 페이지 · 표 줄)을 찾아 그날 계획으로 저장(parse.js)
// - 노션에서 온 계획만(notion_id 있음) 고치고 지움. 앱에서 만든 계획 · 지난 날 · 앱에서 고치거나 지운 노션 계획(notion_at '…|app')은 안 건드림(노션을 다시 고치면 노션 내용으로)
// - 부름: 예약 작업(x-cron, 두 팀 다) · 앱(로그인, 내 팀만, 팀마다 1분에 한 번)
// 노션 키는 Supabase 함수 비밀값 NOTION_TOKEN (주장이 만든 내부 통합, 콘텐츠 읽기만)
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { findDays, linkPeople, toPlan, toText } from "./parse.js";
import { aiErr, aiOn, aiPlan, aiUse } from "./ai.ts";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
let NV = "2022-06-28";
const TOKEN = Deno.env.get("NOTION_TOKEN") || "";

type Rt = { t: string; b?: 1; i?: 1; s?: 1; c?: 1; u?: string };
type Blk = { k: string; r?: Rt[]; ch?: Blk[]; on?: boolean; id?: string; d?: string; rows?: Rt[][]; head?: boolean; url?: string; ic?: string; items?: Row[] };
type Row = { id: string; t: string; d?: string; e: string; cat?: string; who?: string };
type Page = { id: string; t: string; e: string; blocks: Blk[]; parent: string | null };

// 노션 id: 하이픈 있는 UUID 또는 32자리(링크 "2027-4286…" 앞 글자와 붙지 않게 UUID 모양 그대로 찾음)
const hex = (s: string) => ((String(s).match(/[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}(?![0-9a-f])/i) || [""])[0]).replace(/-/g, "").toLowerCase();
const dash = (h: string) => h.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
let calls = 0;
async function api(path: string, body?: unknown) {
  if (++calls > 150) throw new Error("too many");
  for (let n = 0; n < 3; n++) {
    const r = await fetch("https://api.notion.com/v1/" + path, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${TOKEN}`, "Notion-Version": NV, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 429) { await new Promise(res => setTimeout(res, 800 * (n + 1))); continue; }
    if (!r.ok) throw new Error(`notion ${r.status} ${(await r.text()).slice(0, 200)}`);
    return await r.json();
  }
  throw new Error("notion 429");
}
const rt = (a: any[] = []): Rt[] => a.map(x => { const o: Rt = { t: x.plain_text || "" }; const an = x.annotations || {}; if (an.bold) o.b = 1; if (an.italic) o.i = 1; if (an.strikethrough) o.s = 1; if (an.code) o.c = 1; if (x.href) o.u = x.href; return o; }).filter(x => x.t);
const plain = (a: any[] = []) => a.map(x => x.plain_text || "").join("");
function titleOf(p: any) { for (const v of Object.values(p.properties || {}) as any[]) if (v.type === "title") return plain(v.title); return ""; }
// 고르기 칸: '항목' · '종류' · '분류' → cat, '주체' · '팀' · '대상' → who (없으면 첫 고르기 칸이 cat)
function selOf(p: any, re: RegExp) { for (const [k, v] of Object.entries(p.properties || {}) as any[]) if (re.test(k) && (v.type === "select" || v.type === "multi_select")) return v.type === "select" ? (v.select && v.select.name) || "" : (v.multi_select || []).map((x: any) => x.name).join(","); return undefined; }
function dateOf(p: any) { for (const v of Object.values(p.properties || {}) as any[]) if (v.type === "date" && v.date) return v.date.start as string; return undefined; }

async function children(id: string, depth: number): Promise<Blk[]> {
  const out: Blk[] = []; let cur: string | undefined;
  do {
    const j = await api(`blocks/${id}/children?page_size=100${cur ? `&start_cursor=${cur}` : ""}`);
    for (const b of j.results || []) {
      const t = b.type, v = b[t] || {};
      const kids = b.has_children && depth < 3 && !["child_page", "child_database", "table"].includes(t) ? await children(b.id, depth + 1) : undefined;
      if (t === "paragraph") out.push({ k: "p", r: rt(v.rich_text), ch: kids });
      else if (/^heading_[123]$/.test(t)) out.push({ k: "h" + t.slice(-1), r: rt(v.rich_text), ch: kids });
      else if (t === "bulleted_list_item") out.push({ k: "ul", r: rt(v.rich_text), ch: kids });
      else if (t === "numbered_list_item") out.push({ k: "ol", r: rt(v.rich_text), ch: kids });
      else if (t === "to_do") out.push({ k: "todo", r: rt(v.rich_text), on: !!v.checked, ch: kids });
      else if (t === "toggle") out.push({ k: "tg", r: rt(v.rich_text), ch: kids });
      else if (t === "quote") out.push({ k: "q", r: rt(v.rich_text), ch: kids });
      else if (t === "callout") out.push({ k: "co", r: rt(v.rich_text), ic: v.icon && v.icon.emoji || "", ch: kids });
      else if (t === "divider") out.push({ k: "hr" });
      else if (t === "child_page") out.push({ k: "page", id: hex(b.id), r: [{ t: v.title || "" }], d: b.last_edited_time });
      else if (t === "child_database") out.push({ k: "db", id: hex(b.id), r: [{ t: v.title || "" }], items: await dbRows(b.id) });
      else if (t === "table") { const tr = await api(`blocks/${b.id}/children?page_size=100`); out.push({ k: "table", head: !!v.has_column_header, rows: (tr.results || []).map((x: any) => (x.table_row.cells || []).map((c: any) => rt(c).map(s => s.t).join(""))).map((cells: string[]) => cells.map(t => ({ t }))) as any }); }
      else if (t === "column_list" || t === "column" || t === "synced_block") out.push(...(kids || []));
      else if (t === "image") out.push({ k: "img", url: v.type === "external" ? v.external.url : v.file && v.file.url, r: rt(v.caption) });
      else if (t === "bookmark" || t === "link_preview" || t === "embed" || t === "video") out.push({ k: "link", url: v.url || (v.external && v.external.url) || "", r: rt(v.caption) });
      else if (t === "link_to_page" && v.page_id) out.push({ k: "page", id: hex(v.page_id), r: [{ t: "" }] });
    }
    cur = j.has_more ? j.next_cursor : undefined;
  } while (cur);
  return out;
}
async function dbRows(id: string): Promise<Row[]> {
  // 최근 만든 순으로 500줄까지(다음 쪽도 읽음 — 줄이 100개를 넘으면 예전 훈련 줄이 밀려나던 문제)
  const all: any[] = []; let cur: string | undefined;
  for (let n = 0; n < 5; n++) {
    const j = await api(`databases/${id}/query`, { page_size: 100, sorts: [{ timestamp: "created_time", direction: "descending" }], ...(cur ? { start_cursor: cur } : {}) });
    all.push(...(j.results || [])); if (!j.has_more) break; cur = j.next_cursor;
  }
  const rows: Row[] = all.filter((p: any) => p.object === "page" && !p.archived).map((p: any) => ({ id: hex(p.id), t: titleOf(p), d: dateOf(p), e: p.last_edited_time, cat: selOf(p, /항목|종류|분류|구분|카테고리/), who: selOf(p, /주체|팀|대상|부/) }));
  return rows.sort((a, b) => (b.d || b.e).localeCompare(a.d || a.e));
}
const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const pid = (h: string) => dash(h);
const iso = (d: Date) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
const lastRun = new Map<string, number>();

async function syncTeam(team: string, url: string) {
  const root = hex(url); if (!root) return { team, changed: 0, skipped: "no_page" };
  const now = new Date(), from = iso(new Date(now.getTime() - 3 * 86400e3)), to = iso(new Date(now.getTime() + 90 * 86400e3));
  // 주소가 일정 표(데이터베이스) 자체면 그 표만 읽음, 페이지면 페이지 안(표 · 하위 페이지 · 제목)을 찾음
  let isDb = false, rp: any;
  try { rp = await api(`databases/${pid(root)}`); isDb = true; } catch (_) { rp = await api(`pages/${pid(root)}`); }
  const rootBlocks: Blk[] = isDb ? [{ k: "db", id: root, r: [], items: await dbRows(pid(root)) }] : await children(pid(root), 0);
  let days = findDays({ blocks: rootBlocks }, now);
  // 사흘 전 ~ 90일 뒤(지난 며칠은 주장이 고치면 반영). 날짜 없는 하위 페이지(예: '1월 3주차') 안도 한 번 더 찾음 (10개까지)
  for (const b of rootBlocks.filter((x) => x.k === "page" && !days.some((d) => d.ref === x.id)).slice(0, 10)) {
    try { const sub = await children(pid(b.id!), 0); days.push(...findDays({ blocks: sub }, now).map((d) => (d.src ? { ...d, edited: (b as any).d } : d))); } catch (_) { /* 못 읽는 페이지 */ }
  }
  const seen = new Set<string>(); days = days.filter((d: any) => d.date >= from && d.date <= to && (!d.team || d.team === team) && !seen.has(d.date) && (seen.add(d.date), true));
  const { data: have } = await svc.from("practice_plans").select("date,notion_id,notion_at").eq("team_id", team).gte("date", from).lte("date", to);
  const cur = new Map((have || []).map((r: any) => [String(r.date), r]));
  const { data: pl } = await svc.from("players").select("id,name,alumni").eq("team_id", team);
  const roster = (pl || []).filter((r: any) => !r.alumni);
  let changed = 0, aiLeft = 2; const keep = new Set<string>(), emptied = new Set<string>(); const dbg: any[] = []; // 빈 틀로 건너뛴 날 · 노션에서 안 잡혔지만 페이지는 있어 남긴 날(응답 teams[].skip, 점검용)
  for (const d of days) {
    const old: any = cur.get(d.date);
    if (old && !old.notion_id) continue; // 앱에서 만든 계획은 그대로
    const ref = d.ref || `${root}#${d.date}`, at = String(d.ref ? d.edited || "" : rp.last_edited_time || "");
    keep.add(d.date);
    // AI로 정리한 건 notion_at 끝에 "|ai". 키를 넣으면 규칙으로 만든 계획도 한 번 다시 정리, AI가 실패하면 다음 번에 다시
    const want = aiOn() ? at + "|ai" : at;
    if (old && old.notion_id === ref && old.notion_at === want && at) continue;
    if (old && old.notion_id === ref && old.notion_at === at + "|app" && at) continue; // 앱에서 고치거나 지운 계획: 노션을 그 뒤에 다시 고치기 전까지 그대로
    const src = d.ref ? await children(pid(d.ref), 0) : d.src;
    const t0 = (d as any).at as string | null, toM = (x: string | null) => x ? Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5)) : null;
    // deno-lint-ignore no-explicit-any
    let p: any = null, mark = at;
    // 규칙 변환에서 블록이 하나도 없으면 빈 틀 → AI 안 부름(비용 · 횟수 아낌)
    const rule = toPlan(d.title, src, 22 * 60, toM(t0));
    if (rule.blocks.length && aiOn() && aiLeft-- > 0) p = await aiPlan(d.title, src, toM(t0));
    // AI가 '빈 틀'로 봐도 규칙 변환이 시각 든 블록을 찾았으면 규칙 결과로 넣음(양식 이름 그대로 쓴 날도 반영, 같은 판정으로 AI 다시 안 부름)
    if (p && !p.blocks.length && rule.blocks.length) p = { ...rule };
    if (p) mark = want; else { p = rule; if (aiOn()) mark = at + "|r"; }
    linkPeople(p, roster);
    if (!p.blocks.length) { const tx = toText(src); dbg.push({ date: d.date, rule: rule.blocks.length, len: tx.length }); keep.delete(d.date); emptied.add(d.date); continue; } // 빈 틀(아직 안 쓴 날) · 훈련 아닌 글은 안 넣음
    const row = { team_id: team, date: d.date, title: p.title, goal: p.goal, blocks: p.blocks, start_time: p.start, end_time: p.end || (rule.end && (!p.start || rule.start === p.start) ? rule.end : null), published: true, hidden: false, author: null, notion_id: ref, notion_at: mark, updated_at: new Date().toISOString() };
    const { error } = await svc.from("practice_plans").upsert(row, { onConflict: "team_id,date" });
    if (!error) changed++;
  }
  // 노션에서 없어진 날(오늘 뒤) → 앱 계획도 지움 (노션에서 온 것만)
  const today = iso(now);
  // 지우기 전에 노션 페이지를 직접 확인: 휴지통 · 날짜나 항목 · 팀이 바뀐 것만 지움. 못 읽으면(404 포함) 그대로 둠
  const gone: string[] = [];
  for (const r of (have || []).filter((r: any) => r.notion_id && String(r.date) >= today && !keep.has(String(r.date)))) {
    const id = String(r.notion_id);
    if (emptied.has(String(r.date))) { gone.push(r.date); continue; } // 읽어 보니 비어 있음(주장이 내용을 지움)
    if (id.includes("#")) { if (days.length) gone.push(r.date); continue; } // 같은 페이지 안 제목으로 찾은 날
    try {
      const pg = await api(`pages/${dash(id)}`);
      const d = dateOf(pg), cat = selOf(pg, /항목|종류|분류|구분|카테고리/), who = selOf(pg, /주체|팀|대상|부/) || "";
      const otherTeam = !/남녀|합동|전체/.test(who) && (/여자/.test(who) ? "women" : /남자/.test(who) ? "men" : null);
      if (pg.archived || pg.in_trash || (d && d.slice(0, 10) !== String(r.date)) || (cat !== undefined && !/훈련|연습/.test(cat)) || (otherTeam && otherTeam !== team)) gone.push(r.date);
      else dbg.push({ date: r.date, kept: "notion_ok" });
    } catch (e) { dbg.push({ date: r.date, kept: String((e as Error).message) }); } // 404 = 지워졌거나 연동 키가 못 보는 곳으로 옮겨짐 → 구별 안 되니 남김
  }
  if (gone.length) { const { error } = await svc.from("practice_plans").delete().eq("team_id", team).in("date", gone); if (!error) changed += gone.length; }
  return { team, changed, days: days.length, ...(dbg.length ? { skip: dbg } : {}), ...(aiErr ? { ai: aiErr } : {}) };
}

// deno-lint-ignore no-explicit-any
async function diag(ids: string[], url: string) {
  const pages: any[] = [];
  for (const id of ids.slice(0, 5)) {
    try { const db = await api(`databases/${dash(hex(id))}`); pages.push({ id, db: plain(db.title || []), parent: db.parent, props: Object.entries(db.properties || {}).map(([k, v]: any) => k + ":" + v.type) }); continue; } catch (_) { /* 표 아님 */ }
    try { const p = await api(`pages/${dash(hex(id))}`); pages.push({ id, archived: p.archived, trash: p.in_trash, parent: p.parent, edited: p.last_edited_time, title: titleOf(p), date: dateOf(p), cat: selOf(p, /항목|종류|분류|구분|카테고리/), who: selOf(p, /주체|팀|대상|부/), props: Object.fromEntries(Object.entries(p.properties || {}).map(([k, v]: any) => [k, v.type])) }); }
    catch (e) { pages.push({ id, error: String((e as Error).message) }); }
  }
  const root = hex(url); let top: any = null;
  try {
    const j = await api(`blocks/${dash(root)}/children?page_size=100`);
    top = { more: j.has_more, kinds: (j.results || []).map((b: any) => b.type + (b.type === "child_database" ? ":" + hex(b.id) + ":" + (b.child_database?.title || "") : b.type === "child_page" ? ":" + (b.child_page?.title || "") : "")) };
    for (const b of (j.results || []).filter((x: any) => x.type === "child_database")) {
      try { const q = await api(`databases/${b.id}/query`, { page_size: 100, sorts: [{ timestamp: "created_time", direction: "descending" }] }); const rows = (q.results || []).map((p: any) => ({ d: dateOf(p), cat: selOf(p, /항목|종류|분류|구분|카테고리/), who: selOf(p, /주체|팀|대상|부/) })); top[hex(b.id)] = { n: rows.length, more: q.has_more, train: rows.filter((r: any) => /훈련|연습/.test(r.cat || "")).map((r: any) => `${r.d}|${r.who}`).slice(0, 40), cats: [...new Set(rows.map((r: any) => r.cat))] }; }
      catch (e) { top[hex(b.id)] = { error: String((e as Error).message) }; }
    }
  } catch (e) { top = { error: String((e as Error).message) }; }
  // 연동 키가 볼 수 있는 표 전부(검색) + 첫 페이지 아래 구조(깊이 4)
  let dbs: any = null, tree: any[] = [];
  try { const q = await api("search", { filter: { property: "object", value: "database" }, page_size: 50 }); dbs = (q.results || []).map((d: any) => ({ id: hex(d.id), t: plain(d.title || []), parent: d.parent, props: Object.entries(d.properties || {}).map(([k, v]: any) => k + ":" + v.type) })); } catch (e) { dbs = String((e as Error).message); }
  const walk = async (id: string, dep: number, pre: string) => {
    if (tree.length > 120) return;
    let j: any; try { j = await api(`blocks/${id}/children?page_size=100`); } catch (e) { tree.push(pre + "ERR " + (e as Error).message); return; }
    for (const b of j.results || []) {
      const v = b[b.type] || {}; const txt = (v.rich_text ? plain(v.rich_text) : v.title || "").slice(0, 40);
      tree.push(`${pre}${b.type}:${hex(b.id).slice(0, 8)}:${txt}`);
      if (b.has_children && dep < 4 && b.type !== "child_database") await walk(b.id, dep + 1, pre + "  ");
    }
  };
  await walk(dash(root), 0, "");
  return { pages, top, dbs, tree };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!TOKEN) return json({ error: "no_token" }, 200);
  calls = 0;
  let teams: { id: string; notion_url: string | null }[] = [];
  const cronH = req.headers.get("x-cron");
  if (cronH) {
    const { data: kd } = await svc.rpc("push_keys"); const k = (Array.isArray(kd) ? kd[0] : kd) || {};
    if (!k.cron || cronH !== k.cron) return json({ error: "forbidden" }, 403);
    const { data } = await svc.from("teams").select("id,notion_url").not("notion_url", "is", null); teams = data || [];
    // 점검: body { diag: [노션 페이지 id…] } → 페이지 상태 · 첫 페이지 표 모양만 돌려줌(아무것도 안 고침)
    const body = await req.json().catch(() => ({}));
    if (Array.isArray(body.diag)) return json(await diag(body.diag, teams[0]?.notion_url || ""));
    // 점검: { raw: [{ p: 경로, b?: 본문 }], nv?: 노션 API 버전 } → 노션 응답 그대로(읽기만)
    if (Array.isArray(body.raw)) { if (body.nv) NV = String(body.nv); const out: any[] = []; for (const x of body.raw.slice(0, 8)) { try { out.push(await api(String(x.p), x.b)); } catch (e) { out.push({ p: x.p, error: String((e as Error).message) }); } } NV = "2022-06-28"; return json(out); }
    // 점검: { try: { page, title?, team?, models: [모델 id…] } } → 그 글을 모델마다 정리한 결과만 돌려줌(저장 안 함)
    if (body.try) {
      const x = body.try, src = await children(pid(hex(x.page)), 0), { data: pl } = await svc.from("players").select("id,name,alumni").eq("team_id", x.team || "men");
      const roster = (pl || []).filter((r: any) => !r.alumni), out: any = { len: toText(src).length, rule: linkPeople(toPlan(x.title || "", src), roster), ai: [] };
      for (const m of (x.models || []).slice(0, 4)) { const p = await aiPlan(x.title || "", src, null, String(m)); out.ai.push({ ask: m, use: aiUse, err: aiErr, plan: linkPeople(p, roster) }); }
      return json(out);
    }
  } else {
    const auth = req.headers.get("Authorization") || "";
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
    const { data: u } = await sb.auth.getUser(); if (!u || !u.user) return json({ error: "login" }, 401);
    const { data: pr } = await svc.from("profiles").select("team_id,role").eq("id", u.user.id).maybeSingle();
    if (!pr || pr.role === "pending") return json({ error: "member" }, 403);
    if (Date.now() - (lastRun.get(pr.team_id) || 0) < 60e3) return json({ changed: 0, cached: true });
    const { data } = await svc.from("teams").select("id,notion_url").eq("id", pr.team_id); teams = data || [];
  }
  const out = [];
  for (const t of teams) {
    lastRun.set(t.id, Date.now()); calls = 0;
    try { out.push(await syncTeam(t.id, t.notion_url || "")); } catch (e) { out.push({ team: t.id, changed: 0, error: String((e as Error).message || e) }); }
  }
  return json({ changed: out.reduce((a, x: any) => a + (x.changed || 0), 0), teams: out });
});
