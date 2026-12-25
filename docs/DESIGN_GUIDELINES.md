# Wild Atlas design guidelines

## Typography

| Role | Font |
| --- | --- |
| Section and article titles | Book Antiqua |
| Store, product, cart and checkout status headings | Newsreader |
| Wild Atlas Grecian SVG wordmark | Based on Book Antiqua |
| Body text, navigation, prices and controls | Public Sans |

Use `--display-font` for section and article titles, `--shop-serif` for store headings,
and `--body-font` for body text. The Book Antiqua stack falls back to Palatino Linotype,
Palatino, Georgia, then the system serif.
Check long titles on narrow screens and let them wrap.

## Colours

| Role | Light | Dark |
| --- | --- | --- |
| Page background | `#FBFCFA` | `#101210` |
| Body text | `#222939` | `#E5E9E4` |
| Section titles | `#444444` | `#E5E9E4` |
| Links and keyboard focus | `#2337FF` | `#A4C9EF` |
| Footer | `#F2F2F2` | `#202622` |
| Header and store background | `#FAF9F5` | `#131815` |
| Header and store text | `#202C29` | `#F3F2EB` |
| Store action buttons | `#203C34` | `#375C4C` |

Dark mode is the default. Use shared theme colours and check contrast in both modes.
The stylesheet defines the theme variables and display font.
[Shared stylesheet](../src/styles/global.css) · [Store stylesheet](../src/styles/shop.css)

## Layout and images

- Centre section titles and keep article body text left-aligned.
- On the homepage, overlay white navigation on the full-height photograph, including the open mobile menu. Show the Grecian wordmark only in the centre of the photo.
- Use the shared header and footer. Keep controls keyboard-accessible and make focus visible.
- On other pages, centre the header wordmark and underline the current section. Collapse site navigation into a menu at 1000px and below.
- Lead the store with a collection photograph. Keep product images square and place variant previews below them.
- Use text links for categories and the same dropdown filters across the catalogue.

## Legacy

- Default theme — light → dark
- Homepage navigation — solid header and second wordmark → transparent overlay
- Site navigation — left-aligned logo → centred wordmark with links on both sides
- Store headings — Book Antiqua → Newsreader
- Body typography — Urbanist → Public Sans
- Category navigation — image circles → text links
- Display font — Nothing You Could Do → Book Antiqua. [Original font file](../public/fonts/NothingYouCouldDo-Regular.woff2)
- Homepage title — live Book Antiqua text → white Grecian wordmark
- Homepage wordmark asset — PNG → outlined SVG
- Store All filters — pill buttons → shared dropdowns
- Page scrollbar — visible → hidden
