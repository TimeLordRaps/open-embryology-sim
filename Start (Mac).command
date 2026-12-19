#!/bin/sh
# Double-click this file to open open-embryology-sim's offline teaching pack in your
# web browser. Nothing is installed, Python is not needed, and nothing uses the internet.
cd "$(dirname "$0")" || exit 1
page="$(pwd)/offline/index.html"
if [ ! -f "$page" ]; then
  echo "offline/index.html was not found next to this file. Unzip the whole download (double-click the ZIP),"
  echo "then double-click this file in the unzipped folder. Press Return to close."
  read -r _
  exit 1
fi
if open "$page"; then
  echo "The offline teaching pack is opening in your web browser. You can close this window."
else
  echo "No browser could be opened. Open this file in your web browser: $page"
  echo "Press Return to close."
  read -r _
fi
