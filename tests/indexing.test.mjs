import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlAllowsIndexing, isIndexablePath, isPublishedArticle } from '../src/lib/indexing.mjs';

test('utility and placeholder paths are excluded, public routes are eligible', () => {
  for (const path of ['/404', '/404/', '/404.html', '/about', '/cart/', '/cancel/', '/success/', '/cookie-choices/', '/admin/index.html', '/api/checkout', '/downloads/example.pdf']) {
    assert.equal(isIndexablePath(path), false, path);
  }
  for (const path of ['/', '/travel/', '/nature/', '/eco/', '/store/', '/conservation/', '/surf-goat/', '/product/travel-backpack/', '/nature/an-article/']) {
    assert.equal(isIndexablePath(path), true, path);
  }
});

test('only live, published, non-retired articles are search eligible', () => {
  const now = new Date('2026-12-30T12:00:00Z');
  const live = { status: 'live', published_at: new Date('2026-12-24'), deleted_at: null };
  assert.equal(isPublishedArticle(live, now), true);
  for (const article of [
    { ...live, status: 'draft' },
    { ...live, published_at: null },
    { ...live, published_at: 'invalid' },
    { ...live, published_at: new Date('2027-01-01') },
    { ...live, deleted_at: new Date('2026-12-29') },
  ]) assert.equal(isPublishedArticle(article, now), false);
});

test('sitemap filter respects rendered robots and Googlebot directives', () => {
  assert.equal(htmlAllowsIndexing('<html><head><title>Travel</title></head></html>'), true);
  assert.equal(htmlAllowsIndexing('<head><meta name="robots" content="noindex, follow"></head>'), false);
  assert.equal(htmlAllowsIndexing("<head><meta content='none' name='googlebot'></head>"), false);
  assert.equal(htmlAllowsIndexing('<head><meta name="robots" content="index, follow"></head><body><code>noindex</code></body>'), true);
  assert.equal(htmlAllowsIndexing('<body>Not an HTML page with head metadata</body>'), false);
});
