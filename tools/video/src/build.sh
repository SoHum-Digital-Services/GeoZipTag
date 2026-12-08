#!/usr/bin/env bash
# From the captured steps to the finished videos: music, frames (English and Telugu captions), encode.
# Run inside work/<name>/ after the capture steps in tools/video/README.md.   bash build.sh [output-name]
set -euo pipefail
cd "$(dirname "$0")"
NAME="${1:-geoziptag-day}"
node assemble.js
node segtimes.js > /dev/null
TOTAL=$(node -e "console.log(require('./segs.json').total.toFixed(2))")
set -- $(node times.js)
python3 music.py "$1" "$2" music.wav "$TOTAL"
LANG_HASH= node render.js all > render-en.log 2>&1 &
LANG_HASH=te node render.js all > render-te.log 2>&1
wait
for L in "" te; do
  D=frames${L:+-$L}; O=$NAME${L:+-telugu}.mp4
  ffmpeg -loglevel error -y -framerate 30 -i $D/%05d.jpg -i music.wav -c:v libx264 -pix_fmt yuv420p -crf 21 -c:a aac -b:a 160k -shortest -movflags +faststart "$O"
  echo "$O  $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$O") s  frames: $(ls $D | wc -l)"
done
grep -h PAGEERROR render-*.log || true
