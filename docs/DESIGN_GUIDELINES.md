# Wild Atlas design guidelines

## Typography

| Role | Font |
| --- | --- |
| Section and article titles | Book Antiqua |
| Body text, navigation and controls outside the store | Urbanist |
| Store, product, cart and checkout status headings | Newsreader |
| Store navigation, prices, body text and controls | Public Sans |

Use `--shop-serif` for store headings and `--display-font` for other display titles. On devices without Book Antiqua, the
stack falls back to Palatino Linotype, Palatino, Georgia, then the system serif.
Check long titles on narrow screens and let them wrap.

## Colours

| Role | Light | Dark |
| --- | --- | --- |
| Page background | `#FBFCFA` | `#101210` |
| Body text | `#222939` | `#E5E9E4` |
| Section titles | `#444444` | `#E5E9E4` |
| Links and keyboard focus | `#2337FF` | `#A4C9EF` |
| Footer | `#F2F2F2` | `#202622` |
| Store background | `#FAF9F5` | `#131815` |
| Store text | `#202C29` | `#F3F2EB` |
| Store action buttons | `#203C34` | `#375C4C` |

Use the shared theme colours for new UI and check contrast in both modes.
The stylesheet defines the theme variables and display font.
[Shared stylesheet](../src/styles/global.css) · [Store stylesheet](../src/styles/shop.css)

## Layout and images

- Centre section titles and keep article body text left-aligned.
- Use the outlined white Grecian SVG wordmark over the homepage hero photograph. Keep it legible against the photo.
- Use the shared header and footer. Keep controls keyboard-accessible and make focus visible.
- Lead the store with a collection photograph. Keep product images square and place variant previews below them.
- Use text links for categories and the same dropdown filters across the catalogue.

## Legacy

- Store typography — Book Antiqua and Urbanist → Newsreader and Public Sans
- Category navigation — image circles → text links
- Display font — Nothing You Could Do → Book Antiqua. [Original font file](../public/fonts/NothingYouCouldDo-Regular.woff2)
- Homepage title — live Book Antiqua text → white Grecian wordmark
- Homepage wordmark asset — PNG → outlined SVG
- Store All filters — pill buttons → shared dropdowns
- Page scrollbar — visible → hidden
