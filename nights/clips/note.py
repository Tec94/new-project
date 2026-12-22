#!/usr/bin/env python3
"""Builds the parts of the voice note for the page.

  python3 nights/clips/note.py <folder>      reads <folder>/note-<part>.mp3 and its word times, writes nights/public/audio/

The voice model rushes its pauses. This adds real silence at every [pause] and [long pause], so there is time to breathe.
The parts are MP3 at a constant bit rate with no header, so the page can put them one after another into a single file.
Needs ffmpeg and numpy.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np

RATE, PAUSE, BREATH, LONG = 44100, 1.4, 3.5, 4.0  # seconds
src, out = Path(sys.argv[1]), Path(__file__).parent.parent / 'public' / 'audio'
out.mkdir(parents=True, exist_ok=True)
silence = lambda s: np.zeros(max(0, round(s * RATE)), np.float32)

for part in json.loads((Path(__file__).parent / 'note.json').read_text()):
    f = src / f'note-{part}.mp3'
    sound = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-'],
                                         capture_output=True, check=True).stdout, np.float32)
    words, done, want, said, pieces = json.loads(Path(f'{f}.json').read_text()), 0, 0, None, []
    for text, start, end in words:
        if text == '[pause]': want = max(want, BREATH if said and said[0].endswith('...') else PAUSE)
        elif text == 'pause]': want += LONG
        elif not text.startswith('['):
            if want and said:
                # Cut where it is quietest between the two words. The word times alone can clip a breath.
                a, w = round(max(0, said[2] - .05) * RATE), round(.03 * RATE)
                gap = sound[a:round((start + .05) * RATE)]
                level = [np.sqrt((gap[i:i + w] ** 2).mean()) for i in range(0, max(1, len(gap) - w), w // 3)]
                cut = a + int(np.argmin(level)) * (w // 3) + w // 2
                assert min(level) < .004, f'{part}: no quiet place before "{text}" at {start}s'
                pieces += [sound[done:cut], silence(want - (start - said[2]))]
                done = cut
            want, said = 0, (text, start, end)
    pieces += [sound[done:], silence(want)]
    audio = np.concatenate(pieces)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-i', '-', '-af', 'loudnorm=I=-20:TP=-2',
                    '-ar', str(RATE), '-b:a', '64k', '-reservoir', '0', '-write_xing', '0', '-id3v2_version', '0', '-map_metadata', '-1',
                    '-fflags', '+bitexact', out / f'{part}.mp3'], input=audio.tobytes(), check=True)
    print(f'{part}: {len(sound) / RATE:.0f}s -> {len(audio) / RATE:.0f}s')
