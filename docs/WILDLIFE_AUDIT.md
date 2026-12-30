# Wildlife map review, 30 December 2026

The [location register](wildlife-audit.csv) covers 3,066 active listings for 720 animals
and events. The last 25 rows record exclusions. This is a snapshot of the review,
not a live feed or a certification of every claim.

## What changed

- Reviewed the 1,411 listings that previously had search leads alone. Of these,
  1,147 have regional species matches and 264 have targeted references. Some
  references explain uncertainty or cover only part of a listing.
- Moved the superb lyrebird example from the Otways to
  [Tarra-Bulga National Park](https://www.parks.vic.gov.au/places-to-see/parks/tarra-bulga-national-park/).
  Updated the [Adams River sockeye viewing window](https://www.shuswaptourism.ca/witness-the-sockeye-salmon-run-at-tsutswecw-provincial-park/)
  and removed unsupported timing or likelihood estimates, including for
  Japanese spider crabs in Suruga Bay and flying fish off São Miguel.

- Kept 22 countrywide listings alongside the named examples. The register distinguishes
  the 91 local examples restored from the earlier map from the 99 kept alongside the
  five new countrywide listings. Each has its own local coordinates.
- Excluded 24 visits focused on captive animals under the [free-ranging wildlife rule](TRAVEL_ATLAS.md#ethics).
  The Sydney bluebottle record was also removed from the Atlantic Portuguese man
  o’ war listing. See [UNSW Bluebottle Watch](https://www.unsw.edu.au/science/our-schools/bees/our-research/bluebottlewatch).
- Replaced four captive viewing opportunities with wild locations. Moved the two
  Amazon milk frog entries to documented areas in French Guiana. See the
  [Guiana Amazonian Park species records](https://biodiversite.parc-amazonien-guyane.fr/espece/436891).
  Corrected the manatee at Flamingo to the [Florida subspecies](https://www.fws.gov/species/florida-manatee-trichechus-manatus-latirostris).
  Moved the spotted garden eel example to the [Dauin coast](https://www.padi.com/dive-site/philippines/dauin-coast/).
  [FishBase](https://www.fishbase.se/FieldGuide/FieldGuideSummary.php?c_code=608&genusname=Heteroconger&print=1&speciesname=hassi)
  records this species in the area. The [Eilat study](https://link.springer.com/article/10.1007/s44353-025-00043-1)
  concerns a different species.
- Separated welfare guidance from viewing descriptions, clarified approximate pins
  and removed unsupported ratings and seasons where identified. At Mispillion
  Harbor the map gives the usual May and June spawning window and the tidal
  conditions that favour sightings. See [Delaware’s viewing guide](https://dnrec.delaware.gov/fish-wildlife/fishing/research/horseshoe-crab-viewing/).
- Replaced dated visitor notices with reminders about recurring restrictions.
  Examples include the monsoon at Gir, nesting eiders at Illugastaðir and
  [spring access at Waunita](https://cpw.state.co.us/state-wildlife-areas/waunita-watchable-wildlife-area).
  Historical survey dates remain where they explain how old or isolated a record is.

## How to use the register

Filter by **Review**. This column records the action taken, not a confidence grade.
**Screened** includes unchanged rows. For replacements and moves, check **Previous
listing**. There is one row per animal and site, so several species can share a park
or a source. Month numbers run from January (1) through December (12). Empty timing
and rating fields mean unspecified. Multiple URLs in a cell are separated by ` | `.

- **Presence match** includes 1,123 matches to park or regional lists and 209 to
  SafariBookings wildlife guides. The lists comprise 502 US National Park Service,
  267 South African National Parks, 182 Queensland and 172 Thai National Parks
  matches. Thai National Parks is an independent guide. Matches use common or
  scientific names. A park record may be historical or cover a much larger area
  than visitors can access.
- **Further references** collects targeted research, including sources for changes
  and national ranges. Each source has a limited scope. For example, a park map
  may support an entrance location without establishing any sightings.
- **Claim checked** identifies the scope of the follow-up review for 451 rows.
  A locality record can be an observation, a research study or a visitor
  account. Multiple websites sometimes reproduce the same observation.
- **Page text matches only** lists additional pages where the animal name or a
  variant occurs near a location term. **Month ranges in matched pages** records
  a date range appearing on a page that coincides with a window on the map,
  including pages now listed under Further references. Both are automated
  research leads. For example, the dates can describe rainfall or another
  animal on the page. Check the surrounding text before relying on them.
- **Lead only** columns contain search results for follow-up. A name and place match
  means a result mentioned the animal or event name and a location word. These
  can refer to different parts of a page or similarly named places. Search results
  can be stale or unrelated. Do not cite them without checking the underlying page.
- **Natural Earth land polygon** compares each pin against the
  [1:10m map units](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_admin_0_map_units.geojson).
  This screens for gross positioning errors. It cannot validate a trailhead,
  boat route or viewpoint. Coastlines, river borders and overseas territories
  can give different names or no land match.

## Regional observation checks

The [GBIF occurrence search](https://techdocs.gbif.org/en/openapi/v1/occurrence)
links in the register reproduce live queries. Results can change. The search
used human observations marked present in 2016–2026 with no flagged geospatial
issue. The boxes extend approximately 7 km or 17 km north, south, east and west
of each pin. They may cross borders, park boundaries and coastlines.

- **GBIF regional** means the returned sample species matched the searched
  binomial and the species facet had one key. Of 1,147 matches, 73 had records
  in only one year. The search checks species names only. Subspecies, wild
  status, observer identification, seasonal patterns and visitor access need
  separate checks. The results may include captive animals.
- **GBIF no records** (153), **GBIF check taxonomy** (74) and **GBIF context
  only** (28) retain the query in **Search lead only**. Use **Further references**
  and **Claim checked** for the separate research. An empty result cannot rule
  out a species. A related taxon or individual animal cannot establish a
  particular migration, gathering or other event.
- Nine listings used targeted references alone, including the replacement
  lyrebird pin. The old Otways query does not describe the new location.

## Outstanding checks

1. Prioritise records with uncertain identifications or only regional evidence.
   Examples include flying fish off São Miguel and saltwater crocodiles at Yala.
   Confirm local species or event records and public access. For GBIF matches,
   check the underlying observations against independent local sources.
2. Verify the precise map reference, access conditions, operating season and
   restrictions against the local authority. Record recurring restrictions and
   operator practices. Omit one-off disruptions from the map.
3. Check month windows and likelihoods against local observations. A range map,
   trip report or checklist alone cannot validate them. Confirm welfare claims
   separately, especially feeding, handling, proximity rules and breeding sites.

Run `node --test tests/wildlife.test.mjs` and `npm run build` after changes.
The tests check field consistency, taxonomy, assets, duplicate pins within an
animal, countrywide centres and seasonal ordering. They cannot establish the
biological accuracy or currency of the underlying facts.
