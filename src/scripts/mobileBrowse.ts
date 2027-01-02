import { months, routes, routeTree, type RouteNode } from '../data/travel';
import { countryFlag } from '../data/flags';
import type { WildlifeSite } from '../data/wildlifeSites';
import { wildlifeSymbolHref } from '../data/wildlifeSymbols';
import { groupAnimalsByType } from './wildlifeSidebar';
import { arrow, button, count, cta, esc, icon, levelIcon, photo, routeCaption, row } from './mobileTravelView';

export interface Filters { country?: string; level?: string; month?: string; habitat?: string }
const levels = ['International', 'National', 'Regional'];
export const matchesRoute = (r: RouteNode, f: Filters) =>
  (!f.level || f.level.toLowerCase() === r.level) && (!f.country || r.country === f.country);
export const matchesSite = (s: WildlifeSite, f: Filters) =>
  (!f.country || f.country === s.country) && (!f.habitat || f.habitat === s.habitat)
  && (!f.month || s.bestMonths.some(month => months[month - 1] === f.month));

export function filtersPanel(wild: boolean, filters: Filters, sites: WildlifeSite[]) {
  function select(name: keyof Filters, label: string, options: string[], any: string) {
    return '<label>' + label + '<select name="' + name + '"><option value="">' + any + '</option>'
      + options.map(o => '<option' + (filters[name] === o ? ' selected' : '') + '>' + esc(o) + '</option>').join('')
      + '</select></label>';
  }
  const fields = wild ?
    select('month', 'Best month to visit', months, 'Any month')
    + select('habitat', 'Habitat', [...new Set(sites.map(s => s.habitat))].sort(), 'All habitats')
    + select('country', 'Country', [...new Set(sites.map(s => s.country))].sort(), 'All countries')
    : select('level', 'Route type', levels, 'All routes')
    + select('country', 'Country', routes.filter(r => r.level === 'national').map(r => r.title), 'All countries');
  return '<form>' + fields + button('clear', 'Clear filters', 'text') + cta('apply', 'Show results') + '</form>';
}

const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function routeResults(query: string, allowed: (r: RouteNode) => boolean = () => true) {
  const terms = normal(query.trim()).split(/\s+/);
  const match = (content: string) => {
    const text = normal(content);
    return terms.every(word => text.includes(word));
  };
  return routes
    .filter(r => allowed(r) && match([r.title, ...r.points.map(p => p.name)].join(' ')))
    .map(r => row('route:' + r.id, r.title, routeCaption(r), levelIcon(r), undefined, 'route-' + r.level)).join('');
}
export function results(query: string, filters: Filters, sites?: WildlifeSite[], species?: string) {
  const terms = normal(query.trim()).split(/\s+/);
  function match(content: string) {
    const text = normal(content);
    return terms.every(word => text.includes(word));
  }
  if (!sites) return routeResults(query, r => matchesRoute(r, filters));
  const groups = new Map<string, WildlifeSite[]>();
  for (const s of sites) {
    if ((species && s.name !== species) || !matchesSite(s, filters)
      || !match([s.name, s.type, s.location, s.country, s.subtype, s.group].join(' '))) continue;
    if (!groups.has(s.name)) groups.set(s.name, []);
    groups.get(s.name)!.push(s);
  }
  if (groups.size === 1) {
    const [name, list] = groups.entries().next().value!;
    return (species ? '' : '<div class="kicker">' + esc(name) + '</div>') + list.map(s =>
      row('site:' + s.point, s.location, [s.country, s.bestSeason !== 'Unspecified' && s.bestSeason, s.ethicsLabel]
        .filter(Boolean).join(' · '), photo(s))).join('');
  }
  return [...groups].map(([name, list]) => {
    const type = list[0].type ?? '';
    const href = wildlifeSymbolHref(type);
    const lead = href
      ? '<svg class="wildlife-symbol" width="19" height="19" viewBox="0 0 48 48" aria-hidden="true"><use href="'
        + esc(href) + '"></use></svg>'
      : icon(type === 'Events and phenomena' ? 'event' : 'wildlife', 19);
    return row('species:' + list[0].point, name, count(list.length, 'location'), lead);
  }).join('');
}

const launch = '<i>' + arrow + '</i>';
const counter = (text: string) => '<small>' + text + '</small>' + icon('chevron', 16);
export function routeBrowser(open: string) {
  function branch(r: RouteNode): string {
    const national = r.level === 'national';
    const flag = national ? countryFlag(r.country) || icon('flag') : '';
    const title = flag + '<strong>' + esc(r.title) + '</strong><small>' + count(r.points.length, 'stop') + '</small>';
    // Match the desktop sidebar: the route name focuses its country stop on the
    // parent route, while the arrow opens the country route itself.
    const actions = national ? button('focus:' + r.id, title, 'branch')
      + button('route:' + r.id, launch, 'launch', 'Open ' + r.title + ' route')
      : button('route:' + r.id, title + launch, 'branch');
    return '<div class="treeitem ' + r.level + '">' + actions + '</div>' + r.children.map(branch).join('');
  }
  return '<div class="tree">' + routeTree.map(r =>
    '<details name="mobile-routes" data-route="' + esc(r.id) + '"' + (r.id === open ? ' open' : '') + '><summary>'
    + levelIcon(r) + '<strong>' + esc(r.title) + '</strong>' + counter(count(r.points.length, 'country')) + '</summary>'
    + button('route:' + r.id, 'View full route ' + arrow, 'fullroute') + r.children.map(branch).join('') + '</details>'
  ).join('') + '</div>';
}

// Retain the expanded groups between visits. Only create location rows on demand.
export function animalBrowser(sites: WildlifeSite[]) {
  const tree = document.createElement('div');
  tree.className = 'tree';
  const groups = [...groupAnimalsByType(sites)].sort(([a], [b]) =>
    Number(b === 'Events and phenomena') - Number(a === 'Events and phenomena') || a.localeCompare(b));
  function branch(parent: HTMLElement, title: string, render: (section: HTMLDetailsElement) => void) {
    const section = document.createElement('details');
    section.innerHTML = '<summary>' + title + '</summary>';
    section.ontoggle = () => { if (section.open && section.children.length === 1) render(section); };
    parent.append(section);
  }
  for (const [type, animals] of groups) {
    const href = wildlifeSymbolHref(type);
    const symbol = href ? '<svg width="26" height="26" viewBox="0 0 48 48" aria-hidden="true"><use href="'
      + esc(href) + '"/></svg>' : icon('event');
    branch(tree, symbol + '<strong>' + esc(type) + '</strong>' + counter(count(animals.length, 'animal')), section => {
      for (const animal of animals) {
        branch(section, '<strong>' + esc(animal.name) + '</strong>' + counter(count(animal.sites.length, 'location')), species => {
          species.insertAdjacentHTML('beforeend', animal.sites.map(s =>
            row('site:' + s.point, s.location, [s.country, s.ethicsLabel].filter(Boolean).join(' · '), '', launch)).join(''));
        });
      }
    });
  }
  return tree;
}
