/* core/camera.js — camerastandpunten van de 3D-wereld; volgt de wagen tijdens het rijden */
import {S,EGO,F} from './state.js';
import {camera,controls} from './scene.js';
import {SENSORS} from './sensors.js';
export let view='free';
export function setView(v){view=v;document.querySelectorAll('#views button').forEach(b=>b.classList.toggle('on',b.dataset.view===v));
  const x=S.vx,z=-S.vy,h=EGO.z||0;controls.enabled=v!=='sensor';
  if(v==='free'){camera.position.set(x-13,8+h,z+11);controls.target.set(x+8,0.6+h,z);}
  if(v==='chase'){camera.position.set(x-11,4.2+h,z+0.01);controls.target.set(x+12,1+h,z);}
  if(v==='top'){camera.position.set(x+9,50+h,z+0.01);controls.target.set(x+9,h,z);}
  camera.fov=v==='sensor'?75:50;camera.updateProjectionMatrix();controls.update();}
let lastVx=0,lastVy=0,lastZ=0;
export function camSync(){lastVx=S.vx;lastVy=S.vy;lastZ=EGO.z||0;}   // begin van elk frame en na een sprong
export function camSyncX(){lastVx=S.vx;}
export function followCams(){
  const d=S.vx-lastVx,dz=-(S.vy-lastVy),dh=(EGO.z||0)-lastZ;
  if(dh&&view!=='sensor'){camera.position.y+=dh;controls.target.y+=dh;}
  if(view==='sensor'){const sn=SENSORS.find(q=>q.id===F.sensor&&q.eye)||SENSORS[0],e=sn.eye(),ey=e.y||0,ew=EGO.yaw+(e.yaw||0);
    const c=Math.cos(EGO.yaw),s2=Math.sin(EGO.yaw),fx=Math.cos(ew),fy=Math.sin(ew),lx=e.x+0.12*Math.cos(e.yaw||0),ly=ey+0.12*Math.sin(e.yaw||0);
    const px=S.vx+lx*c-ly*s2,py=S.vy+lx*s2+ly*c,pz=(EGO.z||0)+lx*Math.tan(EGO.pitch||0)+e.h+0.05;camera.position.set(px,pz,-py);camera.lookAt(px+20*fx,pz-1.05+20*Math.tan(EGO.pitch||0),-(py+20*fy));}
  else if(view==='chase'&&EGO.mode!=='cruise'){   // achter de wagen, draait mee met de koers
    const c=Math.cos(EGO.yaw),s=Math.sin(EGO.yaw),bx=S.vx-2.33-9*c,by=S.vy-9*s;
    camera.position.lerp({x:bx,y:4.2+(EGO.z||0),z:-by},0.15);controls.target.set(S.vx+12*c,1+(EGO.z||0),-(S.vy+12*s));}
  else if(d!==0||dz!==0){camera.position.x+=d;controls.target.x+=d;camera.position.z+=dz;controls.target.z+=dz;}
}
