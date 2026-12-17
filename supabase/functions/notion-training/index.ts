// 2027 주장 노션 훈련 페이지를 앱 모양으로 돌려줌 (읽기만, 저장 안 함)
// 팀(teams.notion_url)의 노션 페이지와 그 아래 하위 페이지 · 표(데이터베이스) 줄만 읽음 — 다른 페이지 id는 거절
// 노션 키는 Supabase 함수 비밀값 NOTION_TOKEN (주장이 만든 내부 통합, 콘텐츠 읽기만). 1분 캐시 → 주장이 고치면 1분 안에 반영
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const NV = "2022-06-28";
const TOKEN = Deno.env.get("NOTION_TOKEN") || "";

type Rt = { t: string; b?: 1; i?: 1; s?: 1; c?: 1; u?: string };
type Blk = { k: string; r?: Rt[]; ch?: Blk[]; on?: boolean; id?: string; d?: string; rows?: Rt[][]; head?: boolean; url?: string; ic?: string; items?: Row[] };
type Row = { id: string; t: string; d?: string; e: string };
type Page = { id: string; t: string; e: string; blocks: Blk[]; parent: string | null };

const hex = (s: string) => (s.match(/[0-9a-f]{32}/i) || [""])[0].toLowerCase();
const dash = (h: string) => h.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
let calls = 0;
async function api(path: string, body?: unknown) {
  if (++calls > 60) throw new Error("too many");
  for (let n = 0; n < 3; n++) {
    const r = await fetch("https://api.notion.com/v1/" + path, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${TOKEN}`, "Notion-Version": NV, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 429) { await new Promise(res => setTimeout(res, 800 * (n + 1))); continue; }
    if (!r.ok) throw new Error(`notion ${r.status}`);
    return await r.json();
  }
  throw new Error("notion 429");
}
const rt = (a: any[] = []): Rt[] => a.map(x => { const o: Rt = { t: x.plain_text || "" }; const an = x.annotations || {}; if (an.bold) o.b = 1; if (an.italic) o.i = 1; if (an.strikethrough) o.s = 1; if (an.code) o.c = 1; if (x.href) o.u = x.href; return o; }).filter(x => x.t);
const plain = (a: any[] = []) => a.map(x => x.plain_text || "").join("");
function titleOf(p: any) { for (const v of Object.values(p.properties || {}) as any[]) if (v.type === "title") return plain(v.title); return ""; }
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
  const j = await api(`databases/${id}/query`, { page_size: 100, sorts: [{ timestamp: "created_time", direction: "descending" }] });
  const rows: Row[] = (j.results || []).filter((p: any) => p.object === "page" && !p.archived).map((p: any) => ({ id: hex(p.id), t: titleOf(p), d: dateOf(p), e: p.last_edited_time }));
  return rows.sort((a, b) => (b.d || b.e).localeCompare(a.d || a.e));
}
// 부모 줄 (페이지 → 페이지 / 표 → 페이지). 팀 노션 페이지 아래인지 확인
const parents = new Map<string, string | null>();
async function parentOf(id: string): Promise<string | null> {
  if (parents.has(id)) return parents.get(id)!;
  const up1 = (pa: any) => pa.page_id ? hex(pa.page_id) : pa.database_id ? hex(pa.database_id) : pa.block_id ? hex(pa.block_id) : null;
  let o: any; try { o = await api(`pages/${dash(id)}`); } catch (_) { try { o = await api(`blocks/${dash(id)}`); } catch (_) { o = await api(`databases/${dash(id)}`); } }
  const up = up1(o.parent || {}); parents.set(id, up); return up;
}
async function under(id: string, root: string) { let x: string | null = id; for (let n = 0; n < 10 && x; n++) { if (x === root) return true; x = await parentOf(x).catch(() => null); } return false; }

const cache = new Map<string, { at: number; v: Page }>();
async function page(id: string): Promise<Page> {
  const c = cache.get(id); if (c && Date.now() - c.at < 60 * 1000) return c.v;
  const p = await api(`pages/${dash(id)}`);
  const v: Page = { id, t: titleOf(p), e: p.last_edited_time, blocks: await children(dash(id), 0), parent: null };
  const pa = p.parent || {}; v.parent = pa.page_id ? hex(pa.page_id) : null;
  cache.set(id, { at: Date.now(), v }); return v;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (!TOKEN) return json({ error: "no_token" }, 200);
  calls = 0;
  const auth = req.headers.get("Authorization") || "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: u } = await sb.auth.getUser(); if (!u || !u.user) return json({ error: "login" }, 401);
  const { data: pr } = await sb.from("profiles").select("team_id,role").eq("id", u.user.id).maybeSingle();
  if (!pr || pr.role === "pending") return json({ error: "member" }, 403);
  const { data: tm } = await sb.from("teams").select("notion_url").eq("id", pr.team_id).maybeSingle();
  const root = hex((tm && tm.notion_url) || ""); if (!root) return json({ error: "no_page" }, 200);
  let body: any = {}; try { body = await req.json(); } catch (_) { /* 빈 몸 */ }
  const want = hex(String(body.page || "")) || root;
  try {
    if (want !== root && !(await under(want, root))) return json({ error: "outside" }, 403);
    const v = await page(want);
    return json({ ...v, root, parent: want === root ? null : v.parent });
  } catch (e) { return json({ error: String((e as Error).message || e) }, 200); }
});
