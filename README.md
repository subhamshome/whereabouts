# Whereabouts

A geography practice game. You see a country's outline, its flag, or both, and name the country, its capital, or both. It covers 250 places: countries, disputed or partly recognised places, and territories.

**Play it:** [whereabouts.subhamshome.com](https://whereabouts.subhamshome.com)

Everything runs in the browser. There is no server and no database.

## Run it

You need [Node.js](https://nodejs.org) 20.19 or newer.

```bash
npm install      # first time only
npm run dev      # starts the game at http://localhost:5173
```

Other commands:

```bash
npm test         # run the tests
npm run build    # build the static site into dist/
npm run preview  # serve the built site locally
```

## How to play

On the home page you choose:

| Setting | Options |
|---|---|
| You see | Outline, Flag, or Both |
| You name | Country, Capital, or Both |
| You answer by | Typing or Choosing (four options) |
| Where | Any mix of regions (empty means all) |
| Include | Countries (ticked by default), disputed or partly recognised places, territories and regions |

While you play:

- Press **Enter** to check an answer and **Enter** again for the next question.
- The clock in the top bar counts the time you spend answering. **Pause** stops it and hides the question, and it also pauses by itself if you switch to another tab or app. Time on the answer screen is not counted. This works the same in the daily challenge and in free play.
- **Hint** shows the first letter of each word, and halves the points for that question.
- **Skip** counts as missed.
- **Show location** opens a small globe under the picture with the place marked in gold. **Hide location** closes it. It is free: it does not change your points. Zoom it with the + and − buttons, the mouse wheel or a pinch, turn it by dragging or with the arrow keys, and press **Reset** to return to the start. Zooming in past 4x loads more detailed coastlines.
- Typing forgives small typos in long names and ignores case, accents and punctuation. Short names such as Mali, Chad and Oman must be exact.
- If your answer is a near miss, the game asks **Did you mean …?** before marking it wrong. Click the gold name to fix the spelling, then press Check. Checking the same text again counts it as you typed it. Suggestions come from every country's names, so they never give away the answer. Common alternate names work too (Ivory Coast, Czech Republic, Burma, UK).
- Countries with several capitals accept any of them, for example Sucre and La Paz for Bolivia.

**Daily challenge.** The home page has three daily sets of ten (outline, flag, and outline with flag), the same for everyone each day (chosen from the date, so no server is needed). Your result is saved, you can share it as a row of coloured squares, and playing on consecutive days builds a daily streak. Green is right, yellow is right with a hint, red is missed.

**Streaks.** Your best run of correct answers and your best score for each set of settings are remembered, and the results page says when you beat one. These are saved in the browser only, so they are per device and are lost if site data is cleared. The settings you pick on the home page are saved too, so they are there next time. If you have the game open in two tabs, each one picks up the other's results.

**On a phone.** The layout switches to one column, buttons and options get touch-sized, the picture is kept short so the answer box stays visible above the keyboard, and Start stays at the bottom of the home page.

The results page has a **How it went** section: total time, average per question, fastest and slowest place, average time when right versus missed, hints and skips, a bar for the time on each question, and right answers and average time by region. The home page also shows a lifetime line (answers, share right, average time) and your daily times. Like the other stats, these live in the browser only.

At the end you can replay only the places you missed, play again with the same settings, or go Home.

## License

Code is MIT licensed; see [LICENSE](LICENSE). The data in `src/data/` and the flags in `public/flags/` keep their original licences; see [DATA_CREDITS.md](DATA_CREDITS.md).

The Bricolage Grotesque font is served from this site (via the `@fontsource-variable/bricolage-grotesque` package) under the SIL Open Font License, so visitors' browsers do not contact Google.

## Putting it online

The build is a folder of static files, so any static host works. The game is hosted on Netlify at [whereabouts.subhamshome.com](https://whereabouts.subhamshome.com), deployed from this GitHub repository.

**Netlify** (free plan):
1. Push the project to a GitHub repository (public or private).
2. In Netlify choose **Add new project, Import from Git**, pick GitHub, and select the repository. If the repository is private, Netlify asks permission to see your private repositories the first time.
3. Set Build command `npm run build` and Publish directory `dist`.
4. Deploy. Each push to `main` redeploys. If a build fails on the Node version, set the environment variable `NODE_VERSION` to `20`.

To spend fewer deploys, Netlify's production branch is `release`, not `main`. Push to `main` as often as you like (nothing deploys), and when you want friends to see the changes run:

```bash
npm run release   # tests, pushes main, and moves release to it
```

A site made by dragging the `dist` folder onto Netlify cannot be linked to Git later, so use **Import from Git** from the start.

Before you share the link, read [DATA_CREDITS.md](DATA_CREDITS.md). The map data comes from Eurostat GISCO, geoBoundaries and Natural Earth, and the names and capitals from mledoze/countries. Some of these ask for attribution, and the ODbL data asks for share-alike. The page already shows a credit line.

The page itself is about 0.4 MB (130 KB compressed) and shows at once. The country outlines are a separate file of about 1.5 MB (770 KB compressed) that loads right after, so the Start button reads "Loading maps…" for a moment on a slow connection.

## How it is built

```
src/
  game/         answer matching, deck building, scoring (plain JavaScript, tested)
  components/   Setup, Play, Question, Outline, Locator, Results
  data/         countries.json: names, capitals and flags for all 250 places
                outlines.json: their outlines, packed (see data-build/pack_outlines.py); outlines.js unpacks them
public/flags/   one SVG flag per place
data-build/     Python scripts that build countries.json, outlines.json and the flags
```

- Each outline is drawn with its own projection (a conic projection fitted to the country, or a polar view near the poles), so shapes keep their true proportions.
- Outlines come from Eurostat GISCO first, then geoBoundaries, then Natural Earth. The first source that passes sanity checks is used, and `countries.json` records which one in `outlineSource`. Three places (Bouvet Island, Saint Martin, Sint Maarten) have outlines prepared from OpenStreetMap in `data-build/osm/`, because every bulk dataset gives them only a few dozen points. `data-build/split_island.py` splits the island of Saint Martin along its border. India is drawn from Natural Earth, because Eurostat's data leaves Jammu and Kashmir out. The USA is drawn with Alaska and Hawaii as insets. Places under a degree wide (Singapore, Gibraltar, Nauru and so on) try geoBoundaries first, because GISCO is too coarse for them.

## Rebuilding the data

You only need this to change the data. `src/data/countries.json`, `src/data/outlines.json` and `public/flags/` are already built and committed.

The script uses only the Python 3 standard library and needs the raw files below. Put each in a new empty folder, and run Python with `-I`:

```bash
python3 -I data-build/build_countries.py RAW_DIR . GEOBOUNDARIES_DIR GISCO_FILE FLAGS_DIR
```

- `RAW_DIR` holds:
  - `ne_10m_units.geojson` from Natural Earth `ne_10m_admin_0_map_units`
  - `ne_10m.geojson` from Natural Earth `ne_10m_admin_0_countries`
  - `countries.json` from [mledoze/countries](https://github.com/mledoze/countries)
- `GEOBOUNDARIES_DIR` is optional. It holds `all.json` (the geoBoundaries gbOpen ADM0 catalogue), `files/<ISO3>.geojson` (simplified shapes) and, optionally, `full/<ISO3>.geojson` (full-resolution shapes).
- `GISCO_FILE` is optional. It is Eurostat's `CNTR_RG_01M_2020_4326.geojson`.

The script also rewrites `DATA_CREDITS.md`. Flags come from the optional fifth argument, the `svg/` folder of [hampusborgos/country-flags](https://github.com/hampusborgos/country-flags) (Wikimedia Commons flags in their real proportions, public domain).

To change which names and capitals are accepted, edit the `ALIASES`, `CAPITAL_ALIASES` and `MULTI_CAPITALS` tables at the top of the script and rebuild. [data-build/names_review.txt](data-build/names_review.txt) lists what is accepted for each place.
