"""One accepted systemd Unix socket, one offline decision. No standalone listener."""
import os
import socket
import struct
import sys
from pathlib import Path


def main():
    if len(sys.argv) != 1 or os.geteuid() == 0:
        return 1
    with socket.socket(fileno=0) as conn:
        if conn.family != socket.AF_UNIX or conn.type != socket.SOCK_STREAM:
            return 1
        _, uid, _ = struct.unpack('3i', conn.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, 12))
        if uid in (0, os.geteuid()):
            return 1
        conn.settimeout(3)
        data = bytearray()
        while len(data) <= 1024:
            part = conn.recv(1025 - len(data))
            if not part:
                break
            data.extend(part)
        if not data or len(data) > 1024 or not data.isascii() or any(x < 32 for x in data):
            return 1
        # Only public fixture identifiers and digests. No paths are accepted.
        worker = Path(__file__).resolve().with_name('decision.js')
        os.execve(str(worker.parents[3] / 'bin' / 'node'), ['node', str(worker), str(uid), data.decode('ascii')], {})
    return 1


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (OSError, ValueError):
        sys.exit(1)
