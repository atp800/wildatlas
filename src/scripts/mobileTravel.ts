import { experiences, routes, routeTree, type RouteNode } from '../data/travel';
import { countryFlag } from '../data/flags';
import type { WildlifeSite } from '../data/wildlifeSites';
import { loadWildlife } from './loadWildlife';
import { loadStops, stopSummary } from './routeProfile';
import { createMap } from './mobileMap';
import { animalBrowser, filtersPanel, matchesRoute, matchesSite, results, routeBrowser, type Filters } from './mobileBrowse';
import { routeProfile, stopProfile } from './mobileTravelProfiles';
import { arrow, button, count, cta, esc, icon, infoButton, itinerary, levelIcon, photo, routeCaption, row, sightingGuide } from './mobileTravelView';

const root = document.querySelector<HTMLElement>('.mobile-travel')!;
const mobile = matchMedia('(max-width: 760px)');
const tabs = [...root.querySelectorAll<HTMLAnchorElement>('.tabs a')];
const atlas = root.querySelector<HTMLElement>('.atlas')!;
const sheet = root.querySelector<HTMLDialogElement>('dialog')!;
const panel = sheet.querySelector<HTMLElement>('.panel')!;
const info = root.querySelector<HTMLElement>('.info')!;
const search = root.querySelector<HTMLButtonElement>('.search')!;
const filter = root.querySelector<HTMLButtonElement>('.filter')!;
const byId = new Map(routes.map(route => [route.id, route]));
const routeFilters: Filters = {}, wildlifeFilters: Filters = {};
let tab = 'routes';
let route = routeTree[0];
let stop = -1;
let world = true;
let sites: WildlifeSite[] = [];
let site: WildlifeSite | undefined;
let tree: HTMLElement | undefined;
let treeScroll = 0;
let openRoute = '';
let revision = 0;
const tabScroll: Record<string, number> = {};
const wild = () => tab === 'wildlife';
const filters = () => wild() ? wildlifeFilters : routeFilters;
const siteById = (id: string) => sites.find(s => s.point === id)!;
const country = () => route.level === 'international'
  ? route.children.find(child => child.title === route.points[stop]?.name) : undefined;

const map = createMap(root.querySelector('.map')!, selectStop, nearby => {
  if (nearby.length === 1) selectSite(nearby[0]);
  else modal('Wildlife nearby', nearby.map(s => row('site:' + s.point, s.name,
    [s.location, s.country, s.ethicsLabel].filter(Boolean).join(' · '), photo(s))).join(''));
}, id => selectRoute(byId.get(id)!), () => { if (!wild()) showWorld(); });

function modal(title: string, body: string) {
  sheet.querySelector('h2')!.textContent = title;
  panel.innerHTML = body;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
  sheet.querySelector('button')!.focus({ preventScroll: true });
}

function routeSummary() {
  const point = route.points[stop];
  const title = point?.name ?? route.title;
  const countryKey = route.level === 'national' && !point ? route.country
    : route.level === 'international' && point ? country()?.country ?? point.name : undefined;
  const flag = countryKey ? countryFlag(countryKey) : '';
  const titleText = flag
    ? '<span class="heading-with-flag">' + flag + '<span>' + esc(title) + '</span></span>'
    : esc(title);
  const titleHtml = world && !point
    ? '<button type="button" class="title-link" data-action="snap">' + esc(title) + '</button>'
    : titleText;
  const label = point ? (route.level === 'international' ? 'Country ' : 'Stop ') + (stop + 1)
    + ' of ' + route.points.length + ' · ' + route.title
    : route.level === 'international' ? 'Featured route' : route.level + ' route';
  const description = point ? (country()?.description || point.detail || route.title).split('. ')[0] : routeCaption(route);
  const actions = point ? '<div class="actions">' + button('prev', icon('back'), 'square', 'Previous stop')
    + (country() ? cta('country', 'Explore route') : cta('information', 'View stop'))
    + button('next', arrow, 'square', 'Next stop') + '</div>'
    + (route.level === 'international' ? '' : row('overview', 'Back to ' + route.title))
    : cta('itinerary', 'View itinerary');
  // Show a country's regional routes at the international level too, and a way
  // back up to the national route when viewing one of its regional routes.
  const regionGroup = route.level === 'international' ? country() : route;
  const regions = regionGroup && regionGroup.children.length
    ? '<div class="route-links"><div class="kicker">Regional routes</div>' + regionGroup.children.map(r =>
      row('route:' + r.id, r.title, count(r.points.length, 'stop'), icon('route', 19))).join('') + '</div>' : '';
  const parent = route.level === 'regional' ? byId.get(route.parent!) : undefined;
  const parentLink = parent
    ? '<div class="route-links"><div class="kicker">National route</div>' + row('route:' + parent.id,
      parent.title, count(parent.points.length, 'stop'), levelIcon(parent)) + '</div>' : '';
  const international = route.level === 'national' ? byId.get(route.parent!)
    : route.level === 'international' && point ? route : undefined;
  const internationalLink = international
    ? '<div class="route-links"><div class="kicker">International route</div>' + row('route:' + international.id,
      international.title, count(international.points.length, 'country'), levelIcon(international)) + '</div>' : '';
  info.innerHTML = '<div class="summary"><div><div class="kicker">' + esc(label) + '</div><div class="title-line"><h2>'
    + titleHtml + '</h2>' + infoButton(title) + '</div><p>' + esc(description) + '</p></div></div>'
    + actions + regions + parentLink + internationalLink + row('browse', 'Browse all routes');
  if (point && !point.detail && !country()) {
    const p = info.querySelector('p')!;
    void stopSummary(point.name).then(data => {
      if (data) p.textContent = data.description.split('. ')[0];
    }).catch(() => { /* Keep the local description when offline. */ });
  }
}

