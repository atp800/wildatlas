import coron from '../assets/travel/swim-ethically-with-whale-sharks/IMG_7242.jpeg';
import shark from '../assets/travel/swim-ethically-with-whale-sharks/3ba511f6-00a0-44c4-a6e6-8458d80bfdda_still (2).jpeg';
import reef from '../assets/travel/reef-safe-sunscreens/reef-safe-sunscreens.jpg';
import coast from '../assets/general/homepage-image.jpg';
import flight from '../assets/travel/airline-baggage-limits/IMG_5004.jpeg';
import type { TransferOption } from './transfers';

export type { TransferMode, TransferOption } from './transfers';

export const experiences = {
  donsol: {
    title: 'Swim with whale sharks',
    location: 'Donsol, Philippines',
    image: shark,
    description: 'Head into Donsol Bay with local spotters to look for whale sharks feeding on plankton. February to April is a good time to try.',
    ethicsNote: 'Choose a guide who keeps swimmers at a distance and stay aboard if other groups are already crowding the shark.',
  },
  coron: {
    title: 'Island hopping in Palawan',
    location: 'Coron, Philippines',
    image: coron,
    description: 'Start in Coron and spend a day exploring the coves and limestone islands of northern Palawan by boat. In the late afternoon, head up to a viewpoint above town to watch the light change across the bay.',
  },
  leyte: {
    title: 'Snorkel in Sogod Bay',
    location: 'Southern Leyte, Philippines',
    image: reef,
    description: 'Explore the reefs of Southern Leyte with a local guide. Between November and May, whale sharks sometimes feed in the waters near Pintuyan.',
    ethicsNote: 'Look for a small group that follows the spotters and avoids feeding the sharks.',
  },
  elNido: {
    title: 'Sunset on the coast',
    location: 'El Nido, Philippines',
    image: coast,
    description: 'Leave the last few hours of the day free for a walk along the shore near El Nido. Find a spot facing west to see the islands of Bacuit Bay silhouetted against the sunset.',
  },
  cebu: {
    title: 'A stop in Cebu',
    location: 'Cebu, Philippines',
    image: flight,
    description: 'Break up the journey between Palawan and Southern Leyte with a stop in Cebu City. Spend the afternoon exploring the old port district and the courtyards of Fort San Pedro.',
  },
  tubbataha: {
    title: 'The reefs of Tubbataha',
    location: 'Sulu Sea, Philippines',
    image: reef,
    description: 'Explore the coral walls of Tubbataha on a dedicated dive trip from Puerto Princesa. Watch for schools of reef fish along the drop-offs. These remote reefs are a separate excursion from the island-hopping route.',
  },
};

export interface Stop {
  name: string;
  longitude: number;
  latitude: number;
  short?: string;
  detail?: string;
  experience?: keyof typeof experiences;
  // Intermediate waypoints on the leg into this stop, in longitude, latitude order.
  via?: [number, number][];
}

interface RouteSource {
  id: string;
  title: string;
  description: string;
  // Stops of the route. Each lowest-level route needs its own stops.
  // An international route lists its country stops here instead of joining its parts.
  points?: Stop[];
  // Transfer options for each leg between these stops: legs[i] goes from points[i] to points[i + 1].
  legs?: TransferOption[][];
  // Lower-level route ids, in travel order.
  parts?: string[];
  // Transfer options for the legs between one part and the next, when a route joins parts.
  joins?: TransferOption[][];
  onward?: { route?: string; label: string; legs?: TransferOption[] };
}

export type RouteLevel = 'international' | 'national' | 'regional';

export interface RouteNode {
  id: string;
  title: string;
  description: string;
  level: RouteLevel;
  // Country name for national routes and their regional routes.
  country?: string;
  parent?: string;
  // Every stop on the route. A route without its own stops joins the stops of its parts.
  points: Stop[];
  // Transfer options for each leg: legs[i] is the leg from points[i] to points[i + 1].
  legs: TransferOption[][];
  children: RouteNode[];
  onward?: { route?: string; label: string; legs?: TransferOption[] };
}

