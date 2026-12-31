// Shared search visibility rules. These pages remain accessible to visitors,
// but are not useful standalone search results.
const excludedPages = new Set([
  '/404',
  '/404.html',
  '/about', // Placeholder until the About page has its own content.
  '/cart',
  '/cancel',
  '/success',
  '/cookie-choices',
]);

const excludedSections = ['/admin', '/api', '/downloads'];

/** @param {string} pathname */
export function isIndexablePath(pathname) {
  const normalised = pathname.replace(/\/+$/, '') || '/';
  return !excludedPages.has(normalised) && !excludedSections.some(section =>
    normalised === section || normalised.startsWith(`${section}/`),
  );
}

/**
 * Unlisted, draft, retired and scheduled articles can still be previewed by URL,
 * but are not public search results until they have been published.
 * @param {{status: string, published_at?: Date|string|null, deleted_at?: Date|string|null}} data
 * @param {Date} [now]
 */
export function isPublishedArticle(data, now = new Date()) {
  if (data.status !== 'live' || !data.published_at || data.deleted_at) return false;
  const published = new Date(data.published_at).getTime();
  return Number.isFinite(published) && published <= now.getTime();
}

/**
 * Inspect only rendered head metadata, so a page's actual robots directive
 * controls sitemap inclusion, including dynamically generated article routes.
 * @param {string} html
 */
export function htmlAllowsIndexing(html) {
  const head = html.match(/<head(?:\s[^>]*)?>[\s\S]*?<\/head>/i)?.[0];
  if (!head) return false;

  for (const [tag] of head.matchAll(/<meta\b[^>]*>/gi)) {
    const attributes = Object.fromEntries(Array.from(
      tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g),
      match => [match[1].toLowerCase(), match[2] ?? match[3] ?? match[4]],
    ));
    if (/^(robots|googlebot)$/i.test(attributes.name ?? '') &&
        /(?:^|[\s,])(?:noindex|none)(?:$|[\s,])/i.test(attributes.content ?? '')) {
      return false;
    }
  }
  return true;
}
