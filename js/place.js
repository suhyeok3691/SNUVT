/* ---------- 서브캐치 · 수비 배치 (이석훈 Colab 노트북 두 개의 계산을 그대로 옮김) ----------
   상대 서브 · 공격이 떨어진 자리(scout_events x · y)로 우리 자리를 찾음. 전력분석 경기 "분석" 탭 · 상대 분석 리포트(3 · 4)에서 같이 씀.
   계산은 기기 안에서만(저장 X). 이 파일 전역 이름은 pz… · PZ_…
   좌표(m): 서브캐치 = 네트가 위, 왼쪽 위 (0,0) / 수비 = 네트가 아래(y 9), 왼쪽 위 (0,0) — 화면엔 둘 다 우리 쪽에서 본 모양(네트 위)으로 그림 */
const pzBits = n => { n -= (n >>> 1) & 0x55555555; n = (n & 0x33333333) + ((n >>> 2) & 0x33333333); return Math.imul((n + (n >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24; };

/* ---- 1. 서브캐치 (cm 정수로 계산) ---- */
// 등급별 닿는 거리 [좌우 한쪽, 앞, 뒤] (m, 중간값). 리베로는 사방으로 더 닿음
const PZ_REACH = { s1: [1.625, 1.5, 1.75], s2: [1.325, 1.2, 1.35], s3: [1, .8, .8], ace: [.6, .5, .375] };
const PZ_LIB = { s1: .2, s2: .2, s3: .5, ace: .5 };
const PZ_ROWS = [[["OP", "M2", "O1"], ["O2", "L", "S"]], [["O2", "OP", "M2"], ["L", "S", "O1"]], [["M1", "O2", "OP"], ["S", "O1", "L"]], [["S", "M1", "O2"], ["O1", "L", "OP"]], [["O1", "S", "M1"], ["L", "OP", "O2"]], [["M2", "O1", "S"], ["OP", "O2", "L"]]];
const PZ_BASE = [
  { OP: [94, 150], M2: [328, 162], O1: [694, 582], O2: [169, 642], L: [450, 690], S: [806, 690] },
  { O2: [141, 600], OP: [478, 126], M2: [510, 294], L: [431, 690], S: [478, 462], O1: [731, 642] },
  { M1: [94, 150], O2: [206, 582], OP: [797, 150], S: [159, 402], O1: [459, 690], L: [741, 642] },
  { S: [94, 138], M1: [347, 150], O2: [722, 582], O1: [169, 642], L: [450, 690], OP: [816, 702] },
  { O1: [159, 582], S: [431, 138], M1: [788, 150], L: [441, 690], OP: [450, 834], O2: [731, 642] },
  { M2: [94, 150], O1: [197, 582], S: [609, 138], OP: [94, 798], O2: [459, 690], L: [741, 642] },
];
const PZ_MBJOIN = [true, false, true, true, false, true]; // 미들이 짧은 서브를 끊는 자리 (세터 6번 · 3번 자리일 땐 안 함)
const PZ_MORE = { 0: ["O1", "S"], 2: ["S", "O2"] }; // 세터가 O1 오른쪽 / O2 왼쪽
const PZ_M = 5, PZ_BODY = 100, PZ_SHIFT = 125, PZ_STAG = 220, PZ_G0 = 260, PZ_G1 = 280, PZ_MBY = 295, PZ_MBF = .5;
const pzOrdered = (r, P) => {
  const [F, B] = PZ_ROWS[r], lt = (a, b, k) => !P[a] || !P[b] || P[a][k] + PZ_M <= P[b][k];
  for (const w of [F, B]) if (!lt(w[0], w[1], 0) || !lt(w[0], w[2], 0) || !lt(w[1], w[2], 0)) return false;
  for (let i = 0; i < 3; i++) if (!lt(F[i], B[i], 1)) return false;
  return !PZ_MORE[r] || lt(PZ_MORE[r][0], PZ_MORE[r][1], 0);
};
const pzD2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
// balls: [{x, y, g}] m · g = ace/s3/s2/s1. r = 0~5 (세터 1 · 6 · 5 · 4 · 3 · 2번 자리)
function pzServe(balls, r) {
  const B0 = PZ_BASE[r], rec = ["O1", "O2", "L"], N = balls.length, W = Math.max(1, Math.ceil(N / 32)), mbk = B0.M1 ? "M1" : "M2", join = PZ_MBJOIN[r];
  const line = rec.slice().sort((a, b) => B0[a][0] - B0[b][0]), foh = PZ_ROWS[r][0].find(p => p === "O1" || p === "O2");
  const fixed = Object.fromEntries(Object.entries(B0).filter(([k]) => !rec.includes(k) && k !== mbk));
  // 미들이 설 자리 (네트 앞 왼쪽 · 가운데)
  const home = [Math.min(595, Math.max(55, B0[mbk][0])), Math.min(PZ_MBY, Math.max(5, B0[mbk][1]))], pref = B0[foh][0] > 450 ? 2 : 1, zone = p => 1 + Math.floor(p[0] / 300);
  const spots = (join ? Array.from({ length: 109 }, (_, i) => [55 + i * 5, PZ_MBY]) : [home])
    .filter(q => pzOrdered(r, { ...fixed, [mbk]: q }) && Object.values(fixed).every(v => pzD2(q, v) >= PZ_BODY ** 2))
    .sort((a, b) => (zone(a) !== pref) - (zone(b) !== pref) || pzD2(a, home) - pzD2(b, home) || a[0] - b[0]);
  const ms = new Int32Array(spots.length * W);
  if (join) spots.forEach((q, k) => balls.forEach((b, j) => { const R = PZ_REACH[b.g], dy = b.y - PZ_MBY / 100, dx = b.x - q[0] / 100; if ((dx / R[0]) ** 2 + (dy / (dy < 0 ? PZ_MBF : R[2])) ** 2 <= 1 + 1e-9) ms[k * W + (j >> 5)] |= 1 << (j & 31); }));
  if (!join) fixed[mbk] = home;
  // 리시버 후보: 기본 자리에서 5cm씩 1.25m까지
  const C = line.map(p => {
    const [bx, by] = B0[p], n = PZ_SHIFT / 5, at = new Int32Array((2 * n + 1) ** 2).fill(-1), pt = [], co = [], ix = [];
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const q = [bx + i * 5, by + j * 5]; if (q[0] < 55 || q[0] > 845 || q[1] < 350 || q[1] > 845) continue;
      if (Object.values(fixed).some(v => pzD2(q, v) < PZ_BODY ** 2) || !pzOrdered(r, { ...fixed, [p]: q })) continue;
      at[(i + n) * (2 * n + 1) + j + n] = pt.length; pt.push(q); co.push((i * 5) ** 2 + (j * 5) ** 2); ix.push([i + n, j + n]);
    }
    const mk = new Int32Array(pt.length * W);
    balls.forEach((b, j) => { const e = p === "L" ? PZ_LIB[b.g] : 0, [s, f, k] = PZ_REACH[b.g].map(v => Math.round((v + e) * 1e6) / 1e6), w = j >> 5, bit = 1 << (j & 31);
      for (let i = 0; i < pt.length; i++) { const dx = b.x - pt[i][0] / 100, dy = b.y - pt[i][1] / 100; if ((dx / s) ** 2 + (dy / (dy < 0 ? f : k)) ** 2 <= 1 + 1e-9) mk[i * W + w] |= bit; } });
    return { p, pt, co, ix, at, mk };
  });
  const S = 2 * (PZ_SHIFT / 5) + 1;
  // 양 끝 리시버의 선택지: 전위 OH 쪽은 미들 자리까지 함께(순서가 맞는 자리만). 자리마다 [마스크, 미들 번호] 여러 개
  const sideOf = c => {
    const st = new Int32Array(c.pt.length + 1), ks = [], mk = [], un = new Int32Array(c.pt.length * W), byX = new Map(), F = PZ_ROWS[r][0], left = F.indexOf(mbk) < F.indexOf(c.p), key = (a, o) => { let s = ""; for (let w = 0; w < W; w++) s += a[o + w] + ","; return s; };
    for (let i = 0; i < c.pt.length; i++) {
      const x = c.pt[i][0]; let list = [-1];
      if (c.p === foh) { list = byX.get(x); if (!list) { const seen = new Set(); list = []; spots.forEach((q, k) => { if (left ? q[0] + PZ_M > x : x + PZ_M > q[0]) return; const h = key(ms, k * W); if (!seen.has(h)) { seen.add(h); list.push(k); } }); byX.set(x, list); } }
      const seen = new Set();
      for (const k of list) { const o = mk.length; for (let w = 0; w < W; w++) { const v = c.mk[i * W + w] | (k < 0 ? 0 : ms[k * W + w]); mk.push(v); un[i * W + w] |= v; }
        if (list.length > 1) { const h = key(mk, o); if (seen.has(h)) { mk.length = o; continue; } seen.add(h); } ks.push(Math.max(0, k)); }
      st[i + 1] = ks.length;
    }
    return { st, ks: Int32Array.from(ks), mk: Int32Array.from(mk), un };
  };
  const [A, M, Z] = C, SA = sideOf(A), SZ = sideOf(Z);
  // 이웃 두 명 간격 2.6~2.8m가 되는 칸 차이 (왼쪽 L, 오른쪽 R 후보)
  const offs = (L, R) => { const dx0 = B0[R.p][0] - B0[L.p][0], dy0 = B0[R.p][1] - B0[L.p][1], out = [], [F, K] = PZ_ROWS[r], v = F.findIndex((a, i) => a === L.p && K[i] === R.p) >= 0 ? 1 : F.findIndex((a, i) => a === R.p && K[i] === L.p) >= 0 ? -1 : 0;
    for (let i = -2 * S; i <= 2 * S; i++) for (let j = -2 * S; j <= 2 * S; j++) { const dx = dx0 + i * 5, dy = dy0 + j * 5, d = dx * dx + dy * dy;
      if (dx >= PZ_M && Math.abs(dy) <= PZ_STAG && d >= PZ_G0 ** 2 && d <= PZ_G1 ** 2 && (!v || v * dy >= PZ_M)) out.push([i, j]); }
    return out; };
  const OL = offs(A, M), OR = offs(M, Z), nb = (c, os, g, sg, out) => { let n = 0; for (const [i, j] of os) { const x = g[0] + sg * i, y = g[1] + sg * j; if (x < 0 || y < 0 || x >= S || y >= S) continue; const k = c.at[x * S + y]; if (k >= 0) out[n++] = k; } return n; };
  const la = new Int32Array(OL.length), lc = new Int32Array(OR.length), ua = new Int32Array(W), uc = new Int32Array(W), sh = new Int32Array(W), shb = [], ov = new Int32Array(W);
  let win = null; const less = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };
  // 같이 받는 공이 같으면 더 많이 받고 덜 움직이는 후보만
  const best = (idx, n, sd, cost, j, need) => {
    const m = new Map();
    for (let q = 0; q < n; q++) { const i = idx[q]; for (let o = sd.st[i]; o < sd.st[i + 1]; o++) {
      let ex = 0, any = 0, key = 0; for (let w = 0; w < W; w++) { const e = sd.mk[o * W + w] & ~M.mk[j * W + w]; ex += pzBits(e); any |= ov[w] = e & sh[w]; }
      if (ex < need) continue;
      if (any) { if (shb.length < 31) for (let q = 0; q < shb.length; q++) key |= (ov[shb[q][0]] >>> shb[q][1] & 1) << q; else key = ov.join(); }
      const g = m.get(key), k = sd.ks[o]; if (!g || ex > g.ex || ex === g.ex && (cost[i] < g.c || cost[i] === g.c && (k < g.k || k === g.k && i < g.i))) m.set(key, { ex, c: cost[i], k, i, o }); } }
    return [...m.values()];
  };
  // 가운데 자리마다 닿을 수 있는 공의 최대치를 먼저 셈 → 많은 자리부터 보면 빨리 끝남 (결과는 순서와 무관)
  const fill = j => { const na = nb(A, OL, M.ix[j], -1, la), nc = na ? nb(Z, OR, M.ix[j], 1, lc) : 0; if (!na || !nc) return null;
    ua.fill(0); uc.fill(0); for (let q = 0; q < na; q++) for (let w = 0; w < W; w++) ua[w] |= SA.un[la[q] * W + w]; for (let q = 0; q < nc; q++) for (let w = 0; w < W; w++) uc[w] |= SZ.un[lc[q] * W + w];
    let up = 0; for (let w = 0; w < W; w++) { up += pzBits(ua[w] | uc[w] | M.mk[j * W + w]); sh[w] = ua[w] & uc[w] & ~M.mk[j * W + w]; }
    return [na, nc, up]; };
  const js = M.pt.map((_, j) => [j, (fill(j) || [0, 0, -1])[2]]).filter(x => x[1] >= 0).sort((a, b) => b[1] - a[1] || M.co[a[0]] - M.co[b[0]]);
  for (const [j, up] of js) {
    if (win && up < -win[0]) break;
    if (win && up === -win[0] && M.co[j] > win[1]) continue;
    const [na, nc] = fill(j);
    if (win && up === -win[0]) { let ca = Infinity, cz = Infinity; for (let q = 0; q < na; q++) if (A.co[la[q]] < ca) ca = A.co[la[q]]; for (let q = 0; q < nc; q++) if (Z.co[lc[q]] < cz) cz = Z.co[lc[q]]; if (M.co[j] + ca + cz > win[1]) continue; }
    shb.length = 0; for (let w = 0; w < W; w++) for (let k = 0; k < 32; k++) if (sh[w] >>> k & 1) shb.push([w, k]);
    // 한쪽이 최대로 받아도 지금까지의 최고에 못 미치는 후보는 뺌
    const most = (idx, n, sd) => { let m = 0; for (let q = 0; q < n; q++) for (let o = sd.st[idx[q]]; o < sd.st[idx[q] + 1]; o++) { let c = 0; for (let w = 0; w < W; w++) c += pzBits(sd.mk[o * W + w] & ~M.mk[j * W + w]); if (c > m) m = c; } return m; };
    let own = 0; for (let w = 0; w < W; w++) own += pzBits(M.mk[j * W + w]);
    const goal = win ? -win[0] - own : 0, mz = most(lc, nc, SZ), xs = best(la, na, SA, A.co, j, goal - mz), zs = xs.length ? best(lc, nc, SZ, Z.co, j, goal - Math.max(...xs.map(a => a.ex))) : [];
    for (const a of xs) for (const z of zs) {
      let n = 0; for (let w = 0; w < W; w++) n += pzBits(SA.mk[a.o * W + w] | M.mk[j * W + w] | SZ.mk[z.o * W + w]);
      const t = [-n, a.c + M.co[j] + z.c, Math.max(a.c, M.co[j], z.c), a.k + z.k, a.i, j, z.i]; if (!win || less(t, win)) win = t;
    }
  }
  if (!win) return null;
  const spot = spots[win[3]], pos = { ...B0, [A.p]: A.pt[win[4]], [M.p]: M.pt[win[5]], [Z.p]: Z.pt[win[6]], [mbk]: spot }, k = win[3];
  const hit = balls.map((_, j) => { const w = j >> 5, b = 1 << (j & 31); return !!((A.mk[win[4] * W + w] | M.mk[win[5] * W + w] | Z.mk[win[6] * W + w] | ms[k * W + w]) & b); });
  return { pos: Object.fromEntries(Object.entries(pos).map(([p, q]) => [p, [q[0] / 100, q[1] / 100]])), rec: [...rec, ...(join ? [mbk] : [])], hit, n: -win[0], total: N };
}

/* ---- 2. 수비 ---- */
const PZ_BALL = .21, PZ_HAND = { 1: .7, 2: 1.5 }, PZ_POW = [.875, 1, .45], PZ_TIP = [1.75, 2.25, 1.25], PZ_E = 1e-9;
const PZ_HIT = { OH: [.28, 9], OP: [8.71, 9], MB: [9 - (626 - 121) * 9 / 877, 9 - (93 - 129) * 9 / 877] }, PZ_JUMP = { OH: .38, OP: .6, MB: (149.5 - 129) * 9 / 877 };
const pzCells = l => l.flatMap(v => typeof v === "number" ? [1, 2, 3, 4].map(i => v + "-" + i) : [v]);
const PZ_FLOOR = {
  OH: { RB: [.57, 3.52, [1, "4-1", "4-2"]], OH2: [4.38, 1.07, [1, 2, 3]], L: [7.09, 3.43, [3, "6-1", "6-2", "5-2"]], OH1: [7.79, 6.3, ["5-4", "6-3", "6-4", "9-1", "9-2"]], MB: [4.5, 7.5, ["8-1", "8-2"]] },
  OP: { RB: [1.29, 3.3, [1, "4-1", "4-2"]], OH2: [4.6, 1.34, [1, 2, 3]], L: [8.67, 3.26, [3, 6]], OP: [1.19, 6.58, ["4-3", "4-4", "5-3", "7-1", "7-2"]], MB: [4.5, 7.5, ["8-1", "8-2"]] },
  MB: { RB: [2.77, 5.19, ["4-2", "4-4", "5-1"]], OH2: [4.72, 2.84, ["1-4", "2-3", "2-4", "3-3"]], L: [6.78, 5.15, ["6-1", "6-3", "5-2"]], OH1: [7.75, 6.75, [9]], OP: [1.25, 6.75, [7]] },
};
// 블로킹: 바깥 손과 사이드라인 틈 = 스트레이트 비율로 공 3개 · 2개 · 0개
function pzBlock(balls, atk, n) {
  const ball = PZ_HIT[atk], y = 9 - PZ_JUMP[atk], w = PZ_HAND[n]; if (atk === "MB") { const c = Math.min(6, Math.max(3, ball[0])); return { ball, y, w, side: 0, gap: 0, lo: c - w / 2, hi: c + w / 2, reach: 4, who: [["MB", c]] }; }
  const k = balls.filter(b => (atk === "OH" ? b.x : 9 - b.x) <= 3 + PZ_E).length, N = balls.length, gap = !N ? 2 * PZ_BALL : k <= .05 * N + 1e-12 ? 3 * PZ_BALL : n === 2 && k + 1e-12 >= .4 * N ? 0 : 2 * PZ_BALL;
  const side = atk === "OH" ? 1 : -1, lo = side === 1 ? gap : 9 - gap - w, cx = Array.from({ length: n }, (_, i) => lo + (i + .5) * w / n); if (side === -1) cx.reverse();
  return { ball, y, w, side, gap, lo, hi: lo + w, reach: 5, who: [atk === "OH" ? "OP" : "OH1", "MB"].slice(0, n).map((p, i) => [p, cx[i]]) };
}
function pzShadow(x, y, b) {
  const dy = y - b.ball[1]; if (Math.abs(dy) <= PZ_E) return false;
  const t = (b.y - b.ball[1]) / dy; if (!(t >= 0 && t <= 1 + PZ_E)) return false;
  const q0 = b.ball[0] + t * (x - b.ball[0]); let q = q0;
  if (!b.side) { if (q0 < b.lo - PZ_E || q0 > b.hi + PZ_E) return false; }
  else { const f = v => b.side < 0 ? 9 - v : v, u = f(x), raw = f(q0); if (u < b.gap - PZ_E || raw > b.gap + b.w + PZ_E) return false; q = f(Math.max(b.gap, Math.min(u, raw))); }
  return x >= 0 && x <= 9 && y >= 0 && y <= 9 && Math.hypot(x - q, y - b.y) <= b.reach + PZ_E;
}
// 블로킹에 가려지는 넓이 (그림용 꼭짓점)
function pzShadowPts(b) {
  const f = v => b.side < 0 ? 9 - v : v, out = [], ua = f(b.ball[0]), lo = b.side ? b.gap : b.lo, us = [];
  for (let i = 0; i <= 24; i++) us.push(lo + b.w * i / 24);
  const tip = (u, dx) => { const dy = b.y - b.ball[1], l = Math.hypot(dx, dy); return [f(u) + (b.side < 0 ? -1 : 1) * b.reach * dx / l, b.y + b.reach * dy / l]; };
  if (!b.side) for (const u of us) { const dx = u - b.ball[0], l = Math.hypot(dx, b.y - b.ball[1]); out.push([u + b.reach * dx / l, b.y + b.reach * (b.y - b.ball[1]) / l]); }
  else { if (ua < b.gap) for (let i = 0; i < 8; i++) out.push(tip(b.gap, (b.gap - ua) * i / 8)); for (const u of us) out.push(tip(u, Math.max(0, u - ua))); }
  return [[f(us[0]), b.y], ...out, [f(us[us.length - 1]), b.y]];
}
// balls: [{x, y, tip}] m(네트 아래) · atk OH/OP/MB · n 블로킹 수 (속공은 1)
function pzDefense(balls, atk, n) {
  const b = pzBlock(balls, atk, n), N = balls.length, W = Math.max(1, Math.ceil(N / 32)), roles = Object.keys(PZ_FLOOR[atk]).filter(r => r !== "MB" || n === 1), R = roles.length;
  const shut = balls.map(v => pzShadow(v.x, v.y, b)), tipM = new Int32Array(W); balls.forEach((v, j) => { if (v.tip && !shut[j]) tipM[j >> 5] |= 1 << (j & 31); });
  const reach = (p, v) => { let dx = 0, dy = 1; if (!v.tip) { dx = b.ball[0] - p[0]; dy = b.ball[1] - p[1]; const l = Math.hypot(dx, dy); if (l > 0) { dx /= l; dy /= l; } else { dx = 0; dy = 1; } }
    const ox = v.x - p[0], oy = v.y - p[1], fw = ox * dx + oy * dy, la = -ox * dy + oy * dx, K = v.tip ? PZ_TIP : PZ_POW; return (la / K[0]) ** 2 + (fw / (fw >= 0 ? K[1] : K[2])) ** 2 <= 1 + PZ_E; };
  const G = roles.map(role => {
    const [hx, hy, cl] = PZ_FLOOR[atk][role], ok = new Set(pzCells(cl)), pt = [];
    for (let i = 0; i < 18; i++) for (let j = 0; j < 18; j++) { const x = .25 + j * .5, y = .25 + i * .5, cx = Math.floor(x / 1.5), cy = Math.floor(y / 1.5); if (ok.has((cy >> 1) * 3 + (cx >> 1) + 1 + "-" + ((cy & 1) * 2 + (cx & 1) + 1)) && !(atk === "MB" && y >= b.y - PZ_E)) pt.push([x, y]); }
    const mk = new Int32Array(pt.length * W); pt.forEach((p, i) => balls.forEach((v, j) => { if (!shut[j] && reach(p, v)) mk[i * W + (j >> 5)] |= 1 << (j & 31); }));
    return { pt, mk, move: pt.map(p => Math.hypot(p[0] - hx, p[1] - hy)), shade: pt.map(p => +pzShadow(p[0], p[1], b)) };
  });
  const mbi = roles.indexOf("MB"), D = {}, Q = {};
  for (let i = 0; i < R; i++) for (let j = i + 1; j < R; j++) { const m = G[j].pt.length, d = new Float64Array(G[i].pt.length * m), q = new Float64Array(d.length);
    G[i].pt.forEach((u, x) => G[j].pt.forEach((v, y) => { const o = x * m + y; let ok = Math.hypot(v[0] - u[0], v[1] - u[1]) + PZ_E;
      if (i === mbi && u[1] - v[1] <= PZ_E || j === mbi && v[1] - u[1] <= PZ_E) ok = -1;
      if (i === 0 && j === 1 && !(u[0] < v[0] && u[1] >= v[1]) || i === 1 && j === 2 && !(u[0] < v[0] && u[1] <= v[1])) ok = -1;
      const ax = u[0] - b.ball[0], ay = u[1] - b.ball[1], bx = v[0] - b.ball[0], by = v[1] - b.ball[1];
      d[o] = ok; q[o] = Math.atan2(Math.abs(ax * by - ay * bx), Math.abs(ax * bx + ay * by)) * 180 / Math.PI; }));
    D[i * 9 + j] = d; Q[i * 9 + j] = q; }
  const len = G.map(g => g.pt.length), bonus = (a, s) => .6 * a / 40.5 + .3 * Math.min(s / 15, 1);
  let win = null;
  for (const gap of [3, 2.75, 2.5]) { // 닿는 공 수가 같으면 더 넓은 간격
    const T = [], F = [], u = new Int32Array(W);
    for (let a = 0; a < len[0]; a++) for (let o = 0; o < len[1]; o++) { if (D[1][a * len[1] + o] < gap) continue;
      for (let l = 0; l < len[2]; l++) { if (D[11][o * len[2] + l] < gap || D[2][a * len[2] + l] < gap) continue;
        const A = G[0].pt[a], O = G[1].pt[o], L = G[2].pt[l], area = Math.abs((A[0] - O[0]) * (L[1] - O[1]) - (A[1] - O[1]) * (L[0] - O[0])) / 2, s = Math.min(90, Q[1][a * len[1] + o], Q[2][a * len[2] + l], Q[11][o * len[2] + l]);
        let h = 0; for (let w = 0; w < W; w++) h += pzBits(G[0].mk[a * W + w] | G[1].mk[o * W + w] | G[2].mk[l * W + w]);
        T.push({ i: [a, o, l], area, s, h, up: h + bonus(area, s) }); } }
    if (R === 4) for (let a = 0; a < len[3]; a++) { let h = 0; for (let w = 0; w < W; w++) h += pzBits(G[3].mk[a * W + w]); F.push({ i: [a], s: 90, h, o: a }); }
    else for (let a = 0; a < len[3]; a++) for (let c = 0; c < len[4]; c++) { if (D[31][a * len[4] + c] < gap) continue; let h = 0; for (let w = 0; w < W; w++) h += pzBits(G[3].mk[a * W + w] | G[4].mk[c * W + w]); F.push({ i: [a, c], s: Math.min(90, Q[31][a * len[4] + c]), h, o: F.length }); }
    if (!T.length || !F.length) continue;
    T.sort((a, c) => c.up - a.up); F.sort((a, c) => c.h - a.h || a.o - c.o);
    let top = null, floor = win ? win.n + 1 : -1;
    for (const t of T) {
      if (t.up + F[0].h < floor - 1e-10) break;
      const [a, o, l] = t.i; let y0 = Math.min(G[0].pt[a][1], G[1].pt[o][1], G[2].pt[l][1]), y1 = Math.max(G[0].pt[a][1], G[1].pt[o][1], G[2].pt[l][1]);
      for (const f of F) {
        if (t.up + f.h < floor - 1e-10) break;
        let ok = true, s = Math.min(t.s, f.s), lo = y0, hi = y1;
        for (let j = 0; j < f.i.length && ok; j++) { const x = f.i[j], y = G[3 + j].pt[x][1]; if (y < lo) lo = y; if (y > hi) hi = y; for (let i = 0; i < 3; i++) { const k = t.i[i] * len[3 + j] + x, c = i * 9 + 3 + j; if (D[c][k] < gap) { ok = false; break; } if (Q[c][k] < s) s = Q[c][k]; } }
        if (!ok || atk !== "MB" && hi - lo + PZ_E < 4.5) continue;
        const ids = [...t.i, ...f.i]; let h = 0, tp = 0; for (let w = 0; w < W; w++) { let v = 0; for (let i = 0; i < R; i++) v |= G[i].mk[ids[i] * W + w]; h += pzBits(v); tp += pzBits(v & tipM[w]); }
        const sc = h + bonus(t.area, s); if (sc < floor) continue;
        let sd = 0, mv = 0; for (let i = 0; i < R; i++) { sd += G[i].shade[ids[i]]; mv += G[i].move[ids[i]]; }
        const c = [sc, tp, -sd, -mv]; let up = !top; if (top) for (let i = 0; i < 4; i++) if (c[i] !== top.c[i]) { up = c[i] > top.c[i]; break; } else if (i === 3) up = t === top.t && f.o < top.o;
        if (up) { top = { c, ids, n: h, t, o: f.o }; floor = Math.max(floor, sc); }
      }
    }
    if (top && (!win || top.n > win.n)) win = top;
  }
  if (!win) return null;
  const pos = Object.fromEntries(roles.map((r, i) => [r, G[i].pt[win.ids[i]]]));
  const hit = balls.map((_, j) => win.ids.some((x, i) => G[i].mk[x * W + (j >> 5)] & (1 << (j & 31))));
  return { pos, block: b, shut, hit, n: win.n, shutN: shut.filter(Boolean).length, total: N };
}

/* ---- 3. 계산은 뒤에서(Worker, 이 파일을 그대로 씀) — 화면이 안 멈춤. 안 되면 화면 쪽에서 ---- */
const pzRun = (fn, a) => fn === "srv" ? pzServe(a.balls, a.r) : pzDefense(a.balls, a.atk, a.n);
if (typeof document === "undefined") onmessage = e => { let res = null; try { res = pzRun(e.data.fn, e.data.a); } catch (x) {} postMessage({ key: e.data.key, res }); };
const PZ_SRC = typeof document !== "undefined" && document.currentScript ? document.currentScript.src : "";
const PZ_DONE = new Map(), PZ_WAIT = new Map(), PZ_IN = {}; // 결과 · 기다리는 계산 · 칸마다 넣은 기록
let pzWk = null;
const pzGot = (key, res) => { PZ_WAIT.delete(key); PZ_DONE.set(key, res); if (PZ_DONE.size > 300) PZ_DONE.delete(PZ_DONE.keys().next().value); document.querySelectorAll("[data-pz]").forEach(el => { if (PZ_IN[el.dataset.pz]) el.innerHTML = pzInner(el.dataset.pz); }); };
const pzHere = () => { for (const [key, j] of PZ_WAIT) setTimeout(() => { if (!PZ_WAIT.has(key)) return; let r = null; try { r = pzRun(j.fn, j.a); } catch (x) {} pzGot(key, r); }, 30); };
// 결과가 있으면 바로, 없으면 undefined 를 주고 계산을 맡김
function pzAsk(fn, a) {
  const key = fn + "|" + (fn === "srv" ? a.r : a.atk + a.n) + "|" + a.balls.map(b => [b.x, b.y, b.g || (b.tip ? 1 : 0)].join()).join(";");
  if (PZ_DONE.has(key)) return PZ_DONE.get(key);
  if (PZ_WAIT.has(key)) return undefined;
  PZ_WAIT.set(key, { fn, a });
  if (pzWk === null) try { pzWk = new Worker(PZ_SRC); pzWk.onmessage = e => pzGot(e.data.key, e.data.res); pzWk.onerror = () => { pzWk = false; pzHere(); }; } catch (x) { pzWk = false; }
  if (pzWk) pzWk.postMessage({ key, fn, a }); else pzHere();
  return undefined;
}

/* ---- 4. 기록 → 공 ---- */
const pzKey = e => String(e.player_id != null ? e.player_id : e.opp_no);
const pzIn = e => e.x != null && e.y != null && e.x >= 0 && e.x <= 100 && e.y >= 0 && e.y <= 100;
const pzServes = (side, ev) => ev.filter(e => e.side === side && e.skill === "serve" && PZ_REACH[e.action] && pzIn(e)).map(e => ({ x: 9 * e.x / 100, y: 9 * e.y / 100, g: e.action, k: pzKey(e) }));
// 공격 자리: 공격 종류가 있으면 그것, 없으면 때린 선수 포지션. OH 후위 = 파이프 · OP 후위 = 백어택(로테로 앎)은 배치 계산에서 뺌
const PZ_KIND_POS = ["OH", "OP", "MB"], PZ_KIND = { lo: "OH", lq: "OH", ro: "OP", rq: "OP", a: "MB", b: "MB", mv: "MB" }, PZ_ATK = [["OH", "레프트"], ["OP", "라이트"], ["MB", "속공"]];
function pzAttacks(m, side, ev) {
  const balls = [], out = {}, us = side === "us", skip = k => { out[k] = (out[k] || 0) + 1; }, setOf = {};
  for (const e of ev) {
    const st = setOf[e.set_no] || (setOf[e.set_no] = (s => ({ slots: us ? s.usSlots : s.opSlots, pos: us ? s.usPos : s.opPos }))(ctState(m, [], e.set_no || 1)));
    if (e.side !== side) continue;
    const v = us ? (e.player_id != null ? e.player_id : e.opp_no) : e.opp_no;
    if (e.action === CT_SUB) { const i = (e.zone || 0) - 1; if (i >= 0 && i < st.slots.length) { st.slots[i] = v; st.pos[i] = ctPosOf(m, side, v, ev) || e.kind || st.pos[i]; } continue; }
    if (e.skill !== "attack" || !pzIn(e) || !["kill", "inplay", "tip", "dump", "down", "opk"].includes(e.action)) continue;
    let c = PZ_KIND[e.kind];
    if (!c) {
      if (e.action === "opk") { skip("dir"); continue; }
      if (e.kind && CT_ATN[e.kind]) { skip(e.kind); continue; }
      const i = st.slots.findIndex(x => ctSame(x, v)), r = us ? e.rot : e.opp_rot, z = i >= 0 && r ? ((i - r + 1) % 6 + 6) % 6 + 1 : 0, back = z === 1 || z === 5 || z === 6;
      c = (i >= 0 && st.pos[i]) || ctPosOf(m, side, v, ev);
      if (back && (c === "OH" || c === "OP")) { skip(c === "OH" ? "pipe" : "back"); continue; }
      if (back || !PZ_KIND_POS.includes(c)) { skip(""); continue; }
    }
    balls.push({ x: 9 * (100 - e.x) / 100, y: 9 * (100 - e.y) / 100, tip: ctSoft(e), c, k: pzKey(e) });
  }
  return { balls, out };
}

/* ---- 5. 화면 ---- */
const PZ_NAME = { O1: "OH1", O2: "OH2", M1: "MB1", M2: "MB2", RB: "S" }, PZ_SET = [1, 6, 5, 4, 3, 2]; // 계산 순서(R1~R6)마다 세터 자리
const PZ_LOW = 20; // 이보다 적으면 "기록 부족"
const pzSt = id => { const S = sc(); S.pz = S.pz || {}; return S.pz[id] || (S.pz[id] = { r: 0, who: "", atk: "OH", n: 2 }); };
// 우리 코트 (네트가 위). 파랑 = 닿는 공 · 빨강 = 못 닿는 공 · 회색 = 블로킹에 걸리는 공
function pzCourt(srv, balls, q) {
  const at = (x, y) => srv ? [x * 100 / 3, y * 100 / 3] : [(9 - x) * 100 / 3, (9 - y) * 100 / 3], f = v => v.toFixed(1);
  const dot = (b, i) => { const [x, y] = at(b.x, b.y); return `<circle cx="${f(x)}" cy="${f(y)}" r="5" class="lv-dot ${!q || (q.shut && q.shut[i]) ? "gE" : q.hit[i] ? "gL" : "gR"}"/>`; };
  const man = (n, x, y, on) => `<g class="pz-p ${on ? "on" : ""}"><circle cx="${f(x)}" cy="${f(y)}" r="17"/><text x="${f(x)}" y="${f(y + 4.5)}">${n}</text></g>`;
  let sh = "", ppl = "";
  if (q && !srv) { const b = q.block, y = (9 - b.y) * 100 / 3;
    sh = `<polygon class="pz-sh" points="${pzShadowPts(b).map(p => at(p[0], p[1]).map(f).join()).join(" ")}"/><line class="pz-bl" x1="${f((9 - b.lo) * 100 / 3)}" y1="${f(y)}" x2="${f((9 - b.hi) * 100 / 3)}" y2="${f(y)}"/>`;
    ppl = `<text class="pz-bt" x="${f((9 - (b.lo + b.hi) / 2) * 100 / 3)}" y="${f(y + 19)}">${b.who.map(w => w[0]).sort((c, d) => (c === "MB") - (d === "MB")).join(" · ")}</text>`; }
  if (q) ppl += Object.entries(q.pos).map(([p, [x, y]]) => man(PZ_NAME[p] || p, ...at(x, y), !srv || q.rec.includes(p))).join("");
  return `<svg class="lv-c pz-c" viewBox="-16 -8 332 326" role="img" aria-label="${srv ? "서브캐치" : "수비"} 배치"><rect x="1" y="1" width="298" height="298" class="lv-c-bd"/>${sh}<line x1="100" y1="0" x2="100" y2="300" class="lv-c-g"/><line x1="200" y1="0" x2="200" y2="300" class="lv-c-g"/><line x1="0" y1="200" x2="300" y2="200" class="lv-c-g"/><line x1="0" y1="100" x2="300" y2="100" class="lv-c-al"/><line x1="0" y1="1" x2="300" y2="1" class="lv-c-net"/>${balls.map((b, i) => [q && !q.hit[i] && !(q.shut && q.shut[i]), dot(b, i)]).sort((a, b) => a[0] - b[0]).map(x => x[1]).join("")}${ppl}</svg>`;
}
const pzLeg = srv => `<p class="small muted lv-leg"><span><i class="lv-dot-k gL"></i>닿는 공</span><span><i class="lv-dot-k gR"></i>못 닿는 공</span>${srv ? "" : `<span><i class="lv-dot-k gE"></i>블로킹</span>`}</p>`;
// 한 칸: 제목 + 닿는 공 / 전체(블로킹에 걸린 공도 막은 것으로 셈 — 1명 · 2명을 바로 견주게) + 코트
function pzOne(srv, balls, a, title = "", low = false) {
  if (!balls.length) return emptyLine(srv ? "서브 기록 없음" : "공격 기록 없음");
  const q = pzAsk(srv ? "srv" : "def", { balls, ...a }), num = q === undefined ? "계산 중" : !q ? "배치 없음" : `${title ? "" : "닿는 공 "}<b>${q.n + (q.shutN || 0)}</b> / ${q.total}${q.shutN && !title ? ` <small>블로킹 ${q.shutN}</small>` : ""}`;
  return `<span class="pz-t">${title ? `<span class="pz-n">${title}</span>` : ""}${low ? ctCoverChip("low") : ""}<span class="pz-v">${num}</span></span><span class="lv-cwrap pz-w">${pzCourt(srv, balls, q)}</span>`;
}
const pzSel = (I, st) => { const who = I.who.some(w => w[0] === st.who) ? st.who : ""; return { who, all: who ? I.balls.filter(b => b.k === who) : I.balls }; };
// 리포트에 늘어놓는 칸: 서브캐치 = 세터 자리 6개, 수비 = 공격 자리 × 블로킹 수
const pzGridOf = (I, all) => I.srv ? PZ_SET.map((z, r) => ({ t: `세터 ${z}번`, s: `세터 ${z}번`, balls: all, a: { r } }))
  : PZ_ATK.flatMap(([c, l]) => { const b = all.filter(x => x.c === c); return b.length ? (c === "MB" ? [1] : [1, 2]).map(n => ({ t: `${l} · 블로킹 ${n}`, low: b.length < PZ_LOW, s: `${l} ${n}명`, balls: b, a: { atk: c, n } })) : []; });
function pzInner(id) {
  const I = PZ_IN[id], st = pzSt(id), srv = I.srv, chip = (act, v, cur, l) => `<button type="button" class="chip sc-chip ${String(v) === String(cur) ? "on" : ""}" data-act="${act}" data-id="${esc(id)}" data-v="${esc(v)}">${l}</button>`;
  const { who, all } = pzSel(I, st);
  const lowOf = l => l.length && l.length < PZ_LOW ? ctCoverChip("low") : "";
  const whoRow = I.who.length > 1 ? `<div class="sc-row">${chip("pzwho", "", who, "전체")}${I.who.map(([k, l]) => chip("pzwho", k, who, `${esc(l)} <small>${I.balls.filter(b => b.k === k).length}</small>`)).join("")}</div>` : "";
  const outN = srv ? "" : Object.entries(I.out).map(([k, n]) => `${k ? CT_ATN[k] : "기타"} ${n}`).join(" · "), outP = outN ? `<p class="small muted">제외: ${esc(outN)}</p>` : "";
  const of = c => all.filter(b => b.c === c);
  const head = `<h4>${I.name ? esc(I.name) + " " : ""}${srv ? "서브" : "공격"} <span class="small muted">${all.length}개</span> ${I.low || (srv ? lowOf(all) : "")}</h4>`;
  if (I.grid) return `${head}${whoRow}${pzLeg(srv)}<div class="pz-grid ${srv ? "n6" : "n5"}">${pzGridOf(I, all).map((c, i) => `<button type="button" class="pz-cell" data-act="pzbig" data-id="${esc(id)}" data-v="${i}" aria-label="${c.t} 크게 보기">${pzOne(srv, c.balls, c.a, c.t, c.low)}</button>`).join("")}</div>${outP}`;
  if (srv) return `${head}${whoRow}<div class="sc-row"><span class="sc-k">세터 자리</span>${PZ_SET.map((z, r) => chip("pzrot", r, st.r, z + "번")).join("")}</div>${pzOne(true, all, { r: st.r })}${pzLeg(true)}`;
  // 고른 공격 자리에 기록이 없으면(예: 미들 한 명만 고름) 기록이 가장 많은 자리로
  const atk = of(st.atk).length ? st.atk : PZ_ATK.map(x => x[0]).sort((c, d) => of(d).length - of(c).length)[0], n = atk === "MB" ? 1 : st.n, b = of(atk);
  return `${head}${whoRow}<div class="sc-row">${PZ_ATK.filter(([c]) => of(c).length).map(([c, l]) => chip("pzatk", c, atk, `${l} <small>${of(c).length}</small>`)).join("")}${lowOf(b)}</div>
    <div class="sc-row"><span class="sc-k">블로킹</span>${(atk === "MB" ? [1] : [1, 2]).map(k => chip("pzblk", k, n, k + "명")).join("")}</div>${pzOne(false, b, { atk, n })}${pzLeg(false)}${outP}`;
}
// 리포트 칸을 누르면 크게 (창 안 칩으로 옆 칸)
function pzBig(id, i) {
  const I = PZ_IN[id], el = document.getElementById("sheet"), cs = pzGridOf(I, pzSel(I, pzSt(id)).all), c = cs[i], who = I.who.find(w => w[0] === pzSt(id).who); if (!c) return;
  el.querySelector(".sheet-body").innerHTML = `<div class="row between"><h3>${I.srv ? "서브캐치" : "수비"} 배치${who ? ` · ${esc(who[1])}` : ""}</h3><button class="btn link" type="button" data-act="sheetclose">닫기</button></div>
    <div class="pz pz-big"><div class="sc-row">${cs.map((x, k) => `<button type="button" class="chip sc-chip ${k === i ? "on" : ""}" data-act="pzbig" data-id="${esc(id)}" data-v="${k}">${x.s}</button>`).join("")}</div>${pzOne(I.srv, c.balls, c.a, "", c.low)}${pzLeg(I.srv)}</div>`;
  el.hidden = false; document.body.classList.add("noscroll");
}
const pzBox = (id, I) => { PZ_IN[id] = I; return `<div class="ct-spot-team pz ${I.grid ? "pz-all" : ""}" data-pz="${esc(id)}">${pzInner(id)}</div>`; };
const pzWho = (l, nm) => { const n = new Map(); l.forEach(b => n.set(b.k, (n.get(b.k) || 0) + 1)); return [...n.keys()].sort((a, b) => n.get(b) - n.get(a)).map(k => [k, nm(k)]); };
// 경기 분석 탭: 두 팀(분석 대상만). 그 팀 서브 · 공격을 받는 쪽 배치
function pzMatch(m, all, evAll, srv) {
  const h = ["us", "opp"].map(side => { const c = ctCover(m, evAll, side); if (c === "out") return "";
    const nm = k => { const n = ctName(side, k); return `${n.no ? "#" + n.no : ""} ${n.nm}`.trim() || "?"; }, A = srv ? { balls: pzServes(side, all), out: {} } : pzAttacks(m, side, all);
    return A.balls.length ? pzBox(`${m.id}:${side}:${srv ? "s" : "a"}`, { srv, name: ctTN(m, side), low: ctCoverChip(c), balls: A.balls, out: A.out, who: pzWho(A.balls, nm) }) : ""; }).join("");
  return h ? `<div class="ct-spots">${h}</div>` : emptyLine(srv ? "낙구 위치 서브 기록 없음" : "낙구 위치 공격 기록 없음");
}
// 상대 분석 리포트: 고른 경기를 다 합쳐 배치를 한눈에 (NE = rpData 의 경기들)
function pzReport(r, NE, srv) {
  const balls = [], out = {};
  for (const x of NE) { const ev = sc().events[x.m.id] || [], A = srv ? { balls: pzServes(x.side, ev), out: {} } : pzAttacks(x.m, x.side, ev); balls.push(...A.balls); for (const k in A.out) out[k] = (out[k] || 0) + A.out[k]; }
  return balls.length ? pzBox(`${r.id}:${srv ? "s" : "a"}`, { srv, grid: true, name: "", low: "", balls, out, who: pzWho(balls, k => "#" + k) }) : emptyLine(srv ? "낙구 위치 서브 기록 없음" : "낙구 위치 공격 기록 없음");
}
function pzClick(b, act) {
  if (act === "pzbig") return PZ_IN[b.dataset.id] && pzBig(b.dataset.id, Number(b.dataset.v));
  const id = b.dataset.id, st = pzSt(id), v = b.dataset.v, el = b.closest("[data-pz]"); if (!el || !PZ_IN[id]) return;
  if (act === "pzwho") st.who = v; else if (act === "pzrot") st.r = Number(v); else if (act === "pzatk") st.atk = v; else if (act === "pzblk") st.n = Number(v);
  el.innerHTML = pzInner(id);
}
