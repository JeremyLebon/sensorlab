/* main.js — startpunt van de build (esbuild bundelt vanaf hier) */
import {start} from './core/loop.js';
// versie (commit op GitHub) in de kopbalk; __BUILD__ zet build.mjs erin
/* global __BUILD__ */
const B=typeof __BUILD__!=='undefined'?__BUILD__:{commit:'dev',dirty:false,date:'',branch:''};
const ver=document.getElementById('ver');
if(ver){ver.textContent='versie '+B.commit+(B.dirty?'+':'')+(B.date?' · '+B.date.slice(0,10):'');
  ver.title='Gebouwd uit commit '+B.commit+(B.branch?' (branch '+B.branch+')':'')+(B.dirty?' met nog niet-gecommitte wijzigingen':'')+(B.date?', '+B.date:'');
  if(B.commit!=='dev'&&B.commit!=='onbekend')ver.href='https://github.com/JeremyLebon/sensorlab/commit/'+B.commit;}
window.__build=B;
start();
