#!/bin/sh
# Build the .deb into packaging/dist/ with dpkg-deb directly (no debhelper
# needed). For a full Debian source package, use `dpkg-buildpackage` /
# `debuild` instead — debian/rules stages the same files.
#
# Prerequisites: dpkg-deb, and (for the app build) npm with network access,
# or a pre-populated node_modules with SKIP_NPM_CI=1.
set -eu

HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
SRC=$(CDPATH= cd -- "$HERE/.." && pwd)
VERSION=$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$SRC/package.json" | head -n 1)
ARCH=$(dpkg --print-architecture)
STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT

"$HERE/build-app.sh" "$STAGE/opt/emulation-station-ui"

mkdir -p "$STAGE/etc/emulation-station" "$STAGE/etc/nginx/conf.d" \
	"$STAGE/lib/systemd/system" "$STAGE/usr/bin" "$STAGE/usr/sbin" "$STAGE/DEBIAN" \
	"$HERE/dist"

install -m 0640 "$HERE/ui.env" "$STAGE/etc/emulation-station/ui.env"
install -m 0644 "$HERE/nginx.conf.template" "$STAGE/etc/emulation-station/nginx.conf.template"
sed -e 's|__DOMAIN__|emulation-station.example.com|g' -e 's|__PORT__|3000|g' \
	"$HERE/nginx.conf.template" > "$STAGE/etc/nginx/conf.d/emulation-station-ui.conf"
install -m 0644 "$HERE/emulation-station-ui.service" "$STAGE/lib/systemd/system/emulation-station-ui.service"
install -m 0755 "$HERE/emulation-station-ui.sh" "$STAGE/usr/bin/emulation-station-ui"
install -m 0755 "$HERE/emulation-station-reconfigure" "$STAGE/usr/sbin/emulation-station-reconfigure"

INSTALLED_SIZE=$(du -sk "$STAGE" | cut -f1)

cat > "$STAGE/DEBIAN/control" <<EOF
Package: emulation-station-ui
Version: $VERSION-1
Section: web
Priority: optional
Architecture: $ARCH
Maintainer: Emulation Station Team <admin@example.com>
Installed-Size: $INSTALLED_SIZE
Depends: nodejs (>= 20), systemd
Description: Emulation Station UI - SvelteKit web frontend behind a reverse proxy
 Emulation Station UI is a SvelteKit (adapter-node) web frontend for the
 emulation-station backend. It runs behind a reverse proxy (nginx): the
 Node server binds to 127.0.0.1 and nginx terminates TLS and proxies HTTP
 plus the RDP WebSocket console stream.
 .
 The deployment domain and environment are admin-configurable via
 /etc/emulation-station/ui.env; run emulation-station-reconfigure after
 changing it to re-render the nginx site.
EOF

cat > "$STAGE/DEBIAN/conffiles" <<EOF
/etc/emulation-station/ui.env
/etc/emulation-station/nginx.conf.template
/etc/nginx/conf.d/emulation-station-ui.conf
EOF

for s in postinst prerm postrm; do
	# Strip the #DEBHELPER# token and the trailing "exit 0" (the appended
	# systemctl block below must stay reachable): without debhelper we
	# manage the unit with plain systemctl calls.
	sed -e 's/^#DEBHELPER#$//' -e '/^exit 0$/d' "$HERE/debian/$s" > "$STAGE/DEBIAN/$s"
	chmod 0755 "$STAGE/DEBIAN/$s"
done

# dpkg-deb has no debhelper snippets; make postinst self-sufficient.
cat >> "$STAGE/DEBIAN/postinst" <<'EOF'
if [ "$1" = configure ]; then
	systemctl daemon-reload >/dev/null 2>&1 || true
	systemctl enable emulation-station-ui.service >/dev/null 2>&1 || true
	systemctl restart emulation-station-ui.service >/dev/null 2>&1 || true
fi
EOF
cat >> "$STAGE/DEBIAN/postrm" <<'EOF'
if [ "$1" = remove ] || [ "$1" = purge ]; then
	systemctl daemon-reload >/dev/null 2>&1 || true
	systemctl disable emulation-station-ui.service >/dev/null 2>&1 || true
fi
EOF

OUT="$HERE/dist/emulation-station-ui_${VERSION}-1_${ARCH}.deb"
dpkg-deb --root-owner-group --build "$STAGE" "$OUT"
echo "DEB built: $OUT"
