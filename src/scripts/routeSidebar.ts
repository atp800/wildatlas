import type { RouteNode } from '../data/travel';
import { countryFlag } from '../data/flags';
import { countLabel, icon } from './wildlifeSidebar';

// International rows are server-rendered by RouteList.astro.
export function createRouteNode(route: RouteNode) {
  const node = document.createElement('div');
  node.className = 'route-node';
  node.dataset.routeNode = route.id;

  const row = document.createElement('div');
  row.className = 'route-row level-' + route.level;

  const name = document.createElement('span');
  name.className = route.level === 'national' ? 'travel-name' : 'route-region-name';
  name.textContent = route.title;

  const stops = document.createElement('span');
  stops.className = 'route-stops';
  stops.textContent = countLabel(route.points.length, 'stop');

  if (route.level === 'national') {
    const select = document.createElement('button');
    select.className = 'route-select';
    select.dataset.route = route.id;
    select.setAttribute('aria-pressed', 'false');
    const flag = countryFlag(route.country);
    if (flag) select.insertAdjacentHTML('beforeend', flag);
    select.append(name, stops);

    const open = document.createElement('button');
    open.className = 'route-open';
    open.dataset.route = route.id;
    open.setAttribute('aria-label', 'Open ' + route.title + ' route');
    open.append(icon('arrow'));

    row.append(select, open);
  } else {
    // Regional routes are one button, so the whole bar opens the route.
    const bar = document.createElement('button');
    bar.className = 'route-select route-bar';
    bar.dataset.route = route.id;
    bar.setAttribute('aria-pressed', 'false');

    const open = document.createElement('span');
    open.className = 'route-open';
    open.setAttribute('aria-hidden', 'true');
    open.append(icon('arrow'));

    bar.append(name, stops, open);
    row.append(bar);
  }
  node.append(row);

  if (route.children.length) {
    const children = document.createElement('div');
    children.className = 'route-children';
    children.setAttribute('role', 'group');
    children.hidden = true;
    node.append(children);
  }
  return node;
}
