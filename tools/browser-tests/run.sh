#!/usr/bin/env bash
# Runs the browser regression suites against ../../web with Playwright (Chromium).
#   tools/browser-tests/run.sh            all suites
#   tools/browser-tests/run.sh wheels ux  just those
# Needs: node, `npm i playwright` (or a global one), python3. Nothing here talks to a live server: the Team register
# calls are mocked, and the camera, location and native bridge are faked in the page.
set -u
here="$(cd "$(dirname "$0")" && pwd)"; web="$here/../../web"
work="$(mktemp -d)"; cp "$here"/fixtures/* "$work"/   # suites write screenshots into this folder
(cd "$web" && python3 -m http.server 8783 >/dev/null 2>&1 &) ; sleep 1
suites=("$@"); [ ${#suites[@]} -eq 0 ] && suites=(subsections sections freshsections hub attendance shifts rotation rotui wheels wheelsec ux settings weekoff cardswipe pills groupphoto teamsections weekoffteam listscroll teamsend teamcheck teamphotos managerpins liveonly tour gpswait previewrow billing reportpdf sharelink practice)
fail=0
for s in "${suites[@]}"; do
  out="$(cd "$here" && timeout 280 node "$s.js" "$work" 2>&1)"
  p=$(echo "$out" | grep -c '^PASS'); f=$(echo "$out" | grep -c 'FAIL'); echo "$s: pass=$p fail=$f"
  [ "$f" -gt 0 ] && { fail=1; echo "$out" | grep FAIL | head -5; }
done
for mode in ok fails keep nophone; do
  out="$(cd "$here" && timeout 280 node phonestamp.js "$work" $mode 2>&1)"; f=$(echo "$out" | grep -c FAIL); echo "phonestamp $mode: fail=$f"; [ "$f" -gt 0 ] && fail=1
done
for mode in fast slow; do
  out="$(cd "$here" && timeout 280 node slowenc.js "$work" $mode 2>&1)"; f=$(echo "$out" | grep -c FAIL); echo "slowenc $mode: fail=$f"; [ "$f" -gt 0 ] && fail=1
done
for w in 375 390 430; do f=$(cd "$here" && timeout 200 node sheetwide.js "$work" $w 2>&1 | grep -c FAIL); echo "width $w: $f fails"; [ "$f" -gt 0 ] && fail=1; done
if command -v javac >/dev/null; then (cd "$here/../../android" && rm -rf /tmp/pmc && javac -d /tmp/pmc app/src/main/java/com/geostampcam/mobile/PhotoMath.java tools/PhotoMathCheck.java 2>/dev/null && java -cp /tmp/pmc PhotoMathCheck 2>/dev/null | tail -1 | sed "s/^/android geometry: /"); fi
pkill -f "http.server 8783" 2>/dev/null; exit $fail
