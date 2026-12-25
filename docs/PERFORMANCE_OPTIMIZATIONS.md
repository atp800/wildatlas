# Performance and assets

[Documentation index](README.md) · [Testing](TESTING_GUIDE.md)

## Current implementation

The site generates static Astro pages, with build-managed images in src/assets.
Inspect the relevant route/component when changing image sizes or loading priority.
The former OptimizedImage.astro component referenced in old guides no longer exists.

Urbanist is self-hosted in `public/fonts` with `font-display: swap`. `BaseHead`
preloads the regular Urbanist file. Display titles use Book Antiqua from the
device, with serif fallbacks defined in the shared stylesheet.
All pages load Public Sans locally for navigation. Shopping pages also load
Newsreader for headings. Both fonts come from Fontsource.
[Design guidelines](DESIGN_GUIDELINES.md)

BaseHead defers the Google Tag Manager script until interaction or a timeout after
load. GTMBodyNoScript provides the separate fallback where included. This is a
loading strategy, not a consent-management implementation.

Shared section headings use .page-title and .page-content in src/styles/global.css.
Keep common changes there rather than adding per-page overrides. Responsive media
queries can intentionally override the desktop size.

The shared body layout in global.css uses a column flexbox with a minimum viewport
height (100dvh, with a 100vh fallback). Footer.astro uses an automatic top margin
to keep the footer at the bottom on short pages and after the content on long
pages. Keep this layout shared; no fixed positioning or per-page spacer is needed.

## Light and dark themes

The shared footer has a Dark mode toggle at the far right (on its own right-aligned
row on narrow screens). It is present on shop, cart, product and payment-result
pages as well as the editorial pages. The initial theme is always light;
a visitor's choice is saved locally as wildatlas-theme and takes precedence.

ThemeInit.astro runs in BaseHead before paint to avoid a light flash. It updates
the toggle's pressed state and
synchronises changes between tabs. With blocked storage, toggling still works on
the current page. Without JavaScript the site stays light and the toggle is hidden.

Theme colours live in the data-theme='dark' section of src/styles/global.css.
Component styles use semantic variables with the original light colours as fallbacks.
The document uses --background. The header and store share --header-paper and
--header-ink for their background and text. Set --background to a complete CSS
colour, such as #202622 or rgb(32, 38, 34), just like --footer. Do not use bare
comma-separated numbers for --background; its consumers use var(--background)
directly. The older --gray-* channel variables still use comma-separated numbers
inside rgb(...) and have a different format.

Keep body colours in global.css. On the homepage the transparent header overlays
the full-height photograph without taking up space in the page layout.
Keep photo overlays and button text legible; do not invert photographs to create
dark mode. This theme applies to the website, not Stripe's hosted checkout or the
separate CMS interface.

## Images

Prefer the existing Astro image pipeline for source assets. Supply useful alt text
and appropriate dimensions/loading behaviour; inspect the rendered result rather
than assuming every image is optimised automatically.

npm run optimize-images is an optional legacy Sharp script. It scans public
recursively and writes WebP/resized files beside the originals. It can reprocess
generated JPEG variants on subsequent runs and also reaches download files/icons.
Review its input scope and generated changes before using it. Do not make repeated
build:optimized runs the standard deploy workflow; use npm run build.

## Measuring changes

Use the [testing guide](TESTING_GUIDE.md). There is no maintained current Lighthouse
baseline in this repository. The [archived performance notes](archive/performance-notes.md)
contain historical estimates, not verified present-day scores or guaranteed savings.

Measure before and after under the same conditions, and inspect image transfer
sizes, layout shifts, font loading and third-party requests. Do not optimise by
removing essential checkout, accessibility or tracking behaviour without checking it.
