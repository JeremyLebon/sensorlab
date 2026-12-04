/* core/light.js — zon en maan in de 3D-wereld (S.light: dag | laag | nacht; S.sunAz: richting in graden in het
   wereldframe, 0 = +x = rijrichting = recht voor de wagen, 90 = links; S.moon: 0 nieuwe, 0,5 halve, 1 volle maan).
   - dag: zon hoog (45°), wit licht;  laag: zon op 6°, warm licht, lange schaduwen, verblindt een camera die naar de
     zon kijkt;  nacht: donkere hemel, maanlicht (sterker bij volle maan) en de koplampen van de eigen wagen.
   - zon- of maanschijf als sprite (zonder mist), zodat ze ook in het camerabeeld staat.
   Het effect op de camera zit in sensors/cam/model.js (camLight, lightTab). */
import * as THREE from 'three';
import {S} from './state.js';
import {scene,sun,hemi,veh} from './scene.js';
import {css} from './models3d.js';

export const SUNEL={dag:45,laag:6,nacht:28};          // hoogte van zon (dag, laag) of maan (nacht), graden
export const moonF=()=>parseFloat(S.moon)||0;
export function skyColor(){return S.light==='nacht'?'#0b1322':S.light==='laag'?'#e9cfa8':css('--sky');}
// richting naar zon of maan in het wereldframe (x vooruit, y links, z omhoog)
export function sunDir(){const a=(S.sunAz||0)*Math.PI/180,e=SUNEL[S.light||'dag']*Math.PI/180;return {x:Math.cos(e)*Math.cos(a),y:Math.cos(e)*Math.sin(a),z:Math.sin(e)};}

function discTex(inner,outer){const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64);
  r.addColorStop(0,inner);r.addColorStop(0.18,inner);r.addColorStop(0.32,outer);r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,128,128);return new THREE.CanvasTexture(c);}
const sunTex=discTex('rgba(255,252,235,1)','rgba(255,200,120,0.35)'),moonTex=discTex('rgba(235,240,255,1)','rgba(160,180,255,0.15)');
export const disc=new THREE.Sprite(new THREE.SpriteMaterial({map:sunTex,fog:false,depthWrite:false,transparent:true}));disc.renderOrder=-5;scene.add(disc);
// koplampen (enkel 's nachts)
const lamps=[0.62,-0.62].map(z=>{const l=new THREE.SpotLight(0xfff3d6,0,90,0.42,0.5,1.4);l.position.set(0.05,0.7,z);l.target.position.set(30,0,z*1.5);veh.add(l,l.target);return l;});

export function applyLight(){const L=S.light||'dag',m=moonF(),d=sunDir();
  sun.position.set(d.x*100,d.z*100,-d.y*100);
  if(L==='nacht'){hemi.intensity=0.05+0.25*m;hemi.color.set(0x8ea6ff);sun.intensity=0.03+0.45*m;sun.color.set(0xa9bcff);}
  else if(L==='laag'){hemi.intensity=0.85;hemi.color.set(0xffe2c0);sun.intensity=1.7;sun.color.set(0xffb070);}
  else{hemi.intensity=1.5;hemi.color.set(0xffffff);sun.intensity=1.7;sun.color.set(0xffffff);}
  lamps.forEach(l=>l.intensity=L==='nacht'?55:0);
  disc.material.map=L==='nacht'?moonTex:sunTex;disc.material.opacity=L==='nacht'?(m>0?0.35+0.65*m:0):1;disc.material.needsUpdate=true;
  const sc=L==='nacht'?28*(0.6+0.4*m):L==='laag'?90:70;disc.scale.set(sc,sc,1);
  scene.background=new THREE.Color(skyColor());if(scene.fog)scene.fog.color=new THREE.Color(skyColor());}
// schijf mee met de wagen: altijd 600 m ver in de richting van zon of maan
export function tickLight(){const d=sunDir();disc.position.set(S.vx+d.x*600,d.z*600,-(S.vy+d.y*600));}
