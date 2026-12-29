// 入口（門と「間」の字・検索）と、画面どうしのつなぎ。
(() => {
  "use strict";
  const C = window.Core, $ = id => document.getElementById(id);
  if (!C) { $("error").hidden = false; $("error").textContent = "神社データ（data.js）がまだありません。scripts/fetch.sh を実行してください。"; return; }
  const { D, S, CFG } = C, { Stage, Office, Sound } = window;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ask = new URLSearchParams(location.search), v = ask.get("v") === "b" ? "b" : "a";
  let view = "entry", mine = null, sel = [], skip = false;

  // ---- 「間」の字 ----
  const R = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}z`;
  const U = (x, y, s) => `M${x} ${y}l${-s * 1.5} 0l${s * .95} ${-s * .95}l${s * .55} ${s * .55}z`;
  function mon(w, h, o) { // 門
    const { m, p, b, t, bh, iv, hz, f, k } = o;
    let d = `M${m} ${t - hz * 1.6}l${p} ${hz * 1.6}V${h - f}l${-p} ${p * .35}z`;
    d += R(m, t, b, hz) + R(m + b - iv, t, iv, bh + hz * 2.2) + R(m, t + bh / 2, b, hz * .8) + R(m, t + bh, b, hz * .8) + U(m + b, t, iv * 1.15);
    const x = w - m - b;
    d += `M${x} ${t - hz * 1.6}l${iv} ${hz * 1.6}V${t + bh + hz * 2.2}h${-iv}z` + R(x, t, b, hz) + R(x, t + bh / 2, b, hz * .8) + R(x, t + bh, b, hz * .8) + U(w - m, t, Math.min(p, iv * 1.6));
    const y = h - f, e = w - m;
    d += `M${e - p} ${t}h${p}V${y - k * .5}q0 ${k * 1.1} ${-p - k * .15} ${k * 1.2}q${-k * .25} ${-k * .75} ${-k * 1.05} ${-k * 1.05}l0 -3q${k * .8} ${k * .1} ${k * 1.2} ${-k * .55}z`;
    return d;
  }
  function hi({ x, y, w, h, mid, v, hz }) { // 日
    return `M${x} ${y - hz}l${v} ${hz}V${y + h + hz * 3}h${-v}z` + R(x, y, w, hz) + R(x + w - v, y, v, h + hz * 3) + R(x, mid, w, hz) + R(x, y + h - hz, w, hz) + U(x + w, y, v * 1.5);
  }

  const vw = () => document.documentElement.clientWidth, vh = () => window.innerHeight, wide = () => vw() >= 900;
  const tall = () => view === "entry" && vh() >= 600;
  function geo(name) {
    const W = vw(), H = vh(), big = wide();
    if (name === "entry" && H >= 600) {
      const cw = W < 600 ? W : Math.min(W, Math.max(390, H * .72)), X = (W - cw) / 2, sx = cw / 390, sy = H / 844;
      return {
        mon: { X, cw, m: 14 * sx, p: 34 * sx, b: 136 * sx, t: 34 * sy, bh: 236 * sy, iv: 13 * sx, hz: 6, f: 26 * sy, k: 26 * Math.min(sx, sy) },
        hi: { x: X + 76 * sx, y: 352 * sy, w: 238 * sx, h: 344 * sy, mid: 520 * sy, v: 13 * sx, hz: 6 }
      };
    }
    const s = { x: big ? (W - 640) / 2 : 28, y: 76, w: big ? 640 : W - 56, h: H - 94, v: big ? 14 : 10, hz: 4 };
    s.mid = s.y + (name === "pick" ? 128 : 66);
    return { mon: { X: 0, cw: W, m: 0, p: big ? 22 : 15, b: big ? 220 : W * 118 / 390, t: 3, bh: 56, iv: big ? 12 : 8, hz: 4, f: 10, k: big ? 14 : 12 }, hi: s };
  }
  let G = null, anim = 0;
  function paint(g) {
    G = g;
    $("frame").innerHTML = `<g transform="translate(${g.mon.X},0)"><path fill="#C93216" d="${mon(g.mon.cw, vh(), g.mon)}"/></g><path fill="#121312" d="${hi(g.hi)}"/>`;
  }
  function box(id, left, top, width, height) {
    const s = $(id).style; s.left = left + "px"; s.top = top + "px";
    s.width = width == null ? "" : width + "px"; s.height = height == null ? "" : height + "px";
  }
  function place(g) {
    const W = vw(), H = vh(), o = g.mon, h = g.hi, l = h.x + h.v, w = h.w - h.v * 2, top = h.y + h.hz, mid = h.mid + h.hz, end = h.y + h.h - h.hz;
    if (tall()) {
      const sx = o.cw / 390, sy = H / 844, pad = 11 * sx, y1 = h.y + h.h;
      box("sound", o.X + 56 * sx, 56 * sy, 78 * sx, 88 * sy);
      box("ask", W / 2 - $("ask").offsetWidth / 2, 40 * sy);
      box("aside", o.X + o.cw - 94 * sx - $("aside").offsetWidth / 2, 47 * sy);
      box("preffield", l + pad, top + 16 * sy, w - pad * 2); box("qfield", l + pad, mid + 16 * sy, w - pad * 2);
      box("hint", o.X + o.cw / 2 - 134, y1 + 14 * sy, 268); box("browse", o.X + o.cw / 2 - 80, Math.min(H - 46, y1 + 14 * sy + 50), 160);
      return;
    }
    const kw = o.b - o.p - o.iv - 3;
    box("sound", W - o.b + o.iv, 8, kw, 50); box("back", o.p + 3, 8, kw, 50);
    box("ask", W / 2 - $("ask").offsetWidth / 2, 0); box("aside", W, 0); // 低すぎる画面では添え書きを出さない
    box("preffield", l + 6, top + 6, w - 12); box("qfield", l + 6, mid + 4, w - 12);
    box("results", l + 8, mid + 56, w - 16, Math.max(52, end - mid - 58));
    box("hint", l + 8, mid + 66, w - 16); box("browse", W / 2 - 80, mid + 124, 160);
    box("pickmsg", l + 4, top, w - 8, h.mid - top); box("pickbox", l, mid, w, end - mid);
  }
  function go(next) {
    const from = G, before = view; view = next; document.body.dataset.view = next;
    const to = geo(next); place(to); cancelAnimationFrame(anim);
    if (reduce.matches || before === next || before === "walk") { paint(to); return; }
    const t0 = performance.now(), blend = (a, b, e) => Object.fromEntries(Object.keys(b).map(k => [k, a[k] + (b[k] - a[k]) * e]));
    const step = now => {
      const t = C.clamp((now - t0) / 500), e = 1 - (1 - t) ** 3;
      paint({ mon: blend(from.mon, to.mon, e), hi: blend(from.hi, to.hi, e) });
      if (t < 1) anim = requestAnimationFrame(step);
    };
    step(t0);
  }

  // ---- 選ぶ → 門が開く → 縦スクロール1本 ----
  // 履歴は「入口／道／紙」の3段。端末の「戻る」で1つずつ戻る
  const hooks = () => ({
    group: (C.groupOf.get(mine.i) || []).length, onGroup: Office.openPick, onSend: Office.openShare, onShrine: Office.openCard, onArrive: () => C.event("arrive", v)
  });
  const pop = () => { skip = true; history.back(); };
  function start(s, list, quiet) { // quiet＝端末の「進む」で戻ってきたとき
    const walking = view === "walk", sheet = Office.isOpen; mine = s; sel = list.slice(0, 4);
    if (!walking && !quiet) openGate();
    if (sheet) Office.closeSheet();
    cancelAnimationFrame(anim); view = document.body.dataset.view = "walk"; $("walk").hidden = $("bar").hidden = false;
    if (document.activeElement) document.activeElement.blur();
    const trip = C.trip(mine, sel);
    scrollTo(0, 0); Office.draw(trip); Stage.open(trip, v, hooks());
    if (quiet) return;
    if (sheet && walking) pop(); else if (sheet) history.replaceState({ v: "walk" }, ""); else if (!walking) history.pushState({ v: "walk" }, "");
    Sound.taiko(.3); C.event("choose", v);
  }
  function openGate() { // 入口の白い面が、中央から左右へ開く
    if (reduce.matches) return;
    for (const side of ["l", "r"]) {
      const d = el("div", "leaf " + side), f = $("frame").cloneNode(true); f.removeAttribute("id"); d.append(f); document.body.append(d); setTimeout(() => d.remove(), 850);
    }
  }
  function leave() { Stage.close(); $("walk").hidden = $("bar").hidden = $("rail").hidden = true; scrollTo(0, 0); }
  function unknown(s) { mine = null; Office.drawUnknown(s); go("pick"); }
  function choose(s) { $("q").blur(); C.count(s, "search", recount); if (s.ids.length) start(s, s.ids); else unknown(s); }
  function pick(s) { // 札や地図から「この神社を氏神さまにする」
    if (s.ids.length) { Sound.suzu(); start(s, s.ids); return; }
    if (Office.isOpen) { Office.closeSheet(); pop(); }
    if (view === "walk") leave();
    unknown(s);
  }
  function setDeities(list) {
    const old = sel; sel = list.slice(0, 4);
    const trip = C.trip(mine, sel); Office.closeSheet(); pop();
    Office.draw(trip); Stage.open(trip, v, hooks(), true);
    Stage.light(sel.map((d, k) => old.includes(d) ? -1 : k).filter(k => k >= 0)); Stage.toAll(); Sound.suzu();
  }
  function clear() { $("q").value = ""; $("results").replaceChildren(); go("entry"); }
  function toEntry() { if (document.body.dataset.view === "walk") history.back(); else { clear(); $("q").focus({ preventScroll: true }); } }
  const closeSheet = () => { if (Office.isOpen) history.back(); };
  const recount = () => { Office.drawPopular(); Stage.recount(); };
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  history.replaceState({ v: "entry" }, "");
  addEventListener("popstate", e => {
    if (skip) { skip = false; return; }
    if (Office.isOpen) { Office.closeSheet(); return; }
    const walk = e.state && e.state.v === "walk";
    if (walk && view !== "walk" && mine) start(mine, sel, true);
    else if (!walk && view === "walk") { leave(); clear(); }
  });

  // ---- 検索 ----
  function landmark(s) { // 同じ県に同じ社名があるとき、見分ける手がかりにする近くの神社
    let best = null, min = Infinity; const k = Math.cos(s.lat * Math.PI / 180);
    for (const o of S) {
      if (o.name === s.name || o.name.length < 3) continue;
      const d = (o.lat - s.lat) ** 2 + ((o.lon - s.lon) * k) ** 2; if (d < min) { min = d; best = o; }
    }
    return best ? `近くに ${best.name}（${C.km(s, best).toFixed(1)}km）` : "";
  }
  const browse = () => Office.openMap({ find: true, pref: Number($("pref").value) });
  function search() {
    const q = $("q").value.trim(), p = Number($("pref").value), list = $("results"); list.replaceChildren();
    if (q.length < 2) { if (view === "results") go("entry"); return; }
    if (view !== "results") go("results");
    const found = S.filter(s => (p < 0 || s.pref === p) && s.name.includes(q)).sort((a, b) => (b.name === q) - (a.name === q));
    if (!found.length) {
      const li = el("li"), b = el("button", "row", "地図から探す"); b.type = "button"; b.onclick = browse; li.append(b);
      list.append(el("li", "msg", "見つかりません。社名を短くするか、都道府県を変えてください。"), li); return;
    }
    const same = new Map(), key = s => s.pref + s.name; found.forEach(s => same.set(key(s), (same.get(key(s)) || 0) + 1));
    found.slice(0, 30).forEach(s => list.append(Office.row(s.name, C.prefName(s), () => choose(s), same.get(key(s)) > 1 ? landmark(s) : "")));
    if (found.length > 30) list.append(el("li", "msg", `ほか${(found.length - 30).toLocaleString()}件。社名を長く入れてください。`));
  }
  $("pref").add(new Option("全国", -1)); D.prefs.forEach((n, i) => $("pref").add(new Option(n, i)));
  $("q").oninput = $("pref").onchange = search; $("browse").onclick = browse;
  $("q").onkeydown = e => { if (e.key !== "Enter" || e.isComposing) return; const b = $("results").querySelector("button"); if (b) b.focus(); };

  // ---- ボタン ----
  $("back").onclick = $("b-back").onclick = toEntry; $("b-all").onclick = Stage.toAll; $("b-share").onclick = Office.openShare;
  $("sound").onclick = $("b-sound").onclick = () => {
    const on = !Sound.enabled && Sound.on(); if (on) Sound.suzu(); else Sound.off();
    for (const id of ["sound", "b-sound"]) { $(id).setAttribute("aria-pressed", String(on)); $(id).querySelector(".state").textContent = on ? "入" : "切"; }
  };
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") { closeSheet(); return; }
    if (e.key !== "Tab" || !Office.isOpen) return; // 紙の中だけで回す
    const f = [...$("sheet").querySelectorAll("button, a[href], input, select")].filter(x => x.offsetParent && !x.disabled), a = document.activeElement;
    if (e.shiftKey && (a === f[0] || a === $("sheet-h"))) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  });

  // ---- 入口の見出し。送られて来た人には、送った人の神さまから問いかける ----
  const d = ask.get("d"), sent = d !== null && /^\d+$/.test(d) && Number(d) < D.deities.length ? C.callName(Number(d)) : "";
  (sent ? ["送ってくれた人の", "地元の神さまは、", sent + "。", "あなたの地元は？"] : ["地元の神社と", "同じ神さまは、", "全国のどこに？"]).forEach(t => $("ask").append(el("span", "", t)));
  $("ask").classList.toggle("sent", !!sent); $("ask").classList.toggle("long", sent.length > 8);
  if (CFG.siteName) document.title = `${CFG.siteName} ― ${document.title}`;

  Office.init({ v, start, pick, setDeities, toEntry, closeSheet, recount, onSheet: () => history.pushState({ v: "sheet" }, "") });
  window.__app = {
    get map() { return Office.map; }, stage: Stage, start: (id, list) => { const s = C.byId.get(id); start(s, list || s.ids); },
    state: {
      get deity() { return mine && sel.length ? sel[0] : -1; }, get sel() { return [...sel]; }, get mine() { return mine ? mine.id : null; },
      get counts() { return C.counts; }, get view() { return view; }, radiusOf: id => window.DrawMap.radiusOf(id, Stage.dots || { many: 0, max: 20 }, wide())
    }
  };

  let seen = vw() + "x" + vh();
  addEventListener("resize", () => {
    const k = vw() + "x" + vh(); if (k === seen) return; seen = k; if (view === "walk") return;
    cancelAnimationFrame(anim); const g = geo(view); place(g); paint(g);
  });
  const first = geo("entry"); paint(first); place(first);
  if (document.fonts) {
    document.fonts.ready.then(() => { if (view === "entry") place(G); });
    Promise.all([document.fonts.load('800 60px "Shippori Mincho B1"', "東京氏神" + D.prefs.join("")), document.fonts.load('700 16px "Zen Kaku Gothic New"', "東京駅氏神さまのすぐそば")]).then(Stage.refit).catch(() => {});
  }
  C.load(recount); C.event("open", v);
})();
