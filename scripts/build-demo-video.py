#!/usr/bin/env python3
"""Turns the recorded frames + marks.json into a LinkedIn-ready MP4, speeding up the long waits.

Usage: python3 scripts/build-demo-video.py   (after scripts/record-demo.mjs)
"""
import json, subprocess, pathlib

D = pathlib.Path("docs/demo")
# 1) Variable-timing frames → constant 30 fps master.
subprocess.run(
    ["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(D / "frames.txt"),
     "-vf", "fps=30,scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-crf", "14", "-preset", "fast", str(D / "raw.mp4")],
    check=True,
)
marks = {m["name"]: m["t"] for m in json.loads((D / "marks.json").read_text())}
# (from mark, to mark, speed)
plan = [
    ("intro", "brief", 1.0),
    ("brief", "office", 1.0),
    ("office", "office-end", 2.5),  # the crew at work
    ("report", "answers", 1.0),
    ("answers", "answers-end", 1.6),
    ("cv", "letter", 1.0),
    ("letter", "letter-wait-end", 2.0),  # Harvey writing
    ("letter-wait-end", "archive", 1.0),
    ("archive", "outro", 1.0),
    ("outro", "end", 1.0),
]
parts, labels = [], []
for i, (a, b, speed) in enumerate(plan):
    parts.append(f"[0:v]trim=start={marks[a]:.3f}:end={marks[b]:.3f},setpts=(PTS-STARTPTS)/{speed},fps=30[v{i}]")
    labels.append(f"[v{i}]")
graph = ";".join(parts) + ";" + "".join(labels) + f"concat=n={len(plan)}:v=1:a=0,format=yuv420p[out]"
out = D / "resume-it-demo.mp4"
subprocess.run(
    ["ffmpeg", "-y", "-loglevel", "error", "-i", str(D / "raw.mp4"), "-filter_complex", graph, "-map", "[out]",
     "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-profile:v", "high", "-pix_fmt", "yuv420p", "-color_range", "tv", "-movflags", "+faststart", str(out)],
    check=True,
)
dur = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(out)], capture_output=True, text=True).stdout.strip()
print(f"wrote {out} ({float(dur):.1f}s)")
