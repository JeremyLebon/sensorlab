/* sensors/gnss/index.js — GNSS + odometrie achter de sensor-interface (zie sensors/lidar/index.js en CLAUDE.md) */
import {G,GBASE} from './state.js';
import params from './controls.js';
import EXPS from './experiments.js';
import {PRESETS,SENSORKEYS} from './presets.js';
import {fixMountH,mountPose} from '../../core/vehicle.js';
import {measure,propagate,record,resetTrack,st} from './model.js';
import {gnsStage,gnsR,gnsScene,gnsCam,gnsCtl,updateGnssView} from './view.js';
import {metrics,initMeas} from './metrics.js';
import {makeCan} from './can.js';

let acc=0,lastMetrics=0,m=null;
export default {
  id:'gnss',label:'GNSS',
  state:G,params,presets:PRESETS,experiments:EXPS,
  views:[{id:'gnss',label:'GNSS',stage:gnsStage,renderer:gnsR,camera:gnsCam}],
  onChange(k){
    if(k==='preset'&&G.preset!=='custom')Object.assign(G,PRESETS[G.preset]);
    else if(SENSORKEYS.includes(k))G.preset='custom';
    if(['mount','mountH'].includes(k))fixMountH(G);
    if(['preset','mode','mount'].includes(k))resetTrack();
  },
  disabled(k){return (k==='odoErr'||k==='gyroBias')&&!G.fusion;},
  reset(o){const ns=JSON.parse(JSON.stringify(GBASE));const pr=o.preset||'rtk';Object.assign(ns,PRESETS[pr]);ns.preset=pr;Object.assign(ns,o);Object.assign(G,ns);resetTrack();acc=1e9;},
  eye(){const P=mountPose(G);return {x:P.x,y:P.y,yaw:P.yaw,h:G.mountH+0.3};},
  init(){initMeas();resetTrack();},
  resetView(){},
  update3d(){},
  // elke frame verder rekenen (dead reckoning); meten aan G.freq
  step(dt,now,force){acc+=dt;let meas=null;
    if(force||acc>=1/G.freq){meas=measure(Math.min(acc,1));acc=0;}
    const e=propagate(dt,meas);if(meas){m=meas;if(G.trail)record(meas);}
    if(force||now-lastMetrics>250){metrics(m,e);lastMetrics=now;}},
  animate(){gnsCtl.update();updateGnssView();},
  render(vis){if(vis.has('gnss'))gnsR.render(gnsScene,gnsCam);},
  // overzicht (core/insight.js): legende van de kleuren in de 3D-wereld en toestand: lvl 0 goed, 1 verminderd, 2 blind
  health(){const s=st.est?st.est.src:'';return {lvl:s==='RTK fix'?0:s==='geen positie'||s===''?2:1,txt:s||'—'};},
  can:makeCan(),
  stats:()=>({m,est:st.est,hist:st.hist}),
  bench(){const t=performance.now();measure(0.1);return performance.now()-t;}
};
