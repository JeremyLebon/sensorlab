import {chromium} from 'playwright-core';
import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';
const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1500,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(pathToFileURL(resolve('dist/sensorlab.html')).href);await p.waitForTimeout(3000);
await p.evaluate(s=>window.__sim.applyState(s),JSON.parse(process.argv[2]));await p.waitForTimeout(+(process.argv[3]||4000));
await p.click('#workBtn');await p.waitForTimeout(800);await p.screenshot({path:'/tmp/work.png'});
await p.click('#workX');await p.hover('#legBtn');await p.waitForTimeout(500);await p.screenshot({path:'/tmp/leg.png'});
console.log(errs.join('\n')||'geen fouten');await b.close();
