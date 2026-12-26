import type { ImageMetadata } from 'astro';
import coron from '../assets/travel/swim-ethically-with-whale-sharks/IMG_7242.jpeg';
import shark from '../assets/travel/swim-ethically-with-whale-sharks/31c7d144-4b17-4be4-ad7a-582b31cbfd0c_still (2).jpeg';
import underwater from '../assets/travel/swim-ethically-with-whale-sharks/3ba511f6-00a0-44c4-a6e6-8458d80bfdda_still (2).jpeg';
import reef from '../assets/travel/reef-safe-sunscreens/reef-safe-sunscreens.jpg';
import coast from '../assets/general/homepage-image.jpg';
import flight from '../assets/travel/airline-baggage-limits/IMG_5004.jpeg';

export const experiences = {
  donsol: {
    title: 'Swim with whale sharks',
    location: 'Donsol, Philippines',
    image: shark,
    description: 'Head into Donsol Bay with local spotters to look for whale sharks feeding on plankton. February to April is a good time to try. Choose an operator that lets the sharks approach naturally and leaves them room to swim away.',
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

interface Route {
  id: string;
  title: string;
  description: string;
  points: Stop[];
  onward?: { route: string; label: string };
}

export const routes: Route[] = [
  {
    id: 'thailand-north',
    title: 'Thailand (North)',
    description: 'Head north from Bangkok, loop through the mountains west of Chiang Mai, then continue to Chiang Rai.',
    points: [
      { name: 'Bangkok', longitude: 100.5, latitude: 13.75 },
      { name: 'Ayutthaya', longitude: 100.57, latitude: 14.36 },
      { name: 'Sukhothai', longitude: 99.7, latitude: 17.02 },
      { name: 'Chiang Mai', longitude: 98.99, latitude: 18.79 },
      { name: 'Pai', longitude: 98.44, latitude: 19.36 },
      { name: 'Mae Hong Son', longitude: 97.97, latitude: 19.3 },
      { name: 'Chiang Rai', longitude: 99.83, latitude: 19.91, detail: 'Loop back via Mae Sariang and Chiang Mai', via: [[97.93, 18.16], [98.99, 18.79]] },
    ],
    onward: { route: 'laos', label: 'Continue to Laos via Chiang Khong' },
  },
  {
    id: 'thailand-south',
    title: 'Thailand (South)',
    description: 'Island-hop south from Koh Tao, cross the mainland at Khao Sok and follow the Andaman coast to Koh Lipe.',
    points: [
      { name: 'Koh Tao', longitude: 99.84, latitude: 10.1, detail: 'Start with the ferry from Chumphon' },
      { name: 'Koh Phangan', longitude: 100.03, latitude: 9.73 },
      { name: 'Koh Samui', longitude: 100, latitude: 9.51 },
      { name: 'Khao Sok National Park', short: 'Khao Sok', longitude: 98.52, latitude: 8.91, detail: 'Via Don Sak and Surat Thani', via: [[99.74, 9.33], [99.33, 9.14]] },
      { name: 'Phuket', longitude: 98.39, latitude: 7.88 },
      { name: 'Koh Phi Phi', longitude: 98.77, latitude: 7.74 },
      { name: 'Krabi / Ao Nang / Railay', short: 'Krabi', longitude: 98.83, latitude: 8.03 },
      { name: 'Koh Lanta', longitude: 99.04, latitude: 7.59 },
      { name: 'Koh Lipe', longitude: 99.3, latitude: 6.49, detail: 'Direct island ferries are seasonal' },
    ],
  },
  {
    id: 'laos',
    title: 'Laos',
    description: 'Take the Mekong slow boat to Luang Prabang. Explore the Nam Ou valley before travelling south to the 4,000 Islands.',
    points: [
      { name: 'Huay Xai', longitude: 100.41, latitude: 20.28 },
      { name: 'Luang Prabang', longitude: 102.14, latitude: 19.89, detail: 'Slow boat via Pakbeng', via: [[101.09, 19.89]] },
      { name: 'Nong Khiaw', longitude: 102.61, latitude: 20.57 },
      { name: 'Muang Ngoi', longitude: 102.67, latitude: 20.71, detail: 'Up the Nam Ou from Nong Khiaw' },
      { name: 'Vang Vieng', longitude: 102.45, latitude: 18.92, detail: 'Return via Nong Khiaw and Luang Prabang', via: [[102.61, 20.57], [102.14, 19.89]] },
      { name: 'Vientiane', longitude: 102.61, latitude: 17.97 },
      { name: 'Thakhek', longitude: 104.81, latitude: 17.41 },
      { name: 'Pakse / Bolaven Plateau', short: 'Pakse', longitude: 105.8, latitude: 15.12, detail: 'Explore the plateau from Pakse' },
      { name: 'Si Phan Don (4000 Islands)', short: 'Si Phan Don', longitude: 105.92, latitude: 13.98 },
    ],
  },
  {
    id: 'vietnam',
    title: 'Vietnam',
    description: 'Start in Hanoi and head into the northern mountains. Follow the coast south, turning inland for Da Lat and finishing on Phu Quoc.',
    points: [
      { name: 'Hanoi', longitude: 105.85, latitude: 21.03 },
      { name: 'Sapa', longitude: 103.84, latitude: 22.34 },
      { name: 'Ha Giang', longitude: 104.98, latitude: 22.82 },
      { name: 'Cao Bang', longitude: 106.25, latitude: 22.67 },
      { name: 'Ha Long Bay / Cat Ba', short: 'Cat Ba', longitude: 107.05, latitude: 20.73 },
      { name: 'Ninh Binh / Tam Coc', short: 'Ninh Binh', longitude: 105.94, latitude: 20.22 },
      { name: 'Phong Nha', longitude: 106.31, latitude: 17.61 },
      { name: 'Hue', longitude: 107.59, latitude: 16.46 },
      { name: 'Da Nang', longitude: 108.2, latitude: 16.05 },
      { name: 'Hoi An', longitude: 108.33, latitude: 15.88 },
      { name: 'Nha Trang', longitude: 109.2, latitude: 12.24, via: [[109.22, 13.77]] },
      { name: 'Da Lat', longitude: 108.44, latitude: 11.94 },
      { name: 'Mui Ne', longitude: 108.29, latitude: 10.93 },
      { name: 'Ho Chi Minh City', longitude: 106.7, latitude: 10.78 },
      { name: 'Mekong Delta', longitude: 105.78, latitude: 10.04, detail: 'Explore the delta from Can Tho' },
      { name: 'Phu Quoc', longitude: 103.97, latitude: 10.22, detail: 'Via Ha Tien and the ferry to Phu Quoc', via: [[104.48, 10.38]] },
    ],
  },
  {
    id: 'bali',
    title: 'Bali',
    description: 'From Bali’s surf towns and rice terraces, head east through the Nusa and Gili islands to Lombok, Komodo and Flores.',
    points: [
      { name: 'Canggu', longitude: 115.14, latitude: -8.65 },
      { name: 'Uluwatu', longitude: 115.09, latitude: -8.83 },
      { name: 'Ubud', longitude: 115.26, latitude: -8.51 },
      { name: 'Sidemen', longitude: 115.45, latitude: -8.47 },
      { name: 'Nusa Lembongan', longitude: 115.45, latitude: -8.68, detail: 'Boat from Sanur', via: [[115.26, -8.67]] },
      { name: 'Nusa Penida', longitude: 115.55, latitude: -8.73 },
      { name: 'Gili Trawangan', longitude: 116.04, latitude: -8.35 },
      { name: 'Gili Meno', longitude: 116.057, latitude: -8.35 },
      { name: 'Gili Air', longitude: 116.082, latitude: -8.36 },
      { name: 'Mount Rinjani', longitude: 116.46, latitude: -8.41, detail: 'Via Bangsal in northern Lombok' },
      { name: 'Kuta Lombok', longitude: 116.28, latitude: -8.89 },
      { name: 'Komodo National Park', short: 'Komodo', longitude: 119.49, latitude: -8.58, detail: 'Boat trip from eastern Lombok past Sumbawa', via: [[116.65, -8.5], [117.45, -8.1], [118.8, -8.09]] },
      { name: 'Flores', longitude: 119.88, latitude: -8.49, detail: 'Arrive in Labuan Bajo' },
    ],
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
  },
];

export const months = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

// Months are suggested viewing windows, numbered from January (1) to December (12).
const sharkGuide = '/travel/where-to-go-to-swim-with-whale-sharks-ethically/';
interface WildlifeSite {
  location: string;
  longitude: number;
  latitude: number;
  possibleMonths: number[];
  bestMonths: number[];
  image?: ImageMetadata;
  experience?: keyof typeof experiences;
  guide?: string;
}
interface Animal {
  name: string;
  types: string[];
  sites: WildlifeSite[];
}

export const animals: Animal[] = [
  {
    name: 'Whale sharks', types: ['Marine', 'Fish'],
    sites: [
      // The local tourism office lists November to early June. Use the Wild Atlas guide's peak window.
      // https://www.donsol.gov.ph/whale-sharks.html
      {
        location: 'Donsol', longitude: 123.6, latitude: 12.9,
        possibleMonths: [11, 12, 1, 2, 3, 4, 5, 6], bestMonths: [2, 3, 4],
        experience: 'donsol', image: shark,
      },
      {
        location: 'Southern Leyte', longitude: 125.02, latitude: 9.95,
        possibleMonths: [11, 12, 1, 2, 3, 4, 5], bestMonths: [11, 12, 1, 2, 3, 4, 5],
        experience: 'leyte', image: underwater,
      },
      {
        location: 'La Paz, Mexico', longitude: -110.4, latitude: 24.2,
        possibleMonths: [10, 11, 12, 1, 2, 3, 4], bestMonths: [10, 11, 12, 1, 2, 3, 4],
        guide: sharkGuide, image: shark,
      },
      {
        location: 'Mafia Island, Tanzania', longitude: 39.6, latitude: -7.9,
        possibleMonths: months.map((_, index) => index + 1), bestMonths: [10, 11, 12, 1, 2],
        guide: sharkGuide, image: shark,
      },
      // https://exploreparks.dbca.wa.gov.au/park/ningaloo
      {
        location: 'Ningaloo Reef, Australia', longitude: 113.8, latitude: -22.4,
        possibleMonths: [3, 4, 5, 6, 7, 8], bestMonths: [3, 4, 5, 6, 7],
        guide: sharkGuide, image: shark,
      },
    ],
  },
  {
    name: 'Reef fish', types: ['Marine', 'Fish'],
    sites: [
      // https://philippines.travel/activities/diving/index
      {
        location: 'Tubbataha Reefs', longitude: 119.86, latitude: 8.89,
        possibleMonths: [3, 4, 5, 6], bestMonths: [3, 4, 5],
        experience: 'tubbataha', image: reef,
      },
    ],
  },
  {
    name: 'Humpback whales', types: ['Marine', 'Mammals'],
    sites: [
      {
        location: 'Maui, Hawaiʻi', longitude: -156.7, latitude: 20.8,
        possibleMonths: [11, 12, 1, 2, 3, 4], bestMonths: [1, 2, 3],
        guide: 'https://hawaiihumpbackwhale.noaa.gov/about/about.html',
      },
    ],
  },
  {
    name: 'Atlantic puffins', types: ['Birds'],
    sites: [
      // https://visitmaine.com/articles/puffin-watching/
      {
        location: 'Eastern Egg Rock, Maine', longitude: -69.38, latitude: 43.86,
        possibleMonths: [5, 6, 7, 8], bestMonths: [6, 7],
        guide: 'https://www.audubon.org/project-puffin-center',
      },
    ],
  },
  {
    name: 'Brown bears', types: ['Mammals'],
    sites: [
      {
        location: 'Brooks River, Alaska', longitude: -155.78, latitude: 58.55,
        possibleMonths: [6, 7, 8, 9, 10], bestMonths: [7, 9],
        guide: 'https://www.nps.gov/katm/planyourvisit/upload/Bear-Viewing-at-Brooks-Camp.pdf',
      },
    ],
  },
];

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
