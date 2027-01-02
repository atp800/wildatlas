import { loadWildlife } from './loadWildlife';
import { arrangeStops, type StopSizes } from './arrangeStops';
import { atlasCoast } from './atlasCoast';
import {
  LOCAL_MAP_SCALE, MAP_STRETCH, WILDLIFE_CLUSTER_MARKER_RADIUS, createMapController,
  shouldShowDetailedCoast, wildlifeLabelRadius, type MapFrame,
} from './mapCore';
import { wildlifeLabels, type LabelSite } from './wildlifeLabels';
import { clusterWildlife } from './wildlifeClusters';
import { addWildlifePinSymbol, renderWildlifeCard, renderWildlifeDetails, wildlifePin } from './wildlifeView';
import { countLabel, createAnimalSection, fillAnimalSection, groupAnimalsByType, icon, type SidebarAnimals } from './wildlifeSidebar';
import { createRouteNode } from './routeSidebar';
import { results, routeResults } from './mobileBrowse';
import { esc } from './mobileTravelView';
import { createTransferGroup } from './transferView';
import { openRouteProfile, openStopProfile, stopSummary } from './routeProfile';
import { routes, stopId, stopPlaces, percentPosition, routePath, type RouteNode } from '../data/travel';
import { countryFlag } from '../data/flags';
import type { WildlifeSite } from '../data/wildlifeSites';

const layout = document.querySelector<HTMLElement>('.travel-layout')!;
const sidebar = layout.querySelector<HTMLElement>('.travel-sidebar')!;
const sectionScroll = new Map<string, number>();
const map = layout.querySelector<HTMLElement>('.travel-map')!;
const slot = layout.querySelector<HTMLElement>('.map-slot')!;
const plane = map.querySelector<HTMLElement>('.map-plane')!;
const surface = map.querySelector<HTMLElement>('.map-surface')!;
const showCoast = atlasCoast(map.querySelector<HTMLImageElement>('.world-coast-overview')!,
  map.querySelector<HTMLElement>('.world-coast-detail')!);
const mapLabels = wildlifeLabels(map.querySelector<HTMLElement>('.wildlife-map-labels')!);
const expanded = layout.querySelector<HTMLDialogElement>('#expanded-map')!;
const resizeButton = map.querySelector<HTMLButtonElement>('.map-size')!;
const tabs = layout.querySelectorAll<HTMLButtonElement>('[data-tab]');
const pointButtons = new Map<string, HTMLButtonElement[]>();
const pointIds = (button: HTMLButtonElement) =>
  button.dataset.points ? button.dataset.points.split(' ') : button.dataset.point ? [button.dataset.point] : [];
function registerPoint(button: HTMLButtonElement) {
  for (const point of pointIds(button)) {
    const buttons = pointButtons.get(point) ?? [];
    buttons.push(button);
    pointButtons.set(point, buttons);
  }
}
function unregisterPoint(button: HTMLButtonElement) {
  for (const point of pointIds(button)) {
    const buttons = pointButtons.get(point);
    const index = buttons?.indexOf(button) ?? -1;
    if (index >= 0) buttons!.splice(index, 1);
  }
}
for (const button of layout.querySelectorAll<HTMLButtonElement>('button[data-point]')) registerPoint(button);
let selectedPoint = '';
const routeOverview = map.querySelector<HTMLButtonElement>('[data-card="overview"]')!;
const wildlifeCard = map.querySelector<HTMLButtonElement>('.wildlife-card')!;
const wildlifeDialog = layout.querySelector<HTMLDialogElement>('#wildlife-details')!;
const mapStatus = map.querySelector<HTMLElement>('.map-load-status')!;
const sites = new Map<string, { site: WildlifeSite; pin: HTMLButtonElement; search: string }>();
let modeRequest = 0;
const animalTypes = layout.querySelectorAll<HTMLDetailsElement>('.animal-type');
let sidebarAnimals: SidebarAnimals | undefined;
let matchedCounts = new Map<string, number>();
const animalKey = (type: string, name: string) => type + '\u0000' + name;
const searchInput = layout.querySelector<HTMLInputElement>('.wildlife-search')!;
const wildlifeSearchResults = layout.querySelector<HTMLElement>('[data-wildlife-search-results]')!;
const wildlifePanel = layout.querySelector<HTMLElement>('[data-layer="wildlife"]')!;
let wildlifeSpecies: string | undefined;
const filters = layout.querySelector<HTMLDialogElement>('#wildlife-filters')!;
const form = filters.querySelector('form')!;
let applied = new FormData(form);
let matches: HTMLButtonElement[] = [];
let matchedPoints = new Set<string>();
let mode: 'route' | 'wildlife' = 'route';
const routePicker = layout.querySelector<HTMLDialogElement>('#routes')!;
const routeStops = layout.querySelector<HTMLElement>('#route-stops')!;
const routeBrowser = layout.querySelector<HTMLElement>('[data-route-browser]')!;
const routeHeading = routeStops.querySelector<HTMLHeadingElement>('h2')!;
const routeProfile = layout.querySelector<HTMLDialogElement>('#route-profile')!;
let profileStop: { route: RouteNode; index: number } | undefined;
const routeVisits = layout.querySelector<HTMLDialogElement>('#route-visits')!;
const routeTrees = layout.querySelectorAll<HTMLElement>('[data-route-tree]');
const routeSearch = layout.querySelector<HTMLInputElement>('.route-search')!;
const routeSearchResults = layout.querySelector<HTMLElement>('[data-route-search-results]')!;
const routeFilters = layout.querySelector<HTMLDialogElement>('#route-filters')!;
const routeForm = routeFilters.querySelector('form')!;
const routeEmpty = layout.querySelector<HTMLElement>('[data-route-empty]')!;
const routePickerState = routePicker.querySelector<HTMLElement>('[data-route-picker-state]')!;
const routeById = new Map(routes.map(route => [route.id, route]));
let routeApplied = new FormData(routeForm);
let routeVisible = new Set(routes.map(route => route.id));
let expandedRoute: string | undefined;
const routeLayer = map.querySelector<HTMLElement>('.route')!;
const routeCard = map.querySelector<HTMLElement>('.route-card')!;
let trail: HTMLElement | null = null;
let stops: HTMLButtonElement[] = [];
let currentStop = 0;
let fitRoute = false;
const routeSizes: StopSizes = new Map();

interface AtlasView {
  camera: { lon: number; lat: number; zoom: number };
  point: string;
}
interface RouteAtlasView extends AtlasView {
  trailId: string;
  expandedRoute: string | undefined;
  minimised: boolean;
  stopsHidden: boolean;
  browserHidden: boolean;
}
let routeAtlasView: RouteAtlasView | undefined;
let wildlifeAtlasView: AtlasView | undefined;

const atlasTab = (next: typeof mode) => (next === 'wildlife' ? 'wildlife' : 'routes');
const atlasMode = (tab: string): typeof mode => (tab === 'wildlife' ? 'wildlife' : 'route');
function activeSection() {
  return [...tabs].find(tab => tab.getAttribute('aria-pressed') === 'true')?.dataset.tab;
}

