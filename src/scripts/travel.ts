import { arrangeStops, type StopLabelSizes } from './arrangeStops';

const layout = document.querySelector<HTMLElement>('.travel-layout')!;
const map = layout.querySelector<HTMLElement>('.travel-map')!;
const slot = layout.querySelector<HTMLElement>('.map-slot')!;
const plane = map.querySelector<HTMLElement>('.map-plane')!;
const surface = map.querySelector<HTMLElement>('.map-surface')!;
const expanded = layout.querySelector<HTMLDialogElement>('#expanded-map')!;
const resizeButton = map.querySelector<HTMLButtonElement>('.map-size')!;
const tabs = layout.querySelectorAll<HTMLButtonElement>('[data-tab]');
const points = layout.querySelectorAll<HTMLButtonElement>('[data-point]');
const cards = map.querySelectorAll<HTMLElement>('[data-card]');
const sites = [...map.querySelectorAll<HTMLButtonElement>('[data-name]')];
const animals = layout.querySelectorAll<HTMLDetailsElement>('.animal-locations');
const animalTypes = layout.querySelectorAll<HTMLDetailsElement>('.animal-type');
const searchInput = layout.querySelector<HTMLInputElement>('.wildlife-search')!;
let searchQuery = '';
const filters = layout.querySelector<HTMLDialogElement>('#wildlife-filters')!;
const form = filters.querySelector('form')!;
let applied = new FormData(form);
let matches = sites;
let mode: 'route' | 'wildlife' = 'route';
const routeList = layout.querySelector<HTMLElement>('[data-route-list]')!;
const routePicker = layout.querySelector<HTMLDialogElement>('#routes')!;
const routeCard = map.querySelector<HTMLElement>('.route-card')!;
const sidebar = layout.querySelector<HTMLElement>('.travel-sidebar')!;
let trail: HTMLElement | null = null;
let stops: HTMLButtonElement[] = [];
let currentStop = 0;
let fitRoute = false;
const routeLabelSizes: StopLabelSizes = new Map();

function showSection(section: string) {
  for (const tab of tabs) {
    const active = tab.dataset.tab === section;
    tab.setAttribute('aria-pressed', String(active));
    document.getElementById(tab.getAttribute('aria-controls')!)!.hidden = !active;
  }
}

function selectPoint(point: string) {
  for (const button of points) {
    button.setAttribute('aria-pressed', String(button.dataset.point === point));
  }
  for (const card of cards) card.hidden = card.dataset.card !== point;
  if (mode === 'wildlife') highlightGroup();
  currentStop = stops.findIndex(pin => pin.dataset.point === point);
  routeCard.hidden = currentStop < 0 || !!map.querySelector('[data-card]:not([hidden])');
  if (!routeCard.hidden) {
    routeCard.querySelector('.travel-label')!.textContent = trail!.dataset.title!;
    routeCard.querySelector('.travel-name')!.textContent = stops[currentStop].dataset.title!;
    routeCard.querySelector('small')!.textContent = 'Stop ' + (currentStop + 1) + ' of ' + stops.length;
    routeCard.querySelector<HTMLButtonElement>('[data-step="-1"]')!.disabled = currentStop === 0;
    routeCard.querySelector<HTMLButtonElement>('[data-step="1"]')!.disabled = currentStop === stops.length - 1;
  }
}

const wildlifeLayer = map.querySelector<HTMLElement>('.wildlife')!;
const nearbyDialog = layout.querySelector<HTMLDialogElement>('#nearby-sites')!;
const nearbyList = nearbyDialog.querySelector<HTMLElement>('.nearby-list')!;
const groupedPins = new Map<HTMLButtonElement, HTMLButtonElement[]>();
let pinScale = 0;
let settleTimer: number | undefined;
let settleFrame = 0;

function highlightGroup() {
  for (const [button, pins] of groupedPins) {
    const selected = pins.find(pin => pin.getAttribute('aria-pressed') === 'true');
    const anchor = selected ?? pins[0];
    button.style.left = anchor.style.left;
    button.style.top = anchor.style.top;
    button.classList.toggle('selected', !!selected);
  }
}

