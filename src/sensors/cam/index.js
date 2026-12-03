/* sensors/cam/index.js — camera achter de sensor-interface (zie sensors/lidar/index.js en CLAUDE.md) */
import {mulberry32} from '../../core/util.js';
import {F} from '../../core/state.js';
import {K,KBASE} from './state.js';
import params from './controls.js';
import EXPS from './experiments.js';
import {PRESETS,SENSORKEYS} from './presets.js';
import {fixMountH,mountPose} from '../../core/vehicle.js';
import {detect,updateExposure,resetExposure,sightRange} from './model.js';
import {camStage,camR,camCam,renderCam} from './view.js';
import {metrics,initMeas} from './metrics.js';
import {makeCan} from './can.js';

let acc=0,lastMetrics=0,res=null,n=0;
export default {
  id:'cam',label:'Camera',
  state:K,params,presets:PRESETS,experiments:EXPS,
  views:[{id:'cam',label:'Camera',stage:camStage,renderer:camR,camera:camCam}],
  onChange(k){
    if(k==='preset'&&K.preset!=='custom')Object.assign(K,PRESETS[K.preset]);
    else if(SENSORKEYS.includes(k))K.preset='custom';
    if(k==='mount')K.mountYaw=0;
    if(['preset','mount','mountH'].includes(k))fixMountH(K);
  },
  disabled(){return false;},
  reset(o){const ns=JSON.parse(JSON.stringify(KBASE));const pr=o.preset||'front';Object.assign(ns,PRESETS[pr]);ns.preset=pr;Object.assign(ns,o);Object.assign(K,ns);acc=1e9;resetExposure();},
  eye(){const P=mountPose(K);return {x:P.x,y:P.y,yaw:P.yaw,h:K.mountH};},
  init(){initMeas();},
  resetView(){},
  update3d(){},
  step(dt,now,force){acc+=dt;updateExposure(dt);
    if(force||acc>=1/K.freq){acc=0;n++;res=detect(mulberry32(F.driving?(Math.random()*4294967296)>>>0:99+n));}
    if(force||now-lastMetrics>250){metrics(res);lastMetrics=now;}},
  animate(){},
  render(vis){if(vis.has('cam'))renderCam(res);},
  can:makeCan(()=>res),
  // autonome modus: herkende objecten met de GESCHATTE afstand (monocamera)
  sight(){return sightRange();},
  obstacles(inPath){if(!res)return [];const P=mountPose(K),c=Math.cos(P.yaw),s=Math.sin(P.yaw);
    return res.objs.filter(o=>o.cls!=='verkeersbord').map(o=>({x:P.x+o.est*c-o.lat*s,y:P.y+o.est*s+o.lat*c,name:o.o.name+' (camera)'})).filter(o=>inPath(o.x,o.y));},
  stats:()=>res,
  bench(){const t=performance.now();detect(mulberry32(1));return performance.now()-t;}
};