function wildlifeSummary(matches: WildlifeSite[]) {
  const browse = row('animals', 'Browse all animals');
  if (!site) {
    const animals = new Set(matches.map(s => s.name));
    info.innerHTML = '<div class="summary"><div><div class="kicker">' + esc(wildlifeFilters.country || 'Worldwide') + '</div><h2>'
      + count(animals.size, 'animal') + '</h2><p>Tap a pin to see what you can find there.</p></div></div>'
      + cta('animals', 'Browse all animals');
    return;
  }
  const season = site.bestSeason === 'Unspecified' ? 'Season: ' + site.possibleSeason : 'Best time: ' + site.bestSeason;
  const ethics = site.ethicsLabel ? '<div class="warn">' + icon('warning', 15) + esc(site.ethicsLabel) + '</div>' : '';
  info.innerHTML = '<div class="summary"><div><div class="kicker">' + esc(site.country) + '</div><h2>'
    + esc(site.location) + '</h2><p>' + esc(site.name) + '</p><small>' + esc(season) + '</small></div>'
    + photo(site, 'details') + '</div>' + ethics + cta('guide', 'View sighting guide') + browse;
}

function renderMap() {
  const n = Object.values(filters()).filter(Boolean).length;
  filter.classList.toggle('on', n > 0);
  filter.querySelector('span')!.textContent = n ? 'Filters (' + n + ')' : 'Filters';
  const placeholder = wild() ? 'Search animals or places' : 'Search routes or stops';
  search.setAttribute('aria-label', placeholder);
  search.querySelector('span')!.textContent = wild() ? site?.name ?? placeholder
    : route.level === 'international' ? placeholder : route.title;
  if (wild()) {
    const matches = sites.filter(s => (!site || site.name === s.name) && matchesSite(s, wildlifeFilters));
    map.show({ sites: matches, current: site });
    wildlifeSummary(matches);
  } else {
    map.show(world ? { world: true } : { route, index: stop });
    routeSummary();
  }
}

function showWorld() {
  world = true;
  route = routeTree[0];
  stop = -1;
  renderMap();
}

