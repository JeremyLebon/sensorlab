#!/usr/bin/env python3
"""sensorlab-brug voor de Raspberry Pi van een labopost.

De student verbindt zijn laptop met de wifi van de post en surft naar http://10.42.0.1. De simulator draait in de
browser van de laptop; de Pi serveert enkel de pagina en geeft de CAN-frames door. Alles op één poort:

  /                 → /sensorlab.html?can   (simulator, verbindt zelf met /ws)
  /ws               WebSocket: frames simulator ↔ CAN-bus (JSON)
  /diag             diagnosepagina voor de docent (diag.html)
  /api/status       alles wat de diagnosepagina toont (JSON)
  /api/config       GET: post, rol, bitrate · POST {pin, rol, bitrate}: aanpassen (docentencode)

Gedrag op de bus
  - Eén bestuurder per post: de eerste laptop die frames stuurt, bestuurt de post. Andere laptops kijken mee
    (hun frames gaan niet op de bus) tot ze de besturing overnemen ({"type": "take"}). Zendt de bestuurder langer
    dan TIMEOUT s niets (tabblad op de achtergrond, laptop dicht), dan neemt een laptop die wel zendt automatisch over.
  - Vast ritme: de brug zendt elk CAN-ID zelf op zijn frequentie (die de simulator in zijn hello meegeeft) met
    de laatste data. Haperende wifi of een trage laptop verandert het ritme op de bus dus niet. Komt er langer dan TIMEOUT s niets binnen voor een ID, dan stopt de brug met dat ID:
    het display ziet een echte time-out (laptop weg, browser dicht).
  - Rol: de post zendt enkel de frames van zijn sensor (ID-blok, zie ROLES), plus de toestand van de wagen
    (0x170, SIM_VOERTUIG). Rol "alle" laat alles door.
  - Bitrate: bij het starten en bij een wijziging zet de brug can0 zelf op de gekozen bitrate (ip link, vraagt
    NET_ADMIN; in de container via cap_add).

Berichten op /ws (JSON, één object per bericht)
  simulator → brug  {"id": 272, "ext": false, "data": [...8 bytes]}
                    {"type": "hello", "ua": "...", "frames": [[272, "LIDAR_SECT_1", 10], ...]}
                    {"type": "take"}
  brug → simulator  ontvangen frames in hetzelfde formaat, {"type": "status", "text": "..."},
                    {"type": "config", "post": 3, "rol": "lidar", "bitrate": 250000},
                    {"type": "role", "ctl": true, "clients": 2}

Configuratie: /etc/sensorlab/sensorlab.conf (KEY=waarde, van de bootpartitie) en daarboven de wijzigingen van de
diagnosepagina in /var/lib/sensorlab/config.json.
Lokaal testen: python3 pi/bridge.py --interface virtual --root dist --http 8081
"""
import argparse
import asyncio
import glob
import json
import logging
import os
import pathlib
import shutil
import socket
import subprocess
import time

import can
from aiohttp import web, WSMsgType

log = logging.getLogger("sensorlab")
HERE = pathlib.Path(__file__).resolve().parent
TIMEOUT = 1.0           # s zonder nieuw frame voor een ID → de brug stopt met dat ID
ROLES = {               # ID-blok per rol (zie docs/can.md)
    "lidar": (0x110, 0x11F), "radar": (0x120, 0x12F), "ultra": (0x130, 0x13F),
    "gnss": (0x140, 0x14F), "imu": (0x150, 0x15F), "cam": (0x160, 0x16F), "alle": (0x000, 0x7FF),
}
VEHICLE = (0x170, 0x17F)  # SIM_VOERTUIG e.a.: hoort bij geen sensor, elke post zendt het
ROLE_LABEL = {"lidar": "Lidar", "radar": "Radar", "ultra": "Ultrasoon", "gnss": "GNSS + odometrie",
              "imu": "IMU", "cam": "Camera", "alle": "Alle sensoren"}
BITRATES = (125000, 250000, 500000, 1000000)


# ---------- configuratie ----------
def read_conf(path):
    out = {}
    try:
        for line in pathlib.Path(path).read_text(encoding="utf-8").splitlines():
            line = line.split("#", 1)[0].strip()
            if "=" in line:
                k, v = line.split("=", 1)
                out[k.strip().upper()] = v.strip().strip('"').strip("'")
    except OSError:
        pass
    return out