function showSection(section: string) {
  const previous = activeSection();
  if (previous && previous !== section) sectionScroll.set(previous, sidebar.scrollTop);
  const activeControls = new Set<string>();
  for (const tab of tabs) {
    const active = tab.dataset.tab === section;
    tab.setAttribute('aria-pressed', String(active));
    if (active) activeControls.add(tab.getAttribute('aria-controls')!);
  }
  // Routes and Wildlife share the atlas panel, so keep it open for either tab.
  for (const panel of layout.querySelectorAll<HTMLElement>('.travel-panel')) {
    panel.hidden = !activeControls.has(panel.id);
  }
  if (previous && previous !== section) sidebar.scrollTop = sectionScroll.get(section) ?? 0;
}

function selectPoint(point: string) {
  if (selectedPoint !== point) {
    for (const button of pointButtons.get(selectedPoint) ?? []) button.setAttribute('aria-pressed', 'false');
    for (const button of pointButtons.get(point) ?? []) button.setAttribute('aria-pressed', 'true');
    selectedPoint = point;
  }
  routeOverview.hidden = point !== 'overview' || mode !== 'route';
  renderWildlifeCard(wildlifeCard, mode === 'wildlife' ? sites.get(point)?.site : undefined);
  if (mode === 'wildlife') {
    highlightGroup();
    drawWildlifeLabels();
  }
  currentStop = stops.findIndex(pin => pin.dataset.point === point);
  const route = mode === 'route' && trail ? routeById.get(trail.dataset.trail!) : undefined;
  const stop = route?.points[currentStop];
  routeCard.hidden = !route;
  if (!route) return;
  const country = stop && route.level === 'international' ? route.children.find(child => child.title === stop.name) : undefined;
  const summaryRoute = stop ? country : route;
  const profiles = routeCard.querySelectorAll<HTMLButtonElement>('[data-card-profile]');
  const title = stop?.name ?? route.title;
  const facts = routeCard.querySelector<HTMLElement>('.route-card-facts')!;
  const preview = routeCard.querySelector<HTMLElement>('.route-card-preview')!;
  const safety = routeCard.querySelector<HTMLElement>('.route-card-safety')!;
  const template = summaryRoute && routeProfile.querySelector<HTMLTemplateElement>(`[data-route-profile="${summaryRoute.id}"]`);
  routeCard.querySelector('.travel-label')!.textContent = stop
    ? route.title + ' · Stop ' + (currentStop + 1) + ' of ' + stops.length
    : 'Route overview';
  const countryTitle = route.level === 'national' && !stop ? route.title
    : route.level === 'international' && stop ? country?.title ?? stop.name : undefined;
  const flag = countryTitle ? countryFlag(countryTitle) : '';
  const nameTitle = flag ? '<span class="inline-flag">' + flag + '</span>' + esc(title) : esc(title);
  const nameElement = routeCard.querySelector('.travel-name')!;
  const miniElement = routeCard.querySelector('.route-card-minimised-title')!;
  if (flag) {
    nameElement.innerHTML = nameTitle;
    miniElement.innerHTML = nameTitle;
  } else {
    nameElement.textContent = title;
    miniElement.textContent = title;
  }
  for (const profile of profiles) {
    profile.setAttribute('aria-label', 'Open full information for ' + title);
    delete profile.dataset.routeInfo;
    delete profile.dataset.stopProfile;
    delete profile.dataset.profilePoint;
    if (stop) profile.dataset.profilePoint = stopId(route.id, currentStop);
  }
  const showFacts = (values: Array<[string, string | undefined]>) => {
    facts.replaceChildren(...values.flatMap(([label, value]) => {
      if (!value) return [];
      const field = document.createElement('span');
      const name = document.createElement('strong');
      name.textContent = label;
      field.append(name, ' ' + value);
      return [field];
    }));
  };
  showFacts([
    ['Time zone', template?.dataset.timezone], ['Currency', template?.dataset.currency],
    ['Travel expense', template?.dataset.expense], ['Languages', template?.dataset.languages],
  ]);
  preview.textContent = summaryRoute?.description ?? stop?.detail ?? '';
  safety.hidden = !template?.dataset.summary;
  safety.querySelector('span')!.textContent = template?.dataset.summary ?? '';
  if (summaryRoute) for (const profile of profiles) profile.dataset.routeInfo = summaryRoute.id;
  else if (stop) {
    for (const profile of profiles) profile.dataset.stopProfile = stop.name;
    void stopSummary(stop.name).then(summary => {
      if (!summary || routeCard.hidden || profiles[0].dataset.stopProfile !== stop.name) return;
      showFacts([['Vibe', summary.vibe], ['Travel expense', summary.expense]]);
      preview.textContent = summary.description;
    }).catch(() => {});
  }
  routeCard.querySelector<HTMLButtonElement>('[data-step="-1"]')!.disabled = currentStop <= 0;
  routeCard.querySelector<HTMLButtonElement>('[data-step="1"]')!.disabled = currentStop === stops.length - 1;
  const photo = routeCard.querySelector<HTMLElement>('[data-route-photo]')!;
  const experience = routeCard.querySelector<HTMLButtonElement>('[data-route-experience]')!;
  if (photo.dataset.experience !== stop?.experience) {
    const image = stopPhoto(stop?.experience);
    photo.replaceChildren(...(image ? [image] : []));
    photo.hidden = !image;
    if (stop?.experience) photo.dataset.experience = stop.experience;
    else delete photo.dataset.experience;
  }
  experience.hidden = !stop?.experience;
  if (stop?.experience) experience.dataset.open = 'experience-' + stop.experience;
  else delete experience.dataset.open;
  const onward = routeCard.querySelector<HTMLButtonElement>('[data-route-onward]')!;
  const next = currentStop === stops.length - 1 ? route.onward : undefined;
  onward.hidden = !next?.route;
  if (next?.route) {
    onward.dataset.route = next.route;
    onward.replaceChildren(next.label, icon('arrow'));
  } else delete onward.dataset.route;
}

const wildlifeLayer = map.querySelector<HTMLElement>('.wildlife')!;
const nearbyDialog = layout.querySelector<HTMLDialogElement>('#nearby-sites')!;
const nearbyList = nearbyDialog.querySelector<HTMLElement>('.nearby-list')!;
const groupedPins = new Map<HTMLButtonElement, HTMLButtonElement[]>();
let ungroupedLabels: LabelSite[] = [];
let singlePins = new Set<HTMLButtonElement>();
let hoveredPin: HTMLButtonElement | null = null;
let pinScale = 0;

function mountWildlife(data: WildlifeSite[]) {
  sidebarAnimals = groupAnimalsByType(data);
  const pins = document.createDocumentFragment();
  for (const site of data) {
    const search = [site.name, site.group, site.habitat, site.type, site.subtype, site.location, site.country]
      .filter(Boolean).join(' ').toLowerCase();
    const pin = wildlifePin(site, wildlifeDialog.id);
    sites.set(site.point, { site, pin, search });
    registerPoint(pin);
    pins.append(pin);
  }
  wildlifeLayer.append(pins);
}

