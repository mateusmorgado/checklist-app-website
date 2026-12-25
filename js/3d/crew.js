// The co-pilot and Alex as live 3D characters, shared by the hero (copilot.js) and the take-off (takeoff.js).
import * as T from './three.bundle.js';

const PIVOTS = ['char', 'body', 'head', 'armL', 'armR', 'eyeL', 'eyeR'];
const loader = new T.GLTFLoader().setMeshoptDecoder(T.MeshoptDecoder);
const cache = {};

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = k => { k = clamp(k); return k * k * (3 - 2 * k); };
export const back = k => { k = clamp(k) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; }; // overshoots a little, then settles
export const damp = (a, b, speed, dt) => lerp(a, b, 1 - Math.exp(-speed * dt));

// The files hold up to 170 small parts. Everything that never moves on its own is merged, so a character costs about 20 draw calls.
function bake(src) {
  src.updateMatrixWorld(true);
  const root = new T.Group(), rig = { root }, find = {};
  src.traverse(o => { if (PIVOTS.includes(o.name) && !find[o.name]) find[o.name] = o; });
  const parentOf = o => { for (let p = o; p; p = p.parent) if (PIVOTS.includes(p.name)) return p.name; return 'char'; };
  PIVOTS.forEach(n => {
    const s = find[n], g = rig[n] = new T.Group(); if (!s) return;
    g.name = n; const up = n === 'char' ? null : parentOf(s.parent);
    const m = up ? new T.Matrix4().copy(find[up].matrixWorld).invert().multiply(s.matrixWorld) : s.matrixWorld;
    m.decompose(g.position, g.quaternion, g.scale); (up ? rig[up] : root).add(g);
  });
  const jobs = new Map();
  src.traverse(o => {
    if (!o.isMesh) return;
    const n = parentOf(o), key = n + o.material.uuid;
    if (!jobs.has(key)) jobs.set(key, { n, mat: o.material, list: [] });
    jobs.get(key).list.push([o.geometry, new T.Matrix4().copy(find[n].matrixWorld).invert().multiply(o.matrixWorld)]);
  });
  const mats = new Map(), v = new T.Vector3();
  jobs.forEach(({ n, mat, list }) => {
    const pos = [], nor = [], uv = [], col = [], idx = [], tinted = list.some(([g]) => g.attributes.color);
    list.forEach(([g, m]) => {
      const base = pos.length / 3, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color, nm = new T.Matrix4().copy(m).invert().transpose();
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(N, i).transformDirection(nm); nor.push(v.x, v.y, v.z);
        if (U) uv.push(U.getX(i), U.getY(i)); else uv.push(0, 0);
        if (tinted) { if (C) col.push(C.getX(i), C.getY(i), C.getZ(i)); else col.push(1, 1, 1); }
      }
      const I = g.index; for (let i = 0; i < I.count; i++) idx.push(base + I.getX(i));
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); if (tinted) g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    if (!mats.has(mat)) mats.set(mat, new T.MeshStandardMaterial({ color: mat.color, map: mat.map, vertexColors: mat.vertexColors, roughness: mat.clearcoat ? .22 : mat.roughness, metalness: mat.metalness, emissive: mat.emissive, emissiveIntensity: mat.emissiveIntensity }));
    const mesh = new T.Mesh(g, mats.get(mat)); mesh.castShadow = mesh.receiveShadow = true; rig[n].add(mesh);
  });
  return rig;
}

export async function character(name) {
  cache[name] = cache[name] || loader.loadAsync(new URL('../../models/' + name + '.glb', import.meta.url).href);
  const rig = bake((await cache[name]).scene);
  const base = {}; ['armL', 'armR', 'eyeL', 'eyeR'].forEach(n => { base[n] = rig[n].scale.clone(); });
  let blinkAt = 1.5 + Math.random() * 2;
  // pose in degrees; arms: `up` lifts sideways (180 = straight up), `fwd` lifts forward
  rig.pose = ({ yaw = 0, pitch = 0, tilt = 0, lUp = 8, lFwd = 0, rUp = 8, rFwd = 0 }) => {
    const d = Math.PI / 180;
    rig.head.rotation.set(pitch * d, yaw * d, tilt * d);
    rig.armL.rotation.set(-lFwd * d, 0, -lUp * d); rig.armR.rotation.set(-rFwd * d, 0, rUp * d);
  };
  rig.blink = t => {
    if (t > blinkAt + .16) blinkAt = t + 1.8 + Math.random() * 3;
    const k = t < blinkAt ? 1 : Math.abs((t - blinkAt) / .16 * 2 - 1);
    ['eyeL', 'eyeR'].forEach(n => { rig[n].scale.y = base[n].y * Math.max(.08, k); });
  };
  return rig;
}

export function makeRenderer(canvas, { shadows = true, maxDpr = 2 } = {}) {
  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(devicePixelRatio || 1, maxDpr)); r.setClearColor(0, 0); r.toneMapping = T.NeutralToneMapping;
  r.shadowMap.enabled = shadows; r.shadowMap.type = T.PCFSoftShadowMap;
  return r;
}
export function lights(scene, renderer) {
  const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(new T.RoomEnvironment(), .04).texture; scene.environmentIntensity = .45; pm.dispose();
  const hemi = new T.HemisphereLight('#ffffff', '#e9d6b8', .8), sun = new T.DirectionalLight('#fff3e0', 2.7), rim = new T.DirectionalLight('#dfe8ff', 1);
  rim.position.set(6, 5, -7); scene.add(hemi, sun, sun.target, rim);
  return { hemi, sun, rim };
}

// Runs `step(dt)` only while the element is on screen and the tab is visible. Steps are capped, so a pause never makes a jump.
export function runLoop(el, renderer, step) {
  let on = false, raf = 0, last = 0, slow = 0;
  const frame = now => {
    raf = requestAnimationFrame(frame); const ms = now - last; last = now;
    step(Math.min(.05, ms / 1000));
    if (ms > 30 && ms < 200) slow++; else slow = Math.max(0, slow - .5);
    if (slow > 40 && renderer.getPixelRatio() > 1) { renderer.setPixelRatio(Math.max(1, renderer.getPixelRatio() * .75)); slow = 0; } // a slow device draws fewer pixels
  };
  const set = () => { const want = on && !document.hidden; if (want && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } else if (!want && raf) { cancelAnimationFrame(raf); raf = 0; } };
  new IntersectionObserver(es => { on = es[es.length - 1].isIntersecting; set(); }).observe(el);
  document.addEventListener('visibilitychange', set);
}
export { T };
