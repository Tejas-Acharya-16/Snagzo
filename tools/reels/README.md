# Reels made in code

`make_reel.py` builds a 1080x1920, 30 fps "top 3" reel in Snagzo's ink + lime style (from the owner's reference reels: a hook, three pieces with brand, price and flaw, the flaw close-up, then "Link in bio"). `make_audio.py` makes the original beat and sound effects, timed to the same cuts.

The first draft uses the sample pieces and says "Draft: sample pieces" in the corner. Before posting, swap in real pieces from the shop (photo, brand, title, tag price, Snagzo price, flaw) in the `PIECES` list, and remove the draft label.

```bash
pip install --break-system-packages fonttools brotli opencv-python-headless numpy pillow
# convert the site's fonts once (see the top of make_reel.py for the file names), then:
python3 make_audio.py && python3 make_reel.py reel_silent.mp4
ffmpeg -i reel_silent.mp4 -i music.wav -filter_complex "[1:a]acompressor=threshold=-20dB:ratio=3:attack=5:release=90:makeup=2,loudnorm=I=-13.6:TP=-1.5:LRA=9,volume=1.6dB,alimiter=limit=0.82:level=false[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -shortest reel.mp4
```

Instagram lets you swap in trending audio when you post; keep the beat low or mute it then.
