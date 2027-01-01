import { countryFlag } from '../data/flags';
import { travelIcons } from '../data/travelIcons';
import type { RouteNode } from '../data/travel';
import type { WildlifeSite } from '../data/wildlifeSites';

export const esc = (value: string | number = '') => String(value)
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export function icon(name: keyof typeof travelIcons, size = 20, style = '') {
  return `<svg aria-hidden="true" class="${style}" width="${size}" height="${size}" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="${travelIcons[name]}"/></svg>`;
}

export function button(action: string, body: string, style = '', label = '') {
  return `<button type="button" class="${style}" data-action="${esc(action)}"${label ? ' aria-label="' + esc(label) + '"' : ''}>${body}</button>`;
}

export const arrow = icon('arrow');
export const cta = (action: string, title: string) => button(action, esc(title) + arrow, 'cta');
export function row(action: string, title: string, detail = '', lead = '', end = icon('chevron', 17, 'right'), extraClass = '') {
  const caption = detail ? '<small>' + esc(detail) + '</small>' : '';
  return button(action, lead + '<span><strong>' + esc(title) + '</strong>' + caption + '</span>' + end,
    extraClass ? 'row ' + extraClass : 'row');
}

export const count = (n: number, noun: string) =>
  n + ' ' + (n === 1 ? noun : noun === 'country' ? 'countries' : noun + 's');

export function routeCaption({ level, points }: RouteNode) {
  return count(points.length, level === 'international' ? 'country' : 'stop')
    + (points.length > 1 ? ' · ' + points[0].name + ' to ' + points.at(-1)!.name : '');
}

export const levelIcon = (route: RouteNode) =>
  route.level === 'international' ? icon('reset')
    : route.level === 'national' ? countryFlag(route.country) || icon('flag')
    : icon('route');

export const infoButton = (title: string) => button('information', icon('info', 22), 'info-circle', 'Information about ' + title);
export const photo = (site: WildlifeSite, size: 'card' | 'details' | 'pin' = 'card') =>
  site.images ? '<img alt="" loading="lazy" src="' + esc(site.images[size]) + '">' : '';

export function itinerary(route: RouteNode) {
  const head = '<div class="profile-head"><div class="kicker">' + esc(routeCaption(route)) +
    '</div>' + button('routeInfo:' + route.id, icon('info', 22), 'info-circle', 'Information about ' + route.title) + '</div>';
  const regions = route.level === 'national' ? route.children.map(r => row('route:' + r.id, r.title)).join('') : '';
  const stops = route.points.map((p, i) => {
    const leg = route.legs[i];
    const country = route.level === 'international' && route.children.find(child => child.title === p.name);
    const stop = row('stop:' + i, p.name, country ? routeCaption(country) : '', '<b class="number">' + (i + 1) + '</b>');
    if (!leg?.length) return stop;
    const summary = esc(leg[0].label) + (leg.length > 1 ? ' · ' + count(leg.length, 'option') : '');
    const options = leg.map(l => '<p><strong>' + esc(l.label) + '</strong><br>' +
      esc([l.note, l.duration].filter(Boolean).join(' ')) + '</p>').join('');
    return stop + '<details class="leg"><summary>' + summary + '</summary>' + options + '</details>';
  }).join('');
  const onward = route.onward?.route ? row('route:' + route.onward.route, route.onward.label) : '';
  return head + '<p>' + esc(route.description) + '</p>' + regions + '<h3>Itinerary</h3>' + stops + onward;
}

export function sightingGuide(site: WildlifeSite) {
  const ethics = site.ethicsLabel ? '<div class="note"><strong>' + esc(site.ethicsLabel) + '</strong><br>' +
    esc(site.ethicsNote) + '</div>' : '';
  const links = site.links.map(link => '<p><a class="text" href="' + esc(link.url) + '">' + esc(link.label) + '</a></p>').join('');
  return photo(site, 'details') + '<div class="kicker">' + esc(site.name + ' · ' + site.country) +
    '</div><p>' + esc(site.description) + '</p><p><strong>Possible sightings</strong> · ' + esc(site.possibleSeason) +
    '<br><strong>Best time</strong> · ' + esc(site.bestSeason) +
    (site.likelihood ? '<br><strong>Likelihood</strong> · ' + esc(site.likelihood) : '') +
    '</p>' + ethics + links + cta('locations', 'Compare locations');
}
