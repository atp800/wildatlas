type CoastOptions = {
  /** Prefix the shared SVG paint IDs when two maps can be mounted together. */
  prefixIds?: [string, string];
};

function setVisible(element: Element, visible: boolean) {
  if (element instanceof HTMLElement) element.hidden = !visible;
  else (element as SVGElement).style.display = visible ? '' : 'none';
}

export function atlasCoast(overview: Element, detail: Element, options: CoastOptions = {}) {
  let regional = false;
  let loaded = false;
  let loading = false;
  const source = detail.getAttribute('data-coast-src');

  function showAvailableCoast() {
    const showDetail = regional && loaded;
    setVisible(detail, showDetail);
    setVisible(overview, !showDetail);
  }

  return (showDetail: boolean) => {
    if (regional === showDetail) return;
    regional = showDetail;
    showAvailableCoast();
    if (!regional || loaded || loading || !source) return;
    loading = true;
    void fetch(source)
      .then(response => {
        if (!response.ok) throw new Error('Could not load regional coastline');
        return response.text();
      })
      .then(svg => {
        if (options.prefixIds) {
          const [coastId, landId] = options.prefixIds;
          svg = svg.replaceAll('atlas-coast', coastId).replaceAll('atlas-land', landId);
        }
        if (detail instanceof SVGElement) {
          const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
          if (parsed.localName !== 'svg') throw new Error('Invalid regional coastline');
          detail.replaceChildren(...Array.from(parsed.children));
        } else {
          detail.innerHTML = svg;
        }
        loaded = true;
        showAvailableCoast();
      })
      .catch(() => { /* Keep the overview available if regional detail fails to load. */ })
      .finally(() => { loading = false; });
  };
}
