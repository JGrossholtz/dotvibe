#!/bin/sh
# Only this installer runs under sudo. Never run Node or the user's launcher here.
set -euC
case "${SUDO_UID:-}" in
  ''|0|*[!0-9]*) echo 'Run dotvibe install as a regular user.' >&2; exit 1 ;;
esac
umask 022
cd /etc/systemd/system
unit="dotvibe-$SUDO_UID"

# Refuse to replace an existing unit. Remove only files created by this invocation.
cat > "$unit.service" <<UNIT
[Unit]
Description=dotvibe local daemon
PartOf=$unit.socket

[Service]
User=$SUDO_UID
Environment=XDG_RUNTIME_DIR=/run/user/$SUDO_UID
WorkingDirectory=~
ExecStart=/bin/sh .config/dotvibe/launch.sh
NoNewPrivileges=yes
UNIT
trap 'rm -f "$unit.service"' EXIT
cat > "$unit.socket" <<UNIT
[Unit]
Description=dotvibe local HTTP socket
PartOf=user@$SUDO_UID.service
After=user-runtime-dir@$SUDO_UID.service

[Socket]
ListenStream=127.0.0.1:80

[Install]
WantedBy=user@$SUDO_UID.service
UNIT

cleanup() {
  /usr/bin/systemctl disable --now "$unit.socket" || true
  rm -f "$unit.socket" "$unit.service"
  /usr/bin/systemctl daemon-reload || true
}
trap cleanup EXIT
/usr/bin/systemctl daemon-reload
/usr/bin/systemctl enable --now "$unit.socket"
trap - EXIT
