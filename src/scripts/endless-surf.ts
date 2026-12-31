import { drawSurf } from './surf-art';
import { advanceRide, createRide, move, metres, points, type Move } from './surf-ride';
import { createDuckInput } from './surf-input';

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

  const duckInput = createDuckInput();
  function syncDuck(now = performance.now()) {
    run.downHeld = duckInput.isHeld(now);
  }

  function clearDuck() {
    duckInput.clear();
    run.downHeld = false;
  }

  function releasePointer(event: PointerEvent) {
    duckInput.releasePointer(event.pointerId);
    syncDuck();
  }

  function change(to: Phase) {
    clearDuck();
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

  function control(kind: Move) {
    if (kind === 'jump') return action();
    if (phase !== 'riding') return;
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
      syncDuck(now);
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
      // A capture request can fail during an interrupted gesture. Global
      // pointer release listeners still handle that gesture safely.
      try { button.setPointerCapture(event.pointerId); } catch { /* Use global release. */ }
      ride.focus({ preventScroll: true });
      if (kind === 'down' && phase === 'riding') duckInput.pressPointer(event.pointerId, event.pointerType);
      control(kind);
    });
    button.addEventListener('lostpointercapture', releasePointer);
    button.addEventListener('click', event => {
      if (event.detail !== 0) return;
      control(kind);
      // A keyboard or assistive-technology click is a tap, not a held pointer.
      syncDuck();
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
  // Capture releases even if another element stops propagation, or if the
  // pointer finishes outside the button that started the gesture.
  window.addEventListener('keyup', event => {
    duckInput.releaseKey(event.code);
    syncDuck();
  }, true);
  for (const name of ['pointerdown', 'pointerup', 'pointercancel'] as const) {
    // Pointerdown also clears any stale hold if the browser reuses a pointer ID.
    window.addEventListener(name, releasePointer, true);
  }
  window.addEventListener('pointermove', event => {
    if (event.pointerType !== 'touch' && !(event.buttons & 1)) releasePointer(event);
  }, true);
  for (const name of ['touchend', 'touchcancel'] as const) {
    window.addEventListener(name, event => {
      if (!event.touches.length) {
        duckInput.releaseTouches();
        syncDuck();
      }
    }, { capture: true, passive: true });
  }
  document.addEventListener('keydown', event => {
    if (!visible || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target !== document.body && !(event.target instanceof Node && root.contains(event.target)))) return;
    if (event.code === 'Space' && event.target !== document.body && event.target !== ride) return;
    const kind = controls[event.code];
    if (kind && (phase === 'riding' || kind === 'jump')) {
      event.preventDefault();
      if (kind === 'down') {
        const now = performance.now();
        if (event.repeat) duckInput.repeatKey(event.code, now);
        else duckInput.pressKey(event.code, now);
      }
      if (!event.repeat) control(kind);
    } else if (!event.repeat && (event.code === 'KeyP' || event.code === 'Escape')) {
      if (phase === 'paused' && event.code === 'KeyP') action();
      else pauseRide();
    }
  });
  root.addEventListener('focusout', event => {
    if (!(event.relatedTarget instanceof Node && root.contains(event.relatedTarget))) clearDuck();
  });
  document.addEventListener('focusin', event => {
    if (event.target !== document.body && !(event.target instanceof Node && root.contains(event.target))) clearDuck();
  }, true);
  window.addEventListener('contextmenu', clearDuck, true);
  window.addEventListener('blur', pauseRide);
  window.addEventListener('pagehide', pauseRide);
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
