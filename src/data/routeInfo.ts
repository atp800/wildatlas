import type { experiences } from './travel';

export type Expense = readonly [1 | 2 | 3 | 4, 1 | 2 | 3 | 4];
type Phrases = readonly [string, string, string, string, string, string];

interface Safety {
  general: string;
  women: string;
  lgbtq: string;
}

interface DestinationInfo {
  timezone: string;
  languages: string;
  currency: string;
  expense: Expense;
  safety: Safety;
  phraseLanguage: string;
  phrases: Phrases;
  transport: string;
  rides: string;
  water: string;
  notes: string;
  advice: string;
  guide?: { title: string; href: string };
  photo?: { experience: keyof typeof experiences; alt: string; caption: string };
}

const treatedWater = 'Avoid drinking untreated tap water. Use a trusted drinking-water refill station or a sealed bottle. Ask your accommodation about its water supply.';
const thai = ['Chai', 'Mai chai', 'Karuna', 'Khop khun', 'Kho du kon, khop khun', 'Kho … dai mai?'] as const;
const indonesian = ['Ya', 'Tidak', 'Tolong', 'Terima kasih', 'Lihat-lihat saja, terima kasih', 'Boleh pesan …?'] as const;

export const nationalInfo: Record<string, DestinationInfo> = {
  singapore: {
    timezone: 'UTC+8',
    languages: 'English, Malay, Mandarin Chinese and Tamil',
    currency: 'Singapore dollar (SGD)',
    expense: [2, 4],
    safety: {
      general: 'Violent crime and theft are rare. Watch for scams and check local rules on vaping and controlled substances before packing.',
      women: 'Singapore is generally a lower-risk stop for women travelling alone. Violent crime is rare, and busy central neighbourhoods and reliable public transport make getting around alone straightforward.',
      lgbtq: 'Sex between men was decriminalised. Same-sex marriage is not recognised. Queer venues exist, and how comfortable people feel being visibly affectionate can vary by setting.',
    },
    phraseLanguage: 'English',
    phrases: ['Yes', 'No', 'Please', 'Thank you', 'Just looking, thanks', 'Can I have …, please?'],
    transport: 'MRT and public buses. Walk between central sights or hire a bike around East Coast Park.',
    rides: 'Grab and licensed taxis.',
    water: 'Public tap water is safe to drink, according to Singapore’s water agency, PUB.',
    notes: 'Hawker centres help keep food costs down. Accommodation is usually the biggest expense. Leave time for airport transfers and check the last MRT before a late arrival.',
    advice: 'singapore',
  },
  thailand: {
    timezone: 'UTC+7',
    languages: 'Thai. English is common in tourist areas. Northern Thai and other regional languages are also spoken.',
    currency: 'Thai baht (THB)',
    expense: [1, 3],
    safety: {
      general: 'Road crashes, poor ferry conditions, scams and drink spiking are practical risks. Check regional advisories before border trips and use licensed operators.',
      women: 'Thailand’s main backpacker routes are well established for solo women. The experience can vary between daytime sightseeing and nightlife, where drink spiking and sexual assault have been reported in tourist areas.',
      lgbtq: 'Same-sex marriage is legal. Visible queer scenes are easier to find in large cities and some resorts. Comfort with public affection varies in rural areas and at religious sites.',
    },
    phraseLanguage: 'Thai, approximate romanisation. Add khrap or kha for politeness.',
    phrases: thai,
    transport: 'Bangkok has BTS and MRT. Songthaews and ferries serve other parts of the route. Rent a scooter only with the correct licence, insurance and a helmet.',
    rides: 'Grab in covered towns, metered taxis and tuk-tuks.',
    water: treatedWater,
    notes: 'Compare combined bus–ferry and train–ferry tickets. Ask about hotel pickup, shared pier transfers and what happens if a boat is cancelled.',
    advice: 'thailand',
  },
  laos: {
    timezone: 'UTC+7',
    languages: 'Lao, alongside regional languages. English is more common in tourist hubs.',
    currency: 'Lao kip (LAK)',
    expense: [1, 2],
    safety: {
      general: 'Road conditions and access to medical care vary. Stay on established paths in areas affected by unexploded ordnance. Check current methanol and regional warnings.',
      women: 'Laos has an established solo backpacker circuit, especially around Luang Prabang and Vang Vieng. UK travel advice flags a risk of harassment for people travelling alone. Outside the main hubs, transport and access to help are more limited.',
      lgbtq: 'Same-sex relationships are not criminalised. Queer venues are limited outside larger centres, and public affection can draw attention in more conservative settings.',
    },
    phraseLanguage: 'Lao, approximate romanisation',
    phrases: ['Maen', 'Bo maen', 'Kaluna', 'Khop chai', 'Kho boeng kon, khop chai', 'Kho … dai bo?'],
    transport: 'Shared minivans and buses, the Laos–China Railway and riverboats. Hire bicycles in Luang Prabang or on the 4000 Islands.',
    rides: 'LOCA in covered cities, local tuk-tuks and guesthouse-arranged drivers.',
    water: treatedWater,
    notes: 'The usual Huay Xai slow boat runs over two days via Pakbeng. Check whether your ticket includes the overnight stay and transfers. Carry kip for rural stretches.',
    advice: 'laos',
  },
  cambodia: {
    timezone: 'UTC+7',
    languages: 'Khmer. English is common around major tourist sites.',
    currency: 'Cambodian riel (KHR). US dollars also circulate.',
    expense: [1, 2],
    safety: {
      general: 'Watch for phone and bag snatching, especially from open tuk-tuks. Follow marked paths at remote sites and check current border advice before planning an overland crossing.',
      women: 'Siem Reap and Phnom Penh have established backpacker networks, though the experience varies by neighbourhood and time of day. Bag snatching is a day-to-day concern, and sexual assault has been reported in tourist areas.',
      lgbtq: 'Same-sex relationships are legal. Phnom Penh and Siem Reap have more visible queer venues and events than many smaller towns.',
    },
    phraseLanguage: 'Khmer, approximate romanisation',
    phrases: ['Baat / cha (polite yes)', 'Te', 'Som', 'Aw kun', 'Merl te, aw kun', 'Som …'],
    transport: 'Coaches and island ferries. Hire a bicycle around Siem Reap if comfortable with the heat and traffic.',
    rides: 'Grab tuk-tuks in covered cities, local tuk-tuks and guesthouse pickups.',
    water: treatedWater,
    notes: 'Check which pier and beach your ferry serves. Carry small riel notes, and expect damaged US dollar bills to be refused.',
    advice: 'cambodia',
  },
  vietnam: {
    timezone: 'UTC+7',
    languages: 'Vietnamese, alongside regional languages. English is more common in tourist hubs.',
    currency: 'Vietnamese dong (VND)',
    expense: [1, 2],
    safety: {
      general: 'Busy traffic, bag snatching and theft on overnight transport are common concerns. Check mountain road conditions and use reputable operators.',
      women: 'Vietnam’s main backpacker stops have well-used transport and accommodation options for solo women. Women have reported harassment and indecent assault, and UK travellers have reported sexual assaults linked to unlicensed taxis.',
      lgbtq: 'Same-sex relationships are legal. Pride events and queer venues exist in big cities. Family and community attitudes vary, especially away from those hubs.',
    },
    phraseLanguage: 'Vietnamese',
    phrases: ['Vâng / Dạ', 'Không', 'Làm ơn', 'Cảm ơn', 'Tôi chỉ xem thôi, cảm ơn', 'Cho tôi … được không?'],
    transport: 'City buses, trains and sleeper coaches. Walk central neighbourhoods and hire bikes in places such as Tam Coc or Hoi An.',
    rides: 'Grab and Xanh SM where available, plus licensed local taxis.',
    water: treatedWater,
    notes: 'Hoi An uses Da Nang’s railway station. Allow recovery time after sleeper buses and check where a ticket drops you off before booking an onward ride.',
    advice: 'vietnam',
  },
  philippines: {
    timezone: 'UTC+8',
    languages: 'Filipino and English are official. Cebuano, Waray, Bikol and other languages vary by island.',
    currency: 'Philippine peso (PHP)',
    expense: [1, 3],
    safety: {
      general: 'Typhoons and rough seas can disrupt ferries. Check the FCDO map for areas with specific advice and use licensed boats with life jackets.',
      women: 'Main backpacker hubs such as Coron and El Nido have established tourism services. Conditions are more variable in big-city nightlife districts and at quieter ports after dark, where onward transport and access to help may be limited.',
      lgbtq: 'Same-sex relationships are legal. Visibility and acceptance vary by island and community. FCDO notes that overt public affection can raise legal as well as social issues.',
    },
    phraseLanguage: 'Filipino / Tagalog',
    phrases: ['Oo / Opo', 'Hindi', 'Paki…', 'Salamat', 'Titingin lang po, salamat', 'Puwede pong umorder ng …?'],
    transport: 'Jeepneys, ferries and domestic flights connect many of the stops.',
    rides: 'Grab in covered cities, licensed taxis, local tricycles and guesthouse-arranged pier pickups.',
    water: treatedWater,
    notes: 'Build in time for cancelled boats and domestic flight changes. Check which island or port the ticket actually reaches and carry cash outside cities.',
    advice: 'philippines',
    guide: { title: 'Where to swim with whale sharks ethically', href: '/travel/where-to-go-to-swim-with-whale-sharks-ethically/' },
    photo: { experience: 'coron', alt: 'Limestone islands around Coron, Philippines', caption: 'Coron, Palawan' },
  },
  indonesia: {
    timezone: 'UTC+7 western, UTC+8 central, UTC+9 eastern Indonesia',
    languages: 'Indonesian, alongside local languages such as Balinese and Sasak.',
    currency: 'Indonesian rupiah (IDR)',
    expense: [1, 3],
    safety: {
      general: 'Scooter crashes, unsafe sea crossings and volcanic disruption can affect trips. Check park and ferry notices. Avoid unsealed or suspicious spirits.',
      women: 'The main Bali tourist towns have established solo-travel networks. Women’s experiences vary between busy resort areas and isolated stays. Sexual harassment and assault have been reported in tourist areas, including Bali.',
      lgbtq: 'Bali has visible queer venues. Conditions vary by province. Aceh criminalises same-sex sexual activity, and arrests at queer events have been reported elsewhere. National rules on sex outside marriage and cohabitation can apply if certain immediate family members file a complaint.',
    },
    phraseLanguage: 'Indonesian',
    phrases: indonesian,
    transport: 'Inter-island fast boats and ferries. Scooter hire is common. Check your licence, insurance and helmet first.',
    rides: 'Grab and Gojek in covered areas, registered taxi companies such as Bluebird, and hired cars.',
    water: treatedWater,
    notes: 'Check time zones and port names when combining tickets. Keep a buffer for weather around ferry-to-flight connections.',
    advice: 'indonesia',
  },
};

