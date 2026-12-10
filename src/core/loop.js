/* core/loop.js — hoofdlus en opstart */
import {$} from './util.js';
import {S,EGO,F} from './state.js';
import {W,TDX,buildWorld,walkPos,groundH} from './world.js';
import {renderer,scene,camera,controls,veh,buildWorldMeshes,themeColors} from './scene.js';
import {updateRain,updateDust,updateFog} from './weather.js';
import {view,setView,followCams,camSync,camSyncX} from './camera.js';
import {resize,setLayout,buildLayoutButtons,VIS,applyPerf} from './layout.js';
import {buildPanels} from './panels.js';
import {buildControls,syncControls,setMode} from './ui.js';
import {applyState,buildExps,EXPS} from './experiments.js';
import {SENSORS,SMAP} from './sensors.js';
import {canTick,initCan,canDebug} from './can.js';
import {initInsight,insightTick} from './insight.js';
import {applyLight,tickLight} from './light.js';
import {stepDrive,egoSpeed,INP,DISP} from './drive.js';
import {autonomy,A} from './autonomy.js';
import {stepTraffic,egoCollide,CRASH} from './traffic.js';

let last=performance.now(),dashT=0;
/* mini-dashboard (linksonder in de 3D-wereld): snelheidsmeter, gas en rem, stuur, rijmodus en wie bestuurt
   (laptop of display, met de waakhond), waarschuwingslampjes en de beslissing van het autonome systeem.
   Eén keer opgebouwd, daarna enkel waarden en klassen bijwerken. */
const GA=(f)=>{const a=Math.PI*(1-f),r=40;return [60+r*Math.cos(a),56-r*Math.sin(a)];};
function buildDash(el){
  const tick=[0,0.25,0.5,0.75,1].map(f=>{const a=Math.PI*(1-f),c=Math.cos(a),s=Math.sin(a);return '<line x1="'+(60+34*c).toFixed(1)+'" y1="'+(56-34*s).toFixed(1)+'" x2="'+(60+40*c).toFixed(1)+'" y2="'+(56-40*s).toFixed(1)+'"/>';}).join('');
  el.innerHTML='<div class="dtop"><svg class="gauge" viewBox="0 0 120 64" aria-hidden="true"><path class="g0" d="M20 56A40 40 0 0 1 100 56" pathLength="100"/><path class="g1" id="dArc" d="M20 56A40 40 0 0 1 100 56" pathLength="100"/><g class="gt">'+tick+'</g><line class="needle" id="dNeedle" x1="60" y1="56" x2="24" y2="56"/><circle cx="60" cy="56" r="3" class="hub"/>'+
    '<text x="20" y="63" class="gl">0</text><text x="100" y="63" class="gl" text-anchor="end">160</text></svg>'+
    '<div class="dspd"><b id="dKmh">0</b><span>km/h</span><i id="dDir"></i></div></div>'+
    '<div class="drow"><span>gas</span><span class="dbar"><i id="dGas" class="gas"></i></span></div>'+
    '<div class="drow"><span>rem</span><span class="dbar"><i id="dBrake" class="brk"></i></span></div>'+
    '<div class="drow"><span>stuur</span><svg class="wheel" viewBox="-12 -12 24 24" aria-hidden="true"><g id="dWheel"><circle r="10"/><line x1="-10" y1="0" x2="10" y2="0"/><line x1="0" y1="0" x2="0" y2="10"/></g></svg><span id="dSteer">0°</span></div>'+
    '<div class="dmode" id="dMode"></div>'+
    '<div class="lamps"><span id="lAeb">AEB</span><span id="lNood">NOODREM</span><span id="lCrash">BOTSING</span><span id="lTake">OVERNEMEN</span><span id="lStop">VEILIG STOPPEN</span><span id="lDisp">DISPLAY</span></div>'+
    '<div class="dwhy" id="dWhy"></div>';
}
function dash(){const now=performance.now();if(now-dashT<100)return;dashT=now;const el=$('dash');
  if(!el.firstChild)buildDash(el);
  const v=egoSpeed(),kmh=Math.abs(v)*3.6,f=Math.min(1,kmh/160),[nx,ny]=GA(f),pct=x=>Math.round(100*Math.min(1,Math.max(0,x||0)))+'%';
  $('dKmh').textContent=Math.round(kmh);$('dDir').textContent=v<-0.05?'achteruit':'';
  $('dArc').setAttribute('stroke-dasharray',(f*100).toFixed(1)+' 100');$('dNeedle').setAttribute('x2',nx.toFixed(1));$('dNeedle').setAttribute('y2',ny.toFixed(1));
  const cr=EGO.mode==='cruise';
  $('dGas').style.width=cr?'0%':pct(EGO.gas);$('dBrake').style.width=cr?'0%':pct(EGO.brake);
  const st=cr?0:(EGO.steer||0)*180/Math.PI;$('dSteer').textContent=(Math.round(st)||0)+'°';$('dWheel').setAttribute('transform','rotate('+(-st*8).toFixed(0)+')');
  const who=DISP.active?(DISP.timeout?'display: TIME-OUT':'display'):'laptop';
  $('dMode').innerHTML='<b>'+{cruise:'Cruise',manual:'Manueel',auto:'Autonoom'}[EGO.mode]+'</b> · bestuurd door '+who;
  const lamp=(id,on)=>$(id).classList.toggle('on',!!on);
  lamp('lAeb',S.aeb&&EGO.mode!=='cruise');lamp('lNood',A.state==='NOODREM');lamp('lCrash',CRASH.t>0);lamp('lTake',A.state==='OVERNEMEN');lamp('lStop',A.state==='VEILIG STOPPEN');
  $('lDisp').classList.toggle('on',DISP.active&&!DISP.timeout);$('lDisp').classList.toggle('bad',DISP.timeout);
  let why='';
  if(CRASH.t>0)why='Botsing met '+CRASH.name;
  else if(DISP.timeout)why='Geen geldig frame van het display: de wagen remt tot stilstand';
  else if(!cr&&A.state!=='uit')why='<b>'+A.state+'</b>'+(A.obst||A.state==='op zicht'||A.state==='bocht'||A.state==='NOODREM'||A.state==='OVERNEMEN'||A.state==='VEILIG STOPPEN'?' · '+A.why+(A.ttc?' · TTC '+A.ttc.toFixed(1)+' s':''):'')+(EGO.mode==='auto'?'<br>rijstrook: '+A.lat:'');
  $('dWhy').innerHTML=why;$('dWhy').hidden=!why;}
