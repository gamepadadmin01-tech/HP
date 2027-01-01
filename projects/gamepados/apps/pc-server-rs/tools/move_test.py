#!/usr/bin/env python3
"""
A phone that changes its connection keeps its player number (2.4.1).

Starts a dry-run server (no virtual pad, no window) and plays the phones with
real sockets. Two phones have different clocks; one phone has the same clock at
every address (127.0.0.1, 127.0.0.2, ... stand for Wi-Fi, USB tether, ...).

  1. phone A plays, then goes on at another address 0.2 s later
  2. a frame of A that arrives late from the old address changes nothing
  3. phone B joins at once with a pad of its own, and A keeps player 1
  4. B leaves; A goes to USB debugging (another clock) 0.7 s after its last frame
  5. phone C joins over USB debugging while A plays: its own pad after 0.2 s

Usage:
    cargo build --release
    python tools/move_test.py [path to the server exe] [--port 7815]
"""
import argparse
import os
import socket
import struct
import subprocess
import sys
import tempfile
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_EXE = os.path.join(os.path.dirname(HERE), "target", "release", "pc-server-rs.exe")
FAILS = []


def check(name, ok, detail=""):
    print(("  PASS  " if ok else "  FAIL  ") + name + ((" - " + str(detail)) if detail != "" else ""))
    if not ok:
        FAILS.append(name)


def frame(ts, buttons=0):
    # ts | buttons | LT RT | LX LY RX RY | token (0: no key, accepted from this PC itself, 127.x)
    return struct.pack("<QHBBBBBBI", ts, buttons, 0, 0, 128, 128, 128, 128, 0)


class Phone:
    """A phone: its clock never jumps, whatever address it sends from."""

    def __init__(self, started_seconds_ago, port):
        self.offset = int(started_seconds_ago * 1e9) - time.monotonic_ns()
        self.port = port
        self.socks = {}

    def clock(self):
        return time.monotonic_ns() + self.offset

    def sock(self, addr):
        if addr not in self.socks:
            s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            s.bind((addr, 0))
            s.settimeout(0.02)
            self.socks[addr] = s
        return self.socks[addr]

    def send(self, addr, ts=None):
        """One frame; True if it was answered."""
        s = self.sock(addr)
        ts = ts or self.clock()
        s.sendto(frame(ts), ("127.0.0.1", self.port))
        end = time.monotonic() + 0.02
        while time.monotonic() < end:
            try:
                r = s.recv(64)
            except OSError:
                break
            if r[:3] == b"ACK" and struct.unpack("<Q", r[3:11])[0] == ts:
                return True
        return False

    def play(self, addr, seconds):
        """Send for a while. Seconds until the first answer (None: never)."""
        t0 = time.monotonic()
        first = None
        while time.monotonic() - t0 < seconds:
            if self.send(addr) and first is None:
                first = time.monotonic() - t0
            time.sleep(0.005)
        return first


class Cable:
    """The USB-debugging page: a WebSocket with calendar milliseconds as its clock."""

    def __init__(self, port):
        self.s = socket.create_connection(("127.0.0.1", port))
        self.s.sendall(b"GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                       b"Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n")
        head = b""
        while not head.endswith(b"\r\n\r\n"):
            head += self.s.recv(1)
        self.s.settimeout(0.02)
        self.buf = b""

    def play(self, seconds, before_each=lambda: None):
        t0 = time.monotonic()
        first = None
        while time.monotonic() - t0 < seconds:
            before_each()
            self.s.sendall(b"\x82" + bytes([0x80 | 20]) + b"\0\0\0\0" + frame(int(time.time() * 1000)))
            time.sleep(0.003)
            try:
                self.buf += self.s.recv(4096)
            except OSError:
                pass
            if first is None and b"ACK" in self.buf:
                first = time.monotonic() - t0
            self.buf = self.buf[-16:]
        return first


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("exe", nargs="?", default=DEFAULT_EXE)
    ap.add_argument("--port", type=int, default=7815)
    a = ap.parse_args()
    # The update address points nowhere: a test start must never be counted as a new PC on the website.
    env = dict(os.environ, LOCALAPPDATA=tempfile.mkdtemp(prefix="osapp-move-test-"), ANDROID_ADB_SERVER_PORT="8789",
               GAMEPAD_UPDATE_URL="http://127.0.0.1:9/api/version")
    srv = subprocess.Popen([a.exe, "--dry-run", "--no-gui", "--no-qr", "--port", str(a.port), "--lan-ip", "192.168.1.34"],
                           stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, env=env)
    lines = []
    threading.Thread(target=lambda: [lines.append(l.decode("utf-8", "replace").strip()) for l in srv.stderr], daemon=True).start()
    said = lambda text: [l for l in lines if l.startswith("Controller session") and text in l]
    pads = lambda: len(said("session +"))  # how many pads were handed out so far

    def once(text):
        """The server said this exactly once (its line may arrive a moment after its answer)."""
        end = time.monotonic() + 1
        while not said(text) and time.monotonic() < end:
            time.sleep(0.01)
        return len(said(text)) == 1

    try:
        for _ in range(100):
            if any("ws      :" in l for l in lines):
                break
            time.sleep(0.05)

        print("\n[1] phone A goes to another address 0.2 s after its last frame")
        A = Phone(100_000, a.port)
        check("A is answered", A.play("127.0.0.1", 0.3) is not None)
        old_ts = A.clock()
        time.sleep(0.2)
        t = A.play("127.0.0.2", 0.3)
        check("answered at the new address at once", t is not None and t < 0.1, t)
        check("the same pad, not a second one", once("127.0.0.1 -> 127.0.0.2") and pads() == 1, said(""))

        print("\n[2] a late frame from the old address")
        check("is not answered", not A.send("127.0.0.1", old_ts))
        check("and makes no pad", pads() == 1)

        print("\n[3] phone B joins while A plays")
        B = Phone(9_000, a.port)
        check("B is answered at once", B.send("127.0.0.3"))
        check("with a pad of its own", once("+127.0.0.3 (active=2)"))
        check("A plays on", A.send("127.0.0.2"))

        print("\n[4] B leaves, then A goes to USB debugging")
        A.play("127.0.0.2", 4.5)  # B is dropped after 3 to 4 s
        check("B's pad is gone", once("-127.0.0.3"), said("-"))
        time.sleep(0.7)
        cable = Cable(a.port)
        t = cable.play(0.4)
        check("answered at once", t is not None and t < 0.1, t)
        check("the same pad", once("127.0.0.2 -> usb:") and pads() == 2, said("->"))
        cable.s.close()
        time.sleep(0.5)

        print("\n[5] phone C joins over USB debugging while A plays")
        A.play("127.0.0.2", 0.3)
        n = pads()
        t = Cable(a.port).play(1.0, before_each=lambda: A.sock("127.0.0.2").sendto(frame(A.clock()), ("127.0.0.1", a.port)))
        check("C gets its own pad after 0.2 s", t is not None and 0.15 < t < 0.4 and once("+usb:"), t)
        check("A is still there", A.play("127.0.0.2", 0.15) is not None and pads() == n + 1)   # one answer per 100 ms since 2.4.3
    finally:
        srv.terminate()
        # The server's adb goes on without it, and a second adb can keep the phone away from the normal one.
        adb = os.path.join(HERE, "..", "..", "..", "tools", "platform-tools", "adb.exe")
        if os.path.exists(adb):
            subprocess.run([adb, "kill-server"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if FAILS:
        print("\nThe server said:\n  " + "\n  ".join(said("")))
    print("\nALL CHECKS PASSED" if not FAILS else "\nFAILED: " + ", ".join(FAILS))
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