function renderAnimal(typeGroup: HTMLDetailsElement) {
  if (typeGroup.dataset.rendered || !sidebarAnimals) return;
  typeGroup.dataset.rendered = 'true';
  const type = typeGroup.dataset.type ?? '';
  const fragment = document.createDocumentFragment();
  for (const animal of sidebarAnimals.get(type) ?? []) {
    const section = createAnimalSection(animal, matchedCounts.get(animalKey(type, animal.name)) ?? 0);
    section.addEventListener('toggle', () => {
      if (!section.open || section.dataset.rendered) return;
      section.dataset.rendered = 'true';
      for (const button of fillAnimalSection(section, animal, matchedPoints, selectedPoint)) registerPoint(button);
    });
    fragment.append(section);
  }
  typeGroup.append(fragment);
}

for (const typeGroup of animalTypes) {
  typeGroup.addEventListener('toggle', () => {
    if (typeGroup.open) renderAnimal(typeGroup);
  });
}

function highlightGroup() {
  for (const [button, pins] of groupedPins) {
    const selected = pins.find(pin => pin.getAttribute('aria-pressed') === 'true');
    const anchor = selected ?? pins[0];
    button.style.left = anchor.style.left;
    button.style.top = anchor.style.top;
    button.classList.toggle('selected', !!selected);
  }
}

function labelSite(site: WildlifeSite, mapScale: number): LabelSite {
  return { point: site.point, name: site.name, latitude: site.latitude, longitude: site.longitude,
    markerRadius: wildlifeLabelRadius(!!site.images, mapScale) };
}

function drawWildlifeLabels(current: MapFrame = mapController.frame) {
  const { width, height, scale } = current;
  if (!width || !height) return;
  const view = {
    width, height,
    project: (site: LabelSite) => current.project(site),
  };
  if (mode !== 'wildlife') {
    mapLabels.render(view, [], []);
    return;
  }
  const priority: LabelSite[] = [];
  for (const target of [document.activeElement, hoveredPin]) {
    if (!(target instanceof HTMLButtonElement) || target.hidden || !wildlifeLayer.contains(target)) continue;
    const group = groupedPins.get(target);
    const anchor = group?.find(pin => pin.dataset.point === selectedPoint) ?? group?.[0] ?? target;
    const site = sites.get(anchor.dataset.point ?? '')?.site;
    if (!site) continue;
    const label = labelSite(site, scale);
    priority.push(group && anchor.dataset.point !== selectedPoint
      ? { ...label, point: 'group-' + label.point, name: group.length + ' locations', markerRadius: WILDLIFE_CLUSTER_MARKER_RADIUS }
      : label);
  }
  const selected = sites.get(selectedPoint)?.site;
  if (selected && matchedPoints.has(selectedPoint)) priority.push(labelSite(selected, scale));
  const nearby = scale >= LOCAL_MAP_SCALE
    ? ungroupedLabels.filter(site => sites.get(site.point)?.pin.hidden === false)
    : [];
  mapLabels.render(view, priority, nearby);
}

function hoveredWildlifePin(event: PointerEvent) {
  if (event.pointerType === 'touch') return;
  const target = (event.type === 'pointerout' ? event.relatedTarget : event.target);
  const pin = target instanceof Element ? target.closest<HTMLButtonElement>('.wildlife .map-pin') : null;
  if (hoveredPin !== pin) {
    hoveredPin = pin;
    drawWildlifeLabels();
  }
}

wildlifeLayer.addEventListener('pointerover', hoveredWildlifePin);
wildlifeLayer.addEventListener('pointerout', hoveredWildlifePin);
wildlifeLayer.addEventListener('focusin', () => drawWildlifeLabels());
wildlifeLayer.addEventListener('focusout', () => drawWildlifeLabels());

// Group by screen distance so zooming separates pins, including across filters.
function updatePins(current: MapFrame) {
  pinScale = current.scale;
  const previous = new Map([...groupedPins].map(([button, pins]) => [pins[0], button]));
  groupedPins.clear();
  const groups = clusterWildlife(matches, pin => ({
    longitude: Number(pin.dataset.lon), latitude: Number(pin.dataset.lat),
  }), current.scale, current.verticalScale);
  singlePins = new Set<HTMLButtonElement>();
  for (const group of groups) {
    const anchor = group[0];
    if (group.length === 1) {
      singlePins.add(anchor);
      continue;
    }
    const button = previous.get(anchor) ?? createGroupButton();
    previous.delete(anchor);
    groupedPins.set(button, group);
    if (button.textContent !== String(group.length)) button.textContent = String(group.length);
    button.setAttribute('aria-label', 'Explore ' + group.length + ' wildlife listings');
  }
  for (const button of previous.values()) button.remove();
  ungroupedLabels = [...singlePins].map(pin => labelSite(sites.get(pin.dataset.point!)!.site, current.scale));
  highlightGroup();
}

const cullMargin = 32;

function inView(longitude: number, latitude: number, current: MapFrame) {
  const { x, y } = current.project({ longitude, latitude });
  return x >= -cullMargin && x <= current.width + cullMargin &&
    y >= -cullMargin && y <= current.height + cullMargin;
}

// Hide wildlife pins outside the view so panning and pinching skip their style and paint work.
function cullPins(current: MapFrame = mapController.frame) {
  if (mode !== 'wildlife' || !current.width || !current.height) return;
  for (const { site, pin } of sites.values()) {
    const hidden = !singlePins.has(pin) || !inView(site.longitude, site.latitude, current);
    if (!hidden) addWildlifePinSymbol(pin, site.type);
    if (pin.hidden !== hidden) pin.hidden = hidden;
  }
  for (const [button, pins] of groupedPins) {
    const anchor = pins.find(pin => pin.getAttribute('aria-pressed') === 'true') ?? pins[0];
    const hidden = !inView(Number(anchor.dataset.lon), Number(anchor.dataset.lat), current);
    if (button.hidden !== hidden) button.hidden = hidden;
  }
  if (hoveredPin?.hidden) hoveredPin = null;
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
  const countries = applied.getAll('country');
  const types = applied.getAll('type');
  const subtypes = applied.getAll('subtype');
  const months = applied.getAll('month').map(Number);
  const monthRange = applied.get('month-range') === 'best' ? 'bestMonths' : 'possibleMonths';
  matches = [];
  matchedPoints = new Set();
  matchedCounts = new Map();
  for (const { site, pin } of sites.values()) {
    if (groups.length && !groups.includes(site.group) ||
        habitats.length && !habitats.includes(site.habitat) ||
        countries.length && !countries.includes(site.country) ||
        types.length && !types.includes(site.type ?? '') ||
        subtypes.length && !subtypes.includes(site.subtype ?? '') ||
        months.length && !site[monthRange].some(month => months.includes(month))) continue;
    matches.push(pin);
    matchedPoints.add(site.point);
    const key = animalKey(site.type ?? '', site.name);
    matchedCounts.set(key, (matchedCounts.get(key) ?? 0) + 1);
  }
  pinScale = 0;
  for (const typeGroup of animalTypes) {
    const type = typeGroup.dataset.type ?? '';
    const animals = sidebarAnimals?.get(type) ?? [];
    const count = animals.filter(animal => matchedCounts.get(animalKey(type, animal.name))).length;
    typeGroup.hidden = !count;
    typeGroup.querySelector(':scope > summary small')!.textContent = countLabel(count, 'animal');
    for (const animal of typeGroup.querySelectorAll<HTMLDetailsElement>('.animal-locations')) {
      const animalCount = matchedCounts.get(animalKey(type, animal.dataset.animal!)) ?? 0;
      animal.hidden = !animalCount;
      animal.querySelector(':scope > summary small')!.textContent = countLabel(animalCount, 'location');
      for (const location of animal.querySelectorAll<HTMLButtonElement>(':scope > button[data-point]')) {
        const hidden = !matchedPoints.has(location.dataset.point!);
        if (location.hidden !== hidden) location.hidden = hidden;
      }
    }
  }
  const count = groups.length + habitats.length + countries.length + types.length + subtypes.length + months.length;
  for (const badge of layout.querySelectorAll('[data-count]')) badge.textContent = count ? '(' + count + ')' : '';
  layout.querySelector<HTMLElement>('[data-clear]')!.hidden = !count;
  if (reset) resetView();
  else {
    if (selectedPoint && !matchedPoints.has(selectedPoint)) selectPoint('');
    refreshEmptyState();
    draw();
  }
  renderWildlifeSearch();
}

