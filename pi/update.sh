#!/usr/bin/env bash
# pi/update.sh — nieuwe versie van de simulator op deze post zetten
#   sudo /opt/sensorlab/update.sh /pad/naar/sensorlab.html        (bv. van een USB-stick)
#   sudo /opt/sensorlab/update.sh https://…/sensorlab.html         (bv. de online versie, als die publiek is)
# De kiosk laadt de nieuwe versie bij de volgende herlaadbeurt (F5) of herstart.
set -euo pipefail
SRC="${1:?geef een bestand of URL}"
TMP=$(mktemp)
if [[ "$SRC" =~ ^https?:// ]]; then curl -fsSL "$SRC" -o "$TMP"; else cp "$SRC" "$TMP"; fi
grep -q "sensorlab" "$TMP" || { echo "Dit lijkt geen sensorlab.html"; rm -f "$TMP"; exit 1; }
install -m 644 "$TMP" /opt/sensorlab/www/sensorlab.html; rm -f "$TMP"
grep -o 'sensorlab [0-9.]* · build [0-9-]*' /opt/sensorlab/www/sensorlab.html | head -1
