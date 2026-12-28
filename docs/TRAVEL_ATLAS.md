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

### Widespread animals

- Use a country-level range note for animals found across much of a country. Describe the habitats where visitors might encounter them and any useful time-of-day guidance. UK red foxes are an example.
- Add a map pin when there is a well-documented public viewing spot worth visiting. A country centroid gives visitors no useful destination.
- When country-level range notes are supported, surface them through the Country filter. The current wildlife data uses site records with coordinates, so range notes without pins need separate support.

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
| `description` | What visitors may see in the wild, where to view it, and any local timing or access limits. |
| `possibleMonths`, `bestMonths` | Month numbers from 1 to 12. List the supported window in seasonal order, including across New Year. Every best month must also be possible. Use all 12 for year-round possibilities and `[]` for unspecified timing or an unverified peak. |
| `likelihood` | Very Unlikely, Unlikely, Reasonable, Likely or Very Likely. Use `null` when unrated. The popup omits an unrated likelihood. |
| `ethics`, `ethicsNote` | Optional flag and plain-language explanation. Include relevant viewing guidance, including at unflagged sites. |
| `experience`, `links` | Optional known Travel experience ID and a list of `{ "label": "...", "url": "..." }` links. Relevant internal guides are welcome. Leave third-party links for the site owner to verify and add. |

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
2. Keep unsupported peaks and likelihoods empty. Explain short windows and year-to-year variation in the text. Collect source URLs for review while keeping third-party wildlife links out of the published entries until the owner approves them.
3. Run `npm run build`. The build checks route IDs and connections, transfer alignment, expense ranges, required stop profiles and known wildlife experience IDs. Review month arrays and taxonomy assignments when changing wildlife records.
4. Preview `/travel/`. Check route selection, repeat visits, onward links and stop navigation. In Wildlife mode, try the Type, Subtype and month filters, and open the new location popup. Multiple choices within a filter match any selected value. Different filters combine, and the month toggle chooses which season array to search.

The [wildlife loader](../src/data/wildlifeSites.ts) formats seasons and ethics.
The [wildlife endpoint](../src/pages/travel/wildlife.json.ts) generates the map feed
and image variants. The page loads the feed when visitors enter Wildlife mode.

The [wildlife symbol pack](../src/assets/travel/wildlife-symbols/) contains the
individual SVGs, sprite, category manifest, motif descriptions and preview. The
site uses the sprite and exact type names from the manifest. When changing a
symbol or type name, update the source SVG, sprite and manifest together.
