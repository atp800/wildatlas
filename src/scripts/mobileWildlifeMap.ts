import type { WildlifeSite } from '../data/wildlifeSites';
import { clusterWildlife } from './wildlifeClusters';
import { wildlifeLabels, type LabelSite } from './wildlifeLabels';
import { addWildlifePinSymbol, wildlifePin } from './wildlifeView';
import { places, worldLabels } from '../data/travel';
import { LOCAL_MAP_SCALE, WILDLIFE_CLUSTER_MARKER_RADIUS, wildlifeLabelRadius } from './mapCore';

type Point = { longitude: number; latitude: number };
type View = { width: number; height: number; scale: number; verticalScale: number; overview: boolean; project: (point: Point) => { x: number; y: number } };
type Marker = { button: HTMLButtonElement; group: WildlifeSite[]; anchor: WildlifeSite; radius: number };

export function mobileWildlifeMap(map: HTMLElement, markers: HTMLElement, onSites: (sites: WildlifeSite[]) => void) {
  const geography = document.createElement('div');
  geography.className = 'compact-geography';
  geography.setAttribute('aria-hidden', 'true');
  markers.before(geography);
  const previews = document.createElement('div');
  previews.className = 'wildlife-map-labels compact-previews';
  previews.setAttribute('aria-hidden', 'true');
  markers.after(previews);
  const labels = wildlifeLabels(previews);
  const visible = new Map<string, Marker>();
  let data: WildlifeSite[] | undefined;
  let groups: WildlifeSite[][] = [];
  let clusteredScale = 0;
  let view: View | undefined;
  let selected: WildlifeSite | undefined;
  let hovered: HTMLButtonElement | undefined;
  let focused: HTMLButtonElement | undefined;
  let active = false;
  const reserved = () => {
    const bounds = map.getBoundingClientRect();
    return [...map.querySelectorAll('.tools, .expand')].map(el => {
      const r = el.getBoundingClientRect();
      return { x: r.left - bounds.left - 4, y: r.top - bounds.top - 4, width: r.width + 8, height: r.height + 8 };
    });
  };

  function drawGeography() {
    if (!view) return;
    const { width, height, scale, project } = view;
    type Box = { x: number; y: number; width: number; height: number };
    const controls: Box[] = reserved();
    const pins: Box[] = [];
    for (const { anchor, radius } of visible.values()) {
      const { x, y } = project(anchor);
      pins.push({ x: x-radius-2, y: y-radius-2, width: 2*radius+4, height: 2*radius+4 });
    }
    const fragment = document.createDocumentFragment();
    const names = new Set<string>();
    const taken: Box[] = [];
    function label(name: string, longitude: number, latitude: number, kind: 'continent' | 'sea') {
      if (names.has(name)) return;
      const { x, y } = project({ longitude, latitude });
      // Keep labels whose anchor is on the map, even if they touch an edge.
      if (x < 0 || y < 0 || x > width || y > height) return;
      const w = name.length * (kind === 'continent' ? 6.1 : 5.7) + 5, h = 14;
      if (width < w + 6 || height < h + 6) return;
      const rectAt = (cx: number, cy: number) => ({ x: cx-w/2, y: cy-h/2, width: w, height: h });
      const inside = (rect: Box) =>
        rect.x >= 3 && rect.y >= 3 && rect.x+w <= width-3 && rect.y+h <= height-3;
      const overlaps = (rect: Box, list: Box[]) =>
        list.some(b => rect.x < b.x+b.width && rect.x+w > b.x && rect.y < b.y+b.height && rect.y+h > b.y);
      const clampX = (cx: number) => Math.min(Math.max(cx, w/2 + 3), width - w/2 - 3);
      const clampY = (cy: number) => Math.min(Math.max(cy, h/2 + 3), height - h/2 - 3);
      const baseX = clampX(x), baseY = clampY(y);
      // Prefer a spot clear of pins, controls and other names.
      let at: [number, number] | undefined;
      for (const [dx, dy] of [[0,0], [0,-18], [0,18], [-30,0], [30,0], [-30,-18], [30,-18], [-30,18], [30,18], [-50,0], [50,0], [-50,-18], [50,-18], [-50,18], [50,18]]) {
        const rect = rectAt(baseX + dx, baseY + dy);
        if (inside(rect) && !overlaps(rect, controls) && !overlaps(rect, taken) && !overlaps(rect, pins)) {
          at = [baseX + dx, baseY + dy];
          break;
        }
      }
      // If pins crowd the anchor, still show the name above them while it is on the map.
      if (!at) {
        const rect = rectAt(baseX, baseY);
        if (!inside(rect) || overlaps(rect, controls) || overlaps(rect, taken)) return;
        at = [baseX, baseY];
      }
      const span = document.createElement('span');
      span.className = 'geo-label ' + kind;
      span.textContent = name;
      span.style.left = at[0] + 'px';
      span.style.top = at[1] + 'px';
      fragment.append(span);
      taken.push(rectAt(at[0], at[1]));
      names.add(name);
    }
    // Keep continent and ocean labels at every zoom level.
    for (const p of worldLabels.filter(p => p.style !== 'sea')) label(p.name, p.longitude, p.latitude, 'continent');
    label('Antarctica', 0, -82, 'continent');
    for (const p of worldLabels.filter(p => p.style === 'sea')) label(p.name, p.longitude, p.latitude, 'sea');
    label('Arctic Ocean', 0, 82, 'sea');
    if (scale >= 3) {
      for (const p of places.filter(p => p.style?.includes('sea'))) label(p.name, p.longitude, p.latitude, 'sea');
    }
    geography.replaceChildren(fragment);
  }

  function drawPreviews() {
    if (!active || !view) return;
    const priority: LabelSite[] = [], nearby: LabelSite[] = [];
    for (const { button, group, anchor, radius } of visible.values()) {
      const label = { point: anchor.point, name: group.length > 1 && anchor !== selected
        ? group.length + ' locations' : anchor.name,
        longitude: anchor.longitude, latitude: anchor.latitude, markerRadius: radius };
      if (button === hovered || button === focused || anchor === selected) priority.push(label);
      else if (view.scale >= LOCAL_MAP_SCALE && group.length === 1) nearby.push(label);
    }
    labels.render({ ...view, reserved: reserved() }, priority, nearby);
  }

  function remove(key: string, marker: Marker) {
    if (hovered === marker.button) hovered = undefined;
    if (focused === marker.button) focused = undefined;
    marker.button.remove();
    visible.delete(key);
  }
  function clear() {
    if (!active) return;
    active = false;
    for (const [key, marker] of visible) remove(key, marker);
    geography.replaceChildren();
    if (view) labels.render(view, [], []);
    data = undefined;
  }

  function render(next: View, sites: WildlifeSite[], current?: WildlifeSite, settle = true) {
    if (!active) markers.replaceChildren();
    active = true;
    view = next;
    selected = current;
    // During movement keep the current groups, like the desktop map. Recluster once the view settles.
    if (data !== sites || (settle && clusteredScale !== next.scale)) {
      data = sites;
      clusteredScale = next.scale;
      groups = clusterWildlife(sites, site => site, next.scale, next.verticalScale);
    }
    const seen = new Set<string>();
    for (const group of groups) {
      const anchor = group.find(s => s === selected) ?? group[0];
      const { x, y } = next.project(anchor);
      const clustered = group.length > 1;
      const radius = clustered ? WILDLIFE_CLUSTER_MARKER_RADIUS : wildlifeLabelRadius(!!anchor.images, next.scale);
      if (x < -radius || y < -radius || x > next.width+radius || y > next.height+radius) continue;
      const key = (clustered ? 'group:' : 'site:') + group[0].point;
      seen.add(key);
      let marker = visible.get(key);
      if (!marker) {
        const button = clustered ? document.createElement('button') : wildlifePin(anchor, 'travel-sheet-title');
        button.hidden = false;
        button.type = 'button';
        button.className = 'pin animal' + (clustered ? ' site-group' : '');
        button.removeAttribute('data-open');
        if (!clustered) {
          button.removeAttribute('aria-haspopup');
          addWildlifePinSymbol(button, anchor.type);
        }
        if (!clustered && !button.hasChildNodes()) button.classList.add('plain-pin');
        button.dataset.wildlifePin = key;
        button.addEventListener('pointerenter', event => {
          if (event.pointerType === 'touch') return;
          hovered = button;
          drawPreviews();
        });
        button.addEventListener('pointerleave', () => {
          if (hovered === button) { hovered = undefined; drawPreviews(); }
        });
        button.addEventListener('focus', () => { focused = button; drawPreviews(); });
        button.addEventListener('blur', () => { if (focused === button) { focused = undefined; drawPreviews(); } });
        marker = { button, group, anchor, radius };
        visible.set(key, marker);
        markers.append(button);
      }
      Object.assign(marker, { group, anchor, radius });
      const { button } = marker;
      if (clustered) {
        if (button.textContent !== String(group.length)) button.textContent = String(group.length);
        button.setAttribute('aria-label', 'Explore ' + group.length + ' wildlife listings');
        button.setAttribute('aria-haspopup', 'dialog');
      }
      button.classList.toggle('local-photo', !clustered && !!anchor.images && next.scale >= LOCAL_MAP_SCALE);
      button.setAttribute('aria-pressed', String(group.includes(selected!)));
      button.style.left = x + 'px';
      button.style.top = y + 'px';
    }
    for (const [key, marker] of visible) if (!seen.has(key)) remove(key, marker);
    drawGeography();
    drawPreviews();
  }
  document.fonts.ready.then(() => { labels.clearMetrics(); if (active) { drawPreviews(); } });
  return {
    render, clear,
    select(key: string) {
      const marker = visible.get(key);
      if (marker) onSites(marker.group);
    },
  };
}
