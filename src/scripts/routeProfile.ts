import type { RouteNode } from '../data/travel';
import { countryFlag } from '../data/flags';
import type { Expense } from '../data/routeInfo';

interface StopData {
  radiusKm: number;
  stops: Record<string, {
    profile: readonly [string, string, Expense, readonly string[]];
    drugSafety?: string;
    nearby: { animal: string; location: string; bestSeason: string; ethics?: string; km: number }[];
  }>;
}

let stopRequest: Promise<StopData> | undefined;

export function loadStops() {
  stopRequest ??= fetch(import.meta.env.BASE_URL + 'travel/route-stops.json')
    .then(response => {
      if (!response.ok) throw new Error('Could not load stop information');
      return response.json() as Promise<StopData>;
    })
    .catch(error => {
      stopRequest = undefined;
      throw error;
    });
  return stopRequest;
}

export async function stopSummary(name: string) {
  const stop = (await loadStops()).stops[name];
  if (!stop) return;
  const [description, vibe, expense] = stop.profile;
  return { description, vibe, expense: '£'.repeat(expense[0]) + '–' + '£'.repeat(expense[1]) };
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text: string) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export interface ProfilePosition {
  index: number;
  count: number;
}

function showProfile(dialog: HTMLDialogElement, title: string, profile: Node, position?: ProfilePosition) {
  const navigation = dialog.querySelector<HTMLElement>('.route-profile-steps')!;
  navigation.hidden = !position || position.count < 2;
  navigation.querySelector<HTMLButtonElement>('[data-profile-step="-1"]')!.disabled = !position || position.index === 0;
  navigation.querySelector<HTMLButtonElement>('[data-profile-step="1"]')!.disabled = !position || position.index === position.count - 1;
  dialog.querySelector('h2')!.textContent = title;
  dialog.querySelector('[data-route-profile-content]')!.replaceChildren(profile);
  if (!dialog.open) dialog.showModal();
  else if (!navigation.contains(document.activeElement) || (document.activeElement as HTMLButtonElement).disabled) {
    dialog.querySelector<HTMLButtonElement>('[data-close]')?.focus({ preventScroll: true });
  }
  dialog.scrollTop = 0;
}

export function openRouteProfile(dialog: HTMLDialogElement, route: RouteNode, position?: ProfilePosition) {
  const template = dialog.querySelector<HTMLTemplateElement>('[data-route-profile="' + route.id + '"]');
  if (!template) return;
  showProfile(dialog, route.title, template.content.cloneNode(true), position);
  if (route.level === 'national') {
    const heading = dialog.querySelector('h2')!;
    heading.insertAdjacentHTML('beforeend', ' <span class="inline-flag">' + countryFlag(route.country) + '</span>');
  }
}

export async function openStopProfile(dialog: HTMLDialogElement, name: string, position?: ProfilePosition) {
  const article = document.createElement('article');
  article.className = 'route-profile';
  const status = element('p', 'Loading stop information…');
  status.setAttribute('role', 'status');
  article.append(status);
  showProfile(dialog, name, article, position);
  try {
    const data = await loadStops();
    const stop = data.stops[name];
    if (!stop) throw new Error('Missing stop information');
    if (!article.isConnected || !dialog.open) return;

    const [description, vibe, expense, activities] = stop.profile;
    const intro = element('p', description);
    intro.className = 'route-profile-intro';
    const facts = document.createElement('dl');
    facts.className = 'route-profile-facts';
    for (const [label, value] of [
      ['Vibe', vibe],
      ['Travel expense', '£'.repeat(expense[0]) + '–' + '£'.repeat(expense[1]) + ' · Shoestring to typical backpacker spend'],
    ]) {
      const fact = document.createElement('div');
      const term = element('dt', label);
      if (label === 'Travel expense') {
        const svgNamespace = 'http://www.w3.org/2000/svg';
        const icon = document.createElementNS(svgNamespace, 'svg');
        icon.setAttribute('aria-hidden', 'true');
        icon.setAttribute('viewBox', '0 0 24 24');
        const shape = document.createElementNS(svgNamespace, 'use');
        shape.setAttribute('href', '#route-expense-symbol');
        icon.append(shape);
        term.prepend(icon);
      }
      fact.append(term, element('dd', value));
      facts.append(fact);
    }
    const activityList = document.createElement('ul');
    activityList.append(...activities.map(activity => element('li', activity)));
    const activitySection = document.createElement('section');
    activitySection.append(element('h3', 'Key activities'), activityList);
    const wildlife = document.createElement('section');
    wildlife.append(element('h3', 'Nearby wildlife'));
    if (!stop.nearby.length) {
      wildlife.append(element('p', 'The Wildlife Atlas has no recorded sites within ' + data.radiusKm + ' km of this stop.'));
    } else {
      wildlife.append(element('p', 'Wildlife Atlas sites within ' + data.radiusKm + ' km in a straight line. Sightings are never guaranteed.'));
      const list = document.createElement('ul');
      list.className = 'route-wildlife-list';
      for (const site of stop.nearby) {
        const row = document.createElement('li');
        const details = [site.location, site.km < 1 ? 'Less than 1 km' : site.km + ' km'];
        if (site.bestSeason !== 'Unspecified') details.push('Best months ' + site.bestSeason);
        if (site.ethics) details.push(site.ethics);
        row.append(element('strong', site.animal), element('small', details.join(' · ')));
        list.append(row);
      }
      wildlife.append(list);
    }
    article.replaceChildren(intro, facts, activitySection, wildlife);
    if (stop.drugSafety) {
      const safety = document.createElement('section');
      safety.append(element('h3', 'Drug laws and enforcement'), element('p', stop.drugSafety));
      activitySection.after(safety);
    }
  } catch {
    status.textContent = 'Stop information could not be loaded.';
    const retry = element('button', 'Try again');
    retry.className = 'route-info-action';
    retry.addEventListener('click', () => void openStopProfile(dialog, name, position));
    article.append(retry);
  }
}
