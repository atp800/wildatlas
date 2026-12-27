import animals from './wildlife.json';
import { experiences, months } from './travel';

export { animals };

function formatMonths(values: number[]) {
  if (!values.length) return 'Unspecified';
  if (values.length === 12) return 'Year-round';
  const ranges: number[][] = [];
  for (const month of values) {
    const range = ranges.at(-1);
    if (range && month === range.at(-1)! % 12 + 1) range.push(month);
    else ranges.push([month]);
  }
  const label = (month: number) => months[month - 1].slice(0, 3);
  return ranges.map(range => range.length === 1
    ? label(range[0])
    : label(range[0]) + '–' + label(range.at(-1)!)
  ).join(', ');
}

const likelihoodRatings = ['Very Unlikely', 'Unlikely', 'Reasonable', 'Likely', 'Very Likely'];
const ethicsStatuses = {
  unethical: {
    label: 'Unethical',
    description: 'This location is known for unethical wildlife viewing practices.',
    icon: 'stop',
  },
  'ethical-concerns': {
    label: 'Ethical concerns',
    description: 'Wildlife viewing here can raise ethical concerns. Practices may vary by operator or encounter.',
    icon: 'warning',
  },
} as const;

const experienceTitles = new Map(Object.entries(experiences).map(([id, item]) => [id, item.title]));
let pointIndex = 0;
export const wildlifeSites = animals.flatMap(animal => animal.sites.map(site => {
  const experienceId = 'experience' in site ? site.experience : undefined;
  const title = experienceId ? experienceTitles.get(experienceId) : undefined;
  if (experienceId && !title) throw new Error('Unknown wildlife experience: ' + experienceId);
  if (site.likelihood != null && !likelihoodRatings.includes(site.likelihood)) {
    throw new Error('Unknown wildlife likelihood rating for ' + site.location + ': ' + site.likelihood);
  }
  const ethics = 'ethics' in site ? site.ethics : undefined;
  if (ethics !== undefined && ethics !== 'unethical' && ethics !== 'ethical-concerns') {
    throw new Error('Unknown wildlife ethics status for ' + site.location + ': ' + ethics);
  }
  return {
    ...site,
    name: animal.name,
    group: animal.group,
    habitat: animal.habitat,
    type: animal.type,
    subtype: animal.subtype,
    image: animal.image,
    point: 'wildlife' + pointIndex++,
    possibleSeason: formatMonths(site.possibleMonths),
    bestSeason: formatMonths(site.bestMonths),
    experience: experienceId && title ? { id: experienceId, title } : undefined,
    ethics,
    ethicsNote: 'ethicsNote' in site ? site.ethicsNote : undefined,
    ethicsStatus: ethics ? ethicsStatuses[ethics] : undefined,
  };
}));

export type WildlifeImages = { pin: string; card: string; details: string };
export type WildlifeSite = Omit<(typeof wildlifeSites)[number], 'image' | 'ethicsStatus'> & {
  images?: WildlifeImages;
  ethicsLabel?: string;
};
