# Design: Before morning

It gets lighter, one night at a time. The sun sets while she answers. Each night the horizon is a little lighter, and night seven is morning.

## Color

All values are at the top of `public/style.css`. Each color has one job.

- Peach (`--accent`) means light: lit windows, the nights she has heard, and the one button to press. Never use it for text or decoration.
- `dusk0` to `dusk2`: the sky for each question. `n0` to `n7`: the sky after that many nights.
- Text on the sky needs 4.5:1 on the pixels behind it. Night 7 with a long text is the hardest case.

## Type

Newsreader Italic for her words and the headline only. The system font for everything she reads or presses.

## Motion: her finger is fast, the room is slow

| Token | Time | Used for |
| --- | --- | --- |
| `--press` | 120 ms | A button shrinks to 97% |
| `--quick` | 180 ms | Color changes, play to pause |
| swap (`app.js`) | 120 ms out, 260 ms in | One question to the next |
| `--sheet` | 480 ms up, 240 ms down | The offer |
| `--glow` | 900 ms | Her words appear, the ground moves |
| `--settle` | 1.2 s | A new sky, a window goes dark |
| `--quiet` | 2.6 s | Silence between the goodnight and the price |
| climb (`app.js`) | 6 s | The horizon on the first play of a night |

1. Controls never wait for the room.
2. A new tap starts from what is on screen now.
3. The climb happens once a night. Nothing loops.
4. Only `transform` and `opacity` move.
5. With reduced motion, nothing travels. Light and color still change.
6. Typing, the helpline message, the price and errors do not move for show.
