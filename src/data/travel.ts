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
    description: 'Head into Donsol Bay with local spotters to look for whale sharks feeding on plankton. February to April is a good time to try. Choose a guide who keeps swimmers at a distance and stay aboard if other groups are already crowding the shark.',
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
    description: 'Explore the reefs of Southern Leyte with a local guide. Between November and May, whale sharks sometimes feed in the waters near Pintuyan. Look for a small group that follows the spotters and avoids feeding the sharks.',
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

// Thailand to Laos: shared by the Southeast Asia route and the Thailand onward link.
const thailandToLaos: TransferOption[] = [
  { mode: 'boat', label: 'Slow boat', note: 'from Chiang Khong' },
  { mode: 'bus', label: 'Night bus', note: 'direct' },
  { mode: 'plane', label: 'Flight', note: 'direct' },
];

// Koh Lipe to Bangkok: shared by the Thailand route and the South Thailand onward link.
const kohLipeToBangkok: TransferOption[] = [
  { mode: 'boat', label: 'Speedboat + minivan + flight', note: 'via Pak Bara and Hat Yai' },
];

// Flores back to Bali: shared by the Indonesia and Bali routes.
const floresToBali: TransferOption[] = [
  { mode: 'plane', label: 'Flight', note: 'direct' },
  { mode: 'plane', label: 'Flight + private transfer', note: 'via Denpasar' },
];

// Laos to Cambodia: shared by the Southeast Asia route and the Laos onward link.
const laosToCambodia: TransferOption[] = [
  { mode: 'bus', label: 'Night bus', note: 'via Stung Treng and Kampong Thom' },
  { mode: 'plane', label: 'Flight', note: 'from Pakse' },
];

// Cambodia to Vietnam: shared by the Southeast Asia route and the Cambodia onward link.
const cambodiaToVietnam: TransferOption[] = [
  { mode: 'bus', label: 'Night bus', note: 'via Bavet' },
  { mode: 'bus', label: 'Coach', note: 'via Bavet' },
  { mode: 'plane', label: 'Flight', note: 'direct' },
];

// Singapore to Thailand: shared by the Southeast Asia route and the Singapore onward link.
const singaporeToThailand: TransferOption[] = [
  { mode: 'plane', label: 'Flight', note: 'direct' },
  { mode: 'bus', label: 'Coach', note: 'via Kuala Lumpur' },
];

