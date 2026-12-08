#!/usr/bin/env bash
# The first 3.5 s of the app's real launch video as 105 frames at the phone screen's size (780x1688),
# the whole picture fitted inside the screen on the splash's own navy. Matches what the app shows.
set -euo pipefail
cd "$(dirname "$0")"
SPLASH="${1:?path to android/app/src/main/res/raw/geoziptag_splash.mp4}"
mkdir -p shots/splash
ffmpeg -loglevel error -y -i "$SPLASH" -t 3.5 \
  -vf "fps=30,scale=780:1688:force_original_aspect_ratio=decrease,pad=780:1688:(ow-iw)/2:(oh-ih)/2:color=#021739" \
  -q:v 3 shots/splash/%03d.jpg
echo "splash frames: $(ls shots/splash | wc -l)"
