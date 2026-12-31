import { drawSurf, type Hazard } from './surf-art';

const scoreKey = 'wildatlas:surf-best';
type Phase = 'ready' | 'riding' | 'paused' | 'wipeout';

export function mountSurf(root: HTMLElement) {
  const canvas = root.querySelector('canvas')!;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const ride = root.querySelector<HTMLButtonElement>('.ride')!;
  const prompt = root.querySelector<HTMLElement>('.prompt')!;
  const pause = root.querySelector<HTMLButtonElement>('.pause')!;
  const status = root.querySelector<HTMLElement>('[role=status]')!;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let best = 0;
  try {
    const saved = Number(localStorage.getItem(scoreKey));
    if (Number.isSafeInteger(saved) && saved > 0) best = saved;
  } catch { /* Keep the record in memory when storage is unavailable. */ }

  let phase: Phase = 'ready';
  let clock = 0, elapsed = 0, distance = 0, height = 0, velocity = 0;
  let next = 0, jumpBuffer = 0, lastFrame = 0, frame = 0, restartAt = 0;
  let hazards: Hazard[] = [];
  let visible = false;
  const rider = () => Math.round(canvas.width * .21);
  const metres = () => Math.floor(distance / 10);

  function paint() {
    drawSurf(ctx!, { clock, distance, height, velocity, hazards, rider: rider(),
      score: metres(), best, phase });
  }

  function animate() {
    if (visible && !frame && (phase === 'riding' || (phase === 'ready' && !reducedMotion.matches))) {
      frame = requestAnimationFrame(tick);
    }
  }

  function change(to: Phase) {
    phase = to;
    pause.hidden = to !== 'riding';
    prompt.hidden = to === 'riding';
    const label = { ready: 'Play', riding: 'Jump', paused: 'Resume', wipeout: 'Play again' }[to];
    prompt.textContent = label;
    ride.setAttribute('aria-label', to === 'ready' ? 'Play Endless Surf' : label);
    status.textContent = to === 'wipeout' ? 'Wipeout! ' + metres() + ' metres. Best ' + best + ' metres.'
      : to === 'paused' ? 'Paused' : to === 'riding' ? 'Surfing. Press P to pause.' : '';
    lastFrame = 0;
    paint();
    animate();
  }

  function action() {
    if (phase === 'riding') {
      jumpBuffer = .11;
      return;
    }
    if (phase !== 'paused') {
      if (performance.now() < restartAt) return;
      hazards = [];
      elapsed = distance = height = velocity = next = jumpBuffer = 0;
    }
    change('riding');
  }

  function step(dt: number) {
    elapsed += dt;
    const speed = Math.min(238, 125 + elapsed * 3);
    distance += speed * dt;
    if (jumpBuffer > 0 && height === 0) velocity = 258;
    jumpBuffer -= dt;
    velocity -= 590 * dt;
    height = Math.max(0, height + velocity * dt);
    if (height === 0) velocity = 0;

    // Spawn by time, leaving room for a full jump and landing at every speed.
    next -= dt;
    if (next <= 0) {
      hazards.push({ x: canvas.width + 18, rock: hazards.length === 0 && elapsed < 1 || Math.random() < .55 });
      next = Math.max(1.23, 1.95 - elapsed * .016) + Math.random() * .8;
    }
    for (const hazard of hazards) {
      hazard.x -= speed * dt;
      // Forgive the tips of the board and the edges of the spray.
      if (Math.abs(hazard.x - rider()) < 22 && height < (hazard.rock ? 16 : 20)) {
        if (metres() > best) {
          best = metres();
          try { localStorage.setItem(scoreKey, String(best)); } catch { /* In-memory only. */ }
        }
        restartAt = performance.now() + 350;
        change('wipeout');
        return;
      }
    }
    if (hazards[0]?.x < -24) hazards.shift();
  }

  function tick(now: number) {
    frame = 0;
    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, .05) : 0;
    lastFrame = now;
    if (phase === 'riding') {
      clock += dt;
      for (let left = dt; left > 0 && phase === 'riding'; left -= 1 / 120) step(Math.min(left, 1 / 120));
    } else if (phase === 'ready' && !reducedMotion.matches) clock += dt;
    paint();
    animate();
  }

  function pauseRide() {
    if (phase === 'riding') change('paused');
  }
  ride.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary) return;
    ride.focus({ preventScroll: true });
    action();
  });
  ride.addEventListener('click', event => { if (event.detail === 0) action(); });
  pause.addEventListener('click', () => {
    pauseRide();
    ride.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', event => {
    if (!visible || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target !== document.body && event.target !== ride)) return;
    if (event.code === 'Space' || event.code === 'ArrowUp') {
      event.preventDefault();
      if (!event.repeat) action();
    } else if (!event.repeat && (event.code === 'KeyP' || event.code === 'Escape')) {
      if (phase === 'paused' && event.code === 'KeyP') action();
      else pauseRide();
    }
  });
  window.addEventListener('blur', pauseRide);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseRide(); });
  reducedMotion.addEventListener('change', animate);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) pauseRide();
    else animate();
  }, { threshold: .5 }).observe(canvas);
  new ResizeObserver(() => {
    const width = Math.round(canvas.height * canvas.clientWidth / canvas.clientHeight);
    if (!width || !Number.isFinite(width)) return;
    const oldX = rider();
    canvas.width = width;
    for (const hazard of hazards) hazard.x += rider() - oldX;
    paint();
  }).observe(canvas);
  root.hidden = false;
  paint();
}
