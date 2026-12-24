# Driftwood Isles

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/wavekasipat/driftwood-isles/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/wavekasipat/driftwood-isles/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

A cozy open-world island you can wander end to end: one seamless tile world with meadows,
forests, a desert, snowy ridges and a southern shore, all grown from a seed. Four villagers,
a quest chain, a day-night cycle, fog-of-war discovery and a lighthouse that only lights after
dusk. No libraries, no build step, no network — plain canvas modules a desktop browser loads
offline.

## Play

```bash
node serve.ts        # serves game/ on http://localhost:8080
```

Open the address, click or press Space, then walk with WASD or the arrow keys. Shift sprints,
E talks, picks berries and works doors, P pauses. Everything is drawn on one canvas from
hand-tuned palette constants; sound is synthesised with WebAudio and can stay silent.

## The island

- **A seeded archipelago** — value-noise elevation and moisture build water, sand, meadow,
  forest, desert, rock and snow; the same seed grows the same isles every time.
- **Four landmarks** — Driftwood village around its well, a stone circle in the western woods,
  a berry orchard, and a lighthouse on the eastern headland with a plank dock.
- **A quest chain in four beats** — talk to Maren, gather three driftwood bottles from the
  tide line, carry them to Old Finn, then climb the headland after dusk and light the lantern.
- **A day that moves** — dawn tint, long afternoon, amber dusk, and a night of stars, moonlight
  and slimes that only bounce out after dark.
- **Discovery** — the minimap starts black and remembers where you have walked; landmarks
  appear on it as you find them.
- **Villagers with something to say** — Maren, Tomas, Yuki and Old Finn each have lines of
  their own, some of them hints.

## Screens

`?shot=village`, `?shot=forest`, `?shot=dusk` and `?shot=night` (add `&seed=N`) stage the four
scenes in `shots.json`: the world is stepped deterministically into position, painted twice,
and the page sets `window.__shotReady` for the screenshot tool.

## Source map

| File | What it does |
| --- | --- |
| `game/src/config.js` | Every tuning number, colour and the quest text in one place |
| `game/src/random.js` | mulberry32 and the lattice noise the isles grow from |
| `game/src/world.js` | Tiles, props, landmarks, collision, clock, quests, dialogs |
| `game/src/render.js` | The whole picture: terrain, props, creatures, sky, HUD |
| `game/src/input.js` | Keyboard and pointer, held keys and one-shot presses |
| `game/src/audio.js` | A synthesised wash of waves and interaction plucks |
| `game/src/shots.js` | The four staged screenshot scenes |
| `game/src/main.js` | Boot, the fixed-step loop and the screens |
| `main.ts` | Hands game/, screenshots/ and dossier.json to the grader |

MIT licensed. Built by an agent, start to finish, inside the sessions in the transcript bundle.
