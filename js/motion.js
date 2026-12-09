/* SNUVT — 운동 동작 움짤 (직접 그린 2D 마네킹 SVG, 외부 사진·영상 없음)
 * 마디마다 살 있는 둥근 모양(moSeg · moTorso → moSmooth), 먼 쪽 팔다리는 옅게, 바닥 그림자.
 * 자세(pose)를 몇 개 정해 두면 사이를 부드럽게 이어 SMIL <animate>로 돌린다.
 * 좌표: 바닥 y=0, 위로 +, 사람은 오른쪽(+x)을 봄. 각도: 위=0, 앞(오른쪽)=90, 아래=180, 뒤=-90 (도).
 * 자세 칸: hip [x,y] · t 몸통 각 · hd 머리 덧각
 *   다리 lg: [[허벅지, 정강이], [먼쪽…]] 또는 ft: [[발목 x,y], [먼쪽 발목]] (무릎은 kp 쪽으로 굽음)
 *   발 to: [가까운, 먼] 발 각(기본 90 = 바닥에 평평)
 *   팔 ar: [[위팔, 아래팔], …] 또는 hn: [[손목 x,y], …] (팔꿈치는 ep 쪽)
 *   s 이 자세까지 오는 시간(초) · w 머무는 시간(초)
 * 움직임: { k: [자세…], kp: [x,y] 무릎 굽는 쪽, ep: 팔꿈치 쪽, env: 놓인 것, prop: 손에 든 것 }
 */
