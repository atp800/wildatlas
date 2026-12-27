export function atlasCoast(overview: HTMLImageElement, detail: HTMLElement) {
  let regional = false;
  let loaded = false;
  let loading = false;

  function showAvailableCoast() {
    detail.hidden = !regional || !loaded;
    overview.hidden = !detail.hidden;
  }

  return (showDetail: boolean) => {
    if (regional === showDetail) return;
    regional = showDetail;
    showAvailableCoast();
    if (!regional || loaded || loading) return;
    loading = true;
    void fetch(detail.dataset.coastSrc!)
      .then(response => {
        if (!response.ok) throw new Error('Could not load regional coastline');
        return response.text();
      })
      .then(svg => {
        // The URL is a bundled SVG from the site's assets.
        detail.innerHTML = svg;
        loaded = true;
        showAvailableCoast();
      })
      .catch(() => { /* Keep the overview available if regional detail fails to load. */ })
      .finally(() => { loading = false; });
  };
}
