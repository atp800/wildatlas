# Wild Atlas — Wildlife map symbols

57 outline symbols, one per wildlife category including events and phenomena. The motifs are representative features, footprints or simple eyeless silhouettes, not anatomical illustrations.

- icons/: individual 48 × 48 SVGs
- manifest.json: exact category name → SVG path
- motifs.json: the feature depicted in each symbol
- sprite.svg: symbol sheet for use with SVG use elements (id = filename without .svg)
- preview.svg: all symbols, with map-scale samples

Shared stroke width: 1.8 viewBox units. Rounded caps and joins, currentColor, transparent background. Inline SVG inherits currentColor from CSS; external SVG files loaded as img normally default to black. Use inline SVG or SVG masks for category-specific colours.
