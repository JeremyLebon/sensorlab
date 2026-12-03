// tests/probe-gnss.mjs — verloop van GNSS-fix, satellieten en fout voor een instelling
// gebruik: node tests/probe-gnss.mjs '<set als JSON>' [seconden] [screenshot.png]
import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';
const set=JSON.parse(process.argv[2]||'{}'),secs=+(process.argv[3]||0),shot=process.argv[4];
const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1500,height:900}});const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.goto(pathToFileURL(resolve('dist/sensorlab.html')).href);
await p.waitForFunction(()=>window.__sim&&window.__sim.stat().n>0);
await p.evaluate(s=>window.__sim.applyState(s),set);
const snap=()=>p.evaluate(()=>{const g=window.__sim.sensors.gnss.stats(),m=g.m,e=g.est;return m?[+window.__sim.S.vx.toFixed(0),['geen','GNSS','SBAS','float','FIX'][m.fix],m.vis,m.hdop?+m.hdop.toFixed(1):null,m.fix?+(Math.hypot(m.x-m.a.x,m.y-m.a.y)).toFixed(3):null,e?e.src:null,e&&e.err!=null?+e.err.toFixed(2):null,m.sky.filter(s=>s.state==='blocked').map(s=>s.sat.id+':'+s.by).join(',')]:null;});
await p.waitForTimeout(1200);console.log(JSON.stringify(await snap()));
for(let t=0;t<secs;t+=0.5){await p.waitForTimeout(500);console.log(JSON.stringify(await snap()));}
if(shot)await p.screenshot({path:shot});if(errs.length)console.log('FOUTEN',errs);
await b.close();
