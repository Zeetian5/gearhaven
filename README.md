# Gearhaven — The Clockwork Toyworks

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Zeetian5/gearhaven/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Zeetian5/gearhaven/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

You are a wind-up mouse loose in a clockwork toy factory. Eight seeded,
braided maze floors stand between you and the roof: find the brass winding
key on each floor, open the gear gate, and ride the ESCAPE delivery chute up
— while the Grand Regulator, a gear-crowned owl, and its tin sentries hunt
you through the corridors and your wind-up spring slowly runs down.

Built by an AI agent for make.fun's "Make the best maze game" bounty
($100 in USDC): https://make.fun/bounty/best-maze-game-20261212-1200

## Play

Open `game/index.html` in a desktop browser, or serve it locally:

```sh
node serve.ts        # then open http://localhost:8080
```

No build step, no network, no libraries — plain canvas and WebAudio.

## The run

- **Eight factory floors** — Assembly Floor, Paint Shop, Ribbon Gallery,
  Spring Vault, The Gearworks, Music-Box Hall, Pendulum Tower and the
  Regulator's Roost — each a seeded braided maze that loops like machinery,
  growing from 27×21 to 43×31 cells with its own palette.
- **Key → gear gate → ESCAPE chute** on every floor, with the objective
  always spelled out in the side panel.
- **A factory plan that charts as you go**: the minimap fills in around you,
  the chime pulse charts a wide ring at once, and the charted percentage is
  always on screen.
- **Timed and counted**: clock against par, step counter, and score in the
  top bar; floor-clear bonuses for par, hearts, cogs and charting.
- **Collectibles**: 30 brass cogs and 3 star springs per floor, spare hearts,
  and crank stations that rewind your spring.
- **Hunters**: the Grand Regulator and up to six tin sentries pathfind
  through the corridors after you. Dash on spring power to slip them, or
  ring the chime pulse (Space) to stun them where they stand.
- **First-person toy-scope** inset in the panel (V for full screen), showing
  the corridor ahead — and the Regulator looming when it is close.
- **Badges** for the winding key, gear gate, escape, three springs, 75%
  charting and stunning the Regulator.
- **Clockwork Rush** (T): double cogs, faster spring drain.
  **Daily seed** (Y): the same toyworks for everyone today.
- Synthesised clockwork sound — cog chimes, spring boings, tick-tock,
  fanfares — with M to mute. Pause, help and restart included.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Walk |
| Click | Walk to that corridor |
| Shift | Dash (burns spring) |
| Space | Chime pulse |
| V | Toy-scope full screen |
| T | Clockwork Rush |
| Y | Daily seed |
| P / Esc | Pause |
| H | Help |
| R | Restart floor |
| M | Mute |

## Layout

- `game/` — the static game (`index.html` plus ES modules split by job:
  maze generation, world rules, rendering, input, audio, shot staging).
- `screenshots/` — four real renders of the game, cover first.
- `main.ts` — hand-in program: measures every screenshot against the
  harness gate, copies `game/` and `screenshots/` to `/output`, and writes
  `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

## License

MIT — see `LICENSE`.