type RegionalInfo = Pick<DestinationInfo, 'expense' | 'safety' | 'transport' | 'rides' | 'notes'> &
  Partial<Pick<DestinationInfo, 'timezone' | 'languages'>>;
export const regionalInfo: Record<string, RegionalInfo> = {
  'thailand-south': {
    expense: [1, 3],
    safety: {
      general: 'Allow for rough seas, strong beach currents and changes between seasonal ferry routes. Follow beach flags and check advisory boundaries if going farther south.',
      women: 'The main southern islands have established solo backpacker networks. The risk varies with the setting. Late-night party areas, including Koh Phangan, have reported incidents of drink spiking and sexual assault.',
      lgbtq: 'Phuket and Koh Samui have visible queer nightlife. Resort centres and smaller fishing communities can feel different, especially around public affection.',
    },
    transport: 'Island ferries and songthaews. Many Phi Phi paths are on foot, and Railay is reached by boat.',
    rides: 'Grab where covered, local taxis, and hotel or resort vans.',
    notes: 'Bangkok to Koh Tao can be booked as a combined bus or train transfer and ferry. By air, fly to Koh Samui and transfer to the ferry. Some Surat Thani tickets bundle the bus, pier and boat.',
  },
  'thailand-north': {
    expense: [1, 2],
    safety: {
      general: 'Mountain roads around Pai and Mae Hong Son are winding. Take a van if you are new to riding. Check air quality during burning season and current border advice.',
      women: 'Chiang Mai and Pai are established stops for solo women, with busy centres and active hostel networks. Smaller mountain towns and isolated stays have fewer late-night transport options and less immediate access to help.',
      lgbtq: 'Chiang Mai has queer venues. Experiences differ in smaller towns. Follow temple etiquette and take local cues around displays of affection.',
    },
    transport: 'Red songthaews in Chiang Mai and minivans to Pai and Mae Hong Son. Cycle around Sukhothai Historical Park.',
    rides: 'Grab and tuk-tuks in Chiang Mai. Local drivers and guesthouse pickups are common outside the city.',
    notes: 'Some Pai–Luang Prabang packages include a short Chiang Rai stop before the border. Ask whether it is a sightseeing stop or an overnight stay, and whether Pakbeng accommodation is included.',
  },
  bali: {
    timezone: 'UTC+8 across Bali, the Nusas, the Gilis, Lombok and Flores',
    languages: 'Indonesian. Balinese, Sasak and languages of Flores are also spoken along this route.',
    expense: [1, 3],
    safety: {
      general: 'Watch for surf currents, cliff edges and rough fast-boat crossings. Check Rinjani access, volcanic activity and park rules before booking.',
      women: 'Solo travel is common in Bali’s main tourism centres. Conditions vary between the busy nightlife areas, quieter island towns and isolated stays in Lombok or Flores, where transport and access to help can be more limited.',
      lgbtq: 'Southern Bali’s tourist centres have visible queer venues. Social norms can be more conservative on Lombok and in small communities along this route. Check national legal advice too.',
    },
    transport: 'Fast boats connect the islands. Walk or hire a bike on Gili Trawangan.',
    rides: 'Grab or Gojek in covered parts of Bali, plus licensed taxis and hired drivers for rural legs. Local drivers are an option on Nusa Penida.',
    notes: 'Check the exact fast-boat pier and leave a buffer before flights. Labuan Bajo is the main gateway to Komodo. Verify park fees and permits before committing to a boat or Rinjani trek.',
  },
};

