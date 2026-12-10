"""tests/can_peer.py — speelt het display (CR1140) voor tests/can-e2e.mjs.
Luistert op dezelfde (virtuele) bus als de brug en drukt een JSON-samenvatting af.
Optie besturing: daarna één SIM_BESTURING · optie rijden: tijdens het luisteren SIM_RIJDEN aan 20 Hz."""
import can, json, sys, time
iface, ch, secs = sys.argv[1], sys.argv[2], float(sys.argv[3])
send = len(sys.argv) > 4 and sys.argv[4] == 'besturing'
drive = len(sys.argv) > 4 and sys.argv[4] == 'rijden'
bus = can.Bus(interface=iface, channel=ch)
seen, t0, nxt, cnt = {}, time.time(), 0.0, 0
while time.time() - t0 < secs:
    # SIM_RIJDEN (0x101) elke 50 ms: manueel, 60 % gas, stuur 100 % links, AEB aan, alive-teller
    if drive and time.time() >= nxt:
        nxt = time.time() + 0.05; cnt = (cnt + 1) % 256
        bus.send(can.Message(arbitration_id=0x101, is_extended_id=False, data=[1, 60, 0, 100, 0b10000, 0, 0, cnt]))
    m = bus.recv(0.01 if drive else 0.2)
    if m and not m.is_error_frame:
        e = seen.setdefault(m.arbitration_id, {"n": 0})
        e["n"] += 1; e["data"] = list(m.data)
# SIM_BESTURING (0x100): bit0 rijden, bit1 nat wegdek, bit2 stof uit; regen 80 %, mist 0 %, snelheid 72 km/h
if send:
    bus.send(can.Message(arbitration_id=0x100, is_extended_id=False, data=[0b011, 80, 0, 72, 0, 0, 0, 0]))
    time.sleep(0.5)
print(json.dumps({hex(k): v for k, v in seen.items()}))
bus.shutdown()
