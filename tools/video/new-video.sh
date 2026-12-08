#!/usr/bin/env bash
# Makes a working folder for one video: tools/video/work/<name>/ with the scripts, fonts, background, the app icon
# and the real splash frames. Everything the pipeline writes (screenshots, frames, mp4s) stays in that folder.
#   bash tools/video/new-video.sh <name>
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"
NAME="${1:?name of the video, for example day}"
W="$HERE/work/$NAME"; mkdir -p "$W/shots" "$W/fonts"
cp "$HERE"/src/* "$W"/
cp "$HERE"/assets/bg.jpg "$W"/
cp "$HERE"/assets/fonts/* "$W/fonts/"
cp "$REPO/android/app/src/main/res/mipmap-xxxhdpi/geoziptag_launcher.png" "$W/icon.png"
bash "$W/extract-splash.sh" "$REPO/android/app/src/main/res/raw/geoziptag_splash.mp4"
echo "ready: $W"
