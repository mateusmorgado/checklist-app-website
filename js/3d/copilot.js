// Hero: the co-pilot jumps in next to the phone, looks at the pointer, and salutes when tapped.
import { T, character, makeRenderer, lights, runLoop, damp, clamp, back } from './crew.js';

const box = document.getElementById('cop3d');

export async function start() {
  const canvas = box.querySelector('canvas'), btn = box.querySelector('.cop-hit'), bubble = box.querySelector('.cop-say');
  const renderer = makeRenderer(canvas), scene = new T.Scene(), cam = new T.PerspectiveCamera(20, 1, .1, 60);
  const { sun } = lights(scene, renderer);
  sun.position.set(-4, 8, 8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;
  Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -2 });
  const bot = await character('robot'); scene.add(bot.root);
  const spot = new T.Mesh(new T.CircleGeometry(.62, 40), new T.MeshBasicMaterial({ color: '#111', transparent: true, opacity: .9, toneMapped: false }));
  spot.rotation.x = -Math.PI / 2; spot.position.y = .005; spot.scale.y = .62; scene.add(spot);
  cam.position.set(0, 1.75, 9.2); cam.lookAt(0, 1.3, 0);
  const fit = () => { const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  fit(); new ResizeObserver(fit).observe(box);

  // where to look: the pointer, or a slow glance around on touch screens
  let look = null, t = 0, yaw = 0, pitch = 0, hopAt = -9, salute = 0, spin = 0;
  addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const r = box.getBoundingClientRect(); look = { x: clamp((e.clientX - r.left - r.width / 2) / (innerWidth * .4), -1, 1), y: clamp((e.clientY - r.top - r.height * .35) / (innerHeight * .5), -1, 1) }; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { look = null; });
  const hop = () => { if (t - hopAt < .9) return; hopAt = t; salute = t + 1.7; spin += Math.PI * 2; };
  btn.addEventListener('click', () => { hop(); say(); });

  let hideAt = 0;
  function say() { bubble.classList.remove('off'); clearTimeout(hideAt); hideAt = setTimeout(() => bubble.classList.add('off'), 7000); }
  box.classList.add('is3d');
  renderer.compile(scene, cam);
  let greeted = false;

  runLoop(box, renderer, dt => {
    t += dt; if (!greeted && t > 1.15) { greeted = true; salute = t + 1.7; say(); }
    const inK = clamp(t / .75), arc = Math.sin(inK * Math.PI) * .55, h = clamp((t - hopAt) / .8), hopY = h < 1 ? Math.sin(h * Math.PI) * .62 : 0;
    const land = t > .75 && t < 1.1 ? Math.sin((t - .75) / .35 * Math.PI) * .13 : (t - hopAt > .8 && t - hopAt < 1.1 ? Math.sin((t - hopAt - .8) / .3 * Math.PI) * .1 : 0);
    const breathe = Math.sin(t * 2.4) * .008;
    bot.root.position.y = (inK - 1) * 3.4 + arc + hopY; // up from below the edge, over the top, down on its feet
    bot.root.scale.set(1 + land * .6, 1 - land + breathe, 1 + land * .6);
    const l = look || { x: Math.sin(t * .7) * .5, y: Math.sin(t * .43) * .25 };
    yaw = damp(yaw, l.x * 48, 7, dt); pitch = damp(pitch, l.y * 20, 7, dt);
    bot.root.rotation.y = yaw * .35 * Math.PI / 180 - .12 + (h < 1 ? spin * back(h) : 0);
    const wave = t < salute ? 1 : 0; bot.arm = damp(bot.arm || 8, wave ? 152 + Math.sin(t * 15) * 16 : 8, 12, dt);
    bot.pose({ yaw: yaw * .65, pitch, tilt: Math.sin(t * 1.3) * 2, lUp: 8 + Math.sin(t * 2.4) * 2 + hopY * 70, rUp: bot.arm });
    bot.blink(t);
    const s = clamp(1 - bot.root.position.y * .5, .3, 1); spot.scale.set(s, s * .62, 1); spot.visible = inK > .6;
    renderer.render(scene, cam);
  });
}
