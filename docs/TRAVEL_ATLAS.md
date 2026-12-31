# Travel Atlas content and map conventions

[Documentation index](README.md) · [Design guidelines](DESIGN_GUIDELINES.md#travel-atlas)

The Atlas on `/travel/` uses repository content. Routes and guides live in
[`src/content/atlas/`](../src/content/atlas/). Animals and events share
[`src/data/wildlife.json`](../src/data/wildlife.json).

## Where to edit

| Content | Where to edit |
| --- | --- |
| Existing international, country, regional and stop information panels | In `/admin/` under Atlas International Guide, Atlas Country Guides, Atlas Regional Guides or Atlas Stops |
| Route names, map pins, stop order, transfers and onward connections | JSON files in [`src/content/atlas/routes/`](../src/content/atlas/routes/) |
| New guide and stop records | Add JSON in the matching Atlas content directory |
| Wildlife animals, events and their locations | [`src/data/wildlife.json`](../src/data/wildlife.json) |
| Wildlife photos | [`src/assets/travel/`](../src/assets/travel/) |

The CMS exposes information fields on existing entries and keeps guide IDs and
shared stop names hidden. Route structure, wildlife records, and Atlas entry
creation and deletion are managed in the repo. A photo uploaded through a country
or regional guide goes into `public/atlas-images/`. [CMS config](../public/admin/config.yml)

## Routes

| Level | Role |
| --- | --- |
| International | The order of countries on the trip. The Southeast Asia route derives one overview pin per country from that country’s first stop. |
| National | A country itinerary. It can list stops directly or combine regional routes. |
| Regional | An itinerary within a country. It normally lists its own stops and transfers. |

- Keep each `id` stable. A route’s depth in the `parts` hierarchy determines its level. List child IDs in travel order. A route can have one parent. The hierarchy must be free of cycles. Onward links can loop back.
- Put stops in `points`. Each stop has `name`, `longitude` and `latitude`. Optional `short` is a compact map label, `detail` is an itinerary note, and `experience` is a known Travel experience ID. Use `via` for intermediate map waypoints on the leg **into** that stop.
- Match each non-international stop’s `name` exactly to the `title` in [`stops/`](../src/content/atlas/stops/). Repeated visits share one stop profile. Keep each occurrence in the itinerary when it represents a separate leg or return visit. The map groups repeated pins when both the name and coordinates match.
- Give each adjacent pair of stops one entry in `legs`, shaped as `{ "options": [...] }`. For a national route assembled from regions, use one `joins` group per gap between regions.
- Use `onward.route` for the destination route ID, `onward.label` for its displayed name and `onward.legs` for the transfer options. For the derived international itinerary, each country’s onward connection supplies the leg to the next country. An onward entry with only a label and transfer options appears in the sidebar. The final-stop map card links onward when there’s a destination route ID.
- Give transfer options a `mode` and `label`, with an optional `note` and approximate `duration`. Modes are `bus`, `van`, `train`, `boat`, `plane`, `car` and `scooter`. Spell out mixed connections and border crossings. For example, travel by air from Bangkok to Koh Tao requires a flight to Koh Samui, a pier transfer and a ferry.
- Use **Night bus** for a commonly used overnight service when one is available, **Local bus** for local services, and **Coach** for daytime intercity buses and coaches. Use `bus` as the transport mode for all three labels.
- When verified, store transfer source `label`, `url` and ISO `checked` date. The sidebar displays the source name and date as plain text.

Examples and validation live in the [Malaysia route](../src/content/atlas/routes/malaysia.json),
[Southeast Asia route](../src/content/atlas/routes/southeast-asia.json) and
[route loader](../src/data/travel.ts).

### Guide content

| Level | Information to maintain |
| --- | --- |
| International | Trip rationale, budget range, general safety, safety for women and LGBTQ+ travellers, vaccination planning, practical tips and country advice links. Copy lives in [`international.json`](../src/content/atlas/international.json). |
| National | Time zones, languages, currency, budget, safety, phrases, transport, ride services, tap water, travel notes and links to GOV.UK advice. Add a relevant travel guide and photo where available. |
| Regional | Local budget, safety, transport, ride services and notes. Country details provide shared information such as currency, tap water and phrases. Add local time zone or language overrides, a photo or a guide as needed. |
| Stop | Short description, vibe, budget range and key activities. Add a local drug-law note where relevant. Nearby wildlife is generated from the Atlas. |

- Use integer expenses from 1 to 4. `minimum` is the shoestring end and
  `maximum` is typical backpacker spend at that place. Keep the range in order.
- Describe the experience a traveller can expect, including how safety changes
  between busy tourist areas, nightlife and remote areas. Cover laws where
  relevant. In drug notes, distinguish legal status, penalties, documented
  enforcement and observed availability.
- Verify safety and vaccination information with current official advice.
  National and international panels use the relevant GOV.UK country pages.
  Keep ride-service coverage local and qualify estimated costs and journey times.
- Stop panels show Atlas sites up to 60 km away in the same country, measured
  in a straight line. The list can include events. It includes best-season and
  ethics labels when available, and is generated from the
  [stop endpoint](../src/pages/travel/route-stops.json.ts).

## Wildlife and event records

Each animal or event has a name and one or more sites. Add locations to its
existing record when the same animal or phenomenon is already present. Shared
fields apply across all sites.

| Field | Convention |
| --- | --- |
| `name` | A clear name for the animal or phenomenon. |
| `group` | Broad biological group. Current values are Mammal, Bird, Reptile, Amphibian, Fish, Invertebrate and Protist. The protist entry covers dinoflagellate bioluminescence. |
| `habitat` | Marine, Freshwater, Semi-aquatic or Terrestrial. Match the viewing context for an event. |
| `type` | Broad, useful browsing group, such as Sharks, Wild cats, Birds of prey or Hoofed mammals (even-toed). Keep a small type when it has a clear identity and no natural browsing group. |
| `subtype` | A useful grouping shared by at least two animal entries in a type. Use `null` when there is no useful subtype. Whale sharks are Sharks with a null subtype. Several leopards are Wild cats with the Leopard subtype. |
| `image` | Optional shared image path relative to `src/assets/travel/`. Use one suitable image across the animal’s locations. |
| `sites` | Location records with their own coordinates, country, description, seasonal windows and viewing notes. |

### Photos and map pins

Use a photo that clearly shows the animal or event. Add its path to the shared
`image` field so the map can use it for each of the animal’s locations. You can
omit the field when a suitable photo is unavailable. In that case, the map
automatically uses the animal’s **type icon** on single-location pins. For
example, a shark without a photo uses the Sharks icon. Grouped pins show their
listing count. See the [wildlife symbol preview](../src/assets/travel/wildlife-symbols/preview.svg).

### Widespread animals

- Use one countrywide listing per animal and country when the animal is widely viewable in suitable habitats. Set `countrywide` to `true` and use the country name in both `location` and `country`. Use approximate coordinates near the geographic centre of the country. The map uses them to position the pin and displays **Countrywide** in place of the coordinates.
- Describe where within the country the animal occurs, including major range gaps and habitats visitors can look in. Include useful seasons or times of day when supported. For example, a UK red fox listing can mention towns and countryside, with dusk as a useful time to look. The central pin represents the overall range and is excluded from nearby wildlife results for route stops.
- Keep documented local examples alongside the countrywide pin. Include strongholds, public viewpoints and places with distinct viewing conditions or ethics guidance. For a general park record, explain where visitors can look and that sightings are a matter of chance. A checklist alone does not establish a reliable viewpoint or a peak season. Use specific pins for species restricted to a small part of the country.

### Events and phenomena

- Use the exact `type` value `Events and phenomena`. This group is shown first
  and starts collapsed. Animal types below it are alphabetical.
- Use the affected organisms’ shared group and habitat. Add an existing animal
  subtype only when one clear subtype fits the event. For example, hammerhead
  aggregations use `Hammerhead sharks`. The mixed-species Prek Toal waterbird
  colonies have a null subtype. If a proposed event would require a new group
  or habitat label, check that the label fits all listed sites and appears in the filter.
- Prefer documented, recurring events and established viewing locations.
  Describe what is visible there, such as nesting, an overwintering colony or
  an active migration. Explain how lunar phase, tide, rain, temperature or
  water levels affect timing where relevant. Record lottery, permit, closure
  and guide requirements in the site description.
- Use a public viewing area, trailhead or approximate park pin when the exact
  encounter location moves or is sensitive. Label an approximate pin in the
  description. Avoid publishing the location of a particular nest or roost.

### Site fields and ethics

| Field | Convention |
| --- | --- |
| `location`, `country` | Name the specific site and use consistent Atlas country names. |
| `latitude`, `longitude` | Signed decimal degrees. Verify the location on a map. |
| `countrywide` | Optional. Set to `true` for a countrywide listing and use country-centre coordinates. |
| `description` | What visitors may see in the wild, where to view it, and any local timing or access limits. |
| `possibleMonths`, `bestMonths` | Month numbers from 1 to 12. List the supported window in seasonal order, including across New Year. Every best month must also be possible. Use all 12 for year-round possibilities and `[]` for unspecified timing or an unverified peak. |
| `likelihood` | Use one of the five ratings below, or `null` when unrated. |
| `ethics`, `ethicsNote` | Optional badge and separate Ethics text. Include relevant viewing guidance, including at sites without a badge. |
| `experience`, `links` | Optional known Travel experience ID and a list of `{ "label": "...", "url": "..." }` links. Relevant internal guides are welcome. Add external links only when the site owner explicitly requests them. |

#### Description

Start with what a visitor may see at this site, such as animals feeding,
resting or migrating. Give a practical viewing reference such as a public
trail, hide, headland or boat departure point. Include access details that
affect the visit, such as a permit, a guide requirement or a seasonal closure.
When a park record only confirms presence, describe viewing as opportunistic
if sightings are occasional or the available evidence is limited. Explain
what the pin represents when it marks a visitor area or an approximate
location.

#### Evergreen information

- Write wildlife listings so they stay useful from year to year. Keep lasting
  access rules, wildlife protections and the usual viewing season.
- For restrictions likely to recur, explain when or why they happen and remind
  visitors to check with the relevant park or authority. For example, explain
  that trails can close during the monsoon and ask readers to check seasonal
  access before booking.
- Omit one-off incidents and reopening notices, including any reminder specific
  to that incident. Leave out details that need regular updates, such as exact
  opening hours, annual schedules and prices.
- Use the month fields for the usual viewing season. Keep temporary disruptions
  out of those fields.

#### Viewing months and likelihood

- **Possible months** cover the documented viewing window. For a window that
  crosses New Year, list the months in order, such as `[11, 12, 1, 2]` for
  November through February.
- **Best months** cover a supported peak within the possible months. For the
  example above, use `[12, 1]` if December and January are the best months.
  Empty month arrays display as **Unspecified**.
- **Likelihood** accepts these exact values, from lowest to highest:
  `Very Unlikely`, `Unlikely`, `Reasonable`, `Likely`, and `Very Likely`.
  Rate the chance of a sighting at this location under the viewing conditions
  described. When best months are provided, the popup shows **Likelihood in
  Best Months**. Use `null` when the evidence only confirms presence or is
  otherwise insufficient to rate a sighting. The popup omits the field in
  that case.

#### Ethics

Put wildlife welfare information in `ethicsNote` so it appears under the
separate **Ethics** heading below the description. Give specific guidance
visitors can follow, such as leaving turtles a clear path to the surface or
using a public hide to avoid disturbing resting birds. Set `ethics` when a
warning badge is warranted.

Only list locations where the wildlife experience involves free-ranging animals.
Exclude any experience involving captivity, including zoos, captive-breeding
facilities, and sanctuary or rehabilitation visits that feature animals held
in enclosures. An ethics flag does not make a captive experience eligible.

Use `ethical-concerns` for documented or credible concerns such as crowding,
managed feeding, or practices that vary by operator. Use `unethical` where
harmful viewing practices are well established, such as the provisioned whale
shark encounters in Oslob. Both flags keep the site visible. Name the practice,
its evidence and when it was documented if practices are changing. For elephant
venues, check the specific programme’s riding, bathing, touching, feeding and
restraint rules. Sanctuary branding alone gives little information about
visitor practices. [Ethics definitions](../src/data/wildlifeEthics.ts)

## Research and preview

1. Verify species or event, pin, viewing season and visitor access. Start with the relevant park, wildlife authority, conservation programme or research. Cross-check seasonal and welfare claims when sources disagree or venue practices have changed.
2. Keep unsupported peaks and likelihoods empty. Explain short windows and year-to-year variation in the text. Apply the [evergreen information guidance](#evergreen-information) when reviewing access and visitor details. Record research sources in the internal [wildlife audit](wildlife-audit.csv). Add external links, citations or named source references to published entries only when the site owner explicitly requests them.
3. Run `node --test tests/wildlife.test.mjs` to check the wildlife data, then `npm run build`. The build checks route IDs and connections, transfer alignment, expense ranges, required stop profiles and known wildlife experience IDs. See the [wildlife audit](WILDLIFE_AUDIT.md) for the evidence collected so far and the limits of these checks.
4. Preview `/travel/`. Check route selection, repeat visits, onward links and stop navigation. In Wildlife mode, try the Type, Subtype and month filters, and open the new location popup. Multiple choices within a filter match any selected value. Different filters combine, and the month toggle chooses which season array to search.

The [wildlife loader](../src/data/wildlifeSites.ts) formats seasons and ethics.
The [wildlife endpoint](../src/pages/travel/wildlife.json.ts) generates the map feed
and image variants. The page loads the feed when visitors enter Wildlife mode.

The [wildlife symbol pack](../src/assets/travel/wildlife-symbols/) contains the
individual SVGs, sprite, category manifest, motif descriptions and preview. The
site uses the sprite and exact type names from the manifest. When changing a
symbol or type name, update the source SVG, sprite and manifest together.
