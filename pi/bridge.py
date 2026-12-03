#!/usr/bin/env python3
"""sensorlab CAN-brug voor de Raspberry Pi.

Doet twee dingen:
  1. serveert de simulator (dist/sensorlab.html) over http, zodat de kiosk-browser hem lokaal laadt;
  2. geeft CAN-frames door tussen de simulator (WebSocket, JSON) en de CAN-bus (SocketCAN, can0).

De brug is bewust "dom": de simulator bouwt de frames zelf op (ID + 8 bytes). Een nieuwe sensor in de
simulator vraagt dus geen wijziging hier.

Berichten over de WebSocket (één JSON-object per bericht):
  simulator → brug   {"id": 272, "ext": false, "data": [165, 3, 181, 5, 140, 5, 242, 7]}   (ID 0x110, gewone CAN)
  brug → simulator   hetzelfde formaat voor elk ontvangen frame, plus {"type": "status", "text": "..."}

Pakketten op Raspberry Pi OS:  sudo apt install python3-can python3-websockets
Starten (test):                python3 bridge.py --root ../dist
"""
import argparse
import asyncio
import functools
import http.server
import json
import logging
import threading
import time

import can
import websockets

log = logging.getLogger("sensorlab")


class Bridge:
    def __init__(self, bus, channel_text):
        self.bus = bus
        self.channel_text = channel_text
        self.clients = set()
        self.tx = 0
        self.rx = 0
        self.tx_err = 0
        self.last_err = ""
        self._last_err_log = 0.0

    def status(self):
        t = f"{self.channel_text} · {self.tx} verzonden · {self.rx} ontvangen"
        if self.tx_err:
            t += f" · {self.tx_err} zendfouten ({self.last_err})"
        return t

    # ---- simulator → CAN ----
    def send(self, msg):
        try:
            arb = int(msg["id"])
            ext = bool(msg.get("ext", False))
            data = [int(b) & 0xFF for b in msg["data"]][:8]
        except (KeyError, TypeError, ValueError):
            return
        if arb < 0 or arb > (0x1FFFFFFF if ext else 0x7FF):
            return
        try:
            self.bus.send(can.Message(arbitration_id=arb, is_extended_id=ext, data=data), timeout=0.01)
            self.tx += 1
        except can.CanError as e:
            # typisch: geen andere node op de bus (geen ACK) → zendbuffer vol
            self.tx_err += 1
            self.last_err = str(e).split("\n")[0][:60]
            now = time.monotonic()
            if now - self._last_err_log > 5:
                self._last_err_log = now
                log.warning("zendfout: %s (staat er een andere node op de bus en klopt de bitrate?)", self.last_err)

    # ---- CAN → simulator ----
    async def broadcast(self, text):
        dead = []
        for ws in self.clients:
            try:
                await ws.send(text)
            except websockets.ConnectionClosed:
                dead.append(ws)
        for ws in dead:
            self.clients.discard(ws)

    async def can_reader(self):
        reader = can.AsyncBufferedReader()
        can.Notifier(self.bus, [reader], loop=asyncio.get_running_loop())
        while True:
            m = await reader.get_message()
            if m.is_error_frame or m.is_remote_frame:
                continue
            self.rx += 1
            if self.clients:
                await self.broadcast(json.dumps({"id": m.arbitration_id, "ext": m.is_extended_id, "data": list(m.data)}))

    async def status_loop(self):
        while True:
            await asyncio.sleep(2)
            if self.clients:
                await self.broadcast(json.dumps({"type": "status", "text": self.status()}))

    async def handler(self, ws, *_):          # *_ : oudere websockets-versies geven ook `path` mee
        self.clients.add(ws)
        log.info("simulator verbonden (%d)", len(self.clients))
        await ws.send(json.dumps({"type": "status", "text": self.status()}))
        try:
            async for raw in ws:
                try:
                    self.send(json.loads(raw))
                except json.JSONDecodeError:
                    pass
        except websockets.ConnectionClosed:
            pass
        finally:
            self.clients.discard(ws)
            log.info("simulator weg (%d)", len(self.clients))


class Pages(http.server.SimpleHTTPRequestHandler):
    """Serveert de map met sensorlab.html; / stuurt door naar de simulator met CAN aan."""
    def do_GET(self):
        if self.path in ("/", "/index.html"):
            self.send_response(302)
            self.send_header("Location", "/sensorlab.html?can")
            self.end_headers()
            return
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")   # na een update meteen de nieuwe versie
        super().end_headers()

    def log_message(self, *a):
        pass


def start_http(root, port):
    srv = http.server.ThreadingHTTPServer(("0.0.0.0", port), functools.partial(Pages, directory=root))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    log.info("simulator op http://localhost:%d/  (map %s)", port, root)
    return srv


async def main(args):
    kw = {"interface": args.interface, "channel": args.channel}
    if args.interface == "socketcan":
        kw["receive_own_messages"] = False
    bus = can.Bus(**kw)
    text = f"{args.interface}:{args.channel}"
    br = Bridge(bus, text)
    if args.http:
        start_http(args.root, args.http)
    async with websockets.serve(br.handler, args.host, args.port, max_size=2**16):
        log.info("CAN-brug op ws://%s:%d  ↔  %s", args.host, args.port, text)
        await asyncio.gather(br.can_reader(), br.status_loop())


if __name__ == "__main__":
    p = argparse.ArgumentParser(description="sensorlab: simulator serveren en CAN-frames doorgeven")
    p.add_argument("--interface", default="socketcan", help="python-can interface (socketcan, virtual, pcan, udp_multicast …)")
    p.add_argument("--channel", default="can0")
    p.add_argument("--host", default="0.0.0.0", help="0.0.0.0 = ook bereikbaar voor een laptop op hetzelfde netwerk")
    p.add_argument("--port", type=int, default=8765, help="WebSocket-poort")
    p.add_argument("--http", type=int, default=8080, help="http-poort voor de simulator (0 = uit)")
    p.add_argument("--root", default="/opt/sensorlab/www", help="map met sensorlab.html")
    p.add_argument("-v", "--verbose", action="store_true")
    a = p.parse_args()
    logging.basicConfig(level=logging.DEBUG if a.verbose else logging.INFO, format="%(asctime)s %(message)s")
    try:
        asyncio.run(main(a))
    except KeyboardInterrupt:
        pass
