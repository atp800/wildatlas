import { nationalInfo, regionalInfo, internationalInfo, type Expense } from '../data/routeInfo';
import type { RouteNode } from '../data/travel';
import { loadStops } from './routeProfile';
import { cta, esc, row } from './mobileTravelView';

const para = (text?: string) => text ? '<p>' + esc(text) + '</p>' : '';
const cost = ([min, max]: Expense) => '£'.repeat(min) + '–' + '£'.repeat(max);
const section = (title: string, body: string) => body ?
  '<section class="profile-block"><h3>' + title + '</h3>' + body + '</section>' : '';
const fact = (title: string, text?: string) => text ?
  '<div><dt><strong>' + esc(title) + '</strong></dt><dd>' + esc(text) + '</dd></div>' : '';
const facts = (content: string) => content ? '<dl class="profile-facts">' + content + '</dl>' : '';
const phrases = {
  yes: 'Yes', no: 'No', please: 'Please', thanks: 'Thank you',
  looking: 'Just looking, thanks', ordering: 'Can I have …?',
};

export function routeProfile(route: RouteNode) {
  const international = route.level === 'international';
  const national = nationalInfo[route.parent && route.level === 'regional' ? route.parent : route.id];
  const regional = regionalInfo[route.id];
  const country = national && { ...national, ...regional };
  const overview = international ? internationalInfo : undefined;
  const guide = country?.guide;
  const expense = overview?.expense ?? country?.expense;
  const safety = { ...overview?.safety, ...national?.safety, ...regional?.safety };
  const laws = [...new Set([national?.safety.drugs, safety.drugs].filter(Boolean))].join(' ');
  const advice = (international ? route.children.map(child => nationalInfo[child.id]) : [national])
    .filter(item => item?.advice)
    .map(item => '<li><a href="https://www.gov.uk/foreign-travel-advice/' + esc(item.advice) + '">' +
      esc(item.title) + ' travel advice</a></li>').join('');
  return '<div class="kicker">' + route.level + ' route</div>' + para(overview?.explanation || route.description)
    + facts(fact('Time zone', country?.timezone) + fact('Languages', country?.languages)
      + fact('Currency', country?.currency)
      + fact('Travel expense', expense && cost(expense) + ' · Shoestring to typical backpacker spend'))
    + para(overview?.budgetNote)
    + section('Safety', facts(fact('General', safety.general) + fact('Women travellers', safety.women)
      + fact('LGBTQ+ travellers', safety.lgbtq) + fact('Drug laws and enforcement', laws)))
    + section('Getting around', para(country?.transport) +
      (country?.rides ? '<p><strong>Ride services</strong> ' + esc(country.rides) + '</p>' : ''))
    + section('Tap water', para(country?.water)) + section('Travel notes', para(country?.notes))
    + (country?.phrases ? '<details class="phrases"><summary>Useful phrases</summary>' + para(country.phraseLanguage)
      + facts(Object.entries(country.phrases).map(([key, value]) => fact(phrases[key as keyof typeof phrases], value)).join(''))
      + '</details>' : '')
    + section('Vaccinations', para(overview?.vaccinations))
    + section('Useful tips', overview?.tips ? '<ul>' + overview.tips.map(tip => '<li>' + esc(tip) + '</li>').join('') + '</ul>' : '')
    + (guide ? section('Travel guide', '<a class="text" href="' + esc(guide.href) + '">' + esc(guide.title) + '</a>') : '')
    + (advice ? '<div class="profile-foot"><p>Local conditions, laws and health advice can change. Check official guidance before travelling.</p><ul>' + advice + '</ul></div>' : '')
    + (regional && national ? row('routeInfo:' + national.route, 'View ' + national.title + ' travel information') : '');
}

export async function stopProfile(route: RouteNode, index: number) {
  const point = route.points[index];
  const data = (await loadStops()).stops[point.name];
  const profile = data?.profile;
  const nearby = data?.nearby.map((item, i) => row('nearby:' + i, item.animal,
    [item.location, item.bestSeason !== 'Unspecified' && 'Best months ' + item.bestSeason, item.ethics]
      .filter(Boolean).join(' · '))).join('');
  return '<div class="kicker">' + esc(route.title) + ' · Stop ' + (index + 1) + ' of ' + route.points.length + '</div>'
    + para(profile?.[0] || point.detail || route.description)
    + (profile ? facts(fact('Vibe', profile[1]) + fact('Travel expense', cost(profile[2])))
      + '<h3>Things to do</h3><ul>' + profile[3].map(t => '<li>' + esc(t) + '</li>').join('') + '</ul>' : '')
    + section('Drug laws and enforcement', para(data?.drugSafety))
    + (nearby ? '<h3>Wildlife nearby</h3>' + nearby : '') + cta('itinerary', 'View itinerary');
}
