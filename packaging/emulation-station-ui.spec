Name:           emulation-station-ui
Version:        0.0.1
Release:        1%{?dist}
Summary:        Emulation Station UI - SvelteKit web frontend behind a reverse proxy

License:        MIT
URL:            https://github.com/iimcz/emc-ui
Source0:        %{name}-%{version}.tar.gz

Requires:       nodejs >= 20
Requires:       systemd
Requires(pre):  shadow-utils
# A reverse proxy is expected in front of the app, but not a hard dependency:
# an example nginx site is shipped (see packaging/nginx.conf.template).

# Not defined by rpm on every distro (e.g. Debian's rpm package).
%{!?_unitdir:%global _unitdir /usr/lib/systemd/system}

# JavaScript package: no debuginfo.
%define debug_package %{nil}

%description
Emulation Station UI is a SvelteKit (adapter-node) web frontend for the
emulation-station backend. It is designed to run behind a reverse proxy
(nginx): the Node server binds to 127.0.0.1 and nginx terminates TLS and
proxies HTTP plus the RDP WebSocket console stream.

The deployment domain and environment (backend URLs, cookie policy, listen
address) are admin-configurable via /etc/emulation-station/ui.env; run
emulation-station-reconfigure after changing it to re-render the nginx site.

%prep
%autosetup -n %{name}-%{version}

%build
# SKIP_NPM_CI=1 reuses a pre-populated node_modules and SKIP_FREERDP_WASM=1
# reuses a pre-built static/rdp-wasm for offline builds (the WASM blob is
# mandatory — build-app.sh fails the build if it is missing).
./packaging/build-app.sh app

%install
DEST=%{buildroot}/opt/emulation-station-ui
mkdir -p "$DEST"
cp -a app/. "$DEST/"

install -Dpm 0755 packaging/emulation-station-ui.sh %{buildroot}/usr/bin/emulation-station-ui
install -Dpm 0755 packaging/emulation-station-reconfigure %{buildroot}/usr/sbin/emulation-station-reconfigure
install -Dpm 0644 packaging/emulation-station-ui.service %{buildroot}%{_unitdir}/emulation-station-ui.service
install -Dpm 0640 packaging/ui.env %{buildroot}/etc/emulation-station/ui.env
install -Dpm 0644 packaging/nginx.conf.template %{buildroot}/etc/emulation-station/nginx.conf.template
# Render the active nginx site with the default domain; posttrans re-renders
# it from the admin-edited ui.env.
install -Dpm 0755 /dev/null %{buildroot}/etc/nginx/conf.d/emulation-station-ui.conf
sed -e 's|__DOMAIN__|emulation-station.example.com|g' -e 's|__PORT__|3000|g' \
    packaging/nginx.conf.template > %{buildroot}/etc/nginx/conf.d/emulation-station-ui.conf
chmod 0644 %{buildroot}/etc/nginx/conf.d/emulation-station-ui.conf

%pre
getent group emc-ui >/dev/null || groupadd -r emc-ui
getent passwd emc-ui >/dev/null || useradd -r -g emc-ui -s /sbin/nologin -d /opt/emulation-station-ui -c "Emulation Station UI" emc-ui

%post
%systemd_post emulation-station-ui.service
emulation-station-reconfigure >/dev/null 2>&1 || true

%preun
%systemd_preun emulation-station-ui.service

%postun
%systemd_postun_with_restart emulation-station-ui.service

%posttrans
emulation-station-reconfigure >/dev/null 2>&1 || true

%files
/opt/emulation-station-ui/
%config(noreplace) /etc/emulation-station/ui.env
%config(noreplace) /etc/emulation-station/nginx.conf.template
%config(noreplace) /etc/nginx/conf.d/emulation-station-ui.conf
/usr/bin/emulation-station-ui
/usr/sbin/emulation-station-reconfigure
%{_unitdir}/emulation-station-ui.service
