import type { RouteNode } from '../data/travel';
import { countLabel, icon } from './wildlifeSidebar';

const nameClass = (route: RouteNode) => route.level === 'international' ? 'travel-label'
  : route.level === 'national' ? 'travel-name' : 'route-region-name';

// Regional routes always show under their national route, so only international routes expand.
export const routeExpandable = (route: RouteNode) => route.children.length > 0 && route.level !== 'national';

// Top-level route rows are server-rendered by RouteList.astro.
// Lower-level rows use the same markup and are built on first expand.
export function createRouteNode(route: RouteNode) {
  const node = document.createElement('div');
  node.className = 'route-node';
  node.dataset.routeNode = route.id;

  const row = document.createElement('div');
  row.className = 'route-row level-' + route.level;

  const name = document.createElement('span');
  name.className = nameClass(route);
  name.textContent = route.title;

  const stops = document.createElement('span');
  stops.className = 'route-stops';
  stops.textContent = route.level === 'international'
    ? route.points.length + (route.points.length === 1 ? ' country' : ' countries')
    : countLabel(route.points.length, 'stop');

  if (route.level === 'international') {
    // International routes keep separate controls: the name expands its parts, the arrow opens the route.
    const select = document.createElement('button');
    select.className = 'route-select';
    select.dataset.route = route.id;
    select.setAttribute('aria-expanded', 'false');
    select.append(name);

    const open = document.createElement('button');
    open.className = 'route-open';
    open.dataset.route = route.id;
    open.setAttribute('aria-label', 'Open ' + route.title + ' route');
    open.append(icon('arrow'));

    row.append(select, stops, open);
  } else {
    // Other routes are one button, so the whole bar opens the route.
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
