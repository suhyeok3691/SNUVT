/* ---------- 노션 훈련 (2027~): 주장이 노션에 쓴 훈련 → 훈련 계획에 날짜별로 자동 저장 ----------
   서버 함수 notion-training 이 팀 노션 페이지(teams.notion_url)에서 날짜별 훈련을 찾아 practice_plans 에 씀(notion_id 표시).
   예약 작업이 몇 분마다 돌고, 훈련 계획 화면을 열 때도 한 번 부름(1분에 한 번). 바뀐 게 있으면 다시 받음.
   앱에서 만든 계획 · 지난 데이터는 안 건드림. 전역 이름은 ns 접두사 */
let nsAt = 0, nsBusy = false;
const nsHex = s => (String(s || "").match(/[0-9a-f]{32}/i) || [""])[0].toLowerCase();
const nsOn = () => !!nsHex(TEAM.notion);
async function nsSync(force) {
  if (!nsOn() || nsBusy || (!force && Date.now() - nsAt < 60000)) return;
  nsBusy = true; nsAt = Date.now();
  try { const r = await sb.functions.invoke("notion-training", { body: {} });
    if (r.data && r.data.changed > 0) { const q = await sb.from("practice_plans").select("*");
      if (q.data) { state.practice = Object.fromEntries(q.data.map(r => [r.date, { title: r.title || "", goal: r.goal || "", blocks: Array.isArray(r.blocks) ? r.blocks : [], published: r.published !== false, start: r.start_time ? String(r.start_time).slice(0, 5) : null, notion: !!r.notion_id }]));
        if (state.view === "practice" && !state.dirty) render(); } }
  } catch (e) { /* 다음에 다시 */ } finally { nsBusy = false; }
}
function nsClick(b, act) {
  if (act === "nssave") { const i = document.getElementById("nsUrl"), v = (i && i.value || "").trim();
    if (v && !nsHex(v)) return toast("노션 링크를 확인해 주세요");
    sb.rpc("set_notion_url", { u: v }).then(({ error }) => { if (error) return toast(failMsg(error)); TEAM.notion = v; toast("저장됨"); nsSync(true); render(); }); return; }
}
// 설정: 팀 노션 훈련 페이지 링크 (관리자 · 주장 · 훈련 담당)
const nsSettingsHtml = () => can("practice") ? `<section class="panel set-sec"><h3>노션 훈련</h3>
  <div class="row ns-set"><input id="nsUrl" type="url" inputmode="url" placeholder="노션 페이지 링크" value="${esc(TEAM.notion || "")}" aria-label="노션 페이지 링크"><button class="btn primary" type="button" data-act="nssave">저장</button></div></section>` : "";
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && typeof state !== "undefined" && state.view === "practice") nsSync(); });
