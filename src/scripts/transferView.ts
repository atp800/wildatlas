import { transferIcons, type TransferOption } from '../data/transfers';

const svgNs = 'http://www.w3.org/2000/svg';

// One transfer option: a small mode icon and a short label.
function createTransferChip(option: TransferOption) {
  const chip = document.createElement('span');
  chip.className = 'transfer-chip';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('class', 'transfer-icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svgNs, 'path');
  path.setAttribute('d', transferIcons[option.mode]);
  svg.append(path);
  const label = document.createElement('span');
  label.className = 'transfer-label';
  label.textContent = option.label;
  chip.append(svg, label);
  if (option.note) {
    const note = document.createElement('span');
    note.className = 'transfer-note';
    note.textContent = option.note;
    chip.append(note);
  }
  if (option.duration) {
    const duration = document.createElement('span');
    duration.className = 'transfer-note';
    duration.textContent = option.duration;
    chip.append(duration);
  }
  return chip;
}

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

export function createTransferGroup(options: TransferOption[], heading: string, label: string) {
  const group = document.createElement('div');
  group.className = 'route-transfer';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  const title = document.createElement('p');
  title.className = 'route-transfer-heading';
  title.textContent = heading;
  const chips = document.createElement('div');
  chips.className = 'route-transfer-options';
  chips.append(...options.map(createTransferChip));
  group.append(title, chips);

  const sources = new Map(options.flatMap(option => option.source ? [[option.source.url, option.source] as const] : []));
  for (const source of sources.values()) {
    const reference = document.createElement('small');
    reference.className = 'route-transfer-source';
    const checked = document.createElement('time');
    checked.dateTime = source.checked;
    checked.textContent = dateFormat.format(new Date(source.checked));
    reference.append(source.label, ' · Checked ', checked);
    group.append(reference);
  }
  return group;
}
