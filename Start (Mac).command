#!/bin/sh
# Double-click this file to open open-embryology-sim's offline teaching pack in your
# web browser. Nothing is installed, Python is not needed, and nothing uses the internet.
# Values whose licence is not cleared are not included; docs/obtaining_data.md says how to build them.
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
  echo "Some panels say \"not included in this download\": their values are left out because their"
  echo "licence is not cleared. docs/obtaining_data.md explains how to build them on this computer."
else
  echo "No browser could be opened. Open this file in your web browser: $page"
  echo "Press Return to close."
  read -r _
fi
