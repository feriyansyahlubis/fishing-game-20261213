# LANTERN TIDE

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/feriyansyahlubis/fishing-game-20261213/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/feriyansyahlubis/fishing-game-20261213/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

A complete, original fishing game for the desktop browser. Cast from a
lantern-lit pier at dusk, read the four depth zones of a cross-section sea,
and land nine species — from the common Ember Sprat to the golden Moon
Lantern Koi that haunts the abyss after dark.

![LANTERN TIDE — legendary catch](screenshots/01-legendary-catch.jpg)

## How to play

Open `game/index.html` in a desktop browser. No network, no build step,
no dependencies — every fish, wave and sound is drawn or synthesized in code.

- **Aim** — mouse or ← → sets the rod angle; the dotted line previews the cast
- **Cast** — hold SPACE / mouse to charge the power meter, release to let it fly
- **Jig** — W/S raises and drops the lure, A/D drifts it; match the fish's depth zone
- **Bite** — when “!” flashes, press SPACE instantly: a **perfect hook**
  (first slice of the bite window) pays +15% and starts the fight closer
- **Reel** — hold to reel in, **release during the surge** or the line snaps
- **Combo** — consecutive landed fish stack +8% value each (max +40%);
  a snapped line or a shaken hook breaks the streak
- **Shop** — after 8 casts, spend the day's coins on rod, reel, lure and line (keys 1–4)

Each day rolls a quest and weather that changes how the day plays: a sea
breeze bends casts and drifts the lure, warm rain lifts fish toward the
surface, lantern mist hides the species labels for +10% value, and calm
glass widens the perfect-hook window. The light cycles dusk → night →
dawn → day; every species bites best in its favourite phase. A collection
bestiary tracks all nine species with best weights, and progress,
upgrades, collection and best score persist in `localStorage`. P pauses,
M mutes, R restarts, H shows help.

## What's inside

- `game/index.html` + `game/style.css` — page shell and toolbar
- `game/js/species.js` — nine species, depth zones, weather, tackle shop, quests
- `game/js/audio.js` — WebAudio synthesis: waves, gulls, splashes, reel clicks, fanfares
- `game/js/art.js` — canvas art: sky palettes, pier, angler, fish, sea
- `game/js/game.js` — state machine, fishing loop, perfect-hook/combo skill layer, collection bestiary, tension reel minigame, HUD
- `screenshots/` — four 1280×480 renders of the game (`#shot1`–`#shot4` states)
- `main.ts` — Node 22 entry program: copies `game/` + `screenshots/` to
  `/output` deterministically and writes `dossier.json` via `vendor/makefun-game.ts`

Run the entry program with:

```sh
node main.ts            # writes /output
node main.ts ./out      # or any directory
```

## License

MIT — see [LICENSE](LICENSE).
