import { arrangeStops } from './arrangeStops';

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
  for (const button of groupedPins.keys()) button.remove();
  groupedPins.clear();
  for (const pin of sites) pin.hidden = true;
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
  for (const group of groups) {
    const anchor = group[0];
    if (group.length === 1) {
      anchor.hidden = false;
      continue;
    }
    const button = document.createElement('button');
    button.className = 'map-pin region site-group';
    groupedPins.set(button, group);
    button.textContent = String(group.length);
    button.setAttribute('aria-label', 'Explore ' + group.length + ' wildlife listings');
    button.setAttribute('aria-haspopup', 'dialog');
    button.dataset.open = nearbyDialog.id;
    button.addEventListener('click', () => {
      nearbyList.replaceChildren(...group.map(pin => {
        const item = document.createElement('button');
        item.className = 'travel-row';
        item.textContent = pin.getAttribute('aria-label');
        item.dataset.point = pin.dataset.point;
        item.dataset.open = pin.dataset.open;
        return item;
      }));
    });
    wildlifeLayer.append(button);
  }
  highlightGroup();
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
const stretch = 1.15;
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
function worldScale() {
  return Math.min((surface.clientWidth - 24) / 360, (surface.clientHeight - 100) / (180 * stretch));
}

function setRoute(id?: string) {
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
  camera.zoom = size / worldScale();
  camera.lon = (west + east) / 2;
  camera.lat = (south + north) / 2 + (top - bottom) / (2 * stretch * size);
}

function mapOriginY(height: number, pixelsPerDegree: number) {
  return height * (trail ? .5 : pixelsPerDegree >= 24 ? .4 : .47);
}

function draw() {
  const width = surface.clientWidth;
  const height = surface.clientHeight;
  if (!width || !height) return;
  if (fitRoute) frameRoute(width, height);
  scale = worldScale() * camera.zoom;
  const local = scale >= 24;
  const y = mapOriginY(height, scale);
  plane.style.setProperty('--unit', String(100 / scale));
  camera.lon = clamp(camera.lon, Math.max(0, 180 - width * .45 / scale));
  camera.lat = clamp(camera.lat, Math.max(0, 90 - height * .4 / (scale * stretch)));
  plane.style.width = 360 * scale + 'px';
  plane.style.height = 180 * scale * stretch + 'px';
  plane.style.left = width / 2 - camera.lon * scale + 'px';
  plane.style.top = y + camera.lat * scale * stretch + 'px';
  map.classList.toggle('local', local);
  map.classList.toggle('overview', camera.zoom < 2.5);
  if (mode === 'wildlife' && pinScale !== scale) updatePins();
  if (trail) arrangeStops(stops, scale, scale * stretch, camera, width, height);
}

function resetView() {
  if (trail) setRoute();
  for (const empty of layout.querySelectorAll<HTMLElement>('[data-empty]')) empty.hidden = mode !== 'wildlife' || matches.length > 0;
  camera.lon = camera.lat = 0;
  camera.zoom = 1;
  const selected = [...points].find(button => button.getAttribute('aria-pressed') === 'true')?.dataset.point;
  selectPoint(mode === 'route' ? 'overview' : matches.some(pin => pin.dataset.point === selected) ? selected! : '');
  draw();
}

function zoomBy(factor: number, x = surface.clientWidth / 2, y = surface.clientHeight / 2) {
  const old = camera.zoom;
  camera.zoom = Math.max(1, Math.min(300, old * factor));
  if (camera.zoom === old) return;
  fitRoute = false;
  // Keep the point under the cursor fixed as the regional labels appear.
  const nextScale = scale * camera.zoom / old;
  const height = surface.clientHeight;
  camera.lon += (x - surface.clientWidth / 2) * (1 / scale - 1 / nextScale);
  camera.lat += ((y - mapOriginY(height, nextScale)) / nextScale
    - (y - mapOriginY(height, scale)) / scale) / stretch;
  if (camera.zoom === 1) resetView();
  else draw();
}

function showRegion(longitude: number, latitude: number) {
  camera.lon = longitude;
  camera.lat = latitude;
  const regionScale = Math.max(26, Math.min(surface.clientWidth / 10.6, surface.clientHeight / 12.5));
  camera.zoom = regionScale / worldScale();
  draw();
}

function revealPoint(point: string) {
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
let pendingZoom = 1;
let zoomFrame = 0;

// Browsers on Windows report touchpad pinches as Ctrl+wheel events.
map.addEventListener('wheel', event => {
  if (!event.ctrlKey || !event.cancelable) return;
  event.preventDefault();
  const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
  pendingZoom *= Math.exp(-clamp(event.deltaY * unit, 60) / 100);
  if (zoomFrame) return;
  zoomFrame = requestAnimationFrame(() => {
    const bounds = surface.getBoundingClientRect();
    zoomBy(pendingZoom, event.clientX - bounds.left, event.clientY - bounds.top);
    pendingZoom = 1;
    zoomFrame = 0;
  });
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
    const bounds = surface.getBoundingClientRect();
    zoomBy(pinchDistance() / distance, (a.clientX + b.clientX) / 2 - bounds.left, (a.clientY + b.clientY) / 2 - bounds.top);
  } else {
    fitRoute = false;
    camera.lon -= (event.clientX - previous.clientX) / scale;
    camera.lat += (event.clientY - previous.clientY) / (scale * stretch);
    draw();
  }
});
surface.addEventListener('lostpointercapture', event => pointers.delete(event.pointerId));

function expandMap() {
  expanded.append(map);
  resizeButton.setAttribute('aria-label', 'Shrink map');
  expanded.showModal();
  map.querySelector<HTMLButtonElement>('.map-back')!.focus();
  draw();
}

expanded.addEventListener('close', () => {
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
  if (data.zoom === 'in') zoomBy(1.6);
  if (data.zoom === 'out') zoomBy(1 / 1.6);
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
new ResizeObserver(draw).observe(surface);
draw();
