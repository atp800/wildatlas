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
    const blocked = reserved();
    for (const { anchor, radius } of visible.values()) {
      const { x, y } = project(anchor);
      blocked.push({ x: x-radius-2, y: y-radius-2, width: 2*radius+4, height: 2*radius+4 });
    }
    const fragment = document.createDocumentFragment();
    const names = new Set<string>();
    function label(name: string, longitude: number, latitude: number, kind: 'continent' | 'sea') {
      if (names.has(name)) return;
      const { x, y } = project({ longitude, latitude });
      const w = name.length * (kind === 'continent' ? 6.1 : 5.7) + 5, h = 14;
      const rect = { x: x-w/2, y: y-h/2, width: w, height: h };
      if (rect.x < 3 || rect.y < 3 || rect.x+w > width-3 || rect.y+h > height-3 ||
        blocked.some(b => rect.x < b.x+b.width && rect.x+w > b.x && rect.y < b.y+b.height && rect.y+h > b.y)) return;
      const span = document.createElement('span');
      span.className = 'geo-label ' + kind;
      span.textContent = name;
      span.style.left = x + 'px';
      span.style.top = y + 'px';
      fragment.append(span);
      blocked.push(rect);
      names.add(name);
    }
    // Match the desktop map's continent labels and overview zoom threshold.
    if (view.overview) {
      for (const p of worldLabels.filter(p => p.style !== 'sea')) label(p.name, p.longitude, p.latitude, 'continent');
      label('Antarctica', 0, -82, 'continent');
    }
    if (scale < 3) {
      for (const p of worldLabels.filter(p => p.style === 'sea')) label(p.name, p.longitude, p.latitude, 'sea');
      label('Arctic Ocean', 0, 82, 'sea');
      label('Pacific Ocean', -130, -52, 'sea');
      label('Atlantic Ocean', -30, -50, 'sea');
      label('Indian Ocean', 86, -55, 'sea');
    } else {
      for (const p of worldLabels.filter(p => p.style === 'sea')) label(p.name, p.longitude, p.latitude, 'sea');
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
