import { places, project, routePath, type RouteNode } from '../data/travel';
import type { WildlifeSite } from '../data/wildlifeSites';
import { esc, icon } from './mobileTravelView';
import { mobileWildlifeMap } from './mobileWildlifeMap';

type MapSelection = { route: RouteNode; index: number } | { sites: WildlifeSite[]; current?: WildlifeSite };
type Rect = [number, number, number, number];
const position = (x: number, y: number) => 'left:' + x + 'px;top:' + y + 'px';

export function createMap(map: HTMLElement, onStop: (i: number) => void, onSites: (sites: WildlifeSite[]) => void) {
  const earth = map.querySelector('svg')!;
  const coast = earth.querySelector('image')!;
  coast.setAttribute('href', coast.dataset.overview!);
  const line = earth.querySelector('path')!;
  // Use the project's detailed SVG inline so borders keep their width when zooming.
  // Prefix the two paint references in case the desktop atlas is also mounted.
  void fetch(coast.dataset.coast!).then(async response => {
    if (!response.ok) return;
    const svg = (await response.text()).replaceAll('atlas-coast', 'compact-coast').replaceAll('atlas-land', 'compact-land');
    const source = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
    if (source.localName === 'svg') coast.replaceWith(...Array.from(source.children));
  }).catch(() => { /* The overview remains available offline. */ });
  const markers = map.querySelector<HTMLElement>('.markers')!;
  const wildlife = mobileWildlifeMap(map, markers, onSites);
  const expand = map.querySelector<HTMLButtonElement>('.expand')!;
  let selection: MapSelection | undefined;
  let width = 0, height = 0, lon = 0, lat = 0, scale = 1;
  let frame = 0;
  const stretch = () => selection && 'sites' in selection ? 1.15 : 1;
  const worldScale = () => Math.min((width - (selection && 'sites' in selection ? 78 : 62)) / 360, (height - 12) / (180 * stretch()));
  const x = (longitude: number) => (longitude - lon) * scale + width / 2;
  const y = (latitude: number) => (lat - latitude) * scale * stretch() + height / 2;

  function fit(overview = false, keepZoom = false) {
    width = map.clientWidth;
    height = map.clientHeight;
    if (!selection || !width || !height) return;
    if ('route' in selection) {
      const { points, level } = selection.route;
      const xs = points.map(p => p.longitude), ys = points.map(p => p.latitude);
      const left = Math.min(...xs), right = Math.max(...xs), bottom = Math.min(...ys), top = Math.max(...ys);
      const initial = Math.min((width - 100) / Math.max(2, right - left), (height - 73) / Math.max(2, top - bottom));
      const stop = !overview && points[selection.index];
      if (!stop || !keepZoom) scale = initial;
      lon = (left + right) / 2 + 12 / scale;
      lat = (top + bottom) / 2;
      if (stop) {
        scale = Math.max(scale, level === 'international' ? 12 : 40);
        lon = stop.longitude;
        lat = stop.latitude;
      }
    } else if (selection.current) {
      lon = selection.current.longitude;
      lat = selection.current.latitude;
      if (!keepZoom) scale = Math.min(width / 17, height / 13);
    } else {
      // Leave a strip for the controls so every location fits on the initial world view.
      scale = worldScale();
      lon = 19 / scale;
      lat = 0;
    }
    draw();
  }

  function draw() {
    if (!selection || !width || !height) return;
    scale = Math.min(185, Math.max(worldScale(), scale));
    lon = Math.max(-180, Math.min(180, lon));
    lat = Math.max(-90, Math.min(90, lat));
    const verticalScale = scale * stretch();
    const origin = project(lon - width / (2 * scale), lat + height / (2 * verticalScale));
    earth.setAttribute('viewBox', [origin.x, origin.y, width * 100 / scale, height * 100 / verticalScale].join(' '));
    earth.style.setProperty('--unit', String(Math.min(1.7, 15 / scale)));
    const current = selection;
    const view = { width, height, scale, verticalScale, overview: scale / worldScale() < 2.5, project: (p: {longitude:number;latitude:number}) => ({ x: x(p.longitude), y: y(p.latitude) }) };
    if ('sites' in current) {
      wildlife.render(view,current.sites,current.current);
      return;
    }
    wildlife.clear();
    const points = current.route.points;
    const active = current.index;
    const taken: Rect[] = [];
    const labels: [number, number, string, boolean][] = [];
    const free = (a: number, b: number, m: number, h: number) =>
      a > m + 3 && a < width - m - 3 && b > h && b < height - h
      && !(a + m > width - 55 && (b < 135 || b > height - 53))
      && taken.every(([u, v, k, l]) => Math.abs(a - u) > m + k || Math.abs(b - v) > h + l);
    let html = '';
    const order = points.map((_, i) => i).sort((a, b) => Number(b === active) - Number(a === active));
    for (const i of order) {
      const p = points[i], chosen = i === active;
      const title = p.name;
      let a = x(p.longitude), b = y(p.latitude);
      if (a < 0 || b < 0 || a > width || b > height) continue;
      if (!chosen && taken.some(([u, v]) => Math.hypot(a - u, b - v) < 27)) {
        const delta = [[-18,-27],[20,26],[-30,0],[30,0],[0,33],[0,-33],[-35,-18],[33,-16]]
          .find(([dx, dy]) => free(a + dx, b + dy, 13, 13));
        if (!delta) continue;
        const [dx, dy] = delta;
        html += `<i style="${position(a,b)};width:${Math.hypot(dx,dy)}px;transform:rotate(${Math.atan2(dy,dx)}rad)"></i>`;
        a += dx;
        b += dy;
      }
      taken.push([a, b, 15, 15]);
      html += `<button class="pin" style="${position(a,b)}" aria-label="${esc(title)}"
        aria-pressed="${chosen}" data-pin="${i}">${i+1}</button>`;
      labels.push([a, b, 'short' in p && p.short || title, chosen]);
    }
    function label(a: number, b: number, title: string, selected: boolean, sea = false) {
      const m = Math.max(16, title.length * 3.52 + (selected ? 9 : 3));
      const offsets = sea ? [[0,0]] : [[0,28],[0,-28],[m+21,0],[-m-21,0],[m+10,-23],[-m-10,23]];
      for (const [dx,dy] of offsets) {
        if (!free(a + dx, b + dy, m, 10)) continue;
        html += `<span aria-hidden="true" class="label ${sea ? 'sea' : selected ? 'picked' : ''}"
          style="${position(a+dx,b+dy)}">${esc(title)}</span>`;
        taken.push([a + dx, b + dy, m, 10]);
        break;
      }
    }
    labels.forEach(args => label(...args));
    for (const place of places.filter(p => p.style?.includes('sea'))) {
      label(x(place.longitude), y(place.latitude), place.name, false, true);
    }
    markers.innerHTML = html;
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); });
  }
  function fullscreen(open: boolean) {
    map.classList.toggle('large', open);
    expand.innerHTML = icon(open ? 'shrink' : 'expand');
    expand.setAttribute('aria-label', open ? 'Shrink map' : 'Expand map');
    for (const el of document.querySelectorAll<HTMLElement>('.site-header, body > footer, .mobile-travel .tabs, .mobile-travel h1, .mobile-travel .controls, .mobile-travel .info')) el.inert = open;
    expand.focus({ preventScroll: true });
  }
  function zoom(factor: number, dx = 0, dy = 0) {
    const old = scale;
    scale = Math.min(185, Math.max(worldScale(), scale * factor));
    lon += dx * (1 / old - 1 / scale);
    lat -= dy * (1 / old - 1 / scale) / stretch();
    schedule();
  }

  const pointers = new Map<number, [number, number]>();
  let moved = false;
  function distance() {
    const [a,b] = pointers.values();
    return Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  map.onpointerdown = e => {
    if ((e.target as Element).closest('.tools,.expand')) return;
    if (!pointers.size) moved = false;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
  };
  map.onpointermove = e => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const dx = e.clientX - last[0], dy = e.clientY - last[1];
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    map.setPointerCapture(e.pointerId);
    const before = pointers.size === 2 ? distance() : 0;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (before) {
      const [a,b] = pointers.values();
      const rect = map.getBoundingClientRect();
      zoom(distance() / before, (a[0]+b[0])/2 - rect.left - width/2, (a[1]+b[1])/2 - rect.top - height/2);
    } else {
      lon -= dx / scale;
      lat += dy / (scale * stretch());
      schedule();
    }
  };
  map.onpointerup = map.onpointercancel = e => { pointers.delete(e.pointerId); };
  map.onwheel = e => {
    if (e.ctrlKey) { e.preventDefault(); zoom(Math.exp(-e.deltaY * .012)); }
  };
  map.onclick = e => {
    const target = (e.target as Element).closest('button');
    if (target?.dataset.action || !selection || (moved && e.detail)) return;
    if ('sites' in selection && target?.dataset.wildlifePin) wildlife.select(target.dataset.wildlifePin);
    else if ('route' in selection && target?.dataset.pin) onStop(Number(target.dataset.pin));
  };
  new ResizeObserver(() => fit()).observe(map);
  return {
    show(value: MapSelection) {
      // Keep the user's zoom when stepping along the same route or choosing another pin.
      const keepZoom = selection && ('route' in value
        ? 'route' in selection && selection.route === value.route
        : 'sites' in selection && !!value.current && value.current.name === selection.current?.name);
      selection = value;
      line.setAttribute('d', 'route' in value ? routePath(value.route.points) : '');
      fit(false, keepZoom);
    },
    overview() { fit(true); },
    shrink() { if (map.classList.contains('large')) fullscreen(false); },
    toggle() { fullscreen(!map.classList.contains('large')); },
    zoom,
  };
}
