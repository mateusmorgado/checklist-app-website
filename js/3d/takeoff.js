// "Now you're the pilot": tick four items, and the plane takes off and draws the check mark in the sky.
import { T, character, makeRenderer, lights, runLoop, damp, clamp, lerp, smooth, back } from './crew.js';

const V = (x, y, z = 0) => new T.Vector3(x, y, z);
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const GROUND = 1.22;                    // height of the plane's centre while it stands on its wheels
const SKY = V(30, 34);                  // middle of the check mark
const ROLL = 2.3, A = 8.4;              // seconds on the runway, acceleration
// after the runway: climb, one loop, dive into the short stroke, pull up into the long one. It always turns the same way.
const X0 = .5 * A * ROLL * ROLL;
const A1 = V(SKY.x - 7.4, SKY.y + .6), A2 = V(SKY.x - 2.6, SKY.y - 4.4), A3 = V(SKY.x + 8, SKY.y + 6.4);

// ---------- small builders ----------
const std = (color, roughness = .55, o = {}) => new T.MeshStandardMaterial({ color, roughness, ...o });
function mesh(geo, mat, x = 0, y = 0, z = 0, cast = true) { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; return m; }
function slab(w, d, h, r) { // a flat board with round corners, lying down
  const s = new T.Shape(), x = w / 2, y = d / 2; r = Math.min(r, x, y);
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  const b = h * .35, g = new T.ExtrudeGeometry(s, { depth: h - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 4, curveSegments: 10 });
  g.translate(0, 0, -(h - b * 2) / 2); g.rotateX(-Math.PI / 2); return g;
}
function badge(bg) { // the app's icon, as a sticker for the tail and the tower flag
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
  tex.paint = col => { g.fillStyle = '#111'; g.fillRect(0, 0, 128, 128); g.fillStyle = col; g.fillRect(9, 9, 110, 110); g.strokeStyle = '#111'; g.lineWidth = 17; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(34, 68); g.lineTo(56, 90); g.lineTo(96, 40); g.stroke(); tex.needsUpdate = true; };
  tex.paint(bg); return tex;
}

