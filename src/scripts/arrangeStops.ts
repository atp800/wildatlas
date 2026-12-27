export type StopSizes = Map<HTMLButtonElement, { labelWidth: number; labelHeight: number; pinWidth: number }>;

interface Box { x: number; y: number; w: number; h: number; }

// Keep the path at the actual coordinates. Separate nearby numbered pins in
// screen space and draw leaders back to their stops, even for small islands.
export function arrangeStops(
  pins: HTMLButtonElement[], scale: number, verticalScale: number,
  center: { lon: number; lat: number }, width: number, height: number, sizes: StopSizes,
) {
  const gap = width <= 610 ? 30 : 36;
  // Hidden markers for a repeated place share the pin of its first stop.
  const stops = pins.filter(pin => !pin.hidden).map(pin => {
    const x = width / 2 + (Number(pin.dataset.lon) - center.lon) * scale;
    const y = height / 2 - (Number(pin.dataset.lat) - center.lat) * verticalScale;
    const label = pin.querySelector('span')!;
    let size = sizes.get(pin);
    if (!size) {
      size = { labelWidth: label.offsetWidth, labelHeight: label.offsetHeight, pinWidth: pin.offsetWidth };
      sizes.set(pin, size);
    }
    // Pins are round bubbles, or a wider pill for a repeated place.
    const pw = Math.max(gap, size.pinWidth + 10);
    return { pin, x, y, ox: x, oy: y, label, w: size.labelWidth, h: size.labelHeight, pw };
  });

  for (let pass = 0; pass < 40; pass++) {
    let moved = false;
    for (const [i, a] of stops.entries()) {
      for (const b of stops.slice(i + 1)) {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const distance = Math.hypot(dx, dy);
        const min = (a.pw + b.pw) / 2;
        if (distance >= min - .1) continue;
        const angle = Math.atan2(dy, dx);
        const push = (min - distance) / 2;
        a.x -= Math.cos(angle) * push;
        b.x += Math.cos(angle) * push;
        a.y -= Math.sin(angle) * push;
        b.y += Math.sin(angle) * push;
        moved = true;
      }
    }
    if (!moved) break;
  }

  // Give each label the first free space alongside its pin. The full name
  // stays available in the stop list and selection card at every zoom level.
  const boxes: Box[] = stops.map(({x, y, pw}) => ({x, y, w: pw, h: gap}));
  const mid = (Math.min(...stops.map(s => s.x)) + Math.max(...stops.map(s => s.x))) / 2;
  const bottom = width <= 610 ? 110 : 145;
  for (const { pin, x, y, ox, oy, label, w, h } of stops) {
    const dx = x - ox;
    const dy = y - oy;
    pin.style.translate = dx + 'px ' + dy + 'px';
    pin.style.setProperty('--leader', Math.hypot(dx, dy) + 'px');
    pin.style.setProperty('--angle', Math.atan2(-dy, -dx) + 'rad');
    const offset = (w + gap) / 2 * (x < mid ? -1 : 1);
    const vertical = (h + gap) / 2;
    const options = [[offset, 0], [-offset, 0], [0, -vertical], [0, vertical],
      [offset, -vertical], [offset, vertical], [-offset, -vertical], [-offset, vertical]];
    const position = options.find(([u, v]) =>
      x + u - w / 2 > 4 && x + u + w / 2 < width - 4 &&
      y + v - h / 2 > 4 && y + v + h / 2 < height - bottom &&
      boxes.every(b => Math.abs(x + u - b.x) >= (b.w + w) / 2 || Math.abs(y + v - b.y) >= (b.h + h) / 2)
    );
    label.style.visibility = position ? 'visible' : 'hidden';
    if (position) {
      const [u, v] = position;
      label.style.translate = u + 'px ' + v + 'px';
      boxes.push({ x: x + u, y: y + v, w: w + 6, h: h + 4 });
    }
  }
}
