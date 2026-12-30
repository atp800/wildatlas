import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { htmlAllowsIndexing, isIndexablePath } from './src/lib/indexing.mjs';

const outDir = new URL('./dist/', import.meta.url);

// The sitemap integration runs after static pages have been rendered. Include
// only existing HTML pages that permit indexing, rather than keeping a second
// manual list of articles or products in the sitemap.
function includeInSitemap(page) {
  const pathname = new URL(page).pathname;
  if (!isIndexablePath(pathname)) return false;
  const rendered = new URL(`.${pathname.replace(/\/?$/, '/')}index.html`, outDir);
  return existsSync(rendered) && htmlAllowsIndexing(readFileSync(rendered, 'utf8'));
}

export default defineConfig({
  site: 'https://wildatlas.org',
  base: '/',
  outDir: fileURLToPath(outDir),
  integrations: [mdx(), sitemap({ filter: includeInSitemap })],
  vite: {
    server: {
      // Poll saved files on Windows: synced folders can miss native watch events.
      // Development only; production builds and hosting are unaffected.
      watch: process.platform === 'win32' ? { usePolling: true, interval: 500 } : undefined,
    },
  },
});
