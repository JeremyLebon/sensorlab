// tests/probe-ultra.mjs — meetwaarden van de ultrasone sensoren voor een experiment-instelling
// gebruik: node tests/probe-ultra.mjs '<set als JSON>' [screenshot.png]
import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';
const set=JSON.parse(process.argv[2]||'{}'),shot=process.argv[3];
const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1500,height:900}});const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.goto(pathToFileURL(resolve('dist/sensorlab.html')).href);
await p.waitForFunction(()=>window.__sim&&window.__sim.stat().n>0);
await p.evaluate(s=>window.__sim.applyState(s),set);
await p.waitForTimeout(1500);
const r=await p.evaluate(()=>{const m=window.__sim.sensors.ultra.stats();return {res:m.res.map(r=>[r.sp.id,r.d===null?null:+r.d.toFixed(3),r.trueD===null?null:+r.trueD.toFixed(3),r.obj,r.kind,r.blind]),tri:m.tri.map(t=>[t.a,t.b,+t.x.toFixed(2),+t.y.toFixed(2)])};});
for(const x of r.res)console.log(x.join('  '));console.log('tri',JSON.stringify(r.tri));if(errs.length)console.log('FOUTEN',errs);
if(shot)await p.screenshot({path:shot});
await b.close();