function captureAtlasView(): AtlasView {
  return { camera: mapController.getCamera(), point: selectedPoint };
}

function captureRouteAtlasView(): RouteAtlasView {
  return {
    ...captureAtlasView(),
    trailId: trail?.dataset.trail ?? '',
    expandedRoute,
    minimised: routeCard.classList.contains('minimised'),
    stopsHidden: routeStops.hidden,
    browserHidden: routeBrowser.hidden,
  };
}

function restoreRouteAtlasView(view: RouteAtlasView) {
  mapController.cancel();
  fitRoute = false;
  setRoute(view.trailId || undefined);
  expandedRoute = view.expandedRoute;
  syncRouteTrees();
  routeStops.hidden = view.stopsHidden;
  routeBrowser.hidden = view.browserHidden;
  minimiseRouteCard(view.minimised);
  mapController.setCamera(view.camera);
  selectPoint(view.point);
  refreshEmptyState();
  draw();
}

function restoreWildlifeAtlasView(view: AtlasView) {
  mapController.cancel();
  fitRoute = false;
  mapController.setCamera(view.camera);
  selectPoint(view.point);
  refreshEmptyState();
  draw();
}

async function showMode(next: typeof mode) {
  const request = ++modeRequest;
  if (next === 'wildlife' && !sites.size) {
    mapStatus.textContent = 'Loading wildlife…';
    try {
      const data = await loadWildlife();
      if (request !== modeRequest) return false;
      mountWildlife(data);
    } catch {
      if (request === modeRequest) {
        mapStatus.textContent = 'Wildlife couldn’t load. Select Wildlife to retry.';
      }
      return false;
    }
  }
  mapStatus.textContent = '';
  if (mode === next) return true;
  if (mode === 'route') routeAtlasView = captureRouteAtlasView();
  else wildlifeAtlasView = captureAtlasView();
  mode = next;
  for (const layer of layout.querySelectorAll<HTMLElement>('[data-layer]')) {
    layer.hidden = layer.dataset.layer !== mode;
  }
  for (const button of map.querySelectorAll('[data-mode]')) {
    button.setAttribute('aria-pressed', String(button.getAttribute('data-mode') === mode));
  }
  map.classList.toggle('on-route', mode === 'route' && !!trail);
  const section = activeSection();
  if (section === 'routes' || section === 'wildlife') showSection(atlasTab(mode));
  if (next === 'wildlife') {
    if (wildlifeAtlasView) restoreWildlifeAtlasView(wildlifeAtlasView);
    else applyFilters();
  } else {
    if (routeAtlasView) restoreRouteAtlasView(routeAtlasView);
    else resetView();
  }
  return true;
}

// A zoom of 1 fits the world. Keep the centre in degrees across viewport changes.
const stretch = MAP_STRETCH;
let planeScale = 0;
let gestureScaleRatio = 1;
const mapController = createMapController({
  fitScale: (width, height, stretch) => Math.min((width - 24) / 360, (height - 100) / (180 * stretch)),
  stretch: () => stretch,
  originY: ({ height, scale }) => height * (mode === 'route' && trail ? .5 : scale >= LOCAL_MAP_SCALE ? .4 : .47),
  onRender: frame => renderMapFrame(frame),
  onSettle: frame => settleMapFrame(frame),
  onReachedMinZoom: () => resetView(),
  onRelease: () => { if (!mapController.moving) pauseRouteDots(false); },
});

function renderRouteChildren(children: HTMLElement, route: RouteNode) {
  if (children.dataset.rendered) return;
  children.dataset.rendered = 'true';
  children.append(...route.children.map(child => createRouteNode(child)));
}

function syncRouteNode(node: HTMLElement) {
  const id = node.dataset.routeNode ?? '';
  const route = routeById.get(id);
  if (!route) return;
  node.hidden = !routeVisible.has(id);
  const expandable = route.level === 'international';
  const open = route.children.length > 0 && (!expandable || expandedRoute === id);
  const select = node.querySelector(':scope > .route-row > .route-select');
  if (select) {
    if (expandable) select.setAttribute('aria-expanded', String(open));
    else select.setAttribute('aria-pressed', String(id === trail?.dataset.trail));
  }
  const children = node.querySelector<HTMLElement>(':scope > .route-children');
  if (!children) return;
  if (open) renderRouteChildren(children, route);
  children.hidden = !open;
  if (open) for (const child of children.querySelectorAll<HTMLElement>(':scope > .route-node')) syncRouteNode(child);
}

function syncRouteTrees() {
  for (const tree of routeTrees) {
    for (const node of tree.querySelectorAll<HTMLElement>(':scope > .route-node')) syncRouteNode(node);
  }
}

function internationalRoute(id: string) {
  let route = routeById.get(id);
  while (route?.parent) route = routeById.get(route.parent);
  return route?.id;
}

function routeMatchesFilters(route: RouteNode) {
  const levels = routeApplied.getAll('level');
  const countries = routeApplied.getAll('country');
  const levelOk = !levels.length || levels.includes(route.level);
  const countryOk = !countries.length || countries.includes(route.country ?? '') ||
    route.children.some(child => countries.includes(child.country ?? ''));
  return levelOk && countryOk;
}

function renderRouteSearch() {
  const query = routeSearch.value.trim();
  const active = !!query;
  routeBrowser.classList.toggle('searching', active);
  routeSearchResults.hidden = !active;
  if (!active) {
    routeSearchResults.innerHTML = '';
    return;
  }
  routeSearchResults.innerHTML = routeResults(query, routeMatchesFilters)
    || '<p class="empty">No matches. Try a different search or clear your filters.</p>';
}

function wildlifeFilteredSites() {
  const filtered: WildlifeSite[] = [];
  for (const { site } of sites.values()) if (matchedPoints.has(site.point)) filtered.push(site);
  return filtered;
}

function renderWildlifeSearch() {
  const query = searchInput.value.trim();
  const active = !!query || !!wildlifeSpecies;
  wildlifePanel.classList.toggle('searching', active);
  wildlifeSearchResults.hidden = !active;
  if (!active) {
    wildlifeSpecies = undefined;
    wildlifeSearchResults.innerHTML = '';
    return;
  }
  const filtered = wildlifeFilteredSites();
  if (wildlifeSpecies) {
    const speciesSites = filtered.filter(site => site.name === wildlifeSpecies);
    wildlifeSearchResults.innerHTML = '<div class="search-heading">' + esc(wildlifeSpecies) + '</div>'
      + (speciesSites.length ? results('', {}, speciesSites, wildlifeSpecies)
        : '<p class="empty">No locations match these filters.</p>');
    return;
  }
  wildlifeSearchResults.innerHTML = results(query, {}, filtered)
    || '<p class="empty">No matches. Try a different search or clear your filters.</p>';
}