async function showTab(next: string) {
  if (!mobile.matches) return;
  const token = ++revision;
  sheet.close();
  map.shrink();
  if (tab !== next) {
    tabScroll[tab] = window.scrollY;
    tab = next;
  }
  for (const link of tabs) {
    if (link.hash === '#' + tab) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  root.querySelector('h1')!.textContent = tab === 'routes' ? 'Routes' : wild() ? 'Wildlife'
    : tab === 'articles' ? 'Articles' : 'Experiences';
  root.querySelectorAll<HTMLElement>('[data-content]').forEach(el => el.hidden = el.dataset.content !== tab);
  atlas.hidden = tab !== 'routes' && !wild();
  if (atlas.hidden) {
    window.scrollTo(0, tabScroll[tab] ?? 0);
    return;
  }
  atlas.classList.toggle('wild', wild());
  search.disabled = filter.disabled = false;
  if (wild() && !sites.length) {
    search.disabled = filter.disabled = true;
    search.querySelector('span')!.textContent = 'Search animals or places';
    filter.querySelector('span')!.textContent = 'Filters';
    map.show({ sites: [] });
    info.textContent = 'Loading wildlife…';
    try {
      sites = await loadWildlife();
    } catch {
      if (token === revision) info.innerHTML = '<p>Wildlife locations could not load.</p>' + cta('retry', 'Try again');
      return;
    }
    if (token !== revision) return;
    search.disabled = filter.disabled = false;
  }
  renderMap();
  window.scrollTo(0, tabScroll[tab] ?? 0);
}

function followHash() {
  const selected = tabs.find(link => link.hash === location.hash);
  void showTab(selected?.hash.slice(1) ?? 'routes');
}

function selectRoute(next: RouteNode, index = -1) {
  route = next;
  stop = index;
  world = false;
  tabScroll.routes = 0;
  if (tab !== 'routes') history.pushState(null, '', '#routes');
  void showTab('routes');
}

function selectStop(i: number) {
  stop = i;
  sheet.close();
  map.shrink();
  renderMap();
}

function selectSite(next: WildlifeSite) {
  if (!matchesSite(next, wildlifeFilters)) clear(wildlifeFilters);
  site = next;
  tabScroll.wildlife = 0;
  if (tab !== 'wildlife') history.pushState(null, '', '#wildlife');
  void showTab('wildlife');
}

function find(species?: string, focus = true) {
  const placeholder = species ? 'Search locations' : wild() ? 'Search animals, places or types' : 'Search routes, countries or stops';
  modal(species ?? (wild() ? 'Find wildlife' : focus ? 'Find a route' : 'Browse routes'),
    '<input type="search" aria-label="Search" autocomplete="off" placeholder="' + placeholder + '"><div class="results"></div>');
  const input = panel.querySelector('input')!;
  const list = panel.querySelector('.results')!;
  function update() {
    list.innerHTML = results(input.value, filters(), wild() ? sites : undefined, species)
      || '<p class="empty">No matches. Try a different search or clear your filters.</p>' + button('clear', 'Clear filters', 'text');
  }
  input.oninput = update;
  update();
  if (focus) input.focus();
}

function filterSelection(): Filters {
  return Object.fromEntries(new FormData(panel.querySelector('form')!));
}

function chooseFilters() {
  modal('Filters', filtersPanel(wild(), filters(), sites));
  const form = panel.querySelector('form')!;
  const apply = form.querySelector('button.cta') as HTMLButtonElement;
  function update() {
    const selection = filterSelection();
    const n = wild() ? sites.filter(s => matchesSite(s, selection)).length : routes.filter(r => matchesRoute(r, selection)).length;
    apply.disabled = !n;
    apply.innerHTML = n ? 'Show ' + count(n, wild() ? 'location' : 'route') + arrow : 'No matches';
  }
  form.onchange = update;
  update();
}

function clear(f: Filters) {
  for (const key of Object.keys(f)) delete f[key as keyof Filters];
}

function applyFilters(selection: Filters) {
  clear(filters());
  Object.assign(filters(), selection);
  if (wild()) site = undefined;
  else if (!matchesRoute(route, selection)) {
    route = routes.find(r => matchesRoute(r, selection)) ?? routeTree[0];
    stop = -1;
    world = false;
  }
  renderMap();
  find(undefined, false);
}

function browseAnimals() {
  tree ??= animalBrowser(sites);
  modal('Browse all animals', '<div class="toggles">' + button('expandall', 'Expand all', 'text')
    + button('collapseall', 'Collapse all', 'text') + '</div>');
  panel.append(tree);
  sheet.scrollTop = treeScroll;
}
sheet.onscroll = () => { if (tree && panel.contains(tree)) treeScroll = sheet.scrollTop; };

function showRouteInfo(r: RouteNode) {
  modal(r.title, routeProfile(r));
  if (r.level === 'national') {
    const flag = countryFlag(r.country);
    if (flag) sheet.querySelector('h2')!.innerHTML = '<span class="heading-with-flag">' + flag
      + '<span>' + esc(r.title) + '</span></span>';
  }
}

async function information() {
  if (stop < 0 || country()) return showRouteInfo(country() ?? route);
  const title = route.points[stop].name;
  modal(title, '<p>Loading…</p>');
  const loading = panel.firstChild;
  try {
    const html = await stopProfile(route, stop);
    if (panel.firstChild === loading) panel.innerHTML = html;
  } catch {
    if (panel.firstChild === loading) panel.innerHTML = '<p>Stop information could not load.</p>' + cta('information', 'Try again');
  }
}

async function nearby(index: number) {
  const source = panel.firstChild;
  const name = route.points[stop].name;
  const item = (await loadStops()).stops[name].nearby[index];
  sites = await loadWildlife();
  if (panel.firstChild !== source || !sheet.open) return;
  const match = sites.find(s => s.name === item.animal && s.location === item.location);
  if (match) selectSite(match);
}

function experience(id: string) {
  const item = experiences[id as keyof typeof experiences];
  const image = document.querySelector<HTMLImageElement>('#experience-' + CSS.escape(id) + ' img');
  const picture = image ? '<img alt="" src="' + esc(image.src) + '">' : '';
  const ethics = 'ethicsNote' in item ? '<p>' + esc(item.ethicsNote) + '</p>' : '';
  modal(item.title, picture + '<div class="kicker">' + esc(item.location) + '</div><p>' + esc(item.description)
    + '</p>' + ethics + (id === 'donsol' ? cta('locate:' + id, 'View on wildlife map') : cta('route:philippines', 'Explore the Philippines')));
}

async function locate(id: string) {
  const source = panel.firstChild;
  sites = await loadWildlife();
  if (panel.firstChild !== source || !sheet.open) return;
  const match = sites.find(s => s.experience?.id === id);
  if (match) selectSite(match);
}

function loadError() {
  if (sheet.open) modal('Wildlife', '<p>Wildlife locations could not load. Please try again.</p>');
}

root.onclick = e => {
  const target = e.target as Element;
  if (target === sheet && e.clientY < sheet.getBoundingClientRect().top) sheet.close();
  const action = target.closest<HTMLElement>('[data-action]')?.dataset.action;
  if (!action) return;
  const [key, value] = action.split(':');
  switch (key) {
    case 'close': sheet.close(); break;
    case 'retry': void showTab(tab); break;
    case 'search': find(); break;
    case 'filters': chooseFilters(); break;
    case 'clear': applyFilters({}); break;
    case 'apply': applyFilters(filterSelection()); break;
    case 'information': void information(); break;
    case 'routeInfo': showRouteInfo(byId.get(value)!); break;
    case 'itinerary': modal(route.title, itinerary(route)); break;
    case 'overview': selectRoute(route); break;
    case 'snap': selectRoute(route); break;
    case 'country': selectRoute(country()!); break;
    case 'route': selectRoute(byId.get(value)!); break;
    case 'stop': selectStop(Number(value)); break;
    case 'prev': case 'next':
      selectStop((stop + (key === 'prev' ? -1 : 1) + route.points.length) % route.points.length);
      break;
    case 'browse':
      modal('Browse routes', routeBrowser(openRoute));
      panel.querySelectorAll<HTMLDetailsElement>('details').forEach(section => {
        section.ontoggle = () => {
          if (section.open) openRoute = section.dataset.route!;
          else if (openRoute === section.dataset.route) openRoute = '';
        };
      });
      break;
    case 'focus': {
      const child = byId.get(value)!;
      const parent = byId.get(child.parent!)!;
      const index = parent.points.findIndex(p => p.name === child.title);
      if (index < 0) selectRoute(child);
      else selectRoute(parent, index);
      break;
    }
    case 'guide': modal(site!.location, sightingGuide(site!)); break;
    case 'locations': find(site!.name, false); break;
    case 'species': find(siteById(value).name, false); break;
    case 'animals': browseAnimals(); break;
    case 'site': selectSite(siteById(value)); break;
    case 'expandall': case 'collapseall':
      tree!.querySelectorAll<HTMLDetailsElement>(key === 'expandall' ? ':scope > details' : 'details')
        .forEach(d => d.open = key === 'expandall');
      break;
    case 'nearby': void nearby(Number(value)).catch(loadError); break;
    case 'experience': experience(value); break;
    case 'locate': void locate(value).catch(loadError); break;
    case 'in': case 'out': map.zoom(key === 'in' ? 1.6 : .625); break;
    case 'expand': map.toggle(); break;
    case 'reset':
      if (wild()) { site = undefined; clear(wildlifeFilters); renderMap(); }
      else showWorld();
      break;
  }
};

window.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !document.querySelector('dialog[open]')) map.shrink();
});
window.addEventListener('hashchange', followHash);
mobile.addEventListener('change', () => {
  if (mobile.matches) followHash();
  else { ++revision; sheet.close(); map.shrink(); }
});
followHash();
