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

interface MapPoint {
  name: string;
  detail: string;
  longitude: number;
  latitude: number;
  experience: keyof typeof experiences;
  label: 'left' | 'right';
}

export const route = {
  title: 'The Philippines',
  eyebrow: '9 days · 5 stops',
  description: 'Suggested route from Coron to Donsol Bay',
  points: [
    { name: 'Coron', detail: 'Days 1–2', longitude: 120.20, latitude: 12, experience: 'coron', label: 'left' },
    { name: 'El Nido', detail: 'Days 3–4', longitude: 119.39, latitude: 11.18, experience: 'elNido', label: 'left' },
    { name: 'Cebu', detail: 'Day 5', longitude: 123.91, latitude: 10.32, experience: 'cebu', label: 'left' },
    { name: 'Southern Leyte', detail: 'Days 6–7', longitude: 125.02, latitude: 9.95, experience: 'leyte', label: 'right' },
    { name: 'Donsol', detail: 'Days 8–9', longitude: 123.59, latitude: 12.91, experience: 'donsol', label: 'right' },
  ] as MapPoint[],
};

export const months = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

// Months are suggested viewing windows, numbered from January (1) to December (12).
const sharkGuide = '/travel/where-to-go-to-swim-with-whale-sharks-ethically/';
interface WildlifeSite {
  location: string;
  longitude: number;
  latitude: number;
  months: number[];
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
      { location: 'Donsol', longitude: 123.6, latitude: 12.9, months: [2, 3, 4], experience: 'donsol', image: shark },
      { location: 'Southern Leyte', longitude: 125.02, latitude: 9.95, months: [11, 12, 1, 2, 3, 4, 5], experience: 'leyte', image: underwater },
      { location: 'La Paz, Mexico', longitude: -110.4, latitude: 24.2, months: [10, 11, 12, 1, 2, 3, 4], guide: sharkGuide, image: shark },
      { location: 'Mafia Island, Tanzania', longitude: 39.6, latitude: -7.9, months: [10, 11, 12, 1, 2], guide: sharkGuide, image: shark },
      { location: 'Ningaloo Reef, Australia', longitude: 113.8, latitude: -22.4, months: [3, 4, 5, 6, 7], guide: sharkGuide, image: shark },
    ],
  },
  {
    name: 'Reef fish', types: ['Marine', 'Fish'],
    sites: [
      // https://philippines.travel/activities/diving/index
      { location: 'Tubbataha Reefs', longitude: 119.86, latitude: 8.89, months: [3, 4, 5, 6], experience: 'tubbataha', image: reef },
    ],
  },
  {
    name: 'Humpback whales', types: ['Marine', 'Mammals'],
    sites: [
      { location: 'Maui, Hawaiʻi', longitude: -156.7, latitude: 20.8, months: [12, 1, 2, 3], guide: 'https://www.nps.gov/havo/learn/nature/marine-life.htm' },
    ],
  },
  {
    name: 'Atlantic puffins', types: ['Birds'],
    sites: [
      { location: 'Eastern Egg Rock, Maine', longitude: -69.38, latitude: 43.86, months: [5, 6, 7, 8], guide: 'https://www.audubon.org/project-puffin-center' },
    ],
  },
  {
    name: 'Brown bears', types: ['Mammals'],
    sites: [
      { location: 'Brooks River, Alaska', longitude: -155.78, latitude: 58.55, months: [7, 9], guide: 'https://www.nps.gov/katm/planyourvisit/hiking-in-brooks-camp.htm' },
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