function closeRouteResults() {
  routeSearch.value = '';
  renderRouteSearch();
}

function closeWildlifeResults() {
  searchInput.value = '';
  wildlifeSpecies = undefined;
  renderWildlifeSearch();
}

function applyRouteFilters() {
  const levels = routeApplied.getAll('level');
  const countries = routeApplied.getAll('country');
  const activeCount = levels.length + countries.length;
  const routeMatched = new Set<string>();
  routeVisible = new Set();
  for (const route of routes) {
    if (routeMatchesFilters(route)) routeMatched.add(route.id);
  }
  for (const id of routeMatched) {
    let node = routeById.get(id);
    while (node) {
      routeVisible.add(node.id);
      node = node.parent ? routeById.get(node.parent) : undefined;
    }
  }
  if (activeCount && (!expandedRoute || !routeVisible.has(expandedRoute))) {
    const match = routes.find(route => route.parent && routeMatched.has(route.id));
    expandedRoute = match && internationalRoute(match.id);
  }
  for (const badge of layout.querySelectorAll<HTMLElement>('[data-route-count]')) {
    badge.textContent = activeCount ? '(' + activeCount + ')' : '';
  }
  for (const clear of layout.querySelectorAll<HTMLButtonElement>('[data-clear-routes]')) {
    clear.hidden = !activeCount;
  }
  routePickerState.hidden = !activeCount;
  routePickerState.querySelector('[data-route-picker-summary]')!.textContent = routeMatched.size
    ? countLabel(routeMatched.size, 'matching route')
    : 'No routes match these filters.';
  routeEmpty.hidden = routeMatched.size > 0;
  if (trail && !routeVisible.has(trail.dataset.trail ?? '')) resetView(true);
  else syncRouteTrees();
  renderRouteSearch();
}

// Leaf routes are server-rendered. Parent trails are built on first use.
function createRouteTrail(id: string) {
  const route = routeById.get(id);
  if (!route) return null;
  const newTrail = document.createElement('div');
  newTrail.dataset.trail = id;
  newTrail.dataset.title = route.title;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'route-line');
  svg.setAttribute('viewBox', '0 0 36000 18000');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', routePath(route.points));
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2.5');
  path.setAttribute('stroke-linejoin', 'round');
  path.setAttribute('stroke-dasharray', '6 5');
  path.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.append(path);
  newTrail.append(svg);
  const pins = document.createDocumentFragment();
  const repeats = stopPlaces(route.points);
  route.points.forEach((point, index) => {
    const group = repeats.get(index);
    const button = document.createElement('button');
    // A repeated place gets one pill with every stop number. Later stops at
    // that place stay as hidden markers for the stop steps.
    if (group && group[0] !== index) {
      button.hidden = true;
      button.dataset.point = stopId(id, index);
      button.dataset.lon = String(point.longitude);
      button.dataset.lat = String(point.latitude);
      button.dataset.title = point.name;
      pins.append(button);
      return;
    }
    button.className = 'map-pin stop-pin';
    if (group) button.classList.add('repeat');
    const at = percentPosition(point.longitude, point.latitude);
    button.style.left = at.left;
    button.style.top = at.top;
    button.dataset.point = stopId(id, index);
    if (group) {
      button.dataset.points = group.map(i => stopId(id, i)).join(' ');
      button.setAttribute('aria-haspopup', 'dialog');
    }
    button.dataset.lon = String(point.longitude);
    button.dataset.lat = String(point.latitude);
    button.dataset.title = point.name;
    button.setAttribute('aria-label', group
      ? 'Stops ' + group.map(i => i + 1).join(' and ') + ': ' + point.name
      : (index + 1) + '. ' + point.name);
    button.setAttribute('aria-pressed', 'false');
    button.append(group ? group.map(i => i + 1).join(', ') : String(index + 1));
    const label = document.createElement('span');
    label.textContent = point.short ?? point.name;
    button.append(label);
    registerPoint(button);
    pins.append(button);
  });
  newTrail.append(pins);
  routeLayer.append(newTrail);
  return newTrail;
}

function routeTrail(id: string) {
  return map.querySelector<HTMLElement>(`[data-trail="${id}"]`) ?? createRouteTrail(id);
}

function stopPhoto(experience?: string) {
  if (!experience) return undefined;
  const template = layout.querySelector<HTMLTemplateElement>(`template[data-stop-image="${experience}"]`);
  return template?.content.firstElementChild?.cloneNode(true);
}

function showRouteVisits(pin: HTMLButtonElement) {
  const route = trail && routeById.get(trail.dataset.trail!);
  if (!route) return;
  routeVisits.querySelector('h2')!.textContent = pin.dataset.title ?? route.title;
  const choices = document.createDocumentFragment();
  for (const id of pointIds(pin)) {
    const index = stops.findIndex(stop => stop.dataset.point === id);
    if (index < 0) continue;
    const choice = document.createElement('button');
    choice.className = 'travel-row stop';
    choice.dataset.routeVisit = id;
    if (selectedPoint === id) choice.setAttribute('aria-current', 'step');
    const text = document.createElement('span');
    const title = document.createElement('span');
    title.className = 'travel-name';
    title.textContent = 'Stop ' + (index + 1);
    const detail = document.createElement('small');
    detail.textContent = index ? 'From ' + route.points[index - 1].name : 'Start of the route';
    if (route.points[index + 1]) detail.textContent += ' · Next is ' + route.points[index + 1].name;
    text.append(title, detail);
    choice.append(text, icon('arrow'));
    choices.append(choice);
  }
  routeVisits.querySelector('[data-route-visits]')!.replaceChildren(choices);
  routeVisits.showModal();
}

