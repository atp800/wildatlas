import { internationalPinPoint, places, project, routePath, routeTree, worldLabels, type RouteNode } from '../data/travel';
import type { WildlifeSite } from '../data/wildlifeSites';
import { atlasCoast } from './atlasCoast';
import {
  LOCAL_MAP_SCALE, MAP_STRETCH, MIN_MAP_ZOOM, createMapController, shouldShowDetailedCoast,
  type MapFrame,
} from './mapCore';
import { esc, icon } from './mobileTravelView';
import { mobileWildlifeMap } from './mobileWildlifeMap';

type MapSelection = { route: RouteNode; index: number } | { world: true } | { sites: WildlifeSite[]; current?: WildlifeSite };
type Rect = [number, number, number, number];
const position = (x: number, y: number) => 'left:' + x + 'px;top:' + y + 'px';

export function createMap(map: HTMLElement, onStop: (i: number) => void, onSites: (sites: WildlifeSite[]) => void,
  onRoute: (id: string) => void, onWorld: () => void) {
  const earth = map.querySelector('svg')!;
  const coast = earth.querySelector('image')!;
  coast.setAttribute('href', coast.dataset.overview!);
  const line = earth.querySelector('path')!;
  const coastDetail = earth.querySelector('[data-coast-src]')!;
  const showCoast = atlasCoast(coast, coastDetail, { prefixIds: ['compact-coast', 'compact-land'] });
  const markers = map.querySelector<HTMLElement>('.markers')!;
  const wildlife = mobileWildlifeMap(map, markers, onSites);
  const expand = map.querySelector<HTMLButtonElement>('.expand')!;
  let selection: MapSelection | undefined;
  let width = 0, height = 0;
  const hasRoute = () => !!selection && 'route' in selection;

  const controller = createMapController({
    // The shared controller clamps, projects and animates both maps the same way.
    fitScale: (w, h, stretch) =>
      Math.min((w - (selection && 'sites' in selection ? 78 : 62)) / 360, (h - 12) / (180 * stretch)),
    stretch: () => MAP_STRETCH,
    originY: ({ height: mapHeight }) => mapHeight / 2,
    onRender: next => {
      drawEarth(next);
      if (!selection || !next.moving) return;
      if ('sites' in selection) wildlife.render(next, selection.sites, selection.current, false);
      else if ('world' in selection) drawWorld(next);
      else drawRoute(next);
    },
    onSettle: next => {
      if (!selection) return;
      if ('sites' in selection) wildlife.render(next, selection.sites, selection.current, true);
      else if ('world' in selection) drawWorld(next);
      else drawRoute(next);
    },
    onReachedMinZoom: () => { if (selection && 'route' in selection) onWorld(); },
  });

  function drawEarth(next: MapFrame) {
    if (!next.width || !next.height) return;
    const origin = project(
      next.lon - next.width / (2 * next.scale),
      next.lat + next.height / (2 * next.verticalScale),
    );
    earth.setAttribute('viewBox', [origin.x, origin.y, next.width * 100 / next.scale, next.height * 100 / next.verticalScale].join(' '));
    earth.style.setProperty('--unit', String(Math.min(1.7, 15 / next.scale)));
    showCoast(shouldShowDetailedCoast(next, hasRoute()));
  }

  function drawRoute(current: MapFrame) {
    if (!selection || !('route' in selection)) return;
    const mapWidth = current.width, mapHeight = current.height;
    const taken: Rect[] = [];
    const labels: [number, number, string, boolean][] = [];
    const free = (a: number, b: number, m: number, h: number) =>
      a > m + 3 && a < mapWidth - m - 3 && b > h && b < mapHeight - h
      && !(a + m > mapWidth - 55 && (b < 135 || b > mapHeight - 53))
      && taken.every(([u, v, k, l]) => Math.abs(a - u) > m + k || Math.abs(b - v) > h + l);
    let html = '';
    const points = selection.route.points;
    const active = selection.index;
    const order = points.map((_, i) => i).sort((a, b) => Number(b === active) - Number(a === active));
    for (const i of order) {
      const p = points[i], chosen = i === active;
      const title = p.name;
      const at = current.project(p);
      let a = at.x, b = at.y;
      if (a < 0 || b < 0 || a > mapWidth || b > mapHeight) continue;
      if (!chosen && taken.some(([u, v]) => Math.hypot(a - u, b - v) < 27)) {
        const delta = [[-18, -27], [20, 26], [-30, 0], [30, 0], [0, 33], [0, -33], [-35, -18], [33, -16]]
          .find(([dx, dy]) => free(a + dx, b + dy, 13, 13));
        if (!delta) continue;
        const [dx, dy] = delta;
        html += `<i style="${position(a, b)};width:${Math.hypot(dx, dy)}px;transform:rotate(${Math.atan2(dy, dx)}rad)"></i>`;
        a += dx;
        b += dy;
      }
      taken.push([a, b, 15, 15]);
      html += `<button class="pin" style="${position(a, b)}" aria-label="${esc(title)}"
        aria-pressed="${chosen}" data-pin="${i}">${i + 1}</button>`;
      labels.push([a, b, 'short' in p && p.short || title, chosen]);
    }
    function label(a: number, b: number, title: string, selected: boolean, sea = false) {
      const m = Math.max(16, title.length * 3.52 + (selected ? 9 : 3));
      const offsets = sea ? [[0, 0]] : [[0, 28], [0, -28], [m + 21, 0], [-m - 21, 0], [m + 10, -23], [-m - 10, 23]];
      for (const [dx, dy] of offsets) {
        if (!free(a + dx, b + dy, m, 10)) continue;
        html += `<span aria-hidden="true" class="label ${sea ? 'sea' : selected ? 'picked' : ''}"
          style="${position(a + dx, b + dy)}">${esc(title)}</span>`;
        taken.push([a + dx, b + dy, m, 10]);
        break;
      }
    }
    // Show continent and ocean names at every zoom level.
    const geoHtml = geographyHtml(current, taken);
    labels.forEach(args => label(...args));
    for (const place of places.filter(p => p.style?.includes('sea'))) {
      const at = current.project(place);
      label(at.x, at.y, place.name, false, true);
    }
    markers.innerHTML = html + geoHtml;
  }

  function geographyHtml(current: MapFrame, taken: Rect[]) {
    const mapWidth = current.width, mapHeight = current.height;
    const named = new Set<string>();
    const geoBoxes: { x: number; y: number; w: number }[] = [];
    let geoHtml = '';
    function geo(name: string, longitude: number, latitude: number, kind: 'continent' | 'sea') {
      if (named.has(name)) return;
      const { x, y } = current.project({ longitude, latitude });
      if (x < 0 || y < 0 || x > mapWidth || y > mapHeight) return;
      const w = Math.max(18, name.length * (kind === 'continent' ? 3.6 : 3.3) + 6);
      if (mapWidth < w + 6 || mapHeight < 24) return;
      const fits = (cx: number, cy: number) => {
        if (cx - w/2 < 3 || cx + w/2 > mapWidth - 3 || cy < 10 || cy > mapHeight - 10) return false;
        if (cx + w/2 > mapWidth - 55 && (cy < 135 || cy > mapHeight - 53)) return false;
        return !geoBoxes.some(b => Math.abs(cx - b.x) < (w + b.w) / 2 && Math.abs(cy - b.y) < 20);
      };
      const bx = Math.min(Math.max(x, w/2 + 3), mapWidth - w/2 - 3);
      const by = Math.min(Math.max(y, 10), mapHeight - 10);
      let at: [number, number] | undefined;
      for (const [dx, dy] of [[0,0], [0,-18], [0,18], [-30,0], [30,0], [-30,-18], [30,-18], [-30,18], [30,18], [-50,0], [50,0], [-50,-18], [50,-18], [-50,18], [50,18]]) {
        if (fits(bx + dx, by + dy)) {
          at = [bx + dx, by + dy];
          break;
        }
      }
      if (!at) return;
      geoBoxes.push({ x: at[0], y: at[1], w });
      taken.push([at[0], at[1], w, 10]);
      named.add(name);
      geoHtml += `<span aria-hidden="true" class="geo-label ${kind}" style="${position(at[0], at[1])}">${esc(name)}</span>`;
    }
    for (const place of worldLabels.filter(p => p.style !== 'sea'))
      geo(place.name, place.longitude, place.latitude, 'continent');
    geo('Antarctica', 0, -82, 'continent');
    for (const place of worldLabels.filter(p => p.style === 'sea'))
      geo(place.name, place.longitude, place.latitude, 'sea');
    geo('Arctic Ocean', 0, 82, 'sea');
    return geoHtml;
  }

  function drawWorld(current: MapFrame) {
    const mapWidth = current.width, mapHeight = current.height;
    const taken: Rect[] = [];
    let html = '';
    for (const route of routeTree) {
      const at = current.project(internationalPinPoint(route));
      if (at.x < 0 || at.y < 0 || at.x > mapWidth || at.y > mapHeight) continue;
      const w = route.title.length * 6.9 + 46;
      taken.push([at.x, at.y, w / 2 + 4, 17]);
      html += `<button class="pin world-route" style="${position(at.x, at.y)}" aria-label="${esc(route.title)}"
        data-route="${esc(route.id)}">${icon('route', 15)}<span>${esc(route.title)}</span></button>`;
    }
    markers.innerHTML = html + geographyHtml(current, taken);
  }
  function fit(overview = false, keepZoom = false) {
    const nextWidth = map.clientWidth;
    const nextHeight = map.clientHeight;
    if (!selection || !nextWidth || !nextHeight) return;
    width = nextWidth;
    height = nextHeight;
    controller.setViewport(width, height);
    const fitScale = controller.fitScale;
    const currentScale = controller.frame.scale;
    if ('world' in selection) {
      // Whole world with space for the controls, like the mobile wildlife world view.
      controller.setCamera({ lon: 19 / fitScale, lat: 0, zoom: MIN_MAP_ZOOM });
    } else if ('route' in selection) {
      const { points, level } = selection.route;
      const xs = points.map(p => p.longitude), ys = points.map(p => p.latitude);
      const left = Math.min(...xs), right = Math.max(...xs), bottom = Math.min(...ys), top = Math.max(...ys);
      const initial = Math.min((width - 100) / Math.max(2, right - left),
        (height - 73) / (Math.max(2, top - bottom) * MAP_STRETCH));
      const stop = !overview && points[selection.index];
      const baseScale = !stop || !keepZoom ? initial : currentScale;
      let lon = (left + right) / 2 + 12 / baseScale;
      let lat = (top + bottom) / 2;
      let targetScale = baseScale;
      if (stop) {
        targetScale = Math.max(targetScale, level === 'international' ? 12 : 40);
        lon = stop.longitude;
        lat = stop.latitude;
      }
      controller.setCamera({ lon, lat, zoom: targetScale / fitScale });
    } else if (selection.current) {
      const targetScale = keepZoom ? currentScale : Math.max(LOCAL_MAP_SCALE, Math.min(width / 17, height / 13));
      controller.setCamera({
        lon: selection.current.longitude,
        lat: selection.current.latitude,
        zoom: targetScale / fitScale,
      });
    } else {
      // Leave space for the controls so every location fits on the initial world view.
      controller.setCamera({ lon: 19 / fitScale, lat: 0, zoom: MIN_MAP_ZOOM });
    }
    controller.settleNow();
  }

  function fullscreen(open: boolean) {
    map.classList.toggle('large', open);
    expand.innerHTML = icon(open ? 'shrink' : 'expand');
    expand.setAttribute('aria-label', open ? 'Shrink map' : 'Expand map');
    for (const el of document.querySelectorAll<HTMLElement>('.site-header, body > footer, .mobile-travel .tabs, .mobile-travel h1, .mobile-travel .controls, .mobile-travel .info')) el.inert = open;
    expand.focus({ preventScroll: true });
  }

  function zoom(factor: number, dx = 0, dy = 0) {
    if (!width || !height) return;
    if (!controller.zoomBy(factor, width / 2 + dx, height / 2 + dy)) return;
    if (controller.atMinZoom && selection && 'route' in selection) {
      onWorld();
      return;
    }
    controller.gesture();
  }

  controller.attach({ pointerTarget: map });
  map.onclick = e => {
    const target = (e.target as Element).closest('button');
    if (target?.dataset.action || !selection || (controller.wasDragged && e.detail)) return;
    if ('sites' in selection && target?.dataset.wildlifePin) wildlife.select(target.dataset.wildlifePin);
    else if ('route' in selection && target?.dataset.pin) onStop(Number(target.dataset.pin));
    else if ('world' in selection && target?.dataset.route) onRoute(target.dataset.route);
  };
  new ResizeObserver(() => fit()).observe(map);
  return {
    show(value: MapSelection) {
      // Keep the user's zoom when stepping along the same route or choosing another pin.
      const keepZoom = selection && ('world' in value ? false : 'route' in value
        ? 'route' in selection && selection.route === value.route
        : 'sites' in selection && !!value.current && value.current.name === selection.current?.name);
      selection = value;
      if ('route' in value || 'world' in value) wildlife.clear();
      line.setAttribute('d', 'route' in value ? routePath(value.route.points) : '');
      fit(false, keepZoom);
    },
    overview() { fit(true); },
    shrink() { if (map.classList.contains('large')) fullscreen(false); },
    toggle() { fullscreen(!map.classList.contains('large')); },
    zoom,
  };
}
