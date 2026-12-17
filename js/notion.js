/* ---------- 노션 훈련 (2027~, 주장이 노션에 쓰는 훈련을 그대로 보여 줌) ----------
   서버 함수 notion-training 이 팀 노션 페이지(teams.notion_url)와 하위 페이지 · 표 줄만 읽어 옴(1분 캐시).
   기존 훈련 계획(practice_plans) · 노트 · 피지컬은 그대로 둠. 전역 이름은 ns 접두사 */
const nsPages = {};          // 페이지 id → 받은 내용
let nsCur = null, nsBusy = null, nsErr = "";
const nsHex = s => (String(s || "").match(/[0-9a-f]{32}/i) || [""])[0].toLowerCase();
const nsOn = () => !!nsHex(TEAM.notion);
const nsStamp = t => { if (!t) return ""; const d = new Date(t); return `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const nsDay = s => { if (!s) return ""; const d = new Date(s.length <= 10 ? s + "T00:00:00" : s); return isNaN(d) ? "" : longDate(d); };
const nsUrl = u => /^https?:\/\//i.test(u || "") ? u : "";
function nsRt(r) {
  return (r || []).map(x => { let h = esc(x.t).replace(/\n/g, "<br>");
    if (x.c) h = `<code>${h}</code>`; if (x.b) h = `<b>${h}</b>`; if (x.i) h = `<i>${h}</i>`; if (x.s) h = `<s>${h}</s>`;
    const u = nsUrl(x.u); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${h}</a>` : h; }).join("");
}
const nsPlain = r => (r || []).map(x => x.t).join("");
const nsRow = (id, t, sub) => `<button type="button" class="menu-item ns-row" data-act="nsopen" data-id="${esc(id)}"><span>${esc(t || "제목 없음")}</span><span class="small muted">${esc(sub || "")}</span><span class="go" aria-hidden="true">›</span></button>`;
function nsBlocks(bs) {
  let out = "", list = "";
  const flush = () => { if (list) { out += list + (list.startsWith("<ol") ? "</ol>" : "</ul>"); list = ""; } };
  for (const b of bs || []) {
    const kids = b.ch && b.ch.length ? nsBlocks(b.ch) : "";
    if (b.k === "ul" || b.k === "ol" || b.k === "todo") {
      const tag = b.k === "ol" ? "ol" : "ul", cls = b.k === "todo" ? ' class="ns-todo"' : "";
      if (!list || !list.startsWith(`<${tag}${cls}>`)) { flush(); list = `<${tag}${cls}>`; }
      list += `<li${b.k === "todo" && b.on ? ' class="on"' : ""}>${b.k === "todo" ? `<i class="ns-box" aria-hidden="true"></i>` : ""}${nsRt(b.r)}${kids}</li>`; continue;
    }
    flush();
    if (/^h[123]$/.test(b.k)) out += `<${b.k === "h1" ? "h3" : "h4"} class="ns-${b.k}">${nsRt(b.r)}</${b.k === "h1" ? "h3" : "h4"}>${kids}`;
    else if (b.k === "p") out += nsPlain(b.r).trim() || kids ? `<p>${nsRt(b.r)}</p>${kids}` : "";
    else if (b.k === "tg") out += `<details class="ns-tg"><summary>${nsRt(b.r)}</summary>${kids}</details>`;
    else if (b.k === "q") out += `<blockquote>${nsRt(b.r)}${kids}</blockquote>`;
    else if (b.k === "co") out += `<div class="ns-co">${b.ic ? `<span aria-hidden="true">${esc(b.ic)}</span>` : ""}<div>${nsRt(b.r)}${kids}</div></div>`;
    else if (b.k === "hr") out += `<hr>`;
    else if (b.k === "table") out += `<div class="ns-tbl"><table>${(b.rows || []).map((r, i) => `<tr>${r.map(c => i === 0 && b.head ? `<th>${esc(c.t)}</th>` : `<td>${esc(c.t)}</td>`).join("")}</tr>`).join("")}</table></div>`;
    else if (b.k === "img" && nsUrl(b.url)) out += `<figure><img src="${esc(b.url)}" alt="" loading="lazy">${b.r && b.r.length ? `<figcaption>${nsRt(b.r)}</figcaption>` : ""}</figure>`;
    else if (b.k === "link" && nsUrl(b.url)) out += `<p><a href="${esc(b.url)}" target="_blank" rel="noopener">${b.r && b.r.length ? nsRt(b.r) : esc(b.url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60))}</a></p>`;
    else if (b.k === "page") out += `<div class="ns-list">${nsRow(b.id, nsPlain(b.r), nsStamp(b.d))}</div>`;
    else if (b.k === "db") out += `${nsPlain(b.r) ? `<h4 class="ns-h2">${esc(nsPlain(b.r))}</h4>` : ""}<div class="ns-list">${(b.items || []).map(x => nsRow(x.id, x.t, x.d ? nsDay(x.d) : nsStamp(x.e))).join("") || emptyLine("기록 없음")}</div>`;
  }
  flush(); return out;
}
async function nsLoad(id, force) {
  const key = id || "root", have = nsPages[key];
  if (nsBusy || (!force && have && Date.now() - have._at < 60000)) return;
  nsBusy = key;
  try { const r = await sb.functions.invoke("notion-training", { body: id ? { page: id } : {} });
    const d = r.data || {}; nsErr = r.error ? "fail" : d.error || "";
    if (!nsErr) { const same = have && have.e === d.e && JSON.stringify(have.blocks) === JSON.stringify(d.blocks); nsPages[key] = { ...d, _at: Date.now() }; if (same) return; }
  } catch (e) { nsErr = "fail"; } finally { nsBusy = null; }
  if (state.view === "notion" && !state.dirty) render();
}
function viewNotion() {
  if (!nsOn()) return `<section class="sec">${emptyLine("노션 연결 안 됨")}</section>`;
  const key = nsCur || "root", p = nsPages[key];
  if (!p || Date.now() - p._at > 60000) setTimeout(() => nsLoad(nsCur), 0);
  if (!p) return nsErr ? `<section class="sec">${emptyLine(nsErr === "no_token" ? "노션 연결 안 됨" : "노션 불러오기 실패")}</section>` : `<section class="sec">${loaderHtml()}</section>`;
  const body = nsBlocks(p.blocks);
  return `<section class="sec ns">
    ${nsCur ? `<button type="button" class="btn link small ns-back" data-act="nsback">‹ ${esc((nsPages[p.parent || "root"] || nsPages.root || {}).t || "뒤로")}</button>` : ""}
    <div class="sec-head"><h2>${esc(p.t || "훈련")}</h2><span class="small muted">${esc(nsStamp(p.e))}</span></div>
    <article class="panel ns-doc">${body || emptyLine("내용 없음")}</article>
  </section>`;
}
function nsClick(b, act) {
  if (act === "nsopen") { nsCur = nsHex(b.dataset.id) || null; if (nsCur === nsHex((nsPages.root || {}).root)) nsCur = null; render(); scrollTo(0, 0); return; }
  if (act === "nsback") { const p = nsPages[nsCur || "root"]; nsCur = p && p.parent && p.parent !== nsHex((nsPages.root || {}).root) ? p.parent : null; render(); scrollTo(0, 0); return; }
  if (act === "nssave") { const i = document.getElementById("nsUrl"), v = (i && i.value || "").trim();
    if (v && !nsHex(v)) return toast("노션 링크를 확인해 주세요");
    sb.rpc("set_notion_url", { u: v }).then(({ error }) => { if (error) return toast(failMsg(error)); TEAM.notion = v; for (const k in nsPages) delete nsPages[k]; nsCur = null; toast("저장됨"); render(); }); return; }
}
// 설정: 팀 노션 훈련 페이지 링크 (관리자 · 주장 · 훈련 담당)
const nsSettingsHtml = () => can("practice") ? `<section class="panel set-sec"><h3>노션 훈련</h3>
  <div class="row ns-set"><input id="nsUrl" type="url" inputmode="url" placeholder="노션 페이지 링크" value="${esc(TEAM.notion || "")}" aria-label="노션 페이지 링크"><button class="btn primary" type="button" data-act="nssave">저장</button></div></section>` : "";
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && typeof state !== "undefined" && state.view === "notion") nsLoad(nsCur, true); });