const routeSources: RouteSource[] = [
  {
    id: 'southeast-asia',
    title: 'Southeast Asia',
    description: 'Follow the Banana Pancake Trail between Singapore, Thailand, Laos, Cambodia, Vietnam, the Philippines and Indonesia. Start in Singapore, travel north through Thailand, take the Mekong slow boat into Laos, travel south through Cambodia, travel the length of Vietnam, then island-hop in the Philippines and Indonesia.',
    parts: ['singapore', 'thailand', 'laos', 'cambodia', 'vietnam', 'philippines', 'indonesia'],
    // One stop for each country on the Banana Pancake Trail.
    points: [
      { name: 'Singapore', detail: 'Start in Singapore', longitude: 103.85, latitude: 1.35 },
      { name: 'Thailand', longitude: 100.5, latitude: 13.75 },
      { name: 'Laos', longitude: 100.41, latitude: 20.28 },
      { name: 'Cambodia', detail: 'Start in Siem Reap', longitude: 103.86, latitude: 13.36 },
      { name: 'Vietnam', detail: 'Start in Ho Chi Minh City', longitude: 105.85, latitude: 21.03 },
      { name: 'The Philippines', short: 'Philippines', detail: 'Start in Coron', longitude: 120.2, latitude: 12 },
      { name: 'Indonesia', detail: 'Start in Bali', longitude: 115.14, latitude: -8.65 },
    ],
    legs: [
      singaporeToThailand,
      thailandToLaos,
      laosToCambodia,
      cambodiaToVietnam,
      [{ mode: 'plane', label: 'Flight' }],
      [{ mode: 'plane', label: 'Flight' }],
    ],
    onward: {
      route: 'thailand',
      label: 'Return to Thailand',
      legs: [
        { mode: 'plane', label: 'Flight', note: 'direct' },
        { mode: 'plane', label: 'Flight', note: 'via Kuala Lumpur' },
      ],
    },
  },
  {
    id: 'singapore',
    title: 'Singapore',
    description: 'Start the Banana Pancake Trail in Singapore, then fly or travel overland into Thailand.',
    points: [
      { name: 'Singapore', detail: 'Start in Singapore', longitude: 103.85, latitude: 1.35 },
    ],
    onward: { route: 'thailand', label: 'Continue to Thailand', legs: singaporeToThailand },
  },
  {
    id: 'thailand',
    title: 'Thailand',
    description: 'Island-hop south from Bangkok to Koh Lipe, return to Bangkok, then head north through Ayutthaya, Sukhothai and the mountains to Chiang Rai.',
    parts: ['thailand-south', 'thailand-north'],
    // Koh Lipe is the last stop in the south and Bangkok is the first in the north.
    joins: [kohLipeToBangkok],
    onward: { route: 'laos', label: 'Continue to Laos', legs: thailandToLaos },
  },
  {
    id: 'thailand-south',
    title: 'South Thailand',
    description: 'Take a night bus and ferry, or a night train and ferry, from Bangkok to Koh Tao. Island-hop south through Koh Samui, cross the mainland at Khao Sok and follow the Andaman coast to Koh Lipe.',
    points: [
      { name: 'Bangkok', detail: 'Start in Bangkok', longitude: 100.5, latitude: 13.75 },
      { name: 'Koh Tao', longitude: 99.84, latitude: 10.1 },
      { name: 'Koh Phangan', longitude: 100.03, latitude: 9.73 },
      { name: 'Koh Samui', longitude: 100, latitude: 9.51 },
      { name: 'Khao Sok National Park', short: 'Khao Sok', longitude: 98.52, latitude: 8.91, via: [[99.74, 9.33], [99.33, 9.14]] },
      { name: 'Phuket', longitude: 98.39, latitude: 7.88 },
      { name: 'Koh Phi Phi', longitude: 98.77, latitude: 7.74 },
      { name: 'Krabi / Ao Nang / Railay', short: 'Krabi', longitude: 98.83, latitude: 8.03 },
      { name: 'Koh Lanta', longitude: 99.04, latitude: 7.59 },
      { name: 'Koh Lipe', longitude: 99.3, latitude: 6.49, detail: 'Direct island ferries are seasonal' },
    ],
    legs: [
      [
        { mode: 'bus', label: 'Night bus + ferry', note: 'via Chumphon or Surat Thani' },
        { mode: 'train', label: 'Night train + ferry', note: 'via Chumphon or Surat Thani' },
        { mode: 'plane', label: 'Flight', note: 'direct' },
      ],
      [{ mode: 'boat', label: 'Ferry' }],
      [{ mode: 'boat', label: 'Ferry' }],
      [{ mode: 'boat', label: 'Ferry + local bus + minivan', note: 'via Don Sak and Surat Thani' }],
      [{ mode: 'van', label: 'Minivan' }, { mode: 'bus', label: 'Coach' }],
      [{ mode: 'boat', label: 'Ferry' }],
      [{ mode: 'boat', label: 'Ferry' }],
      [{ mode: 'van', label: 'Minivan' }, { mode: 'boat', label: 'Ferry' }],
      [{ mode: 'boat', label: 'Speedboat' }],
    ],
    onward: { route: 'thailand-north', label: 'Continue to North Thailand', legs: kohLipeToBangkok },
  },
  {
    id: 'thailand-north',
    title: 'North Thailand',
    description: 'Head north from Bangkok through Ayutthaya and Sukhothai to Chiang Mai. Loop through Pai, Mae Hong Son and Mae Sariang, return to Chiang Mai and continue to Chiang Rai.',
    points: [
      { name: 'Bangkok', longitude: 100.5, latitude: 13.75 },
      { name: 'Ayutthaya', longitude: 100.57, latitude: 14.36 },
      { name: 'Sukhothai', longitude: 99.7, latitude: 17.02 },
      { name: 'Chiang Mai', longitude: 98.99, latitude: 18.79 },
      { name: 'Pai', longitude: 98.44, latitude: 19.36 },
      { name: 'Mae Hong Son', longitude: 97.97, latitude: 19.3 },
      { name: 'Mae Sariang', longitude: 97.93, latitude: 18.16 },
      { name: 'Chiang Mai', longitude: 98.99, latitude: 18.79 },
      { name: 'Chiang Rai', longitude: 99.83, latitude: 19.91 },
    ],
    legs: [
      [{ mode: 'train', label: 'Train' }],
      [{ mode: 'train', label: 'Train + local bus', note: 'via Phitsanulok' }],
      [{ mode: 'bus', label: 'Coach' }],
      [{ mode: 'scooter', label: 'One-way moped hire' }, { mode: 'van', label: 'Minivan' }],
      [{ mode: 'van', label: 'Minivan' }],
      [{ mode: 'bus', label: 'Local bus' }, { mode: 'van', label: 'Minivan' }],
      [{ mode: 'bus', label: 'Local bus' }],
      [{ mode: 'bus', label: 'Coach' }],
    ],
    onward: { route: 'laos', label: 'Continue to Laos', legs: thailandToLaos },
  },
  {
    id: 'laos',
    title: 'Laos',
    description: 'Take the Mekong slow boat to Luang Prabang. Explore the Nam Ou valley before travelling south to the 4,000 Islands.',
    points: [
      { name: 'Huay Xai', longitude: 100.41, latitude: 20.28 },
      { name: 'Luang Prabang', longitude: 102.14, latitude: 19.89, via: [[101.09, 19.89]] },
      { name: 'Nong Khiaw', longitude: 102.61, latitude: 20.57 },
      { name: 'Muang Ngoi', longitude: 102.67, latitude: 20.71, detail: 'Up the Nam Ou from Nong Khiaw' },
      { name: 'Vang Vieng', longitude: 102.45, latitude: 18.92, via: [[102.61, 20.57], [102.14, 19.89]] },
      { name: 'Vientiane', longitude: 102.61, latitude: 17.97 },
      { name: 'Thakhek', longitude: 104.81, latitude: 17.41 },
      { name: 'Pakse / Bolaven Plateau', short: 'Pakse', longitude: 105.8, latitude: 15.12, detail: 'Explore the plateau from Pakse' },
      { name: 'Si Phan Don (4000 Islands)', short: 'Si Phan Don', longitude: 105.92, latitude: 13.98 },
    ],
    legs: [
      [{ mode: 'boat', label: 'Slow boat', note: 'via Pakbeng' }, { mode: 'boat', label: 'Speedboat', note: 'direct' }, { mode: 'bus', label: 'Local bus', note: 'direct' }],
      [{ mode: 'bus', label: 'Local bus' }, { mode: 'van', label: 'Group transfer' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'boat', label: 'Local boat' }, { mode: 'boat', label: 'Private boat' }],
      [{ mode: 'boat', label: 'Boat + local bus', note: 'via Nong Khiaw and Luang Prabang' }, { mode: 'van', label: 'Minivan', note: 'via Nong Khiaw and Luang Prabang' }, { mode: 'car', label: 'Private transfer', note: 'via Nong Khiaw and Luang Prabang' }],
      [{ mode: 'bus', label: 'Local bus' }, { mode: 'train', label: 'Train' }, { mode: 'van', label: 'Minivan' }],
      [{ mode: 'bus', label: 'Night bus' }, { mode: 'van', label: 'Minivan' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'bus', label: 'Local bus' }, { mode: 'bus', label: 'Night bus' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'bus', label: 'Local bus' }, { mode: 'van', label: 'Minivan' }, { mode: 'car', label: 'Private transfer' }],
    ],
    onward: { route: 'cambodia', label: 'Continue to Cambodia', legs: laosToCambodia },
  },
  {
    id: 'cambodia',
    title: 'Cambodia',
    description: 'Explore Angkor in Siem Reap, then travel to Battambang, Phnom Penh, the beaches of Sihanoukville, Koh Rong and Koh Rong Sanloem, and the riverside town of Kampot before returning to Phnom Penh.',
    points: [
      { name: 'Siem Reap', longitude: 103.86, latitude: 13.36 },
      { name: 'Battambang', longitude: 103.2, latitude: 13.1 },
      { name: 'Phnom Penh', longitude: 104.93, latitude: 11.56 },
      { name: 'Sihanoukville', longitude: 103.53, latitude: 10.63 },
      { name: 'Koh Rong', longitude: 103.25, latitude: 10.68 },
      { name: 'Koh Rong Sanloem', longitude: 103.24, latitude: 10.59 },
      { name: 'Kampot', longitude: 104.18, latitude: 10.61 },
      { name: 'Phnom Penh', longitude: 104.93, latitude: 11.56 },
    ],
    legs: [
      [{ mode: 'bus', label: 'Local bus' }, { mode: 'van', label: 'Minivan' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'bus', label: 'Night bus' }, { mode: 'bus', label: 'Coach' }, { mode: 'train', label: 'Train' }],
      [{ mode: 'bus', label: 'Night bus' }, { mode: 'bus', label: 'Coach' }, { mode: 'train', label: 'Train' }],
      [{ mode: 'boat', label: 'Local ferry' }, { mode: 'boat', label: 'Speedboat' }],
      [{ mode: 'boat', label: 'Local boat' }, { mode: 'boat', label: 'Speedboat' }],
      [{ mode: 'boat', label: 'Local ferry + local bus', note: 'via Sihanoukville' }, { mode: 'boat', label: 'Speedboat + minivan', note: 'via Sihanoukville' }, { mode: 'car', label: 'Private transfer', note: 'via Sihanoukville' }],
      [{ mode: 'bus', label: 'Local bus' }, { mode: 'bus', label: 'Coach' }, { mode: 'van', label: 'Minivan' }],
    ],
    onward: { route: 'vietnam', label: 'Continue to Vietnam', legs: cambodiaToVietnam },
  },
  {
    id: 'vietnam',
    title: 'Vietnam',
    description: 'Start in Ho Chi Minh City and explore the Mekong Delta and Phu Quoc. Head up the coast from Mui Ne to Hoi An and Da Nang, continue north through Hue, Phong Nha and Ninh Binh, then finish in Hanoi and the northern mountains of Ha Giang, Cao Bang and Sapa.',
    points: [
      { name: 'Ho Chi Minh City', longitude: 106.7, latitude: 10.78 },
      { name: 'Mekong Delta', longitude: 105.78, latitude: 10.04, detail: 'Explore the delta from Can Tho' },
      { name: 'Phu Quoc', longitude: 103.97, latitude: 10.22, via: [[104.48, 10.38]] },
      { name: 'Ho Chi Minh City', longitude: 106.7, latitude: 10.78 },
      { name: 'Mui Ne', longitude: 108.29, latitude: 10.93 },
      { name: 'Da Lat', longitude: 108.44, latitude: 11.94 },
      { name: 'Nha Trang', longitude: 109.2, latitude: 12.24 },
      { name: 'Hoi An', longitude: 108.33, latitude: 15.88, via: [[109.22, 13.77]] },
      { name: 'Da Nang', longitude: 108.2, latitude: 16.05 },
      { name: 'Hue', longitude: 107.59, latitude: 16.46 },
      { name: 'Phong Nha', longitude: 106.31, latitude: 17.61 },
      { name: 'Ninh Binh / Tam Coc', short: 'Ninh Binh', longitude: 105.94, latitude: 20.22 },
      { name: 'Ha Long Bay / Cat Ba', short: 'Cat Ba', longitude: 107.05, latitude: 20.73 },
      { name: 'Hanoi', longitude: 105.85, latitude: 21.03 },
      { name: 'Ha Giang', longitude: 104.98, latitude: 22.82 },
      { name: 'Cao Bang', longitude: 106.25, latitude: 22.67 },
      { name: 'Sapa', longitude: 103.84, latitude: 22.34 },
    ],
    legs: [
      [{ mode: 'bus', label: 'Local bus' }, { mode: 'van', label: 'Group transfer' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'bus', label: 'Coach + ferry', note: 'via Ha Tien' }, { mode: 'van', label: 'Group transfer', note: 'via Ha Tien' }, { mode: 'car', label: 'Private transfer', note: 'via Ha Tien' }],
      [{ mode: 'boat', label: 'Ferry + coach', note: 'via Ha Tien' }, { mode: 'plane', label: 'Flight', note: 'direct' }],
      [{ mode: 'bus', label: 'Local bus' }, { mode: 'van', label: 'Minivan' }],
      [{ mode: 'bus', label: 'Local bus' }, { mode: 'van', label: 'Group transfer' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'bus', label: 'Local bus' }, { mode: 'van', label: 'Group transfer' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'bus', label: 'Night bus' }, { mode: 'train', label: 'Train' }, { mode: 'plane', label: 'Flight' }],
      [{ mode: 'scooter', label: 'One-way moped hire', note: 'via Hai Van Pass' }, { mode: 'bus', label: 'Local bus' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'train', label: 'Train' }, { mode: 'bus', label: 'Local bus' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'bus', label: 'Local bus' }, { mode: 'train', label: 'Train + local bus' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'bus', label: 'Night bus' }, { mode: 'train', label: 'Train + local bus' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'bus', label: 'Local bus + ferry' }, { mode: 'van', label: 'Minivan' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'bus', label: 'Local bus + ferry' }, { mode: 'van', label: 'Minivan + ferry' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'bus', label: 'Night bus' }, { mode: 'van', label: 'Minivan' }, { mode: 'bus', label: 'Local bus' }],
      [{ mode: 'bus', label: 'Local bus' }, { mode: 'van', label: 'Group transfer' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'bus', label: 'Night bus', note: 'via Hanoi' }, { mode: 'train', label: 'Night bus + night train', note: 'via Hanoi' }, { mode: 'van', label: 'Minivan', note: 'via Hanoi' }],
    ],
    onward: {
      route: 'philippines',
      label: 'Continue to The Philippines',
      legs: [
        { mode: 'bus', label: 'Night bus + flight', note: 'via Hanoi' },
        { mode: 'train', label: 'Night train + flight', note: 'via Hanoi' },
        { mode: 'van', label: 'Minivan + flight', note: 'via Hanoi' },
      ],
    },
  },
  {
    id: 'philippines',
    title: 'The Philippines',
    description: 'Nine days from Coron to Donsol Bay.',
    points: [
      { name: 'Coron', detail: 'Days 1–2', longitude: 120.20, latitude: 12, experience: 'coron' },
      { name: 'El Nido', detail: 'Days 3–4', longitude: 119.39, latitude: 11.18, experience: 'elNido' },
      { name: 'Cebu', detail: 'Day 5', longitude: 123.91, latitude: 10.32, experience: 'cebu' },
      { name: 'Southern Leyte', detail: 'Days 6–7', longitude: 125.02, latitude: 9.95, experience: 'leyte' },
      { name: 'Donsol', detail: 'Days 8–9', longitude: 123.59, latitude: 12.91, experience: 'donsol' },
    ],
    legs: [
      [{ mode: 'boat', label: 'Ferry' }, { mode: 'boat', label: 'Speedboat' }, { mode: 'boat', label: 'Group boat tour' }],
      [{ mode: 'bus', label: 'Coach + flight' }, { mode: 'plane', label: 'Flight' }],
      [{ mode: 'boat', label: 'Ferry' }, { mode: 'plane', label: 'Flight + van' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'bus', label: 'Coach + van' }, { mode: 'plane', label: 'Flight' }, { mode: 'car', label: 'Private transfer' }],
    ],
    onward: {
      route: 'indonesia',
      label: 'Continue to Indonesia',
      legs: [{ mode: 'plane', label: 'Flight', note: 'via Manila' }],
    },
  },
  {
    id: 'indonesia',
    title: 'Indonesia',
    description: 'Island-hop east from Bali through Lombok, Komodo and Flores.',
    parts: ['bali'],
    onward: { label: 'Return to Bali', legs: floresToBali },
  },
  {
    id: 'bali',
    title: 'Bali and surrounding islands',
    description: 'From Bali’s surf towns and rice terraces, head east through the Nusa and Gili islands to Lombok, Komodo and Flores.',
    points: [
      { name: 'Canggu', longitude: 115.14, latitude: -8.65 },
      { name: 'Uluwatu', longitude: 115.09, latitude: -8.83 },
      { name: 'Ubud', longitude: 115.26, latitude: -8.51 },
      { name: 'Sidemen', longitude: 115.45, latitude: -8.47 },
      { name: 'Nusa Lembongan', longitude: 115.45, latitude: -8.68, via: [[115.26, -8.67]] },
      { name: 'Nusa Penida', longitude: 115.55, latitude: -8.73 },
      { name: 'Gili Trawangan', longitude: 116.04, latitude: -8.35 },
      { name: 'Gili Meno', longitude: 116.057, latitude: -8.35 },
      { name: 'Gili Air', longitude: 116.082, latitude: -8.36 },
      { name: 'Mount Rinjani', longitude: 116.46, latitude: -8.41 },
      { name: 'Kuta Lombok', longitude: 116.28, latitude: -8.89 },
      { name: 'Komodo National Park', short: 'Komodo', longitude: 119.49, latitude: -8.58, via: [[116.65, -8.5], [117.45, -8.1], [118.8, -8.09]] },
      { name: 'Flores', longitude: 119.88, latitude: -8.49, detail: 'Arrive in Labuan Bajo' },
    ],
    legs: [
      [{ mode: 'scooter', label: 'Scooter taxi' }, { mode: 'bus', label: 'Local bus' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'van', label: 'Group transfer' }, { mode: 'bus', label: 'Local bus' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'scooter', label: 'Scooter taxi' }, { mode: 'bus', label: 'Local bus' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'bus', label: 'Local bus + fast boat', note: 'via Sanur' }, { mode: 'van', label: 'Group transfer', note: 'via Sanur' }, { mode: 'car', label: 'Private transfer', note: 'via Sanur' }],
      [{ mode: 'boat', label: 'Local boat' }, { mode: 'boat', label: 'Speedboat' }],
      [{ mode: 'boat', label: 'Fast boat' }, { mode: 'van', label: 'Group transfer' }],
      [{ mode: 'boat', label: 'Local boat' }, { mode: 'boat', label: 'Private boat' }],
      [{ mode: 'boat', label: 'Local boat' }, { mode: 'boat', label: 'Private boat' }],
      [{ mode: 'boat', label: 'Local boat + van', note: 'via Bangsal' }, { mode: 'van', label: 'Group transfer', note: 'via Bangsal' }, { mode: 'car', label: 'Private transfer', note: 'via Bangsal' }],
      [{ mode: 'van', label: 'Group transfer' }, { mode: 'bus', label: 'Local bus' }, { mode: 'car', label: 'Private transfer' }],
      [{ mode: 'boat', label: 'Group boat tour', note: 'via Sumbawa' }, { mode: 'plane', label: 'Flight', note: 'direct' }, { mode: 'boat', label: 'Private boat', note: 'via Sumbawa' }],
      [{ mode: 'boat', label: 'Local boat' }, { mode: 'boat', label: 'Speedboat' }],
    ],
    onward: { label: 'Return to Bali', legs: floresToBali },
  },
];