// Group by screen distance so zooming separates pins, including across filters.
function updatePins() {
  pinScale = scale;
  const previous = new Map([...groupedPins].map(([button, pins]) => [pins[0], button]));
  groupedPins.clear();
  const groups: HTMLButtonElement[][] = [];
  for (const pin of matches) {
    const group = groups.find(([anchor]) => {
      const dx = Number(pin.dataset.lon) - Number(anchor.dataset.lon);
      const dy = Number(pin.dataset.lat) - Number(anchor.dataset.lat);
      return Math.hypot(dx, dy * stretch) * scale < 34;
    });
    if (group) group.push(pin);
    else groups.push([pin]);
  }
  const singles = new Set<HTMLButtonElement>();
  for (const group of groups) {
    const anchor = group[0];
    if (group.length === 1) {
      singles.add(anchor);
      continue;
    }
    const button = previous.get(anchor) ?? createGroupButton();
    previous.delete(anchor);
    groupedPins.set(button, group);
    if (button.textContent !== String(group.length)) button.textContent = String(group.length);
    button.setAttribute('aria-label', 'Explore ' + group.length + ' wildlife listings');
  }
  for (const button of previous.values()) button.remove();
  for (const pin of sites) {
    const hidden = !singles.has(pin);
    if (pin.hidden !== hidden) pin.hidden = hidden;
  }
  highlightGroup();
}

function createGroupButton() {
  const button = document.createElement('button');
  button.className = 'map-pin region site-group';
  button.setAttribute('aria-haspopup', 'dialog');
  button.dataset.open = nearbyDialog.id;
  button.addEventListener('click', () => {
    nearbyList.replaceChildren(...groupedPins.get(button)!.map(pin => {
      const item = document.createElement('button');
      item.className = 'travel-row';
      item.textContent = pin.getAttribute('aria-label');
      item.dataset.point = pin.dataset.point;
      item.dataset.open = pin.dataset.open;
      return item;
    }));
  });
  wildlifeLayer.append(button);
  return button;
}

