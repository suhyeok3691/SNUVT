// 배구구(baegugu.com) 대회 → 이름 · 날짜 · 지역 · 6/9인제. { list: true } = 다가오는 대회 목록, { url } = 대회 하나. 로그인한 부원만(JWT), baegugu.com/tournaments/<id> 만 받음(robots 허용 경로)
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const REGION: [RegExp, string][] = [
  [/^서울/, "서울"], [/^경기/, "경기"], [/^인천/, "인천"], [/^강원/, "강원"], [/^충청북|^충북/, "충북"], [/^충청남|^충남/, "충남"],
  [/^대전/, "대전"], [/^세종/, "세종"], [/^전라북|^전북/, "전북"], [/^전라남|^전남|^광주/, "전남 · 광주"], [/^경상북|^경북/, "경북"],
  [/^대구/, "대구"], [/^경상남|^경남/, "경남"], [/^부산/, "부산"], [/^울산/, "울산"], [/^제주/, "제주"],
];
const str = (s: string, k: string) => { const m = new RegExp(`"${k}":"((?:[^"\\\\]|\\\\.)*)"`).exec(s); return m ? m[1] : ""; };
const pick = (s: string, id: string) => {
  const loc = str(s, "location"), cat = str(s, "category"), sd = /"scheduledDates":\[([^\]]*)\]/.exec(s);
  const dates = sd ? [...sd[1].matchAll(/"(\d{4}-\d{2}-\d{2})/g)].map(x => x[1]) : [];
  const region = (REGION.find(([re]) => re.test(loc)) || [null, ""])[1];
  return { id, name: str(s, "displayName") || str(s, "name"), start: str(s, "startDate"), end: str(s, "endDate"), dates,
    location: loc, region, format: /_6$/.test(cat) ? "6" : /_9$/.test(cat) ? "9" : "", url: `https://baegugu.com/tournaments/${id}` };
};
const UA = { "User-Agent": "Mozilla/5.0 (SNUVT team schedule)" };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const body = await req.json().catch(() => ({}));
  if (body.list) {
    const r = await fetch("https://baegugu.com/tournaments?status=upcoming", { headers: UA });
    if (!r.ok) return json({ error: "배구구 응답 없음" }, 502);
    const html = (await r.text()).replace(/\\"/g, '"'), i = html.indexOf('"tournaments":[');
    if (i < 0) return json({ list: [] });
    const s = html.slice(i), out = new Map<string, ReturnType<typeof pick>>();
    const re = /\{"id":"([0-9a-f-]{36})","name":"/g; let m;
    const cut: [number, string][] = []; while ((m = re.exec(s))) cut.push([m.index, m[1]]);
    cut.forEach(([at, id], k) => { if (!out.has(id)) out.set(id, pick(s.slice(at, k + 1 < cut.length ? cut[k + 1][0] : at + 6000), id)); });
    return json({ list: [...out.values()].filter(x => x.start).sort((a, b) => a.start.localeCompare(b.start)) });
  }
  const m = /^https?:\/\/(?:www\.)?baegugu\.com\/(?:[a-z]{2}\/)?tournaments\/([0-9a-f-]{36})/i.exec(String(body.url || "").trim());
  if (!m) return json({ error: "배구구 대회 주소 아님" }, 400);
  const r = await fetch(`https://baegugu.com/tournaments/${m[1]}`, { headers: UA });
  if (!r.ok) return json({ error: "배구구 응답 없음" }, 502);
  const html = (await r.text()).replace(/\\"/g, '"');
  const i = html.indexOf('"initialTournament":{');
  if (i < 0) return json({ error: "대회 정보 없음" }, 422);
  return json(pick(html.slice(i, i + 20000), m[1]));
});
