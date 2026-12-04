# Graha Live

A live sidereal (Lahiri) sky: North Indian chart, moving sky wheel, graha positions, panchang, day timings (Rahu Kaal, Abhijit and more), upcoming sign changes and stations, plus personal birth-chart, transit and synastry pages.

**Live site:** https://clearhead26.github.io/Graha-Live/

Everything is calculated in the browser. There is no server or data feed.

- Planet positions: [Astronomy Engine](https://github.com/cosinekitty/astronomy) (MIT licence, Don Cross), with the Lahiri (Chitrapaksha) ayanamsa.
- City coordinates: GeoNames (geonames.org), CC BY 4.0.
- People added with the **+** tab are saved only in the visitor's own browser (localStorage), never uploaded.

## Files

| File | What it does |
| --- | --- |
| `index.html` | The page and its styles |
| `dash-shim.js` | Loads the reference data and runs the page's drawings |
| `astronomy.js` | Astronomy Engine 2.1.19 browser build |
| `engine.js` | Sidereal positions, lagna, panchang, ingress and station searches |
| `natal.js` | Birth charts, Vimshottari dasha, ashtakavarga, Saturn cycles |
| `app.js` | The "sky now" page |
| `person.js` | Birth chart, transits and synastry pages |
| `vedic-reference.json` | Rashis, nakshatras, grahas, panchang names, ashtakavarga rules, cities |
