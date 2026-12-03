// tests/probe-cam.mjs — wat de camera detecteert voor een instelling
// gebruik: node tests/probe-cam.mjs '<set als JSON>' [seconden] [screenshot.png]
import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';
const set=JSON.parse(process.argv[2]||'{}'),secs=+(process.argv[3]||0),shot=process.argv[4];
const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1500,height:900}});const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.goto(pathToFileURL(resolve('dist/sensorlab.html')).href);
await p.waitForFunction(()=>window.__sim&&window.__sim.stat().n>0);
await p.evaluate(s=>window.__sim.applyState(s),set);
await p.waitForTimeout(1500+secs*1000);
const r=await p.evaluate(()=>{const r=window.__sim.sensors.cam.stats();const f=l=>l?(l.ok?[+l.off.toFixed(2),l.level,+l.q.toFixed(2)]:['nee',+l.q.toFixed(2)]):null;
  return {V:Math.round(r.V),L:f(r.lines.links),R:f(r.lines.rechts),ldw:r.ldw,objs:r.objs.map(o=>[o.o.name,o.cls,+o.d.toFixed(1),+o.est.toFixed(1),Math.round(o.conf*100)])};});
console.log(JSON.stringify(r));if(shot)await p.screenshot({path:shot});if(errs.length)console.log('FOUTEN',errs);
await b.close();
