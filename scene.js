// 場面の表と、スクロール位置 → 画面の状態。ここだけが「順番」と「長さ」を決める。
// 状態はスクロール位置だけの関数なので、戻れば同じ画面に戻る。
window.Scene = (() => {
  "use strict";
  const { clamp, ramp, ease, mix } = window.Core || {};
  const FWD = 2.4;           // 1画面スクロールすると、前へ 2.4画面ぶん進む
  const TILT = 58;           // 参道へ降りるときの傾き（度）
  const ZOOM = 4;            // 参道と列島を行き来するときの寄り（倍）
  const LAP = true;          // 故郷が北寄りの人だけ、着いた後に列島を1周させる（酔うなら false）
  const LAP_UNDER = 45;      // 「北寄り」とみなす角度（度）
  const north = { lon0: 127.5, lon1: 145.9, lat0: 26, lat1: 45.6 };

  function make(trip, v, W, H, pc) {
    const C = window.Core, { dist, alpha, mine } = trip, D = Math.hypot(mine.gx, mine.gy), cx = W / 2;
    const f = .55 * H, YH = .24 * H, YF = .86 * H;

    // ---- 長さ（単位＝画面の高さH） ----
    const L = dist >= 60 ? Math.min(2.8, 1.9 + .75 * Math.log10(dist / 60)) : 1 + .9 * Math.sqrt(dist / 60);
    const turn = 1.2 + .6 * Math.min(1, Math.abs(alpha) / 60), Ls = v === "b" ? .8 * L : L;
    const northish = Math.abs(alpha) < LAP_UNDER, lap = LAP && northish && v !== "b";
    const table = v === "b"
      ? [["glow", .6], ["turn", turn], ["down", .5], ["road", Ls], ["arrive", 1.2]]
      : [["gate", .6], ["turn", turn], ["down", .4], ["road", Ls], ["arrive", 1.2], ["view", lap ? 2 : 1.4]];
    const per = pc ? .85 : 1;
    let from = 0;
    const list = table.map(([id, len]) => { const o = { id, from, len: len * per * H, units: len }; from += o.len; return o; });
    const total = from, by = Object.fromEntries(list.map(o => [o.id, o]));

    // ---- 列島を見る2つの向き ----
    const wide = mine.lon < north.lon0 + .3;
    const n = wide ? { ...north, lon0: 122.6, lat0: 24 } : north;
    const nx = (n.lon0 + n.lon1) / 2 - C.TOKYO.lon, ny = C.TY - (C.my(n.lat0) + C.my(n.lat1)) / 2;
    const spanX = n.lon1 - n.lon0, spanY = C.my(n.lat1) - C.my(n.lat0);
    const kN = Math.min((W - 20) / spanX, (H - 210) / spanY), midY = H / 2 - (H < 720 ? 24 : 5);
    const N = { th: 0, k: kN, ax: 0, ay: 0, x: cx - nx * kN, y: midY - ny * kN, tilt: 0 };
    const kU = .5 * H / Math.max(D, 3 / C.KM_DEG);
    const U = { th: -alpha, k: kU, ax: 0, ay: 0, x: cx, y: .8 * H, tilt: 0 };
    const mineY = .8 * H - kU * D;
    const cam = (a, b, r, q) => ({ th: mix(a.th, b.th, r), k: a.k * Math.pow(b.k / a.k, q), ax: 0, ay: 0, x: mix(a.x, b.x, q), y: mix(a.y, b.y, q), tilt: 0 });
    const descend = (e, home) => ({ th: -alpha, k: kU * Math.pow(ZOOM, e), ax: home ? mine.gx : 0, ay: home ? mine.gy : 0, x: cx, y: mix(home ? mineY : .8 * H, YF, e), tilt: TILT * e });

    // 列島の枠の中央を軸に回す。横長になったら、全体が入るまで縮める
    const fit = th => { const c = Math.abs(Math.cos(th * Math.PI / 180)), s = Math.abs(Math.sin(th * Math.PI / 180)); return Math.min(1, (W - 16) / (spanX * kN * c + spanY * kN * s)); };
    const around = (th, q) => {
      const a = -alpha * Math.PI / 180, ux = cx + (nx * Math.cos(a) - ny * Math.sin(a)) * kU, uy = .8 * H + (nx * Math.sin(a) + ny * Math.cos(a)) * kU, k = kU * Math.pow(kN / kU, q);
      return { th, k: k * mix(1, fit(th), q), ax: nx, ay: ny, x: mix(ux, cx, q), y: mix(uy, midY, q), tilt: 0 };
    };

    // ---- 参道に置くもの（zは出発点から前への距離px） ----
    const Lz = Ls * FWD * H, zOf = k => dist ? k / dist * Lz : 0;
    const step = [.5, 1, 2, 5, 10, 20, 50, 100, 200, 500].find(s => dist / s <= (dist >= 60 ? 5 : 3));
    const gates = [];
    for (let i = 1; i * step < dist * .88; i++) gates.push({ km: i * step, z: zOf(i * step), text: C.milestone(i * step) });
    const zHome = Lz + .63 * H, zName = Lz + .95 * H, zTokyo = v === "b" ? .5 * H : .14 * H;
    const half = pc ? 72 : 44;
    // 名札：線に近い順に、重ならない組だけを採る（council.md 4-3）。長さはスクロール量（H）
    const uOf = k => k / dist * Ls, named = [];
    const byOff = dist ? [...trip.line].sort((a, b) => Math.abs(a.off) - Math.abs(b.off)) : [], seen = new Set();
    for (const first of [true, false]) for (const m of byOff) { // 1巡目は25km以内の、まだ出ていない社名だけ。足りない分を2巡目で足す
      if (named.length === 7) break;
      if (named.includes(m) || first && (Math.abs(m.off) > 25 || seen.has(m.s.name))) continue;
      const u = uOf(m.km), left = m.off < 0;
      if (u * FWD < zTokyo / H + .22 || u > Ls - .12) continue; // 「東」「京」の字が消えてから読める所だけ
      if (left && gates.some(g => { const d = uOf(g.km) - u; return d <= .23 && d >= -.1; })) continue;
      if (named.some(o => Math.abs(uOf(o.km) - u) < ((o.off < 0) === left ? .23 : .1))) continue;
      named.push(m); seen.add(m.s.name);
    }
    named.sort((a, b) => a.km - b.km);
    const sea = [];
    if (dist >= 60) for (let i = 0; i < 100; i++) sea.push(!C.onLand(mine.gx * (i + .5) / 100, mine.gy * (i + .5) / 100));

    const inner = s => pc ? Math.max(72, Math.min(110, half * s + 26)) : Math.max(48, Math.min(79, half * s + 26));
    const yOf = s => YH + (YF - YH) * s;

    // ---- スクロール位置 → 状態 ----
    function at(y) {
      y = clamp(y, 0, total);
      const sc = list.find(o => y < o.from + o.len) || list[list.length - 1];
      const p = clamp((y - sc.from) / sc.len), id = sc.id;
      const st = { id, p, y, map: null, road: null, day: 0, tx: {} };
      const tx = st.tx, show = (a, b, c = 2, d = 3) => Math.min(ramp(p, a, b), 1 - ramp(p, c, d));
      const go = sc.len / per * FWD; // この場面を通して前へ進む量
      if (id === "gate") {
        st.road = { set: "gate", pos: ramp(p, 0, .84) * 1.68 * H, day: 0, o: 1 };
        st.map = { cam: N, line: 0, o: ease(ramp(p, .5, 1)), dots: v === "b" ? "all" : "none", day: 0 };
        tx.scroll = 1 - ramp(p, .42, .6); tx.who = 1 - ramp(p, .42, .6);
      } else if (id === "glow") {
        st.map = { cam: { ...N }, line: 0, o: 1, dots: "burst", day: 0 };
        tx.all = tx.who = tx.scrollb = 1 - ramp(p, .7, .95);
      } else if (id === "turn") {
        st.map = { cam: cam(N, U, ease(ramp(p, .08, .7)), ease(ramp(p, .35, .9))), line: ramp(p, .7, .9), o: 1, dots: v === "b" ? "all" : "none", day: 0 };
        tx.n0 = show(0, .06, .3, .4); tx.n1 = show(.52, .6, .97, 1); tx.n2 = show(.78, .84, .97, 1); tx.north = show(0, .06, .97, 1);
      } else if (id === "down") {
        const e = ease(p);
        st.map = { cam: descend(e, false), line: 1, o: 1 - ramp(p, .3, .8), dots: v === "b" ? "all" : "none", day: 0, stone: e };
        st.road = { set: "main", pos: (p - 1) * go, day: 0, o: 1, word: ramp(p, .75, .92) };
        tx.mid = ramp(p, .7, .95);
      } else if (id === "road") {
        st.day = ease(ramp(p, .5, .75));
        st.road = { set: "main", pos: p * Lz, day: st.day, o: 1 };
        tx.hud = ramp(p, 0, .04); tx.mid = 1 - ramp(p, .14, .2);
        st.km = p * dist;
      } else if (id === "arrive") {
        st.day = 1; st.km = dist;
        const e = 1 - ease(ramp(p, .38, .75)), o = ease(ramp(p, .4, .52));
        st.road = o < 1 ? { set: "main", pos: Lz + ramp(p, 0, .5) * .5 * go, day: 1, o: 1, word: 1 - ramp(p, .32, .37) } : null;
        st.map = { cam: descend(e, true), line: 1, o, dots: v === "b" ? "all" : "line", day: 1, stone: e };
        tx.hud = 1 - ramp(p, 0, .05); tx.here = show(.05, .1, .28, .35); tx.done = show(.7, .78);
        tx.north = ramp(p, .7, .78);
        if (v === "b") tx.send = tx.turn = ramp(p, .8, .88); else tx.count = ramp(p, .7, .78);
        if (v !== "b") tx.done = tx.count = Math.min(tx.done, 1 - ramp(p, .97, 1));
        st.free = v === "b" && p >= .8;
      } else {
        st.day = 1 - ease(ramp(p, 0, .2)); st.km = dist;
        const r = lap ? ramp(p, .05, .75) : ease(ramp(p, .05, .55)), far = alpha < 0 ? 360 : -360;
        const c = lap ? around(mix(-alpha, far, .5 * r + .5 * ease(r)), ease(ramp(p, .05, .3))) : cam(U, N, r, r);
        // 灯りの波。祭神が2つ以上なら、社数の多い神さまから順番に広げる
        const [w0, w1] = lap ? [.3, .78] : [.25, .75], k = Math.max(1, trip.sel.length), waves = [], turnOf = ramp(p, w0, w1) * k;
        trip.rank.forEach((kind, i) => { waves[kind] = 3000 * Math.pow(clamp(turnOf - i), 1.6); });
        st.map = { cam: c, line: 1, o: 1, dots: "wave", waves, lead: k > 1 && p < w1 && turnOf > 0 ? trip.rank[Math.min(k - 1, Math.floor(turnOf))] : -1, day: st.day };
        const end = lap ? .79 : .75;
        tx.lap = lap ? show(.05, .08, .22, .25) : 0; tx.all = lap ? ramp(p, .25, .3) : ramp(p, .2, .27); tx.send = tx.turn = ramp(p, end, end + .07); tx.north = 1;
        st.free = p >= end;
      }
      return st;
    }
    return { v, trip, W, H, pc, list, by, total, per, at, N, U, kN, kU, mineY, f, YH, YF, Lz, gates, named, zHome, zName, zTokyo, zOf, half, inner, yOf, sea, midY, spanX, spanY, nx, ny, wide, northish, lap, fit, units: total / per / H };
  }
  return { make, FWD };
})();