function frame(now){
  if(S.perf==='zuinig'&&now-last<30){requestAnimationFrame(frame);return;}   // zuinig: ±30 beelden/s
  const dt=Math.min(0.1,(now-last)/1000);last=now;
  camSync();
  // eigen wagen (core/drive.js): cruise, manueel of autonoom. Noodrem: autonoom altijd, manueel als AEB aanstaat.
  let cmd=EGO.mode==='auto'?A.cmd:null;
  if(EGO.mode==='manual'&&S.aeb&&A.state==='NOODREM'&&EGO.v>0.5){INP.stop=true;A.override=true;}else if(A.override){INP.stop=false;A.override=false;}
  const prev={vx:S.vx,vy:S.vy,yaw:EGO.yaw};stepDrive(dt,cmd);if(EGO.mode!=='cruise')egoCollide(prev,dt);
  // rijdend verkeer
  if(F.driving){
    if(W.dynamic&&EGO.mode!=='cruise')stepTraffic(dt);   // verkeer houdt rekening met de eigen wagen
    if(W.dynamic)for(const o of W.objs)if(o.walk){if(EGO.mode==='cruise'){o.wt+=dt;walkPos(o);}TDX.set(o.uid+'#w',o.wt);if(o.group)o.group.position.z=-o.dy;}
    if(W.dynamic)for(const o of W.objs)if(o.v0){o.dx+=o.v*dt;const x=(o.hx??0)+o.dx;if(x-S.vx>380)o.dx-=600;else if(x-S.vx<-220)o.dx+=600;TDX.set(o.uid,o.dx);if(o.dy)TDX.set(o.uid+'#y',o.dy);if(o.group){o.group.position.x=o.dx;o.group.position.z=-(o.dy||0);}}
    const end=(EGO.mode!=='cruise'&&W.endDrive)||W.end;if(!F.worldDirty&&S.vx>end){S.vx=W.start;TDX.clear();F.worldDirty=true;const sh=end-W.start;camera.position.x-=sh;controls.target.x-=sh;camSyncX();}}
  if(F.worldDirty){buildWorld();buildWorldMeshes();F.worldDirty=false;F.dirty=true;if(W.track&&EGO.mode==='cruise')setMode('manual');}
  if(F.pendingCam){setView(F.pendingCam);for(const s of SENSORS)if(s.resetView)s.resetView();F.pendingCam=null;camSync();}
  // helling: hoogte en kanteling (pitch) uit de grond onder de voor- en achteras; EGO.z = grond onder de voorbumper
  {const c=Math.cos(EGO.yaw),hf=groundH(S.vx-0.91*c),hr=groundH(S.vx-3.75*c);EGO.pitch=Math.atan((hf-hr)/2.84)*1;EGO.z=hr+3.75*Math.tan(EGO.pitch);}
  veh.position.set(S.vx,EGO.z,-S.vy);veh.rotation.set(0,EGO.yaw,EGO.pitch,'YZX');
  // voorwielen draaien mee met het stuur (enkel zichtbaar in manueel/autonoom)
  if(veh.userData.frontWheels)for(const w of veh.userData.frontWheels)w.rotation.y=EGO.steer;
  for(const s of SENSORS)s.update3d();
  const force=F.dirty;F.dirty=false;
  for(const s of SENSORS)s.step(dt,now,force);
  if(EGO.mode==='auto'||(EGO.mode==='manual'&&S.aeb))autonomy(dt);else A.state='uit';
  dash();insightTick(now);tickLight();
  canTick(now);
  followCams();if(view!=='sensor')controls.update();
  for(const s of SENSORS)s.animate(dt);
  updateRain(dt);updateDust(dt);
  if(VIS.has('world'))renderer.render(scene,camera);
  for(const s of SENSORS)s.render(VIS);
  requestAnimationFrame(frame);
}

export function start(){
  new ResizeObserver(resize).observe($('viewsBox'));
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{themeColors();updateFog();});
  buildPanels();buildLayoutButtons();buildControls();buildExps();syncControls();
  buildWorld();buildWorldMeshes();F.worldDirty=false;applyPerf();setView('free');for(const s of SENSORS)if(s.init)s.init();
  initCan();initInsight();applyLight();
  setLayout(innerWidth<860?['world']:['world','lidar']);   // meer vensters via de knoppen bovenaan
  requestAnimationFrame(frame);
  // testhaak (tests/smoke.mjs)
  window.__sim={DISP,EGO,S,F,SENSORS,sensors:SMAP,applyState,EXPS,stat:SENSORS[0].stats,setLayout,W:()=>W,bench:SENSORS[0].bench,can:canDebug,INP,A,setMode};
}
