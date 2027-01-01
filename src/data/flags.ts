// Small inline country flags for the Atlas route lists. Colours follow the
// official flag designs at a 30 × 20 viewBox so they stay sharp at icon size.

const svg = (inner: string) =>
  `<svg class="country-flag" width="22" height="15" viewBox="0 0 30 20" aria-hidden="true">${inner}`
  + '<rect x=".5" y=".5" width="29" height="19" fill="none" stroke="#000" stroke-opacity=".25"/></svg>';

function star(cx: number, cy: number, outer: number, inner: number, points: number, rotate = 0) {
  return Array.from({ length: points * 2 }, (_, i) => {
    const angle = (Math.PI * (i + rotate)) / points - Math.PI / 2;
    const radius = i % 2 ? inner : outer;
    return (cx + Math.cos(angle) * radius).toFixed(2) + ',' + (cy + Math.sin(angle) * radius).toFixed(2);
  }).join(' ');
}

const thailand = svg(
  '<rect width="30" height="20" fill="#A51931"/>'
  + '<rect y="3.33" width="30" height="3.34" fill="#F4F5F8"/>'
  + '<rect y="6.67" width="30" height="6.66" fill="#2D2A4A"/>'
  + '<rect y="13.33" width="30" height="3.34" fill="#F4F5F8"/>'
  + '<rect y="16.67" width="30" height="3.33" fill="#A51931"/>',
);

const laos = svg(
  '<rect width="30" height="20" fill="#CE1126"/>'
  + '<rect y="5" width="30" height="10" fill="#002868"/>'
  + '<circle cx="15" cy="10" r="4.5" fill="#fff"/>',
);

const vietnam = svg(
  '<rect width="30" height="20" fill="#DA251D"/>'
  + `<polygon fill="#FFFF00" points="${star(15, 10, 5, 1.95, 5)}"/>`,
);

const cambodia = svg(
  '<rect width="30" height="20" fill="#032EA1"/>'
  + '<rect y="5" width="30" height="10" fill="#E00025"/>'
  + '<rect y="15" width="30" height="5" fill="#032EA1"/>'
  + '<g fill="#fff">'
  + '<rect x="9.5" y="13" width="11" height="1.4"/>'
  + '<rect x="11" y="11.8" width="8" height="1.2"/>'
  + '<rect x="14.1" y="8.2" width="1.8" height="3.6"/>'
  + '<polygon points="15,5.6 13.6,8.2 16.4,8.2"/>'
  + '<rect x="12.2" y="9.6" width="1.4" height="2.2"/>'
  + '<polygon points="12.9,8.2 12.2,9.6 13.6,9.6"/>'
  + '<rect x="16.4" y="9.6" width="1.4" height="2.2"/>'
  + '<polygon points="17.1,8.2 16.4,9.6 17.8,9.6"/>'
  + '<rect x="10.4" y="11.6" width="1.1" height="0.7"/>'
  + '<rect x="18.5" y="11.6" width="1.1" height="0.7"/>'
  + '</g>',
);

const singapore = svg(
  '<rect width="30" height="10" fill="#EF3340"/>'
  + '<rect y="10" width="30" height="10" fill="#fff"/>'
  + '<circle cx="7" cy="5" r="2.6" fill="#fff"/>'
  + '<circle cx="8.4" cy="5" r="2.2" fill="#EF3340"/>'
  + '<g fill="#fff">'
  + '<circle cx="9.6" cy="3.3" r=".55"/>'
  + '<circle cx="11.3" cy="4.6" r=".55"/>'
  + '<circle cx="10.6" cy="6.6" r=".55"/>'
  + '<circle cx="8.6" cy="6.6" r=".55"/>'
  + '<circle cx="7.9" cy="4.6" r=".55"/>'
  + '</g>',
);

const stripes = Array.from({ length: 14 }, (_, i) =>
  `<rect y="${(i * 20 / 14).toFixed(2)}" width="30" height="${(20 / 14).toFixed(2)}" fill="${i % 2 ? '#fff' : '#CC0001'}"/>`,
).join('');

const malaysia = svg(
  stripes
  + '<rect width="15" height="11.43" fill="#010066"/>'
  + '<circle cx="5" cy="5.7" r="2.4" fill="#FFCC00"/>'
  + '<circle cx="6.3" cy="5.7" r="2" fill="#010066"/>'
  + `<polygon fill="#FFCC00" points="${star(9.2, 5.7, 2.2, 0.9, 14)}"/>`,
);

const indonesia = svg(
  '<rect width="30" height="10" fill="#CE1126"/>'
  + '<rect y="10" width="30" height="10" fill="#fff"/>',
);

const philippines = svg(
  '<rect width="30" height="10" fill="#0038A8"/>'
  + '<rect y="10" width="30" height="10" fill="#CE1126"/>'
  + '<polygon points="0,0 12,10 0,20" fill="#fff"/>'
  + '<circle cx="3.2" cy="10" r="1.6" fill="#FCD116"/>'
  + '<g fill="#FCD116">'
  + '<circle cx="1.3" cy="2.8" r=".6"/>'
  + '<circle cx="1.3" cy="17.2" r=".6"/>'
  + '<circle cx="8.2" cy="10" r=".6"/>'
  + '</g>',
);

const flags: Record<string, string> = {
  thailand,
  laos,
  vietnam,
  cambodia,
  singapore,
  malaysia,
  indonesia,
  philippines,
  'the philippines': philippines,
};

export function countryFlag(country?: string) {
  return country ? flags[country.trim().toLowerCase()] ?? '' : '';
}
