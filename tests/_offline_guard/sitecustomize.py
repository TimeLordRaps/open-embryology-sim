"""Network guards that tests/run_suite.py and build_local_data.py put in front of Python.

Adding this folder to PYTHONPATH makes Python import this file at start-up, in the
process and in every Python process it starts. Two switches, either or both:

SIM_OFFLINE=1 (run_suite.py --offline): any connection to a host other than this
computer fails at once with "network blocked by run_suite --offline", which the
runner reports as SKIP. Static hints in the test file alone missed network use
inside src/ (for example src/stage_replicates.py downloading a supplement).

SIM_NO_ATLAS=1 (set for every job in .github/workflows/ci.yml): a connection to the
de Bakker et al. (2016) atlas site fails at once with "atlas download blocked
(SIM_NO_ATLAS=1)", which the runner reports as SKIP and build_local_data.py as kept
off. The atlas files are CC BY-NC-ND 4.0, so they are read only on the user's own
computer, never on GitHub's (docs/obtaining_data.md). Other hosts are not affected.
The atlas hosts are also taken out of any proxy, so that a proxy cannot carry the
connection past this check.
"""
import os
import socket

OFFLINE = os.environ.get("SIM_OFFLINE") == "1"
NO_ATLAS = os.environ.get("SIM_NO_ATLAS") == "1"
OFFLINE_MESSAGE = "network blocked by run_suite --offline (SIM_OFFLINE=1)"
ATLAS_MESSAGE = "atlas download blocked (SIM_NO_ATLAS=1): the de Bakker atlas is not read on this machine"
ATLAS_HOSTS = ("3dembryo.nl",)  # and every name under it, such as 3datlas.3dembryo.nl
LOCAL = {"localhost", "127.0.0.1", "::1", "0.0.0.0", ""}


def atlas_host(host):
    name = (host.decode() if isinstance(host, bytes) else str(host)).strip().rstrip(".").lower()
    return any(name == h or name.endswith("." + h) for h in ATLAS_HOSTS)


def refusal(host):
    """The message that refuses a connection to host, or None when it is allowed."""
    if host is None:
        return None
    name = host.decode() if isinstance(host, bytes) else str(host)
    if NO_ATLAS and atlas_host(name):
        return ATLAS_MESSAGE
    if OFFLINE and name not in LOCAL:
        return OFFLINE_MESSAGE
    return None


if OFFLINE:
    # A proxy on this computer (HTTPS_PROXY=http://127.0.0.1:...) would otherwise be an
    # allowed local connection that then reaches any host: drop proxy settings for this
    # process and every process it starts, and bypass any system proxy (no_proxy=*).
    for _name in [k for k in os.environ if k.lower() in ("http_proxy", "https_proxy", "all_proxy")]:
        del os.environ[_name]
    os.environ["no_proxy"] = os.environ["NO_PROXY"] = "*"
elif NO_ATLAS:
    # Send the atlas hosts past any proxy, so that the name lookup below refuses them.
    _bypass = [p.strip() for p in (os.environ.get("no_proxy") or os.environ.get("NO_PROXY") or "").split(",")
               if p.strip()]
    _bypass += [h for h in ATLAS_HOSTS + tuple("." + h for h in ATLAS_HOSTS) if h not in _bypass]
    os.environ["no_proxy"] = os.environ["NO_PROXY"] = ",".join(_bypass)

if OFFLINE or NO_ATLAS:
    _connect, _connect_ex, _getaddrinfo = socket.socket.connect, socket.socket.connect_ex, socket.getaddrinfo

    def _refused(address):
        return refusal(address[0]) if isinstance(address, tuple) else None

    def connect(self, address):
        message = _refused(address)
        if message:
            raise OSError(message)
        return _connect(self, address)

    def connect_ex(self, address):
        message = _refused(address)
        if message:
            raise OSError(message)
        return _connect_ex(self, address)

    def getaddrinfo(host, *args, **kwargs):
        message = refusal(host)
        if message:
            raise socket.gaierror(message)
        return _getaddrinfo(host, *args, **kwargs)

    socket.socket.connect, socket.socket.connect_ex, socket.getaddrinfo = connect, connect_ex, getaddrinfo
