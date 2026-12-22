#!/usr/bin/env python3
"""Builds one 1080x1920 clip from still pictures and voice lines.

  python3 clips/make.py <folder>      reads <folder>/clip.json, writes <folder>/clip.mp4

clip.json: {"title": "stays on top, optional", "end": ["line 1", "line 2"], "lines": [{"who", "image", "audio", "words": [[text, start, end], ...]}]}
Every line is its own shot. When the picture repeats, the shot cuts closer. Needs ffmpeg with libass.
"""
import json, subprocess, sys
from pathlib import Path

FPS, GAP, END = 30, 0.18, 2.6
COLORS = ['&H00FFFFFF', '&H0066E0FF', '&H00B4A5FF']  # ASS colors are BGR: white, amber, pink

d = Path(sys.argv[1])
clip = json.loads((d / 'clip.json').read_text())

def stamp(s):
    return f'{int(s // 3600)}:{int(s // 60) % 60:02}:{s % 60:05.2f}'

# 1. Time every line and cut the silence after its last word.
t, shots, captions, speakers = 0.0, [], [], []
for line in clip['lines']:
    words, who = line['words'], line['who']
    if who not in speakers: speakers.append(who)
    skip = max(0, words[0][1] - 0.06) if not any(w[1] > 0.6 for w in words[:1]) else 0  # keep gasps before the first word
    length = words[-1][2] - skip + GAP
    line.update(at=t, skip=skip, length=length)
    again = bool(shots) and shots[-1]['image'] == line['image'] and not shots[-1]['close']
    shots.append({'image': line['image'], 'length': length, 'close': again})
    chunk = []
    for i, w in enumerate(words):
        chunk.append(w)
        pause = i + 1 < len(words) and w[0][-1] in '.?!,' and words[i + 1][1] - w[2] > 0.15
        if len(chunk) == 4 or pause or i == len(words) - 1:
            until = words[i + 1][1] if i + 1 < len(words) else w[2]
            captions.append((who, t + chunk[0][1] - skip, t + until - skip, ' '.join(x[0] for x in chunk)))
            chunk = []
    t += length
shots.append({'image': clip['lines'][-1]['image'], 'length': END, 'close': False, 'end': True})
total = t + END

# 2. Captions. They sit above TikTok's own buttons and text.
style = 'Style: {},Inter,{},{},&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,{},0,{},80,80,{},1'
ass = ['[Script Info]', 'PlayResX: 1080', 'PlayResY: 1920', 'WrapStyle: 0', '[V4+ Styles]',
       'Format: Name,Fontname,Fontsize,PrimaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding']
ass += [style.format(s, 84, COLORS[i % 3], 7, 2, 560) for i, s in enumerate(speakers)]
ass += [style.format('End', 96, COLORS[0], 7, 5, 0), style.format('Title', 68, COLORS[0], 6, 8, 330), '[Events]', 'Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text']
ass += [f'Dialogue: 0,{stamp(a)},{stamp(b)},{who},,0,0,0,,{text}' for who, a, b, text in captions]
if clip.get('title'): ass.append(f"Dialogue: 0,{stamp(0)},{stamp(t)},Title,,0,0,0,,{clip['title']}")
ass.append(f'Dialogue: 0,{stamp(t + 0.15)},{stamp(total)},End,,0,0,0,,' + r'\N'.join(clip['end']) + r'\N{\fs52\b0}link in bio')
(d / 'captions.ass').write_text('\n'.join(ass))

# 3. Slow push in or out on every picture, voices at their times.
cmd, f = ['ffmpeg', '-v', 'error', '-y'], []
for i, s in enumerate(shots):
    n = round(s['length'] * FPS)
    cmd += ['-i', str(d / s['image'])]
    z = f"{1.2 if s['close'] else 1}+0.1*on/{n}"
    dim = ',eq=brightness=-0.28:saturation=0.7,gblur=6' if s.get('end') else ''
    f.append(f"[{i}:v]scale=2160:3840,zoompan=z='{z}':x='iw/2-iw/zoom/2':y='ih/2.6-ih/zoom/2.6':d={n}:s=1080x1920:fps={FPS}{dim},setsar=1[v{i}]")
f.append(''.join(f'[v{i}]' for i in range(len(shots))) + f'concat=n={len(shots)}:v=1,ass={d}/captions.ass[v]')
for i, line in enumerate(clip['lines']):
    cmd += ['-i', str(d / line['audio'])]
    f.append(f"[{len(shots) + i}:a]atrim=start={line['skip']},asetpts=PTS-STARTPTS,adelay={round(line['at'] * 1000)}:all=1[a{i}]")
k = len(clip['lines'])
f.append(''.join(f'[a{i}]' for i in range(k)) + f'amix=inputs={k}:normalize=0,loudnorm=I=-14:TP=-1.5,apad[a]')
cmd += ['-filter_complex', ';'.join(f), '-map', '[v]', '-map', '[a]', '-t', f'{total:.2f}', '-c:v', 'libx264', '-crf', '20',
        '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '44100', '-b:a', '160k', '-movflags', '+faststart', str(d / 'clip.mp4')]
subprocess.run(cmd, check=True)
print(f"{d / 'clip.mp4'}  {total:.1f}s  {len(shots)} shots")
