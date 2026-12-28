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

## Travel Atlas

| Role | Style |
| --- | --- |
| Route and stop lists, wildlife names, white map-card titles and route popup section headings | Public Sans |
| Selected route heading beside the information icon, popup window titles, wildlife location and coordinates inside the popup | Book Antiqua |
| Southeast Asia label in the route browser | Existing uppercase label styling |

- Keep the map palette consistent across light and dark themes. Use warm gold for route pins and an off-white background for the selected map card. Keep the card readable at mobile widths and reserve map space above it for pins.
- Opening a route fits it on the map and opens its numbered stops in the sidebar. Use the target icon to centre a stop, the information icon beside the route title for the full guide, and an inline disclosure for each transfer leg. Give transport options equal visual weight.
- The white route card shows a route overview or the selected stop. Clicking empty map space clears the stop selection. Use the high-contrast expand icon for the full guide, previous and next arrows for stops, and the onward action at the last stop when a linked route follows. Stop popups also let visitors move between stops.
- International, national and regional cards show the description, expense and general safety. Add time zone and languages at national and regional levels, and currency at national level. Stop cards show description, vibe and expense.
- In Wildlife mode, put the collapsed **Events and phenomena** group first. Selecting a sidebar location centres the map and shows the white card. The map pin or card opens the full location popup.
- Use the 48 × 48 outline symbols for wildlife type headings and single-location pins without photos. The symbols inherit the current text colour. Grouped pins keep their counts, and the Events and phenomena heading uses the calendar icon. [Wildlife symbol preview](../src/assets/travel/wildlife-symbols/preview.svg)
- Keep the wildlife location name and smaller muted coordinates on the same heading row. Use red for **Unethical** and amber for **Ethical concerns**, with a text label in the popup and an accessible explanation in the sidebar.
- Keep route information panels easy to scan. Use labelled icons for time zone, languages, currency and travel expense, with section cards for safety and practical details.

[Atlas stylesheet](../src/styles/travel.css) · [Atlas icons](../src/components/TravelIcon.astro) · [Atlas content conventions](TRAVEL_ATLAS.md)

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
- Atlas itinerary — popup → inline sidebar
- Atlas route card on route selection — first stop → route overview
- Atlas wildlife categories — many narrow types → broader types and shared subtypes
- Atlas event type — Event → Events and phenomena at the top of the Wildlife list
