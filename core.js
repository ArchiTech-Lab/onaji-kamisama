// データ・距離・祭神の呼び名・回数の送信。画面には触らない。
// 座標は「東京駅を0とし、経度1度を1とするメルカトルの平面」（gx＝東が正、gy＝南が正）を全体で使う。
window.Core = (() => {
  "use strict";
  const D = window.SHRINE_DATA, CFG = window.SITE_CONFIG || {};
  if (!D) return null;
  const RAD = Math.PI / 180, EARTH = 6371;
  const TOKYO = { lat: 35.681, lon: 139.767 };
  const my = a => Math.log(Math.tan(Math.PI / 4 + a * RAD / 2)) / RAD, TY = my(TOKYO.lat);
  const KM_DEG = EARTH * RAD * Math.cos(TOKYO.lat * RAD); // 東京の緯度で、平面の1が何kmか
  const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
  const ramp = (p, a, b) => clamp((p - a) / (b - a));
  const ease = p => p * p * (3 - 2 * p);
  const mix = (a, b, t) => a + (b - a) * t;

  const S = D.shrines.map(([name, lat, lon, pref, ids, basis, id], i) => ({ i, name, lat, lon, pref, ids, basis, id, gx: lon - TOKYO.lon, gy: TY - my(lat) }));
  const byId = new Map(S.map(s => [s.id, s]));
  const groupOf = new Map();
  for (const g of D.near || []) for (const i of g) groupOf.set(i, g);
  const prefName = s => D.prefs[s.pref] || "都道府県不明";

  // ---- 神さまの呼び名（council.md 4-5） ----
  const CALL = { 0: "八幡さま", 1: "お稲荷さま", 2: "天神さま", 3: "お伊勢さま", 4: "お諏訪さま", 5: "熊野の神さま", 6: "白山さま", 7: "住吉さま", 8: "春日の神さま", 14: "浅間さま", 15: "鹿島さま", 16: "香取さま", 19: "えびすさま", 25: "賀茂の神さま", 23: "徳川家康公", 24: "護国神社の神さま" };
  const dName = i => D.deities[i][0].replace(/（.*?）/g, "");
  const callName = i => CALL[i] || dName(i);
  const callAll = sel => sel.length < 3 ? sel.map(callName).join("・") : `${callName(sel[0])}ほか${sel.length - 1}つの神さま`;
  const deityText = s => s.ids.length
    ? s.ids.map(i => dName(i)).join("、") + (s.basis === 2 ? "（地図データに記載）" : "（社名からの推定）")
    : "社名からは分かりません";

  // ---- 距離 ----
  function angle(a, b) {
    const h = Math.sin((b.lat - a.lat) * RAD / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin((b.lon - a.lon) * RAD / 2) ** 2;
    return 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  const km = (a, b) => angle(a, b) * EARTH;
  // 始点から見て、何km進んだ所の、左右何kmにあるか（右が正）
  function onRoad(from, to) {
    const bearing = (a, b) => {
      const d = (b.lon - a.lon) * RAD;
      return Math.atan2(Math.sin(d) * Math.cos(b.lat * RAD), Math.cos(a.lat * RAD) * Math.sin(b.lat * RAD) - Math.sin(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos(d));
    };
    const base = bearing(from, to);
    return s => {
      const d = angle(from, s), t = bearing(from, s) - base;
      return { km: Math.atan2(Math.sin(d) * Math.cos(t), Math.cos(d)) * EARTH, off: Math.asin(Math.sin(d) * Math.sin(t)) * EARTH };
    };
  }
  const near10 = m => (m < .995 ? Math.max(10, Math.round(m * 100) * 10) + "m" : m < 10 ? m.toFixed(1) + "km" : Math.round(m).toLocaleString() + "km");
  function kanji(n) {
    const K = "〇一二三四五六七八九", part = (d, u) => d ? (d > 1 ? K[d] : "") + u : "";
    return part(Math.floor(n / 1000), "千") + part(Math.floor(n / 100) % 10, "百") + part(Math.floor(n / 10) % 10, "十") + (n % 10 ? K[n % 10] : "");
  }
  const milestone = k => k < 1 ? kanji(k * 1000) + "メートル" : kanji(k) + "キロ";

  // ---- 選んだ神社と神さまから、道のりに要るものを全部そろえる ----
  // sel＝祭神番号（最大4）。空なら「神さまは分からないまま」＝収録の全神社
  function trip(mine, sel) {
    const dist = km(TOKYO, mine), tiny = dist < .3;
    const alpha = tiny ? 0 : Math.atan2(mine.gx, -mine.gy) / RAD;
    const side = clamp(dist / 4, 2, 50), at = onRoad(TOKYO, mine);
    const hits = sel.length ? S.filter(s => s.ids.some(i => sel.includes(i))) : S;
    const line = [];
    let nearest = null, best = Infinity;
    for (const s of hits) {
      if (s === mine) continue;
      const d = km(TOKYO, s);
      if (d < best) { best = d; nearest = s; }
      if (tiny) continue;
      const p = at(s);
      if (p.km > 0 && p.km < dist && Math.abs(p.off) <= side) line.push({ s, km: p.km, off: p.off });
    }
    line.sort((a, b) => a.km - b.km);
    const inLine = new Set(line.map(n => n.s));
    // 灯す順：氏神さまから近い順
    const reach = new Map(hits.map(s => [s, km(mine, s)]));
    const order = [...hits].sort((a, b) => reach.get(a) - reach.get(b));
    const keys = Float64Array.from(order, s => reach.get(s));
    const kinds = s => sel.length ? sel.map((d, k) => s.ids.includes(d) ? k : -1).filter(k => k >= 0) : [0];
    // 社数の多い神さまから順（少ない神さまを上に描く）
    const sizes = (sel.length ? sel : [0]).map(d => sel.length ? hits.filter(s => s.ids.includes(d)).length : hits.length);
    const rank = sizes.map((_, k) => k).sort((a, b) => sizes[b] - sizes[a]), orderKinds = order.map(kinds);
    return { sizes, rank, orderKinds, mine, sel, dist, tiny, alpha, side, at, hits, line, inLine, order, keys, kinds, nearest, nearestKm: best, close: dist < 60 };
  }

  // ---- 海の上か（県の輪郭の外か） ----
  const LAND = (window.JAPAN_OUTLINE || []).map(([, r]) => {
    const pts = r.map(q => [q[1] - TOKYO.lon, TY - my(q[0])]), xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
    return { pts, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  });
  function onLand(x, y) {
    let r = false;
    for (const { pts, box } of LAND) {
      if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) continue;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++)
        if ((pts[i][1] > y) !== (pts[j][1] > y) && x < (pts[j][0] - pts[i][0]) * (y - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) r = !r;
    }
    return r;
  }

  // ---- 回数（apiBase が空なら何も送らない） ----
  const api = String(CFG.apiBase || "").replace(/\/+$/, "");
  const counts = {}, sent = new Set(), said = new Set();
  let connected = false;
  const post = (path, body) => fetch(api + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true });
  function count(s, kind, after) { // 同じ端末では、同じ神社・同じ種類を1日1回だけ
    if (!api || !s) return;
    const day = new Date().toLocaleDateString("sv-SE"), key = kind + ":" + s.id;
    let store = { day, keys: [] };
    try { const v = JSON.parse(localStorage.getItem("hatsumode-sent")); if (v && v.day === day && Array.isArray(v.keys)) store = v; } catch (e) { /* 使えない環境 */ }
    if (sent.has(day + key) || store.keys.includes(key)) return;
    sent.add(day + key);
    post("/v1/count", { id: s.id, kind }).then(r => {
      if (!r.ok) return;
      store.keys.push(key);
      try { localStorage.setItem("hatsumode-sent", JSON.stringify(store)); } catch (e) { /* 同上 */ }
      if (!connected) return;
      const c = counts[s.id] || (counts[s.id] = [0, 0]);
      c[kind === "search" ? 0 : 1]++;
      after();
    }).catch(() => {});
  }
  function load(after) {
    if (!api) return;
    fetch(api + "/v1/counts").then(r => r.ok ? r.json() : Promise.reject()).then(j => {
      if (!j || typeof j.counts !== "object") return;
      for (const [id, v] of Object.entries(j.counts)) if (byId.has(id) && Array.isArray(v)) counts[id] = [Number(v[0]) || 0, Number(v[1]) || 0];
      connected = true;
      after();
    }).catch(() => {});
  }
  function event(name, v) { // 開いた・選んだ・着いた・送った。1回の読み込みで各1回だけ
    if (!api || said.has(name)) return;
    said.add(name);
    post("/v1/event", { name, v }).catch(() => {});
  }
  const total = id => counts[id] ? counts[id][0] + counts[id][1] : 0;

  return { D, S, CFG, byId, groupOf, TOKYO, KM_DEG, LAND, onLand, prefName, dName, callName, callAll, deityText, km, onRoad, near10, kanji, milestone, trip, count, load, event, total, counts, my, TY, clamp, ramp, ease, mix, get connected() { return connected; } };
})();
