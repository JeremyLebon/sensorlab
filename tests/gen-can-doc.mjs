// tests/gen-can-doc.mjs — schrijft het deel "## Frames" van docs/can.md opnieuw uit de framedefinities van de simulator
// (de definities in de code zijn de enige bron). Gebruik: node tests/gen-can-doc.mjs
import {chromium} from 'playwright-core';import {pathToFileURL} from 'node:url';import {resolve} from 'node:path';import {readFileSync,writeFileSync} from 'node:fs';
const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage();await p.goto(pathToFileURL(resolve('dist/sensorlab.html')).href);await p.waitForFunction(()=>window.__sim);
const lay=await p.evaluate(()=>window.__sim.can().layout);await b.close();
const nl=x=>String(x).replace('.',',');
const typ=g=>g.bits?(g.bits[1]===1?'bit':'bits'):(g.signed?'int':'uint')+8*g.len;
const pos=g=>g.bits?g.b+', bit '+g.bits[0]+(g.bits[1]>1?'–'+(g.bits[0]+g.bits[1]-1):''):g.b+(g.len>1?'–'+(g.b+g.len-1):'');
let out='## Frames\n';
for(const f of lay){out+='\n### 0x'+f.id.toString(16).toUpperCase().padStart(3,'0')+' '+f.name+(f.hz?' · '+f.hz+' Hz':'')+'\n\n'+f.desc+' ('+f.sensor+')\n\n| Byte | Signaal | Type | Schaal | Eenheid |\n|---|---|---|---|---|\n';
  for(const g of f.sig)out+='| '+pos(g)+' | '+g.label+' (`'+g.n+'`) | '+typ(g)+' | '+(g.bits?'–':nl(g.s))+' | '+(g.u||'')+' |\n';}
const doc=readFileSync('docs/can.md','utf8'),i=doc.indexOf('## Frames');
writeFileSync('docs/can.md',doc.slice(0,i)+out);console.log(lay.length+' frames');
