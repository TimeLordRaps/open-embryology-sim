#!/bin/sh
# Run this file (sh start-linux.sh) to open open-embryology-sim's offline teaching pack
# in your web browser. Nothing is installed, Python is not needed, and nothing uses
# the internet. Set BROWSER to choose the browser; otherwise xdg-open picks it.
cd "$(dirname "$0")" || exit 1
page="$(pwd)/offline/index.html"
if [ ! -f "$page" ]; then
  echo "offline/index.html was not found next to this file. Unzip the whole download,"
  echo "then run this file from the unzipped folder: sh start-linux.sh"
  exit 1
fi
if [ -n "$BROWSER" ]; then
  opener="$BROWSER"
elif command -v xdg-open >/dev/null 2>&1; then
  opener=xdg-open
elif command -v sensible-browser >/dev/null 2>&1; then
  opener=sensible-browser
else
  echo "No browser opener was found. Open this file in your web browser: $page"
  exit 1
fi
if "$opener" "$page"; then
  echo "The offline teaching pack is opening in your web browser: $page"
else
  echo "Could not start $opener. Open this file in your web browser: $page"
  exit 1
fi
