#!/usr/bin/env python3
"""Builds the 14 clips from scripts.json with clips/make.py.

  python3 nights/clips/build.py <source folder> <output folder>

The source folder holds <image>.png, clip-<id>.mp3 and the word times clip-<id>.mp3.json.
"""
import json, shutil, subprocess, sys, tempfile
from pathlib import Path

here, src, out = Path(__file__).parent, Path(sys.argv[1]), Path(sys.argv[2])
for c in json.loads((here / 'scripts.json').read_text()):
    words = [w for w in json.loads((src / f"clip-{c['id']}.mp3.json").read_text()) if '[' not in w[0] and ']' not in w[0]]
    with tempfile.TemporaryDirectory() as d:
        for f in (f"{c['image']}.png", f"clip-{c['id']}.mp3"): shutil.copy(src / f, d)
        line = {'who': 'Voice', 'image': f"{c['image']}.png", 'audio': f"clip-{c['id']}.mp3", 'words': words}
        (Path(d) / 'clip.json').write_text(json.dumps({'title': c['title'], 'end': c['end'], 'lines': [line]}))
        subprocess.run([sys.executable, here.parent.parent / 'clips' / 'make.py', d], check=True)
        shutil.copy(Path(d) / 'clip.mp4', out / f"{c['id']}.mp4")
