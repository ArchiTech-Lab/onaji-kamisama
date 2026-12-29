// 列島の絵。毎回描く（1枚に焼くと重く、寄るとぼけるため）。
// 真上から見る間は変形だけで済ませ、参道へ降りる間は、点を1つずつ奥行きのある位置に計算する。
window.DrawMap = (() => {
  "use strict";
  const C = window.Core, RAD = Math.PI / 180;
  if (!C) return null;
  const { clamp, ramp, mix } = C;

  const hex = h => h[0] === "#" ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : h.match(/\d+/g).map(Number);
  const blend = (a, b, t) => { const p = hex(a), q = hex(b); return `rgb(${p.map((v, i) => Math.round(mix(v, q[i], t))).join(",")})`; };
  // 祭神は色だけに頼らず、形でも分ける（●◇＋△）
  const KIND = [
    { mark: "●", night: "#F2F4F2", day: "#121312" }, { mark: "◇", night: "#F2793A", day: "#9E4310" },
    { mark: "＋", night: "#7CC4CF", day: "#0F5C66" }, { mark: "△", night: "#B9D36C", day: "#4E6410" }
  ];

  function pathOf(gap) { // gap より細かい点は1つにまとめ、県境を消して海岸線だけにする（点が半分になり、県境のすき間も出ない）
    const p = new Path2D(), rings = [], rep = new Map(), next = new Map();
    const at = q => { if (!gap) return q; const k = Math.round(q[0] / gap) * 1e5 + Math.round(q[1] / gap); if (!rep.has(k)) rep.set(k, q); return rep.get(k); };
    for (const { pts } of C.LAND) {
      const r = [];
      for (const q of pts) { const a = at(q), n = r.length; if (a === r[n - 1]) continue; if (n > 1 && a === r[n - 2]) r.pop(); else r.push(a); }
      if (r.length < 3) continue;
      if (!gap) { rings.push({ pts: r }); continue; }
      r.forEach((a, i) => { // となりの県が逆向きに通る辺は、県境なので両方とも消す
        const b = r[(i + 1) % r.length], back = next.get(b), j = back ? back.indexOf(a) : -1;
        if (j >= 0) back.splice(j, 1); else if (next.has(a)) next.get(a).push(b); else next.set(a, [b]);
      });
    }
    for (const [a, to] of next) while (to.length) { // 残った辺をつないで、閉じた輪にする
      const r = [a]; let q = to.pop();
      while (q !== a) { r.push(q); q = next.get(q).pop(); }
      if (r.length > 2) rings.push({ pts: r });
    }
    for (const { pts } of rings) { pts.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); p.closePath(); }
    return { p, rings };
  }
  const lands = {}, land = gap => lands[gap] || (lands[gap] = pathOf(gap));

  // 灯りの並び（氏神さまから近い順）。動いている間に使う間引き版も作る
  function dots(trip) {
    const kinds = trip.sel.length || 1, sets = [];
    for (let k = 0; k < kinds; k++) {
      const all = [], thin = [], few = [], seen = new Set(), wide = new Set();
      trip.order.forEach((s, i) => {
        if (trip.sel.length && !s.ids.includes(trip.sel[k])) return;
        const o = { x: s.gx, y: s.gy, key: trip.keys[i], line: trip.inLine.has(s), s };
        all.push(o);
        const cell = Math.round(s.gx * 10) * 1e4 + Math.round(s.gy * 10);
        if (!seen.has(cell) || o.line) { seen.add(cell); thin.push(o); }
        const c2 = Math.round(s.gx * 6) * 1e4 + Math.round(s.gy * 6); // 全国が入る縮尺では1マス約3px＝灯り1つの大きさ
        if (!wide.has(c2) || o.line) { wide.add(c2); few.push(o); }
      });
      sets.push({ all, thin, few });
    }
    let max = 20;
    for (const s of trip.hits) max = Math.max(max, C.total(s.id));
    return { sets, max, many: trip.hits.length, kinds };
  }
  // 灯りの半径（px）。回数につながっていないときは一律
  function radiusOf(id, d, pc) {
    if (C.connected) return .6 + 6.4 * Math.sqrt(C.total(id) / d.max);
    return d.many > 9000 ? .7 : d.many > 1500 && !pc ? 1 : 1.35;
  }

  function projector(m) {
    const th = m.th * RAD, cs = Math.cos(th) * m.k, sn = Math.sin(th) * m.k;
    if (m.tilt < .01) return (x, y, o) => { x -= m.ax; y -= m.ay; o[0] = m.x + x * cs - y * sn; o[1] = m.y + x * sn + y * cs; o[2] = 1; return o; };
    const c = Math.cos(m.tilt * RAD), s = Math.sin(m.tilt * RAD) / (1.2 * m.H);
    return (x, y, o) => {
      x -= m.ax; y -= m.ay;
      const v = x * sn + y * cs, w = Math.max(.12, 1 - v * s);
      o[0] = m.x + (x * cs - y * sn) / w; o[1] = m.y + v * c / w; o[2] = 1 / w; return o;
    };
  }

  const FONT = '"Zen Kaku Gothic New", "Hiragino Sans", Meiryo, sans-serif';
  function label(c, text, x, y, day, a, right) {
    if (a <= .01) return null;
    c.save(); c.globalAlpha *= a; c.font = "700 16px " + FONT; c.lineJoin = "round"; c.lineWidth = 5;
    const w = c.measureText(text).width, X = right ? x : x - w;
    c.strokeStyle = day ? "#F2F4F2" : "#121312"; c.fillStyle = day ? "#121312" : "#F2F4F2";
    c.strokeText(text, X, y + 6); c.fillText(text, X, y + 6); c.restore();
    return [X, y - 10, X + w, y + 12, text];
  }
  function ball(c, x, y, r, inner, ring) { c.fillStyle = ring; c.beginPath(); c.arc(x, y, r + 3, 0, 7); c.fill(); c.fillStyle = inner; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }

  // o = { ratio, low, still, h(画面の高さ), burst(0〜1), turn(指で回した角度), dim(残す形の番号), dots }
  function draw(c, sc, m, o) {
    const { W, H, trip } = sc, day = m.day, dark = day < .5;
    let cam = m.cam;
    if (o.turn) cam = turned(sc, cam, o.turn);
    cam = { ...cam, H };
    const R = o.ratio, P = projector(cam), q = [0, 0, 1];
    c.setTransform(R, 0, 0, R, 0, 0);
    const sea = blend("#121312", "#E6EAE8", day);
    // 30km未満の故郷：輪郭の粗さが見える縮尺では陸を消し、代わりに東京駅からの輪を出す
    const deep = ramp(Math.min(cam.k, sc.kU), 800, 2000);
    const base = blend("#434843", "#BAC2BF", day), land1 = deep ? blend(base, sea, deep) : base;
    c.globalAlpha = 1; c.fillStyle = sea; c.fillRect(0, 0, W, o.h);
    c.fillStyle = c.strokeStyle = land1;
    const L = land(o.low > 1 && !o.still && cam.k < 140 ? cam.k < 60 ? .07 : .055 : o.low || cam.tilt > .01 ? .04 : 0);
    if (cam.tilt < .01) {
      const th = cam.th * RAD, cs = Math.cos(th) * cam.k * R, sn = Math.sin(th) * cam.k * R;
      const E = cam.x * R - cam.ax * cs + cam.ay * sn, F = cam.y * R - cam.ax * sn - cam.ay * cs;
      if (!o.low && deep < .4) { // 切り絵のように、陸の下に影を1枚敷く
        c.setTransform(cs, sn, -sn, cs, E + 2.5 * R, F + 4 * R);
        c.fillStyle = blend("#070807", "#C9D0CD", day); c.fill(land(.04).p);
      }
      c.setTransform(cs, sn, -sn, cs, E, F); c.fillStyle = land1; c.fill(L.p);
      if (o.still || cam.k > 200) { c.strokeStyle = land1; c.lineWidth = Math.max(.8 / cam.k, cam.k > 200 ? .014 : 0); c.stroke(L.p); } // 県境のすき間を埋める
      const cross = 1 - Math.abs(day - .5) / .32; // 夜と朝の入れ替わりで陸と海が同じ灰色になる間は、海岸を線で示す
      if (cross > 0) { c.strokeStyle = `rgba(242,244,242,${(cross * .75).toFixed(2)})`; c.lineWidth = 1 / cam.k; c.stroke(L.p); }
      c.setTransform(R, 0, 0, R, 0, 0);
    } else {
      c.beginPath();
      const buf = [];
      for (const { pts } of L.rings) { // 画面にかからない島や県は描かない
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; buf.length = 0;
        for (let i = 0; i < pts.length; i++) { P(pts[i][0], pts[i][1], q); const x = q[0], y = q[1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; buf.push(x, y); }
        if (x1 < -16 || x0 > W + 16 || y1 < -16 || y0 > o.h + 16) continue;
        c.moveTo(buf[0], buf[1]); for (let i = 2; i < buf.length; i += 2) c.lineTo(buf[i], buf[i + 1]);
        c.closePath();
      }
      c.fill(); if (o.still) { c.lineWidth = 3; c.stroke(); } // 止まったときに、残った細いすき間を埋める
    }
    const ringA = deep;
    if (ringA > .01 && cam.tilt < .01) {
      P(0, 0, q); const [x0, y0] = q; c.strokeStyle = dark ? "#8b918c" : "#737a76"; c.lineWidth = 1; c.globalAlpha = ringA;
      for (const k of [1, 5, 10]) {
        const r = k / C.KM_DEG * cam.k; if (r < 26 || r > H * 1.4) continue;
        c.beginPath(); c.arc(x0, y0, r, 0, 7); c.stroke();
        const lx = x0 - r * .8, ly = y0 - r * .6; if (lx > 50) label(c, k + "km", lx, ly, !dark, 1, false);
      }
      c.globalAlpha = 1;
    }
    drawDots(c, sc, m, o, cam, P, dark);
    return marks(c, sc, m, o, cam, P, dark, sea);
  }

  function drawDots(c, sc, m, o, cam, P, dark) {
    const d = o.dots; if (m.dots === "none" || !d) return;
    const burst = m.dots === "burst" ? 3000 * Math.pow(o.burst, 1.6) : Infinity;
    const onlyLine = m.dots === "line" || o.low > 1 && !o.still && m.o < .75, far = sc.trip.dist + 60, q = [0, 0, 1], { W } = sc, grow = Math.pow(clamp(cam.k / sc.kN, 1, 40), .3);
    const base = radiusOf("", d, sc.pc) * grow, vary = C.connected, shapes = d.kinds > 1;
    for (const k of sc.trip.rank) { // 社数の多い神さまから描き、少ない神さまを上に重ねる
      const set = d.sets[k], limit = m.dots === "wave" ? m.waves[k] : burst, crowd = set.all.length > 1000;
      const list = o.still ? set.all : o.low > 1 && d.many > 1500 ? (cam.k < 40 ? set.few : set.thin) : d.many > 9000 ? set.thin : set.all, col = dark ? KIND[k].night : KIND[k].day;
      const al = (o.dim != null ? (o.dim === k ? 1 : .25) : m.lead != null && m.lead >= 0 && m.lead !== k ? .3 : shapes && crowd ? .7 : 1) * (o.fresh && o.fresh.ks.includes(k) ? o.fresh.a : 1);
      c.globalAlpha = al; c.fillStyle = c.strokeStyle = col; c.lineWidth = crowd ? 1 : 1.5;
      const open = shapes && (k === 1 || k === 3);
      if (shapes || o.still) c.beginPath();
      for (let i = 0; i < list.length; i++) {
        const a = list[i];
        if (onlyLine ? !a.line : a.key > limit && !(a.line && m.dots === "wave")) { if (a.key > limit && a.key > far) break; continue; }
        P(a.x, a.y, q);
        const x = q[0], y = q[1];
        if (x < -9 || y < -9 || x > W + 9 || y > o.h + 9) continue;
        let r = (vary ? radiusOf(a.s.id, d) * grow : base) * Math.min(3, q[2]);
        if (limit < 2990 && a.key > limit - 60) r *= 1.8; // 広がる波の縁
        if (vary && r > 2.4 && dark) { c.globalAlpha *= .8; c.drawImage(glow(), x - r * 3, y - r * 3, r * 6, r * 6); c.globalAlpha = al; }
        if (!shapes) {
          if (o.still) { c.moveTo(x + r, y); c.arc(x, y, r, 0, 6.2832); } else c.fillRect(x - r, y - r, r * 2, r * 2);
          continue;
        }
        r = vary ? Math.max(r, 1.2) * 1.5 : (crowd ? 1.5 : 2.5) * grow * Math.min(3, q[2]) * (r > base * 1.5 ? 1.5 : 1);
        if (k === 0) { c.moveTo(x + r * .8, y); c.arc(x, y, r * .8, 0, 6.2832); }
        else if (k === 1) { c.moveTo(x, y - r * 1.2); c.lineTo(x + r * 1.2, y); c.lineTo(x, y + r * 1.2); c.lineTo(x - r * 1.2, y); c.closePath(); }
        else if (k === 2) { c.rect(x - r, y - r * .32, r * 2, r * .64); c.rect(x - r * .32, y - r, r * .64, r * 2); }
        else { c.moveTo(x, y - r * 1.1); c.lineTo(x + r, y + r * .8); c.lineTo(x - r, y + r * .8); c.closePath(); }
      }
      if (open) c.stroke(); else if (shapes || o.still) c.fill();
    }
    c.globalAlpha = 1;
  }

  let glowTile = null;
  function glow() {
    if (glowTile) return glowTile;
    glowTile = document.createElement("canvas"); glowTile.width = glowTile.height = 96;
    const x = glowTile.getContext("2d"), g = x.createRadialGradient(48, 48, 2, 48, 48, 48);
    g.addColorStop(0, "rgba(255,196,130,.95)"); g.addColorStop(.3, "rgba(242,133,66,.5)"); g.addColorStop(1, "rgba(242,121,58,0)");
    x.fillStyle = g; x.fillRect(0, 0, 96, 96);
    return glowTile;
  }

  function marks(c, sc, m, o, cam, P, dark, sea) {
    const { trip, W, H } = sc, t = P(0, 0, [0, 0, 1]), h = P(trip.mine.gx, trip.mine.gy, [0, 0, 1]), out = [];
    const e = m.stone || 0, ink = dark ? "#FF5B35" : "#C93216", edge = dark ? "#121312" : "#F2F4F2";
    if (m.line > 0 && !trip.tiny) {
      if (e > .001) { // 線が石畳になる：寄っている間は石の白、細くなってから朱へ
        const at = (k, w) => { const p = P(trip.mine.gx * k, trip.mine.gy * k, [0, 0, 1]), z = w * p[2] / 2; return [p[0] - z, p[1], p[0] + z]; };
        const w = mix(4, 24, ramp(e, .12, .8)), a = at(-.4 * ramp(e, 0, .1), w), b = at(1, w), white = ramp(w, 5, 8);
        c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(b[2], b[1]); c.lineTo(a[2], a[1]); c.closePath();
        c.lineJoin = "round"; c.lineWidth = mix(4, 2, white); c.strokeStyle = blend(edge, dark ? "#121312" : "#BAC2BF", white); c.stroke();
        c.fillStyle = blend(ink, "#FAFBFA", white); c.fill();
      } else {
        const x = mix(t[0], h[0], m.line), y = mix(t[1], h[1], m.line);
        for (const [col, w] of [[edge, 8], [ink, 4]]) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = "round"; c.beginPath(); c.moveTo(t[0], t[1]); c.lineTo(x, y); c.stroke(); }
      }
    }
    const a = 1 - ramp(e, .82, .97);
    if (dark) { c.globalAlpha = .8 * a; c.drawImage(glow(), h[0] - 34, h[1] - 34, 68, 68); c.globalAlpha = 1; }
    if (a > .01) {
      c.globalAlpha = a;
      ball(c, t[0], t[1], 5, "#121312", "#F2F4F2"); ball(c, h[0], h[1], 6, "#C93216", "#FFFFFF");
      const up = Math.abs(h[0] - W / 2) < 30 && Math.abs(t[0] - W / 2) < 30; // 故郷が上：正中を空けて左右へ
      c.font = "700 16px " + FONT;
      // 地名は、いつもの側 → 反対側の順に、文字の板・もう1つの地名・画面の端に当たらない所へ置く。どちらも当たる間は出さない
      const hit = (x0, y0, x1, y1) => x0 < 2 || x1 > W - 2 || [...(o.blocks || []), ...out].some(b => x0 < b[2] + 4 && b[0] < x1 + 4 && y0 < b[3] + 2 && b[1] < y1 + 2);
      const put = (p, text, right) => {
        const gap = up ? 47 : 18, w = c.measureText(text).width;
        for (const side of [right, !right]) {
          const x = up ? W / 2 + (side ? gap : -gap) : p[0] + (side ? gap : -gap), x0 = side ? x : x - w;
          if (hit(x0, p[1] - 10, x0 + w, p[1] + 12)) continue;
          out.push(label(c, text, x, p[1], !dark, 1, side)); return;
        }
      };
      const room = h[0] + 90 < W, west = h[0] < t[0];
      put(h, trip.tiny ? "東京駅のすぐそば" : "氏神さま", up || h[1] < .3 * H ? true : west ? h[0] < 130 && h[1] > H * .7 || h[0] < 76 : room);
      put(t, "東京駅", up ? false : !(Math.hypot(h[0] - t[0], h[1] - t[1]) < 60 && !west));
      c.globalAlpha = 1;
    }
    return { tokyo: t, home: h, labels: out, cam };
  }

  // 指で回したぶん：画面の中央を軸に回し、横長になったら全体が入るまで縮める
  function turned(sc, cam, add) {
    const { W, H } = sc, cx = W / 2, cy = sc.v === "b" ? .55 * H : sc.midY;
    const z = sc.v === "b" ? 1 : sc.fit(cam.th + add) / sc.fit(cam.th), a = add * RAD, x = (cam.x - cx) * z, y = (cam.y - cy) * z;
    return { ...cam, th: cam.th + add, k: cam.k * z, x: cx + x * Math.cos(a) - y * Math.sin(a), y: cy + x * Math.sin(a) + y * Math.cos(a) };
  }

  // 全国の図で、押した所にいちばん近い神社
  function pick(sc, m, o, x, y, far) {
    let cam = m.cam; if (o.turn) cam = turned(sc, cam, o.turn);
    const P = projector({ ...cam, H: sc.H }), q = [0, 0, 1]; let best = null, d = far;
    for (const s of [sc.trip.mine, ...sc.trip.hits]) { P(s.gx, s.gy, q); const e = Math.hypot(q[0] - x, q[1] - y); if (e < d) { d = e; best = s; } }
    return best;
  }

  return { draw, dots, pick, glow, blend, radiusOf, KIND };
})();
