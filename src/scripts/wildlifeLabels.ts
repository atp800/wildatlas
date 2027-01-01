export type LabelSite = {
  point: string;
  name: string;
  latitude: number;
  longitude: number;
  markerRadius: number;
};

type Bounds = { x: number; y: number; width: number; height: number };
type View = { width: number; height: number; project: (site: LabelSite) => { x: number; y: number }; reserved?: Bounds[] };

const limit = 10;
const height = 20;
const margin = 5;

function overlaps(a: Bounds, b: Bounds) {
  return a.x < b.x + b.width + margin && a.x + a.width + margin > b.x &&
    a.y < b.y + b.height + margin && a.y + a.height + margin > b.y;
}

export function wildlifeLabels(layer: HTMLElement) {
  const spans: HTMLSpanElement[] = [];
  const widths = new Map<string, number>();
  let measure: CanvasRenderingContext2D | null | undefined;

  function textWidth(name: string) {
    const cached = widths.get(name);
    if (cached !== undefined) return cached;
    if (measure === undefined) {
      measure = document.createElement('canvas').getContext('2d');
      if (measure) measure.font = '600 12px ' + getComputedStyle(layer).fontFamily;
    }
    const width = Math.ceil(measure?.measureText(name).width ?? name.length * 8) + 12;
    widths.set(name, width);
    return width;
  }

  return {
    clearMetrics() { widths.clear(); },
    render(view: View, priority: LabelSite[], nearby: LabelSite[]) {
      const occupied: Bounds[] = [];
      const drawn = new Set<string>();
      const projected = [...priority, ...nearby].map(site => ({ site, ...view.project(site) }))
        .filter(({x, y}) => x >= 0 && y >= 0 && x <= view.width && y <= view.height);
      const primary = new Set(priority.map(site => site.point));
      for (const { site, x, y } of projected) {
        if (drawn.has(site.point)) continue;
        const width = Math.min(textWidth(site.name), 190, Math.max(50, view.width * .5));
        const offset = site.markerRadius + 5;
        const options = [
          { x: x + offset, y: y - height / 2, width, height },
          { x: x - offset - width, y: y - height / 2, width, height },
          { x: x - width / 2, y: y - offset - height, width, height },
          { x: x - width / 2, y: y + offset, width, height },
        ];
        const available = options.filter(box =>
          box.x >= margin && box.x + width <= view.width - margin &&
          box.y >= margin && box.y + height <= view.height - margin &&
          !occupied.some(other => overlaps(box, other)) &&
          !view.reserved?.some(other => overlaps(box, other))
        );
        const bounds = available.find(box =>
          !projected.some(p => p.site.point !== site.point && overlaps(box, {
            x: p.x - p.site.markerRadius,
            y: p.y - p.site.markerRadius,
            width: p.site.markerRadius * 2,
            height: p.site.markerRadius * 2,
          }))
        ) ?? (primary.has(site.point) ? available[0] : undefined);
        if (!bounds) continue;
        let span = spans[occupied.length];
        if (!span) {
          span = document.createElement('span');
          span.className = 'wildlife-map-label';
          spans.push(span);
          layer.append(span);
        }
        if (span.textContent !== site.name) span.textContent = site.name;
        span.classList.toggle('priority', primary.has(site.point));
        span.style.width = width + 'px';
        span.style.transform = `translate(${bounds.x}px, ${bounds.y}px)`;
        span.hidden = false;
        occupied.push(bounds);
        drawn.add(site.point);
        if (occupied.length === limit) break;
      }
      for (let index = occupied.length; index < spans.length; index++) spans[index].hidden = true;
    },
  };
}
