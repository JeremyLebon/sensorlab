/* sensors/ultra/index.js — ultrasone parkeersensoren achter de sensor-interface (zie sensors/lidar/index.js en CLAUDE.md) */
import {mulberry32} from '../../core/util.js';
import {F} from '../../core/state.js';
import {U,UBASE} from './state.js';
import params from './controls.js';
import EXPS from './experiments.js';
import {PRESETS,SENSORKEYS,SPOTS,SETS} from './presets.js';
import {measureAll} from './model.js';
import {ultStage,ultR,ultScene,ultCam,ultCtl,ultView,setUltView,updateCones,showUltra,legendHtml} from './view.js';
import {activeSpots} from './model.js';
import {S} from '../../core/state.js';
import {egoSpeed} from '../../core/drive.js';
import {metrics,initMeas} from './metrics.js';
import {makeCan} from './can.js';

let acc=0,lastMetrics=0,res=null,scanNo=0;
function scan(){res=measureAll(mulberry32(F.driving?(Math.random()*4294967296)>>>0:4242+scanNo));showUltra(res);}

export default {
  id:'ultra',label:'Ultrasoon',
  state:U,params,presets:PRESETS,experiments:EXPS,
  views:[{id:'ultra',label:'Ultrasoon',stage:ultStage,renderer:ultR,camera:ultCam}],
  onChange(k){
    if(k==='preset'&&U.preset!=='custom')Object.assign(U,PRESETS[U.preset]);
    else if(SENSORKEYS.includes(k))U.preset='custom';
    if(['preset','set','rmax'].includes(k))setTimeout(()=>setUltView(ultView),0);
  },
  disabled(){return false;},
  reset(o){const ns=JSON.parse(JSON.stringify(UBASE));Object.assign(ns,{show3d:U.show3d});
    const pr=o.preset||'pdc';Object.assign(ns,PRESETS[pr]);ns.preset=pr;Object.assign(ns,o);Object.assign(U,ns);},
  // camerastandpunt "Vanuit sensor": de eerste sensor van de actieve set (voor: links binnen)
  eye(){const sp=SPOTS[SETS[U.set][0]],q=sp[1]||sp[0];return {x:q.x,y:q.y,yaw:q.yaw*Math.PI/180,h:U.mountH};},
  init(){initMeas();updateCones();setUltView('all');},
  resetView(){setUltView(ultView);},
  update3d(){updateCones();},
  step(dt,now,force){acc+=dt;
    if(force||(F.driving&&acc>=1/U.freq)){acc=0;scanNo++;scan();}
    if(force||(F.driving&&now-lastMetrics>250)){metrics(res);lastMetrics=now;}},
  animate(){ultCtl.update();},
  render(vis){if(vis.has('ultra'))ultR.render(ultScene,ultCam);},
  // overzicht (core/insight.js): legende van de kleuren in de 3D-wereld en toestand: lvl 0 goed, 1 verminderd, 2 blind
  legend(){return legendHtml();},
  health(){const v=Math.abs(egoSpeed());return v>3?{lvl:1,txt:'verstoord boven 3 m/s'}:S.rain>0.3?{lvl:1,txt:'valse echo\'s bij regen'}:{lvl:0,txt:'tot 2,5 m'};},
  top(){return activeSpots().map(sp=>({x:sp.x,y:sp.y,yaw:sp.yaw,fov:U.hfov,r:1.6}));},
  can:makeCan(()=>res),
  // autonome modus: echo's van de voorsensoren (op de as van de sensor getekend)
  obstacles(inPath){return (res?res.res:[]).filter(r=>r.d!==null&&r.kind!=='verstoord'&&Math.cos(r.sp.yaw*Math.PI/180)>0.5)
    .map(r=>({x:r.sp.x+r.d*Math.cos(r.sp.yaw*Math.PI/180),y:r.sp.y+r.d*Math.sin(r.sp.yaw*Math.PI/180),name:(r.obj||'echo')+' (ultrasoon)'})).filter(o=>inPath(o.x,o.y));},
  stats:()=>res,
  bench(){const t=performance.now();scan();return performance.now()-t;}
};
