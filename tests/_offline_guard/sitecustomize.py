"""Network guard that tests/run_suite.py --offline puts in front of every Python test.

run_suite.py --offline adds this folder to PYTHONPATH and sets SIM_OFFLINE=1, so
Python imports this file at start-up in every test and in every Python process a
test starts. Any connection to a host other than this computer then fails at once
with "network blocked by run_suite --offline", which the runner reports as SKIP.
Static hints in the test file alone missed network use inside src/ (for example
src/stage_replicates.py downloading a supplement).
"""
import os
import socket

if os.environ.get("SIM_OFFLINE") == "1":
    MESSAGE = "network blocked by run_suite --offline (SIM_OFFLINE=1)"
    LOCAL = {"localhost", "127.0.0.1", "::1", "0.0.0.0", ""}

    def _remote(address):
        return isinstance(address, tuple) and str(address[0]) not in LOCAL

    _connect, _connect_ex, _getaddrinfo = socket.socket.connect, socket.socket.connect_ex, socket.getaddrinfo

    def connect(self, address):
        if _remote(address):
            raise OSError(MESSAGE)
        return _connect(self, address)

    def connect_ex(self, address):
        if _remote(address):
            raise OSError(MESSAGE)
        return _connect_ex(self, address)

    def getaddrinfo(host, *args, **kwargs):
        if host is not None and (host.decode() if isinstance(host, bytes) else str(host)) not in LOCAL:
            raise socket.gaierror(MESSAGE)
        return _getaddrinfo(host, *args, **kwargs)

    socket.socket.connect, socket.socket.connect_ex, socket.getaddrinfo = connect, connect_ex, getaddrinfo