const MO_L = { torso: 30, neck: 2.2, head: 6.4, thigh: 24, shin: 24, ank: 3, foot: 8, up: 16, fore: 15 };
// 마네킹 살: 앞에서 볼 때 어깨 · 골반 반너비, 마디 굵기(반지름: 시작, 끝)
const MO_W = { sh: 6.2, hip: 3.4 };
const MO_R = { th: [4.4, 3], sh: [3.1, 1.9], ua: [2.9, 2.2], fa: [2.3, 1.7], ft: [2, 1.5] };
const moV = a => { const r = a * Math.PI / 180; return [Math.sin(r), Math.cos(r)]; };
const moAdd = (p, a, l) => { const v = moV(a); return [p[0] + v[0] * l, p[1] + v[1] * l]; };
// 두 마디 IK: base에서 target까지, 굽는 쪽 pref
function moIK(b, t, l1, l2, pref) {
  let dx = t[0] - b[0], dy = t[1] - b[1], d = Math.hypot(dx, dy) || 0.001;
  const dm = l1 + l2 - 0.01; if (d > dm) { dx *= dm / d; dy *= dm / d; d = dm; }
  const c = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))), al = Math.acos(c), base = Math.atan2(dx, dy);
  const j = s => [b[0] + Math.sin(base + s * al) * l1, b[1] + Math.cos(base + s * al) * l1];
  const a = j(1), z = j(-1), mid = [(b[0] + t[0]) / 2, (b[1] + t[1]) / 2];
  const sc = p => (p[0] - mid[0]) * pref[0] + (p[1] - mid[1]) * pref[1];
  return [sc(a) >= sc(z) ? a : z, [b[0] + dx, b[1] + dy]];
}
// 자세 하나 → 관절 좌표
function moJoints(p, m) {
  const L = MO_L, hip = p.kn && p.lg ? moAdd(p.kn, p.lg[0][0] + 180, L.thigh) : p.hip, sh = moAdd(hip, p.t, L.torso), hc = moAdd(sh, p.t + (p.hd || 0), L.neck + L.head);
  const kp = m.kp || (m.front ? null : [1, 0]), ep = m.ep || [-1, 0], fl = m.front ? 3 : L.foot;
  const leg = i => {
    let knee, ank;
    if (p.ft && p.ft[i]) [knee, ank] = moIK(hip, p.ft[i], L.thigh, L.shin, (p.kps || m.kps || [])[i] || kp || [i ? 1 : -1, 0]);
    else { const a = p.lg[i]; knee = moAdd(hip, a[0], L.thigh); ank = moAdd(knee, a[1], L.shin); }
    return [hip, knee, ank, moAdd(ank, (p.to || [90, 90])[i], fl)];
  };
  // 앞에서 본 동작: 어깨 · 골반 너비만큼 팔다리 뿌리를 옆으로 (0번 = 그림 왼쪽)
  const tl = Math.hypot(sh[0] - hip[0], sh[1] - hip[1]) || 1, side = [-(sh[1] - hip[1]) / tl, (sh[0] - hip[0]) / tl];
  const sg = i => (i ? -1 : 1) * (m.sw || 1), root = (c, i, w) => m.front ? [c[0] + side[0] * w * sg(i), c[1] + side[1] * w * sg(i)] : c;
  const arm = i => {
    let el, wr; const s0 = root(sh, i, MO_W.sh);
    if (p.hn && p.hn[i]) [el, wr] = moIK(s0, p.hn[i], L.up * (p.fu ? p.fu[i] : 1), L.fore * (p.fs ? p.fs[i] : 1), (m.eps || [])[i] || ep);
    else { const a = p.ar[i]; el = moAdd(s0, a[0], L.up * (p.fu ? p.fu[i] : 1)); wr = moAdd(el, a[1], L.fore * (p.fs ? p.fs[i] : 1)); }
    return [s0, el, wr];
  };
  const lg = [leg(0), leg(1)]; lg.forEach((l, i) => { l[0] = root(hip, i, MO_W.hip); });
  return { hip, sh, hc, leg: lg, arm: [arm(0), arm(1)], b: p.b, bf: p.bf, cv: p.cv || 0, hide: p.hide || 0 };
}
const moEase = x => x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2;
const moMix = (a, b, f) => Array.isArray(a) ? a.map((v, i) => moMix(v, b ? b[i] : v, f)) : typeof a === "number" && typeof b === "number" ? a + (b - a) * f : a;
const MO_DEF = { hd: 0, to: [90, 90], fs: [1, 1], fu: [1, 1], bf: 1, cv: 0, hide: 0 };
function moLerp(a, b, f) {
  const o = {};
  for (const k of ["hip", "t", "hd", "lg", "ft", "to", "ar", "hn", "fs", "fu", "b", "bf", "u", "f", "cv", "hide", "kn"]) {
    const x = a[k] ?? MO_DEF[k], y = b[k] ?? MO_DEF[k];
    if (x !== undefined) o[k] = moMix(x, y ?? x, f);
  }
  return o;
}
// 살 있는 마네킹: 중심선 + 반지름 → 둥근 윤곽 점들 (닫힌 곡선으로 그림)
const moN = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-3; return [dx / l, dy / l]; };
// a→b 마디: 시작 r1 · 끝 r2, bu 배 = 가운데 볼록, at = 볼록한 곳(0~1)
function moSeg(a, b, r1, r2, bu = 1, at = 0.45) {
  const d = moN(a, b), n = [-d[1], d[0]], rm = (r1 + (r2 - r1) * at) * bu, c = [a[0] + (b[0] - a[0]) * at, a[1] + (b[1] - a[1]) * at];
  const o = (p, v, r) => [p[0] + v[0] * r, p[1] + v[1] * r];
  return [o(a, d, -r1), o(o(a, d, -r1 * 0.3), n, r1 * 0.95), o(c, n, rm), o(o(b, d, r2 * 0.3), n, r2 * 0.95), o(b, d, r2), o(o(b, d, r2 * 0.3), n, -r2 * 0.95), o(c, n, -rm), o(o(a, d, -r1 * 0.3), n, -r1 * 0.95)];
}
// 몸통: 골반 → 어깨. 옆에서: 앞(가슴 · 배)과 뒤(엉덩이 · 등) 모양이 다름, 앞에서: 좌우 같게
function moTorso(J, front) {
  const a = J.hip, b = J.sh, d = moN(a, b), f = [d[1], -d[0]], cv = J.cv || 0, at = (t, w) => { const c = -cv * Math.sin(Math.PI * Math.min(1, Math.max(0, t))); return [a[0] + (b[0] - a[0]) * t + f[0] * (w + c), a[1] + (b[1] - a[1]) * t + f[1] * (w + c)]; };
  // [위치, 앞쪽 폭, 뒤쪽 폭]
  const S = front ? [[0.02, 6.6, 6.6], [0.42, 5.4, 5.4], [0.78, 7.4, 7.4], [1.02, 6.4, 6.4]] : [[0.02, 4.6, 6], [0.42, 4.4, 4.4], [0.74, 6.3, 4.7], [1.01, 3.8, 4.4]];
  const tip = (t, r) => [a[0] + (b[0] - a[0]) * t + d[0] * r, a[1] + (b[1] - a[1]) * t + d[1] * r];
  return [tip(0, -4.2), ...S.map(([t, w]) => at(t, w)), tip(1, 2.6), ...S.slice().reverse().map(([t, , w]) => at(t, -w))];
}
// 그림 왼쪽 → 오른쪽 닫힌 곡선(Catmull-Rom → 베지어), 점 개수가 같으면 SMIL 로 모양이 이어짐
function moSmooth(pts, X, Y) {
  const q = pts.map(p => [X(p[0]), Y(p[1])]), n = q.length, g = i => q[(i + n) % n];
  let d = `M${q[0][0]} ${q[0][1]}`;
  for (let i = 0; i < n; i++) { const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    d += `C${moR(p1[0] + (p2[0] - p0[0]) / 6)} ${moR(p1[1] + (p2[1] - p0[1]) / 6)} ${moR(p2[0] - (p3[0] - p1[0]) / 6)} ${moR(p2[1] - (p3[1] - p1[1]) / 6)} ${p2[0]} ${p2[1]}`; }
  return d + "Z";
}
// 시간 순서대로 자세들 → 고르게 뽑은 프레임 목록
const MO_DT = 0.08;
// ang: 큰 회전 동작(킥업 등)은 손발 목표점을 각도로 바꿔 돌려 이음 → 목표점이 몸을 가로질러도 무릎 · 팔꿈치가 접히지 않음
function moAngK(m) {
  if (!m.ang) return m.k;
  if (m._ak) return m._ak;
  const A = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]) * 180 / Math.PI, near = (v, pv) => pv == null ? v : v + 360 * Math.round((pv - v) / 360);
  let pv = null;
  return (m._ak = m.k.map(p => {
    const J = moJoints({ ...MO_DEF, ...p }, m), cur = [...J.leg.map(l => [A(l[0], l[1]), A(l[1], l[2])]), ...J.arm.map(a => [A(a[0], a[1]), A(a[1], a[2])])], to = (p.to || [90, 90]).slice();
    const flat = [...cur.flat(), ...to].map((v, i) => near(v, pv && pv[i])); pv = flat;
    const q = { ...p, lg: [flat.slice(0, 2), flat.slice(2, 4)], ar: [flat.slice(4, 6), flat.slice(6, 8)], to: flat.slice(8, 10) };
    delete q.ft; delete q.hn; delete q.fs; delete q.fu; delete q.kps; return q;
  }));
}
function moFrames(m) {
  const k = moAngK(m), seg = [];
  k.forEach((p, i) => { const nx = k[(i + 1) % k.length]; seg.push({ a: p, b: p, d: p.w ?? 0.3 }, { a: p, b: nx, d: nx.s ?? 0.8 }); });
  const total = seg.reduce((a, s) => a + s.d, 0), n = Math.max(2, Math.round(total / MO_DT)), out = [];
  for (let i = 0; i < n; i++) {
    let t = i / n * total, j = 0;
    while (j < seg.length - 1 && t > seg[j].d) { t -= seg[j].d; j++; }
    const s = seg[j], f = s.d ? moEase(Math.min(1, t / s.d)) : 0;
    out.push(moLerp(s.a, s.b, f));
  }
  out.push(out[0]);
  return { frames: out, dur: total };
}
const moR = v => Math.round(v * 10) / 10;
// 손에 든 것 (손목 따라 움직임)
function moPropAt(kind, J) {
  const w = J.arm[0][2], w2 = J.arm[1][2], mid = [(w[0] + w2[0]) / 2, (w[1] + w2[1]) / 2];
  if (kind === "bar") { const vx = J.sh[0] - J.hip[0], vy = J.sh[1] - J.hip[1], l = Math.hypot(vx, vy); return { c: [J.sh[0] - vy / l * 6 - vx / l * 2, J.sh[1] + vx / l * 6 - vy / l * 2], r: 5.5 }; }
  if (kind === "barF") return { c: w, r: 7.5 };
  if (kind === "barH") return { c: [J.hip[0] + 1, J.hip[1] + 7], r: 6.5 };
  if (kind === "db" || kind === "db1") return { c: w, r: 3.4 };
  if (kind === "ball") { const h = [mid[0] + 1, mid[1] + 5.5], bf = J.bf ?? 1, b = J.b || h; return { c: [b[0] + (h[0] - b[0]) * bf, b[1] + (h[1] - b[1]) * bf], r: 5.5 }; }
  if (kind === "kb") return { c: [mid[0] + 2, mid[1] - 4], r: 4.5 };
  if (kind === "plate") return { c: w, r: 6 };
  if (kind === "kneeball") return { c: [J.leg[0][1][0] + 1, J.leg[0][1][1] - 1], r: 4 };
  return null;
}
// 확대 그림 (손목 · 손가락 · 발 · 등): draw(자세) → 모양 목록 [{ l: 점들, c: 클래스 } | { o: 가운데, r, c }]
function moCloseSvg(m, opt) {
  const { frames, dur } = moFrames(m), S = frames.map(p => m.draw(p));
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const see = (p, r = 0) => { x0 = Math.min(x0, p[0] - r); x1 = Math.max(x1, p[0] + r); y0 = Math.min(y0, p[1] - r); y1 = Math.max(y1, p[1] + r); };
  S.forEach(sh => sh.forEach(q => q.l ? q.l.forEach(p => see(p, 2)) : see(q.o, q.r)));
  const W = 170, H = 120, pad = 10, sc = Math.min(2.4, (W - pad * 2) / (x1 - x0), (H - pad * 2) / (y1 - y0));
  const ox = W / 2 - (x0 + x1) / 2 * sc, oy = H / 2 + (y0 + y1) / 2 * sc;
  const X = x => moR(ox + x * sc), Y = y => moR(oy - y * sc), P = pts => "M" + pts.map(q => X(q[0]) + " " + Y(q[1])).join("L");
  const still = opt.still != null || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const at = still ? [S[typeof opt.still === "number" ? Math.min(S.length - 1, opt.still) : Math.round((S.length - 1) * (m.stillAt ?? 0.3))]] : S;
  const an = (attr, vals) => still || vals.every(v => v === vals[0]) ? "" : `<animate attributeName="${attr}" dur="${moR(dur)}s" repeatCount="indefinite" values="${vals.join(";")}"/>`;
  const g = at[0].map((q, i) => {
    if (q.l) { const v = at.map(sh => P(sh[i].l)); return `<path class="${q.c}" d="${v[0]}">${an("d", v)}</path>`; }
    const cx = at.map(sh => X(sh[i].o[0])), cy = at.map(sh => Y(sh[i].o[1]));
    return `<circle class="${q.c}" r="${moR(q.r * sc)}" cx="${cx[0]}" cy="${cy[0]}">${an("cx", cx)}${an("cy", cy)}</circle>`;
  }).join("");
  return `<svg class="mo mo-close" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(m.label || "동작")} 움직임">${g}</svg>`;
}
function moSvg(key, opt = {}) {
  const m = MO_LIB[key]; if (!m) return "";
  if (m.draw) return moCloseSvg(m, opt);
  const { frames, dur } = moFrames(m), Js = frames.map(p => moJoints(p, m)), env = m.env || {};
  // 화면 범위 (사람 크기는 동작마다 같게, 넘치면 줄임)
  let x0 = 1e9, x1 = -1e9, y1 = -1e9;
  const see = p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); };
  Js.forEach(J => { see([J.hc[0] - MO_L.head, J.hc[1] + MO_L.head]); see([J.hc[0] + MO_L.head, J.hc[1]]); J.leg.flat().forEach(see); J.arm.flat().forEach(see); if (m.prop) { const q = moPropAt(m.prop, J); if (q) { see([q.c[0] - q.r, q.c[1] + q.r]); see([q.c[0] + q.r, q.c[1]]); } } });
  const boxes = (env.box ? [env.box] : []).concat(env.boxes || []), wall = env.wall == null ? null : [].concat(env.wall);
  boxes.forEach(b => { see([b[0], b[2]]); see([b[0] + b[1], b[2]]); });
  if (wall) see([wall[0], wall[1] || 62]);
  if (env.bar) see([env.bar[0], env.bar[1] + 2]);
  if (env.net) see([env.net[0], env.net[2]]);
  [env.band, env.band2].forEach(q => q && see([q[0], q[1] + 2]));
  const pad = 7, W = 170, H = 120, fy = H - 9;
  const sc = Math.min(1, (W - pad * 2) / (x1 - x0), (fy - pad) / y1), ox = W / 2 - (x0 + x1) / 2 * sc;
  const X = x => moR(ox + x * sc), Y = y => moR(fy - y * sc);
  const P = pts => "M" + pts.map(q => X(q[0]) + " " + Y(q[1])).join("L");
  const still = opt.still != null || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const at = still ? [Js[typeof opt.still === "number" ? Math.min(Js.length - 1, opt.still) : Math.round((frames.length - 1) * (m.stillAt ?? 0.3))]] : Js;
  const an = (attr, vals) => still || vals.every(v => v === vals[0]) ? "" : `<animate attributeName="${attr}" dur="${moR(dur)}s" repeatCount="indefinite" values="${vals.join(";")}"/>`;
  const path = (fn, cls) => { const v = at.map(J => P(fn(J))); return `<path class="${cls}" d="${v[0]}">${an("d", v)}</path>`; };
  const circ = (fn, r, cls) => { const v = at.map(fn); return `<circle class="${cls}" r="${moR(r * sc)}" cx="${X(v[0][0])}" cy="${Y(v[0][1])}">${an("cx", v.map(c => X(c[0])))}${an("cy", v.map(c => Y(c[1])))}</circle>`; };
  let g = "";
  // 놓인 것
  if (wall) g += `<path class="mo-env" d="M${X(wall[0])} ${Y(0)}V${Y(wall[1] || 62)}"/>`;
  boxes.forEach(b => { g += `<rect class="mo-env" x="${X(b[0])}" y="${Y(b[2])}" width="${moR(b[1] * sc)}" height="${moR(b[2] * sc)}" rx="${moR(1.5 * sc)}"/>`; });
  if (env.bar) g += `<path class="mo-env bar" d="M${X(env.bar[0] - 16)} ${Y(env.bar[1])}H${X(env.bar[0] + 16)}"/>`;
  if (env.net) g += `<path class="mo-env net" d="M${X(env.net[0])} ${Y(env.net[1])}V${Y(env.net[2])}"/>`;
  if (env.roll) g += `<circle class="mo-env" cx="${X(env.roll[0])}" cy="${Y(env.roll[1])}" r="${moR(env.roll[1] * sc)}"/>`;
  if (env.mark != null) g += `<path class="mo-env" d="M${X(env.mark)} ${Y(0)}v-${moR(1.5 * sc)}"/>`;
  if (env.band) g += path(J => [env.band, J.arm[0][2]], "mo-band");
  if (env.lm) g += path(J => [env.lm, J.arm[0][2]], "mo-lm");
  if (env.band2) g += path(J => [env.band2, J.arm[0][2], J.arm[1][2]], "mo-band");
  if (env.hband) g += path(J => [J.arm[0][2], J.arm[1][2]], "mo-band");
  g += `<path class="mo-floor" d="M6 ${fy}H${W - 6}"/>`;
  // 처음 자리로 돌아갈 땐 사람이 잠깐 사라졌다 나타남(hide)
  const g0 = g.length;
  // 바닥 그림자
  const shd = at.map(J => { const a0 = J.leg[0][2], a1 = J.leg[1][2], lo = Math.min(a0[1], a1[1], J.hip[1]), k = Math.max(0.35, 1 - lo / 45);
    return [X((a0[0] + a1[0] + J.hip[0]) / 3), moR((Math.abs(a0[0] - a1[0]) / 2 + 9) * sc * k)]; });
  g += `<ellipse class="mo-shadow" cx="${shd[0][0]}" cy="${fy}" rx="${shd[0][1]}" ry="${moR(2.2 * sc)}">${an("cx", shd.map(v => v[0]))}${an("rx", shd.map(v => v[1]))}</ellipse>`;
  // 마네킹: 먼 쪽 팔다리 → 몸통 · 머리 → 가까운 쪽 (앞에서 본 동작은 둘 다 진하게)
  const R = MO_R, shape = (fn, cls = "mo-fill") => { const v = at.map(J => moSmooth(fn(J), X, Y)); return `<path class="${cls}" d="${v[0]}">${an("d", v)}</path>`; };
  const legS = i => shape(J => moSeg(J.leg[i][0], J.leg[i][1], ...R.th, 1.06, 0.3)) + shape(J => moSeg(J.leg[i][1], J.leg[i][2], ...R.sh, 1.12, 0.3))
    + shape(J => { const a = J.leg[i][2], t = J.leg[i][3], d = moN(a, t); return moSeg([a[0] - d[0] * 1.6, a[1] - d[1] * 1.6], t, ...R.ft, 1.05, 0.4); });
  const armS = i => shape(J => moSeg(J.arm[i][0], J.arm[i][1], ...R.ua, 1.08, 0.35)) + shape(J => moSeg(J.arm[i][1], J.arm[i][2], ...R.fa, 1.1, 0.3))
    + circ(J => { const e = J.arm[i][1], w = J.arm[i][2], d = moN(e, w); return [w[0] + d[0] * 1.1, w[1] + d[1] * 1.1]; }, 2.4, "mo-fill");
  const pk = m.prop, farProp = pk === "db" || pk === "plate" ? circ(J => J.arm[1][2], pk === "db" ? 3.4 : 6, "mo-prop") : "";
  g += m.front ? legS(1) + armS(1) + farProp : `<g class="mo-far">${legS(1)}${armS(1)}${farProp}</g>`;
  g += shape(J => moSeg(J.sh, J.hc, 2.4, 2.2, 1, 0.5)) + shape(J => moTorso(J, m.front)) + circ(J => J.hc, 5.9, "mo-fill");
  g += legS(0) + armS(0);
  if (pk) { const p0 = moPropAt(pk, at[0]); if (p0) g += circ(J => moPropAt(pk, J).c, p0.r, "mo-prop" + (pk === "ball" || pk === "kneeball" ? " ball" : "")); }
  const hv = at.map(J => moR(1 - J.hide));
  if (hv.some(v => v !== 1)) g = g.slice(0, g0) + `<g opacity="${hv[0]}">${an("opacity", hv)}${g.slice(g0)}</g>`;
  return `<svg class="mo" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(m.label || "동작")} 움직임">${g}</svg>`;
}
/* ---------- 동작 모음 ---------- */
const MO_ST = { hip: [0, 51], t: 0, ft: [[0, 3], [0, 3]], ar: [[180, 180], [180, 180]] };
const moS = (o = {}) => ({ ...MO_ST, ...o });
// 앞에서 본 사이드 셔플 (발을 번갈아 벌리고 모음) · arms: 팔 자세
function moShuffle(label, ar, y = 40, hold = 0) {
  const F = [[-28, -4], [-20, -4], [-20, 8], [-4, 8], [-4, 20], [8, 20], [-4, 20], [-4, 8], [-20, 8], [-20, -4]];
  return { label, front: true, kps: [[-1, 0.3], [1, 0.3]], k: F.map((f, i) => ({ hip: [(f[0] + f[1]) / 2, y + (f[1] - f[0] > 20 ? 0 : 2)], t: 0, ft: [[f[0], 3], [f[1], 3]], ar, s: 0.2, w: (i === 5 || i === 0) ? hold : 0 })) };
}
const MO_RUN = (dx = 14, up = 22, arms = 1) => [
  { hip: [0, 49], t: 8, ft: [[dx, 4], [-dx - 2, 14]], to: [90, 150], ar: [[180 + 40 * arms, 150], [180 - 40 * arms, 60 + 30 * (1 - arms)]], s: 0.2, w: 0 },
  { hip: [0, 51], t: 8, ft: [[-2, 3], [4, up]], to: [90, 140], ar: [[190, 110], [170, 110]], s: 0.2, w: 0 },
  { hip: [0, 49], t: 8, ft: [[-dx - 2, 14], [dx, 4]], to: [150, 90], ar: [[180 - 40 * arms, 60 + 30 * (1 - arms)], [180 + 40 * arms, 150]], s: 0.2, w: 0 },
  { hip: [0, 51], t: 8, ft: [[4, up], [-2, 3]], to: [140, 90], ar: [[170, 110], [190, 110]], s: 0.2, w: 0 },
];
const MO_LIB = {
  // ---- 하체
  squat: { label: "스쿼트", prop: "bar", k: [
    moS({ ar: [[210, 40], [210, 40]], w: 0.4 }),
    { hip: [-15, 27], t: 40, ft: [[0, 3], [0, 3]], ar: [[250, 80], [250, 80]], s: 1.3, w: 0.2 },
  ] },
  goblet: { label: "고블릿 스쿼트", prop: "kb", k: [
    moS({ ar: [[150, 10], [150, 10]], w: 0.4 }),
    { hip: [-13, 26], t: 30, ft: [[0, 3], [0, 3]], ar: [[150, 10], [150, 10]], s: 1.3, w: 0.2 },
  ] },
  bwsquat: { label: "스쿼트", k: [
    moS({ w: 0.4 }),
    { hip: [-14, 27], t: 35, ft: [[0, 3], [0, 3]], ar: [[95, 95], [95, 95]], s: 1.2, w: 0.6 },
  ] },
  deadlift: { label: "데드리프트", prop: "barF", k: [
    moS({ hip: [8, 51], ft: [[8, 3], [8, 3]], w: 0.4 }),
    { hip: [-15, 23], t: 58, hd: -15, ft: [[8, 3], [8, 3]], ar: [[180, 180], [180, 180]], s: 1.3, w: 0.3 },
  ] },
  rdl: { label: "루마니안 데드리프트", prop: "db", k: [
    moS({ w: 0.4 }),
    { hip: [-12, 47], t: 78, hd: -8, ft: [[0, 3], [0, 3]], ar: [[180, 180], [180, 180]], s: 1.4, w: 0.2 },
  ] },
  slrdl: { label: "한 발 루마니안 데드리프트", prop: "db", kps: [[1, 0], [1, 0]], k: [
    { hip: [0, 51], t: 0, ft: [[0, 3], null], lg: [null, [192, 192]], to: [90, 120], ar: [[180, 180], [180, 180]], w: 0.4 },
    { hip: [-4, 49], t: 84, hd: -8, ft: [[0, 3], null], lg: [null, [264, 264]], to: [90, 180], ar: [[180, 180], [180, 180]], s: 1.5, w: 0.3 },
  ] },
  split: { label: "스플릿 스쿼트", kps: [[1, 0], [0, -1]], k: [
    { hip: [-1, 48], t: 0, ft: [[10, 3], [-24, 7]], to: [90, 125], ar: [[175, 175], [185, 185]], w: 0.3 },
    { hip: [-4, 28], t: 3, ft: [[10, 3], [-24, 7]], to: [90, 125], ar: [[175, 175], [185, 185]], s: 1.2, w: 0.2 },
  ] },
  bulgarian: { label: "불가리안 스플릿 스쿼트", prop: "db", kps: [[1, 0], [0, -1]], env: { box: [-48, 16, 24] }, k: [
    { hip: [-2, 47], t: 3, ft: [[14, 3], [-32, 26]], to: [90, -95], ar: [[180, 180], [180, 180]], w: 0.3 },
    { hip: [-6, 28], t: 8, ft: [[14, 3], [-32, 26]], to: [90, -95], ar: [[180, 180], [180, 180]], s: 1.3, w: 0.2 },
  ] },
  splitjump: { label: "스플릿 점프", ang: true, k: [
    { hip: [-4, 30], t: 5, ft: [[10, 3], [-24, 7]], to: [90, 125], kps: [[1, 0], [0, -1]], ar: [[120, 100], [120, 100]], w: 0.35 },
    { hip: [-4, 29], t: 8, ft: [[10, 3], [-24, 7]], to: [90, 125], kps: [[1, 0], [0, -1]], ar: [[205, 195], [205, 195]], s: 0.3, w: 0.05 },
    { hip: [-3, 62], t: 0, ft: [[-4, 18], [-10, 20]], to: [150, 150], kps: [[1, 0], [1, 0]], ar: [[30, 20], [30, 20]], s: 0.3, w: 0 },
    { hip: [-4, 30], t: 5, ft: [[-24, 7], [10, 3]], to: [125, 90], kps: [[0, -1], [1, 0]], ar: [[120, 100], [120, 100]], s: 0.3, w: 0.35 },
    { hip: [-4, 29], t: 8, ft: [[-24, 7], [10, 3]], to: [125, 90], kps: [[0, -1], [1, 0]], ar: [[205, 195], [205, 195]], s: 0.3, w: 0.05 },
    { hip: [-3, 62], t: 0, ft: [[-10, 20], [-4, 18]], to: [150, 150], kps: [[1, 0], [1, 0]], ar: [[30, 20], [30, 20]], s: 0.3, w: 0 },
  ] },
  lunge: { label: "런지", kps: [[1, 0], [0, -1]], k: [
    moS({ hip: [-10, 51], ft: [[-10, 3], [-10, 3]], ar: [[200, 60], [200, 60]], w: 0.4 }),
    { hip: [-2, 29], t: 2, ft: [[16, 3], [-26, 7]], to: [90, 125], ar: [[200, 60], [200, 60]], s: 0.8, w: 0.4 },
  ] },
  latlunge: { label: "옆 런지", front: true, kps: [[-1, 0.3], [1, 0.3]], eps: [[-1, -0.3], [1, -0.3]], k: [
    { hip: [0, 51], t: 0, ft: [[-6, 3], [6, 3]], hn: [[-2, 66], [2, 66]], w: 0.4 },
    { hip: [-17, 31], t: -5, ft: [[-31, 3], [22, 3]], hn: [[-21, 47], [-17, 47]], s: 0.9, w: 0.5 },
    { hip: [0, 51], t: 0, ft: [[-6, 3], [6, 3]], hn: [[-2, 66], [2, 66]], s: 0.8, w: 0.4 },
    { hip: [17, 31], t: 5, ft: [[-22, 3], [31, 3]], hn: [[17, 47], [21, 47]], s: 0.9, w: 0.5 },
  ] },
  stepup: { label: "스텝업", prop: "db", env: { box: [12, 24, 18] }, kps: [[1, 0], [1, 0]], k: [
    moS({ w: 0.3 }),
    { hip: [0, 51], t: 5, ft: [[20, 21], [0, 3]], ar: [[180, 180], [180, 180]], s: 0.6, w: 0.1 },
    { hip: [18, 69], t: 2, ft: [[20, 21], [26, 44]], to: [90, 120], ar: [[180, 180], [180, 180]], s: 1, w: 0.4 },
    { hip: [5, 50], t: 5, ft: [[20, 21], [0, 3]], ar: [[180, 180], [180, 180]], s: 0.9, w: 0.1 },
  ] },
  stepdown: { label: "스텝다운", env: { box: [-16, 28, 14] }, kps: [[1, 0], [1, 0]], k: [
    { hip: [0, 65], t: 0, ft: [[0, 17], [10, 21]], ar: [[120, 120], [120, 120]], w: 0.3 },
    { hip: [-6, 46], t: 15, ft: [[0, 17], [26, 4]], ar: [[110, 110], [110, 110]], s: 1.6, w: 0.1 },
  ] },
  calf: { label: "카프레이즈", k: [
    moS({ w: 0.3 }),
    moS({ hip: [0, 56], ft: [[0, 8], [0, 8]], to: [143, 143], s: 0.6, w: 0.6 }),
  ] },
  calf1: { label: "한 발 카프레이즈", kps: [[1, 0], [1, -0.4]], k: [
    { hip: [0, 51], t: 0, ft: [[0, 3], [-14, 22]], to: [90, 120], ar: [[180, 180], [180, 180]], w: 0.3 },
    { hip: [0, 56], t: 0, ft: [[0, 8], [-14, 27]], to: [143, 120], ar: [[180, 180], [180, 180]], s: 0.6, w: 0.5 },
  ] },
  nordic: { label: "노르딕 햄스트링", k: [
    { hip: [0, 28], kn: [0, 4], t: 0, lg: [[-180, -90], [-180, -90]], to: [-120, -120], ar: [[160, 20], [160, 20]], w: 0.5 },
    { hip: [18.4, 19.4], kn: [0, 4], t: 50, lg: [[-130, -90], [-130, -90]], to: [-120, -120], ar: [[130, 100], [130, 100]], s: 2.2, w: 0.05 },
    { hip: [21.8, 14.1], kn: [0, 4], t: 65, lg: [[-115, -90], [-115, -90]], to: [-120, -120], ar: [[147, 163], [147, 163]], s: 0.4, w: 0.3 },
  ] },
  bridge: { label: "글루트 브리지", kp: [0, 1], k: [
    { hip: [0, 6], t: -90, ft: [[30, 3], [30, 3]], ar: [[90, 90], [90, 90]], w: 0.4 },
    { hip: [3, 21], t: -125, hd: 35, ft: [[30, 3], [30, 3]], ar: [[90, 90], [90, 90]], s: 1, w: 0.6 },
  ] },
  bridge1: { label: "한 발 브리지", kp: [0, 1], k: [
    { hip: [0, 6], t: -90, ft: [[30, 3], [42, 16]], to: [90, 40], ar: [[90, 90], [90, 90]], w: 0.4 },
    { hip: [3, 21], t: -125, hd: 35, ft: [[30, 3], [44, 30]], to: [90, 40], ar: [[90, 90], [90, 90]], s: 1, w: 0.6 },
  ] },
  bridgelong: { label: "롱 레버 브리지", kp: [0, 1], k: [
    { hip: [0, 6], t: -90, ft: [[42, 3], [52, 14]], to: [40, 40], ar: [[90, 90], [90, 90]], w: 0.4 },
    { hip: [3, 15], t: -112, hd: 22, ft: [[42, 3], [56, 22]], to: [40, 40], ar: [[90, 90], [90, 90]], s: 1, w: 0.6 },
  ] },
  hipthrust: { label: "힙 쓰러스트", prop: "barH", kp: [0, 1], eps: [[0, 1], [0, 1]], env: { box: [-44, 18, 17] }, k: [
    { hip: [0, 8], t: -60, ft: [[28, 3], [28, 3]], hn: [[1, 15], [1, 15]], w: 0.3 },
    { hip: [2, 24], t: -90, ft: [[28, 3], [28, 3]], hn: [[3, 31], [3, 31]], s: 1, w: 0.6 },
  ] },
  legext: { label: "레그 익스텐션", env: { box: [-18, 22, 26] }, k: [
    { hip: [-4, 30], t: -6, lg: [[90, 180], [90, 180]], to: [90, 90], ar: [[180, 180], [180, 180]], w: 0.3 },
    { hip: [-4, 30], t: -6, lg: [[90, 92], [90, 92]], to: [5, 5], ar: [[180, 180], [180, 180]], s: 0.8, w: 0.4 },
    { hip: [-4, 30], t: -6, lg: [[90, 180], [90, 180]], to: [90, 90], ar: [[180, 180], [180, 180]], s: 2, w: 0 },
  ] },
  legiso: { label: "레그 익스텐션 등척성", env: { box: [-18, 22, 26] }, k: [
    { hip: [-4, 30], t: -6, lg: [[90, 180], [90, 180]], to: [90, 90], ar: [[180, 180], [180, 180]], w: 0.4 },
    { hip: [-4, 30], t: -6, lg: [[90, 125], [90, 125]], to: [40, 40], ar: [[180, 180], [180, 180]], s: 0.7, w: 2.2 },
  ] },
  hamcurl: { label: "햄스트링 컬", k: [
    { hip: [0, 7], t: 90, lg: [[-90, -90], [-90, -90]], to: [-120, -120], ar: [[95, -90], [95, -90]], w: 0.3 },
    { hip: [0, 7], t: 90, lg: [[-90, 10], [-90, 10]], to: [-80, -80], ar: [[95, -90], [95, -90]], s: 0.8, w: 0.3 },
    { hip: [0, 7], t: 90, lg: [[-90, -90], [-90, -90]], to: [-120, -120], ar: [[95, -90], [95, -90]], s: 1.6, w: 0 },
  ] },
  wallsit: { label: "벽 기대 앉기", env: { wall: [-18, 70] }, kp: [1, 1], k: [
    { hip: [-13, 27], t: 0, ft: [[11, 3], [11, 3]], ar: [[160, 20], [160, 20]], w: 1.4 },
    { hip: [-13, 27.8], t: 0, ft: [[11, 3], [11, 3]], ar: [[160, 20], [160, 20]], s: 1.2, w: 0.2 },
  ] },
  defsit: { label: "수비 자세 월싯", env: { wall: [-18, 70] }, kp: [1, 1], k: [
    { hip: [-13, 27], t: 0, ft: [[11, 3], [11, 3]], ar: [[135, 135], [135, 135]], w: 1.4 },
    { hip: [-13, 27.8], t: 0, ft: [[11, 3], [11, 3]], ar: [[130, 130], [130, 130]], s: 1.2, w: 0.2 },
  ] },
  spanish: { label: "스페인 스쿼트", kp: [1, 1], k: [
    { hip: [-8, 47], t: 0, ft: [[0, 3], [0, 3]], ar: [[150, 150], [150, 150]], w: 0.3 },
    { hip: [-24, 27], t: 0, ft: [[0, 3], [0, 3]], ar: [[90, 90], [90, 90]], s: 1.2, w: 2 },
  ] },
  sideplank: { label: "사이드 플랭크", front: true, sw: -1, k: [
    { hip: [2, 10], t: 59, ft: [[-50, 4], [-50, 4]], to: [0, 0], ar: [[180, 90], [0, 0]], fs: [0.25, 1], w: 0.3 },
    { hip: [0, 17], t: 74, ft: [[-50, 4], [-50, 4]], to: [0, 0], ar: [[180, 90], [0, 0]], fs: [0.25, 1], s: 0.9, w: 1.6 },
  ] },
  copen: { label: "코펜하겐 플랭크", front: true, sw: -1, env: { box: [-62, 14, 18] }, kps: [[1, -0.3], [1, 0.3]], k: [
    { hip: [0, 12], t: 70, ft: [[-44, 3], [-50, 22]], to: [0, 0], ar: [[180, 90], [0, 0]], fs: [0.25, 1], w: 0.3 },
    { hip: [0, 21], t: 84, ft: [[-47, 13], [-50, 22]], to: [0, 0], ar: [[180, 90], [0, 0]], fs: [0.25, 1], s: 0.9, w: 1.4 },
  ] },
  abduct: { label: "옆으로 누워 다리 들기", front: true, k: [
    { hip: [0, 6], t: -90, ft: [[50, 4], [50, 6]], to: [90, 90], ar: [[-90, -90], [100, 80]], w: 0.3 },
    { hip: [0, 6], t: -90, ft: [[50, 4], [44, 26]], to: [90, 70], ar: [[-90, -90], [100, 80]], s: 0.9, w: 0.5 },
  ] },
  adduct: { label: "내전근 공 쥐기", prop: "kneeball", kp: [0, 1], k: [
    { hip: [0, 6], t: -90, ft: [[26, 3], [26, 3]], ar: [[90, 90], [90, 90]], w: 0.6 },
    { hip: [0, 6], t: -90, ft: [[25, 3], [25, 3]], ar: [[90, 90], [90, 90]], s: 0.4, w: 1.4 },
  ] },
  ybal: { label: "Y 밸런스", kps: [[1, 0], [1, 0]], k: [
    { hip: [0, 51], t: 0, ft: [[0, 3], [4, 12]], ar: [[200, 60], [200, 60]], w: 0.3 },
    { hip: [-9, 40], t: 30, ft: [[0, 3], [36, 5]], to: [90, 90], ar: [[200, 60], [200, 60]], s: 1.2, w: 0.4 },
    { hip: [0, 51], t: 0, ft: [[0, 3], [4, 12]], ar: [[200, 60], [200, 60]], s: 1, w: 0.3 },
    { hip: [4, 40], t: 45, ft: [[0, 3], [-34, 6]], to: [90, 150], ar: [[200, 60], [200, 60]], s: 1.2, w: 0.4 },
  ] },
  slbal: { label: "한 발 서기", kps: [[1, 0], [1, 0]], k: [
    { hip: [0, 51], t: 0, ft: [[0, 3], [8, 26]], to: [90, 150], ar: [[200, 60], [200, 60]], w: 0.6 },
    { hip: [1.2, 51], t: 2, ft: [[0, 3], [9, 26]], to: [90, 150], ar: [[205, 60], [195, 60]], s: 0.9, w: 0.5 },
    { hip: [-1, 51], t: -2, ft: [[0, 3], [7, 26]], to: [90, 150], ar: [[195, 60], [205, 60]], s: 0.9, w: 0.5 },
  ] },
  ballcatch: { label: "한 발 서서 공 받기", prop: "ball", kps: [[1, 0], [1, 0]], k: [
    { hip: [0, 51], t: 0, ft: [[0, 3], [8, 26]], to: [90, 150], ar: [[100, 100], [100, 100]], b: [70, 90], bf: 0, w: 0 },
    { hip: [0, 51], t: 0, ft: [[0, 3], [8, 26]], to: [90, 150], ar: [[100, 100], [100, 100]], b: [70, 90], bf: 1, s: 0.5, w: 0 },
    { hip: [-1, 51], t: -3, ft: [[0, 3], [8, 26]], to: [90, 150], ar: [[150, 30], [150, 30]], b: [70, 90], bf: 1, s: 0.4, w: 0.3 },
    { hip: [1, 51], t: 4, ft: [[0, 3], [8, 26]], to: [90, 150], ar: [[80, 70], [80, 70]], b: [70, 90], bf: 1, s: 0.3, w: 0 },
  ] },
  // ---- 점프 · 착지
  cmj: { label: "점프", k: [
    moS({ w: 0.5 }),
    { hip: [-9, 36], t: 38, ft: [[0, 3], [0, 3]], ar: [[230, 240], [230, 240]], s: 0.6, w: 0.05 },
    { hip: [1, 70], t: 0, ft: [[1, 23], [1, 23]], to: [150, 150], ar: [[10, 5], [10, 5]], s: 0.3, w: 0.05 },
    { hip: [-9, 36], t: 35, ft: [[0, 3], [0, 3]], ar: [[100, 110], [100, 110]], s: 0.35, w: 0.4 },
    moS({ s: 0.6 }),
  ] },
  pogo: { label: "포고 점프", k: [
    { hip: [0, 52], t: 0, ft: [[0, 5], [0, 5]], to: [125, 125], ar: [[190, 150], [190, 150]], w: 0.02 },
    { hip: [0, 61], t: 0, ft: [[0, 14], [0, 14]], to: [155, 155], ar: [[185, 150], [185, 150]], s: 0.18, w: 0.02 },
    { hip: [0, 52], t: 0, ft: [[0, 5], [0, 5]], to: [125, 125], ar: [[190, 150], [190, 150]], s: 0.18, w: 0 },
  ] },
  broad: { label: "제자리멀리뛰기", k: [
    moS({ hip: [-30, 51], ft: [[-30, 3], [-30, 3]], w: 0.3 }),
    { hip: [-39, 36], t: 40, ft: [[-30, 3], [-30, 3]], ar: [[230, 240], [230, 240]], s: 0.5, w: 0.05 },
    { hip: [-4, 60], t: 30, ft: [[4, 30], [2, 30]], to: [150, 150], ar: [[60, 60], [60, 60]], s: 0.35, w: 0 },
    { hip: [18, 33], t: 42, ft: [[28, 3], [28, 3]], ar: [[100, 100], [100, 100]], s: 0.3, w: 0.5 },
    moS({ hip: [28, 51], ft: [[28, 3], [28, 3]], s: 0.6, w: 0.2 }),
    moS({ ...{ hip: [28, 51], ft: [[28, 3], [28, 3]], s: 0.6, w: 0.2 }, hide: 1, s: 0.3, w: 0 }),
    moS({ ...{ hip: [-30, 51], ft: [[-30, 3], [-30, 3]], w: 0.3 }, hide: 1, s: 0.02, w: 0.05 }),
  ] },
  hurdle: { label: "허들 점프", env: { box: [-1.5, 3, 16] }, k: [
    moS({ hip: [-24, 51], ft: [[-24, 3], [-24, 3]], w: 0.2 }),
    { hip: [-31, 38], t: 32, ft: [[-24, 3], [-24, 3]], ar: [[230, 240], [230, 240]], s: 0.4, w: 0.05 },
    { hip: [0, 72], t: 5, ft: [[6, 42], [4, 42]], to: [170, 170], ar: [[30, 30], [30, 30]], s: 0.35, w: 0 },
    { hip: [17, 37], t: 32, ft: [[24, 3], [24, 3]], ar: [[100, 100], [100, 100]], s: 0.3, w: 0.4 },
    moS({ hip: [24, 51], ft: [[24, 3], [24, 3]], s: 0.5, w: 0.2 }),
    moS({ ...{ hip: [24, 51], ft: [[24, 3], [24, 3]], s: 0.5, w: 0.2 }, hide: 1, s: 0.3, w: 0 }),
    moS({ ...{ hip: [-24, 51], ft: [[-24, 3], [-24, 3]], w: 0.2 }, hide: 1, s: 0.02, w: 0.05 }),
  ] },
  lathurdle: { label: "좌우 허들 점프", front: true, env: { box: [-1.5, 3, 14] }, kps: [[-1, 0.4], [1, 0.4]], k: [
    { hip: [-17, 40], t: 0, ft: [[-22, 3], [-12, 3]], ar: [[200, 160], [160, 200]], w: 0.1 },
    { hip: [0, 66], t: 0, ft: [[-6, 36], [6, 36]], ar: [[220, 200], [140, 160]], s: 0.3, w: 0 },
    { hip: [17, 40], t: 0, ft: [[12, 3], [22, 3]], ar: [[200, 160], [160, 200]], s: 0.3, w: 0.1 },
    { hip: [0, 66], t: 0, ft: [[-6, 36], [6, 36]], ar: [[220, 200], [140, 160]], s: 0.3, w: 0 },
  ] },
  drop: { label: "드롭 점프", env: { box: [-48, 22, 20] }, kps: [[1, 0], [1, 0]], k: [
    moS({ hip: [-36, 71], ft: [[-36, 23], [-36, 23]], w: 0.5 }),
    { hip: [-30, 70], t: 0, ft: [[-20, 32], [-36, 23]], ar: [[180, 180], [180, 180]], s: 0.4, w: 0 },
    { hip: [-4, 37], t: 38, ft: [[4, 3], [4, 3]], ar: [[230, 240], [230, 240]], s: 0.35, w: 0.02 },
    { hip: [5, 72], t: 0, ft: [[5, 24], [5, 24]], to: [150, 150], ar: [[10, 5], [10, 5]], s: 0.3, w: 0.02 },
    { hip: [-4, 38], t: 35, ft: [[4, 3], [4, 3]], ar: [[100, 110], [100, 110]], s: 0.35, w: 0.4 },
    moS({ hip: [4, 51], ft: [[4, 3], [4, 3]], s: 0.5, w: 0.3 }),
    moS({ ...{ hip: [4, 51], ft: [[4, 3], [4, 3]], s: 0.5, w: 0.3 }, hide: 1, s: 0.3, w: 0 }),
    moS({ ...{ hip: [-36, 71], ft: [[-36, 23], [-36, 23]], w: 0.5 }, hide: 1, s: 0.02, w: 0.05 }),
  ] },
  snap: { label: "스냅다운", k: [
    { hip: [0, 56], t: 0, ft: [[0, 8], [0, 8]], to: [143, 143], ar: [[0, 0], [0, 0]], w: 0.4 },
    { hip: [-10, 34], t: 40, ft: [[0, 3], [0, 3]], ar: [[230, 240], [230, 240]], s: 0.3, w: 0.9 },
    moS({ s: 0.7, w: 0.2 }),
  ] },
  slhop: { label: "한 발 홉 착지 고정", kps: [[1, 0], [1, -0.3]], k: [
    { hip: [-12, 51], t: 0, ft: [[-12, 3], [-6, 26]], to: [90, 150], ar: [[180, 180], [180, 180]], w: 0.3 },
    { hip: [-16, 42], t: 25, ft: [[-12, 3], [-8, 24]], to: [90, 150], ar: [[220, 220], [220, 220]], s: 0.4, w: 0.02 },
    { hip: [2, 58], t: 10, ft: [[6, 14], [-2, 30]], to: [140, 150], ar: [[60, 60], [60, 60]], s: 0.3, w: 0 },
    { hip: [6, 42], t: 25, ft: [[12, 3], [12, 24]], to: [90, 150], ar: [[110, 110], [110, 110]], s: 0.3, w: 0.8 },
    { hip: [12, 51], t: 0, ft: [[12, 3], [18, 26]], to: [90, 150], ar: [[180, 180], [180, 180]], s: 0.5, w: 0.2 },
    { ...{ hip: [12, 51], t: 0, ft: [[12, 3], [18, 26]], to: [90, 150], ar: [[180, 180], [180, 180]], s: 0.5, w: 0.2 }, hide: 1, s: 0.3, w: 0 },
    { ...{ hip: [-12, 51], t: 0, ft: [[-12, 3], [-6, 26]], to: [90, 150], ar: [[180, 180], [180, 180]], w: 0.3 }, hide: 1, s: 0.02, w: 0.05 },
  ] },
  latbound: { label: "옆으로 한 발 바운드", front: true, kps: [[-1, 0.3], [1, 0.3]], k: [
    { hip: [-20, 42], t: -8, ft: [[-22, 3], [-10, 20]], ar: [[200, 170], [150, 160]], w: 0.6 },
    { hip: [0, 58], t: 0, ft: [[-10, 16], [10, 16]], ar: [[220, 200], [140, 160]], s: 0.35, w: 0 },
    { hip: [20, 42], t: 8, ft: [[10, 20], [22, 3]], ar: [[210, 200], [160, 190]], s: 0.35, w: 0.6 },
    { hip: [0, 58], t: 0, ft: [[-10, 16], [10, 16]], ar: [[220, 200], [140, 160]], s: 0.35, w: 0 },
  ] },
  linehop: { label: "라인 좌우 홉", front: true, env: { mark: 0 }, kps: [[-1, 0.3], [1, 0.3]], k: [
    { hip: [-8, 50], t: 0, ft: [[-12, 3], [-4, 3]], ar: [[195, 170], [165, 190]], w: 0.05 },
    { hip: [0, 56], t: 0, ft: [[-4, 9], [4, 9]], ar: [[195, 170], [165, 190]], s: 0.2, w: 0 },
    { hip: [8, 50], t: 0, ft: [[4, 3], [12, 3]], ar: [[195, 170], [165, 190]], s: 0.2, w: 0.05 },
    { hip: [0, 56], t: 0, ft: [[-4, 9], [4, 9]], ar: [[195, 170], [165, 190]], s: 0.2, w: 0 },
  ] },
  approach: { label: "어프로치 점프", kps: [[1, 0], [1, 0]], k: [
    moS({ hip: [-58, 51], ft: [[-58, 3], [-58, 3]], w: 0.3, s: 0.35 }),
    { hip: [-50, 49], t: 10, ft: [[-60, 6], [-44, 3]], to: [130, 90], ar: [[160, 150], [200, 190]], s: 0.4, w: 0 },
    { hip: [-24, 43], t: 22, ft: [[-12, 3], [-40, 7]], to: [90, 135], ar: [[235, 240], [235, 240]], s: 0.4, w: 0 },
    { hip: [-12, 35], t: 38, ft: [[-10, 3], [-4, 3]], ar: [[245, 250], [245, 250]], s: 0.25, w: 0.02 },
    { hip: [-2, 72], t: 0, ft: [[0, 25], [-2, 25]], to: [150, 150], ar: [[10, 5], [15, 20]], s: 0.3, w: 0.05 },
    { hip: [6, 38], t: 30, ft: [[12, 3], [10, 3]], ar: [[100, 110], [100, 110]], s: 0.35, w: 0.35 },
    moS({ hip: [12, 51], ft: [[12, 3], [12, 3]], s: 0.5, w: 0.2 }),
    moS({ ...{ hip: [12, 51], ft: [[12, 3], [12, 3]], s: 0.5, w: 0.2 }, hide: 1, s: 0.3, w: 0 }),
    moS({ ...{ hip: [-58, 51], ft: [[-58, 3], [-58, 3]], w: 0.3, s: 0.35 }, hide: 1, s: 0.02, w: 0.05 }),
  ] },
  blockjump: { label: "블록 점프", env: { net: [20, 84, 112] }, k: [
    { hip: [0, 51], t: 0, ft: [[0, 3], [0, 3]], ar: [[120, 10], [120, 10]], w: 0.4 },
    { hip: [-5, 40], t: 20, ft: [[0, 3], [0, 3]], ar: [[120, 10], [120, 10]], s: 0.4, w: 0.02 },
    { hip: [5, 72], t: 3, ft: [[3, 24], [3, 24]], to: [150, 150], ar: [[38, 34], [38, 34]], s: 0.3, w: 0.15 },
    { hip: [-4, 40], t: 18, ft: [[0, 3], [0, 3]], ar: [[120, 10], [120, 10]], s: 0.35, w: 0.3 },
  ] },
  blockstep: { label: "블로킹 풋워크", front: true, kps: [[-1, 0.3], [1, 0.3]], k: [
    { hip: [-20, 50], t: 0, ft: [[-25, 3], [-15, 3]], ar: [[200, -10], [160, 10]], w: 0.3 },
    { hip: [-6, 47], t: 0, ft: [[-14, 3], [6, 3]], ar: [[200, -10], [160, 10]], s: 0.35, w: 0 },
    { hip: [6, 40], t: 0, ft: [[0, 3], [12, 3]], ar: [[200, -10], [160, 10]], s: 0.3, w: 0.02 },
    { hip: [6, 70], t: 0, ft: [[1, 24], [11, 24]], ar: [[-8, 0], [8, 0]], s: 0.3, w: 0.15 },
    { hip: [6, 42], t: 0, ft: [[0, 3], [12, 3]], ar: [[200, -10], [160, 10]], s: 0.35, w: 0.3 },
    { hip: [-8, 47], t: 0, ft: [[-14, 3], [6, 3]], ar: [[200, -10], [160, 10]], s: 0.35, w: 0 },
    { hip: [-20, 40], t: 0, ft: [[-26, 3], [-14, 3]], ar: [[200, -10], [160, 10]], s: 0.3, w: 0.02 },
    { hip: [-20, 70], t: 0, ft: [[-25, 24], [-15, 24]], ar: [[-8, 0], [8, 0]], s: 0.3, w: 0.15 },
    { hip: [-20, 42], t: 0, ft: [[-26, 3], [-14, 3]], ar: [[200, -10], [160, 10]], s: 0.35, w: 0.1 },
  ] },
  // ---- 이동 · 풋워크
  run: { label: "달리기", kps: [[1, 0], [1, 0]], k: MO_RUN() },
  walk: { label: "걷기", kps: [[1, 0], [1, 0]], k: MO_RUN(11, 12, 0.4).map(p => ({ ...p, hip: [0, p.hip[1] + 1.2], t: 2, s: 0.32 })) },
  carry: { label: "덤벨 들고 걷기", prop: "db", kps: [[1, 0], [1, 0]], k: MO_RUN(11, 12, 0).map(p => ({ ...p, hip: [0, p.hip[1] + 1.2], t: 0, ar: [[180, 180], [180, 180]], s: 0.32 })) },
  shuffle: moShuffle("사이드 셔플", [[200, 160], [160, 200]]),
  recv: moShuffle("리시브 풋워크", [[160, 165], [200, 195]], 40, 0.6),
  bandwalk: moShuffle("밴드 사이드 스텝", [[200, 60], [160, -60]], 44),
  divprep: { label: "앞 다이빙 준비 자세", kps: [[1, 0], [0, -1]], k: [
    { hip: [0, 40], t: 30, ft: [[6, 3], [-6, 3]], ar: [[140, 140], [140, 140]], w: 0.4 },
    { hip: [14, 26], t: 62, ft: [[34, 3], [-10, 5]], to: [90, 130], ar: [[105, 105], [105, 105]], s: 0.5, w: 0.6 },
  ] },
  setfoot: { label: "세터 풋워크", kps: [[1, 0], [1, 0]], k: [
    { hip: [-24, 44], t: 20, ft: [[-18, 3], [-30, 3]], ar: [[150, 30], [150, 30]], w: 0.3 },
    { hip: [-10, 47], t: 10, ft: [[-2, 3], [-28, 8]], to: [90, 130], ar: [[170, 60], [170, 60]], s: 0.3, w: 0 },
    { hip: [4, 48], t: 5, ft: [[-2, 3], [12, 3]], ar: [[150, 30], [150, 30]], s: 0.3, w: 0 },
    { hip: [8, 48], t: 0, ft: [[16, 3], [2, 3]], ar: [[30, -20], [30, -20]], s: 0.3, w: 0.5 },
    { hip: [8, 51], t: 0, ft: [[16, 3], [2, 3]], ar: [[12, 2], [12, 2]], s: 0.25, w: 0.3 },
  ] },
  walltoss: { label: "벽 오버 토스", prop: "ball", env: { wall: [34, 130] }, k: [
    { hip: [0, 49], t: 0, ft: [[4, 3], [-6, 3]], ar: [[30, -20], [30, -20]], b: [26, 112], bf: 1, w: 0.2 },
    { hip: [0, 51], t: 0, ft: [[4, 3], [-6, 3]], ar: [[14, 4], [14, 4]], b: [26, 112], bf: 1, s: 0.25, w: 0 },
    { hip: [0, 51], t: 0, ft: [[4, 3], [-6, 3]], ar: [[14, 4], [14, 4]], b: [27, 114], bf: 0, s: 0.35, w: 0 },
    { hip: [0, 49], t: 0, ft: [[4, 3], [-6, 3]], ar: [[30, -20], [30, -20]], b: [27, 114], bf: 1, s: 0.4, w: 0 },
  ] },
  jumpset: { label: "점프 토스", k: [
    { hip: [0, 51], t: 0, ft: [[0, 3], [0, 3]], ar: [[30, -20], [30, -20]], w: 0.4 },
    { hip: [-6, 40], t: 22, ft: [[0, 3], [0, 3]], ar: [[40, -20], [40, -20]], s: 0.4, w: 0.02 },
    { hip: [1, 70], t: 0, ft: [[1, 23], [1, 23]], to: [150, 150], ar: [[14, 2], [14, 2]], s: 0.3, w: 0.1 },
    { hip: [-5, 40], t: 20, ft: [[0, 3], [0, 3]], ar: [[120, 40], [120, 40]], s: 0.35, w: 0.4 },
  ] },
  swing: { label: "공격 스윙", k: [
    { hip: [0, 51], t: -5, ft: [[8, 3], [-12, 3]], ar: [[-40, -170], [20, 20]], w: 0.4 },
    { hip: [1, 51], t: 8, ft: [[8, 3], [-12, 3]], ar: [[15, 20], [160, 150]], s: 0.25, w: 0.05 },
    { hip: [2, 50], t: 18, ft: [[8, 3], [-12, 3]], ar: [[150, 170], [190, 170]], s: 0.3, w: 0.4 },
  ] },
  // ---- 상체
  // 푸시업: 발끝을 축으로 몸 일자(발목 · 골반 · 어깨 한 줄), 손은 어깨 아래 → 내려가면 아래팔은 세운 채 팔꿈치가 뒤(몸통과 45도, 옆에서 보면 짧아 보임 fu)
  // 푸시업: 발끝을 축으로 몸 일자(발목 · 골반 · 어깨 한 줄), 손은 어깨 아래 → 내려가면 아래팔은 세운 채 팔꿈치가 뒤(몸통과 45도, 옆에서 보면 짧아 보임 fu)
  pushup: { label: "푸시업", ep: [-1, 0.3], kp: [0, 1], k: [
    { hip: [-6.72, 21.94], t: 70.6, ft: [[-52, 6], [-52, 6]], to: [140, 140], hn: [[21.6, 1], [21.6, 1]], w: 0.3 },
    { hip: [-4.05, 8.15], t: 87.4, ft: [[-52, 6], [-52, 6]], to: [140, 140], hn: [[21.6, 1], [21.6, 1]], fu: [0.57, 0.57], s: 1.3, w: 0.2 },
  ] },
  kneepush: { label: "무릎 대고 푸시업", ep: [-1, 0.3], k: [
    { kn: [-23.6, 3], hip: [-3.33, 15.84], t: 57.6, lg: [[-122.4, -45], [-122.4, -45]], to: [-45, -45], hn: [[25, 1], [25, 1]], w: 0.3 },
    { kn: [-23.6, 3], hip: [0.22, 5.89], t: 83.1, lg: [[-96.9, -45], [-96.9, -45]], to: [-45, -45], hn: [[25, 1], [25, 1]], fu: [0.6, 0.6], s: 1.2, w: 0.2 },
  ] },
  clappush: { label: "박수 푸시업", ep: [-1, 0.3], kp: [0, 1], k: [
    { hip: [-6.72, 21.94], t: 70.6, ft: [[-52, 6], [-52, 6]], to: [140, 140], hn: [[21.6, 1], [21.6, 1]], w: 0.3 },
    { hip: [-4.05, 8.15], t: 87.4, ft: [[-52, 6], [-52, 6]], to: [140, 140], hn: [[21.6, 1], [21.6, 1]], fu: [0.57, 0.57], s: 0.8, w: 0.02 },
    { hip: [-7.95, 25.08], t: 66.6, ft: [[-52, 6], [-52, 6]], to: [140, 140], hn: [[23, 17], [23, 17]], s: 0.25, w: 0 },
    { hip: [-5.77, 18.92], t: 74.4, ft: [[-52, 6], [-52, 6]], to: [140, 140], hn: [[21.6, 1], [21.6, 1]], fu: [0.8, 0.8], s: 0.25, w: 0.3 },
  ] },
  scappush: { label: "견갑 푸시업", kp: [0, 1], k: [
    { hip: [-2, 21.7], t: 69.9, cv: 3, ft: [[-52, 6], [-52, 6]], to: [140, 140], ar: [[180, 180], [180, 180]], w: 0.3 },
    { hip: [-2, 21.7], t: 69.9, cv: -2.5, ft: [[-52, 6], [-52, 6]], to: [140, 140], ar: [[180, 180], [180, 180]], s: 0.8, w: 0.3 },
  ] },
  plankpush: { label: "플랭크 → 푸시업", kp: [0, 1], eps: [[0, -1], [0, -1]], k: [
    { hip: [-4.57, 13.38], t: 81.2, ft: [[-52, 6], [-52, 6]], to: [140, 140], hn: [[40, 2], [40, 2]], w: 0.3 },
    { hip: [-5.3, 17.08], t: 76.7, ft: [[-52, 6], [-52, 6]], to: [140, 140], hn: [[21.6, 1], [40, 2]], s: 0.5, w: 0.1 },
    { hip: [-6.72, 21.94], t: 70.6, ft: [[-52, 6], [-52, 6]], to: [140, 140], hn: [[21.6, 1], [21.6, 1]], s: 0.5, w: 0.3 },
    { hip: [-5.3, 17.08], t: 76.7, ft: [[-52, 6], [-52, 6]], to: [140, 140], hn: [[40, 2], [21.6, 1]], s: 0.5, w: 0.1 },
  ] },
  // 파이크: 위에서 팔 · 몸통 한 줄(어깨를 귀 옆까지), 내려가면 머리가 손보다 앞 바닥으로(삼각형), 팔꿈치는 뒤로
  pikepush: { label: "파이크 푸시업", ep: [-1, 0.3], kp: [1, 0], k: [
    { hip: [-32, 51], t: 131.2, ft: [[-42, 4], [-42, 4]], to: [125, 125], hn: [[-3, 1], [-3, 1]], w: 0.3 },
    { hip: [-10.2, 40.6], t: 145, hd: 8, ft: [[-42, 4], [-42, 4]], to: [125, 125], hn: [[-3, 1], [-3, 1]], fu: [0.64, 0.64], s: 1.2, w: 0.2 },
  ] },
  pullup: { label: "턱걸이", env: { bar: [4, 112] }, eps: [[0.3, -1], [0.3, -1]], kps: [[1, -0.2], [1, -0.2]], k: [
    { hip: [0, 52], t: -3, ft: [[-10, 12], [-10, 12]], to: [150, 150], hn: [[4, 112], [4, 112]], w: 0.4 },
    { hip: [-3.5, 80], t: -5, ft: [[-13.5, 40], [-13.5, 40]], to: [150, 150], hn: [[4, 112], [4, 112]], s: 0.9, w: 0.3 },
  ] },
  // 인버티드 로우: 발뒤꿈치 축으로 몸 일자, 바는 가슴 아래쪽 위 → 당기면 팔꿈치가 몸 뒤(바닥 쪽)로, 가슴이 바에 닿게
  invrow: { label: "인버티드 로우", env: { bar: [30, 50] }, eps: [[-0.6, -1], [-0.6, -1]], k: [
    { hip: [22.8, 18.6], t: 72.3, ft: [[-22.9, 4], [-22.9, 4]], to: [20, 20], hn: [[30, 50], [30, 50]], w: 0.3 },
    { hip: [15.64, 32.62], t: 53.4, ft: [[-22.9, 4], [-22.9, 4]], to: [20, 20], hn: [[30, 50], [30, 50]], fu: [0.8, 0.8], s: 0.9, w: 0.4 },
  ] },
  dbbench: { label: "덤벨 벤치프레스", prop: "db", env: { box: [-34, 48, 14] }, kp: [0, 1], eps: [[-0.3, -1], [-0.3, -1]], k: [
    { hip: [0, 20], t: -90, ft: [[24, 3], [24, 3]], ar: [[5, 0], [5, 0]], fu: [1, 1], w: 0.3 },
    { hip: [0, 20], t: -90, ft: [[24, 3], [24, 3]], ar: [[165, 10], [165, 10]], fu: [0.5, 0.5], s: 1.2, w: 0.1 },
  ] },
  dbrow: { label: "한 팔 덤벨 로우", prop: "db1", env: { box: [24, 20, 30] }, kps: [[1, 0], [1, 0]], eps: [[-1, 1], [1, 0]], k: [
    { hip: [-4, 46], t: 80, ft: [[10, 3], [-20, 3]], hn: [[25.5, 21], [33, 31]], w: 0.3 },
    { hip: [-4, 46], t: 80, ft: [[10, 3], [-20, 3]], hn: [[12, 42], [33, 31]], s: 0.8, w: 0.4 },
  ] },
  lmpress: { label: "랜드마인 프레스", env: { lm: [-46, 0] }, kps: [[1, 0], [1, 0]], k: [
    { hip: [-2, 49], t: 8, ft: [[12, 3], [-18, 4]], to: [90, 120], ar: [[160, -10], [180, 180]], w: 0.3 },
    { hip: [-1, 49], t: 12, ft: [[12, 3], [-18, 4]], to: [90, 120], ar: [[48, 48], [180, 180]], s: 0.8, w: 0.3 },
  ] },
  bandrow: { label: "밴드 로우", env: { band: [60, 62] }, k: [
    moS({ ar: [[90, 90], [90, 90]], w: 0.3 }),
    moS({ ar: [[205, 90], [205, 90]], s: 0.7, w: 0.5 }),
  ] },
  er: { label: "외회전", front: true, env: { band: [40, 62] }, k: [
    { ...MO_ST, ft: [[-5, 3], [5, 3]], ar: [[180, 90], [170, 180]], fs: [1, 1], w: 0.3 },
    { ...MO_ST, ft: [[-5, 3], [5, 3]], ar: [[180, 0], [170, 180]], fs: [0.15, 1], s: 0.45, w: 0 },
    { ...MO_ST, ft: [[-5, 3], [5, 3]], ar: [[180, -90], [170, 180]], fs: [1, 1], s: 0.45, w: 0.5 },
    { ...MO_ST, ft: [[-5, 3], [5, 3]], ar: [[180, 0], [170, 180]], fs: [0.15, 1], s: 0.6, w: 0 },
  ] },
  er90: { label: "90/90 외회전", front: true, k: [
    { ...MO_ST, ft: [[-5, 3], [5, 3]], ar: [[-90, 0], [90, 0]], fs: [0.12, 0.12], w: 0.3 },
    { ...MO_ST, ft: [[-5, 3], [5, 3]], ar: [[-90, 0], [90, 0]], fs: [1, 1], s: 0.8, w: 0.5 },
  ] },
  ytw: { label: "엎드려 Y·T·W", k: [
    { hip: [0, 7], t: 90, lg: [[-90, -90], [-90, -90]], to: [-120, -120], ar: [[100, 100], [100, 100]], w: 0.4 },
    { hip: [0, 7], t: 88, lg: [[-90, -90], [-90, -90]], to: [-120, -120], ar: [[72, 72], [72, 72]], s: 0.8, w: 0.6 },
  ] },
  slam: { label: "메디신볼 슬램", prop: "ball", k: [
    { hip: [0, 55], t: 0, ft: [[0, 7], [0, 7]], to: [140, 140], ar: [[0, 0], [0, 0]], b: [16, 5.5], bf: 1, w: 0.3 },
    { hip: [-12, 34], t: 50, ft: [[0, 3], [0, 3]], ar: [[150, 160], [150, 160]], b: [16, 5.5], bf: 0, s: 0.3, w: 0.3 },
    { hip: [-12, 22], t: 75, hd: -20, ft: [[0, 3], [0, 3]], hn: [[15, 0], [15, 0]], b: [16, 5.5], bf: 0, s: 0.4, w: 0 },
    { hip: [-12, 22], t: 75, hd: -20, ft: [[0, 3], [0, 3]], hn: [[15, 0], [15, 0]], b: [16, 5.5], bf: 1, s: 0.05, w: 0.1 },
    moS({ hn: [[8, 70], [8, 70]], b: [16, 5.5], s: 0.6, w: 0.1 }),
  ] },
  chestpass: { label: "메디신볼 가슴 패스", prop: "ball", env: { wall: [50, 110] }, kps: [[1, 0], [1, 0]], k: [
    { hip: [0, 50], t: 0, ft: [[8, 3], [-12, 3]], ar: [[160, 20], [160, 20]], b: [33, 82], bf: 1, w: 0.3 },
    { hip: [2, 50], t: 10, ft: [[8, 3], [-12, 3]], ar: [[90, 90], [90, 90]], b: [33, 82], bf: 1, s: 0.25, w: 0 },
    { hip: [2, 50], t: 10, ft: [[8, 3], [-12, 3]], ar: [[90, 90], [90, 90]], b: [44, 84], bf: 0, s: 0.25, w: 0 },
    { hip: [1, 50], t: 4, ft: [[8, 3], [-12, 3]], ar: [[120, 60], [120, 60]], b: [44, 84], bf: 1, s: 0.35, w: 0 },
  ] },
  scoop: { label: "메디신볼 던지기", prop: "ball", kps: [[1, 0], [1, 0]], k: [
    { hip: [-4, 42], t: 35, ft: [[8, 3], [-12, 3]], ar: [[215, 195], [215, 195]], w: 0.4 },
    { hip: [4, 51], t: 0, ft: [[8, 3], [-12, 6]], to: [90, 130], ar: [[60, 60], [60, 60]], s: 0.35, w: 0.4 },
  ] },
  // ---- 코어
  plank: { label: "플랭크", kp: [0, 1], k: [
    { hip: [-2, 12.5], t: 81.4, ft: [[-52, 6], [-52, 6]], to: [140, 140], ar: [[180, 90], [180, 90]], w: 1.4 },
    { hip: [-2, 13.3], t: 81, ft: [[-52, 6], [-52, 6]], to: [140, 140], ar: [[180, 90], [180, 90]], s: 1.4, w: 0.2 },
  ] },
  deadbug: { label: "데드버그", kp: [-1, 1], k: [
    { hip: [0, 6], t: -90, ft: [[22, 29], [22, 29]], to: [60, 60], ar: [[0, 0], [0, 0]], w: 0.3 },
    { hip: [0, 6], t: -90, ft: [[46, 10], [22, 29]], to: [70, 60], ar: [[0, 0], [-70, -70]], s: 1.3, w: 0.3 },
    { hip: [0, 6], t: -90, ft: [[22, 29], [22, 29]], to: [60, 60], ar: [[0, 0], [0, 0]], s: 1.1, w: 0.3 },
    { hip: [0, 6], t: -90, ft: [[22, 29], [46, 10]], to: [60, 70], ar: [[-70, -70], [0, 0]], s: 1.3, w: 0.3 },
  ] },
  hollow: { label: "할로우 홀드", k: [
    { hip: [0, 6], t: -82, ft: [[47, 12], [47, 12]], to: [70, 70], ar: [[-72, -72], [-72, -72]], w: 1.2 },
    { hip: [0, 6], t: -84, ft: [[47, 10.5], [47, 10.5]], to: [70, 70], ar: [[-74, -74], [-74, -74]], s: 1.2, w: 0.3 },
  ] },
  superman: { label: "슈퍼맨", k: [
    { hip: [0, 7], t: 90, lg: [[-90, -90], [-90, -90]], to: [-120, -120], ar: [[95, 95], [95, 95]], w: 0.4 },
    { hip: [0, 7], t: 84, lg: [[-84, -84], [-84, -84]], to: [-110, -110], ar: [[78, 78], [78, 78]], s: 0.8, w: 1 },
  ] },
  birddog: { label: "버드독", kp: [0, -1], k: [
    { hip: [0, 27], t: 82.3, ft: [[-24, 3], [-24, 3]], to: [-110, -110], hn: [[29.7, 0], [29.7, 0]], w: 0.4 },
    { hip: [0, 27], t: 84, ft: [[-24, 3], [-47, 30]], to: [-110, -150], hn: [[59, 32], [29.7, 0]], s: 0.9, w: 0.8 },
    { hip: [0, 27], t: 82.3, ft: [[-24, 3], [-24, 3]], to: [-110, -110], hn: [[29.7, 0], [29.7, 0]], s: 0.8, w: 0.3 },
    { hip: [0, 27], t: 84, ft: [[-47, 30], [-24, 3]], to: [-150, -110], hn: [[29.7, 0], [59, 32]], s: 0.9, w: 0.8 },
  ] },
  quadshift: { label: "네발 자세 체중 싣기", kp: [0, -1], k: [
    { hip: [0, 27], t: 82.3, ft: [[-24, 3], [-24, 3]], to: [-110, -110], hn: [[29.7, 0], [29.7, 0]], w: 0.3 },
    { hip: [5.5, 25.3], t: 80, ft: [[-24, 3], [-24, 3]], to: [-110, -110], hn: [[29.7, 0], [29.7, 0]], s: 1, w: 0.5 },
    { hip: [-5.9, 28.3], t: 86, ft: [[-24, 3], [-24, 3]], to: [-110, -110], hn: [[29.7, 0], [29.7, 0]], s: 1.3, w: 0.5 },
  ] },
  curlup: { label: "맥길 컬업", kp: [0, 1], k: [
    { hip: [0, 6], t: -90, ft: [[26, 3], [46, 4]], to: [90, 40], ar: [[90, 90], [90, 90]], w: 0.6 },
    { hip: [0, 6], t: -82, hd: -6, ft: [[26, 3], [46, 4]], to: [90, 40], ar: [[90, 90], [90, 90]], s: 0.7, w: 1.2 },
  ] },
  // ---- 핸드스탠드
  pikehold: { label: "파이크 홀드", env: { box: [-50, 16, 25] }, k: [
    { hip: [2, 54], t: 142, ft: [[-44, 28], [-44, 28]], to: [-170, -170], hn: [[20, 1], [20, 1]], w: 1.2 },
    { hip: [2.5, 55], t: 143, ft: [[-44, 28], [-44, 28]], to: [-170, -170], hn: [[20, 1], [20, 1]], s: 1, w: 0.3 },
  ] },
  backwall: { label: "백 투 월", env: { wall: [-9, 125] }, k: [
    { hip: [-2, 62], t: 176, lg: [[-4, -4], [-4, -4]], to: [0, 0], hn: [[0, 1], [0, 1]], w: 1.2 },
    { hip: [-2.3, 62.3], t: 176.5, lg: [[-5, -5], [-5, -5]], to: [0, 0], hn: [[0, 1], [0, 1]], s: 1, w: 0.3 },
  ] },
  kickup: { label: "핸드스탠드 킥업", ang: true, kps: [[1, 0], [1, 0]], k: [
    { hip: [-26, 51], t: 0, ft: [[-26, 3], [-26, 3]], ar: [[2, 2], [2, 2]], w: 0.5 },
    { hip: [-16, 48], t: 8, ft: [[-4, 3], [-33, 3]], to: [90, 118], ar: [[8, 8], [8, 8]], s: 0.6, w: 0.1 },
    { hip: [-5, 46], t: 125, ft: [[-4, 3], [-49, 30]], to: [90, 170], hn: [[24, 1], [24, 1]], s: 0.55, w: 0 },
    { hip: [13, 58], t: 160, lg: [[235, 290], null], ft: [null, [-11, 100]], to: [200, 330], hn: [[24, 1], [24, 1]], s: 0.4, w: 0 },
    { hip: [23, 63], t: 180, ft: [[22, 110], [24, 110]], to: [360, 360], hn: [[24, 1], [24, 1]], hd: -12, s: 0.45, w: 1.3 },
    { hip: [13, 58], t: 160, lg: [[235, 290], null], ft: [null, [-11, 100]], to: [200, 330], hn: [[24, 1], [24, 1]], s: 0.5, w: 0 },
    { hip: [-5, 46], t: 125, ft: [[-4, 3], [-49, 30]], to: [90, 170], hn: [[24, 1], [24, 1]], s: 0.45, w: 0 },
    { hip: [-16, 48], t: 8, ft: [[-4, 3], [-33, 3]], to: [90, 118], ar: [[8, 8], [8, 8]], s: 0.55, w: 0.1 },
  ] },
  hswalk: { label: "핸드스탠드 워크", k: [
    { hip: [23, 62], t: 181, ft: [[21, 110], [25, 109]], to: [0, 10], hn: [[30, 1], [16, 1]], s: 0.25, w: 0 },
    { hip: [23, 62], t: 180, ft: [[22, 110], [24, 110]], to: [5, 5], hn: [[23, 1], [24, 8]], s: 0.25, w: 0 },
    { hip: [23, 62], t: 179, ft: [[25, 109], [21, 110]], to: [10, 0], hn: [[16, 1], [30, 1]], s: 0.25, w: 0 },
    { hip: [23, 62], t: 180, ft: [[24, 110], [22, 110]], to: [5, 5], hn: [[24, 8], [23, 1]], s: 0.25, w: 0 },
  ] },
  wheel: { label: "휠배로 워크", kp: [0, 1], k: [
    { hip: [-2, 26], t: 76, ft: [[-48, 34], [-48, 34]], to: [-90, -90], hn: [[22, 1], [34, 1]], s: 0.35, w: 0.05 },
    { hip: [0, 26], t: 76, ft: [[-46, 34], [-46, 34]], to: [-90, -90], hn: [[34, 1], [34, 1]], s: 0.35, w: 0.05 },
    { hip: [2, 26], t: 76, ft: [[-44, 34], [-44, 34]], to: [-90, -90], hn: [[34, 1], [22, 1]], s: 0.35, w: 0.05 },
    { hip: [0, 26], t: 76, ft: [[-46, 34], [-46, 34]], to: [-90, -90], hn: [[22, 1], [22, 1]], s: 0.35, w: 0.05 },
  ] },
  pullapart: { label: "밴드 풀어파트", front: true, env: { hband: 1 }, k: [
    { ...MO_ST, ft: [[-5, 3], [5, 3]], ar: [[-90, -90], [90, 90]], fu: [0.15, 0.15], fs: [0.15, 0.15], w: 0.3 },
    { ...MO_ST, ft: [[-5, 3], [5, 3]], ar: [[-90, -90], [90, 90]], fu: [1, 1], fs: [1, 1], s: 0.8, w: 0.6 },
  ] },
  highlow: { label: "하이로우 풀", env: { band2: [40, 118] }, kps: [[1, 0], [1, 0]], k: [
    { hip: [0, 51], t: 2, ft: [[8, 3], [-10, 3]], ar: [[30, 30], [30, 30]], w: 0.3 },
    { hip: [-1, 49], t: 15, ft: [[8, 3], [-10, 3]], ar: [[205, 200], [205, 200]], s: 0.8, w: 0.4 },
  ] },
  fullcan: { label: "풀캔 레이즈", prop: "db", k: [
    moS({ ar: [[175, 175], [175, 175]], w: 0.3 }),
    moS({ ar: [[95, 95], [95, 95]], s: 0.9, w: 0.3 }),
    moS({ ar: [[175, 175], [175, 175]], s: 2, w: 0 }),
  ] },
  pullback: { label: "히팅 풀백", k: [
    { hip: [2, 50], t: 15, ft: [[8, 3], [-12, 3]], ar: [[150, 170], [190, 170]], w: 0.4 },
    { hip: [1, 51], t: 5, ft: [[8, 3], [-12, 3]], ar: [[15, 20], [170, 160]], s: 1.3, w: 0.2 },
    { hip: [0, 51], t: -5, ft: [[8, 3], [-12, 3]], ar: [[-40, -170], [20, 20]], s: 1.3, w: 0.5 },
  ] },
  accel: { label: "히팅 액셀러레이터", env: { band: [-46, 100] }, k: [
    { hip: [0, 51], t: -5, ft: [[8, 3], [-12, 3]], ar: [[-40, -170], [20, 20]], w: 0.5 },
    { hip: [1, 51], t: 8, ft: [[8, 3], [-12, 3]], ar: [[15, 20], [160, 150]], s: 0.25, w: 0.05 },
    { hip: [2, 50], t: 18, ft: [[8, 3], [-12, 3]], ar: [[150, 170], [190, 170]], s: 0.3, w: 0.3 },
    { hip: [0, 51], t: -5, ft: [[8, 3], [-12, 3]], ar: [[-40, -170], [20, 20]], s: 1.1, w: 0 },
  ] },
  pinch: { label: "플레이트 핀치 홀드", prop: "plate", k: [
    moS({ w: 1.2 }), moS({ hip: [0, 51.6], ar: [[181, 180], [181, 180]], s: 1, w: 0.4 }),
  ] },
  neckiso: { label: "목 등척성", k: [
    moS({ hn: [[8, 92], null], ar: [null, [180, 180]], w: 1.4 }),
    moS({ hn: [[8.4, 92], null], ar: [null, [180, 180]], s: 0.3, w: 0.3 }),
    moS({ hn: [[-8, 92], null], ar: [null, [180, 180]], s: 0.7, w: 1.4 }),
  ], eps: [[0, -1], [1, -1]] },
  reach: { label: "스탠딩 리치", k: [
    moS({ w: 0.4 }), moS({ hip: [0, 51], ar: [[3, 0], [180, 180]], s: 0.8, w: 1.2 }),
  ] },
  catcow: { label: "캣앤도그", kp: [0, -1], k: [
    { hip: [0, 27], t: 82.3, hd: 55, cv: 6, ft: [[-24, 3], [-24, 3]], to: [-110, -110], hn: [[29.7, 0], [29.7, 0]], w: 0.6 },
    { hip: [0, 27], t: 82.3, hd: -50, cv: -5, ft: [[-24, 3], [-24, 3]], to: [-110, -110], hn: [[29.7, 0], [29.7, 0]], s: 1.1, w: 0.6 },
  ] },
  erside: { label: "옆으로 누워 외회전", front: true, sw: -1, prop: "db1", k: [
    { hip: [0, 9], t: -90, ft: [[50, 8], [50, 9]], to: [90, 90], ar: [[90, 170], [-90, -90]], fs: [0.5, 1], w: 0.3 },
    { hip: [0, 9], t: -90, ft: [[50, 8], [50, 9]], to: [90, 90], ar: [[90, 90], [-90, -90]], fs: [0.15, 1], s: 0.5, w: 0 },
    { hip: [0, 9], t: -90, ft: [[50, 8], [50, 9]], to: [90, 90], ar: [[90, 0], [-90, -90]], fs: [1, 1], s: 0.5, w: 0.4 },
    { hip: [0, 9], t: -90, ft: [[50, 8], [50, 9]], to: [90, 90], ar: [[90, 90], [-90, -90]], fs: [0.15, 1], s: 0.8, w: 0 },
  ] },
  eriso: { label: "벽 밀기 외회전", front: true, env: { wall: [-17, 100] }, k: [
    { ...MO_ST, ft: [[-5, 3], [5, 3]], ar: [[180, -90], [170, 180]], w: 1.2 },
    { ...MO_ST, ft: [[-5, 3], [5, 3]], ar: [[181, -91], [170, 180]], s: 0.4, w: 1.2 },
  ] },
  // ---- 확대 그림 (작게 움직이는 운동)
  wristcurl: { label: "손목 굽히기·펴기", k: [{ u: 0, w: 0.3 }, { u: 1, s: 0.8, w: 0.3 }, { u: 0, s: 1.6, w: 0 }], draw: p => {
    const wr = [6, 23], a = 140 - 100 * p.u, h = moAdd(wr, a, 13);
    return [{ l: [[-44, 0], [-44, 19], [12, 19], [12, 0]], c: "mo-env" }, { l: [[-40, 23], wr], c: "mo-body" }, { l: [wr, h], c: "mo-body" }, { o: moAdd(wr, a, 17), r: 5, c: "mo-prop" }];
  } },
  radial: { label: "엄지·새끼 방향 들기", k: [{ u: 0, w: 0.3 }, { u: 1, s: 0.8, w: 0.3 }, { u: 0, s: 1.4, w: 0 }], draw: p => {
    const wr = [6, 23], a = 115 - 45 * p.u, h = moAdd(wr, a, 8), top = moAdd(h, a - 80, 22);
    return [{ l: [[-44, 0], [-44, 19], [12, 19], [12, 0]], c: "mo-env" }, { l: [[-40, 23], wr, h], c: "mo-body" }, { l: [moAdd(h, a + 100, 4), top], c: "mo-prop-l" }, { o: top, r: 5, c: "mo-prop" }];
  } },
  supin: { label: "덤벨 돌리기", k: [{ u: 0, w: 0.4 }, { u: 1, s: 1.2, w: 0.4 }], draw: p => {
    const c = [0, 26], th = -75 + 150 * p.u, e1 = moAdd(c, th, 18), e2 = moAdd(c, th + 180, 18);
    return [{ l: [[-36, 0], [-36, 19], [36, 19], [36, 0]], c: "mo-env" }, { l: [e1, e2], c: "mo-prop-l" }, { o: e1, r: 5, c: "mo-prop" }, { o: e2, r: 5, c: "mo-prop" }, { o: c, r: 6.5, c: "mo-head" }];
  } },
  roller: { label: "리스트 롤러", k: [{ u: 0, w: 0.3 }, { u: 1, s: 3, w: 0.3 }, { u: 0, s: 3, w: 0 }], draw: p => {
    const wr = [0, 60], a = 90 + 35 * Math.sin(p.u * Math.PI * 8), h = moAdd(wr, a, 7), y = 8 + 36 * p.u;
    return [{ l: [[-44, 64], [-22, 61], wr], c: "mo-body" }, { l: [wr, h], c: "mo-body" }, { o: [3, 60], r: 4, c: "mo-prop" }, { l: [[3, 56], [3, y + 6]], c: "mo-band solid" }, { o: [3, y], r: 6, c: "mo-prop" }, { l: [[-50, -2], [24, -2]], c: "mo-floor" }];
  } },
  grip: { label: "쥐기", f: [0, 0, 0], k: [{ f: [0, 0, 0], w: 0.3 }, { f: [80, 80, 60], s: 0.6, w: 0.8 }, { f: [0, 0, 0], s: 0.6, w: 0 }], draw: p => {
    const k = [14, 22], f1 = moAdd(k, 90 + p.f[0], 9), f2 = moAdd(f1, 90 + p.f[0] + p.f[1], 7), f3 = moAdd(f2, 90 + p.f[0] + p.f[1] + p.f[2], 5);
    const th = moAdd([4, 18], 150 - p.f[0] * 0.5, 10);
    return [{ o: [17, 11 + p.f[0] * 0.02], r: 7 - p.f[1] * 0.015, c: "mo-prop ball" }, { l: [[-36, 22], [0, 22], k], c: "mo-body" }, { l: [k, f1, f2, f3], c: "mo-body" }, { l: [[3, 19], th], c: "mo-body" }];
  } },
  glide: { label: "손가락 힘줄 글라이딩", k: [
    { f: [0, 0, 0], w: 0.6 }, { f: [0, 90, 80], s: 0.6, w: 0.6 }, { f: [85, 95, 80], s: 0.6, w: 0.6 }, { f: [85, 0, 0], s: 0.6, w: 0.6 }, { f: [85, 95, 0], s: 0.6, w: 0.6 },
  ], draw: p => {
    const k = [14, 22], f1 = moAdd(k, 90 + p.f[0], 10), f2 = moAdd(f1, 90 + p.f[0] + p.f[1], 7), f3 = moAdd(f2, 90 + p.f[0] + p.f[1] + p.f[2], 5);
    return [{ l: [[-30, 22], [0, 22], k], c: "mo-body" }, { l: [k, f1, f2, f3], c: "mo-body" }, { l: [[3, 25], [12, 31]], c: "mo-far" }];
  } },
  ankle: { label: "발목 알파벳", k: [{ u: 0, w: 0 }, { u: 1, s: 3.2, w: 0 }], draw: p => {
    const an = [0, 20], t = p.u * Math.PI * 2, a = 70 + 30 * Math.sin(t), L = 16 * (0.75 + 0.25 * Math.cos(t)), toe = moAdd(an, a, L);
    const trail = Array.from({ length: 25 }, (_, i) => { const q = i / 24 * Math.PI * 2; return moAdd(an, 70 + 30 * Math.sin(q), 16 * (0.75 + 0.25 * Math.cos(q))); });
    return [{ l: trail, c: "mo-band" }, { l: [[-16, 62], [-4, 40], an], c: "mo-body" }, { l: [an, toe], c: "mo-body" }];
  } },
  evert: { label: "밴드 바깥쪽 밀기", k: [{ u: 0, w: 0.3 }, { u: 1, s: 0.7, w: 0.5 }, { u: 0, s: 1.2, w: 0 }], draw: p => {
    const hl = [0, 0], a = -8 + 34 * p.u, toe = moAdd(hl, a, 30), mid = moAdd(hl, a, 22);
    return [{ l: [mid, [-34, 26]], c: "mo-band" }, { o: [-34, 26], r: 2.5, c: "mo-prop" }, { o: hl, r: 6, c: "mo-head" }, { l: [hl, toe], c: "mo-body" }, { l: [moAdd(hl, a - 90, 5), moAdd(toe, a - 90, 4)], c: "mo-far" }, { l: [moAdd(hl, a + 90, 5), moAdd(toe, a + 90, 4)], c: "mo-far" }];
  } },
  plantar: { label: "족저근막 스트레칭", k: [{ u: 0, w: 0.4 }, { u: 1, s: 0.9, w: 1.4 }, { u: 0, s: 0.8, w: 0 }], draw: p => {
    const an = [0, 14], ball = [22, 3], tip = moAdd(ball, 90 - 55 * p.u, 8), hand = moAdd(tip, 40, 2);
    return [{ l: [[-14, 50], an, [-4, 3], ball], c: "mo-body" }, { l: [ball, tip], c: "mo-body" }, { l: [[40, 44], [32, 24], hand], c: "mo-far" }, { l: [[-24, 0], [40, 0]], c: "mo-floor" }];
  } },
  wristcircle: { label: "손목 원 그리기", k: [{ u: 0, w: 0 }, { u: 1, s: 1.8, w: 0 }], draw: p => {
    const wr = [0, 30], t = p.u * Math.PI * 2, a = 90 + 40 * Math.sin(t), h = moAdd(wr, a, 13 * (0.7 + 0.3 * Math.cos(t)));
    const trail = Array.from({ length: 25 }, (_, i) => { const q = i / 24 * Math.PI * 2; return moAdd(wr, 90 + 40 * Math.sin(q), 13 * (0.7 + 0.3 * Math.cos(q))); });
    return [{ l: trail, c: "mo-band" }, { l: [[-36, 30], wr], c: "mo-body" }, { l: [wr, h], c: "mo-body" }];
  } },
  scapset: { label: "견갑 모으고 내리기", k: [{ u: 0, w: 0.4 }, { u: 1, s: 0.7, w: 1.4 }, { u: 0, s: 0.8, w: 0 }], draw: p => {
    const dx = 7 * p.u, dy = -4 * p.u, tri = sx => { const cx = sx * (20 - dx); return [[cx - sx * 8, 52 + dy], [cx + sx * 7, 52 + dy], [cx + sx * 4, 26 + dy], [cx - sx * 8, 52 + dy]]; };
    return [{ l: [[0, 6], [0, 64]], c: "mo-far" }, { l: [[-32, 58 + dy * 0.5], [-14, 62], [0, 64], [14, 62], [32, 58 + dy * 0.5]], c: "mo-body" }, { l: tri(-1), c: "mo-body" }, { l: tri(1), c: "mo-body" }, { o: [0, 76], r: 9, c: "mo-head" }];
  } },
  // ---- 스트레칭 · 가동성
  calfstretch: { label: "벽 종아리 스트레칭", env: { wall: [36, 100] }, kps: [[1, 0], [1, 0]], eps: [[-1, -1], [-1, -1]], k: [
    { hip: [0, 45], t: 28, ft: [[14, 3], [-28, 3]], hn: [[36, 72], [36, 72]], w: 1.4 },
    { hip: [3, 44], t: 32, ft: [[14, 3], [-28, 3]], hn: [[36, 72], [36, 72]], s: 1, w: 1 },
  ] },
  crossbody: { label: "크로스바디 스트레치", front: true, eps: [null, [1, -1]], k: [
    { ...MO_ST, ft: [[-5, 3], [5, 3]], ar: [[95, 90], null], hn: [null, [12, 76]], w: 1.2 },
    { ...MO_ST, ft: [[-5, 3], [5, 3]], ar: [[100, 92], null], hn: [null, [11, 75]], s: 1, w: 1 },
  ] },
  hipflex: { label: "엉덩이 굴곡근 스트레칭", kps: [[1, 0.5], [0, -1]], k: [
    { hip: [0, 28], t: 0, ft: [[18, 3], [-22, 4]], to: [90, -90], ar: [[200, 60], [200, 60]], w: 0.6 },
    { hip: [6, 27], t: -3, ft: [[18, 3], [-22, 4]], to: [90, -90], ar: [[10, 10], [200, 60]], s: 1, w: 1.4 },
  ] },
  legswing: { label: "다리 스윙", kps: [[1, 0], [1, 0]], k: [
    { hip: [0, 51], t: -4, ft: [[0, 3], [-26, 9]], to: [90, 130], ar: [[120, 180], [200, 180]], w: 0 },
    { hip: [0, 51], t: 6, ft: [[0, 3], [44, 30]], to: [90, 40], ar: [[150, 180], [160, 180]], s: 0.55, w: 0 },
  ] },
  wgs: { label: "가동성 스트레칭", kps: [[1, 0], [0, -1]], k: [
    { hip: [-2, 30], t: 62, ft: [[20, 3], [-30, 7]], to: [90, 130], ar: [[175, 175], [175, 175]], w: 0.6 },
    { hip: [-2, 31], t: 58, ft: [[20, 3], [-30, 7]], to: [90, 130], ar: [[0, 0], [175, 175]], s: 1, w: 1 },
  ] },
  openbook: { label: "오픈북", kp: [0, 1], k: [
    { hip: [0, 6], t: -90, ft: [[26, 3], [26, 3]], ar: [[20, 20], [60, 60]], w: 0.4 },
    { hip: [0, 6], t: -90, ft: [[26, 3], [26, 3]], ar: [[-80, -80], [60, 60]], s: 1.2, w: 0.8 },
  ] },
  foamroll: { label: "폼롤러 흉추 신전", env: { roll: [-15, 4.5] }, kp: [0, 1], k: [
    { hip: [0, 6], t: -78, cv: -2, ft: [[28, 3], [28, 3]], ar: [[-40, -150], [-40, -150]], w: 0.5 },
    { hip: [0, 6], t: -90, cv: -7, ft: [[28, 3], [28, 3]], ar: [[-60, -160], [-60, -160]], s: 1.2, w: 0.8 },
  ] },
  kneewall: { label: "무릎 벽 대기", env: { wall: [26, 70] }, kps: [[1, 0.3], [0, -1]], k: [
    { hip: [-10, 28], t: 0, ft: [[12, 3], [-32, 4]], to: [90, -90], ar: [[150, 110], [150, 110]], w: 0.4 },
    { hip: [0, 27], t: 8, ft: [[12, 3], [-32, 4]], to: [90, -90], ar: [[140, 110], [140, 110]], s: 0.9, w: 0.6 },
  ] },
};
/* 운동 이름 → 동작 (위에서부터 처음 맞는 것, 손목·손가락·목·발목처럼 작게 움직이는 건 글만) */
const MO_MAP = [
  // 측정 · 점프
  [/^CMJ|^버티컬|^맥스 버티컬|^포지션별 점프|^스쿼트 점프|^덤벨 점프 스쿼트/, "cmj"],
  [/^어프로치 점프|^공격 어프로치/, "approach"],
  [/^슬라이드 스텝/, "blockstep"],
  [/블록 점프|블록 스텝/, "blockjump"],
  [/블로킹 풋워크/, "blockstep"],
  [/^점프 토스/, "jumpset"],
  [/^세터 풋워크/, "setfoot"],
  [/^토스·디그/, null],
  [/^벽 오버 토스/, "walltoss"],
  [/^리시브 풋워크/, "recv"],
  [/^셔플 → 앞 다이빙/, "divprep"],
  [/사이드 셔플|^5-10-5/, "shuffle"],
  [/^밴드 사이드 스텝/, "bandwalk"],
  [/^서서 벽에 때리기|스파이크/, "swing"],
  [/^조깅|^가볍게 조깅|^신호 반응 스타트/, "run"],
  [/^덤벨 들고 걷기|^파머/, "carry"],
  [/^가볍게 걷기/, "walk"],
  // 플라이오메트릭
  [/^스쿼트 착지 자세/, "bwsquat"],
  [/^포고/, "pogo"],
  [/스플릿 스쿼트 점프/, "splitjump"],
  [/^리바운드 박스 점프|^드롭 점프/, "drop"],
  [/^좌우 허들/, "lathurdle"],
  [/허들 점프/, "hurdle"],
  [/^연속 제자리멀리뛰기|제자리멀리뛰기/, "broad"],
  [/옆으로 한 발 바운드|^연속 옆 바운드/, "latbound"],
  [/^라인 좌우 홉/, "linehop"],
  [/^스냅다운/, "snap"],
  [/한 발 홉|^양발 → 한 발|^한 발 착지 고정|^한 발 서기 → 한 발 홉|^한 발 앞으로 홉/, "slhop"],
  // 하체
  [/^컨트라스트|^백스쿼트/, "squat"],
  [/고블릿 스쿼트/, "goblet"],
  [/^데드리프트/, "deadlift"],
  [/한 발 루마니안/, "slrdl"],
  [/루마니안|^RDL/, "rdl"],
  [/불가리안 스플릿 스쿼트/, "bulgarian"],
  [/^스플릿 스쿼트/, "split"],
  [/^회전 런지|^런지/, "lunge"],
  [/^옆 런지/, "latlunge"],
  [/스텝업/, "stepup"],
  [/^스텝다운/, "stepdown"],
  [/^한 발 스쿼트/, "stepdown"],
  [/한 발 카프레이즈/, "calf1"],
  [/카프레이즈/, "calf"],
  [/^노르딕/, "nordic"],
  [/^롱 레버/, "bridgelong"],
  [/^한 발 힙 브리지|한 발 브리지/, "bridge1"],
  [/^바벨 힙 쓰러스트/, "hipthrust"],
  [/브리지/, "bridge"],
  [/^레그 익스텐션 등척성/, "legiso"],
  [/^레그 익스텐션/, "legext"],
  [/^햄스트링 컬/, "hamcurl"],
  [/^수비 자세 월싯/, "defsit"],
  [/^벽 기대 앉기/, "wallsit"],
  [/^스페인 스쿼트/, "spanish"],
  [/^옆으로 누워 다리 들기/, "abduct"],
  [/^내전근/, "adduct"],
  [/코펜하겐/, "copen"],
  [/사이드 플랭크/, "sideplank"],
  [/^Y 밸런스/, "ybal"],
  [/^한 발 서서 공 받기/, "ballcatch"],
  [/^한 발 균형|^한 발 서기/, "slbal"],
  // 상체
  [/^턱걸이/, "pullup"],
  [/^인버티드 로우/, "invrow"],
  [/^덤벨 벤치프레스/, "dbbench"],
  [/^한 팔 덤벨 로우/, "dbrow"],
  [/랜드마인 프레스/, "lmpress"],
  [/^파이크 푸시업/, "pikepush"],
  [/^견갑 푸시업/, "scappush"],
  [/^플랭크 → 푸시업/, "plankpush"],
  [/^박수 푸시업/, "clappush"],
  [/^무릎 대고/, "kneepush"],
  [/^푸시업/, "pushup"],
  [/^밴드 로우/, "bandrow"],
  [/90\/90/, "er90"],
  [/^엎드려 Y·T·W/, "ytw"],
  [/^어깨 밴드/, "pullapart"],
  [/^옆으로 누워 덤벨 외회전|^덤벨 외회전/, "erside"],
  [/^벽 밀기 외회전/, "eriso"],
  [/외회전/, "er"],
  [/Y·T·W/, "ytw"],
  [/^메디신볼 슬램/, "slam"],
  [/^메디신볼 가슴 패스/, "chestpass"],
  [/^메디신볼 회전/, "scoop"],
  // 코어 · 핸드스탠드
  [/^휠배로/, "wheel"],
  [/파이크 핸드스탠드 홀드/, "pikehold"],
  [/백 투 월|힐 풀/, "backwall"],
  [/핸드스탠드 워크/, "hswalk"],
  [/핸드스탠드/, "kickup"],
  [/^코어: 데드버그|^데드버그/, "deadbug"],
  [/^할로우/, "hollow"],
  [/^버드독/, "birddog"],
  [/^네발 자세/, "quadshift"],
  [/^맥길 컬업/, "curlup"],
  [/^풀 플랭크|^플랭크/, "plank"],
  // 스트레칭 · 가동성
  [/^벽 종아리 스트레칭/, "calfstretch"],
  [/^크로스바디/, "crossbody"],
  [/엉덩이 굴곡근/, "hipflex"],
  [/^다리 스윙/, "legswing"],
  [/^가동성 스트레칭/, "wgs"],
  [/^오픈북/, "openbook"],
  [/^폼롤러/, "foamroll"],
  [/^무릎 벽 대기/, "kneewall"],
  [/^고관절 스윙/, "legswing"],
  [/손목 굽히기·펴기|^덤벨 손목 펴기/, "wristcurl"],
  [/^엄지·새끼 방향/, "radial"],
  [/^덤벨 돌리기/, "supin"],
  [/^리스트 롤러/, "roller"],
  [/핸드 그리퍼|테라퍼티/, "grip"],
  [/^손가락 힘줄/, "glide"],
  [/^발목 알파벳/, "ankle"],
  [/^밴드 바깥쪽 밀기/, "evert"],
  [/^족저근막/, "plantar"],
  [/^손목 원 그리기/, "wristcircle"],
  [/^견갑 모으고/, "scapset"],
  [/^플레이트 핀치|^원판 꼬집어/, "pinch"],
  [/^목 등척성/, "neckiso"],
  [/^스탠딩 리치/, "reach"],
  [/^수비 셔플 인터벌/, "shuffle"],
  [/^코트 셔틀 인터벌|^다음 경기 10분 전/, "run"],
  [/^밴드 풀어파트/, "pullapart"],
  [/^하이로우 풀/, "highlow"],
  [/^풀캔 레이즈/, "fullcan"],
  [/^히팅 풀백/, "pullback"],
  [/^히팅 액셀러레이터/, "accel"],
  [/^스케이터 바운드/, "latbound"],
  [/^사이드 스텝$/, "shuffle"],
  [/^견갑 · 몸통/, "catcow"],
  [/^민첩성/, "run"],
  [/^유연성/, "wgs"],
  [/^슈퍼맨/, "superman"],
  [/^힙 리프트/, "bridge"],
];
// 여러 운동을 묶은 줄(견갑 · 몸통 (V자 가슴 열기 · 캣앤도그 · 밴드 Y·T))은 운동마다 움짤 — 하는 법의 'V자 가슴 열기: …' 머리말, 없으면 이름의 ' · '로 나눔
const MO_PART = [
  [/^V자 가슴 열기/, "reach"], [/^캣앤도그/, "catcow"], [/^밴드 Y·T$/, "pullapart"], [/^엎드려 Y·T/, "ytw"], [/^고관절$/, "hipflex"], [/^흉추$/, "openbook"],
  [/^옆 던지기/, "scoop"], [/^스쿼트/, "bwsquat"], [/^짧은 대시|^반응 대시|^래더/, "run"], [/^동적 스트레칭|^엉덩이 돌리기/, "legswing"],
];
function moParts(name, steps) {
  const st = steps || [], heads = st.map(t => (String(t).match(/^([^:]{1,14}):\s/) || [])[1]).filter(Boolean);
  const inName = heads.filter(h => String(name || "").includes(h)), hs = inName.length >= 2 ? inName : heads;
  const names = heads.length >= 2 && heads.length === st.length ? hs
    : String(name || "").replace(/^[^:·]{1,8}:\s*/, "").replace(/\s*\([^)]*\)\s*$/, "").split(" · ").map(x => x.trim()).filter(Boolean);
  if (names.length < 2) return null;
  const out = [];
  for (const n of names) { const h = MO_PART.find(([re]) => re.test(n)), k = h && MO_LIB[h[1]] ? h[1] : moKey(n); if (k && !out.some(x => x.k === k)) out.push({ n, k }); }
  return out.length >= 2 ? out : null;
}
// 묶인 줄: 운동 이름 칩을 누르면 그 움짤로 바뀜
function moPartsFig(parts) {
  return `<div class="mo-parts" role="tablist">${parts.map((x, i) => `<button type="button" class="chip${i ? "" : " on"}" role="tab" aria-selected="${!i}" data-act="mopart" data-k="${x.k}">${i + 1} ${esc(x.n)}</button>`).join("")}</div><div class="mo-box">${moSvg(parts[0].k)}</div>`;
}
function moFig(name) { const k = moKey(name); return k ? `<div class="mo-box">${moSvg(k)}</div>` : ""; }
function moKey(name) { const n = String(name || ""); const h = MO_MAP.find(([re]) => re.test(n)); return h && h[1] && MO_LIB[h[1]] ? h[1] : null; }
if (typeof module !== "undefined") module.exports = { MO_LIB, MO_MAP, moKey, moFig, moParts, moSvg, moFrames, moJoints };
