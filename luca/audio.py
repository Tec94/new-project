#!/usr/bin/env python3
"""Turns the raw voice files into public/audio/.

  python3 luca/audio.py <folder>     reads <folder>/<line>.mp3 and <line>.json (word times), and <folder>/clang.mp3
  python3 luca/audio.py <folder> luca/clips/audio     the same for the recordings that only the clips use

The voice model rushes its pauses, and a joke needs them. This adds real silence at every [pause].
It also writes times.js: the second at which each caption word starts, so that the text appears as it is spoken. Needs ffmpeg and numpy.
"""
import json, re, subprocess, sys
from pathlib import Path
import numpy as np

RATE, PAUSE = 44100, {'[short': .55, '[pause]': 1.1, '[long': 2.4}  # seconds; '[long pause]' arrives as two words
# For a phone speaker in a loud room: no bass it cannot play, clearer consonants, quiet words raised.
PHONE = ('loudnorm=I=-17:TP=-1.5,highpass=f=180:p=2,equalizer=f=300:t=q:w=1:g=-3,equalizer=f=2800:t=q:w=0.9:g=5,'
         'acompressor=threshold=-28dB:ratio=3:attack=5:release=120:makeup=4,alimiter=limit=0.28:attack=2:release=60:level=false')
LEVEL = 'loudnorm=I=-15:TP=-2:LRA=11'
src, out = Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else Path(__file__).parent / 'public' / 'audio'
silence = lambda s: np.zeros(max(0, round(s * RATE)), np.float32)
read = lambda f: np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-'],
                                              capture_output=True, check=True).stdout, np.float32)

starts = {}
for times in sorted(src.glob('*.json')):
    sound, done, want, said, pieces, added, spoken = read(times.with_suffix('.mp3')), 0, 0, None, [], 0, []
    for text, start, end in json.loads(times.read_text()):
        if text in PAUSE: want = max(want, PAUSE[text])
        elif not text.startswith('[') and not text.endswith(']'):
            if want and said and want > start - said:
                # Cut where it is quietest between the two words. The word times alone can clip a breath.
                a, w = round(max(0, said - .05) * RATE), round(.03 * RATE)
                gap = sound[a:round((start + .05) * RATE)]
                level = [np.sqrt((gap[i:i + w] ** 2).mean()) for i in range(0, max(1, len(gap) - w), w // 3)]
                cut = a + int(np.argmin(level)) * (w // 3) + w // 2
                if min(level) > .01: print(f'{times.stem}: loud cut before "{text}" at {start}s ({min(level):.3f})')
                pieces += [sound[done:cut], silence(want - (start - said))]
                done = cut
                added += want - (start - said)
            want, said = 0, end
            spoken.append((text, round(start + added, 2)))
    if times.stem == 'pocket': pieces += [sound[done:round((said - .45) * RATE)], read(src / 'clang.mp3')]  # the bucket interrupts him
    else: pieces += [sound[done:], silence(.4)]
    # The page writes the three words of the room number as '909'.
    starts[times.stem] = [t for i, (w, t) in enumerate(spoken) if [x[0].strip(',.') for x in spoken[max(0, i - 1):i + 1]] != ['nine', 'oh'] and [x[0].strip(',.') for x in spoken[max(0, i - 2):i + 1]] != ['nine', 'oh', 'nine']]
    audio = np.concatenate(pieces)
    encode = lambda sound_filter, *to: subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-y', '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-i', '-', '-af', sound_filter,
                                                       '-ar', str(RATE), *to], input=audio.tobytes(), capture_output=True, check=True).stderr.decode()
    # Two passes: measure, then one fixed gain. A single loudnorm pass left the files 2 dB apart.
    m = json.loads(re.search(r'\{[^{}]*\}\s*$', encode(f'{PHONE},{LEVEL}:print_format=json', '-f', 'null', '-'))[0])
    encode(f"{PHONE},{LEVEL}:linear=true:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}",
           '-b:a', '80k', out / f'{times.stem}.mp3')
    print(f'{times.stem}: {len(sound) / RATE:.1f}s -> {len(audio) / RATE:.1f}s')
(out / 'times.js').write_text('export default ' + json.dumps(starts, separators=(',', ':')) + ';\n')
