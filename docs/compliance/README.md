# Product compliance records

Each CJ import creates `docs/compliance/products/<product-slug>.md` automatically.
These editable Markdown records are internal project files, not product pages or
files copied into the public website build. They contain review fields, not
automatically verified compliance conclusions. Keep confidential reports and
personal details in controlled storage and use evidence references in the record;
files committed to a public Git repository are public even if not on the website.

The [template](PRODUCT_TEMPLATE.md) covers shared evidence, variant differences,
product-category screening, testing, labels, instructions, online disclosures,
market-specific reviews, customs/tax and consumer obligations, and incident/recall
response. A record starts with every market **Not assessed**. Supplier IDs and
variant names are copied for identification only.

## Launch markets

Records cover 35 countries, with 36 market worksheets because the UK is split into
Great Britain and Northern Ireland. EU countries appear once: the additional EEA
countries are Iceland, Liechtenstein and Norway. Australia, Canada, the US and New
Zealand have their own worksheets. Switzerland is not included. Each country has
fields for local rules, required languages, registrations/EPR, customs/tax,
consumer obligations, evidence, gaps and reviewer decisions. State/province/
territory annexes must be added where applicable; overseas territories are not
automatically included in an approval.

The template contains official starting references reviewed on 6 December 2026.
They are not an exhaustive legal assessment, nor automatically updated. Check
current rules, sector guidance and national sources for each actual product.
In particular, do not assume that every product needs CE marking, that a supplier
certificate covers every variant, or that EU legislation is already incorporated
and effective in each non-EU EEA country. Use a qualified product-compliance
reviewer for unresolved classification or evidence questions before release.

## Workflow when adding a product

1. Choose the CJ product and variants on CJ's website and give the importer your
   selections as usual. The import produces the draft, images and compliance record.
2. Open the record in your Markdown editor. Confirm the product identity, intended
   use and variant coverage. The CMS Products collection edits the listing, not
   this internal record.
3. Obtain exact-model evidence from the manufacturer/supplier. Record document IDs,
   issuer, dates, test methods, sample identity and independent authenticity checks.
4. Complete applicability/risk screening, shared regional worksheets and every
   relevant country addendum. Document a reason/source for every “Not applicable”.
5. Record gaps, actions and owner/due dates; keep market decisions unassessed or
   blocked until the evidence has been reviewed. Add reviewer/date and permitted
   variants when documenting a release decision.
6. Make the approved label, packaging, instructions, website and checkout changes
   separately. Review again after changes in materials, factory, variant, claims,
   supplier documents, law, delivery route or market scope.

For an existing product, ask the assistant to create its compliance record. The
maintenance command is `npm run cj -- compliance <product-slug>`; it needs no CJ
or Stripe API connection. Re-running it preserves the whole existing document.
New variants and template changes do not silently replace an existing record;
update its coverage and review history deliberately.

## Sales controls remain separate

This feature creates records; it does not interpret “approved” text, enforce a
publication gate or restrict checkout by product/country. The current checkout
destination list also differs from this launch scope: it includes Switzerland
and several Asian destinations, and omits some EU/EEA countries. Review and align
that configuration with actual approvals before launch. A GB country selector
alone does not distinguish Northern Ireland from Great Britain. None of those
checkout settings is changed by generating a document.
