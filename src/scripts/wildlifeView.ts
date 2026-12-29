import type { WildlifeSite } from '../data/wildlifeSites';
import { wildlifeSymbolHref } from '../data/wildlifeSymbols';

const svgNamespace = 'http://www.w3.org/2000/svg';

export function addWildlifePinSymbol(pin: HTMLButtonElement, type: string) {
  if (pin.hasChildNodes()) return;
  const href = wildlifeSymbolHref(type);
  if (!href) return;
  const symbol = document.createElementNS(svgNamespace, 'svg');
  symbol.setAttribute('class', 'wildlife-symbol');
  symbol.setAttribute('viewBox', '0 0 48 48');
  symbol.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svgNamespace, 'use');
  use.setAttribute('href', href);
  symbol.append(use);
  pin.append(symbol);
}

const locationLabel = (site: WildlifeSite) =>
  site.countrywide ? site.country : site.location + ', ' + site.country;

function setText(root: HTMLElement, selector: string, value: string) {
  root.querySelector<HTMLElement>(selector)!.textContent = value;
}

function showImage(image: HTMLImageElement, src?: string) {
  image.hidden = !src;
  if (src) image.src = src;
  else image.removeAttribute('src');
}

export function wildlifePin(site: WildlifeSite, dialogId: string) {
  const button = document.createElement('button');
  button.className = 'map-pin';
  button.hidden = true;
  button.style.left = (180 + site.longitude) / 3.6 + '%';
  button.style.top = (90 - site.latitude) / 1.8 + '%';
  button.dataset.point = site.point;
  button.dataset.open = dialogId;
  button.dataset.lat = String(site.latitude);
  button.dataset.lon = String(site.longitude);
  button.setAttribute('aria-label', site.name + ', ' + locationLabel(site) + (site.countrywide ? ', Countrywide' : ''));
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-haspopup', 'dialog');
  if (site.images) {
    const image = document.createElement('img');
    image.alt = '';
    image.width = image.height = 96;
    image.loading = 'lazy';
    image.src = site.images.pin;
    button.append(image);
  }
  return button;
}

export function renderWildlifeCard(card: HTMLButtonElement, site?: WildlifeSite) {
  card.hidden = !site;
  if (!site || card.dataset.card === site.point) return;
  card.dataset.card = site.point;
  showImage(card.querySelector('img')!, site.images?.card);
  setText(card, '.travel-name', site.name);
  setText(card, '[data-location]', locationLabel(site) + (site.countrywide ? ' · Countrywide' : ''));
  setText(card, '[data-possible]', site.possibleSeason);
  setText(card, '[data-best]', site.bestSeason);
}

export function renderWildlifeDetails(dialog: HTMLDialogElement, site: WildlifeSite) {
  setText(dialog, 'h2', site.name);
  setText(dialog, '[data-location]', locationLabel(site));
  setText(dialog, '.wildlife-coordinates', site.countrywide ? 'Countrywide' : site.latitude + '°, ' + site.longitude + '°');
  const badge = dialog.querySelector<HTMLElement>('.wildlife-ethics-badge')!;
  badge.hidden = !site.ethics;
  badge.textContent = site.ethicsLabel ?? '';
  if (site.ethics) badge.dataset.ethics = site.ethics;
  else delete badge.dataset.ethics;
  showImage(dialog.querySelector('img')!, site.images?.details);

  const fields = [
    ['Group', site.group],
    ['Habitat', site.habitat],
    ['Type', site.type],
    ['Subtype', site.subtype],
    ['Possible Months', site.possibleSeason],
    ['Best Months', site.bestSeason],
    [site.bestMonths.length ? 'Likelihood in Best Months' : 'Likelihood', site.likelihood],
  ] as const;
  const items = document.createDocumentFragment();
  for (const [label, value] of fields) {
    if (!value) continue;
    const item = document.createElement('div');
    const title = document.createElement('dt');
    const content = document.createElement('dd');
    title.textContent = label;
    content.textContent = value;
    item.append(title, content);
    items.append(item);
  }
  dialog.querySelector('dl')!.replaceChildren(items);
  const description = dialog.querySelector<HTMLElement>('[data-description]')!;
  description.textContent = site.description;
  description.hidden = !site.description;
  const note = dialog.querySelector<HTMLElement>('.wildlife-ethics-note')!;
  note.hidden = !site.ethicsNote;
  setText(note, 'p', site.ethicsNote ?? '');

  const links = dialog.querySelector<HTMLElement>('.wildlife-links')!;
  const experience = links.querySelector<HTMLButtonElement>('[data-wildlife-experience]')!;
  experience.hidden = !site.experience;
  if (site.experience) {
    experience.dataset.open = 'experience-' + site.experience.id;
    setText(experience, 'span', site.experience.title);
  } else {
    delete experience.dataset.open;
  }
  const template = dialog.querySelector<HTMLTemplateElement>('[data-wildlife-link]')!;
  const anchors = site.links.map(link => {
    const anchor = template.content.firstElementChild!.cloneNode(true) as HTMLAnchorElement;
    anchor.href = link.url;
    setText(anchor, 'span', link.label);
    return anchor;
  });
  links.replaceChildren(experience, ...anchors);
}
