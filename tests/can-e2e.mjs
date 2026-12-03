// tests/can-e2e.mjs — volledige keten zonder hardware: simulator (http via de brug) → WebSocket → pi/bridge.py →
// virtuele CAN-bus (python-can udp_multicast) → tests/can_peer.py (speelt het display) en terug.
// Vereist: pip install python-can websockets msgpack. Start: node tests/can-e2e.mjs
import {chromium} from 'playwright-core';
import {spawn} from 'node:child_process';

const GROUP = '239.74.163.2', exe = process.env.CHROME || '/usr/bin/google-chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FOUT ') + m); if (!c) fail++; };

const br = spawn('python3', ['pi/bridge.py', '--interface', 'udp_multicast', '--channel', GROUP, '--root', 'dist', '--http', '8081', '--port', '8766'], {stdio: ['ignore', 'pipe', 'pipe']});
let brLog = ''; br.stdout.on('data', d => brLog += d); br.stderr.on('data', d => brLog += d);
await sleep(1500);

const browser = await chromium.launch({executablePath: exe, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const page = await browser.newPage({viewport: {width: 1500, height: 900}});
const errors = []; page.on('pageerror', e => errors.push(String(e)));
await page.goto('http://localhost:8081/');   // brug stuurt door naar /sensorlab.html?can
ok(page.url().includes('sensorlab.html?can'), 'brug stuurt / door naar de simulator met ?can');
// ?can zonder adres → ws://<host>:8765; voor de test een andere poort via de knop
await page.goto('http://localhost:8081/sensorlab.html?can=ws://localhost:8766');
await page.waitForFunction(() => window.__sim && window.__sim.can().C.state === 'verbonden', null, {timeout: 30000});
ok(true, 'simulator verbonden met de brug');
await page.evaluate(() => window.__sim.applyState({lidar: {preset: 'vlp16', live: false}, radar: {preset: 'mrr'}}));

await sleep(1500);
async function peer(...extra) {
  const pr = spawn('python3', ['tests/can_peer.py', 'udp_multicast', GROUP, ...extra]);
  let out = ''; pr.stdout.on('data', d => out += d); pr.stderr.on('data', d => out += d);
  await new Promise(r => pr.on('close', r));
  try { return JSON.parse(out.trim().split('\n').pop()); } catch { console.log(out); return {}; }
}
const seen = await peer('3');
const n = id => (seen['0x' + id] || {}).n || 0;
ok(n('110') >= 20, `LIDAR_SECT_1 op de bus: ${n('110')}× in 3 s (10 Hz)`);
ok(n('112') >= 20, `LIDAR_STATUS op de bus: ${n('112')}×`);
ok(n('120') >= 40, `RADAR_ACC op de bus: ${n('120')}× (20 Hz)`);
// inhoud: wat op de bus staat = wat de simulator toont
const sim = await page.evaluate(() => window.__sim.can().latest);
const lid = sim.find(f => f.name === 'LIDAR_SECT_1'), busData = (seen['0x110'] || {}).data;
ok(busData && busData.join() === lid.data.join(), `inhoud LIDAR_SECT_1 op de bus = simulator (${lid.data.map(b => b.toString(16).padStart(2, '0')).join(' ')})`);
const v0 = lid.vals.sector_0;
ok(v0 > 5 && v0 < 20, `sector vooruit: dichtste obstakel op ${v0 && v0.toFixed(2)} m (voetganger op 12 m, hond op 7 m rechtsvoor)`);
const acc = sim.find(f => f.name === 'RADAR_ACC');
ok(acc.vals.geldig === 1, `radar ACC-doel: ${acc.vals.afstand && acc.vals.afstand.toFixed(1)} m, lateraal ${acc.vals.lateraal && acc.vals.lateraal.toFixed(2)} m`);
// terugweg: SIM_BESTURING van het "display"
await peer('0.3', 'besturing');
await sleep(300);
const st = await page.evaluate(() => ({rain: window.__sim.S.rain, wet: window.__sim.S.wet, drive: window.__sim.F.driving, speed: window.__sim.S.speed, dust: window.__sim.S.dust}));
ok(st.rain === 0.8 && st.wet && st.drive && st.speed === 20 && !st.dust, `SIM_BESTURING toegepast: regen ${st.rain}, nat ${st.wet}, rijden ${st.drive}, ${st.speed} m/s, stof ongewijzigd`);
const dbc = await page.evaluate(() => window.__sim.can().dbc);
ok(/BO_ 272 LIDAR_SECT_1: 8 SENSORLAB/.test(dbc) && /SG_ sector_0 : 0\|16@1\+ \(0\.01,0\)/.test(dbc) && /SG_ vr : 32\|16@1- \(0\.01,0\)/.test(dbc), 'DBC: LIDAR_SECT_1 (0x110) met sector_0, signed vr bij de radar');
ok(errors.length === 0, 'geen fouten in de console' + (errors.length ? ': ' + errors.join(' | ') : ''));

await browser.close(); br.kill();
if (fail) { console.log('\nbrug-log:\n' + brLog); console.log(`\n${fail} test(s) mislukt`); process.exit(1); }
console.log('\nCAN-keten geslaagd');