function applyFilters(reset = true) {
  const groups = applied.getAll('group');
  const habitats = applied.getAll('habitat');
  const types = applied.getAll('type');
  const subtypes = applied.getAll('subtype');
  const months = applied.getAll('month');
  const words = searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean)
    .map(word => new RegExp('(^|[^a-z0-9])' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  const monthRange = applied.get('month-range') === 'best' ? 'bestMonths' : 'possibleMonths';
  matches = sites.filter(({dataset: site}) =>
    (!groups.length || groups.includes(site.group!)) &&
    (!habitats.length || habitats.includes(site.habitat!)) &&
    (!types.length || types.includes(site.type!)) &&
    (!subtypes.length || subtypes.includes(site.subtype!)) &&
    words.every(word => word.test(site.search!)) &&
    (!months.length || site[monthRange]!.split(',').some(month => months.includes(month)))
  );
  pinScale = 0;
  const visiblePoints = new Set(matches.map(pin => pin.dataset.point));
  for (const animal of animals) {
    let count = 0;
    for (const location of animal.querySelectorAll('button')) {
      location.hidden = !visiblePoints.has(location.dataset.point);
      if (!location.hidden) count++;
    }
    animal.hidden = !count;
    animal.querySelector('summary small')!.textContent = count === 1 ? '1 location' : count + ' locations';
  }
  for (const typeGroup of animalTypes) {
    const count = [...typeGroup.querySelectorAll<HTMLDetailsElement>('.animal-locations')]
      .filter(animal => !animal.hidden).length;
    typeGroup.hidden = !count;
    typeGroup.querySelector(':scope > summary small')!.textContent = count === 1 ? '1 animal' : count + ' animals';
  }
  const count = groups.length + habitats.length + types.length + subtypes.length + months.length + (words.length ? 1 : 0);
  for (const badge of layout.querySelectorAll('[data-count]')) badge.textContent = count ? '(' + count + ')' : '';
  layout.querySelector<HTMLElement>('[data-clear]')!.hidden = !count;
  if (mode === 'wildlife') reset ? resetView() : draw();
}

function showMode(next: typeof mode) {
  mode = next;
  for (const layer of layout.querySelectorAll<HTMLElement>('[data-layer]')) {
    layer.hidden = layer.dataset.layer !== mode;
  }
  for (const button of map.querySelectorAll('[data-mode]')) {
    button.setAttribute('aria-pressed', String(button.getAttribute('data-mode') === mode));
  }
  resetView();
}

// A zoom of 1 fits the world. Keep the centre in degrees across viewport changes.
const camera = { lon: 0, lat: 0, zoom: 1 };
let scale = 1;
let planeScale = 0;
let gestureScaleRatio = 1;
let viewportWidth = 0;
let viewportHeight = 0;
const stretch = 1.15;
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
function worldScale(width = viewportWidth, height = viewportHeight) {
  return Math.min((width - 24) / 360, (height - 100) / (180 * stretch));
}

function setRoute(id?: string) {
  routeLabelSizes.clear();
  trail = id ? map.querySelector<HTMLElement>(`[data-trail="${id}"]`) : null;
  stops = trail ? [...trail.querySelectorAll<HTMLButtonElement>('[data-point]')] : [];
  routeList.hidden = !!trail;
  for (const view of layout.querySelectorAll<HTMLElement>('[data-itinerary], [data-trail]')) {
    view.hidden = (view.dataset.itinerary ?? view.dataset.trail) !== id;
  }
  map.classList.toggle('on-route', !!trail);
  fitRoute = !!trail;
  sidebar.scrollTop = 0;
}

function frameRoute(width: number, height: number) {
  const lon = stops.map(pin => Number(pin.dataset.lon));
  const lat = stops.map(pin => Number(pin.dataset.lat));
  const west = Math.min(...lon), east = Math.max(...lon);
  const south = Math.min(...lat), north = Math.max(...lat);
  const top = expanded.open ? 162 : 102;
  const bottom = width <= 610 ? 150 : 175;
  const size = Math.min((width - Math.min(240, width * .43)) / (east - west),
    Math.max(100, height - top - bottom) / ((north - south) * stretch));
  camera.zoom = size / worldScale(width, height);
  camera.lon = (west + east) / 2;
  camera.lat = (south + north) / 2 + (top - bottom) / (2 * stretch * size);
}

function mapOriginY(height: number, pixelsPerDegree: number) {
  return height * (trail ? .5 : pixelsPerDegree >= 24 ? .4 : .47);
}

function draw(duringGesture = false) {
  const width = duringGesture ? viewportWidth : surface.clientWidth;
  const height = duringGesture ? viewportHeight : surface.clientHeight;
  if (!width || !height) return;
  if (width !== viewportWidth || height !== viewportHeight) {
    routeLabelSizes.clear();
    viewportWidth = width;
    viewportHeight = height;
  }
  if (fitRoute) frameRoute(width, height);
  scale = worldScale() * camera.zoom;
  const local = scale >= 24;
  const y = mapOriginY(height, scale);
  camera.lon = clamp(camera.lon, Math.max(0, 180 - width * .45 / scale));
  camera.lat = clamp(camera.lat, Math.max(0, 90 - height * .4 / (scale * stretch)));
  // Scale the overview and wildlife map during a pinch, then resize once it settles.
  // Active routes lay out their stop labels against the current viewport on each frame.
  if (planeScale !== scale && (!duringGesture || !planeScale || trail)) {
    if (!planeScale) {
      plane.style.left = '0';
      plane.style.top = '0';
      plane.style.transformOrigin = '0 0';
    }
    planeScale = scale;
    plane.style.setProperty('--unit', String(100 / scale));
    plane.style.width = 360 * scale + 'px';
    plane.style.height = 180 * scale * stretch + 'px';
  }
  const ratio = scale / planeScale;
  if (ratio !== gestureScaleRatio) {
    gestureScaleRatio = ratio;
    plane.style.setProperty('--pin-scale', String(1 / ratio));
  }
  const left = width / 2 - (camera.lon + 180) * scale;
  const top = y + (camera.lat - 90) * scale * stretch;
  plane.style.transform = `translate(${left}px, ${top}px) scale(${ratio})`;
  map.classList.toggle('local', local);
  map.classList.toggle('overview', camera.zoom < 2.5);
  cancelSettle();
  const needsGroups = mode === 'wildlife' && pinScale !== scale;
  if (duringGesture && (needsGroups || planeScale !== scale)) {
    settleTimer = window.setTimeout(() => {
      settleFrame = requestAnimationFrame(() => {
        if (!gestureFrame) draw();
      });
    }, 140);
  } else if (needsGroups) {
    updatePins();
  }
  if (trail) arrangeStops(stops, scale, scale * stretch, camera, width, height, routeLabelSizes);
}

function resetView() {
  cancelGesture();
  if (trail) setRoute();
  for (const empty of layout.querySelectorAll<HTMLElement>('[data-empty]')) empty.hidden = mode !== 'wildlife' || matches.length > 0;
  camera.lon = camera.lat = 0;
  camera.zoom = 1;
  const selected = [...points].find(button => button.getAttribute('aria-pressed') === 'true')?.dataset.point;
  selectPoint(mode === 'route' ? 'overview' : matches.some(pin => pin.dataset.point === selected) ? selected! : '');
  draw();
}

function zoomBy(factor: number, x = viewportWidth / 2, y = viewportHeight / 2) {
  const old = camera.zoom;
  camera.zoom = Math.max(1, Math.min(300, old * factor));
  if (camera.zoom === old) return false;
  fitRoute = false;
  // Keep the point under the cursor fixed as the regional labels appear.
  const oldScale = worldScale() * old;
  const nextScale = worldScale() * camera.zoom;
  camera.lon += (x - viewportWidth / 2) * (1 / oldScale - 1 / nextScale);
  camera.lat += ((y - mapOriginY(viewportHeight, nextScale)) / nextScale
    - (y - mapOriginY(viewportHeight, oldScale)) / oldScale) / stretch;
  return true;
}

function showRegion(longitude: number, latitude: number) {
  camera.lon = longitude;
  camera.lat = latitude;
  const regionScale = Math.max(26, Math.min(surface.clientWidth / 10.6, surface.clientHeight / 12.5));
  camera.zoom = regionScale / worldScale(surface.clientWidth, surface.clientHeight);
  draw();
}

function revealPoint(point: string) {
  cancelGesture();
  const pin = map.querySelector<HTMLElement>(`[data-point="${point}"]`)!;
  if (mode === 'route') {
    const id = pin.closest<HTMLElement>('[data-trail]')!.dataset.trail;
    if (trail?.dataset.trail !== id) setRoute(id);
    if (!fitRoute) {
      camera.lon = Number(pin.dataset.lon);
      camera.lat = Number(pin.dataset.lat);
    }
    draw();
  } else {
    showRegion(Number(pin.dataset.lon), Number(pin.dataset.lat));
  }
  selectPoint(point);
}

function revealMap() {
  if (!expanded.open && window.matchMedia('(max-width: 760px)').matches) {
    slot.scrollIntoView({ block: 'center' });
  }
}

const pointers = new Map<number, PointerEvent>();
let gestureFrame = 0;
let panX = 0;
let panY = 0;
let zoomFactor = 1;
let zoomX = 0;
let zoomY = 0;

function cancelSettle() {
  window.clearTimeout(settleTimer);
  cancelAnimationFrame(settleFrame);
  settleFrame = 0;
}

function cancelGesture() {
  cancelAnimationFrame(gestureFrame);
  gestureFrame = 0;
  panX = panY = 0;
  zoomFactor = 1;
}

function scheduleGesture() {
  cancelSettle();
  if (gestureFrame) return;
  gestureFrame = requestAnimationFrame(() => {
    gestureFrame = 0;
    if (!viewportWidth || !viewportHeight) {
      cancelGesture();
      return;
    }
    let zoomed = false;
    if (zoomFactor !== 1) {
      const bounds = surface.getBoundingClientRect();
      zoomed = zoomBy(zoomFactor, zoomX - bounds.left, zoomY - bounds.top);
    }
    const gestureScale = worldScale() * camera.zoom;
    const moved = panX !== 0 || panY !== 0;
    if (moved) {
      fitRoute = false;
      camera.lon -= panX / gestureScale;
      camera.lat += panY / (gestureScale * stretch);
    }
    const reachedOverview = zoomed && camera.zoom === 1;
    panX = panY = 0;
    zoomFactor = 1;
    if (reachedOverview) resetView();
    else if (zoomed || moved || planeScale !== scale || (mode === 'wildlife' && pinScale !== scale)) draw(true);
  });
}

function queueZoom(factor: number, x: number, y: number) {
  zoomFactor *= factor;
  zoomX = x;
  zoomY = y;
  scheduleGesture();
}

// Browsers on Windows report touchpad pinches as Ctrl+wheel events.
map.addEventListener('wheel', event => {
  if (!event.ctrlKey || !event.cancelable) return;
  event.preventDefault();
  const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
  queueZoom(Math.exp(-clamp(event.deltaY * unit, 60) / 100), event.clientX, event.clientY);
}, { passive: false });

function pinchDistance() {
  const [a, b] = pointers.values();
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}

surface.addEventListener('pointerdown', event => {
  if (event.button !== 0 || (event.target as Element).closest('button')) return;
  surface.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, event);
});
surface.addEventListener('pointermove', event => {
  const previous = pointers.get(event.pointerId);
  if (!previous) return;
  const distance = pointers.size === 2 ? pinchDistance() : 0;
  pointers.set(event.pointerId, event);
  if (distance) {
    const [a, b] = pointers.values();
    panX += (event.clientX - previous.clientX) / 2;
    panY += (event.clientY - previous.clientY) / 2;
    queueZoom(pinchDistance() / distance, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
  } else if (pointers.size === 1) {
    panX += event.clientX - previous.clientX;
    panY += event.clientY - previous.clientY;
    scheduleGesture();
  }
});
surface.addEventListener('lostpointercapture', event => pointers.delete(event.pointerId));

function expandMap() {
  cancelGesture();
  expanded.append(map);
  resizeButton.setAttribute('aria-label', 'Shrink map');
  expanded.showModal();
  map.querySelector<HTMLButtonElement>('.map-back')!.focus();
  draw();
}

expanded.addEventListener('close', () => {
  cancelGesture();
  slot.append(map);
  resizeButton.setAttribute('aria-label', 'Expand map');
  draw();
  if (document.activeElement === document.body) resizeButton.focus({ preventScroll: true });
});

form.addEventListener('submit', event => {
  event.preventDefault();
  applied = new FormData(form);
  applyFilters();
  filters.close();
});

searchInput.addEventListener('input', () => {
  searchQuery = searchInput.value;
  applyFilters(false);
});

function locateExperience(id: string) {
  for (const panel of layout.querySelectorAll<HTMLDialogElement>('.travel-dialog[open]')) panel.close();
  const targets = [...cards].filter(card => card.dataset.open === id || card.dataset.experience === id);
  const target = targets.find(card => card.dataset.card!.startsWith(mode)) ?? targets[0];
  if (!target) return;
  const point = target.dataset.card!;
  showSection('atlas');
  showMode(point.startsWith('route') ? 'route' : 'wildlife');
  if (mode === 'wildlife' && !matches.some(pin => pin.dataset.point === point)) {
    applied = new FormData();
    searchQuery = '';
    searchInput.value = '';
    applyFilters();
  }
  revealPoint(point);
  revealMap();
  target.focus({ preventScroll: true });
}

layout.addEventListener('click', event => {
  const element = event.target as HTMLElement;
  if (element instanceof HTMLDialogElement && element !== expanded) {
    const bounds = element.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) element.close();
    return;
  }
  const button = element.closest('button');
  if (!button) return;
  const data = button.dataset;
  if (data.tab) showSection(data.tab);
  if (data.mode && mode !== data.mode) showMode(data.mode as typeof mode);
  if (data.route) {
    routePicker.close();
    showSection('atlas');
    setRoute(data.route);
    revealPoint(stops[0].dataset.point!);
    revealMap();
  }
  if (data.step) {
    const pin = stops[currentStop + Number(data.step)];
    if (pin) revealPoint(pin.dataset.point!);
  }
  if (data.clear !== undefined) {
    applied = new FormData();
    searchQuery = '';
    searchInput.value = '';
    applyFilters();
  }
  if (data.point) {
    if (nearbyDialog.contains(button)) nearbyDialog.close();
    if (map.contains(button)) selectPoint(data.point);
    else {
      revealPoint(data.point);
      revealMap();
    }
  }
  if (data.expandTypes !== undefined) {
    for (const group of animalTypes) group.open = true;
  }
  if (data.collapseTypes !== undefined) {
    for (const group of animalTypes) group.open = false;
    for (const animal of animals) animal.open = false;
  }
  if (data.zoom === 'reset') resetView();
  if (data.zoom === 'in' || data.zoom === 'out') {
    cancelGesture();
    if (zoomBy(data.zoom === 'in' ? 1.6 : 1 / 1.6)) {
      if (camera.zoom === 1) resetView();
      else draw();
    }
  }
  if (data.expand !== undefined) {
    if (expanded.open) expanded.close();
    else expandMap();
  }
  if (data.open) {
    const panel = document.getElementById(data.open) as HTMLDialogElement;
    if (panel === filters) {
      form.reset();
      for (const input of form.querySelectorAll('input')) {
        if (applied.has(input.name)) input.checked = applied.getAll(input.name).includes(input.value);
      }
    }
    panel.showModal();
    panel.scrollTop = 0;
  }
  if (data.close !== undefined) button.closest('dialog')?.close();
  if (data.locate) locateExperience('experience-' + data.locate);
});

applyFilters();
new ResizeObserver(() => draw()).observe(surface);
document.fonts.ready.then(() => {
  routeLabelSizes.clear();
  if (trail) draw();
});
draw();