export const internationalInfo = {
  explanation: 'Begin in Singapore for straightforward public transport and an easy first landing. Bangkok and South Thailand’s established hostel and ferry networks give first-time visitors time to find their feet. Then head north and into Laos for slower river journeys, continue through Cambodia and Vietnam, and finish with island-hopping in the Philippines and Indonesia. Leave room for breaks and weather delays.',
  expense: [1, 4] as Expense,
  budgetNote: 'Hostels, street food and mainland buses stretch the budget. Singapore accommodation, flights between countries, fast boats and diving can raise the daily average sharply.',
  safety: {
    general: 'Roads, boats and weather are bigger day-to-day concerns on much of this itinerary than violent crime. Check advice for each country and border, especially before remote road travel or sea crossings.',
    women: 'The established backpacker circuit is widely used by solo women, but the experience varies between destinations and settings. Singapore has comparatively low violent crime. In other stops, reported risks include harassment, drink spiking and sexual assault, with transport and access to help varying most after dark and outside tourist hubs.',
    lgbtq: 'Legal rights and social attitudes change across borders and between cities and rural areas. Thailand recognises same-sex marriage. Bali and major cities can have visible queer venues, while some destinations are more conservative. Check country-specific guidance.',
  },
  vaccinations: 'Ask a travel health clinic at least eight weeks before departure. Review routine vaccines and ask about hepatitis A and typhoid for your itinerary. Depending on destinations and activities, discuss hepatitis B, rabies and Japanese encephalitis. Ask about malaria prevention separately. Recommendations vary by country, time of year and time spent in rural areas.',
  tips: [
    'Use 12Go Asia to compare some routes. Check the operator directly for baggage terms, pickup points and final sailings.',
    'Download offline maps and keep digital copies of bookings. Local SIMs and eSIMs are useful in cities, but coverage can drop on islands, mountain roads and boats.',
    'Keep cash for remote stops and check which border crossings accept your visa. Give ferry-to-flight connections a generous buffer.',
  ],
};
