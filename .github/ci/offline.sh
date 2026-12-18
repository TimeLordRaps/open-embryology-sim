#!/usr/bin/env bash
# Run a command with no network: a fresh network namespace that has only a
# loopback interface. Used so a tier that claims to be offline cannot reach the
# network, even by accident. GitHub's Ubuntu runners allow passwordless sudo
# but not `sudo -E`, so the caller's environment (PATH from setup-python and
# setup-node, SIM_REQUIRE_PACKAGES, GITHUB_STEP_SUMMARY, ...) is saved to a
# private file and restored for the command, which runs as the calling user.
# Exits 97 before running anything if the namespace can still connect out.
set -euo pipefail
envfile=$(mktemp)
chmod 600 "$envfile"
export -p > "$envfile"
exec sudo unshare --net -- bash -c '
  ip link set lo up
  if python3 -c "import socket; socket.create_connection((\"140.82.112.3\", 443), 3)" 2>/dev/null; then
    echo "offline.sh: network is still reachable; refusing to run" >&2; exit 97
  fi
  uid=$1 envfile=$2; shift 2
  exec sudo -u "#$uid" bash -c "source \"\$0\" 2>/dev/null; rm -f \"\$0\"; export CI_NETWORK=blocked; exec \"\$@\"" "$envfile" "$@"
' offline "$(id -u)" "$envfile" "$@"
