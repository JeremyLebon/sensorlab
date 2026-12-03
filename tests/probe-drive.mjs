// tests/probe-drive.mjs — rijmodi testen: manueel (toetsen via INP) en autonoom
// extra kolom: X='<JS-uitdrukking met s = window.__sim>' node tests/probe-drive.mjs …
// gebruik: node tests/probe-drive.mjs '<set als JSON>' '<script als JSON: [[t, {mode|inp|...}], ...]>' seconden [screenshot.png]
import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';
const set=JSON.parse(process.argv[2]||'{}'),script=JSON.parse(process.argv[3]||'[]'),secs=+(process.argv[4]||5),shot=process.argv[5];
const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1500,height:900}});const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.goto(pathToFileURL(resolve('dist/sensorlab.html')).href);
await p.waitForFunction(()=>window.__sim&&window.__sim.stat().n>0);
await p.evaluate(s=>window.__sim.applyState(s),set);await p.waitForTimeout(800);
const t0=Date.now();let i=0;
while((Date.now()-t0)/1000<secs){const t=(Date.now()-t0)/1000;
  while(i<script.length&&script[i][0]<=t){await p.evaluate(a=>{const s=window.__sim;if(a.mode)s.setMode(a.mode);if(a.inp)Object.assign(s.INP,a.inp);if(a.S)Object.assign(s.S,a.S);if(a.ause)Object.assign(s.S.ause,a.ause);},script[i][1]);i++;}
  const r=await p.evaluate(X=>{const s=window.__sim,E=s.EGO;return [...(X?[eval(X)]:[]),+s.S.vx.toFixed(1),+s.S.vy.toFixed(2),+(E.yaw*57.3).toFixed(1),+(E.v*3.6).toFixed(1),s.A.state,s.A.obst?s.A.obst.name+'@'+s.A.obst.x.toFixed(1):'',s.A.lat];},process.env.X||'');
  console.log(t.toFixed(1),JSON.stringify(r));await p.waitForTimeout(400);}
if(shot)await p.screenshot({path:shot});if(errs.length)console.log('FOUTEN',errs);
await b.close();
