/* sensors/ultra/view.js — venster "Ultrasoon" (bovenaanzicht in het voertuigframe) en weergave in de 3D-wereld
   Per sensor de geluidskegel; een gemeten afstand als boog over de hele kegel (de sensor weet niet waar in de kegel
   het obstakel staat), gekleurd volgens de zones van een parkeerhulp. Witte kruisjes: positie berekend uit twee
   naburige sensoren (trilateratie). */
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {$,toast} from '../../core/util.js';
import {CARL,CARC} from '../../core/vehicle.js';
import {veh} from '../../core/scene.js';
import {U} from './state.js';
import {activeSpots} from './model.js';

const D2R=Math.PI/180;
export const ZONES=[[0.3,0xff3b3b,'< 0,3 m'],[0.6,0xff8a1f,'< 0,6 m'],[1.2,0xffd21f,'< 1,2 m'],[1e9,0x3cc77a,'verder']];
export const zoneCol=d=>ZONES.find(z=>d<z[0])[1];

/* ---------- venster ---------- */
export const ultStage=document.createElement('section');
ultStage.className='stage sview';ultStage.id='ultStage';ultStage.dataset.pane='ultra';ultStage.setAttribute('aria-label','Ultrasoon');
ultStage.innerHTML='<div class="pcvhead" id="ultHead"></div><div class="pcvtb" id="ultTb"><button data-uv="all" class="on">Hele wagen</button><button data-uv="front">Voor</button><button data-uv="rear">Achter</button><button id="ultFs" title="Volledig scherm (Esc = terug)">⛶</button></div><div class="pcvleg" id="ultLeg"></div>';
$('viewsBox').appendChild(ultStage);
export const ultR=new THREE.WebGLRenderer({antialias:true});ultR.setPixelRatio(Math.min(window.devicePixelRatio,2));ultStage.prepend(ultR.domElement);
export const ultScene=new THREE.Scene();ultScene.background=new THREE.Color(0x05080a);
export const ultCam=new THREE.PerspectiveCamera(40,1,0.1,200);
export const ultCtl=new OrbitControls(ultCam,ultR.domElement);ultCtl.enableDamping=true;ultCtl.enableRotate=false;
{const g=new THREE.Mesh(new THREE.BoxGeometry(CARL,0.02,1.84),new THREE.MeshBasicMaterial({color:0x3cc7aa,transparent:true,opacity:0.18}));g.position.set(CARC,0,0);
  const ed=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(CARL,0.02,1.84)),new THREE.LineBasicMaterial({color:0x3cc7aa}));ed.position.copy(g.position);ultScene.add(g,ed);
  // afstandsringen rond de bumpers (0,5 m)
  for(const r of [0.5,1,1.5,2,3,4]){const sh=new THREE.Shape(),hw=0.92+r,hl=CARL/2+r,rr=r;
    sh.moveTo(-hl+rr,-hw);sh.lineTo(hl-rr,-hw);sh.absarc(hl-rr,-hw+rr,rr,-Math.PI/2,0,false);sh.lineTo(hl,hw-rr);sh.absarc(hl-rr,hw-rr,rr,0,Math.PI/2,false);
    sh.lineTo(-hl+rr,hw);sh.absarc(-hl+rr,hw-rr,rr,Math.PI/2,Math.PI,false);sh.lineTo(-hl,-hw+rr);sh.absarc(-hl+rr,-hw+rr,rr,Math.PI,1.5*Math.PI,false);
    const pts=sh.getPoints(16).map(p=>new THREE.Vector3(CARC+p.x,0,-p.y));
    ultScene.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:r%1?0x14262d:0x1d3a44})));}}
const coneGrpV=new THREE.Group();ultScene.add(coneGrpV);
const MAXA=12*33;
function arcLines(){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(MAXA*6),3));g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(MAXA*6),3));
  const l=new THREE.LineSegments(g,new THREE.LineBasicMaterial({vertexColors:true}));l.frustumCulled=false;return l;}
const arcsV=arcLines();ultScene.add(arcsV);
const triGeo=new THREE.SphereGeometry(0.06,10,8),triV=new THREE.InstancedMesh(triGeo,new THREE.MeshBasicMaterial({color:0xffffff}),16);triV.count=0;triV.frustumCulled=false;ultScene.add(triV);

