# Packaging — emulation-station-ui

RPM and DEB packages for the SvelteKit UI. The app is built with
`@sveltejs/adapter-node` and runs as a systemd service behind an nginx
reverse proxy: Node binds to `127.0.0.1:3000`, nginx terminates TLS on the
public domain and proxies HTTP plus the RDP WebSocket console stream.

## Layout on the target system

| Path | Purpose |
| ---- | ------- |
| `/opt/emulation-station-ui/` | app: `build/`, `server.js`, `package.json`, production `node_modules/` |
| `/etc/emulation-station/ui.env` | **admin-editable** domain + environment (see below) |
| `/etc/emulation-station/nginx.conf.template` | nginx site template (`__DOMAIN__` / `__PORT__` placeholders) |
| `/etc/nginx/conf.d/emulation-station-ui.conf` | rendered nginx site (works on both Debian and RHEL nginx) |
| `/usr/bin/emulation-station-ui` | launcher: sources `ui.env`, derives `ORIGIN=https://$DOMAIN`, execs `node server.js` |
| `/usr/sbin/emulation-station-reconfigure` | re-renders the nginx site from `ui.env` and reloads nginx |
| `/lib/systemd/system/emulation-station-ui.service` | systemd unit, runs as the `emc-ui` system user |

## Admin configuration (domain + environment)

Everything is driven by `/etc/emulation-station/ui.env`:

```sh
DOMAIN=emulation-station.example.com   # public domain; sets nginx server_name and ORIGIN
HOST=127.0.0.1                         # keep loopback — nginx proxies to it
PORT=3000
STATION_API_URL=http://localhost:5239 # emulation-station API
TMS_BACKEND_URL=http://localhost:5238 # tms-backend (login/refresh)
COOKIE_SECURE=true                     # true when served over HTTPS
```

After editing it:

```sh
systemctl restart emulation-station-ui   # apply env values
emulation-station-reconfigure            # re-render nginx site from DOMAIN/PORT, reload nginx
```

For HTTPS, edit the rendered `/etc/nginx/conf.d/emulation-station-ui.conf`
(or the template) to add `listen 443 ssl` + certificates — the template
carries a commented example.

## Building

The app build needs Node.js >= 20, npm with registry access, and Docker with
BuildKit (the FreeRDP WASM client at `static/rdp-wasm/` is compiled from
upstream FreeRDP via `docker/freerdp-wasm.Dockerfile` and **must** be part of
the package — `build-app.sh` fails the build if the blob is missing).

For offline/reproducible builds (mock, pbuilder), prepare once on a
networked, Docker-capable machine:

```sh
npm ci
npm run build:freerdp-wasm   # lands in static/rdp-wasm/ (gitignored)
```

then copy `node_modules/` and `static/rdp-wasm/` into the source tree and
build with `SKIP_NPM_CI=1 SKIP_FREERDP_WASM=1`. `build-rpm.sh` adds a
pre-built `static/rdp-wasm/` to the source tarball automatically.

### DEB

```sh
./packaging/build-deb.sh          # quick binary package via dpkg-deb -> packaging/dist/*.deb
# or, as a proper Debian source package:
dpkg-buildpackage -us -uc -b      # uses packaging/debian/, output in ../
```

### RPM

```sh
./packaging/build-rpm.sh          # creates source tarball + rpmbuild -ba -> packaging/dist/rpm/RPMS/
# or manually:
rpmbuild -ba packaging/emulation-station-ui.spec   # with the tarball in ~/rpmbuild/SOURCES
```

Both packages create the `emc-ui` system user, install the systemd unit,
render the default nginx site, and depend on `nodejs >= 20` and `systemd`.
A reverse proxy in front of the app is expected but not a hard dependency —
an example nginx site is shipped and rendered into
`/etc/nginx/conf.d/emulation-station-ui.conf` when nginx is present; any
other proxy (e.g. Caddy) can be pointed at `127.0.0.1:$PORT` instead.

## Files in this directory

- `build-app.sh` — shared: `npm ci` → FreeRDP WASM blob build → `vite build` → prune dev deps → stage production tree (including `build/rdp-wasm/`)
- `emulation-station-ui.spec` / `build-rpm.sh` — RPM packaging
- `debian/` / `build-deb.sh` — DEB packaging
- `emulation-station-ui.service` — systemd unit
- `emulation-station-ui.sh` — service launcher (env file → ORIGIN → `node server.js`)
- `ui.env` — admin-editable environment template
- `nginx.conf.template` — reverse-proxy site template
- `emulation-station-reconfigure` — render nginx site from `ui.env` + reload nginx
