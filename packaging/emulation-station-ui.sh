#!/bin/sh
# Launcher for the Emulation Station UI.
#
# Sources the admin-editable environment file, derives ORIGIN from DOMAIN
# (SvelteKit's CSRF/origin check needs it when running behind a reverse
# proxy), applies production defaults, and execs the Node server.
set -eu

ENV_FILE="${EMULATION_STATION_ENV_FILE:-/etc/emulation-station/ui.env}"

# Keep set -a active through the defaults so they are exported too.
set -a
if [ -r "$ENV_FILE" ]; then
	. "$ENV_FILE"
fi

# Admin-configurable values (see /etc/emulation-station/ui.env).
: "${DOMAIN:=emulation-station.example.com}"
: "${PORT:=3000}"
: "${HOST:=127.0.0.1}" # behind the reverse proxy, bind loopback only
: "${STATION_API_URL:=http://localhost:5239}"
: "${TMS_BACKEND_URL:=http://localhost:5238}"
: "${COOKIE_SECURE:=true}" # the reverse proxy terminates TLS
ORIGIN="${ORIGIN:-https://$DOMAIN}"
NODE_ENV=production
set +a

APP_HOME="${EMULATION_STATION_HOME:-/opt/emulation-station-ui}"
cd "$APP_HOME"
exec /usr/bin/node server.js
