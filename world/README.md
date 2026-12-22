# The 3D world

From orbit down into the mountains: `world/index.html`. The finished code is in `js/`, so GitHub Pages needs no build.

| Change | Where |
|---|---|
| Texts, summits, links | `src/places.ts` |
| The 30-second version | `index.html`, `#short` |
| Colours, sizes | `style.css` |

After a change in `src/`: `cd world && npm install && npm run check`, delete the old files in `world/js`, then `npm run build`, and commit `js/`.

- `src/components`, `src/lib/table.ts` and `src/lib/thing.ts` come from ORBIT. Change them there first.
- `data/satellites.json` holds the orbits (CelesTrak, 22 December 2026). After about two weeks the times get rough. Copy new ones from time to time.
- `data/cities.json`: bigger cities from GeoNames (geonames.org, CC BY 4.0), for the satellite countdown.
- `data/davos.bin`: heights of Davos (Mapzen Terrain Tiles on AWS), 641 x 641 points, 20 m apart.
- `data/height.png`, `data/bake.webp`: the invented mountains, computed with ORBIT's `scripts/world`.
