import { drawSurf } from './surf-art';
import { advanceRide, createRide, move, metres, points, type Move } from './surf-ride';

const scoreKey = 'wildatlas:surf-best-points';
type Phase = 'ready' | 'riding' | 'paused' | 'wipeout';

export function mountSurf(root: HTMLElement) {
  const canvas = root.querySelector('canvas')!;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const ride = root.querySelector<HTMLButtonElement>('.ride')!;
  const prompt = root.querySelector<HTMLElement>('.prompt')!;
  const pause = root.querySelector<HTMLButtonElement>('.pause')!;
  const moveName = root.querySelector<HTMLElement>('.move-name')!;
  const status = root.querySelector<HTMLElement>('[role=status]')!;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let best = 0;
  try {
    const saved = Number(localStorage.getItem(scoreKey));
    if (Number.isSafeInteger(saved) && saved > 0) best = saved;
  } catch { /* Keep the record in memory when storage is unavailable. */ }

  let phase: Phase = 'ready';
  let clock = 0, lastFrame = 0, frame = 0, restartAt = 0;
  let run = createRide();
  let visible = false;

  function paint() {
    const name = run.airTime && phase === 'riding' ? 'Kickflip' : 'Walk';
    if (moveName.textContent !== name) moveName.textContent = name;
    drawSurf(ctx!, { clock, run, best, phase });
  }

  function animate() {
    if (visible && !frame && (phase === 'riding' || (phase === 'ready' && !reducedMotion.matches))) {
      frame = requestAnimationFrame(tick);
    }
  }

  const held = new Set<string>();
  function release(id: string) {
    held.delete(id);
    run.downHeld = held.size > 0;
  }

  function change(to: Phase) {
    held.clear();
    run.downHeld = false;
    phase = to;
    pause.hidden = to !== 'riding';
    prompt.hidden = to === 'riding';
    const label = { ready: 'Play', riding: 'Jump or flip', paused: 'Resume', wipeout: 'Play again' }[to];
    prompt.textContent = label;
    ride.setAttribute('aria-label', to === 'ready' ? 'Play Surf Goat' : label);
    status.textContent = to === 'wipeout' ? 'Wipeout! ' + metres(run) + ' metres, ' + points(run) + ' points. Best ' + best + ' points.'
      : to === 'paused' ? 'Paused' : to === 'riding' ? 'Surfing. Press P to pause.' : '';
    lastFrame = 0;
    paint();
    animate();
  }

  function action() {
    if (phase === 'riding') {
      move(run, 'jump');
      return;
    }
    if (phase !== 'paused') {
      if (performance.now() < restartAt) return;
      run = createRide();
    }
    change('riding');
  }

  function control(kind: Move, id: string) {
    if (kind === 'jump') return action();
    if (phase !== 'riding') return;
    if (kind === 'down') held.add(id);
    move(run, kind);
  }

  function wipeout() {
    if (points(run) > best) {
      best = points(run);
      try { localStorage.setItem(scoreKey, String(best)); } catch { /* In-memory only. */ }
    }
    restartAt = performance.now() + 350;
    change('wipeout');
  }

  function tick(now: number) {
    frame = 0;
    const dt = lastFrame ? Math.min((now - lastFrame) / 1000, .05) : 0;
    lastFrame = now;
    if (phase === 'riding') {
      clock += dt;
      for (let left = dt; left > 0; left -= 1 / 120) {
        if (!advanceRide(run, Math.min(left, 1 / 120), canvas.width)) return wipeout();
      }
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
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-surf-action]')) {
    const kind = button.dataset.surfAction as Move;
    button.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      ride.focus({ preventScroll: true });
      control(kind, String(event.pointerId));
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      button.addEventListener(name, event => release(String(event.pointerId)));
    }
    button.addEventListener('click', event => {
      if (event.detail !== 0) return;
      control(kind, 'click');
      release('click');
    });
  }
  pause.addEventListener('click', () => {
    pauseRide();
    ride.focus({ preventScroll: true });
  });
  const controls: Record<string, Move> = {
    ArrowUp: 'jump', KeyW: 'jump', Space: 'jump',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'spin', KeyA: 'spin',
    ArrowRight: 'walk', KeyD: 'walk',
  };
  document.addEventListener('keyup', event => release(event.code));
  document.addEventListener('keydown', event => {
    if (!visible || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target !== document.body && !(event.target instanceof Node && root.contains(event.target)))) return;
    if (event.code === 'Space' && event.target !== document.body && event.target !== ride) return;
    const kind = controls[event.code];
    if (kind && (phase === 'riding' || kind === 'jump')) {
      event.preventDefault();
      if (!event.repeat) control(kind, event.code);
    } else if (!event.repeat && (event.code === 'KeyP' || event.code === 'Escape')) {
      if (phase === 'paused' && event.code === 'KeyP') action();
      else pauseRide();
    }
  });
  window.addEventListener('blur', pauseRide);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseRide(); });
  reducedMotion.addEventListener('change', animate);
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .5;
    if (!visible) pauseRide();
    else animate();
  }, { threshold: .5 }).observe(canvas);
  new ResizeObserver(() => {
    const width = Math.round(canvas.height * canvas.clientWidth / canvas.clientHeight);
    if (!width || !Number.isFinite(width)) return;
    canvas.width = width;
    paint();
  }).observe(canvas);
  root.hidden = false;
  paint();
}
