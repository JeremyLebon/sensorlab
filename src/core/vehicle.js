/* core/vehicle.js — eigen wagen (sedan, voorkant op x = 0): afmetingen, botsvorm, montageplaatsen */

export const CARL=4.66,CARC=-2.33;                     // lengte, middelpunt t.o.v. voorkant
export const VEHB=[{x0:-4.66,x1:0,y0:-0.92,y1:0.92,z0:0.25,z1:0.97},{x0:-3.88,x1:-1.33,y0:-0.76,y1:0.76,z0:0.97,z1:1.43}];
export function carTop(x){const l=x-CARC;if(l<-2.36||l>2.36)return 0;if(l<-1.55||l>1.0)return 0.97;if(l<-0.95)return 0.95+(l+1.55)/0.6*0.46;if(l<0.25)return 1.43;return 1.43-(l-0.25)/0.75*0.46;}
/* Montageplaatsen, gedeeld door alle sensoren (voertuigframe: x vooruit, y links, yaw in graden, 0 = vooruit).
   Elke sensor kiest een plaats uit zijn eigen lijst (state.mount), een hoogte (state.mountH) en een extra
   draaiing (state.mountYaw). Plaatsen op de bumper liggen net buiten de botsvorm van de wagen. */
export const MOUNTS={
  front:  {x:0.06, y:0,     yaw:0,    kind:'bumper', label:'Voorbumper / grille, midden'},
  cornerL:{x:-0.3, y:0.95,  yaw:45,   kind:'bumper', label:'Hoek linksvoor (45°)'},
  cornerR:{x:-0.3, y:-0.95, yaw:-45,  kind:'bumper', label:'Hoek rechtsvoor (−45°)'},
  rear:   {x:-4.72,y:0,     yaw:180,  kind:'bumper', label:'Achterbumper, midden'},
  rearL:  {x:-4.36,y:0.95,  yaw:135,  kind:'bumper', label:'Hoek linksachter (135°)'},
  rearR:  {x:-4.36,y:-0.95, yaw:-135, kind:'bumper', label:'Hoek rechtsachter (−135°)'},
  mirrorL:{x:-1.2, y:1.02,  yaw:90,   kind:'mirror', label:'Buitenspiegel links (90°)'},
  mirrorR:{x:-1.2, y:-1.02, yaw:-90,  kind:'mirror', label:'Buitenspiegel rechts (−90°)'},
  screen: {x:-1.42,y:0,     yaw:0,    kind:'inside', label:'Achter de voorruit'},
  roofF:  {x:-1.7, y:0,     yaw:0,    kind:'roof',   label:'Dak, boven voorruit'},
  roofM:  {x:-2.55,y:0,     yaw:0,    kind:'roof',   label:'Dak, midden'},
  roofR:  {x:-3.5, y:0,     yaw:0,    kind:'roof',   label:'Dak, achteraan'},
  center: {x:-2.33,y:0,     yaw:0,    kind:'inside', label:'Midden van de wagen (vloer)'}
};
export const mountOpts=ids=>ids.map(k=>[k,MOUNTS[k].label]);
// pose van een sensor in het voertuigframe: {x, y, yaw (rad)}
export function mountPose(st){const m=MOUNTS[st.mount]||MOUNTS.front;return {x:m.x,y:m.y,yaw:(m.yaw+(st.mountYaw||0))*Math.PI/180};}
// toegelaten hoogtebereik per plaats [min, max]
export function mountRange(id){const m=MOUNTS[id]||MOUNTS.front;
  if(m.kind==='bumper')return [0.1,1.2];if(m.kind==='mirror')return [0.95,1.1];
  if(m.kind==='inside')return id==='screen'?[1.15,1.35]:[0.3,0.6];
  return [carTop(m.x)+0.08,3.5];}
// hoogte binnen het bereik van de plaats brengen; geeft true als er iets gewijzigd is
export function fixMountH(st){const [lo,hi]=mountRange(st.mount),h=Math.min(hi,Math.max(lo,st.mountH));
  if(Math.abs(h-st.mountH)<1e-9)return false;st.mountH=+h.toFixed(2);return true;}