class Config:
    def __init__(self, conf_path, state_path):
        self.conf_path, self.state_path = conf_path, pathlib.Path(state_path)
        self.load()

    def load(self):
        c = read_conf(self.conf_path)
        self.file = c
        self.post = int(c.get("POST", "0") or 0)
        self.rol = c.get("ROL", "alle").lower()
        self.bitrate = int(c.get("BITRATE", "250000") or 250000)
        self.pin = c.get("PIN", "")
        try:
            over = json.loads(self.state_path.read_text())
            self.rol = over.get("rol", self.rol)
            self.bitrate = int(over.get("bitrate", self.bitrate))
        except (OSError, ValueError):
            pass
        if self.rol not in ROLES:
            self.rol = "alle"

    def save(self):
        try:
            self.state_path.parent.mkdir(parents=True, exist_ok=True)
            self.state_path.write_text(json.dumps({"rol": self.rol, "bitrate": self.bitrate}))
            return True
        except OSError as e:
            log.warning("instellingen niet bewaard: %s", e)
            return False

    def public(self):
        return {"type": "config", "post": self.post, "rol": self.rol, "rolLabel": ROLE_LABEL[self.rol],
                "bitrate": self.bitrate}


# ---------- hulpjes voor de diagnose (werken ook zonder Pi: dan "—") ----------
def run(*cmd, timeout=1.5):
    if not shutil.which(cmd[0]):
        return None
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout).stdout
    except (OSError, subprocess.SubprocessError):
        return None


def rd(path, default=None):
    try:
        return pathlib.Path(path).read_text().strip().strip("\x00")
    except OSError:
        return default


def can_link(ch):
    """Toestand van een SocketCAN-interface uit `ip -details -statistics -json link show`."""
    out = run("ip", "-details", "-statistics", "-json", "link", "show", ch)
    if not out:
        return None
    try:
        d = json.loads(out)[0]
    except (ValueError, IndexError):
        return None
    info = (d.get("linkinfo") or {}).get("info_data") or {}
    st = (d.get("stats64") or d.get("stats") or {})
    xs = (d.get("linkinfo") or {}).get("info_xstats") or {}
    return {
        "up": "UP" in d.get("flags", []), "operstate": d.get("operstate"),
        "state": info.get("state"), "bitrate": (info.get("bittiming") or {}).get("bitrate"),
        "berr_tx": (info.get("berr_counter") or {}).get("tx"), "berr_rx": (info.get("berr_counter") or {}).get("rx"),
        "restarts": xs.get("restarts"), "bus_off": xs.get("bus_off"),
        "rx_packets": (st.get("rx") or {}).get("packets"), "tx_packets": (st.get("tx") or {}).get("packets"),
        "rx_errors": (st.get("rx") or {}).get("errors"), "tx_errors": (st.get("tx") or {}).get("errors"),
        "tx_dropped": (st.get("tx") or {}).get("dropped"),
    }


def set_bitrate(ch, bitrate):
    """can0 op een andere bitrate zetten (ip link, root of NET_ADMIN). Geeft een foutmelding terug of ''."""
    if not shutil.which("ip"):
        return "ip (iproute2) ontbreekt"
    cmds = [["ip", "link", "set", ch, "down"],
            ["ip", "link", "set", ch, "type", "can", "bitrate", str(bitrate), "restart-ms", "100"],
            ["ip", "link", "set", ch, "up"]]
    for c in cmds:
        r = subprocess.run(c, capture_output=True, text=True)
        if r.returncode:
            return (r.stderr or r.stdout).strip()[:120]
    return ""


def pi_info():
    temp = rd("/sys/class/thermal/thermal_zone0/temp")
    thr = run("vcgencmd", "get_throttled")
    if thr:
        thr = thr.strip().split("=")[-1]
    else:   # in de container geen vcgencmd: via sysfs (pad verschilt tussen Pi 4 en Pi 5)
        hits = glob.glob("/sys/devices/platform/soc*/*firmware*/get_throttled") + glob.glob("/sys/devices/platform/*/*/*firmware*/get_throttled")
        thr = rd(hits[0]) if hits else None
        thr = ("0x" + thr) if thr and not thr.startswith("0x") else thr
    try:
        thr_val = int(thr, 16) if thr and thr.startswith("0x") else (int(thr, 16) if thr else None)
    except ValueError:
        thr_val = None
    du = shutil.disk_usage("/")
    mem = {}
    for line in (rd("/proc/meminfo", "") or "").splitlines():
        k, _, v = line.partition(":")
        if k in ("MemTotal", "MemAvailable"):
            mem[k] = int(v.split()[0]) // 1024
    return {
        "model": rd("/proc/device-tree/model", socket.gethostname()),
        "host": socket.gethostname(),
        "temp": round(int(temp) / 1000, 1) if temp and temp.isdigit() else None,
        "throttled": thr_val,
        "load": os.getloadavg()[0] if hasattr(os, "getloadavg") else None,
        "mem_free_mb": mem.get("MemAvailable"), "mem_total_mb": mem.get("MemTotal"),
        "disk_free_gb": round(du.free / 1e9, 1),
        "uptime_s": int(float((rd("/proc/uptime", "0") or "0").split()[0])),
    }


