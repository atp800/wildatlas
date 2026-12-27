import type { RouteNode } from '../data/travel';
import { countLabel, icon } from './wildlifeSidebar';

const nameClass = (route: RouteNode) => route.level === 'international' ? 'travel-label'
  : route.level === 'national' ? 'travel-name' : 'route-region-name';

// Top-level route rows are server-rendered by RouteList.astro.
// Lower-level rows use the same markup and are built on first expand.
export function createRouteNode(route: RouteNode) {
  const node = document.createElement('div');
  node.className = 'route-node';
  node.dataset.routeNode = route.id;

  const row = document.createElement('div');
  row.className = 'route-row level-' + route.level;

  const select = document.createElement('button');
  select.className = 'route-select';
  select.dataset.route = route.id;
  select.setAttribute('aria-pressed', 'false');
  const name = document.createElement('span');
  name.className = nameClass(route);
  name.textContent = route.title;
  select.append(name);

  const stops = document.createElement('button');
  stops.className = 'route-stops';
  stops.dataset.routeStops = route.id;
  stops.setAttribute('aria-haspopup', 'dialog');
  stops.setAttribute('aria-label', 'Show ' + (route.level === 'international' ? 'countries' : 'stops') + ' in ' + route.title);
  stops.textContent = route.level === 'international'
    ? route.points.length + (route.points.length === 1 ? ' country' : ' countries')
    : countLabel(route.points.length, 'stop');

  row.append(select, stops);

  if (route.children.length) {
    const toggle = document.createElement('button');
    toggle.className = 'route-toggle';
    toggle.dataset.routeToggle = '';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Routes in ' + route.title);
    toggle.append(icon('chevron'));
    row.append(toggle);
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
