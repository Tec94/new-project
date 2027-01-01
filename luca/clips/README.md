# Clips

Thirteen vertical teasers for Everyone Dated Luca: 1080x1920, 30 fps, 14 to 25 seconds, captions burned in.

- `clips.mjs`: the list. Each clip is a row of beats: what is said, what is shown.
- `build.mjs`: makes the videos. It needs Playwright and ffmpeg, and no other package.

## Build

    node luca/clips/build.mjs <output folder>                     all clips, with a cover picture and the caption times
    node luca/clips/build.mjs <output folder> 8-red-flags         one clip
    node luca/clips/build.mjs <output folder> 8-red-flags --still 1,5   only pictures, at these seconds

Set `GAME=<folder>` to take the game from another checkout of `luca/`. Build on a local disk, then copy.

## How it works

- The voices are cut from `public/audio` with the word times in `times.js`. The voice notes of clips 9 to 14 are not in the game: their texts are `NOTES` in `clips.mjs`, their sound is in `clips/audio/` (made with `luca/audio.py <folder> luca/clips/audio`). The build stops if a sentence is not in the recording or on the card.
- The game screens are the real page, clicked in a phone frame. After a change to the game, build again and look at every clip.
- The taps, pops and the hotel bell are made from formulas. There is no music.

## No spoilers

- No clip names or shows the killer. Leaving out only her would point at her, so all clips use the same five guests and never show three. The build stops if a clip breaks this rule.
- On a card, the line that says who did it is replaced by "Did you do it? Only you can read this." The alibi under it is hidden.
- The recordings stop before they help: the last words end before "Barefoot", the result ends at "was killed by".