def wifi_info():
    out = run("iw", "dev")
    if not out:
        return None
    w = {"iface": None, "ssid": None, "channel": None, "mode": None, "stations": None}
    for line in out.splitlines():
        s = line.strip()
        if s.startswith("Interface "):
            w["iface"] = s.split()[1]
        elif s.startswith("ssid "):
            w["ssid"] = s[5:]
        elif s.startswith("channel "):
            w["channel"] = s.split()[1]
        elif s.startswith("type "):
            w["mode"] = s.split()[1]
    if w["iface"]:
        st = run("iw", "dev", w["iface"], "station", "dump")
        if st is not None:
            w["stations"] = st.count("Station ")
    return w


# ---------- de brug ----------
class Client:
    def __init__(self, ws, ip, ua):
        self.ws, self.ip, self.ua = ws, ip, ua
        self.since, self.rx, self.last_rx = time.time(), 0, 0.0
        self.frames = {}


class Bridge:
    def __init__(self, bus, channel_text, channel, cfg, args):
        self.bus, self.channel_text, self.channel, self.cfg, self.args = bus, channel_text, channel, cfg, args
        self.clients, self.ctl = [], None
        self.tx = self.rx = self.tx_err = self.filtered = 0
        self.last_err, self.last_err_t, self._last_err_log = "", 0.0, 0.0
        self.out = {}           # id → {data, ext, period, last_rx, last_tx, n}
        self.seen = {}          # id → {n, last, data, hz}  frames van andere nodes (display)
        self.names = {}         # id → naam (van de simulator)
        self.hz = {}            # id → zendfrequentie (van de simulator)
        self.started = time.time()
        self.bitrate_err = ""
        self.version = os.environ.get("SENSORLAB_VERSION", "dev")

    # -- zenden --
    def allowed(self, arb):
        if VEHICLE[0] <= arb <= VEHICLE[1]:      # toestand van de eigen wagen: op elke post
            return True
        lo, hi = ROLES[self.cfg.rol]
        return lo <= arb <= hi

    def _send(self, arb, ext, data):
        try:
            self.bus.send(can.Message(arbitration_id=arb, is_extended_id=ext, data=data), timeout=0.01)
            self.tx += 1
            return True
        except can.CanError as e:
            # typisch: geen andere node op de bus (geen ACK) of verkeerde bitrate → zendbuffer vol
            self.tx_err += 1
            self.last_err, self.last_err_t = str(e).split("\n")[0][:80], time.time()
            now = time.monotonic()
            if now - self._last_err_log > 5:
                self._last_err_log = now
                log.warning("zendfout: %s (staat er een andere node op de bus en klopt de bitrate?)", self.last_err)
            return False

    def from_sim(self, cl, msg):
        try:
            arb = int(msg["id"])
            ext = bool(msg.get("ext", False))
            data = [int(b) & 0xFF for b in msg["data"]][:8]
        except (KeyError, TypeError, ValueError):
            return
        if arb < 0 or arb > (0x1FFFFFFF if ext else 0x7FF):
            return
        cl.rx += 1
        cl.last_rx = time.monotonic()
        if self.ctl is None:                       # eerste laptop die zendt, bestuurt de post
            self.ctl = cl
            asyncio.ensure_future(self.push_roles())
        elif cl is not self.ctl and cl.last_rx - self.ctl.last_rx > TIMEOUT:
            # de bestuurder zendt niet meer (tabblad op de achtergrond of geminimaliseerd: de browser pauzeert de
            # simulatie) → een laptop die wel zendt, neemt automatisch over
            log.info("besturing automatisch naar %s: %s zendt al %.1f s niets", cl.ip, self.ctl.ip, cl.last_rx - self.ctl.last_rx)
            self.ctl = cl
            asyncio.ensure_future(self.push_roles())
        if cl is not self.ctl:
            return
        if not self.allowed(arb):
            self.filtered += 1
            return
        now = time.monotonic()
        o = self.out.get(arb)
        if o:
            dt = now - o["last_rx"]
            if 0.005 < dt < TIMEOUT:
                o["meas"] = 0.8 * o["meas"] + 0.2 * dt if o["meas"] else dt
            o.update(data=data, ext=ext, last_rx=now, fresh=o["fresh"] + 1)
        else:
            o = self.out[arb] = {"data": data, "ext": ext, "meas": 0.0, "last_rx": now, "last_tx": 0.0, "n": 0, "held": 0, "fresh": 1}
        hz = self.hz.get(arb)
        o["period"] = 1 / hz if hz else o["meas"]
        if not hz and self._send(arb, ext, data):      # ritme onbekend: meteen doorgeven
            o["last_tx"], o["fresh"] = now, 0
            o["n"] += 1

    async def scheduler(self):
        """Vast ritme: elk ID op zijn eigen frequentie (uit de hello van de simulator), met de laatste data.
        Haperende wifi of een trage browser verandert het ritme op de bus dus niet; geen nieuwe data → de
        laatste waarde opnieuw (geteld als "opgevangen"), tot TIMEOUT."""
        while True:
            await asyncio.sleep(0.002)
            now = time.monotonic()
            for arb, o in list(self.out.items()):
                if now - o["last_rx"] > TIMEOUT:
                    continue                       # laptop weg: stoppen, het display ziet een time-out
                p = o["period"]
                if not p or now - o["last_tx"] < (p if arb in self.hz else p * 1.2):
                    continue
                if self._send(arb, o["ext"], o["data"]):
                    # in fase blijven: volgende zending één periode na de vorige geplande, niet na nu
                    o["last_tx"] = o["last_tx"] + p if arb in self.hz and now - o["last_tx"] < 2 * p else now
                    o["n"] += 1
                    if not o["fresh"]:
                        o["held"] += 1
                    o["fresh"] = 0

    # -- ontvangen --
    async def broadcast(self, text):
        for cl in list(self.clients):
            try:
                await cl.ws.send_str(text)
            except (ConnectionError, RuntimeError):
                pass

    async def can_reader(self):
        reader = can.AsyncBufferedReader()
        can.Notifier(self.bus, [reader], loop=asyncio.get_running_loop())
        while True:
            m = await reader.get_message()
            if m.is_error_frame or m.is_remote_frame:
                continue
            self.rx += 1
            now = time.time()
            s = self.seen.setdefault(m.arbitration_id, {"n": 0, "last": now, "hz": 0.0})
            dt = now - s["last"]
            if s["n"] and 0 < dt < 5:
                s["hz"] = 0.8 * s["hz"] + 0.2 / dt if s["hz"] else 1 / dt
            s.update(n=s["n"] + 1, last=now, data=list(m.data))
            if self.clients:
                await self.broadcast(json.dumps({"id": m.arbitration_id, "ext": m.is_extended_id, "data": list(m.data)}))

    def status_text(self):
        t = f"{self.channel_text} · {self.cfg.bitrate // 1000} kbit/s · {self.tx} verzonden · {self.rx} ontvangen"
        if self.tx_err:
            t += f" · {self.tx_err} zendfouten ({self.last_err})"
        return t

    async def push_roles(self):
        for cl in list(self.clients):
            try:
                await cl.ws.send_str(json.dumps({"type": "role", "ctl": cl is self.ctl, "clients": len(self.clients)}))
            except (ConnectionError, RuntimeError):
                pass

    async def status_loop(self):
        while True:
            await asyncio.sleep(2)
            if self.clients:
                await self.broadcast(json.dumps({"type": "status", "text": self.status_text()}))

    # -- http --
    async def ws_handler(self, request):
        ws = web.WebSocketResponse(heartbeat=5, max_msg_size=2**16)
        await ws.prepare(request)
        cl = Client(ws, request.remote, request.headers.get("User-Agent", ""))
        self.clients.append(cl)
        log.info("laptop verbonden: %s (%d)", cl.ip, len(self.clients))
        await ws.send_str(json.dumps(self.cfg.public()))
        await ws.send_str(json.dumps({"type": "status", "text": self.status_text()}))
        await self.push_roles()
        try:
            async for m in ws:
                if m.type != WSMsgType.TEXT:
                    continue
                try:
                    msg = json.loads(m.data)
                except ValueError:
                    continue
                t = msg.get("type")
                if t is None:
                    self.from_sim(cl, msg)
                elif t == "take":
                    self.ctl = cl
                    log.info("besturing overgenomen door %s", cl.ip)
                    await self.push_roles()
                elif t == "hello":
                    cl.ua = msg.get("ua", cl.ua)
                    for f in msg.get("frames", []):
                        try:
                            self.names[int(f[0])] = str(f[1])[:24]
                            if len(f) > 2 and f[2] and 0.2 <= float(f[2]) <= 200:
                                self.hz[int(f[0])] = float(f[2])
                        except (ValueError, TypeError, IndexError):
                            pass
        finally:
            self.clients.remove(cl)
            if self.ctl is cl:
                self.ctl = None
            log.info("laptop weg: %s (%d)", cl.ip, len(self.clients))
            await self.push_roles()
        return ws

    def status(self):
        now_m, now = time.monotonic(), time.time()
        link = can_link(self.channel) if self.args.interface == "socketcan" else None
        disp = self.seen.get(0x100)
        frames_out = [{"id": arb, "name": self.names.get(arb, ""), "period_ms": round(o["period"] * 1000) if o["period"] else None,
                       "age_ms": round((now_m - o["last_rx"]) * 1000), "n": o["n"], "held": o["held"], "hz": self.hz.get(arb),
                       "active": now_m - o["last_rx"] <= TIMEOUT} for arb, o in sorted(self.out.items())]
        frames_in = [{"id": arb, "name": "SIM_BESTURING" if arb == 0x100 else self.names.get(arb, ""), "n": s["n"],
                      "hz": round(s["hz"], 1), "age_ms": round((now - s["last"]) * 1000), "data": s.get("data")}
                     for arb, s in sorted(self.seen.items())]
        # busbelasting: ±111 bits per standaard frame met 8 bytes (incl. stuffing), alle actieve frames samen
        bits = sum(111 / o["period"] for o in self.out.values() if o["period"] and now_m - o["last_rx"] <= TIMEOUT)
        bits += sum(111 * s["hz"] for s in self.seen.values() if now - s["last"] < 2)
        return {
            "version": self.version, "uptime_s": int(now - self.started),
            "config": {**self.cfg.public(), "pin_set": bool(self.cfg.pin), "file": self.cfg.conf_path,
                       "ssid": self.cfg.file.get("SSID"), "kanaal": self.cfg.file.get("KANAAL")},
            "can": {"interface": self.args.interface, "channel": self.channel, "link": link,
                    "tx": self.tx, "rx": self.rx, "tx_err": self.tx_err, "last_err": self.last_err,
                    "last_err_age_s": round(now - self.last_err_t) if self.last_err_t else None,
                    "filtered": self.filtered, "bitrate_err": self.bitrate_err,
                    "load_pct": round(100 * bits / self.cfg.bitrate, 1) if self.cfg.bitrate else None,
                    "display_age_s": round(now - disp["last"], 1) if disp else None,
                    "frames_out": frames_out, "frames_in": frames_in},
            "clients": [{"ip": c.ip, "ua": c.ua[:90], "since_s": int(now - c.since), "ctl": c is self.ctl,
                         "rx": c.rx, "last_rx_ms": round((now_m - c.last_rx) * 1000) if c.last_rx else None}
                        for c in self.clients],
            "pi": pi_info(), "wifi": wifi_info(),
        }

    async def api_status(self, request):
        return web.json_response(self.status(), headers={"Cache-Control": "no-store"})

    async def api_config(self, request):
        if request.method == "GET":
            return web.json_response(self.cfg.public())
        try:
            body = await request.json()
        except ValueError:
            return web.json_response({"ok": False, "err": "ongeldige aanvraag"}, status=400)
        if self.cfg.pin and str(body.get("pin", "")) != self.cfg.pin:
            return web.json_response({"ok": False, "err": "verkeerde code"}, status=403)
        msg = []
        rol = str(body.get("rol", self.cfg.rol)).lower()
        if rol in ROLES and rol != self.cfg.rol:
            self.cfg.rol = rol
            self.out.clear()
            msg.append("rol: " + ROLE_LABEL[rol])
        try:
            br = int(body.get("bitrate", self.cfg.bitrate))
        except (TypeError, ValueError):
            br = self.cfg.bitrate
        if br in BITRATES and br != self.cfg.bitrate:
            self.cfg.bitrate = br
            self.apply_bitrate()
            msg.append(f"bitrate: {br // 1000} kbit/s" + (f" (FOUT: {self.bitrate_err})" if self.bitrate_err else ""))
        saved = self.cfg.save()
        await self.broadcast(json.dumps(self.cfg.public()))
        return web.json_response({"ok": True, "saved": saved, "msg": ", ".join(msg) or "niets gewijzigd"})

    def apply_bitrate(self):
        if self.args.interface != "socketcan" or self.args.no_bitrate:
            self.bitrate_err = ""
            return
        link = can_link(self.channel)
        if link and link.get("bitrate") == self.cfg.bitrate and link.get("up"):
            self.bitrate_err = ""
            return
        self.bitrate_err = set_bitrate(self.channel, self.cfg.bitrate)
        if self.bitrate_err:
            log.warning("bitrate niet ingesteld: %s", self.bitrate_err)
        else:
            log.info("%s op %d kbit/s", self.channel, self.cfg.bitrate // 1000)

    async def index(self, request):
        if request.headers.get("Upgrade", "").lower() == "websocket":   # oudere simulator: ws://host:8765/
            return await self.ws_handler(request)
        raise web.HTTPFound("/sensorlab.html?can")

    def file(self, path):
        async def h(request):
            return web.FileResponse(path, headers={"Cache-Control": "no-cache"})   # na een update meteen de nieuwe versie
        return h


def open_bus(args):
    kw = {"interface": args.interface, "channel": args.channel}
    if args.interface == "socketcan":
        kw["receive_own_messages"] = False
    return can.Bus(**kw)


async def main(args):
    cfg = Config(args.conf, args.state)
    br = Bridge(None, f"{args.interface}:{args.channel}", args.channel, cfg, args)
    br.apply_bitrate()                      # vóór het openen van de bus
    br.bus = open_bus(args)
    app = web.Application()
    root = pathlib.Path(args.root)
    app.router.add_get("/", br.index)
    app.router.add_get("/index.html", br.index)
    app.router.add_get("/sensorlab.html", br.file(root / "sensorlab.html"))
    app.router.add_get("/diag", br.file(HERE / "diag.html" if (HERE / "diag.html").exists() else root / "diag.html"))
    app.router.add_get("/ws", br.ws_handler)
    app.router.add_get("/api/status", br.api_status)
    app.router.add_get("/api/config", br.api_config)
    app.router.add_post("/api/config", br.api_config)
    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    for port in {args.http, args.port} - {0}:           # 80 voor de pagina, 8765 voor oudere simulatorversies
        await web.TCPSite(runner, args.host, port).start()
        log.info("luistert op poort %d", port)
    log.info("post %s · %s · %s · %d kbit/s", cfg.post, ROLE_LABEL[cfg.rol], br.channel_text, cfg.bitrate // 1000)
    await asyncio.gather(br.can_reader(), br.status_loop(), br.scheduler())


if __name__ == "__main__":
    p = argparse.ArgumentParser(description="sensorlab: simulator serveren, CAN-frames doorgeven, diagnose")
    p.add_argument("--interface", default="socketcan", help="python-can interface (socketcan, virtual, udp_multicast …)")
    p.add_argument("--channel", default="can0")
    p.add_argument("--host", default="0.0.0.0")
    p.add_argument("--http", type=int, default=80, help="poort voor pagina, /ws en diagnose")
    p.add_argument("--port", type=int, default=8765, help="extra poort (oudere simulatorversies: ws://host:8765)")
    p.add_argument("--root", default="/opt/sensorlab/www", help="map met sensorlab.html")
    p.add_argument("--conf", default="/etc/sensorlab/sensorlab.conf")
    p.add_argument("--state", default="/var/lib/sensorlab/config.json")
    p.add_argument("--no-bitrate", action="store_true", help="can0 niet zelf instellen")
    p.add_argument("-v", "--verbose", action="store_true")
    a = p.parse_args()
    logging.basicConfig(level=logging.DEBUG if a.verbose else logging.INFO, format="%(asctime)s %(message)s")
    try:
        asyncio.run(main(a))
    except KeyboardInterrupt:
        pass
