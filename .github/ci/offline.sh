#!/usr/bin/env bash
# Run a command with no network: a fresh network namespace that has only a
# loopback interface. Used so a tier that claims to be offline cannot reach the
# network, even by accident. GitHub's Ubuntu runners allow passwordless sudo.
# Exits non-zero before running anything if the namespace can still connect out.
set -euo pipefail
exec sudo -E unshare --net -- bash -c '
  ip link set lo up
  if python3 -c "import socket; socket.create_connection((\"140.82.112.3\", 443), 3)" 2>/dev/null; then
    echo "offline.sh: network is still reachable; refusing to run" >&2; exit 97
  fi
  exec sudo -E -u "$SUDO_USER" env "PATH=$CI_PATH" CI_NETWORK=blocked "$@"
' offline "$@"
