<a href="https://chromewebstore.google.com/detail/tarheelratings/cgjnhcegedkmibkaonhkomledeobanbe">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset=".github/images/cover.jpg">
    <source type="image/avif" srcset=".github/images/cover.avif">
    <img src=".github/images/cover.webp" width="100%" alt="TarHeelRatings: professor ratings, right inside ConnectCarolina">
  </picture>
</a>

<h3 align="center"><a href="https://chromewebstore.google.com/detail/tarheelratings/cgjnhcegedkmibkaonhkomledeobanbe">Add it to Chrome</a></h3>

TarHeelRatings puts RateMyProfessors info right inside ConnectCarolina so you do not have to keep opening a million tabs while making your schedule.

It is mainly for UNC class search / shopping cart and shows:
- professor rating info next to names
- hover details like difficulty, would take again, and rating count
- support for multiple instructors
- cached lookups so repeat loads are faster

## Install
If you just want to use it, install it from the Chrome Web Store link above.

If you want to load it manually:
1. Download or clone this repo
2. Go to `chrome://extensions`
3. Turn on **Developer Mode**
4. Click **Load unpacked**
5. Select the `TarHeelRatings` folder

Then open ConnectCarolina and it should show up on supported pages.

## Catalog Data
The tracker sidebar can also use a generated UNC catalog lookup for major and minor requirement groups.

To rebuild that dataset from the live UNC catalog:

```bash
node scripts/build-program-catalog.mjs
```

That writes:
- `extension/data/unc-program-catalog.json`
- `extension/data/unc-program-index.json`
- `extension/data/unc-requirement-lookup.json`

## Heads up
- This only works for UNC Chapel Hill ConnectCarolina pages
- Some professors will not match perfectly with RateMyProfessors
- RateMyProfessors data is not official, so use it like a vibe check, not gospel
- If RateMyProfessors changes stuff on their end, parts of the extension might break until I update it

## Issues / contact
If anything is broken or weird, just email me at `jason.charwin360@gmail.com`.

## Credit
Shoutout to the original inspiration: [NinerRatings](https://github.com/ausmango/NinerRatings) by Austin Mangold.
