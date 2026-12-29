// 貼り付く1画面。スクロール位置から場面を求めて、絵・文字・名札を置く。スクロールは一切止めない。
// 時間で動くのは「一度だけの反応」（最初の灯りの広がり・誘い・指で回す）だけ。
window.Stage = (() => {
  "use strict";
  const C = window.Core; if (!C) return null;
  const { clamp, ramp, ease } = C, $ = id => document.getElementById(id);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  // 「|」の所でだけ折り返す文
  const phrase = (tag, cls, text) => { const e = el(tag, cls); text.split("|").forEach(t => { const s = el("span", "", t); s.style.display = "inline-block"; s.style.maxWidth = "100%"; e.append(s); }); return e; };
  // 社名は「神社」「八幡宮」などの前で折り返す
  const nameOf = (tag, cls, n) => phrase(tag, cls, n.replace(/[\s　]+/g, " ").replace(/(?!^)(八幡神社|八幡宮|天満宮|稲荷神社|神明社|大明神|神社|大社|神宮|天神社)/g, "|$1"));
  const NS = "http://www.w3.org/2000/svg";
  const svg = (box, d, cls) => { const s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path"); s.setAttribute("viewBox", box); if (cls) s.setAttribute("class", cls); s.setAttribute("aria-hidden", "true"); p.setAttribute("d", d); p.setAttribute("fill", "currentColor"); s.append(p); return s; };
  const SHAPE = ["M8 2a6 6 0 1 0 .01 0z", "M8 0l8 8-8 8-8-8zM8 3.4L3.4 8 8 12.6 12.6 8z", "M6.5 1h3v5.5H15v3H9.5V15h-3V9.5H1v-3h5.5z", "M8 0l8 14.5H0zM8 5L4 12.2h8z"];
  const shape = k => svg("0 0 16 16", SHAPE[k], "dmark");

  let sc = null, scene = null, dots = null, hook = null, st = null, words = {}, tags = [], signs = [];
  let W = 0, H = 0, Hs = 0, ratio = 1, low = 0, shown = 0, queued = false, settle = 0, wheelAt = 0, dim = null;
  let burst = { from: 0, on: false }, invite = { k: 0, done: false }, spin = { deg: 0, at: 0, anim: null }, last = { y: 0, t: 0, gaps: [] }, passedAt = 0, fresh = null;
  const cRoad = $("c-road"), cMap = $("c-map"), gRoad = cRoad.getContext("2d", { alpha: false }), gMap = cMap.getContext("2d", { alpha: false });

  function measure() { // 高さは最初に1回だけ測る（LINEの上下の棒の出入りで場面が跳ねないように）
    const p = el("div"); p.style.cssText = "position:absolute;visibility:hidden;width:0;height:100svh"; document.body.append(p);
    W = document.documentElement.clientWidth; H = p.offsetHeight || innerHeight; p.style.height = "100lvh"; Hs = Math.max(H, p.offsetHeight || innerHeight); p.remove();
  }
  // 絵の細かさ。low＝遅い端末の段（0〜2）。2の段は、動いている間だけ粗くし、止まったら細かく描き直す（文字は絵と別なので粗くならない）
  const fineness = still => Math.min(low === 2 && !still ? 1 : low ? 1.5 : 2, devicePixelRatio || 1);
  function size(still) {
    ratio = fineness(still);
    for (const c of [cRoad, cMap]) { c.width = Math.round(W * ratio); c.height = Math.round(Hs * ratio); c.style.width = W + "px"; c.style.height = Hs + "px"; }
  }

  // ---- 文字 ----
  const call = t => C.callAll(t.sel), of = t => t.sel.length ? `${call(t).replace("ほか", "|ほか").replace("・", "・|")}を|まつる神社` : "神社", basis = t => {
    const m = t.mine; return t.sel.length && t.sel.every(d => m.ids.includes(d)) ? (m.basis === 2 ? "（地図データに記載）" : "（推定）") : "";
  };
  function makeWords() {
    const t = sc.trip, box = $("words"), home = t.close ? "氏神さま" : "故郷", pc = sc.pc;
    box.replaceChildren(); words = {};
    const edge = Math.max(12, W / 2 - 560), wide = Math.min(W / 2 - 46 - edge, 440), low0 = Hs - H + 16;
    const put = (id, at, plate, ...kids) => {
      const e = el("div", `w ${at}${plate ? " plate" : ""}`); e.id = "w-" + id; e.append(...kids);
      e.style.maxWidth = wide + "px"; e.style[at[1] === "l" ? "left" : "right"] = edge + "px"; e.style[at[0] === "t" ? "top" : "bottom"] = (at[0] === "t" ? 68 : low0) + "px";
      box.append(e); return words[id] = e;
    };
    const lines = (...a) => { const b = el("b"); a.forEach(t => { const s = el("span", "", t); s.style.display = "block"; b.append(s); }); return b; };
    const P = (s, tag = "span") => phrase(tag, "", s), arrow = () => svg("0 0 18 22", "M8 0h2v17l6-6 1.6 1.5L9 22 .4 12.500 2 11l6 6z", "down on");
    const who = put("who", "tr", false, nameOf("b", "", t.mine.name), P(t.sel.length ? call(t).replace("ほか", "|ほか").replace("・", "・|") + basis(t).replace("（", "|（") : "神さまは|分からないまま"));
    who.children[1].style.display = "block";
    if (hook.group) { const b = el("button"); b.type = "button"; b.style.marginTop = "8px"; b.append(P(`境内・すぐ|近くの神社 ${hook.group}社`)); b.onclick = hook.onGroup; who.append(b); }
    put("scroll", "bl", false, P("下へ|スクロールして、|参道を|進む"), arrow());
    const hx = sc.N.x + t.mine.gx * sc.N.k, hy = sc.N.y + t.mine.gy * sc.N.k, corner = hx < 160 && hy > H - 170; // 北が上の図で、氏神さまの点が左下の文と重なる（沖縄など）
    put("scrollb", corner ? "br" : "bl", false, P(`下へ|スクロールで、|${home}が|上に|なります`), arrow());
    put("n0", "tl", false, P("いつもの|地図は、|北が上。", "b"));
    put("n1", "tl", sc.v === "b", P(Math.abs(t.alpha) < 45 ? `${home}は、|もともと|北のほう。` : `地図を|回して、|${home}を|上に。`, "b"));
    put("n2", "br", sc.v === "b", P(t.sel.length ? "この線の|近くにも、|全国にも、|同じ神さま。" : "この線の|近くにも、|全国にも、|神社。", "b"));
    put("mid", "tr", true, lines(...(t.close ? ["氏神さま", "までの間も、"] : ["故郷までの", "間にも、"]), t.sel.length ? "同じ神さま。" : "神社。"));
    put("lap", "tl", true, lines("全国を、", "ぐるりと", "見渡す。"));
    const hud = put("hud", "tl", true, el("span", "", "東京駅から"), el("span", "big", ""), el("span", "", ""), el("span", "", ""), el("span", "", "海の上"));
    [0, 2, 3, 4].forEach(i => { hud.children[i].style.display = "block"; });
    put("here", "bl", true, nameOf("b", "", t.mine.name), el("span", "", C.prefName(t.mine)));
    const near = t.line.length, wideKm = Math.round(t.side), said = near || t.tiny
      ? (t.tiny ? "東京駅の|すぐそばの|神社です。" : `東京駅と|${home}を結ぶ|線の近く、|左右${wideKm}kmに、|${of(t)}が|${near.toLocaleString()}社${t.sel.length ? "（推定）" : ""}`)
      : `線の近く|（左右${wideKm}km）には、|地図に|見つかりません|でした。|全国を|見てみます。`;
    const done = put("done", "tl", true, P("着きました。", "b"));
    if (sc.v === "b" || sc.mineY > .55 * H) done.append(P(said)); else put("count", "br", true, P(said)).style.textAlign = "left";
    const all = put("all", "tl", true, P(t.sel.length > 2 ? `${t.sel.length}つの神さま|（推定）` : t.sel.length ? `${of(t)}|（推定）` : "地図に|載っている|神社"), el("span", "big", t.hits.length.toLocaleString() + "社"));
    if (t.sel.length > 1) t.sel.forEach((d, k) => {
      const b = el("button", "kind"), n = t.hits.filter(s => s.ids.includes(d)).length; b.type = "button"; b.setAttribute("aria-pressed", "false");
      b.append(shape(k), el("span", "", `${C.callName(d)} ${n.toLocaleString()}`)); b.firstChild.style.color = window.DrawMap.KIND[k].night;
      b.onclick = () => { dim = dim === k ? null : k; all.querySelectorAll(".kind").forEach((x, i) => x.setAttribute("aria-pressed", String(i === dim))); draw(true); };
      all.append(b);
    });
    if (t.sel.length > 1) { const p = P("押すと、|その神さまだけ"); p.style.display = "block"; all.append(p); }
    const send = el("button", "sendkey", "送る"); send.type = "button"; send.onclick = () => { send.classList.add("lit"); setTimeout(() => send.classList.remove("lit"), 300); hook.onSend(); };
    if (t.nearest) put("send", "br", true, P("東京駅から|近い一社"), nameOf("b", "", t.nearest.name), el("span", "", C.near10(t.nearestKm)), send); else put("send", "br", true, send);
    send.style.display = "block"; send.style.marginLeft = "auto";
    const turn = el("button"); turn.type = "button"; turn.id = "turn"; turn.onclick = flip;
    const how = P("横になぞると、|地図が|回ります"); put("turn", "bl", false, how, turn); turn.style.display = "block"; turn.style.marginTop = "4px";
    how.hidden = sc.v !== "b" && corner; // 重なるときは、ボタンだけ
    const n = put("north", "tr", false, svg("-18 -18 36 36", "M0 -17L6 3H-6zM-1 3H1V16H-1z")); n.append(el("span", "", "北")); n.style.right = Math.max(14, edge) + "px"; n.style.height = "auto";
    const south = t.hits.filter(s => s.lon < 127.4 && s.lat < 26);
    if (south.length && !sc.wide) { put("isles", "br", false, islands(south), el("span", "", "宮古・八重山")); const up = words.send.offsetHeight + 28, room = H - up - words.isles.offsetHeight; words.isles.style.bottom = low0 - 16 + up + "px";
      if (sc.v !== "b" && room < sc.N.y + (C.TY - C.my(34.8)) * sc.N.k) { words.isles.remove(); delete words.isles; } } // 列島に重なるなら出さない
  }
  function islands(list) { // 収めきれない宮古・八重山は、別の小さな図にする
    const c = document.createElement("canvas"), g = c.getContext("2d"), k = 100 / 2.8; c.width = 200; c.height = 112; c.style.cssText = "position:static;display:block;width:100px;height:56px;border:1px solid #7d837d;margin-left:auto"; g.scale(2, 2);
    const X = x => (x - (122.8 - C.TOKYO.lon)) * k, Y = y => (y - (C.TY - C.my(25.1))) * k; g.fillStyle = "#434843"; g.beginPath();
    for (const { pts, box } of C.LAND) if (box[2] < -14) { pts.forEach((q, i) => i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))); g.closePath(); }
    g.fill(); g.fillStyle = "#F2F4F2"; for (const s of list) { g.beginPath(); g.arc(X(s.gx), Y(s.gy), 1.6, 0, 7); g.fill(); }
    return c;
  }
  function makeTags() {
    const box = $("tags"); box.replaceChildren();
    tags = sc.named.map(n => {
      const b = el("button", "tag"); b.type = "button";
      b.append(nameOf("span", "name", n.s.name), el("span", "", C.prefName(n.s)), el("span", "", Math.abs(n.off) < .1 ? "線のすぐそば" : `${n.off < 0 ? "左" : "右"}へ ${Math.abs(n.off).toFixed(1)}km`));
      b.onclick = () => hook.onShrine(n.s); box.append(b); return { n, b, z: sc.zOf(n.km), left: n.off < 0, on: false };
    });
    signs = sc.gates.map(g => { const b = phrase("p", "stonesign", g.text.replace("メートル", "|メートル")); box.append(b); return { g, b, z: g.z, left: true, on: false }; });
    fit();
  }
  function fit() {
    for (const t of [...tags, ...signs]) { t.w = t.b.offsetWidth; t.h = t.b.offsetHeight; }
    for (const id in words) { const e = words[id], x = e.offsetLeft, y = e.offsetTop; e._r = [x, y, x + e.offsetWidth, y + e.offsetHeight]; }
  }
  const blocks = tx => Object.keys(words).filter(id => tx[id === "isles" ? "send" : id] > .02 && words[id]._r).map(id => words[id]._r);
  function makeRail() {
    const r = $("rail"); r.querySelectorAll("b").forEach(b => b.remove());
    const road = sc.by.road, tick = y => { const b = el("b"); b.style.bottom = clamp(y / sc.total) * 100 + "%"; r.append(b); };
    sc.gates.forEach(g => tick(road.from + g.z / sc.Lz * road.len)); tick(sc.by.arrive.from + .22 * sc.by.arrive.len); if (sc.by.gate) tick(sc.by.gate.len * .7);
  }

  // ---- 1コマ ----
  function options(still) { return { ratio, low, still, h: Hs, burst: burst.on ? burst.k : 1, turn: turnNow(), dim, dots, scene, invite: invite.k, fresh }; }
  const turnNow = () => spin.deg && st && st.free ? spin.deg * (1 - clamp(Math.abs(shown - spin.at) / (.3 * H))) : 0;
  function draw(still) {
    if (!sc) return;
    st = sc.at(shown);
    still = still && !busy(); if (ratio !== fineness(still)) size(still);
    const o = options(still); o.blocks = blocks(st.tx);
    if (st.road) { const rd = st.road; if (invite.k) rd.pos += 12 * invite.k; window.DrawRoad.draw(gRoad, sc, rd, o); }
    if (st.map && st.map.o > 0) st.marks = window.DrawMap.draw(gMap, sc, st.map, o); else st.marks = null;
    cRoad.style.visibility = st.road ? "visible" : "hidden";
    cMap.style.visibility = st.map && st.map.o > 0 ? "visible" : "hidden"; cMap.style.opacity = st.map ? st.map.o : 0;
    st.turn = o.turn; place();
  }
  const busy = () => burst.on || fresh || spin.anim || spin.held;
  function set(e, key, v) { if (e[key] !== v) { e[key] = v; return true; } return false; }
  function place() {
    const day = st.day >= .5, tx = st.tx;
    for (const id in words) {
      const e = words[id], a = tx[id === "isles" ? "send" : id] || (id === "isles" && tx.all && st.id === "glow" ? tx.all : 0);
      if (set(e, "_a", a)) { e.style.opacity = a; e.style.visibility = a > .02 ? "visible" : "hidden"; }
      if (set(e, "_d", day)) e.classList.toggle("day", day);
    }
    if (tx.north) words.north.firstChild.style.transform = `rotate(${(st.map.cam.th + st.turn).toFixed(2)}deg)`;
    const t = sc.trip;
    if (tx.hud) {
      const h = words.hud.children, km = st.km, i = Math.min(99, Math.floor(km / t.dist * 100));
      let n = 0; while (n < t.line.length && t.line[n].km <= km) n++;
      const now = [C.near10(Math.max(0, km)), "あと " + C.near10(Math.max(0, t.dist - km)), `ここまで ${n.toLocaleString()}社`];
      if (km < .005) now[0] = "0km";
      now.forEach((v, k) => { if (h[k + 1].textContent !== v) h[k + 1].textContent = v; });
      h[4].hidden = !(sc.sea[i] && !tags.some(x => x.on)); st.passed = n;
    }
    if (tx.all) {
      st.lit = st.map.dots === "wave" ? litWave(st.map.waves) : st.map.dots === "burst" && burst.on ? litWave(t.rank.map(() => 3000 * burst.k ** 1.6), true) : t.hits.length; const v = st.lit.toLocaleString() + "社"; if (words.all.children[1].textContent !== v) words.all.children[1].textContent = v;
    }
    if (tx.turn) { const b = $("turn"), up = (Math.abs(st.turn) < 1.5) === (sc.v !== "b"), v = sc.northish ? "ぐるりと回す" : up ? (t.close ? "氏神さまを上に" : "故郷を上に") : "北を上に"; if (b.textContent !== v) b.textContent = v; }
    // 名札と距離標
    const road = st.road && st.road.set === "main" && st.id !== "down" ? st.road : null, cx = W / 2;
    const near = road ? ramp(road.pos, sc.zTokyo - .05 * H, sc.zTokyo + .1 * H) : 0;
    for (const x of tags) put(x, .40, 1.22, 16); for (const x of signs) put(x, .45, 1.1, 0);
    function put(x, s0, s1, lift) {
      const s = road ? sc.f / (sc.f + x.z - road.pos) : 0, a = s > s0 && s < s1 && sc.f + x.z - road.pos > 0 ? Math.min(ramp(s, s0, s0 + .06), 1 - ramp(s, s1 - .06, s1)) * near : 0, on = a > .02;
      if (on) { const i = sc.inner(s); x.b.style.transform = `translate3d(${(x.left ? cx - i - x.w : cx + i).toFixed(1)}px,${(sc.yOf(s) - lift - x.h).toFixed(1)}px,0)`; x.b.style.opacity = a; x.b.classList.toggle("day", day); }
      if (x.on !== on) { x.on = on; x.b.style.visibility = on ? "visible" : "hidden"; }
    }
    $("stage").classList.toggle("free", !!st.free);
    const paper = $("office").getBoundingClientRect().top < 62; $("bar").classList.toggle("day", day || paper); $("bar").classList.toggle("paper", paper);
    $("rail").firstElementChild.style.transform = `scaleY(${clamp(shown / sc.total).toFixed(4)})`;
  }
  function litWave(waves, all) { // 灯っている社数（重複なしの実数）
    const { keys, orderKinds, order, inLine } = sc.trip; let n = 0;
    if (waves.every(w => w > 2999)) return keys.length;
    for (let i = 0; i < keys.length; i++) if (orderKinds[i].some(k => keys[i] <= waves[k]) || !all && inLine.has(order[i])) n++;
    return n;
  }

  // ---- スクロール ----
  const covered = () => scrollY > sc.total + H + 40;
  function onScroll() {
    if (!sc) return;
    if (!invite.done && scrollY > 2) { invite.done = true; invite.k = 0; }
    if (burst.on && scrollY > 4) burst.on = false;
    request();
  }
  function request() { if (!queued) { queued = true; requestAnimationFrame(frame); } }
  function frame(now) {
    queued = false; if (!sc || reduce.matches) return;
    const want = clamp(scrollY, 0, sc.total), dt = Math.min(60, now - last.t); let more = false;
    if (now - wheelAt < 600 && Math.abs(want - shown) > .5) { // ホイールの段つきだけ、絵の側をなめらかに追いつかせる
      shown += (want - shown) * (1 - Math.exp(-dt / 45)); more = Math.abs(want - shown) > .5; if (!more) shown = want;
    } else shown = want;
    if (spin.deg && !spin.anim && !spin.held && Math.abs(shown - spin.at) >= .3 * H) spin.deg = 0; // 離れたら、指で回したぶんは忘れる
    if (burst.on) { burst.k = clamp((now - burst.from) / 1600); if (burst.k >= 1) burst.on = false; more = true; }
    if (spin.anim) { const k = clamp((now - spin.anim.t) / (spin.anim.ms || 800)); spin.deg = spin.anim.a + (spin.anim.b - spin.anim.a) * ease(k); if (k >= 1) { if (spin.anim.b === 360) spin.deg = 0; spin.anim = null; } more = true; }
    if (fresh) { fresh.from = fresh.from || now; fresh.a = clamp((now - fresh.from) / 600); if (fresh.a >= 1) fresh = null; more = true; }
    if (invite.t) { const k = (now - invite.t) / 1100; invite.k = k < 1 ? Math.sin(Math.PI * k) : 0; if (k >= 1) invite.t = 0; more = true; }
    if (!covered()) draw(false); else place();
    if (low < 2 && now - last.t < 90 && shown !== last.y) { // 遅い端末は、輪郭と画素を落とす（戻さない）
      const n = low ? 12 : 24; last.gaps.push(now - last.t); if (last.gaps.length > n) last.gaps.shift(); // 遅いと分かったあとは、早めに次の段へ
      if (last.gaps.length === n && [...last.gaps].sort((a, b) => a - b)[n / 2] > 23) { low++; last.gaps = []; }
    }
    feel(last.y, shown, now); last.y = shown; last.t = now;
    clearTimeout(settle); if (more) request(); else settle = setTimeout(() => { if (sc && !covered()) draw(true); }, 130);
  }
  // 前へ進むときだけの音と、着いた知らせ
  function feel(a, b, now) {
    if (b <= a) return;
    const S = sc.by, road = S.road, crossed = y => a < y && b >= y; let hit = false;
    if (S.gate && crossed(S.gate.len * .7)) hit = true;
    for (const g of sc.gates) if (crossed(road.from + g.z / sc.Lz * road.len)) hit = true;
    if (crossed(S.arrive.from + .22 * S.arrive.len)) { window.Sound.kashiwade(); buzz(); }
    else if (hit && now - passedAt > 300) { passedAt = now; window.Sound.taiko(); buzz(); }
    if (b >= S.arrive.from + .5 * S.arrive.len) hook.onArrive();
  }
  const buzz = () => { if (window.Sound.enabled && navigator.vibrate) navigator.vibrate(12); };

  // ---- 指で回す（横の動きが10pxを超え、縦の2倍以上のときだけ） ----
  function flip() { // 元の向きなら反対の向きへ、回っていれば元の向きへ。故郷が北寄りの人は1周
    const a = turnNow();
    if (sc.northish) { spin.at = shown; spin.anim = { a, b: 360, t: performance.now(), ms: 3200 }; if (reduce.matches) spin.anim = null; request(); return; }
    const b = Math.abs(a) > 1.5 ? 0 : sc.v === "b" ? sc.trip.alpha : -sc.trip.alpha;
    spin.at = shown; spin.deg = a; spin.anim = { a, b, t: performance.now() };
    request();
  }
  const light = ks => { fresh = ks.length && !reduce.matches ? { ks, from: 0, a: 0 } : null; request(); }; // 足した神さまの灯りだけが加わる
  let drag = null;
  const stage = $("stage");
  stage.addEventListener("pointerdown", e => { drag = !e.target.closest("button") && e.isPrimary ? { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, from: turnNow(), edge: e.clientX < 24 || e.clientX > W - 24 } : null; });
  stage.addEventListener("pointermove", e => {
    if (!drag) return hover(e);
    if (!st || !st.free || drag.edge) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) { if (Math.abs(dx) < 10 || Math.abs(dx) < 2 * Math.abs(dy)) return; drag.on = true; drag.x = e.clientX; spin.held = true; spin.anim = null; stage.setPointerCapture(drag.id); stage.classList.add("drag"); return; }
    spin.at = shown; spin.deg = drag.from + dx * .5; request();
  });
  const drop = e => {
    if (!drag) return; const d = drag; drag = null; spin.held = false; stage.classList.remove("drag");
    if (d.on) return request();
    if (e.type === "pointerup" && st && st.free && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) { const s = find(e, 22); if (s) hook.onShrine(s); }
  };
  stage.addEventListener("pointerup", drop); stage.addEventListener("pointercancel", drop);
  const find = (e, r) => { const b = stage.getBoundingClientRect(); return window.DrawMap.pick(sc, st.map, options(true), e.clientX - b.left, e.clientY - b.top, r); };
  let tip = null;
  function hover(e) { // PC：神社に重ねると名前が出る
    if (e.pointerType !== "mouse" || !sc) return;
    const s = st && st.free && !e.target.closest("button") ? find(e, 9) : null;
    if (!tip) { tip = el("p", "stonesign"); tip.id = "tip"; }
    if (!tip.isConnected) $("tags").append(tip);
    tip.style.visibility = s ? "visible" : "hidden";
    if (s) { tip.textContent = `${s.name}（${C.prefName(s)}）`; tip.style.transform = `translate(${Math.min(e.clientX + 14, W - tip.offsetWidth - 8)}px,${e.clientY - 40}px)`; }
  }

  // ---- 開く・閉じる ----
  function open(trip, v, h, keep) {
    hook = h; measure(); sc = window.Scene.make(trip, v, W, H, W >= 900);
    scene = window.DrawRoad.build(sc); dots = window.DrawMap.dots(trip); dim = null; spin = { deg: 0, at: 0, anim: null };
    $("still").replaceChildren();
    const flat = reduce.matches; $("stage").hidden = $("track").hidden = flat; $("rail").hidden = flat;
    if (flat) { still(); return; }
    size(); stage.style.height = Hs + "px"; $("track").style.cssText = `margin-top:-${Hs}px;height:${Math.round(sc.total + H)}px`;
    makeWords(); makeTags(); makeRail();
    if (!keep) {
      shown = 0; invite = { k: 0, done: false, t: 0 }; last = { y: 0, t: 0, gaps: [] };
      burst = { on: v === "b", from: performance.now() + 500, k: 0 };
      setTimeout(() => { if (sc && scrollY < 2 && !invite.done && !document.hidden && sc.by.gate) { invite.done = true; invite.t = performance.now(); request(); } }, 3300);
    } else shown = clamp(scrollY, 0, sc.total);
    last.y = shown; draw(true); request();
  }
  function close() { sc = null; $("words").replaceChildren(); $("tags").replaceChildren(); $("still").replaceChildren(); }

  // ---- 動きを減らす設定：場面を1枚ずつの絵と文にして縦に並べる ----
  function still() {
    const t = sc.trip, home = t.close ? "氏神さま" : "故郷", v = sc.v, box = $("still"), w = Math.min(640, W) - 40, h = Math.round(Math.min(620, w * 1.45));
    const s2 = window.Scene.make(t, v, w, h, false), sc2 = window.DrawRoad.build(s2), plain = s => s.replace(/\|/g, "");
    const fig = (id, p) => {
      const c = document.createElement("canvas"), r = Math.min(2, devicePixelRatio || 1); c.width = w * r; c.height = h * r; c.style.height = h + "px"; c.style.width = w + "px"; c.setAttribute("aria-hidden", "true");
      const g = c.getContext("2d"), b = s2.by[id], s = s2.at(b.from + b.len * p - .01), o = { ratio: r, low: false, still: true, h, burst: 1, turn: 0, dim: null, dots, scene: sc2, invite: 0 };
      if (s.map && s.map.o >= .5) window.DrawMap.draw(g, s2, s.map, o); else window.DrawRoad.draw(g, s2, s.road, o); return c;
    };
    const add = (id, ...kids) => { const s = el("section"); s.id = "s-" + id; s.append(...kids.filter(Boolean)); box.append(s); return s; };
    const near = t.line.length, side = Math.round(t.side), many = t.sel.length ? `${plain(of(t))}（推定）` : "地図に載っている神社";
    const btn = (text, fn, cls = "solid") => { const b = el("button", cls, text); b.type = "button"; b.onclick = fn; return b; };
    const parts = {
      gate: () => add("gate", fig(v === "b" ? "down" : "gate", v === "b" ? .3 : .1), el("h2", "", t.mine.name), el("p", "", t.sel.length ? call(t) + basis(t) : "神さまは分からないまま"), hook.group ? btn(`境内・すぐ近くの神社 ${hook.group}社`, hook.onGroup) : null),
      turn: () => add("turn", el("h2", "", "いつもの地図は、北が上。"), fig("turn", 0), el("h2", "", Math.abs(t.alpha) < 45 ? `${home}は、もともと北のほう。` : `地図を回して、${home}を上に。`), fig("turn", 1), el("p", "", `この線の近くにも、全国にも、${t.sel.length ? "同じ神さま" : "神社"}。`)),
      road: () => {
        const ul = el("ul"); for (const n of s2.named) { const li = el("li"), b = btn("", () => hook.onShrine(n.s), "row"); b.append(el("span", "name", n.s.name), el("span", "sub", `${C.prefName(n.s)}・${C.near10(n.km)}`)); li.append(b); ul.append(li); }
        add("road", fig("road", .3), el("h2", "", `${home}までの間にも、${t.sel.length ? "同じ神さま" : "神社"}。`), el("p", "", `東京駅から${home}まで ${C.near10(t.dist)}。線の近くの神社（東京駅に近い順）`), ul);
      },
      arrive: () => add("arrive", fig("arrive", 1), el("h2", "", "着きました。"), el("p", "", t.tiny ? "東京駅のすぐそばの神社です。" : near ? `東京駅と${home}を結ぶ線の近く（左右${side}km）に、${plain(of(t))}が${near.toLocaleString()}社${t.sel.length ? "（推定）" : ""}` : `線の近く（左右${side}km）には、地図に見つかりませんでした。`)),
      view: () => add("view", fig(v === "b" ? "glow" : "view", v === "b" ? .5 : 1), el("h2", "", `${many} ${t.hits.length.toLocaleString()}社`), t.nearest ? el("p", "", `東京駅から近い一社　${t.nearest.name}　${C.near10(t.nearestKm)}`) : null, btn("送る", hook.onSend))
    };
    (v === "b" ? ["view", "turn", "gate", "road", "arrive"] : ["gate", "turn", "road", "arrive", "view"]).forEach(k => parts[k]());
    $("bar").classList.add("day", "paper"); st = null;
  }

  // 全国の図へ移る
  function toAll() {
    if (!sc) return;
    if (reduce.matches) { const s = $("s-view"); if (s) scrollTo(0, s.offsetTop - 60 + $("walk").offsetTop); return; }
    const y = sc.v === "b" ? 0 : sc.by.view.from + sc.by.view.len * .9; wheelAt = 0; scrollTo(0, y); shown = clamp(y, 0, sc.total); request();
  }
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("wheel", () => { if (!reduce.matches) wheelAt = performance.now(); }, { passive: true });
  addEventListener("touchstart", () => { wheelAt = 0; }, { passive: true });
  let lastW = document.documentElement.clientWidth;
  const again = () => { if (!sc) return; const k = sc.total ? scrollY / sc.total : 0, t = sc.trip, v = sc.v; open(t, v, hook, true); if (!reduce.matches && k <= 1) scrollTo(0, k * sc.total); request(); };
  addEventListener("resize", () => { const w = document.documentElement.clientWidth; if (w === lastW) return; lastW = w; again(); });
  reduce.addEventListener("change", () => { if (sc) { scrollTo(0, 0); open(sc.trip, sc.v, hook); } });
  if (document.fonts) document.fonts.ready.then(() => { if (sc && !reduce.matches) { fit(); draw(true); } });

  return { phrase, open, close, toAll, light, shape, refit: () => { if (sc && !reduce.matches) { fit(); draw(true); } }, recount: () => { if (sc) { dots = window.DrawMap.dots(sc.trip); if (!reduce.matches) draw(true); } }, get now() { return st; }, get scene() { return sc; }, get tags() { return tags; }, get signs() { return signs; }, get low() { return low; }, get spin() { return turnNow(); }, get busy() { return !!(busy() || queued); }, get dots() { return dots; } };
})();