function renderRouteStops(route: RouteNode) {
  const content = routeStops.querySelector<HTMLElement>('[data-route-itinerary]')!;
  if (content.dataset.route === route.id) return;
  content.dataset.route = route.id;
  routeHeading.textContent = route.title;
  if (route.level === 'national') {
    const flag = countryFlag(route.country);
    if (flag) routeHeading.insertAdjacentHTML('afterbegin', flag);
  }
  const info = routeStops.querySelector<HTMLButtonElement>('[data-route-heading-info]')!;
  info.dataset.routeInfo = route.id;
  info.setAttribute('aria-label', 'Information about ' + route.title);
  info.title = 'Information about ' + route.title;
  const children = document.createElement('div');
  children.className = 'route-workspace-children';
  if (route.level !== 'international') for (const child of route.children) {
    const link = document.createElement('button');
    link.className = 'route-info-action';
    link.dataset.route = child.id;
    link.textContent = child.title;
    children.append(link);
  }
  const list = document.createElement('div');
  list.className = 'route-stops-list';
  const rows = document.createDocumentFragment();
  route.points.forEach((point, index) => {
    const button = document.createElement('button');
    button.className = 'travel-row stop';
    button.dataset.point = stopId(route.id, index);
    button.setAttribute('aria-pressed', String(button.dataset.point === selectedPoint));
    const number = document.createElement('span');
    number.className = 'stop-index';
    number.textContent = String(index + 1);
    button.append(number);
    const photo = stopPhoto(point.experience);
    if (photo) button.append(photo);
    const text = document.createElement('span');
    const name = document.createElement('span');
    name.className = 'travel-name';
    name.textContent = point.name;
    text.append(name);
    if (point.detail) {
      const detail = document.createElement('small');
      detail.textContent = point.detail;
      text.append(detail);
    }
    const showOnMap = document.createElement('span');
    showOnMap.className = 'route-show-on-map';
    showOnMap.append(icon('target'));
    button.setAttribute('aria-label', 'Show stop ' + (index + 1) + ', ' + point.name + ', on map');
    button.title = 'Show ' + point.name + ' on map';
    button.append(text, showOnMap);
    registerPoint(button);
    const row = document.createElement('div');
    row.className = 'route-itinerary-stop';
    const profile = document.createElement('button');
    profile.className = 'route-stop-info';
    profile.dataset.profilePoint = stopId(route.id, index);
    profile.setAttribute('aria-haspopup', 'dialog');
    profile.setAttribute('aria-label', 'Information about ' + point.name);
    profile.textContent = 'Info';
    row.append(button, profile);
    const country = route.level === 'international' && route.children.find(child => child.title === point.name);
    if (country) {
      profile.dataset.route = country.id;
      delete profile.dataset.profilePoint;
      profile.removeAttribute('aria-haspopup');
      profile.setAttribute('aria-label', 'Open ' + point.name + ' route');
      profile.textContent = 'Open route';
    }
    rows.append(row);
    const options = route.legs[index];
    if (options?.length) {
      const destination = route.points[index + 1].name;
      const transfer = document.createElement('details');
      transfer.className = 'route-workspace-transfer';
      const heading = document.createElement('summary');
      heading.textContent = 'Travel to ' + destination;
      transfer.append(heading, createTransferGroup(options, 'Transport options', 'Transfer from ' + point.name + ' to ' + destination));
      rows.append(transfer);
    }
  });
  list.append(rows);
  for (const old of content.querySelectorAll<HTMLButtonElement>('button[data-point]')) unregisterPoint(old);
  content.replaceChildren(children, list);
  if (route.onward) {
    if (route.onward.route) {
      const onward = document.createElement('button');
      onward.className = 'travel-action';
      onward.dataset.route = route.onward.route;
      onward.append(route.onward.label, icon('arrow'));
      content.append(onward);
    } else {
      const onward = document.createElement('p');
      onward.className = 'route-onward-label';
      onward.textContent = route.onward.label;
      content.append(onward);
    }
    if (route.onward.legs?.length) {
      content.append(createTransferGroup(route.onward.legs, 'Onward travel', 'Onward transfer options'));
    }
  }
}

function showRouteStops(route: RouteNode) {
  renderRouteStops(route);
  routeBrowser.hidden = true;
  routeStops.hidden = false;
  routeHeading.focus();
}

const svgNs = 'http://www.w3.org/2000/svg';
const animationToggle = map.querySelector<HTMLInputElement>('[data-animate-routes]')!;
let animateRoutes = false;
animationToggle.checked = animateRoutes;
animationToggle.addEventListener('change', () => {
  animateRoutes = animationToggle.checked;
  if (animateRoutes && trail) {
    addRouteDots(trail);
    pauseRouteDots(mapController.moving || mapController.isPointerDown);
  }
  if (!animateRoutes) for (const dot of map.querySelectorAll('.route-dot')) dot.remove();
});
const maxRouteDots = 10;
const routeDotSpeed = 60; // SVG map units per second.

function pauseRouteDots(paused: boolean) {
  if (!animateRoutes) return;
  const line = trail?.querySelector<SVGSVGElement>('svg.route-line');
  if (!line || line.animationsPaused() === paused) return;
  if (paused) line.pauseAnimations();
  else line.unpauseAnimations();
}

// Dots ride the route line. A round line cap on a short line gives a dot
// that keeps its size at any zoom (non-scaling-stroke).
function addRouteDots(trailView: HTMLElement) {
  if (!animateRoutes || trailView.querySelector('.route-dot')) return;
  const line = trailView.querySelector<SVGPathElement>('svg.route-line > path:first-of-type');
  if (!line) return;
  const length = line.getTotalLength();
  if (!length) return;
  const dotCount = Math.min(maxRouteDots, trailView.querySelectorAll('button[data-point]').length);
  const duration = length / routeDotSpeed;
  const dots = document.createDocumentFragment();
  for (let index = 0; index < dotCount; index++) {
    const dot = document.createElementNS(svgNs, 'path');
    dot.setAttribute('class', 'route-dot');
    dot.setAttribute('d', 'M0 0L0.01 0');
    dot.setAttribute('fill', 'none');
    dot.setAttribute('stroke', 'currentColor');
    dot.setAttribute('stroke-width', '9');
    dot.setAttribute('stroke-linecap', 'round');
    dot.setAttribute('vector-effect', 'non-scaling-stroke');
    const motion = document.createElementNS(svgNs, 'animateMotion');
    motion.setAttribute('path', line.getAttribute('d')!);
    motion.setAttribute('dur', duration + 's');
    motion.setAttribute('repeatCount', 'indefinite');
    motion.setAttribute('begin', (-duration * index / dotCount) + 's');
    dot.append(motion);
    dots.append(dot);
  }
  line.parentElement!.append(dots);
}

function setRoute(id?: string) {
  routeSizes.clear();
  pauseRouteDots(true);
  trail = id ? routeTrail(id) : null;
  stops = trail ? [...trail.querySelectorAll<HTMLButtonElement>('[data-point]')] : [];
  for (const view of map.querySelectorAll<HTMLElement>('[data-trail]')) {
    view.hidden = view.dataset.trail !== id;
  }
  if (trail) addRouteDots(trail);
  map.classList.toggle('on-route', !!trail);
  fitRoute = !!trail;
  if (id) expandedRoute = internationalRoute(id);
  else {
    routeStops.hidden = true;
    routeBrowser.hidden = false;
  }
  syncRouteTrees();
}

function minimiseRouteCard(minimised: boolean) {
  const button = routeCard.querySelector<HTMLButtonElement>('[data-minimise]')!;
  routeCard.classList.toggle('minimised', minimised);
  button.setAttribute('aria-expanded', String(!minimised));
  button.setAttribute('aria-label', minimised ? 'Show route card' : 'Minimise route card');
}

function selectRoute(route: RouteNode) {
  showSection('routes');
  if (mode !== 'route' || mapStatus.textContent) void showMode('route');
  mapController.cancel();
  setRoute(route.id);
  if (route.level === 'international') minimiseRouteCard(false);
  selectPoint('');
  draw();
  if (route.level === 'international') {
    routeStops.hidden = true;
    routeBrowser.hidden = false;
    revealMap();
  } else showRouteStops(route);
}