function buildPlane(M) {
  const p = new T.Group(); // nose towards +z
  // [distance along the body, radius]
  const prof = [[-3.5, .02], [-3.45, .16], [-3, .3], [-2, .56], [-1, .84], [0, .98], [1, .98], [1.9, .92], [2.3, .84]].map(([z, r]) => new T.Vector2(r, z));
  const body = new T.LatheGeometry(new T.CatmullRomCurve3(prof.map(v => V(v.x, v.y))).getPoints(40).map(v => new T.Vector2(Math.max(0, v.x), v.y)), 40); body.rotateX(Math.PI / 2);
  p.add(mesh(body, M.body));
  const cowl = new T.CylinderGeometry(.74, .9, .62, 40); cowl.rotateX(Math.PI / 2); p.add(mesh(cowl, M.ink, 0, 0, 2.5));
  const lip = new T.TorusGeometry(.72, .1, 14, 40); p.add(mesh(lip, M.white, 0, 0, 2.8));
  // two open seats
  const rim = new T.TorusGeometry(.62, .1, 12, 40); rim.rotateX(Math.PI / 2); const hole = new T.CircleGeometry(.62, 36); hole.rotateX(-Math.PI / 2);
  [.95, -.75].forEach(z => { const r = mesh(rim, M.ink, 0, .84, z), h = mesh(hole, M.ink, 0, .86, z, false); r.scale.z = h.scale.z = .92; p.add(r, h); });
  // wings with ink tips, and the flaps at their back edge
  p.add(mesh(slab(8.2, 1.7, .22, .8), M.white, 0, -.38, .75));
  [-1, 1].forEach(s => p.add(mesh(slab(.42, 1.45, .25, .2), M.accent, s * 3.35, -.38, .75)));
  const flaps = [-1, 1].map(s => { const f = new T.Group(); f.position.set(s * 1.85, -.4, -.06); f.add(mesh(slab(1.9, .62, .16, .12), M.mint, 0, 0, -.28)); p.add(f); return f; });
  // tail
  p.add(mesh(slab(2.9, .85, .16, .4), M.white, 0, .12, -3));
  const fin = slab(1.25, 1.05, .17, .3); fin.rotateZ(Math.PI / 2); p.add(mesh(fin, M.accent, 0, .78, -3.05));
  [-1, 1].forEach(s => { const g = new T.PlaneGeometry(.62, .62); g.rotateY(s * Math.PI / 2); const m = mesh(g, M.badge, s * .092, .86, -3.05, false); p.add(m); });
  // wheels
  const tyre = new T.TorusGeometry(.27, .15, 14, 28), hub = new T.CylinderGeometry(.2, .2, .2, 20), leg = new T.CylinderGeometry(.07, .07, .62, 10); tyre.rotateY(Math.PI / 2); hub.rotateZ(Math.PI / 2);
  const wheels = [-1, 1].map(s => { const w = new T.Group(); w.position.set(s * .95, -.8, 1.05); w.add(mesh(tyre, M.ink), mesh(hub, M.accent)); const l = mesh(leg, M.ink, s * .72, -.6, 1.05); l.rotation.z = s * .7; p.add(w, l); return w; });
  const tw = mesh(tyre, M.ink, 0, -.98, -2.8); tw.scale.setScalar(.5); p.add(tw); p.add(mesh(new T.CylinderGeometry(.05, .05, .8, 8), M.ink, 0, -.55, -2.8));
  // propeller
  const prop = new T.Group(); prop.position.z = 2.98; const blades = new T.Group();
  [0, 1].forEach(i => { const b = slab(.3, 2.6, .08, .15); b.rotateX(Math.PI / 2); const m = mesh(b, M.ink); m.rotation.z = i * Math.PI / 2; blades.add(m); });
  const cone = new T.SphereGeometry(.26, 24, 16); cone.scale(1, 1, 1.4); prop.add(blades, mesh(cone, M.accent, 0, 0, .08));
  const disc = new T.Mesh(new T.CircleGeometry(1.32, 40), new T.MeshBasicMaterial({ color: '#111', transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false })); prop.add(disc); p.add(prop);
  // windscreens
  [[1.62, .55]].forEach(([z, w]) => { const g = slab(w * 2, .5, .06, .2); g.rotateX(Math.PI / 2 - .45); p.add(mesh(g, M.glass, 0, 1.12, z, false)); });
  return { root: p, flaps, blades, disc, wheels };
}

