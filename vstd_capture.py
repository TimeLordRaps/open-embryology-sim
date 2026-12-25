"""Run a test command, tee stdout to a declared output file, propagate exit code.

Used by the vstd_*_manifest.json generic-run manifests so the captured output
file exists for receipt bundling and byte-identical reproduction checks.
"""
import subprocess
import sys
from pathlib import Path


def main() -> int:
    if len(sys.argv) < 3:
        print("usage: vstd_capture.py <output.txt> -- <command...>", file=sys.stderr)
        return 2
    output = Path(sys.argv[1])
    separator = sys.argv.index("--")
    command = sys.argv[separator + 1:]
    proc = subprocess.run(command, capture_output=True, text=True)
    output.write_bytes(proc.stdout.encode("utf-8"))
    sys.stdout.write(proc.stdout)
    sys.stderr.write(proc.stderr)
    return proc.returncode


if __name__ == "__main__":
    raise SystemExit(main())