function frameRoute(width: number, height: number) {
  const lon = stops.map(pin => Number(pin.dataset.lon));
  const lat = stops.map(pin => Number(pin.dataset.lat));
  const top = expanded.open ? 162 : 102;
  const bottom = Math.min(height * .56, Math.max(165, routeCard.offsetHeight + 42));
  const fitScale = mapController.fitScale;
  // A route with one stop frames the area around that stop.
  if (stops.length === 1) {
    const regionScale = Math.max(26, Math.min(width / 10.6, height / 12.5));
    mapController.setCamera({
      zoom: regionScale / fitScale,
      lon: lon[0],
      lat: lat[0] + (top - bottom) / (2 * stretch * regionScale),
    });
    return;
  }
  const west = Math.min(...lon), east = Math.max(...lon);
  const south = Math.min(...lat), north = Math.max(...lat);
  const size = Math.min((width - Math.min(240, width * .43)) / (east - west),
    Math.max(100, height - top - bottom) / ((north - south) * stretch));
  mapController.setCamera({
    zoom: size / fitScale,
    lon: (west + east) / 2,
    lat: (south + north) / 2 + (top - bottom) / (2 * stretch * size),
  });
}

function renderMapFrame(frame: MapFrame) {
  const { width, scale, lon, lat, verticalScale, originY, moving } = frame;
  // Transform both map modes during gestures and resize once the view settles.
  if (planeScale !== scale && (!moving || !planeScale)) {
    if (!planeScale) {
      plane.style.left = '0';
      plane.style.top = '0';
      plane.style.transformOrigin = '0 0';
    }
    planeScale = scale;
    plane.style.setProperty('--unit', String(100 / scale));
    plane.style.width = 360 * scale + 'px';
    plane.style.height = 180 * verticalScale + 'px';
  }
  const ratio = scale / planeScale;
  if (ratio !== gestureScaleRatio) {
    gestureScaleRatio = ratio;
    plane.style.setProperty('--pin-scale', String(1 / ratio));
  }
  const left = width / 2 - (lon + 180) * scale;
  const top = originY + (lat - 90) * verticalScale;
  plane.style.transform = `translate(${left}px, ${top}px) scale(${ratio})`;
  map.classList.toggle('local', scale >= LOCAL_MAP_SCALE);
  map.classList.toggle('overview', frame.overview);
  showCoast(shouldShowDetailedCoast(frame, mode === 'route' && !!trail));
  if (moving) {
    pauseRouteDots(true);
    if (fitRoute) fitRoute = false;
    drawWildlifeLabels(frame);
  }
}

function settleMapFrame(frame: MapFrame) {
  const needsGroups = mode === 'wildlife' && pinScale !== frame.scale;
  if (needsGroups) updatePins(frame);
  cullPins(frame);
  if (mode === 'route' && trail) arrangeStops(stops, frame.scale, frame.verticalScale,
    { lon: frame.lon, lat: frame.lat }, frame.width, frame.height, routeSizes);
  pauseRouteDots(mapController.isPointerDown);
  drawWildlifeLabels(frame);
}

function draw() {
  const width = surface.clientWidth;
  const height = surface.clientHeight;
  if (!width || !height) return;
  if (width !== mapController.frame.width || height !== mapController.frame.height) routeSizes.clear();
  mapController.setViewport(width, height);
  if (fitRoute && mode === 'route') frameRoute(width, height);
  mapController.settleNow();
}

function refreshEmptyState() {
  for (const empty of layout.querySelectorAll<HTMLElement>('[data-empty]')) empty.hidden = mode !== 'wildlife' || matches.length > 0;
}

function resetView(keepRouteExpansion = false) {
  mapController.cancel();
  if (mode === 'route') {
    if (!keepRouteExpansion) expandedRoute = undefined;
    if (trail) setRoute();
    else syncRouteTrees();
  }
  refreshEmptyState();
  mapController.setCamera({ lon: 0, lat: 0, zoom: 1 });
  selectPoint(mode === 'route' ? 'overview' : matchedPoints.has(selectedPoint) ? selectedPoint : '');
  draw();
}

function showRegion(longitude: number, latitude: number) {
  const width = surface.clientWidth;
  const height = surface.clientHeight;
  if (!width || !height) return;
  mapController.setViewport(width, height);
  const regionScale = Math.max(26, Math.min(width / 10.6, height / 12.5));
  mapController.setCamera({ lon: longitude, lat: latitude, zoom: regionScale / mapController.fitScale });
  draw();
}

function revealPoint(point: string) {
  mapController.cancel();
  if (mode === 'route') {
    const owner = /^route-(.+)-\d+$/.exec(point);
    if (owner) routeTrail(owner[1]);
    const pin = map.querySelector<HTMLElement>(`[data-point="${point}"]`);
    if (!pin) return;
    const id = pin.closest<HTMLElement>('[data-trail]')!.dataset.trail;
    if (trail?.dataset.trail !== id) {
      setRoute(id);
      draw();
    }
    selectPoint(point);
    fitRoute = false;
    const width = surface.clientWidth;
    const height = surface.clientHeight;
    if (!width || !height) return;
    mapController.setViewport(width, height);
    mapController.setCamera({ lon: Number(pin.dataset.lon) });
    const currentScale = mapController.frame.scale;
    const room = Math.max(130, height - routeCard.offsetHeight - 36);
    mapController.setCamera({
      lat: Number(pin.dataset.lat) + (room - height) / (2 * currentScale * stretch),
    });
    draw();
    return;
  } else {
    const site = sites.get(point)?.site;
    if (!site) return;
    showRegion(site.longitude, site.latitude);
  }
  selectPoint(point);
}

function revealMap() {
  if (!expanded.open && window.matchMedia('(max-width: 760px)').matches) {
    slot.scrollIntoView({ block: 'center' });
  }
}

mapController.attach({
  pointerTarget: surface,
  wheelTarget: map,
  onTap: () => {
    const clears = mode === 'wildlife' || (mode === 'route' && !!trail);
    if (clears && selectedPoint) selectPoint('');
  },
});

function expandMap() {
  mapController.cancel();
  expanded.append(map);
  resizeButton.setAttribute('aria-label', 'Shrink map');
  expanded.showModal();
  map.querySelector<HTMLButtonElement>('.map-back')!.focus();
  draw();
}

