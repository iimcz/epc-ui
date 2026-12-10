#!/bin/sh
# Build the RPM into packaging/dist/ using rpmbuild with a private _topdir.
#
# Prerequisites: rpmbuild, and (for the app build) npm with network access,
# or a pre-populated node_modules with SKIP_NPM_CI=1.
set -eu

HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
SRC=$(CDPATH= cd -- "$HERE/.." && pwd)
VERSION=$(sed -n 's/.*"version"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$SRC/package.json" | head -n 1)
TOP="$HERE/dist/rpm"

mkdir -p "$TOP/BUILD" "$TOP/RPMS" "$TOP/SOURCES" "$TOP/SPECS" "$TOP/SRPMS" "$HERE/dist"

# static/rdp-wasm is gitignored, so add a pre-built copy to the tarball when
# present (offline builds with SKIP_FREERDP_WASM=1).
TARBALL="$TOP/SOURCES/emulation-station-ui-$VERSION.tar.gz"
if [ -d "$SRC/static/rdp-wasm" ]; then
	TMPD=$(mktemp -d /tmp/emulation-station-ui-tarball.XXXXXX)
	git -C "$SRC" archive --prefix="emulation-station-ui-$VERSION/" HEAD | tar -x -C "$TMPD"
	mkdir -p "$TMPD/emulation-station-ui-$VERSION/static"
	cp -a "$SRC/static/rdp-wasm" "$TMPD/emulation-station-ui-$VERSION/static/"
	tar -czf "$TARBALL" -C "$TMPD" "emulation-station-ui-$VERSION"
	rm -rf "$TMPD"
else
	git -C "$SRC" archive --format=tar.gz --prefix="emulation-station-ui-$VERSION/" \
		-o "$TARBALL" HEAD
fi

sed "s/^Version:.*/Version:        $VERSION/" "$HERE/emulation-station-ui.spec" > "$TOP/SPECS/emulation-station-ui.spec"

# Keep rpm's scratch build dirs on a normal filesystem (virtiofs/NFS-style
# mounts can reject the permission changes %install performs on BUILDROOT).
SCRATCH=$(mktemp -d /tmp/emulation-station-ui-rpmbuild.XXXXXX)
rpmbuild --define "_topdir $TOP" \
	--define "_builddir $SCRATCH/BUILD" \
	--define "_buildrootdir $SCRATCH/BUILDROOT" \
	-ba "$TOP/SPECS/emulation-station-ui.spec"
rm -rf "$SCRATCH"

echo "RPM built under $TOP/RPMS"
