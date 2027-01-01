#!/bin/sh
# Regenerates the README screenshots in media/ with headless Chrome. Usage: sh tools/screenshot.sh
# Set CHROME to the browser binary if it is not found automatically.
set -e
cd "$(dirname "$0")/.."
if [ -z "$CHROME" ]; then
  for c in "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" google-chrome chromium chromium-browser; do
    if command -v "$c" >/dev/null 2>&1 || [ -x "$c" ]; then CHROME="$c"; break; fi
  done
fi
[ -n "$CHROME" ] || { echo "no Chrome found: set CHROME=/path/to/chrome" >&2; exit 1; }
shot() { # name width height query
  f="media/$1.png"
  for try in 1 2 3; do
    "$CHROME" --headless=new --disable-gpu --hide-scrollbars --window-size="$2,$3" \
      --screenshot="$f" "file://$PWD/index.html$4" >/dev/null 2>&1 || true
    [ -s "$f" ] && return 0
  done
  echo "no screenshot for $1" >&2; exit 1
}
shot start 900 700 ""
shot desktop 900 760 "?seed=3"
ls -l media/*.png