expanded.addEventListener('close', () => {
  mapController.cancel();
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

searchInput.addEventListener('input', event => {
  if ((event as InputEvent).isComposing) return;
  wildlifeSpecies = undefined;
  if (mode === 'wildlife') renderWildlifeSearch();
});
searchInput.addEventListener('compositionend', () => {
  wildlifeSpecies = undefined;
  if (mode === 'wildlife') renderWildlifeSearch();
});

routeForm.addEventListener('submit', event => {
  event.preventDefault();
  routeApplied = new FormData(routeForm);
  applyRouteFilters();
  routeFilters.close();
});

routeSearch.addEventListener('input', event => {
  if (!(event as InputEvent).isComposing) renderRouteSearch();
});
routeSearch.addEventListener('compositionend', () => renderRouteSearch());

async function locateExperience(id: string) {
  for (const panel of layout.querySelectorAll<HTMLDialogElement>('.travel-dialog[open]')) panel.close();
  const experienceId = id.slice('experience-'.length);
  const route = routes.find(item => !item.children.length && item.points.some(stop => stop.experience === experienceId));
  const routePoint = route ? stopId(route.id, route.points.findIndex(stop => stop.experience === experienceId)) : undefined;
  let site: WildlifeSite | undefined;
  if (mode === 'wildlife' || !routePoint) {
    if (!await showMode('wildlife')) return;
    site = [...sites.values()]
      .find(({ site }) => site.experience && 'experience-' + site.experience.id === id)?.site;
    if (!site && !routePoint) return;
  }
  const point = site?.point ?? routePoint;
  if (!point) return;
  if (!site) {
    if (!await showMode('route')) return;
  } else if (mode !== 'wildlife') {
    if (!await showMode('wildlife')) return;
  }
  showSection(atlasTab(mode));
  if (site && !matchedPoints.has(point)) {
    applied = new FormData();
    searchInput.value = '';
    applyFilters();
  }
  revealPoint(point);
  revealMap();
  (site ? wildlifeCard : routeCard.querySelector<HTMLButtonElement>('[data-route-experience]'))?.focus({ preventScroll: true });
}

function showStopProfile(route: RouteNode, index: number) {
  const stop = route.points[index];
  if (!stop) return;
  profileStop = { route, index };
  const position = { index, count: route.points.length };
  const country = route.level === 'international' && route.children.find(child => child.title === stop.name);
  if (country) openRouteProfile(routeProfile, country, position);
  else void openStopProfile(routeProfile, stop.name, position);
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
  if (!button) {
    if (routeCard.contains(element)) routeCard.querySelector<HTMLButtonElement>('[data-card-profile]')?.click();
    return;
  }
  const data = button.dataset;
  if (data.action) {
    const [action, value] = data.action.split(':');
    if (action === 'route') {
      const route = routeById.get(value);
      if (!route) return;
      closeRouteResults();
      selectRoute(route);
      return;
    }
    if (action === 'site') {
      if (!sites.has(value)) return;
      closeWildlifeResults();
      revealPoint(value);
      revealMap();
      return;
    }
    if (action === 'species') {
      const name = sites.get(value)?.site.name;
      if (!name) return;
      wildlifeSpecies = name;
      searchInput.value = name;
      renderWildlifeSearch();
      return;
    }
  }
  if (data.profileStep && profileStop) {
    const { route, index } = profileStop;
    const next = index + Number(data.profileStep);
    if (route.points[next]) {
      revealPoint(stopId(route.id, next));
      showStopProfile(route, next);
    }
    return;
  }
  if (data.profilePoint) {
    const [, id, index] = /^route-(.+)-(\d+)$/.exec(data.profilePoint) ?? [];
    const route = routeById.get(id);
    if (route) showStopProfile(route, Number(index));
    return;
  }
  if (data.routeInfo) {
    const route = routeById.get(data.routeInfo);
    profileStop = undefined;
    if (route) openRouteProfile(routeProfile, route);
    return;
  }
  if (data.points && map.contains(button)) {
    showRouteVisits(button);
    return;
  }
  if (data.routeVisit) {
    routeVisits.close();
    revealPoint(data.routeVisit);
    return;
  }
  if (data.tab) {
    showSection(data.tab);
    if (data.tab === 'routes' || data.tab === 'wildlife') {
      const nextMode = atlasMode(data.tab);
      if (mode !== nextMode || mapStatus.textContent) {
        void showMode(nextMode).then(ok => { if (!ok) showSection(atlasTab(mode)); });
      }
    }
  }
  if (data.mode) {
    const nextMode = data.mode as typeof mode;
    if (mode !== nextMode || mapStatus.textContent) {
      void showMode(nextMode).then(ok => { if (ok) showSection(atlasTab(nextMode)); });
    } else showSection(atlasTab(nextMode));
  }
  if (data.route) {
    const route = routeById.get(data.route);
    if (!route) return;
    if (route.level === 'international' && expandedRoute === route.id && button.classList.contains('route-select')) {
      resetView();
      return;
    }
    routePicker.close();
    if (route.level === 'national' && route.parent && button.classList.contains('route-select')) {
      const parent = routeById.get(route.parent)!;
      const index = parent.points.findIndex(point => point.name === route.title);
      if (trail?.dataset.trail !== parent.id) selectRoute(parent);
      if (index >= 0) revealPoint(stopId(parent.id, index));
      revealMap();
      return;
    }
    selectRoute(route);
  }
  if (data.routeBrowserBack !== undefined) {
    routeStops.hidden = true;
    routeBrowser.hidden = false;
    routeBrowser.querySelector<HTMLButtonElement>('.route-select[aria-pressed="true"]')?.focus();
  }
  if (data.minimise !== undefined) {
    minimiseRouteCard(!routeCard.classList.contains('minimised'));
  }
  if (data.step) {
    const pin = stops[currentStop + Number(data.step)];
    if (pin) revealPoint(pin.dataset.point!);
  }
  if (data.clear !== undefined) {
    applied = new FormData();
    searchInput.value = '';
    wildlifeSpecies = undefined;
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
    for (const group of animalTypes) {
      group.open = true;
      renderAnimal(group);
    }
  }
  if (data.collapseTypes !== undefined) {
    for (const group of animalTypes) group.open = false;
    for (const animal of layout.querySelectorAll<HTMLDetailsElement>('.animal-locations')) animal.open = false;
  }
  if (data.clearRoutes !== undefined) {
    routeApplied = new FormData();
    routeForm.reset();
    routeSearch.value = '';
    applyRouteFilters();
    if (routePicker.contains(button)) routePicker.querySelector<HTMLButtonElement>('.route-select:not([hidden])')?.focus();
  }
  if (data.zoom === 'reset') resetView();
  if (data.zoom === 'in' || data.zoom === 'out') {
    mapController.cancel();
    if (mapController.zoomBy(data.zoom === 'in' ? 1.6 : 1 / 1.6)) {
      fitRoute = false;
      if (mapController.atMinZoom) resetView();
      else mapController.gesture();
    }
  }
  if (data.expand !== undefined) {
    if (expanded.open) expanded.close();
    else expandMap();
  }
  if (data.open) {
    const panel = document.getElementById(data.open) as HTMLDialogElement;
    if (panel === wildlifeDialog) {
      const site = sites.get(data.point ?? selectedPoint)?.site;
      if (!site) return;
      renderWildlifeDetails(wildlifeDialog, site);
    }
    if (panel === filters) {
      for (const group of filters.querySelectorAll<HTMLDetailsElement>('.filter-group')) group.open = false;
      form.reset();
      for (const input of form.querySelectorAll('input')) {
        if (applied.has(input.name)) input.checked = applied.getAll(input.name).includes(input.value);
      }
    }
    if (panel === routeFilters) {
      routeForm.reset();
      for (const input of routeForm.querySelectorAll('input')) {
        if (routeApplied.has(input.name)) input.checked = routeApplied.getAll(input.name).includes(input.value);
      }
    }
    panel.showModal();
    const scrollArea = panel.querySelector<HTMLElement>('.travel-cards') ?? panel;
    scrollArea.scrollTop = 0;
  }
  if (data.close !== undefined) button.closest('dialog')?.close();
  if (data.locate) void locateExperience('experience-' + data.locate);
});

syncRouteTrees();
new ResizeObserver(() => draw()).observe(surface);
document.fonts.ready.then(() => {
  routeSizes.clear();
  mapLabels.clearMetrics();
  if (trail) draw();
  else drawWildlifeLabels();
});
draw();
