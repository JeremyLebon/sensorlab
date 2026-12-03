"""tests/can_peer.py — speelt het display (CR1140) voor tests/can-e2e.mjs.
Luistert op dezelfde (virtuele) bus als de brug, stuurt daarna SIM_BESTURING en drukt een JSON-samenvatting af."""
import can, json, sys, time
iface, ch, secs = sys.argv[1], sys.argv[2], float(sys.argv[3])
send = len(sys.argv) > 4 and sys.argv[4] == 'besturing'
bus = can.Bus(interface=iface, channel=ch)
seen, t0 = {}, time.time()
while time.time() - t0 < secs:
    m = bus.recv(0.2)
    if m and not m.is_error_frame:
        e = seen.setdefault(m.arbitration_id, {"n": 0})
        e["n"] += 1; e["data"] = list(m.data)
# rijden aan (01), nat wegdek aan (01 << 2), stof ongewijzigd (11 << 4); regen 80 %, mist ongewijzigd, snelheid 72 km/h
if send:
    bus.send(can.Message(arbitration_id=0x18FF0020, is_extended_id=True, data=[0b110101, 80, 0xFF, 72, 0xFF, 0xFF, 0xFF, 0xFF]))
    time.sleep(0.5)
print(json.dumps({hex(k): v for k, v in seen.items()}))
bus.shutdown()
