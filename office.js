// 社務所（一覧・共有・説明）と、下から出る紙（境内・神さまを選ぶ・神社の札・拡大できる地図）。
// 神社名は外部データなので、必ず textContent で入れる。
window.Office = (() => {
  "use strict";
  const C = window.Core; if (!C) return null;
  const { D, S } = C, $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const button = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; b.onclick = fn; return b; };
  let app = null, trip = null, more = false;
  const init = a => { app = a; };

  // ---- 紙 ----
  let shut = null, back = null;
  const sheet = $("sheet"), body = $("sheet-body"), foot = $("sheet-foot");
  function openSheet(title, { full = false, close = null } = {}) {
    if (shut) shut(true); else { back = document.activeElement; app.onSheet(); }
    body.replaceChildren(); foot.replaceChildren(); $("sheet-h").textContent = title;
    sheet.classList.toggle("full", full); sheet.hidden = $("veil").hidden = false;
    for (const id of ["entry", "walk", "bar"]) $(id).inert = true;
    shut = again => {
      if (close) close(); shut = null; body.replaceChildren(); foot.replaceChildren();
      if (again) return;
      sheet.hidden = $("veil").hidden = true; for (const id of ["entry", "walk", "bar"]) $(id).inert = false;
      if (back && back.isConnected) back.focus({ preventScroll: true });
    };
    body.scrollTop = 0; $("sheet-h").focus({ preventScroll: true });
  }
  const closeSheet = () => { if (!shut) return false; shut(false); return true; };
  $("sheet-x").onclick = () => app.closeSheet(); $("veil").onclick = () => app.closeSheet();

  // ---- 一覧の行 ----
  function row(name, sub, fn, hint) {
    const li = el("li"), b = button("row", null, fn), head = el("span", "name", name);
    if (hint) head.append(el("small", "", hint));
    b.append(head, el("span", "sub", sub)); li.append(b); return li;
  }
  const kindsOf = s => trip && trip.sel.length > 1 ? trip.kinds(s) : [];

  // ---- 神社の札 ----
  function card(s, inMap) {
    const box = el("div", "card");
    if (inMap) box.append(el("p", "name", s.name));
    box.append(el("p", "", C.prefName(s)), el("p", "", "祭神：" + C.deityText(s)));
    if (C.connected) box.append(el("p", "", `選ばれた回数：${C.total(s.id).toLocaleString()}回`));
    const a = el("a", "", "Googleマップで開く"); a.href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(`${s.name} ${s.lat},${s.lon}`); a.target = "_blank"; a.rel = "noopener";
    if (trip && s === trip.mine) box.append(el("p", "", "いま選んでいる神社です。")); else box.append(button("solid", "この神社を氏神さまにする", () => app.pick(s)));
    if (!inMap) box.append(button("link", "拡大できる地図で見る", () => openMap({ at: s })));
    box.append(a); return box;
  }
  function openCard(s) { openSheet(s.name); body.append(card(s)); window.Sound.suzu(); C.count(s, "tap", app.recount); }

  // ---- 神さまの30系統 ----
  function grid(on, press) {
    const g = el("div", "grid30");
    D.deities.forEach(([, k], i) => {
      const b = button("", null, () => press(i)); b.dataset.d = i; b.setAttribute("aria-pressed", String(on(i)));
      b.append(el("b", "", k.split("・")[0]), el("small", "", C.dName(i))); g.append(b);
    });
    return g;
  }

  // ---- 境内・すぐ近くの神社と、神さまの選び直し（同じ紙） ----
  function openPick() {
    const mine = trip.mine, g = C.groupOf.get(mine.i), sel = [...trip.sel], guess = new Map(); // guess＝名前から分からない社に、手で当てた神さま
    let note = "", openRow = -1, all = !g || g.length <= 10;
    openSheet(g ? "境内・すぐ近くの神社" : "神さまを選び直す・足す");
    const toggle = ds => {
      const has = ds.every(d => sel.includes(d)); note = "";
      if (has) ds.forEach(d => sel.splice(sel.indexOf(d), 1));
      else for (const d of ds) if (!sel.includes(d)) { if (sel.length >= 4) { note = "選べるのは4つまでです。"; break; } sel.push(d); }
      paint();
    };
    const pressed = (b, ds) => b.setAttribute("aria-pressed", String(ds.length > 0 && ds.every(d => sel.includes(d))));
    function paint() {
      const top = body.scrollTop, box = el("div");
      if (g) {
        box.append(el("p", "note", "距離による推定です。隣の別の神社が混じることや、地図に無いお社があります。"));
        const list = [mine.i, ...g.filter(i => i !== mine.i)], ul = el("ul"); ul.id = "precinct";
        list.slice(0, all ? undefined : 10).forEach(i => {
          const s = S[i], ds = s.ids.length ? s.ids : guess.has(i) ? [guess.get(i)] : [], li = el("li");
          const b = button("pickrow", null, () => { if (ds.length) toggle(ds); else { openRow = openRow === i ? -1 : i; paint(); } });
          const name = el("span", "name", s.name); name.append(el("small", "", i === mine.i ? "選んだ神社" : `ここから約${Math.max(10, Math.round(C.km(mine, s) * 100) * 10)}m`));
          b.append(el("span", "tick"), name, el("span", "who", ds.length ? ds.map(C.callName).join("・") : "祭神 未確認")); if (ds.length) pressed(b, ds); else b.setAttribute("aria-expanded", String(openRow === i));
          li.append(b);
          if (s.ids.length > 1) { const sp = el("div", "split"); s.ids.forEach(d => { const x = button("", C.callName(d), () => toggle([d])); pressed(x, [d]); sp.append(x); }); li.append(sp); }
          if (openRow === i) { li.append(el("p", "note", "由緒書きなどで分かる場合は、選んでください。")); li.append(grid(() => false, d => { guess.set(i, d); openRow = -1; if (!sel.includes(d)) toggle([d]); else paint(); })); }
          ul.append(li);
        });
        box.append(ul); if (!all) box.append(button("link", `残り${list.length - 10}社を見る`, () => { all = true; paint(); }));
        box.append(el("h3", "", "ほかの神さまを足す"));
      }
      const gr = grid(d => sel.includes(d), d => toggle([d])); gr.id = "picker"; box.append(gr);
      body.replaceChildren(box); body.scrollTop = top;
      const now = el("div", "chosen"); sel.forEach((d, k) => { const s = el("span"); s.append(window.Stage.shape(k), C.callName(d)); now.append(s); }); if (!sel.length) now.append("神さまを選んでください（4つまで）");
      const go = button("solid", "この神さまを地図に出す", () => app.setDeities(sel)); go.id = "apply"; go.disabled = !sel.length;
      const lim = el("p", "limit", note); lim.setAttribute("role", "status"); foot.replaceChildren(lim, now, go); lim.hidden = !note;
    }
    paint();
  }

  // 入口で祭神が分からなかったとき。すぐ近くの神社 → 分からないまま → 30系統 の順
  function drawUnknown(s) {
    const msg = $("pickmsg"), box = $("pickbox"), near = [], seen = new Set();
    msg.replaceChildren(el("span", "name", s.name), el("span", "", "この神社の神さまは、名前からは分かりませんでした。"));
    for (const i of C.groupOf.get(s.i) || []) for (const d of S[i].ids) if (!seen.has(d)) { seen.add(d); near.push([d, S[i]]); }
    box.replaceChildren();
    if (near.length) {
      const ul = el("ul"); ul.id = "near-gods"; near.slice(0, 6).forEach(([d, o]) => ul.append(row(C.callName(d), "", () => app.start(s, [d]), o.name)));
      box.append(el("h3", "", "すぐ近くの神社の神さまから選ぶ"), el("p", "note", "距離による推定です。隣の別の神社が混じることがあります。"), ul);
    }
    const b = button("solid", "神さまは分からないまま進む", () => app.start(s, [])); b.id = "unknown";
    box.append(b, el("h3", "", "神さまを知っている"), grid(() => false, d => app.start(s, [d]))); box.scrollTop = 0;
  }

  // ---- 共有 ----
  function shareText() {
    const t = trip, name = $("share-name").checked ? t.mine.name : "";
    if (!t.sel.length) return `地元の神社${name ? `（${name}）` : ""}から、全国の神社を地図で見渡しました。そっちの地元の神社は、どこ？`;
    const guess = t.sel.length > 1 || (t.mine.ids.includes(t.sel[0]) && t.mine.basis !== 2);
    return `私の地元の神社は、${name ? name + "で、" : ""}${C.callAll(t.sel)}でした${guess ? "（社名からの推定）" : ""}。そっちの地元は、どの神さま？`;
  }
  function drawShare() {
    const text = shareText(), q = [];
    if (trip.sel.length) q.push("d=" + trip.sel[0]); if (app.v === "b") q.push("v=b");
    const url = (C.CFG.siteUrl || location.href).split("#")[0].split("?")[0] + (q.length ? "?" + q.join("&") : ""), t = encodeURIComponent(text), u = encodeURIComponent(url);
    const touch = matchMedia("(pointer: coarse)").matches; // line.me/R/share はスマホのLINEだけ。PCは公式の共有ページ
    $("share-line").href = touch ? `https://line.me/R/share?text=${encodeURIComponent(text + "\n" + url)}` : `https://social-plugins.line.me/lineit/share?url=${u}&text=${t}`;
    $("share-x").href = `https://x.com/intent/post?text=${t}&url=${u}`; $("share-threads").href = `https://www.threads.net/intent/post?text=${t}&url=${u}`;
    $("share-text").textContent = text;
    $("share-more").hidden = !navigator.share; $("share-more").onclick = () => { C.event("share", app.v); navigator.share({ text, url }).catch(() => {}); };
  }
  $("share-name").onchange = drawShare;
  for (const id of ["share-line", "share-x", "share-threads"]) $(id).addEventListener("click", () => { $(id).classList.add("lit"); setTimeout(() => $(id).classList.remove("lit"), 300); C.event("share", app.v); });
  function openShare() {
    const home = $("share-sec"), box = $("share"); home.style.minHeight = home.offsetHeight + "px";
    openSheet("送る", { close: () => { home.append(box); home.style.minHeight = ""; } }); body.append(box);
  }

  // ---- 社務所 ----
  function draw(t) {
    trip = t; more = false; const { mine, sel, hits } = t, many = hits.length.toLocaleString();
    $("status").replaceChildren(...(sel.length ? [`${C.callAll(sel)}をまつる神社`, "（推定）", ` ${many}社`] : ["地図に載っている神社", ` ${many}社`]).map(x => { const e = el("span", "", x); e.style.display = "inline-block"; return e; }));
    $("estimate").textContent = mine.basis === 2 && sel.length === 1 && mine.ids.includes(sel[0]) ? "選んだ神社の祭神は、地図データに記載されています。ほかの神社の多くは、社名からの推定です。" : "祭神は社名からの推定です。";
    drawNear(); drawShare(); drawPopular();
    const g = C.groupOf.get(mine.i), box = $("group"); $("group-sec").hidden = !g; box.replaceChildren();
    if (g) { g.filter(i => i !== mine.i).slice(0, 4).forEach(i => box.append(row(S[i].name, S[i].ids.length ? S[i].ids.map(C.callName).join("・") : "祭神 未確認", () => openCard(S[i])))); const li = el("li"); li.append(button("link", `${g.length}社から神さまを選ぶ`, openPick)); box.append(li); }
    $("deity-now").textContent = sel.length ? `いまは、${sel.map(C.callName).join("・")}。4つまで選べます。` : "いまは、神さまは分からないまま、全国の神社を出しています。";
    const n = new Map(), rank = $("rank"); rank.replaceChildren(); for (const s of hits) if (s.pref >= 0) n.set(s.pref, (n.get(s.pref) || 0) + 1);
    [...n].sort((a, b) => b[1] - a[1]).slice(0, 5).forEach(([p, k]) => rank.append(row(D.prefs[p], `${k.toLocaleString()}社`, () => openMap({ pref: p }))));
    C.S.length && about();
  }
  function drawNear() {
    const list = $("near"); list.replaceChildren();
    trip.hits.filter(s => s !== trip.mine).map(s => [C.km(C.TOKYO, s), s]).sort((a, b) => a[0] - b[0]).slice(0, more ? 12 : 3)
      .forEach(([d, s]) => list.append(row(s.name, `${C.prefName(s)}・${C.near10(d)}`, () => openCard(s), kindsOf(s).map(k => window.DrawMap.KIND[k].mark + C.callName(trip.sel[k])).join("　"))));
    $("near-more").hidden = more;
  }
  $("near-more").onclick = () => { more = true; drawNear(); };
  function drawPopular() {
    const list = $("popular"); list.replaceChildren(); if (!trip) return;
    const top = C.connected ? trip.hits.filter(s => C.total(s.id) > 0).sort((a, b) => C.total(b.id) - C.total(a.id)).slice(0, 5) : [];
    top.forEach(s => list.append(row(s.name, `${C.prefName(s)}・${C.total(s.id).toLocaleString()}回`, () => openCard(s)))); $("popular-sec").hidden = !top.length;
  }
  function about() {
    if ($("about").childElementCount) return;
    [
      "祭神の多くは社名からの推定で、実際と違う場合があります。",
      `収録は公開地図にある${D.meta.total.toLocaleString()}社（うち祭神を判定 ${D.meta.classified.toLocaleString()}社）で、全国の全神社ではありません。データ時点 ${D.meta.date}。`,
      "参道は、東京駅と神社をまっすぐ結んだ線です。実際の道や線路ではありません。「境内・すぐ近くの神社」は、距離による推定です。",
      "氏神さまは住所で決まります。分からないときは各都道府県の神社庁に確認してください。",
      "出典：地理院タイル、© OpenStreetMap contributors、「国土数値情報（行政区域データ）」（国土交通省）を加工して作成。",
      "回数を数えるときは、神社ごとの合計と、「開いた・選んだ・着いた・送るを押した」の日ごとの合計だけを記録し、誰が使ったかは記録しません。"
    ].forEach(t => $("about").append(el("p", "", t)));
  }

  // ---- 拡大できる地図（押したときに初めて Leaflet を読む） ----
  let ready = null, map = null;
  const LEAF = "https://unpkg.com/leaflet@1.9.4/dist/leaflet";
  function library() {
    return ready || (ready = new Promise((ok, ng) => {
      const css = el("link"), js = el("script"); css.rel = "stylesheet"; css.href = LEAF + ".css"; css.integrity = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="; css.crossOrigin = "";
      js.src = LEAF + ".js"; js.integrity = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="; js.crossOrigin = ""; js.onload = ok; js.onerror = () => { ready = null; ng(); }; document.head.append(css, js);
    }));
  }
  function openMap({ at = null, pref = null, find = false } = {}) {
    openSheet(find ? "地図から神社を探す" : "拡大できる地図", { full: true, close: () => { if (map) map.remove(); map = null; } });
    const box = el("div"); box.id = "map"; box.setAttribute("role", "region"); box.setAttribute("aria-label", "神社の地図"); body.append(box);
    const wait = el("p", "msg", "地図を読み込んでいます。"); body.append(wait);
    library().then(() => { if (!box.isConnected) return; wait.remove(); build(box, at, pref, find); }).catch(() => { wait.textContent = "地図の部品を読み込めませんでした。通信を確かめて、もう一度開いてください。"; });
  }
  function build(box, at, pref, find) {
    const L = window.L, hits = find || !trip ? [] : trip.hits, mine = find || !trip ? null : trip.mine;
    map = L.map(box, { zoomControl: false, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false, zoomSnap: .25, maxZoom: 18, minZoom: 4 }); map.attributionControl.setPrefix(false);
    L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png", { minZoom: 8, maxZoom: 18, attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a>｜<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a><br>国土数値情報（国土交通省）を加工して作成' }).addTo(map);
    map.createPane("lights"); const cv = L.DomUtil.create("canvas", "", map.getPane("lights")), all = () => map.getZoom() >= 12;
    const country = () => map.fitBounds([[30.5, 129], [45.6, 146]], { animate: false, padding: [4, 4] });
    const paint = () => {
      const z = map.getSize(), r = Math.min(2, devicePixelRatio || 1); cv.width = z.x * r; cv.height = z.y * r; cv.style.width = z.x + "px"; cv.style.height = z.y + "px"; L.DomUtil.setPosition(cv, map.containerPointToLayerPoint([0, 0]));
      const c = cv.getContext("2d"), P = (a, o) => map.latLngToContainerPoint([a, o]), over = map.getZoom() < 8, B = map.getBounds().pad(.1); c.scale(r, r);
      if (over) { c.fillStyle = "#434843"; for (const [, ring] of window.JAPAN_OUTLINE) { c.beginPath(); ring.forEach(q => { const p = P(q[0], q[1]); c.lineTo(p.x, p.y); }); c.fill(); } }
      const dot = (s, rad, col, edge) => { if (!B.contains([s.lat, s.lon])) return; const p = P(s.lat, s.lon); if (edge) { c.fillStyle = edge; c.beginPath(); c.arc(p.x, p.y, rad + 2, 0, 7); c.fill(); } c.fillStyle = col; c.beginPath(); c.arc(p.x, p.y, rad, 0, 7); c.fill(); };
      if (all() || find) for (const s of S) if (s !== mine) dot(s, all() ? 5 : over ? .8 : 2, "#9aa09b");
      for (const s of hits) { const n = C.connected ? window.DrawMap.radiusOf(s.id, window.Stage.dots) : 0, k = trip.kinds(s)[0] || 0; if (over || trip.sel.length < 2) dot(s, Math.max(n, over ? 1.3 : 5), window.DrawMap.KIND[k].night, over ? "" : "#121312"); else { dot(s, 9, "#121312"); const p = P(s.lat, s.lon); if (B.contains([s.lat, s.lon])) window.DrawRoad.mark(c, k, p.x, p.y, 6.5, window.DrawMap.KIND[k].night); } }
      if (mine) dot(mine, 7, "#C93216", "#fff");
    };
    const keys = el("div"); keys.id = "mapkeys";
    const around = () => { const t = mine || (trip && trip.nearest); map.setView(t ? [t.lat, t.lon] : [C.TOKYO.lat, C.TOKYO.lon], 12, { animate: false }); };
    const k1 = button("", "全国", country), k2 = button("", mine ? "神社のまわり" : "東京駅", around); keys.append(k1, k2); body.append(keys);
    const sync = () => { k1.setAttribute("aria-pressed", String(map.getZoom() < 8)); k2.setAttribute("aria-pressed", String(map.getZoom() >= 8)); };
    const show = s => { L.popup({ autoPanPadding: [8, 60], maxWidth: 270 }).setLatLng([s.lat, s.lon]).setContent(card(s, true)).openOn(map); };
    map.on("move zoom viewreset resize", paint); map.on("zoomend", sync);
    map.on("click", e => {
      let best = null, d = 24; for (const s of all() || find && map.getZoom() >= 8 ? S : [mine, ...hits]) if (s) { const q = map.latLngToContainerPoint([s.lat, s.lon]).distanceTo(e.containerPoint); if (q < d) { d = q; best = s; } }
      if (map.getZoom() < 8) map.setView(e.latlng, 10, { animate: false }); else if (best) { show(best); window.Sound.suzu(); C.count(best, "tap", app.recount); } else if (!all()) map.setView(e.latlng, 12, { animate: false });
    });
    if (at) { map.setView([at.lat, at.lon], 14, { animate: false }); show(at); } else if (pref != null && pref >= 0) { const q = (hits.length ? hits : S).filter(s => s.pref === pref); map.fitBounds(L.latLngBounds(q.map(s => [s.lat, s.lon])), { animate: false, maxZoom: 12 }); } else country();
    sync(); paint();
  }

  // 見出しごとに、一度だけ浮き上がる
  if ("IntersectionObserver" in window) { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -6% 0px" }); document.querySelectorAll("#paper > section").forEach(s => { s.classList.add("up"); io.observe(s); }); }
  $("choose").onclick = openPick; $("openmap").onclick = () => openMap(); $("again").onclick = () => app.toEntry();

  return { init, draw, drawUnknown, drawPopular, openPick, openCard, openShare, openMap, closeSheet, row, get isOpen() { return !!shut; }, get map() { return map; } };
})();