function buildWorld(M, small) {
  const w = new T.Group(), add = m => { w.add(m); return m; };
  const land = new T.CircleGeometry(150, 48); land.rotateX(-Math.PI / 2); add(mesh(land, M.grass, 30, -.02, 0, false));
  add(mesh(slab(120, 6.6, .1, .8), M.tarmac, 40, 0, 0, false));
  const dash = slab(1.7, .26, .04, .06), dashes = add(new T.InstancedMesh(dash, M.white, 26)), m = new T.Matrix4();
  for (let i = 0; i < 26; i++) dashes.setMatrixAt(i, m.makeTranslation(-14 + i * 4, .075, 0));
  // hills, trees, clouds: soft balls in clusters, each kind one draw call
  const ball = new T.SphereGeometry(1, small ? 20 : 28, small ? 14 : 20), q = new T.Quaternion();
  const many = (mat, list, shadow) => { const im = add(new T.InstancedMesh(ball, mat, list.length)); list.forEach(([x, y, z, sx, sy, sz], i) => im.setMatrixAt(i, m.compose(V(x, y, z), q, V(sx, sy, sz)))); im.castShadow = shadow; im.receiveShadow = shadow; im.frustumCulled = false; return im; };
  let seed = 7; const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
  many(M.hill, [...Array(14)].map((_, i) => [-26 + i * 9 + rnd(-2, 2), -1, -30 + rnd(-8, 4), rnd(8, 14), rnd(4, 9), rnd(6, 9)]), false);
  const trees = [], trunks = [];
  for (let i = 0; i < 34; i++) { const x = -16 + i * 2.9 + rnd(-1, 1), z = i % 4 === 3 ? rnd(8, 10) + (x < 9 ? 40 : 0) : rnd(-18, -8.5), s = rnd(.8, 1.35); if (x > -10.5 && x < -3.5 && z < 0) continue; trunks.push([x, .6 * s, z, .16 * s, .8 * s, .16 * s]); trees.push([x, 1.9 * s, z, 1.05 * s, 1.15 * s, 1.05 * s], [x + .5 * s, 1.4 * s, z + .3, .7 * s, .7 * s, .7 * s]); }
  many(M.tree, trees, true); many(M.wood, trunks, true);
  const cloud = (x, y, z, s) => [[x, y, z, 1.5 * s, 1.15 * s, 1.1 * s], [x + 1.5 * s, y - .25 * s, z + .1, 1.15 * s, .85 * s, .9 * s], [x - 1.5 * s, y - .3 * s, z, 1.1 * s, .8 * s, .9 * s], [x + .5 * s, y + .55 * s, z - .3, 1.05 * s, .95 * s, .9 * s], [x - 2.4 * s, y - .5 * s, z, .6 * s, .45 * s, .5 * s], [x + 2.5 * s, y - .5 * s, z, .7 * s, .5 * s, .6 * s]];
  const S = SKY;
  many(M.cloud, [cloud(-13, 11, -26, 1.7), cloud(4, 14, -30, 2.2), cloud(20, 11, -24, 1.4), cloud(34, 12, -20, 1.8), cloud(50, 11, -16, 1.6), cloud(33, 17, -9, 1.3), cloud(14, 20, -12, 1.5),
    cloud(S.x - 13, S.y - 6, -8, 1.7), cloud(S.x + 13, S.y - 5.5, -7, 1.9), cloud(S.x + 2, S.y - 10, -4, 2.3), cloud(S.x - 11, S.y + 8, -14, 1.5), cloud(S.x + 16, S.y + 9, -16, 1.8), cloud(S.x - 24, S.y + 1, -12, 2), cloud(S.x + 27, S.y + 1, -14, 2.2), cloud(S.x - 6, S.y - 13, -6, 1.8), cloud(S.x + 14, S.y - 13, -7, 2.2)].flat(), false);
  // tower with a flag
  const tower = new T.Group(); tower.position.set(-7, 0, -11.5);
  tower.add(mesh(new T.CylinderGeometry(.95, 1.25, 5.4, 28), M.white, 0, 2.7, 0), mesh(new T.CylinderGeometry(1.75, 1.3, .5, 28), M.ink, 0, 5.5, 0), mesh(new T.CylinderGeometry(1.8, 1.55, 1.3, 28), M.glass2, 0, 6.35, 0), mesh(new T.CylinderGeometry(1.35, 2.05, .55, 28), M.accent, 0, 7.25, 0), mesh(new T.CylinderGeometry(.05, .05, 2.2, 8), M.ink, 0, 8.5, 0));
  const flag = mesh(new T.PlaneGeometry(1.5, 1.5), M.badge2, .8, 8.95, 0); tower.add(flag); add(tower);
  // runway lights
  const pts = []; for (let i = 0; i < 26; i++) for (const s of [-1, 1]) pts.push([-13 + i * 3, s * 3.75]);
  const bulbs = add(new T.InstancedMesh(new T.SphereGeometry(.17, 14, 10), new T.MeshBasicMaterial({ toneMapped: false }), pts.length)), col = new T.Color('#8b8f98'); bulbs.frustumCulled = false;
  pts.forEach(([x, z], i) => { bulbs.setMatrixAt(i, m.makeTranslation(x, .2, z)); bulbs.setColorAt(i, col); });
  const gc = document.createElement('canvas'); gc.width = gc.height = 64; const g = gc.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.3, 'rgba(255,255,255,.32)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const gg = new T.BufferGeometry(); gg.setAttribute('position', new T.Float32BufferAttribute(pts.flatMap(([x, z]) => [x, .25, z]), 3)); gg.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(pts.length * 3), 3));
  const glow = add(new T.Points(gg, new T.PointsMaterial({ size: 2.6, map: new T.CanvasTexture(gc), vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, toneMapped: false }))); glow.frustumCulled = false;
  return { root: w, flag, bulbs, glow, pts, tower };
}