const sourcesById = new Map(routeSources.map(source => [source.id, source]));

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
  route.children = (source.parts ?? []).map(id => {
    const child = sourcesById.get(id);
    if (!child) throw new Error('Unknown route part: ' + id);
    return buildRoute(child, depth + 1, route, route.country);
  });
  route.points = source.points ?? route.children.flatMap(child => child.points);
  // A route with its own stops lists its own legs. A route that joins parts
  // keeps each part's legs and adds the legs between one part and the next.
  route.legs = source.legs ?? route.children.flatMap((child, index) => {
    if (!index) return child.legs;
    const join = source.joins?.[index - 1];
    return join ? [join, ...child.legs] : child.legs;
  });
  if (route.legs.length !== Math.max(0, route.points.length - 1) || route.legs.some(leg => !leg.length)) {
    throw new Error('Transfer legs do not match the stops of route: ' + source.id);
  }
  return route;
}

const listedParts = new Set(routeSources.flatMap(source => source.parts ?? []));
export const routeTree: RouteNode[] = routeSources
  .filter(source => !listedParts.has(source.id))
  .map(source => buildRoute(source, 0));

function flattenRoutes(nodes: RouteNode[]): RouteNode[] {
  return nodes.flatMap(node => [node, ...flattenRoutes(node.children)]);
}

// Every route in display order, each parent before its lower-level routes.
export const routes: RouteNode[] = flattenRoutes(routeTree);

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
