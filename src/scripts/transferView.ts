import { transferIcons, type TransferOption } from '../data/transfers';

const svgNs = 'http://www.w3.org/2000/svg';

// One transfer option: a small mode icon and a short label.
export function createTransferChip(option: TransferOption) {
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
  return chip;
}