// Sveltia stores ordered transfer options and waypoints as lists of named fields.
type RouteRecord = Omit<RouteSource, 'points' | 'legs' | 'joins'> & {
  points?: (Omit<Stop, 'via'> & { via?: { longitude: number; latitude: number }[] })[];
  legs?: { options: TransferOption[] }[];
  joins?: { options: TransferOption[] }[];
};

const routeRecords = import.meta.glob<RouteRecord>('../content/atlas/routes/*.json', {
  eager: true, import: 'default',
});
const routeSources: RouteSource[] = Object.values(routeRecords).map(record => ({
  ...record,
  points: record.points?.map(point => ({
    ...point, via: point.via?.map(({ longitude, latitude }) => [longitude, latitude]),
  })),
  legs: record.legs?.map(group => group.options),
  joins: record.joins?.map(group => group.options),
}));

const sourcesById = new Map(routeSources.map(source => [source.id, source]));
if (sourcesById.size !== routeSources.length) throw new Error('Duplicate route ID');

// Onward journeys can intentionally loop. Only the hierarchy of route parts must be acyclic.
const parentsById = new Map<string, string>();
for (const source of routeSources) {
  for (const id of source.parts ?? []) {
    if (!sourcesById.has(id)) throw new Error('Unknown route part: ' + id + ' in ' + source.id);
    if (parentsById.has(id)) throw new Error('Route part listed more than once: ' + id);
    parentsById.set(id, source.id);
  }
  if (source.onward?.route && !sourcesById.has(source.onward.route)) {
    throw new Error('Unknown onward route: ' + source.onward.route + ' from ' + source.id);
  }
}
for (const source of routeSources) {
  const chain = new Set<string>();
  let id: string | undefined = source.id;
  while (id !== undefined) {
    if (chain.has(id)) throw new Error('Cycle in the route hierarchy at ' + id);
    chain.add(id);
    id = parentsById.get(id);
  }
}

function buildRoute(source: RouteSource, depth: number, parent?: RouteNode, country?: string): RouteNode {
  const level: RouteLevel = depth === 0 ? 'international' : depth === 1 ? 'national' : 'regional';
  const route: RouteNode = {
    id: source.id,
    title: source.title,
    description: source.description,
    level,
    country: depth === 0 ? undefined : depth === 1 ? source.title : country,
    parent: parent?.id,
    points: [],
    legs: [],
    children: [],
    onward: source.onward,
  };
  route.children = (source.parts ?? []).map(id => buildRoute(sourcesById.get(id)!, depth + 1, route, route.country));
  const isCountryOverview = depth === 0 && route.children.length > 0;
  route.points = source.points ?? (isCountryOverview
    ? route.children.map(child => {
        const first = child.points[0];
        return { name: child.title, longitude: first.longitude, latitude: first.latitude, detail: 'Start in ' + first.name };
      })
    : route.children.flatMap(child => child.points));
  // A route with its own stops lists its own legs. A route that joins parts
  // keeps each part's legs and adds the legs between one part and the next.
  const countryConnections = !source.legs && isCountryOverview
    ? route.children.slice(0, -1).map((child, index) => {
        const next = route.children[index + 1];
        if (child.onward?.route !== next.id || !child.onward.legs?.length) {
          throw new Error('Missing connection from ' + child.id + ' to ' + next.id);
        }
        return child.onward.legs;
      })
    : undefined;
  route.legs = source.legs ?? countryConnections ?? route.children.flatMap((child, index) => {
    if (!index) return child.legs;
    const join = source.joins?.[index - 1];
    return join ? [join, ...child.legs] : child.legs;
  });
  if (!route.points.length) throw new Error('Route has no stops: ' + source.id);
  if (route.legs.length !== route.points.length - 1 || route.legs.some(leg => !leg.length)) {
    throw new Error('Transfer legs do not match the stops of route: ' + source.id);
  }
  return route;
}

export const routeTree: RouteNode[] = routeSources
  .filter(source => !parentsById.has(source.id))
  .map(source => buildRoute(source, 0));

function flattenRoutes(nodes: RouteNode[]): RouteNode[] {
  return nodes.flatMap(node => [node, ...flattenRoutes(node.children)]);
}

