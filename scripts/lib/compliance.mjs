import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateSlug } from './product-files.mjs';
import { optionId } from '../../src/lib/products.mjs';

export const COMPLIANCE_MARKETS = [
  ['AT', 'Austria', 'EU'], ['BE', 'Belgium', 'EU'], ['BG', 'Bulgaria', 'EU'],
  ['HR', 'Croatia', 'EU'], ['CY', 'Cyprus', 'EU'], ['CZ', 'Czechia', 'EU'],
  ['DK', 'Denmark', 'EU'], ['EE', 'Estonia', 'EU'], ['FI', 'Finland', 'EU'],
  ['FR', 'France', 'EU'], ['DE', 'Germany', 'EU'], ['GR', 'Greece', 'EU'],
  ['HU', 'Hungary', 'EU'], ['IE', 'Ireland', 'EU'], ['IT', 'Italy', 'EU'],
  ['LV', 'Latvia', 'EU'], ['LT', 'Lithuania', 'EU'], ['LU', 'Luxembourg', 'EU'],
  ['MT', 'Malta', 'EU'], ['NL', 'Netherlands', 'EU'], ['PL', 'Poland', 'EU'],
  ['PT', 'Portugal', 'EU'], ['RO', 'Romania', 'EU'], ['SK', 'Slovakia', 'EU'],
  ['SI', 'Slovenia', 'EU'], ['ES', 'Spain', 'EU'], ['SE', 'Sweden', 'EU'],
  ['IS', 'Iceland', 'EEA outside EU'], ['LI', 'Liechtenstein', 'EEA outside EU'],
  ['NO', 'Norway', 'EEA outside EU'], ['GB', 'United Kingdom — Great Britain', 'GB'],
  ['GB-NIR', 'United Kingdom — Northern Ireland', 'NI'],
  ['AU', 'Australia', 'Australia'], ['CA', 'Canada', 'Canada'],
  ['US', 'United States', 'US'], ['NZ', 'New Zealand', 'NZ'],
];

// Supplier strings are data, never Markdown/HTML instructions or table structure.
export function markdownText(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').replace(/&/g, '&amp;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[\\`*_{}\[\]()#!|]/g, '\\$&');
}

export async function renderCompliance(slug, data, date = new Date().toISOString().slice(0, 10)) {
  validateSlug(slug);
  const template = await readFile(fileURLToPath(new URL('../../docs/compliance/PRODUCT_TEMPLATE.md', import.meta.url)), 'utf8');
  const variants = data.variants?.length ? data.variants : [{ ...data, label: data.cjVariantName || 'Single product' }];
  const isInkthreadable = data.supplier === 'inkthreadable';
  const replacements = {
    TITLE: markdownText(data.title), SLUG: slug, DATE: date,
    SUPPLIER: markdownText(data.supplier || 'TODO'), PRODUCT_ID: markdownText((isInkthreadable ? data.inkthreadableSku : data.cjProductId) || 'TODO'),
    PRODUCT_ID_LABEL: isInkthreadable ? 'Inkthreadable part number' : 'CJ product ID',
    PRODUCT_PAGE_LABEL: isInkthreadable ? 'Inkthreadable' : 'CJ',
    VARIANT_ID_LABEL: isInkthreadable ? 'WildAtlas option ID' : 'CJ variant ID',
    CATEGORY: markdownText(data.category || 'TODO'),
    TYPE: markdownText(data.type || '—'), SUBCATEGORY: markdownText(data.subcategory || 'TODO'),
    VARIANTS: variants.map(v => `| ${markdownText(v.label)} | ${markdownText(optionId(data.supplier, v) || 'TODO')} | ${markdownText((isInkthreadable ? v.inkthreadableSku : v.cjSku) || 'TODO')} | TODO | TODO | Not assessed |`).join('\n'),
    MARKETS: COMPLIANCE_MARKETS.map(([code, name, regime]) => `### ${name} (${code})\n\n` +
      `Shared worksheet: ${regime}. Decision: **Not assessed**.\n\n` +
      `| Local review field | Entry |\n| --- | --- |\n` +
      `| Applicable national / state / province / territory rules, source URL, effective date and date checked | TODO |\n` +
      `| Selling territories included/excluded; applicable variants | TODO |\n` +
      `| Local economic operator / importer / representative and contact details; role rationale | TODO |\n` +
      `| Required languages; approved label, warning, instruction and online-offer evidence IDs | TODO |\n` +
      `| National restrictions, registrations, packaging / battery / electrical EPR and identifiers; applicability rationale | TODO |\n` +
      `| Customs, origin, tariff code, duties and tax treatment; consumer terms and returns references | TODO |\n` +
      `| Local regulator, incident / recall process and reporting deadlines with sources | TODO |\n` +
      `| Evidence IDs, gaps, actions, owner and due dates | TODO |\n` +
      `| Reviewer, decision, date, next review and permitted variants | TODO |\n`).join('\n'),
  };
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => replacements[key] ?? `{{${key}}}`);
}

export async function createComplianceRecord(workspace, slug, data) {
  validateSlug(slug);
  const directory = path.join(workspace, 'docs/compliance/products');
  await mkdir(directory, { recursive: true });
  const file = path.join(directory, `${slug}.md`);
  const content = await renderCompliance(slug, data);
  try {
    await writeFile(file, content, { flag: 'wx' });
    return { file, created: true };
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    // Never overwrite evidence, decisions or annotations on a repeated import/check.
    return { file, created: false };
  }
}
