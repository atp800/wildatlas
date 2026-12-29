# Wildlife map review, 29 December 2026

The [location register](wildlife-audit.csv) covers 3,066 active listings for 720 animals
and events. The last 25 rows record exclusions. This is a snapshot of the review,
not a live feed or a certification of every claim.

## What changed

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

- **Presence match** records 1,123 matches to park or regional lists and 209 to
  SafariBookings wildlife guides. The lists comprise 502 US National Park Service,
  267 South African National Parks, 182 Queensland and 172 Thai National Parks
  matches. Thai National Parks is an independent guide. Matches use common or
  scientific names. A park record may be historical or cover a much larger area
  than visitors can access.
- **Further references** collects targeted research, including sources for changes
  and national ranges. Each source has a limited scope. For example, a park map
  may support an entrance location without establishing any sightings.
- **Claim checked** identifies the scope of the follow-up review for 187 rows.
  It includes 146 checks of published accounts at the site or in the surrounding
  area. A locality record can be an observation, a research study or a visitor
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

## Outstanding checks

1. Prioritise the 1,411 active rows where **Presence URL** and **Further references**
   are both empty. These have search leads only. Confirm the species or event at the
   named place, including any recent taxonomic changes. Check that visitors
   can observe free-ranging animals from a permitted public area.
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
