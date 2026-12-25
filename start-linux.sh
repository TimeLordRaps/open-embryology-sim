#!/bin/sh
# Run this file (sh start-linux.sh) to open open-embryology-sim's offline teaching pack
# in your web browser. Nothing is installed, Python is not needed, and nothing uses
# the internet. Set BROWSER to choose the browser; otherwise xdg-open picks it.
# Values whose licence is not cleared are not included; docs/obtaining_data.md says how to build them.
note() {
  echo "Some panels say \"not included in this download\": their values are left out because their"
  echo "licence is not cleared. docs/obtaining_data.md explains how to build them on this computer."
}
cd "$(dirname "$0")" || exit 1
page="$(pwd)/offline/index.html"
if [ ! -f "$page" ]; then
  echo "offline/index.html was not found next to this file. Unzip the whole download,"
  echo "then run this file from the unzipped folder: sh start-linux.sh"
  exit 1
fi
# BROWSER may name several browsers separated by colons (for example
# "firefox:chromium"), as xdg-open reads it: try each in turn.
if [ -n "$BROWSER" ]; then
  rest="$BROWSER"
  while [ -n "$rest" ]; do
    case "$rest" in
      *:*) opener="${rest%%:*}"; rest="${rest#*:}" ;;
      *) opener="$rest"; rest="" ;;
    esac
    [ -n "$opener" ] || continue
    if "$opener" "$page" 2>/dev/null; then
      echo "The offline teaching pack is opening in your web browser: $page"
      note
      exit 0
    fi
    echo "Could not start $opener."
  done
  echo "None of the browsers in BROWSER ($BROWSER) could be started."
  echo "Open this file in your web browser: $page"
  exit 1
fi
if command -v xdg-open >/dev/null 2>&1; then
  opener=xdg-open
elif command -v sensible-browser >/dev/null 2>&1; then
  opener=sensible-browser
else
  echo "No browser opener was found. Open this file in your web browser: $page"
  exit 1
fi
if "$opener" "$page"; then
  echo "The offline teaching pack is opening in your web browser: $page"
  note
else
  echo "Could not start $opener. Open this file in your web browser: $page"
  exit 1
fi
