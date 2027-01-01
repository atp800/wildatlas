import type { WildlifeSite } from '../data/wildlifeSites';

let wildlifeRequest: Promise<WildlifeSite[]> | undefined;

export function loadWildlife() {
  wildlifeRequest ??= fetch(import.meta.env.BASE_URL + 'travel/wildlife.json')
    .then(async response => {
      if (!response.ok) throw new Error('Could not load wildlife locations');
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw new Error('Invalid wildlife data');
      return data as WildlifeSite[];
    }).catch(error => {
      wildlifeRequest = undefined;
      throw error;
    });
  return wildlifeRequest;
}
