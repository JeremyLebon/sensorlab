// tests/probe-imu.mjs — IMU-waarden voor een instelling; optioneel een rijstrookwissel na 1 s
// gebuik: node tests/probe-imu.mjs '<set als JSON>' [seconden] [strook: 1 = links] [screenshot.png]
import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';
const set=JSON.parse(process.argv[2]||'{}'),secs=+(process.argv[3]||2),lane=+(process.argv[4]||0),shot=process.argv[5];
const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1500,height:900}});const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.goto(pathToFileURL(resolve('dist/sensorlab.html')).href);
await p.waitForFunction(()=>window.__sim&&window.__sim.stat().n>0);
await p.evaluate(s=>window.__sim.applyState(s),set);
await p.waitForTimeout(1000);
if(lane)await p.evaluate(l=>{window.__sim.EGO.target=3.5*l;},lane);
await p.waitForTimeout(secs*1000);
const r=await p.evaluate(()=>{const h=window.__sim.sensors.imu.stats().hist,o=h[h.length-1],mx=(k)=>h.reduce((m,x)=>Math.abs(x[k])>Math.abs(m)?x[k]:m,0);
  return {n:h.length,last:{ax:+o.ax.toFixed(3),ay:+o.ay.toFixed(3),az:+o.az.toFixed(3),w:+o.w.toFixed(3),pitch:+o.pitch.toFixed(2),hErr:+o.hErr.toFixed(2),bEst:+o.bEst.toFixed(3)},peak:{ay:+mx('ay').toFixed(2),tay:+mx('tay').toFixed(2),w:+mx('w').toFixed(2),tw:+mx('tw').toFixed(2)}};});
console.log(JSON.stringify(r));if(shot)await p.screenshot({path:shot});if(errs.length)console.log('FOUTEN',errs);
await b.close();
