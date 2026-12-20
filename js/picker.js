/* 날짜·시간 고르기
 * 앱의 모든 <input type="date"> · <input type="time"> 을 앱 디자인의 고르기 창으로 바꾼다.
 * - 값은 그대로 YYYY-MM-DD · HH:MM (다른 코드는 .value 를 지금처럼 읽고 씀, required·min·max 도 그대로)
 * - 날짜: 달력 (오늘 표시, 값이 없으면 이번 달부터)
 * - 시간: 시 · 분 두 줄을 굴려 고르고 '확인' (분은 00·15·30·45, data-mstep="1"이면 1분 단위). 값이 없으면 지금 시각의 정각부터 */
(() => {
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];
  const P = n => String(n).padStart(2, "0");
  const isoD = d => `${d.getFullYear()}-${P(d.getMonth() + 1)}-${P(d.getDate())}`;
  const parseD = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const VAL = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  const ICON = {
    date: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>`,
    time: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>`,
  };
  const norm = (kind, v) => {
    v = v == null ? "" : String(v);
    if (kind === "time") { const m = /^(\d{1,2}):(\d{2})/.exec(v); return m ? `${P(+m[1])}:${m[2]}` : ""; }
    return parseD(v.slice(0, 10)) ? v.slice(0, 10) : "";
  };
  const label = (kind, v) => {
    if (!v) return "";
    if (kind === "time") return v;
    const d = parseD(v), y = d.getFullYear() !== new Date().getFullYear() ? `${d.getFullYear()}년 ` : "";
    return `${y}${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;
  };

  // input 하나를 바꿈: 진짜 input 은 값·검사용으로 숨겨 두고, 그 자리에 버튼
  function enhance(inp) {
    const kind = inp.type === "time" ? "time" : "date";
    inp.dataset.dtp = kind;
    const start = norm(kind, VAL.get.call(inp));
    inp.type = "text";
    inp.setAttribute("inputmode", "none"); inp.setAttribute("autocomplete", "off");
    inp.tabIndex = -1; inp.setAttribute("aria-hidden", "true");
    inp.classList.add("dtp-raw");
    VAL.set.call(inp, start);
    const wrap = document.createElement("span"); wrap.className = "dtp";
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "dtp-btn";
    inp.replaceWith(wrap); wrap.append(inp, btn);
    const sync = () => {
      const v = VAL.get.call(inp), ph = inp.placeholder || (kind === "time" ? "시간 선택" : "날짜 선택");
      btn.innerHTML = `<span class="${v ? "" : "ph"}">${v ? label(kind, v) : ph}</span>${ICON[kind]}`;
      btn.disabled = inp.disabled;
      btn.setAttribute("aria-label", `${kind === "time" ? "시간" : "날짜"} ${v ? label(kind, v) : "선택 안 함"}`);
    };
    Object.defineProperty(inp, "value", { configurable: true, get() { return VAL.get.call(this); }, set(v) { VAL.set.call(this, norm(kind, v)); sync(); } });
    inp._dtpSync = sync;
    new MutationObserver(sync).observe(inp, { attributes: true, attributeFilter: ["disabled", "placeholder"] });
    if (inp.form) inp.form.addEventListener("reset", () => setTimeout(sync));
    btn.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); open(inp, btn); });
    // 제출할 때 비어 있어 걸리면(required) 바로 고르기 창
    inp.addEventListener("focus", () => { if (!cur) open(inp, btn); });
    sync();
  }
  const scan = root => (root.querySelectorAll ? root.querySelectorAll('input[type="date"], input[type="time"]') : []).forEach(enhance);

  // ---------- 고르기 창 ----------
  let cur = null; // { inp, btn, bg, pop, kind, month }
  const pick = v => {
    const { inp, btn } = cur;
    VAL.set.call(inp, v); inp._dtpSync();
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    inp.dispatchEvent(new Event("change", { bubbles: true }));
    close(); btn.focus();
  };
  function close() {
    if (!cur) return;
    cur.bg.remove(); cur.btn.classList.remove("on"); cur.btn.setAttribute("aria-expanded", "false");
    window.removeEventListener("resize", place); window.removeEventListener("keydown", onKey, true);
    cur = null;
  }
  function onKey(e) {
    if (e.key !== "Escape") return;
    e.stopPropagation(); e.preventDefault(); const b = cur.btn; close(); b.focus();
  }
  const mobile = () => window.matchMedia("(max-width: 599px)").matches;
  function place() {
    if (!cur) return;
    const { pop, btn, bg } = cur;
    bg.classList.toggle("sheetish", mobile());
    if (mobile()) { pop.style.left = pop.style.top = ""; return; }
    const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    const left = Math.max(8, Math.min(r.left, vw - w - 8));
    const top = r.bottom + 6 + h <= vh - 8 ? r.bottom + 6 : Math.max(8, r.top - 6 - h);
    pop.style.left = left + "px"; pop.style.top = top + "px";
  }
  function open(inp, btn) {
    if (inp.disabled) return;
    close();
    const kind = inp.dataset.dtp, v = VAL.get.call(inp);
    const bg = document.createElement("div"); bg.className = "dtp-bg";
    const pop = document.createElement("div"); pop.className = `dtp-pop dtp-${kind}`; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-label", kind === "time" ? "시간 고르기" : "날짜 고르기");
    bg.append(pop); document.body.append(bg);
    const sel = parseD(v), base = sel || new Date();
    cur = { inp, btn, bg, pop, kind, month: new Date(base.getFullYear(), base.getMonth(), 1) };
    btn.classList.add("on"); btn.setAttribute("aria-expanded", "true");
    bg.addEventListener("click", e => { e.stopPropagation(); if (e.target === bg) close(); });
    pop.addEventListener("click", onPop);
    window.addEventListener("resize", place); window.addEventListener("keydown", onKey, true);
    draw(); place();
    if (kind === "time") wheelInit();
    const focus = kind === "time" ? pop.querySelector(".dtp-ok") : pop.querySelector(".sel") || pop.querySelector(".today:not(:disabled)");
    if (focus) focus.focus({ preventScroll: true });
  }
  function onPop(e) {
    const b = e.target.closest("button"); if (!b || b.disabled) return;
    if (b.dataset.m) { const m = cur.month; cur.month = new Date(m.getFullYear(), m.getMonth() + Number(b.dataset.m), 1); draw(); place(); return; }
    if (b.dataset.i != null) { const col = b.parentElement; col.scrollTo({ top: Number(b.dataset.i) * ROW, behavior: "smooth" }); return; }
    if (b.dataset.ok != null) { let t = `${P(cur.h)}:${P(cur.mi)}`; const { inp } = cur; if (inp.min && t < inp.min) t = inp.min; if (inp.max && t > inp.max) t = inp.max; return pick(t); }
    if (b.dataset.v != null) return pick(b.dataset.v);
    if (b.dataset.today != null) return pick(isoD(new Date()));
    if (b.dataset.clear != null) return pick("");
  }
  const inRange = (d, inp) => { const s = isoD(d); return !(inp.min && s < inp.min) && !(inp.max && s > inp.max); };
  function draw() {
    const { pop, inp, kind } = cur, v = VAL.get.call(inp), clear = !inp.required && v ? `<button type="button" class="btn link small" data-clear>지우기</button>` : "";
    if (kind === "time") {
      const col = (k, n, f) => `<div class="dtp-col" data-k="${k}">${Array.from({ length: n }, (_, i) => `<button type="button" data-i="${i}" tabindex="-1">${f(i)}</button>`).join("")}</div>`;
      const h0 = hMin(inp), h1 = hMax(inp);
      pop.innerHTML = `<div class="dtp-top"><b>시간</b></div>
        <div class="dtp-wheel"><div class="dtp-band"></div>${col("h", h1 - h0 + 1, i => P(h0 + i))}<span class="dtp-colon">:</span>${col("m", 60 / MS(inp), i => P(i * MS(inp)))}</div>
        <div class="dtp-foot">${clear || "<span></span>"}<button type="button" class="btn primary small dtp-ok" data-ok>확인</button></div>`;
      return;
    }
    const m = cur.month, y = m.getFullYear(), mo = m.getMonth(), todayS = isoD(new Date());
    const first = new Date(y, mo, 1 - m.getDay()), weeks = Math.ceil((m.getDay() + new Date(y, mo + 1, 0).getDate()) / 7);
    let cells = "";
    for (let i = 0; i < weeks * 7; i++) {
      const d = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i), s = isoD(d);
      const cls = [d.getMonth() !== mo ? "out" : "", s === todayS ? "today" : "", s === v ? "sel" : "", d.getDay() === 0 ? "sun" : d.getDay() === 6 ? "sat" : ""].filter(Boolean).join(" ");
      cells += `<button type="button" class="${cls}" data-v="${s}" ${inRange(d, inp) ? "" : "disabled"} aria-label="${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일">${d.getDate()}</button>`;
    }
    const prevOk = !inp.min || isoD(new Date(y, mo, 0)) >= inp.min, nextOk = !inp.max || isoD(new Date(y, mo + 1, 1)) <= inp.max;
    const todayOk = inRange(new Date(), inp);
    pop.innerHTML = `<div class="dtp-top"><button type="button" class="dtp-nav" data-m="-1" aria-label="이전 달" ${prevOk ? "" : "disabled"}>‹</button><b>${y}년 ${mo + 1}월</b><button type="button" class="dtp-nav" data-m="1" aria-label="다음 달" ${nextOk ? "" : "disabled"}>›</button></div>
      <div class="dtp-dow">${DOW.map((d, i) => `<span class="${i === 0 ? "sun" : i === 6 ? "sat" : ""}">${d}</span>`).join("")}</div>
      <div class="dtp-days">${cells}</div>
      <div class="dtp-foot"><button type="button" class="btn small" data-today ${todayOk ? "" : "disabled"}>오늘</button>${clear}</div>`;
  }
  // 시간: 시·분 바퀴. 처음 위치는 고른 값 → 같은 칸(쌍)의 시작 시간 + 1시간 → 지금 시각, 분은 00
  const ROW = 40;
  // 분 간격: 기본 15분, data-mstep="1"이면 1분 (투표 마감 23:59 같은 것, 2026-12-20)
  const MS = inp => +(inp.dataset.mstep || 15);
  // 시간 칸에 min · max 가 있으면 그 사이 시만 보임 (예: 늦참 18:15–21:45)
  const hMin = inp => inp.min && /^\d{2}:/.test(inp.min) ? +inp.min.slice(0, 2) : 0;
  const hMax = inp => inp.max && /^\d{2}:/.test(inp.max) ? +inp.max.slice(0, 2) : 23;
  function wheelInit() {
    const { pop, inp } = cur, v = VAL.get.call(inp);
    if (v) { cur.h = +v.slice(0, 2); cur.mi = Math.floor(+v.slice(3, 5) / MS(inp)) * MS(inp); }
    else {
      const pair = inp.closest(".pair"), other = pair && [...pair.querySelectorAll('input[data-dtp="time"]')].find(x => x !== inp && VAL.get.call(x));
      cur.h = other ? Math.min(23, +VAL.get.call(other).slice(0, 2) + 1) : new Date().getHours(); cur.mi = 0;
    }
    const h0 = hMin(inp); cur.h = Math.max(h0, Math.min(hMax(inp), cur.h));
    pop.querySelectorAll(".dtp-col").forEach(col => {
      const isH = col.dataset.k === "h", idx = () => Math.max(0, Math.min(col.children.length - 1, Math.round(col.scrollTop / ROW)));
      const mark = () => { const i = idx(); [...col.children].forEach((x, j) => x.classList.toggle("sel", j === i)); if (isH) cur.h = h0 + i; else cur.mi = i * MS(inp); };
      col.scrollTop = (isH ? cur.h - h0 : cur.mi / MS(inp)) * ROW; mark();
      let t; col.addEventListener("scroll", () => { clearTimeout(t); t = setTimeout(mark, 60); }, { passive: true });
      // 키보드: 위·아래로 한 칸
      col.tabIndex = 0; col.setAttribute("role", "listbox"); col.setAttribute("aria-label", isH ? "시" : "분");
      col.addEventListener("keydown", e => { if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return; e.preventDefault(); col.scrollTo({ top: (idx() + (e.key === "ArrowUp" ? -1 : 1)) * ROW, behavior: "smooth" }); });
    });
  }

  scan(document);
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches && n.matches('input[type="date"], input[type="time"]')) enhance(n); else scan(n); } })
    .observe(document.documentElement, { childList: true, subtree: true });
})();