// ---------- the scene ----------
export async function start(ui) {
  const sec = ui.section, canvas = ui.canvas, small = innerWidth < 700;
  const renderer = makeRenderer(canvas, { maxDpr: small ? 1.75 : 2 }), scene = new T.Scene(), cam = new T.PerspectiveCamera(35, 1, .5, 260);
  const L = lights(scene, renderer), sun = L.sun; sun.castShadow = true; sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); sun.shadow.bias = -.0008; sun.shadow.normalBias = .05;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -9, near: 1, far: 60 });
  const M = { white: std('#ffffff'), ink: std('#17171a', .4), body: std('#ffe14d', .35), accent: std('#ff4a4a', .4), mint: std('#6df5b9', .45), grass: std('#6fdc98', .95), hill: std('#58c985', .95), tree: std('#2fa56b', .9), wood: std('#7a5236', .9), tarmac: std('#2b2b31', .9), cloud: std('#ffffff', 1, { emissive: '#ffffff', emissiveIntensity: .22 }), glass: std('#bfe6ff', .1, { transparent: true, opacity: .5 }), glass2: std('#233056', .15), smoke: std('#ffe14d', .8, { emissive: '#ffe14d', emissiveIntensity: .25 }) };
  const bt = badge('#ffe14d'), bt2 = badge('#ffe14d'); M.badge = std('#ffffff', .5, { map: bt }); M.badge2 = std('#ffffff', .8, { map: bt2, side: T.DoubleSide });
  const plane = buildPlane(M), world = buildWorld(M, small), craft = new T.Group(); craft.add(plane.root); plane.root.rotation.y = Math.PI / 2; scene.add(craft, world.root);
  const [bot, alex] = await Promise.all([character('robot'), character('alex')]);
  const seat1 = V(0, .2, .95), seat2 = V(0, .22, -.75); bot.root.position.copy(seat1); plane.root.add(bot.root); scene.add(alex.root); alex.root.scale.setScalar(.97);

  // ---------- flight path ----------
  const path = new T.CatmullRomCurve3([V(X0, GROUND), V(X0 + 8, GROUND + 1.3), V(X0 + 14.5, 8), V(X0 + 18, 18), V(X0 + 17, 29), V(X0 + 12, 37.5), V(X0 + 5, 41), V(X0 - .5, 40.2), V(A1.x - 2.6, A1.y + 3.4), A1, V(lerp(A1.x, A2.x, .55), lerp(A1.y, A2.y, .55)), V(A2.x - .5, A2.y + .22), V(A2.x + .35, A2.y + .12), V(lerp(A2.x, A3.x, .3), lerp(A2.y, A3.y, .3)), V(lerp(A2.x, A3.x, .65), lerp(A2.y, A3.y, .65)), A3, V(A3.x + 12, A3.y + 12.5), V(A3.x + 26, A3.y + 26)], false, 'centripetal');
  path.arcLengthDivisions = 1200; const LEN = path.getLength();
  const near = p => { let b = 0, bd = 1e9; for (let i = 0; i <= 1600; i++) { const d = path.getPointAt(i / 1600).distanceTo(p); if (d < bd) { bd = d; b = i / 1600; } } return b * LEN; };
  const S1 = near(A1), S2 = near(A2), S3 = near(A3);
  // the puffs of the check mark: thick, slightly uneven, each one pops in just behind the tail
  const N = small ? 170 : 220, puffs = new T.InstancedMesh(new T.SphereGeometry(1, small ? 14 : 20, small ? 10 : 14), M.smoke, N), PF = []; puffs.frustumCulled = false; scene.add(puffs);
  for (let i = 0; i < N; i++) { const s = lerp(S1, S3, i / (N - 1)), p = path.getPointAt(s / LEN), r = .82 + .22 * Math.sin(i * 2.4) + .13 * Math.sin(i * 5.1); PF.push({ s, r, p: p.add(V(Math.sin(i * 3.7) * .46, Math.cos(i * 2.9) * .46, Math.sin(i * 1.9) * .5)), born: -1 }); }

  // ---------- state ----------
  const on = { alex: 0, flaps: 0, lights: 0, engine: 0 }; // the time each item was ticked, 0 = not yet
  let t = .001, fly = 0, dusk = 0, day = 1, spinV = 0, flap = 0, ended = false, aspect = 1, W = 1, H = 1, nodAt = -9, look = { x: 0, y: 0 }, sound = null;
  const m4 = new T.Matrix4(), q0 = new T.Quaternion(), vz = V(0, 0, 0), sky = new T.Color(), skyTo = new T.Color(), night = new T.Color('#171226'), tmp = new T.Color(), warm = new T.Color('#ffd76a'), off = new T.Color('#8b8f98');
  scene.fog = new T.Fog('#ff4a4a', 34, 92);
  const colours = snap => {
    skyTo.set(css('--red')); if (snap) sky.copy(skyTo); const y = css('--yellow'), cream = document.documentElement.getAttribute('data-palette') === 'cream';
    M.body.color.set(y); M.smoke.color.set(cream ? '#23c98a' : y); M.smoke.emissive.set(cream ? '#23c98a' : y); M.mint.color.set(css('--mint')); M.accent.color.set(cream ? '#ff8f7d' : '#ff4a4a'); bt.paint(y); bt2.paint(y);
    M.accent.color.set(document.documentElement.getAttribute('data-palette') === 'red' ? '#2f8bff' : M.accent.color);
  };
  colours(true); new MutationObserver(() => colours()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-palette'] });
  const fit = () => { W = canvas.parentElement.clientWidth; H = canvas.parentElement.clientHeight; if (!W || !H) return; renderer.setSize(W, H, false); aspect = W / H; cam.aspect = aspect; };
  fit(); new ResizeObserver(fit).observe(canvas.parentElement);
  addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); look = { x: clamp((e.clientX - r.left) / r.width - .5, -.5, .5), y: clamp((e.clientY - r.top) / r.height - .5, -.5, .5) }; }, { passive: true });

  // ---------- engine sound: soft, made on the spot, follows the page's sound switch ----------
  const quiet = () => document.getElementById('sound-toggle').getAttribute('aria-pressed') !== 'true';
  function engineOn() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext, c = new AC(), out = c.createGain(), lp = c.createBiquadFilter(), am = c.createGain(), lfo = c.createOscillator(), depth = c.createGain(), o1 = c.createOscillator(), o2 = c.createOscillator();
      if (c.state !== 'running') c.resume(); out.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 260; am.gain.value = .6; depth.gain.value = .4; lfo.frequency.value = 11; o1.type = 'sawtooth'; o2.type = 'triangle'; o1.frequency.value = 52; o2.frequency.value = 78;
      lfo.connect(depth); depth.connect(am.gain); o1.connect(lp); o2.connect(lp); lp.connect(am); am.connect(out); out.connect(c.destination); [lfo, o1, o2].forEach(o => o.start());
      sound = { c, set(v, rev) { const n = c.currentTime; out.gain.setTargetAtTime(quiet() ? 0 : v, n, .12); lp.frequency.setTargetAtTime(240 + rev * 620, n, .15); o1.frequency.setTargetAtTime(52 + rev * 62, n, .2); o2.frequency.setTargetAtTime(78 + rev * 95, n, .2); lfo.frequency.setTargetAtTime(11 + rev * 17, n, .2); }, stop() { out.gain.setTargetAtTime(0, c.currentTime, .15); setTimeout(() => c.close(), 900); sound = null; } };
    } catch (e) { sound = null; }
  }
  function chime() {
    if (quiet()) return;
    try { const c = new (window.AudioContext || window.webkitAudioContext)(); [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), n = c.currentTime + i * .09; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(.05, n + .01); g.gain.exponentialRampToValueAtTime(.0004, n + .7); o.connect(g); g.connect(c.destination); o.start(n); o.stop(n + .75); }); setTimeout(() => c.close(), 1600); } catch (e) {}
  }
  document.addEventListener('visibilitychange', () => { if (sound) document.hidden ? sound.c.suspend() : sound.c.resume(); });
  new IntersectionObserver(es => { if (sound) es[0].isIntersecting ? sound.c.resume() : sound.c.suspend(); }).observe(sec);

  // ---------- where the plane is at a moment of the flight ----------
  const SP = A * ROLL, tail = V(0, 0, 0);
  const tA = ROLL + S1 / (SP * 1.12), tB = tA + (S3 - S1) / 13.5, tC = tB + (LEN - S3) / 28, HOVER = 1.7; // reaches the check, finishes it, is out of sight
  const pos = V(0, 0), dir = V(1, 0);
  function flight(f) { // sets pos and dir, returns the distance flown on the path
    if (f <= ROLL) { pos.set(.5 * A * f * f, GROUND, 0); dir.set(1, 0, 0); return 0; }
    const s = f < tA ? (f - ROLL) * SP * 1.12 : f < tB ? S1 + (f - tA) * 13.5 : S3 + (f - tB) * 28, k = clamp(s / LEN);
    path.getPointAt(k, pos); path.getTangentAt(k, dir); return s;
  }

  function tick(k) { if (on[k]) return; on[k] = t; nodAt = t; if (k === 'engine' && !ui.reduce) engineOn(); }
  function takeOff() { if (!fly) fly = t; }
  function reset() { ['alex', 'flaps', 'lights', 'engine'].forEach(k => { on[k] = 0; }); fly = 0; ended = false; PF.forEach(p => { p.born = -1; }); if (sound) sound.stop(); camK = 0; }

  let camK = 0; const cP = V(0, 0), cT = V(0, 0), gP = V(0, 0), gT = V(0, 0), sP = V(0, 0), sT = V(0, 0), right = V(0, 0), upv = V(0, 0), face = V(0, 0);
  function step(dt) {
    t += dt; const f = fly ? t - fly : 0, tan = Math.tan(17.5 * Math.PI / 180), wide = aspect > 1;
    // ---- plane
    const engine = on.engine ? clamp((t - on.engine) / 1.4) : 0; spinV = damp(spinV, on.engine ? (fly ? 46 : 30) : 0, 2, dt); plane.blades.rotation.z += spinV * dt; plane.disc.material.opacity = clamp((spinV - 12) / 30) * .22;
    flap = damp(flap, on.flaps ? (fly && f > 3.2 ? .12 : .75) : 0, 7, dt); const wig = on.flaps && t - on.flaps < 1.2 ? Math.sin((t - on.flaps) * 16) * .22 * (1 - (t - on.flaps) / 1.2) : 0; plane.flaps.forEach((p, i) => { p.rotation.x = -flap + wig * (i ? 1 : -1); });
    let flown = 0;
    if (!fly) { pos.set(0, GROUND + (engine ? Math.sin(t * 47) * .012 * engine : 0), 0); dir.set(1, 0, 0); }
    else flown = flight(f);
    const hov = fly ? smooth((f - tC - .1) / HOVER) : 0;
    if (fly && f > tC) { // back again, slowly, to wave next to the check mark
      const hx = wide ? 3.4 : 1.2, hy = wide ? -4.6 : -7.2; pos.set(lerp(SKY.x - 34, SKY.x + hx, hov), SKY.y + hy + Math.sin(t * 1.5) * .28 + (1 - hov) * -3, 9); dir.set(1, 0, 0);
    }
    craft.position.copy(pos); craft.rotation.set(0, 0, Math.atan2(dir.y, dir.x));
    if (f > tC) { craft.rotation.set(0, -.95 * hov, Math.sin(t * 1.5 + 1) * .045 + (1 - hov) * .12); craft.rotateX(Math.sin(t * 1.1) * .06); craft.scale.setScalar(wide ? .8 : .72); } else { craft.scale.setScalar(1); }
    if (fly && f < ROLL) { craft.rotation.z = smooth((f - ROLL + .5) / .5) * .09; plane.wheels.forEach(w => { w.rotation.x += A * f / .42 * dt; }); }
    // ---- crew
    const ex = look.x * 60, ey = look.y * 24, nod = t - nodAt < .6 ? Math.sin((t - nodAt) / .6 * Math.PI * 2) * 13 : 0, cheer = fly && f > tC + 1, thumbs = t - nodAt < 1.1 && !fly;
    bot.a = damp(bot.a || 0, cheer ? 150 + Math.sin(t * 9) * 20 : thumbs ? 155 : 14, 10, dt);
    bot.pose({ yaw: fly && !cheer ? 0 : (cheer ? 25 : 30 + ex * .5), pitch: nod + (fly && !cheer ? -4 : ey * .4), tilt: Math.sin(t * 1.7) * 2.5, lUp: bot.a, lFwd: 0, rUp: 14, rFwd: 50 }); bot.blink(t);
    const jump = on.alex ? clamp((t - on.alex) / .95) : 0;
    if (jump < 1) {
      if (alex.root.parent !== scene) { scene.add(alex.root); alex.root.rotation.set(0, 0, 0); }
      const j = smooth(jump), sx = lerp(wide ? -1.75 : -2.05, -.75, j), sz = lerp(3.5, 0, j), sy = lerp(.02, GROUND + .22, j) + Math.sin(jump * Math.PI) * 2.7; alex.root.position.set(sx, sy, sz);
      alex.root.rotation.y = lerp(.35, Math.PI / 2, j) + jump * Math.PI * 2 * (jump > 0 ? 1 : 0); const sq = 1 + (jump ? 0 : Math.sin(t * 2.6) * .008); alex.root.scale.set(.97, .97 * sq, .97);
    } else if (alex.root.parent !== plane.root) { plane.root.add(alex.root); alex.root.position.copy(seat2); alex.root.rotation.set(0, 0, 0); alex.root.scale.setScalar(.97); }
    const air = fly && f > .3 && f < tC, seated = jump >= 1; alex.a = damp(alex.a || 0, jump > 0 && !seated ? 165 : air ? 150 + Math.sin(t * 13) * 12 : cheer ? 150 + Math.sin(t * 10 + 1) * 22 : !seated ? 140 + Math.sin(t * 7) * 24 : 14, 11, dt);
    alex.pose({ yaw: seated ? (air ? 0 : 34 + ex * .5) : ex * .5, pitch: seated ? ey * .3 : ey * .4 - 3, tilt: Math.sin(t * 1.9 + 1) * 3, lUp: air || cheer || !seated ? alex.a : 14, lFwd: 0, rUp: air || (jump > 0 && !seated) ? alex.a : 14, rFwd: 0 }); alex.blink(t + 1.1);
    // ---- light: ticking the runway lights brings the evening, climbing out of it brings the day back
    dusk = damp(dusk, on.lights && !(fly && f > ROLL + 1) ? 1 : 0, on.lights ? 1.9 : 3, dt); const dk = smooth(dusk);
    sky.lerp(skyTo, 1 - Math.exp(-7 * dt)); tmp.copy(sky).lerp(night, dk * .84); scene.fog.color.copy(tmp); sec.style.backgroundColor = '#' + tmp.getHexString(); sec.classList.toggle('dusk', dk > .5 || document.documentElement.getAttribute('data-palette') === 'none');
    sun.intensity = lerp(2.7, .5, dk); L.hemi.intensity = lerp(.8, .42, dk); scene.environmentIntensity = lerp(.45, .2, dk); L.rim.intensity = lerp(1, 1.9, dk); M.cloud.emissiveIntensity = lerp(.22, 0, dk);
    const ga = world.glow.geometry.attributes.color, el = on.lights ? t - on.lights : 0; let dirty = false;
    world.pts.forEach(([x], i) => { const v = on.lights ? clamp((el - .25 - (x + 13) * .032) / .12) : 0, pop = v * (1 + .9 * clamp(1 - (el - .25 - (x + 13) * .032) / .5)); if (ga.getX(i) !== pop * .5) { dirty = true; ga.setXYZ(i, pop * .5, pop * .36, pop * .1); world.bulbs.setColorAt(i, tmp.copy(off).lerp(warm, v)); } });
    if (dirty) { ga.needsUpdate = true; world.bulbs.instanceColor.needsUpdate = true; }
    world.tower.visible = aspect > .95; world.flag.rotation.y = Math.sin(t * 2.2) * .25; world.flag.position.x = .8 * Math.cos(world.flag.rotation.y); world.flag.position.z = -.8 * Math.sin(world.flag.rotation.y);
    // ---- the check mark
    if (fly && f < tB + 2 || !puffs.userData.ok || !fly) {
      puffs.userData.ok = true; const head = f > tB ? 1e9 : flown - 3.1;
      PF.forEach((p, i) => { if (p.born < 0 && fly && f > ROLL && head >= p.s) p.born = t; const k = p.born < 0 ? 0 : back((t - p.born) / .55) * p.r; puffs.setMatrixAt(i, m4.compose(p.p, q0, vz.set(k, k, k))); }); puffs.instanceMatrix.needsUpdate = true; puffs.visible = !!fly;
    }
    // ---- camera: beside the plane on the runway, then out to where the whole check mark fits
    const gh = Math.max(8.6, (wide ? 14.5 : 8.8) / aspect), gd = gh / 2 / tan, chase = fly ? smooth(f / ROLL) : 0;
    const px = fly ? Math.min(pos.x, X0 + 14) : 0, py = fly && f < tA ? Math.min(pos.y - GROUND, 14) * .9 : (fly ? 12.6 : 0);
    gT.set((f > tA ? X0 + 14 : px) + (wide ? 0 : -.7) + chase * 1.2, 1.55 + py, 0); const peekF = !fly && on.flaps ? Math.sin(clamp((t - on.flaps) / 2.6) * Math.PI) ** 2 : 0; // a short look at the back of the wing while the flaps come down
    face.set(.56 - chase * .22 + look.x * .1 - peekF * 1.25, .2 - chase * .08 - look.y * .05 + peekF * .3, 1).normalize(); gP.copy(gT).addScaledVector(face, gd * (1 - chase * .1));
    const sh = Math.max(wide ? 19.5 : 21, (wide ? 27 : 20.5) / aspect), sd = sh / 2 / tan; sT.set(SKY.x + .3, SKY.y + (wide ? .4 : -1.2), 0); const fw = fly && f > ROLL ? (1 - smooth((f - tA + .5) / 1.1)) * (wide ? .7 : .8) : 0; sT.x += (pos.x - SKY.x) * fw; sT.y += (pos.y - SKY.y) * fw; // stays with the plane through the loop
    sP.set(sT.x + look.x * 1.2, sT.y - look.y * .8 - 1, sd);
    camK = fly ? smooth((f - ROLL - .75) / 2.1) : 0; cP.lerpVectors(gP, sP, camK); cT.lerpVectors(gT, sT, camK);
    if (engine && !camK) cP.y += Math.sin(t * 39) * .008 * (1 + chase * 3);
    cam.position.copy(cP); cam.lookAt(cT);
    const shX = wide ? lerp(lerp(.19, .06, chase), clamp((aspect - .9) * .28, .06, .19), camK) : 0, shY = wide ? lerp(.07, 0, camK) : lerp(lerp(ui.shift ? ui.shift() : 0, 0, chase), -.13, camK); cam.setViewOffset(W, H, -shX * W, -shY * H, W, H);
    scene.fog.near = lerp(gd + 14, sd + 14, camK); scene.fog.far = lerp(gd + 62, sd + 38, camK); world.root.children[0].visible = camK < .97;
    sun.target.position.copy(pos); sun.position.copy(pos).add(face.set(-5, 13, 9)); sun.target.updateMatrixWorld(); sun.castShadow = true;
    if (sound) { const hush = f > tC ? .35 : f > tA ? .8 : 1; sound.set((fly ? .055 : .028) * engine * hush, fly ? clamp(f / ROLL) * (f > tC ? .3 : 1) : 0); if (f > tC + 7) sound.stop(); }
    if (fly && !ended && f > tB + .25) { ended = true; chime(); ui.done(); }
    renderer.render(scene, cam);
  }
  renderer.compile(scene, cam);
  function still() { fly = t; t += tC + 4; PF.forEach(p => { p.born = t - 5; }); puffs.userData.ok = false; ended = true; step(1); ui.done(); }
  if (!ui.reduce) { runLoop(sec, renderer, step); return { tick, takeOff, reset }; }
  // reduced motion: one picture per change, nothing moves in between
  const paint = () => step(1); paint(); paint(); new ResizeObserver(paint).observe(canvas.parentElement); new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-palette'] });
  return { tick: k => { tick(k); paint(); paint(); paint(); }, takeOff: still, reset: () => { reset(); paint(); } };
}
