// 参道の絵。目の高さから見た奥行きのある道。前方の距離 z の物は s=f/(f+z) の大きさになる。
// 色は t（0＝夜、1＝朝）だけで決まる。
window.DrawRoad = (() => {
  "use strict";
  const C = window.Core, M = window.DrawMap;
  if (!C) return null;
  const { clamp, ramp, mix } = C, { blend, glow, KIND } = M;
  const SERIF = '"Shippori Mincho B1", "Hiragino Mincho ProN", "Yu Mincho", serif';
  const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // 杉の木立（影絵）。幅1・高さ1の中に描く。下の35%は枝の無い幹、先は少し丸い
  const [trees, treesFar, treesLite] = [22, 9, 5].map(n => [3, 11, 29].map(sd => { // 遠くの小さい木は、粗い形で足りる
    const r = rng(sd * 7919), p = new Path2D(), side = d => {
      const out = [];
      for (let i = 0; i <= n; i++) {
        const y = i / n, w = .1 + .36 * Math.pow(Math.sin(Math.PI * (.1 + y * .72)), .8) * (.9 + r() * .2), Y = -.985 + y * .645;
        out.push([d * w * (.93 + r() * .14), Y + .012 + r() * .008], [d * w * (.74 + r() * .08), Y + .004]);
      }
      return out;
    };
    p.moveTo(-.05, -.996); p.quadraticCurveTo(0, -1.006, .05, -.996);
    side(1).forEach(q => p.lineTo(q[0], q[1]));
    p.lineTo(.075, -.33); p.lineTo(.085, -.03); p.lineTo(.13, .003); p.lineTo(-.13, .003); p.lineTo(-.085, -.03); p.lineTo(-.075, -.33);
    side(-1).reverse().forEach(q => p.lineTo(q[0], q[1]));
    p.closePath();
    return p;
  }));
  // 遠くの山なみ（幅1あたり）
  const ridge = (sd, n) => {
    const r = rng(sd), a = [r() * 6, r() * 6, r() * 6];
    return Array.from({ length: n + 1 }, (_, i) => { const x = i / n * 6.283; return .5 + .28 * Math.sin(x * 1.3 + a[0]) + .16 * Math.sin(x * 3.1 + a[1]) + .07 * Math.sin(x * 7.3 + a[2]); });
  };
  const hills = [ridge(5, 60), ridge(17, 60)];

  // 到着の県名。2字は左右に1字ずつ、3字は右に縦書きで、左に神社名
  function arrival(trip) {
    const full = C.prefName(trip.mine), p = full === "北海道" ? full : full.replace(/[都府県]$/, "");
    if (full === "東京都") return { l: "氏", r: "神" };
    if (p.length === 2) return { l: p[0], r: p[1] };
    return { l: trip.mine.name.length <= 9 ? trip.mine.name : "氏神", r: p };
  }

  // 道に置くものを、奥から順に並べておく
  function build(sc) {
    const { H, pc, Lz, trip } = sc, r = rng(20261), q = H / 844;
    const wood = to => {
      const out = [];
      for (let z = -.2 * H; z < to; z += .2 * H) for (const side of [-1, 1])
        out.push({ type: "tree", z: z + r() * .14 * H, x: side * ((pc ? 430 : 372) + r() * (pc ? 480 : 230)) * q, w: (110 + r() * 60) * q, h: (1000 + r() * 400) * (pc ? 1.15 : 1) * q, n: Math.floor(r() * 3) });
      return out;
    };
    const main = wood(Lz + 3.2 * H), gate = [{ type: "torii", z: 1.41 * H, rope: true }, ...wood(4.4 * H)];
    const cap = Math.max(1, trip.line.length / 400), named = new Set(sc.named.map(n => n.s));
    for (let i = 0; i < trip.line.length; i += cap) { // 小さな灯り（多くても400個）
      const n = trip.line[Math.floor(i)];
      if (named.has(n.s)) continue;
      main.push({ type: "small", z: sc.zOf(n.km), x: Math.sign(n.off || 1) * (sc.half + 22 + Math.abs(n.off) / trip.side * (pc ? 520 : 230)), up: 6 + r() * 40, k: trip.kinds(n.s)[0] || 0 });
    }
    for (const n of sc.named) main.push({ type: "lamp", z: sc.zOf(n.km), n, side: n.off < 0 ? -1 : 1, kinds: trip.kinds(n.s) });
    for (const g of sc.gates) main.push({ type: "torii", z: g.z });
    main.push({ type: "torii", z: sc.zHome, rope: true });
    if (sc.v === "b") main.push({ type: "torii", z: .16 * H, rope: true });
    main.push({ type: "word", z: sc.zTokyo, l: "東", r: "京" }, { type: "word", z: sc.zName, ...arrival(trip) });
    main.sort((a, b) => b.z - a.z); gate.sort((a, b) => b.z - a.z);
    const specks = Array.from({ length: 900 }, () => ({ z: r() * 3 * H, x: (sc.half + 6 + Math.pow(r(), 1.3) * (pc ? 1500 : 900)) * (r() < .5 ? -1 : 1), d: 2 + r() * 3, a: Math.floor(r() * 3) }));
    const slabs = [];
    let loop = 0;
    while (loop < 3 * H) { const h = 46 + r() * 40; slabs.push({ z: loop, h, c: r() }); loop += h; }
    return { main, gate, specks, slabs, loop };
  }

  // 明神鳥居。正面から見た形。x＝中央、y＝足元、s＝大きさ、fog＝近さ（0は霞の中）
  function torii(c, sc, x, y, s, fog, t, rope, lite) {
    const q = sc.H / 844 * s, w = 520 * q, h = 690 * q, r = 25 * q, over = 170 * q;
    const back = blend("#141615", "#DDE3E1", t), tint = (a, b) => blend(back, blend(a, b, t), fog);
    const red = tint("#B02D14", "#C93216"), lit = tint("#D8472A", "#E4593B"), shade = tint("#6E1B0C", "#96240F"), ink = tint("#121312", "#121312");
    const top = y - h, L = x - w / 2, Rr = x + w / 2, lean = 16 * q;
    const quad = (fill, ...p) => { c.fillStyle = fill; c.beginPath(); p.forEach((v, i) => i ? c.lineTo(v[0], v[1]) : c.moveTo(v[0], v[1])); c.fill(); };
    for (const [bx, d] of [[L, 1], [Rr, -1]]) { // 柱（内へわずかに傾け、丸みを陰影で出す）
      const tx = bx + d * lean, g = c.createLinearGradient(bx - r, 0, bx + r, 0);
      g.addColorStop(0, shade); g.addColorStop(.3, lit); g.addColorStop(.62, red); g.addColorStop(1, shade);
      quad(g, [bx - r, y], [tx - r * .86, top + 70 * q], [tx + r * .86, top + 70 * q], [bx + r, y]);
      quad(ink, [bx - r * 1.12, y + 2 * q], [bx + d * q - r * 1.12, y - 58 * q], [bx + d * q + r * 1.12, y - 58 * q], [bx + r * 1.12, y + 2 * q]);
    }
    const plain = lite > 1 && s < .5, ny = top + 176 * q, nh = 36 * q; // 貫と楔
    c.fillStyle = red; c.fillRect(L - 66 * q, ny, w + 132 * q, nh);
    if (!plain) { c.fillStyle = shade; c.fillRect(L - 66 * q, ny + nh * .72, w + 132 * q, nh * .28);
    for (const bx of [L + lean * .7, Rr - lean * .7]) { c.fillRect(bx - r - 13 * q, ny - 11 * q, 13 * q, nh + 14 * q); c.fillRect(bx + r, ny - 11 * q, 13 * q, nh + 14 * q); } }
    c.fillStyle = red; c.fillRect(x - 25 * q, top + 92 * q, 50 * q, 86 * q); // 額束（文字は入れない）
    c.fillStyle = shade; c.fillRect(x - 25 * q, top + 92 * q, 6 * q, 86 * q);
    const beam = (y0, y1, out, rise, fill) => { // 島木と笠木（端が反り上がる）
      const a = L - out, b = Rr + out;
      c.fillStyle = fill; c.beginPath();
      c.moveTo(a - 9 * q, y0 - rise); c.quadraticCurveTo(a + out * .9, y0, x, y0); c.quadraticCurveTo(b - out * .9, y0, b + 9 * q, y0 - rise);
      c.lineTo(b, y1 - rise); c.quadraticCurveTo(b - out * .9, y1, x, y1); c.quadraticCurveTo(a + out * .9, y1, a, y1 - rise); c.fill();
    };
    beam(top + 46 * q, top + 96 * q, over - 18 * q, 25 * q, red);
    beam(top + 82 * q, top + 96 * q, over - 20 * q, 25 * q, shade);
    beam(top + 12 * q, top + 50 * q, over, 30 * q, lit);
    beam(top, top + 15 * q, over + 6 * q, 32 * q, ink);
    if (rope && s > .2) shimenawa(c, q, L + r + 6 * q, Rr - r - 6 * q, ny + nh + 8 * q, tint);
  }

  // 注連縄と紙垂。正中には下げない
  function shimenawa(c, q, x0, x1, y0, tint) {
    const sag = 34 * q, yy = k => y0 + sag * 4 * k * (1 - k);
    c.lineCap = "round"; c.strokeStyle = tint("#9A8D6A", "#CDBE93"); c.lineWidth = 17 * q;
    c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2, y0 + sag * 2, x1, y0); c.stroke();
    c.strokeStyle = tint("#5C5237", "#8D7F57"); c.lineWidth = Math.max(.6, 2.6 * q); c.beginPath();
    for (let i = 1; i < 26; i++) { const k = i / 26, X = mix(x0, x1, k), Y = yy(k); c.moveTo(X - 7 * q, Y + 8 * q); c.lineTo(X + 7 * q, Y - 8 * q); }
    c.stroke();
    c.fillStyle = tint("#D9DDDA", "#FFFFFF"); c.strokeStyle = tint("#5a5f5b", "#A9B0AC"); c.lineWidth = Math.max(.5, 1.2 * q);
    for (const k of [.14, .34, .66, .86]) {
      const X = mix(x0, x1, k), Y = yy(k) + 7 * q, a = 21 * q, b = 27 * q;
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        const o = X + (i % 2 ? .55 : -.1) * a * (k < .5 ? 1 : -1), Z = Y + i * b * .84;
        c.moveTo(o - a / 2, Z); c.lineTo(o + a / 2, Z - 5 * q); c.lineTo(o + a / 2, Z + b - 5 * q); c.lineTo(o - a / 2, Z + b); c.closePath();
      }
      c.fill(); c.stroke();
    }
  }

  function mark(c, k, x, y, r, col) { // 祭神の形（●◇＋△）
    c.fillStyle = c.strokeStyle = col; c.lineWidth = Math.max(1.5, r * .34); c.lineCap = "butt"; c.lineJoin = "miter"; c.beginPath();
    if (k === 0) { c.arc(x, y, r * .8, 0, 7); c.fill(); return; }
    if (k === 1) { c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); }
    else if (k === 2) { c.moveTo(x - r, y); c.lineTo(x + r, y); c.moveTo(x, y - r); c.lineTo(x, y + r); }
    else { c.moveTo(x, y - r); c.lineTo(x + r, y + r * .75); c.lineTo(x - r, y + r * .75); c.closePath(); }
    c.stroke();
  }

  function backdrop(c, sc, t, bottom) { // 空・山なみ・地面
    const { W, H, YH } = sc, q = H / 844, grad = (y0, y1, ...stops) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach(([k, col]) => g.addColorStop(k, col)); return g; };
    const dawn = Math.max(0, 1 - Math.abs(t - .5) * 2); // 夜明けの間だけ、地平の近くが淡く色づく
    c.fillStyle = grad(0, YH + 8, [0, blend("#0D0E0F", "#D5DEDF", t)], [.62, blend("#141718", "#E3E9E8", t)], [1, blend(blend("#23282A", "#F7F5EE", t), "#E9A987", dawn * .75)]);
    c.fillRect(0, 0, W, YH + 8);
    hills.forEach((h, k) => {
      c.fillStyle = k ? blend("#101213", "#B4C1BF", t) : blend("#181C1D", "#CBD5D3", t);
      c.beginPath(); c.moveTo(0, YH + 9);
      h.forEach((v, i) => c.lineTo(i / 60 * W, YH + 2 - v * (k ? 30 : 52) * (sc.pc ? 1.5 : 1) * q));
      c.lineTo(W, YH + 9); c.fill();
    });
    c.fillStyle = grad(YH, bottom, [0, blend("#171A1A", "#DCE2E0", t)], [.35, blend("#1A1C1B", "#D3D9D7", t)], [1, blend("#232624", "#C6CDCA", t)]);
    c.fillRect(0, YH, W, bottom - YH);
  }
  const trap = (c, sc, a, b, w, col) => { const cx = sc.W / 2, Y = s => sc.YH + (sc.YF - sc.YH) * s; c.fillStyle = col; c.beginPath(); c.moveTo(cx - w * a, Y(a)); c.lineTo(cx + w * a, Y(a)); c.lineTo(cx + w * b, Y(b)); c.lineTo(cx - w * b, Y(b)); c.fill(); };
  // 空・山・地面・石畳の地の色。明るさが同じ間は1枚を使い回す（毎回塗ると、これだけで描画の3割を使う）
  let plate = null;
  function base(c, sc, t, bottom, ratio) {
    const key = [t, bottom, ratio, sc.W, sc.H, sc.half].join();
    if (!plate) { plate = document.createElement("canvas"); plate.g = plate.getContext("2d", { alpha: false }); }
    if (plate.key !== key) {
      const w = Math.round(sc.W * ratio), h = Math.round(bottom * ratio), g = plate.g; if (plate.width !== w || plate.height !== h) { plate.width = w; plate.height = h; }
      plate.key = key; g.setTransform(ratio, 0, 0, ratio, 0, 0); backdrop(g, sc, t, bottom);
      const s1 = (bottom - sc.YH) / (sc.YF - sc.YH), p = g.createLinearGradient(0, sc.YH + (sc.YF - sc.YH) * .1, 0, bottom);
      p.addColorStop(0, blend("#33383A", "#F4F5F1", t)); p.addColorStop(.3, blend("#4A504D", "#F1F3F0", t)); p.addColorStop(1, blend("#686E6A", "#FAFBFA", t));
      trap(g, sc, .1, s1, sc.half + 7, blend("#0E100F", "#AEB7B4", t)); trap(g, sc, .1, s1, sc.half, p); // 縁石・石畳（正中。何も載せない）
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(plate, 0, 0); c.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  // rd = { set, pos, day }、o = { ratio, h, scene（build の結果）, invite（鳥居の奥の明るさ 0〜1） }
  const letters = {};
  function letter(ch, col) { // 大きな字の写し。遅い端末で動いている間は、字の形を毎回なぞらずにこれを貼る
    const key = ch + col; if (letters[key]) return letters[key];
    const g = letters[key] = document.createElement("canvas"), x = g.getContext("2d"), font = `800 160px ${SERIF}`;
    x.font = font; g.w = x.measureText(ch).width; g.width = Math.ceil(g.w) + 8; g.height = 224; x.font = font; x.fillStyle = col; x.fillText(ch, 0, 176);
    return g;
  }
  function draw(c, sc, rd, o) {
    const { W, H, f, YH, YF, half, pc } = sc, cx = W / 2, t = rd.day, pos = rd.pos, B = o.scene, bottom = o.h, dark = t < .5;
    const lite = o.still ? 0 : o.low; // 遅い端末で動いている間だけ、遠くの細かいものを省く
    const S = z => f / (f + z), Y = s => YH + (YF - YH) * s, wrap = (z, span) => ((z - pos) % span + span) % span - .24 * H;
    c.globalAlpha = 1; base(c, sc, t, bottom, o.ratio);
    const grad = (y0, y1, ...stops) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach(([k, col]) => g.addColorStop(k, col)); return g; };
    // 玉砂利の粒。遠い粒は四角、近い粒だけ丸い石にする
    const cols = dark ? ["rgba(242,244,242,.09)", "rgba(242,244,242,.15)", "rgba(0,0,0,.34)"] : ["rgba(18,19,18,.11)", "rgba(18,19,18,.18)", "rgba(255,255,255,.7)"];
    for (let k = 0; k < 3; k++) {
      const big = [];
      c.fillStyle = cols[k];
      for (const p of B.specks) {
        if (p.a !== k || Math.abs(p.x) < half + 7) continue; // 石畳の上には置かない
        const s = S(wrap(p.z, 3 * H)); if (s < [.19, .3, .5][lite]) continue;
        const x = cx + p.x * s, y = Y(s), d = p.d * s; if (x < -8 || x > W + 8 || y > bottom + 4) continue;
        if (d > 2.6) big.push([x, y, d]); else c.fillRect(x - d / 2, y - d * .3, d, d * .6);
      }
      c.beginPath(); for (const [x, y, d] of big) { c.moveTo(x + d * .8, y); c.ellipse(x, y, d * .8, d * .5, 0, 0, 6.2832); } c.fill();
    }
    // 石畳の石目
    const s1 = (bottom - YH) / (YF - YH);
    c.strokeStyle = dark ? "rgba(10,12,11,.62)" : "rgba(70,78,74,.42)"; c.lineCap = "butt";
    for (const b of B.slabs) {
      const z = wrap(b.z, B.loop), a = S(z + b.h), e = Math.min(s1, S(z)); if (a < (lite > 1 ? .22 : .13) || a > s1) continue;
      trap(c, sc, a, e, half, dark ? `rgba(0,0,0,${(b.c * .2).toFixed(3)})` : `rgba(60,72,68,${(b.c * .1).toFixed(3)})`);
      if (a > .16) { c.lineWidth = Math.max(.6, 2.6 * a); c.beginPath(); c.moveTo(cx - half * a, Y(a)); c.lineTo(cx + half * a, Y(a)); c.stroke(); }
    }
    const hz = blend(blend("#141718", "#ECF0EE", t), "#EDB391", Math.max(0, 1 - Math.abs(t - .5) * 2) * .7).slice(4, -1); // 地平のもや
    c.fillStyle = grad(YH - 26, YH + 90 * H / 844, [0, `rgba(${hz},0)`], [.3, `rgba(${hz},.85)`], [1, `rgba(${hz},0)`]);
    c.fillRect(0, YH - 26, W, 90 * H / 844 + 26);
    if (o.invite) { c.globalAlpha = o.invite; c.drawImage(glow(), cx - 90, YH - 60, 180, 180); c.globalAlpha = 1; }

    let under = 0;
    for (const it of B[rd.set]) {
      const z = it.z - pos; if (z < -.22 * H) continue;
      const s = S(z); if (s < .16) continue;
      const y = Y(s);
      if (it.type === "tree") tree(c, it, cx + it.x * s, y, s, t, W, lite);
      else if (it.type === "small") {
        const x = cx + it.x * s, r = 1.9 * Math.max(.6, s), h = y - it.up * s; if (x < -4 || x > W + 4 || s > 1.4) continue;
        c.globalAlpha = ramp(s, .17, .3) * .85;
        if (s > (lite ? .5 : .34)) c.drawImage(glow(), x - r * 4.5, h - r * 4.5, r * 9, r * 9);
        mark(c, it.k, x, h, it.k ? r * 1.7 : r * 1.2, dark ? KIND[it.k].night : KIND[it.k].day);
      } else if (it.type === "lamp") lamp(c, sc, it, cx + it.side * (sc.inner(s) + 11), y, ramp(s, .36, .46) * ramp(pos, sc.zTokyo - .05 * H, sc.zTokyo + .1 * H), dark);
      else if (it.type === "word") {
        c.globalAlpha = ramp(s, .2, .42) * (1 - ramp(s, 1.12, 1.45)) * (rd.word == null ? 1 : rd.word); c.fillStyle = dark ? "#F2F4F2" : "#121312";
        const size = (pc ? 190 : Math.min(128, W * .33)) * s, gap = (half + 12) * s;
        for (const [word, side] of [[it.l, -1], [it.r, 1]]) {
          const ch = [...word], z1 = ch.length > 1 ? Math.min(size * .74, size * 2.25 / ch.length) : size;
          c.font = `800 ${z1}px ${SERIF}`; c.textAlign = side < 0 ? "right" : "left";
          if (lite > 1) ch.forEach((x, i) => { const g = letter(x, c.fillStyle), k = z1 / 160, w = g.w * k; c.drawImage(g, cx + side * gap - (side < 0 ? w : 0), y - z1 * .12 - (ch.length - 1 - i) * z1 * 1.04 - 176 * k, g.width * k, 224 * k); });
          else ch.forEach((x, i) => c.fillText(x, cx + side * gap, y - z1 * .12 - (ch.length - 1 - i) * z1 * 1.04));
        }
        c.textAlign = "left";
      } else {
        c.globalAlpha = 1 - ramp(s, 1.2, 1.55);
        torii(c, sc, cx, y, s, ramp(s, .15, .42), t, it.rope, lite);
        under = Math.max(under, 1 - Math.abs(z + .02 * H) / (.09 * H));
      }
      c.globalAlpha = 1;
    }
    if (under > 0) { // くぐる瞬間の影
      c.fillStyle = grad(0, bottom, [0, `rgba(8,9,8,${.42 * under})`], [1, `rgba(8,9,8,${.12 * under})`]); c.fillRect(0, 0, W, bottom);
    }
  }
  function tree(c, it, x, y, s, t, W, lite) {
    const w = it.w * s, a = ramp(s, .16, .24) * (1 - ramp(s, 1.2, 1.5)); if (x + w * .55 < 0 || x - w * .55 > W || a < (lite > 1 ? .3 : .02)) return;
    c.save(); c.translate(x, y); c.scale(w, it.h * s);
    c.globalAlpha = a;
    c.fillStyle = blend(blend("#1B1F20", "#C9D3D0", t), blend("#090A0A", "#8FA099", t), ramp(s, .16, .5));
    c.fill((lite > 1 ? treesLite : s < (lite ? .8 : .42) ? treesFar : trees)[it.n]); c.restore();
  }
  function lamp(c, sc, it, x, y, a, dark) { // 名札の足元の灯り。柱の上に名札（HTML）が載る
    if (a <= 0) return;
    const g = (sc.pc ? 74 : 58) * (C.connected ? .7 + .6 * Math.sqrt(clamp(C.total(it.n.s.id) / 50)) : 1), r = 7.5;
    c.globalAlpha = a; c.strokeStyle = dark ? "#8a7f63" : "#7a7159"; c.lineWidth = 3;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 26); c.stroke();
    c.globalAlpha = a * (dark ? 1 : .75); c.drawImage(glow(), x - g, y - g, g * 2, g * 2); c.globalAlpha = a;
    it.kinds.slice(0, 3).forEach((k, i) => {
      const X = x + it.side * i * 21;
      c.fillStyle = "#121312"; c.beginPath(); c.arc(X, y, r + 4, 0, 7); c.fill();
      mark(c, k, X, y, r, KIND[k].night);
    });
  }
  return { build, draw, mark, arrival };
})();
