import type { WildlifeSite } from '../data/wildlifeSites';
import { wildlifeEthics } from '../data/wildlifeEthics';

export type AnimalGroup = { name: string; sites: WildlifeSite[] };
export type SidebarAnimals = Map<string, AnimalGroup[]>;

const iconPaths = {
  arrow: 'M3 12h18m-7-7 7 7-7 7',
  chevron: 'M5 9l7 7 7-7',
  stop: 'M8 3h8l5 5v8l-5 5H8l-5-5V8Zm4 5v5m0 3h.01',
  warning: 'M12 3 2 21h20ZM12 9v5m0 3h.01',
  target: 'M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM12 2v6m0 8v6M2 12h6m8 0h6M12 12h.01',
} as const;

export function icon(name: keyof typeof iconPaths) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const attributes = {
    width: '20', height: '20', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
  };
  for (const [key, value] of Object.entries(attributes)) svg.setAttribute(key, value);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', iconPaths[name]);
  svg.append(path);
  return svg;
}

export function countLabel(count: number, singular: string) {
  return count === 1 ? '1 ' + singular : count + ' ' + singular + 's';
}

export function groupAnimalsByType(data: readonly WildlifeSite[]) {
  const types: SidebarAnimals = new Map();
  for (const site of data) {
    const type = site.type ?? '';
    let animals = types.get(type);
    if (!animals) {
      animals = [];
      types.set(type, animals);
    }
    let animal = animals.find(item => item.name === site.name);
    if (!animal) {
      animal = { name: site.name, sites: [] };
      animals.push(animal);
    }
    animal.sites.push(site);
  }
  for (const animals of types.values()) animals.sort((a, b) => a.name.localeCompare(b.name));
  return types;
}

export function createAnimalSection(animal: AnimalGroup, count: number) {
  const details = document.createElement('details');
  details.className = 'animal-locations';
  details.dataset.animal = animal.name;
  details.hidden = !count;
  const summary = document.createElement('summary');
  summary.className = 'travel-row animal';
  const name = document.createElement('span');
  name.className = 'travel-name';
  name.textContent = animal.name;
  const countText = document.createElement('small');
  countText.textContent = countLabel(count, 'location');
  summary.append(name, countText, icon('chevron'));
  details.append(summary);
  return details;
}

export function fillAnimalSection(
  details: HTMLDetailsElement, animal: AnimalGroup,
  matchedPoints: ReadonlySet<string>, selectedPoint: string,
) {
  const buttons: HTMLButtonElement[] = [];
  for (const site of animal.sites) {
    const button = document.createElement('button');
    button.className = 'animal-location';
    button.dataset.point = site.point;
    button.hidden = !matchedPoints.has(site.point);
    button.setAttribute('aria-pressed', String(site.point === selectedPoint));
    if (site.experience) button.dataset.experience = 'experience-' + site.experience.id;

    const place = document.createElement('span');
    place.append(site.location);
    if (site.ethics === 'unethical' || site.ethics === 'ethical-concerns') {
      const status = wildlifeEthics[site.ethics];
      button.setAttribute('aria-description', status.description);
      const ethics = document.createElement('span');
      ethics.className = 'wildlife-ethics-icon';
      ethics.dataset.ethics = site.ethics;
      ethics.title = status.description;
      ethics.append(icon(status.icon));
      place.append(ethics);
    }
    const country = document.createElement('small');
    country.className = 'animal-country';
    country.textContent = site.countrywide ? 'Countrywide' : site.country;
    place.append(country);

    const months = document.createElement('small');
    months.className = 'viewing-months';
    for (const [label, value] of [['Possible Months', site.possibleSeason], ['Best Months', site.bestSeason]] as const) {
      const line = document.createElement('span');
      line.append(label + ' ');
      const strong = document.createElement('strong');
      strong.textContent = value;
      line.append(strong);
      months.append(line);
    }

    button.append(place, months, icon('arrow'));
    buttons.push(button);
  }
  details.append(...buttons);
  return buttons;
}
