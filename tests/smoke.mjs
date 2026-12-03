// tests/smoke.mjs — opent dist/sensorlab.html headless, controleert dat er geen fouten zijn,
// dat elke wereld en elk experiment punten oplevert, en meet de rekentijd per volledige scan.
// Chrome-pad via CHROME=... (standaard /usr/bin/google-chrome).
import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

const exe = process.env.CHROME || '/usr/bin/google-chrome';
const browser = await chromium.launch({executablePath: exe, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
const page = await browser.newPage({viewport: {width: 1500, height: 900}});
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('request', r => { const u = r.url(); if (!u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:')) errors.push('externe request: ' + u); });

await page.goto(pathToFileURL(resolve('dist/sensorlab.html')).href);
await page.waitForFunction(() => window.__sim && window.__sim.stat().n > 0, null, {timeout: 30000});

let fail = 0;
const ok = (c, msg) => { console.log((c ? '  ok   ' : '  FOUT ') + msg); if (!c) fail++; };
const settle = () => page.waitForTimeout(400);

for (const w of ['street', 'highway', 'farm']) {
  await page.evaluate(w => window.__sim.applyState({world: w}), w);
  await settle();
  const n = await page.evaluate(() => window.__sim.stat().n);
  ok(n > 1000, `wereld ${w}: ${n} punten`);
}
const nExp = await page.evaluate(() => window.__sim.EXPS.length);
for (let i = 0; i < nExp; i++) {
  await page.evaluate(i => window.__sim.applyState(window.__sim.EXPS[i].set), i);
  await settle();
  let n = await page.evaluate(() => window.__sim.stat().n);
  for (let k = 0; k < 10 && n <= 50; k++) { await settle(); n = await page.evaluate(() => window.__sim.stat().n); }   // rijdend: eerste omwenteling afwachten
  ok(n > 50, `experiment ${i + 1}: ${n} punten`);
}
// rijden: verkeer en voertuig moeten bewegen
await page.evaluate(() => window.__sim.applyState({world: 'highway', drive: true}));
await page.waitForTimeout(1500);
const vx = await page.evaluate(() => window.__sim.S.vx);
ok(vx > 5, `rijden: voertuig op x = ${vx.toFixed(1)} m`);
await page.evaluate(() => window.__sim.applyState({world: 'street'}));
await settle();
// radar: kernuitspraken van de radarexperimenten (zie src/sensors/radar/experiments.js)
const radar = set => page.evaluate(async s => { const sim = window.__sim; sim.applyState(s); await new Promise(r => setTimeout(r, 600));
  await sim.SENSORS[0].whenIdle(); await new Promise(r => setTimeout(r, 300));
  const res = sim.SENSORS[1].stats(), real = {}, ghost = {}, filt = {};
  for (const d of res.dets) { const m = d.filtered ? filt : d.src === 'ghost' ? ghost : real; m[d.o.name] = (m[d.o.name] || 0) + 1; }
  const lid = Object.fromEntries(sim.stat().cnt); return {real, ghost, filt, lid}; }, set);
let r = await radar({world: 'farm', dust: true, dustD: 0.8, fog: 0.8, ped: {x: 12, y: 0.5}, lidar: {preset: 'vlp16', live: false}, radar: {preset: 'mrr'}});
ok(r.real['Persoon (in het veld)'] >= 1 && r.lid['Persoon (in het veld)'] < 10, `radar ziet persoon in stof+mist (${r.real['Persoon (in het veld)'] || 0} det.), lidar zwak (${r.lid['Persoon (in het veld)']} ptn)`);
r = await radar({ped: {x: 12, y: 1.2}, dog: {x: 12, y: 2.0}, lidar: {live: false}, radar: {preset: 'mrr'}});
ok(!r.real['Hond (0,5 m)'] && r.real['Voetganger'] === 1, `hoekresolutie 5°: voetganger en hond smelten samen (${r.real['Voetganger']} det., hond ${r.real['Hond (0,5 m)'] || 0})`);
r = await radar({ped: {x: 12, y: 1.2}, dog: {x: 12, y: 2.0}, lidar: {live: false}, radar: {preset: 'img'}});
ok(r.real['Hond (0,5 m)'] >= 1 && r.real['Voetganger'] >= 1, 'beeldradar 1°: voetganger en hond apart');
r = await radar({ped: {x: 45, y: 1.2}, lidar: {live: false}, radar: {preset: 'mrr'}});
ok(!r.real['Voetganger'], 'voetganger op 45 m buiten bereik van de radar (mrr)');
r = await radar({world: 'highway', lidar: {live: false}, radar: {preset: 'lrr', statFilter: true}});
ok(!r.real['Vangrail (0,55–0,8 m)'] && r.filt['Vangrail (0,55–0,8 m)'] > 0, 'stilstandfilter verwijdert de vangrail');

// ultrasoon: kernuitspraken van de experimenten (zie src/sensors/ultra/experiments.js)
const ultra = set => page.evaluate(async s => { const sim = window.__sim; sim.applyState(s); await new Promise(r => setTimeout(r, 600));
  const m = sim.sensors.ultra.stats(); return Object.fromEntries(m.res.map(r => [r.sp.id, {d: r.d, obj: r.obj, blind: r.blind}])); }, set);
const U0 = {world: 'parking', ped: {x: 30, y: 5}, lidar: {live: false}};
let u = await ultra({...U0, ped: {x: 1.4, y: 0.3}, ultra: {preset: 'pdc'}});
ok(Math.abs(u.VLi.d - 1.22) < 0.05 && Math.abs(u.VRi.d - 1.32) < 0.05, `ultrasoon: kind voor de wagen, links binnen ${u.VLi.d?.toFixed(2)} m, rechts binnen ${u.VRi.d?.toFixed(2)} m`);
u = await ultra({...U0, vx: 7.5, ultra: {preset: 'pdc', set: 'front'}});
ok(u.VLb.obj === 'Schuine muur (45°)' && u.VLi.d === null, 'ultrasoon: schuine muur enkel gezien door voor links buiten');
u = await ultra({...U0, vx: 14.4, ultra: {preset: 'pdc', set: 'front'}});
ok(u.VLi.obj === 'Glazen etalage', 'ultrasoon: wielstop dichtbij onder de kegel, meting springt naar de etalage');
u = await ultra({...U0, dog: {x: 30, y: 5}, ultra: {preset: 'pdc', set: 'rear', temp: -15, tempComp: false, noise: 0}});
ok(Math.abs(u.ARi.d - 1.81) < 0.02, `ultrasoon: −15 °C zonder compensatie meet ${u.ARi.d?.toFixed(2)} m i.p.v. 1,70 m`);
u = await ultra({...U0, ped: {x: 0.28, y: 0.25}, ultra: {preset: 'pdc', set: 'front'}});
ok(u.VLi.blind && u.VLi.d === null, 'ultrasoon: kind in de dode zone wordt niet gemeten');

// GNSS: kernuitspraken (zie src/sensors/gnss/experiments.js)
const gnss = (set, ms) => page.evaluate(async ([s, ms]) => { const sim = window.__sim; sim.applyState(s); await new Promise(r => setTimeout(r, ms));
  const g = sim.sensors.gnss.stats(); return {fix: g.m.fix, vis: g.m.vis, src: g.est.src, err: g.est.err, gerr: g.m.fix ? Math.hypot(g.m.x - g.m.a.x, g.m.y - g.m.a.y) : null}; }, [set, ms]);
let g = await gnss({world: 'farm', lidar: {live: false}, gnss: {preset: 'rtk'}}, 800);
ok(g.fix === 4 && g.gerr < 0.15, `GNSS: RTK fix in open veld (fout ${(g.gerr * 100).toFixed(0)} cm)`);
g = await gnss({world: 'highway', vx: 700, lidar: {preset: 'lds', live: false}, gnss: {preset: 'rtk'}}, 800);
ok(g.fix === 0 && g.vis === 0, 'GNSS: in de tunnel geen satellieten, geen fix');
g = await gnss({world: 'street', vx: 40, lidar: {live: false}, gnss: {preset: 'rtk'}}, 800);
ok(g.fix === 3 && g.vis >= 6, `GNSS: naast de vrachtwagen RTK float door multipath (${g.vis} satellieten)`);

// IMU: kernuitspraken (zie src/sensors/imu/experiments.js)
const imu = (set, ms) => page.evaluate(async ([s, ms]) => { const sim = window.__sim; sim.applyState(s); await new Promise(r => setTimeout(r, ms));
  return sim.sensors.imu.stats().out; }, [set, ms]);
let im = await imu({world: 'street', lidar: {live: false}, imu: {preset: 'mems', pitchErr: 2, accNoise: 0}}, 800);
ok(Math.abs(im.ax - 0.342) < 0.02, `IMU: 2° scheef → a_x ${im.ax.toFixed(3)} m/s² in stilstand`);
im = await imu({world: 'street', lidar: {live: false}, imu: {preset: 'cheap', gyroNoise: 0}}, 2000);
ok(im.hErr > 0.7, `IMU: bias 0,5 °/s → koersfout groeit (${im.hErr.toFixed(2)}° na 2 s)`);

// camera: kernuitspraken (zie src/sensors/cam/experiments.js)
const cam = set => page.evaluate(async s => { const sim = window.__sim; sim.applyState(s); await new Promise(r => setTimeout(r, 700));
  const r = sim.sensors.cam.stats(); return {L: r.lines.links, R: r.lines.rechts, objs: r.objs.map(o => ({n: o.o.name, d: o.d, est: o.est}))}; }, set);
let c = await cam({world: 'highway', lidar: {preset: 'lds', live: false}, cam: {preset: 'front'}});
ok(c.L.level === 3 && c.R.level === 3, 'camera: droog overdag beide lijnen zeer goed');
c = await cam({world: 'highway', wet: true, lidar: {preset: 'lds', live: false}, cam: {preset: 'front', light: 'nacht'}});
ok(!c.L.ok && !c.R.ok, 'camera: nat en nacht geen lijnen');
c = await cam({world: 'parking', ped: {x: 6, y: 0.3}, lidar: {preset: 'lds', live: false}, cam: {preset: 'front'}});
const kid = c.objs.find(o => o.n.startsWith('Kind'));
ok(kid && kid.est / kid.d > 1.45, `camera: kind te ver geschat (${kid && kid.est.toFixed(1)} m i.p.v. ${kid && kid.d.toFixed(1)} m)`);
c = await cam({world: 'highway', fog: 1, lidar: {preset: 'lds', live: false}, cam: {preset: 'front'}});
ok(!c.objs.some(o => o.n.startsWith('Vrachtwagen')), 'camera: vrachtwagen op 73 m niet herkend in dichte mist');

// autonoom: de wagen stopt voor een voetganger; helling: zonder grondschatting fantoomremming
const drive = (set, ms) => page.evaluate(async ([s, ms]) => { const sim = window.__sim; sim.applyState(s); let ns = false;
  const t0 = performance.now(); while (performance.now() - t0 < ms) { await new Promise(r => setTimeout(r, 100)); if (sim.A.state === 'NOODREM') ns = true; }
  return {vx: sim.S.vx, v: sim.EGO.v, ns, x: sim.S.vx}; }, [set, ms]);
let dr = await drive({world: 'city', ped: {x: 45, y: 0.3}, mode: 'auto', acfg: 'waymo', lidar: {preset: 'vlp16'}}, 14000);
ok(dr.vx < 44 && dr.vx > 20, `autonoom: wagen stopt voor de voetganger (voorbumper op ${dr.vx.toFixed(1)} m, voetganger op 45 m)`);
dr = await drive({world: 'hill', speed: 22, drive: true, mode: 'auto', acfg: 'waymo', groundSeg: false, lidar: {preset: 'os64'}}, 5500);
ok(dr.ns && dr.x < 100, `helling zonder grondschatting: noodrem bij het begin van de helling (x = ${dr.x.toFixed(0)} m)`);

// botsing: manueel tegen een voetganger; Tesla in regen en mist: overnemen; circuit: rijstrook houden in de bochten
const run = (set, script, ms, expr) => page.evaluate(async ([s, sc, ms, ex]) => { const sim = window.__sim; sim.applyState(s); await new Promise(r => setTimeout(r, 300));
  const t0 = performance.now(); let i = 0, seen = new Set(); while (performance.now() - t0 < ms) { const t = performance.now() - t0;
    while (i < sc.length && sc[i][0] <= t) { const a = sc[i][1]; if (a.mode) sim.setMode(a.mode); if (a.inp) Object.assign(sim.INP, a.inp); if (a.S) Object.assign(sim.S, a.S); i++; }
    seen.add(sim.A.state); if (document.getElementById('dash').innerText.includes('BOTSING')) seen.add('BOTSING'); await new Promise(r => setTimeout(r, 100)); }
  return {seen: [...seen], vx: sim.S.vx, vy: sim.S.vy, v: sim.EGO.v, x: eval(ex || '0')}; }, [set, script, ms, expr]);
let rr = await run({world: 'street', ped: {x: 20, y: 0.3}, lidar: {preset: 'vlp16'}}, [[0, {mode: 'manual', S: {aeb: false}}], [100, {inp: {up: true}}]], 6000);
await page.evaluate(() => { window.__sim.INP.up = false; });
ok(rr.seen.includes('BOTSING') && rr.vx < 20, `botsing: manueel tegen de voetganger, wagen staat stil (voorbumper ${rr.vx.toFixed(1)} m, voetganger op 20 m)`);
rr = await run({world: 'highway', speed: 30, drive: true, rain: 1, fog: 1, mode: 'auto', acfg: 'tesla', lidar: {preset: 'vlp16'}}, [], 2500);
ok(rr.seen.includes('OVERNEMEN'), `Tesla in stortbui + dichte mist: OVERNEMEN (${rr.seen.join(', ')})`);
rr = await run({world: 'track', mode: 'auto', acfg: 'waymo', lidar: {preset: 'vlp16'}}, [], 30000, "(()=>{const s=window.__sim;return s.W().track?1:0})()");
ok(rr.x === 1 && Math.hypot(rr.vx - 350, rr.vy - 100) < 120 && rr.seen.includes('bocht'), `circuit: autonoom door de eerste bocht (x ${rr.vx.toFixed(0)}, y ${rr.vy.toFixed(0)})`);

// worker en main thread moeten exact dezelfde puntenwolk geven (zelfde seed per kolom)
const nW = await page.evaluate(() => window.__sim.SENSORS[0].workerCount());
console.log(`  info workers: ${nW}`);
// vergelijking straal per straal (OID, oorzaak, eigen wagen) na een volledige scan
const snap = () => page.evaluate(async () => { const s = window.__sim.SENSORS[0];
  await new Promise(r => setTimeout(r, 300)); await s.whenIdle(); await new Promise(r => setTimeout(r, 300)); await s.whenIdle();
  const d = s.debugBuffer(); return {n: d.OID.filter((o, k) => o !== -2 && !d.BL[k]).length, key: d.OID.join(',') + '|' + d.SRC.join(',') + '|' + d.BL.join(',')}; });
for (const set of [{lidar: {preset: 'vlp16', live: false}}, {world: 'highway', rain: 0.6, lidar: {preset: 'os64', err: {yaw: 2}, live: false}}, {world: 'farm', dust: true, lidar: {preset: 'vlp16', echo: 'last', live: false}}]) {
  await page.evaluate(() => window.__sim.SENSORS[0].setWorkers(true));
  await page.evaluate(s => window.__sim.applyState(s), set);
  const a = await snap();
  await page.evaluate(() => window.__sim.SENSORS[0].setWorkers(false));
  const b = await snap();
  ok(a.key === b.key, `worker = main thread, straal per straal (${JSON.stringify(set)}): ${a.n} punten` + (a.key === b.key ? '' : `  ≠ ${b.n}`));
}
for (const wk of [false, true]) {
  await page.evaluate(w => window.__sim.SENSORS[0].setWorkers(w), wk);
  await page.evaluate(() => window.__sim.applyState({world: 'street'}));
  await settle();
  for (const p of ['vlp16', 'os64', 'hr128']) {
    await page.evaluate(p => window.__sim.applyState({lidar: {preset: p}}), p);
    await settle();
    const ms = await page.evaluate(async () => { let t = 0; for (let i = 0; i < 3; i++) t += await window.__sim.bench(); return t / 3; });
    const cm = await page.evaluate(() => window.__sim.SENSORS[0].debugColMs());
    console.log(`  info volledige scan ${p} (${wk ? 'worker' : 'main thread'}): ${ms.toFixed(0)} ms doorlooptijd · ${(wk ? cm.worker : cm.main).toFixed(3)} ms rekentijd per kolom`);
  }
}
ok(errors.length === 0, 'geen fouten in de console' + (errors.length ? ':\n    ' + errors.slice(0, 5).join('\n    ') : ''));
await browser.close();
console.log(fail ? `\n${fail} test(s) mislukt` : '\nalle tests geslaagd');
process.exit(fail ? 1 : 0);