// Every route in display order, each parent before its lower-level routes.
export const routes: RouteNode[] = flattenRoutes(routeTree);

// Map point for an international route marker on the world view.
export const internationalPinPoint = (route: RouteNode) => route.id === 'southeast-asia'
  ? { longitude: 107, latitude: 10 }
  : {
      longitude: (Math.min(...route.points.map(point => point.longitude)) + Math.max(...route.points.map(point => point.longitude))) / 2,
      latitude: (Math.min(...route.points.map(point => point.latitude)) + Math.max(...route.points.map(point => point.latitude))) / 2,
    };

export const stopId = (routeId: string, index: number) => 'route-' + routeId + '-' + index;

// Stops of a route that share a place. Each entry maps a stop index to all stop
// indexes at that place, in travel order. Single stops have no entry.
export function stopPlaces(points: Stop[]) {
  const places = new Map<string, number[]>();
  points.forEach((point, index) => {
    const key = [point.name, point.longitude, point.latitude].join('|');
    const indices = places.get(key) ?? [];
    indices.push(index);
    places.set(key, indices);
  });
  const result = new Map<number, number[]>();
  for (const indices of places.values()) {
    if (indices.length > 1) for (const index of indices) result.set(index, indices);
  }
  return result;
}

// Equirectangular Natural Earth coastline, in hundredths of a degree.
export function project(longitude: number, latitude: number) {
  return { x: (180 + longitude) * 100, y: (90 - latitude) * 100 };
}

export function percentPosition(longitude: number, latitude: number) {
  const { x, y } = project(longitude, latitude);
  return { left: x / 360 + '%', top: y / 180 + '%' };
}

export function routePath(stops: Stop[]) {
  return stops.flatMap(stop => [
    ...(stop.via ?? []).map(([longitude, latitude]) => ({ longitude, latitude })),
    stop,
  ]).map(({ longitude, latitude }, index) => {
    const { x, y } = project(longitude, latitude);
    return (index ? 'L' : 'M') + x + ' ' + y;
  }).join(' ');
}

export const months = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

export const worldLabels = [
  { name: 'North America', longitude: -103, latitude: 50 },
  { name: 'South America', longitude: -58, latitude: -17 },
  { name: 'Europe', longitude: 18, latitude: 53 },
  { name: 'Asia', longitude: 92, latitude: 49 },
  { name: 'Africa', longitude: 15, latitude: 12 },
  { name: 'Australia', longitude: 137, latitude: -28 },
  { name: 'Pacific Ocean', longitude: -136, latitude: -13, style: 'sea' },
  { name: 'Atlantic Ocean', longitude: -32, latitude: 18, style: 'sea' },
  { name: 'Indian Ocean', longitude: 74, latitude: -24, style: 'sea' },
];

export const places = [
  { name: 'Luzon', longitude: 120.95, latitude: 15.5, style: 'island' },
  { name: 'Mindanao', longitude: 123.8, latitude: 7.75, style: 'island' },
  { name: 'Palawan', longitude: 118.6, latitude: 9.55, style: 'island angled' },
  { name: 'Samar', longitude: 125.4, latitude: 11.78, style: 'island' },
  { name: 'Sulu Sea', longitude: 121.35, latitude: 10, style: 'sea' },
  { name: 'Philippine Sea', longitude: 126.05, latitude: 14.36, style: 'sea minor' },
  { name: 'South China Sea', longitude: 118.9, latitude: 13.5, style: 'sea' },
  { name: 'Bohol Sea', longitude: 124.55, latitude: 8.57, style: 'sea minor' },
  { name: 'Mindoro', longitude: 120.92, latitude: 13.07, style: 'minor' },
  { name: 'Panay', longitude: 122.6, latitude: 11.32 },
  { name: '• Manila', longitude: 121, latitude: 14.58 },
  { name: 'Davao', longitude: 125.61, latitude: 7.1 },
  { name: 'Celebes Sea', longitude: 121.2, latitude: 5.1, style: 'sea' },
  { name: 'Borneo', longitude: 116.5, latitude: 5.9, style: 'island' },
];