export let ultView='all';
export function setUltView(v){ultView=v;document.querySelectorAll('#ultTb [data-uv]').forEach(b=>b.classList.toggle('on',b.dataset.uv===v));
  // camera recht boven de wagen; hoogte zo dat het bereik (vooruit/achteruit) net in beeld valt
  const r=Math.max(U.rmax,1.5),cx=v==='front'?r/2-0.3:v==='rear'?-CARL-r/2+0.3:CARC,ext=(v==='all'?CARL/2+r:r/2+0.6)+0.4;
  const h=ext/Math.tan(ultCam.fov/2*Math.PI/180);ultCam.position.set(cx-0.001,h,0);ultCtl.target.set(cx,0,0);ultCtl.update();}
document.querySelectorAll('#ultTb [data-uv]').forEach(b=>b.addEventListener('click',()=>setUltView(b.dataset.uv)));
$('ultFs').addEventListener('click',()=>{try{if(document.fullscreenElement)document.exitFullscreen();else ultStage.requestFullscreen().catch(()=>toast('Volledig scherm is hier niet toegelaten'));}catch{toast('Volledig scherm is hier niet toegelaten');}});

/* ---------- 3D-wereld ---------- */
const coneGrpW=new THREE.Group();veh.add(coneGrpW);
const arcsW=arcLines();veh.add(arcsW);
const puckGeo=new THREE.CylinderGeometry(0.022,0.022,0.02,14);puckGeo.rotateZ(Math.PI/2);
const puckMat=new THREE.MeshStandardMaterial({color:0x2a2e33,roughness:0.5});

// kegels opnieuw opbouwen als de set, het bereik, de openingshoek of de hoogte wijzigt
let sig='';
export function updateCones(){const s=U.set+'|'+U.rmax+'|'+U.hfov+'|'+U.mountH;if(s===sig)return;sig=s;
  for(const g of [coneGrpV,coneGrpW]){for(const c of g.children)c.geometry&&c.geometry.dispose();g.clear();}
  for(const sp of activeSpots()){const a0=(sp.yaw-U.hfov/2)*D2R,len=U.hfov*D2R;
    const geo=new THREE.CircleGeometry(U.rmax,24,a0,len);geo.rotateX(-Math.PI/2);
    const mV=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:0x2a6f80,transparent:true,opacity:0.16,depthWrite:false,side:THREE.DoubleSide}));
    mV.position.set(sp.x,-0.01,-sp.y);coneGrpV.add(mV);
    const mW=new THREE.Mesh(geo.clone(),new THREE.MeshBasicMaterial({color:0x37b6ff,transparent:true,opacity:0.12,depthWrite:false,side:THREE.DoubleSide}));
    mW.position.set(sp.x,U.mountH,-sp.y);mW.renderOrder=-1;coneGrpW.add(mW);
    const pk=new THREE.Mesh(puckGeo,puckMat);pk.position.set(sp.x,U.mountH,-sp.y);pk.rotation.y=sp.yaw*D2R;coneGrpW.add(pk);}
}

const C=new THREE.Color(),M4=new THREE.Matrix4();
function fillArcs(lines,res,y){const pa=lines.geometry.attributes.position.array,ca=lines.geometry.attributes.color.array;let k=0;
  for(const r of res){if(r.d===null)continue;C.set(zoneCol(r.d));const a0=(r.sp.yaw-U.hfov/2)*D2R,a1=(r.sp.yaw+U.hfov/2)*D2R,n=16;
    for(let i=0;i<n&&k<MAXA*6;i++){for(const t of [i/n,(i+1)/n]){const a=a0+(a1-a0)*t;pa[k]=r.sp.x+r.d*Math.cos(a);pa[k+1]=y;pa[k+2]=-(r.sp.y+r.d*Math.sin(a));ca[k]=C.r;ca[k+1]=C.g;ca[k+2]=C.b;k+=3;}}}
  lines.geometry.setDrawRange(0,k/3);lines.geometry.attributes.position.needsUpdate=true;lines.geometry.attributes.color.needsUpdate=true;}
export function showUltra(m){
  fillArcs(arcsV,m.res,0.01);fillArcs(arcsW,m.res,U.mountH);
  arcsW.visible=coneGrpW.visible=U.show3d;
  triV.count=Math.min(16,m.tri.length);m.tri.slice(0,16).forEach((t,i)=>{M4.makeTranslation(t.x,0.02,-t.y);triV.setMatrixAt(i,M4);});triV.instanceMatrix.needsUpdate=true;
}
export function legendHtml(){return ZONES.map(z=>'<span><i style="background:#'+z[1].toString(16).padStart(6,'0')+'"></i>'+z[2]+'</span>').join('')+(U.trilat?'<span><i style="background:#fff;border-radius:50%"></i>berekende positie</span>':'');}
