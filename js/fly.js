// The two live 3D moments: the co-pilot in the hero and the take-off. The 3D code (js/3d/) only loads when it is needed.
// Without WebGL the hero stays as it was, and the take-off still works as a plain checklist.
(function () {
  const $ = s => document.querySelector(s), reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const gl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } })();
  const thrifty = navigator.connection && navigator.connection.saveData;

  // ---------- hero: he jumps in once the intro, the header and the phone are done ----------
  const cop = $('#cop3d');
  if (gl && !reduce && !thrifty) {
    const ready = () => { const c = document.body.classList; return !['intro', 'intro-first', 'typing', 'phone-wait'].some(k => c.contains(k)) && !$('.ptr') && !$('.peek') && (c.contains('hero-done') || performance.now() > 25000); };
    let calm = 0;
    const timer = setInterval(() => {
      if (!cop.offsetParent) return;
      calm = ready() ? calm + 1 : 0; if (calm < 2) return; // the intro, the pointer and the first peek are over
      if (cop.getBoundingClientRect().bottom < 0) return;
      clearInterval(timer); import('./3d/copilot.js').then(m => m.start()).catch(() => {});
    }, 250);
  }

  // ---------- take-off ----------
  const sec = $('#takeoff'), items = [...document.querySelectorAll('.tk-item')], bar = $('#tk-bar'), count = $('#tk-count'), end = $('#tk-end'), ui = $('#tk-ui'), live = $('#tk-live');
  let scene = null, queue = [], going = 0;
  const done = () => { sec.classList.add('done'); end.inert = false; live.textContent = 'The plane drew a check mark in the sky.'; };
  const paint = () => {
    const n = items.filter(b => b.getAttribute('aria-pressed') === 'true').length; bar.style.width = n / items.length * 100 + '%'; count.textContent = n + '/' + items.length;
    items.forEach(b => b.classList.remove('next')); const next = items.find(b => b.getAttribute('aria-pressed') !== 'true'); if (next) next.classList.add('next'); return n;
  };
  function go() {
    live.textContent = 'All four are ticked. The plane is taking off.';
    going = setTimeout(() => { sec.classList.add('flying'); ui.inert = true; if (scene) scene.takeOff(); else done(); }, reduce ? 300 : 1500); // a moment to see the last item happen
  }
  items.forEach(b => b.addEventListener('click', () => {
    if (b.getAttribute('aria-pressed') === 'true') return; b.setAttribute('aria-pressed', 'true');
    if (scene) scene.tick(b.dataset.k); else queue.push(b.dataset.k);
    if (paint() === items.length) go();
  }));
  $('#tk-again').addEventListener('click', () => {
    clearTimeout(going); sec.classList.remove('done', 'flying'); end.inert = true; ui.inert = false; live.textContent = ''; queue = [];
    items.forEach(b => b.setAttribute('aria-pressed', 'false')); paint(); if (scene) scene.reset(); items[0].focus({ preventScroll: true });
  });
  paint();
  // phones: the plane stands between the headline and the card, so the picture moves by where that gap is
  const shift = () => { const a = $('.tk-head').getBoundingClientRect().bottom, c = $('#tk-card').getBoundingClientRect().top, r = sec.getBoundingClientRect(); return ((a + c) / 2 - r.top) / r.height - .5; };
  if (gl) {
    const io = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return; io.disconnect();
      import('./3d/takeoff.js').then(m => m.start({ section: sec, canvas: $('#tk-canvas'), done, reduce, shift })).then(s => { scene = s; sec.classList.add('is3d'); queue.forEach(k => s.tick(k)); if (sec.classList.contains('flying') && !sec.classList.contains('done')) s.takeOff(); }).catch(e => { console.warn('3D take-off is not available', e); });
    }, { rootMargin: '1400px 0px' }); io.observe(sec);
  }
})();
