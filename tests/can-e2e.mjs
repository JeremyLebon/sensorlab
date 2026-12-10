// tests/can-e2e.mjs — volledige keten zonder hardware: simulator (http via de brug) → WebSocket → pi/bridge.py →
// virtuele CAN-bus (python-can udp_multicast) → tests/can_peer.py (speelt het display) en terug.
// Vereist: pip install python-can aiohttp msgpack. Start: node tests/can-e2e.mjs
import {chromium} from 'playwright-core';
import {spawn} from 'node:child_process';

const GROUP = '239.74.163.2', exe = process.env.CHROME || '/usr/bin/google-chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FOUT ') + m); if (!c) fail++; };

import {mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
const tmp = mkdtempSync(tmpdir() + '/sensorlab-');
writeFileSync(tmp + '/sensorlab.conf', 'POST=7\nROL=alle\nBITRATE=500000\nPIN=1234\n');
const br = spawn('python3', ['pi/bridge.py', '--interface', 'udp_multicast', '--channel', GROUP, '--root', 'dist', '--http', '8081', '--port', '8766',
  '--conf', tmp + '/sensorlab.conf', '--state', tmp + '/state.json'], {stdio: ['ignore', 'pipe', 'pipe']});
let brLog = ''; br.stdout.on('data', d => brLog += d); br.stderr.on('data', d => brLog += d);
await sleep(1500);

const browser = await chromium.launch({executablePath: exe, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const page = await browser.newPage({viewport: {width: 1500, height: 900}});
const errors = []; page.on('pageerror', e => errors.push(String(e)));
await page.goto('http://localhost:8081/');   // brug stuurt door naar /sensorlab.html?can
ok(page.url().includes('sensorlab.html?can'), 'brug stuurt / door naar de simulator met ?can');
// pagina van de Pi: verbindt zelf met ws://<host>/ws (zelfde poort)
await page.waitForFunction(() => window.__sim && window.__sim.can().C.state === 'verbonden', null, {timeout: 30000});
ok(await page.evaluate(() => window.__sim.can().C.url) === 'ws://localhost:8081/ws', 'simulator verbonden met de brug op /ws (zelfde poort als de pagina)');
await page.waitForFunction(() => window.__sim.can().C.post === 7, null, {timeout: 5000});
ok(true, 'configuratie van de post ontvangen (post 7, rol alle)');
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
ok(n('120') >= 54 && n('120') <= 66, `RADAR_ACC op de bus: ${n('120')}× in 3 s (vast ritme 20 Hz, ook als de browser trager is)`);
ok(n('110') >= 27 && n('110') <= 33, `LIDAR_SECT_1 in vast ritme: ${n('110')}× in 3 s (10 Hz)`);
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
// rijden vanaf het display: SIM_RIJDEN (0x101) → manueel, gas, stuur links; SIM_VOERTUIG (0x170) terug
// vrije straat zonder voetganger of hond: anders kan de noodremassistent of een botsing de wagen stilzetten
await page.evaluate(() => window.__sim.applyState({world: 'street', ped: {x: -60, y: -8}, dog: {x: -65, y: -8}}));
await sleep(400);
const seenD = await peer('2.5', 'rijden');
const dv = await page.evaluate(() => { const s = window.__sim; return {mode: s.EGO.mode, v: s.EGO.v, steer: s.EGO.steer, aeb: s.S.aeb}; });
ok(dv.mode === 'manual' && dv.v > 1 && dv.steer > 0.1 && dv.aeb, `SIM_RIJDEN: manueel, ${dv.v.toFixed(1)} m/s, stuur ${(dv.steer * 57.3).toFixed(0)}° naar links`);
const vf = seenD['0x170'] || {n: 0, data: [0, 0]};
const vkmh = ((vf.data[0] + 256 * vf.data[1]) << 16 >> 16) * 0.1;
ok(vf.n >= 30 && vkmh > 3 && (vf.data[3] & 0x7f) === 1 && (vf.data[3] & 0x80), `SIM_VOERTUIG op de bus: ${vf.n}× in 2,5 s, ${vkmh.toFixed(1)} km/h, manueel, display bestuurt`);
await sleep(600);
const dt2 = await page.evaluate(() => { const s = window.__sim; return {to: s.DISP.timeout, brake: s.EGO.brake}; });
ok(dt2.to && dt2.brake >= 0.6, 'waakhond: geen SIM_RIJDEN meer → DISPLAY TIME-OUT, de wagen remt');
await page.evaluate(() => window.__sim.applyState({world: 'street'}));
await sleep(500);

// diagnose-API
const api = p => fetch('http://localhost:8081' + p).then(r => r.json());
let st2 = await api('/api/status');
ok(st2.clients.length === 1 && st2.clients[0].ctl && st2.can.frames_out.some(f => f.id === 0x110 && f.active), `diagnose: 1 laptop (bestuurder), ${st2.can.frames_out.length} frame-ID's actief, display ${st2.can.display_age_s} s geleden`);
// tweede laptop: kijker, neemt daarna de besturing over
const page2 = await browser.newPage();
await page2.goto('http://localhost:8081/');
await page2.waitForFunction(() => window.__sim && window.__sim.can().C.ctl === false, null, {timeout: 30000});
ok(true, 'tweede laptop is kijker');
await page2.evaluate(() => document.getElementById('canTake').click());
await page.waitForFunction(() => window.__sim.can().C.ctl === false, null, {timeout: 5000});
st2 = await api('/api/status');
ok(st2.clients.filter(c => c.ctl).length === 1 && await page2.evaluate(() => window.__sim.can().C.ctl) === true, 'besturing overgenomen: precies één bestuurder');
// instellingen: verkeerde code geweigerd, rol radar → enkel 0x12x op de bus
const post = b => fetch('http://localhost:8081/api/config', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(b)});
ok((await post({pin: '0000', rol: 'radar'})).status === 403, 'instellingen: verkeerde docentencode geweigerd');
const pr = await (await post({pin: '1234', rol: 'radar'})).json();
ok(pr.ok && pr.saved, 'instellingen: rol radar opgeslagen (' + pr.msg + ')');
await page2.waitForFunction(() => window.__sim.can().C.rol === 'radar', null, {timeout: 5000});
await sleep(1500);
const seen2 = await peer('2');
const n2 = id => (seen2['0x' + id] || {}).n || 0;
ok(n2('110') === 0 && n2('120') >= 36, `rol radar: lidar ${n2('110')}×, radar ${n2('120')}× in 2 s`);
// bestuurder op de achtergrond: een verborgen tabblad krijgt geen requestAnimationFrame meer, de simulatie en het zenden
// staan stil (hier nagebootst door rAF uit te schakelen) → de andere laptop neemt automatisch over
await page2.evaluate(() => { window.requestAnimationFrame = () => 0; });
let auto = true;
try { await page.waitForFunction(() => window.__sim.can().C.ctl === true, null, {timeout: 6000}); } catch { auto = false; }
const seenB = await peer('1.5');
ok(auto && ((seenB['0x120'] || {}).n || 0) >= 20, `bestuurder op de achtergrond → andere laptop bestuurt automatisch (radar ${(seenB['0x120'] || {}).n || 0}× in 1,5 s)`);
// diagnosepagina
const dp = await browser.newPage();const dErr = [];dp.on('pageerror', e => dErr.push(String(e)));
await dp.goto('http://localhost:8081/diag');await sleep(1500);
const dt = await dp.evaluate(() => document.getElementById('title').textContent + ' | ' + document.getElementById('sum').textContent);
ok(dt.startsWith('Post 7 · Radar') && !dErr.length, 'diagnosepagina: ' + dt + (dErr.length ? ' · fouten: ' + dErr.join(' | ') : ''));
// time-out: laptops weg → de brug zendt hoogstens 1 s verder
await page.close();await page2.close();
await sleep(1500);
const seen3 = await peer('2');
ok(!seen3['0x120'], `time-out: na het sluiten van de laptops geen radarframes meer (${(seen3['0x120'] || {}).n || 0}×)`);
ok(errors.length === 0, 'geen fouten in de console' + (errors.length ? ': ' + errors.join(' | ') : ''));

await browser.close(); br.kill();
if (fail) { console.log('\nbrug-log:\n' + brLog); console.log(`\n${fail} test(s) mislukt`); process.exit(1); }
console.log('\nCAN-keten geslaagd');
