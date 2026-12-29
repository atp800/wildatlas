import type { APIRoute } from 'astro';
import { routes } from '../../data/travel';
import { stopProfiles } from '../../data/routeStopsInfo';
import { wildlifeSites } from '../../data/wildlifeSites';

const radiusKm = 60;
const radians = (degrees: number) => degrees * Math.PI / 180;

function distanceKm(a: { latitude: number; longitude: number }, b: typeof a) {
  const latitude = radians(b.latitude - a.latitude);
  const longitude = radians(b.longitude - a.longitude);
  const halfChord = Math.sin(latitude / 2) ** 2
    + Math.cos(radians(a.latitude)) * Math.cos(radians(b.latitude)) * Math.sin(longitude / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, halfChord)));
}

export const GET: APIRoute = () => {
  const profiles = new Map();
  for (const route of routes) {
    if (route.level === 'international') continue;
    for (const point of route.points) {
      if (profiles.has(point.name)) continue;
      const profile = stopProfiles.get(point.name);
      if (!profile) throw new Error('Missing stop profile for ' + point.name);

      const country = route.country === 'The Philippines' ? 'Philippines' : route.country;
      const nearby = wildlifeSites
        .filter(site => site.country === country && !site.countrywide)
        .map(site => ({ site, km: distanceKm(point, site) }))
        .filter(({ km }) => km <= radiusKm)
        .sort((a, b) => a.km - b.km)
        .map(({ site, km }) => ({
          animal: site.name,
          location: site.location,
          bestSeason: site.bestSeason,
          ethics: site.ethicsStatus?.label,
          km: Math.round(km),
        }));
      profiles.set(point.name, { ...profile, nearby });
    }
  }
  return new Response(JSON.stringify({ radiusKm, stops: Object.fromEntries(profiles) }), {
    headers: { 'Content-Type': 'application/json' },
  });
};
