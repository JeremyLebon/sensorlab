/* sensors/gnss/view.js — venster "GNSS": bovenaanzicht dat de wagen volgt
   wit = werkelijke weg van de antenne · bolletjes = GNSS-posities (kleur = soort fix) · oranje = schatting met
   dead reckoning · cirkel = 1σ van de laatste meting. Linksboven een skyplot met de satellieten. */
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {$,toast} from '../../core/util.js';
import {G} from './state.js';
import {st,antenna} from './model.js';

export const FIXCOL=[0xff3b3b,0xff8a1f,0xffd21f,0x5fb8ff,0x3cc77a];
const N=800;
export const gnsStage=document.createElement('section');
gnsStage.className='stage sview';gnsStage.id='gnsStage';gnsStage.dataset.pane='gnss';gnsStage.setAttribute('aria-label','GNSS');
gnsStage.innerHTML='<div class="pcvhead" id="gnsHead"></div><div class="pcvtb" id="gnsTb"><button data-gz="2">2 m</button><button data-gz="10" class="on">10 m</button><button data-gz="60">60 m</button><button id="gnsFs" title="Volledig scherm (Esc = terug)">⛶</button></div><svg class="sky" id="gnsSky" viewBox="-60 -60 120 120"></svg><div class="pcvleg" id="gnsLeg"></div>';
$('viewsBox').appendChild(gnsStage);
export const gnsR=new THREE.WebGLRenderer({antialias:true});gnsR.setPixelRatio(Math.min(window.devicePixelRatio,2));gnsStage.prepend(gnsR.domElement);
export const gnsScene=new THREE.Scene();gnsScene.background=new THREE.Color(0x05080a);
export const gnsCam=new THREE.PerspectiveCamera(40,1,0.1,2000);
export const gnsCtl=new OrbitControls(gnsCam,gnsR.domElement);gnsCtl.enableRotate=false;gnsCtl.enableDamping=true;
const grid=new THREE.GridHelper(400,400,0x1d3a44,0x10232a);gnsScene.add(grid);
function line(col){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(N*3),3));const l=new THREE.Line(g,new THREE.LineBasicMaterial({color:col}));l.frustumCulled=false;gnsScene.add(l);return l;}
const trueL=line(0xe8f1f5),estL=line(0xff9a1f);
const dots=new THREE.InstancedMesh(new THREE.CircleGeometry(1,12).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xffffff}),N);dots.count=0;dots.frustumCulled=false;gnsScene.add(dots);
const ring=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({length:48},(_,i)=>new THREE.Vector3(Math.cos(i/48*2*Math.PI),0,Math.sin(i/48*2*Math.PI)))),new THREE.LineBasicMaterial({color:0x5fb8ff}));gnsScene.add(ring);
const ant=new THREE.Mesh(new THREE.CircleGeometry(1,16).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xe8f1f5}));gnsScene.add(ant);
const estM=new THREE.Mesh(new THREE.CircleGeometry(1,3).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0xff9a1f}));gnsScene.add(estM);

export let zoom=10;
function setZoom(z){zoom=z;document.querySelectorAll('#gnsTb [data-gz]').forEach(b=>b.classList.toggle('on',+b.dataset.gz===z));}
document.querySelectorAll('#gnsTb [data-gz]').forEach(b=>b.addEventListener('click',()=>setZoom(+b.dataset.gz)));
$('gnsFs').addEventListener('click',()=>{try{if(document.fullscreenElement)document.exitFullscreen();else gnsStage.requestFullscreen().catch(()=>toast('Volledig scherm is hier niet toegelaten'));}catch{toast('Volledig scherm is hier niet toegelaten');}});

const C=new THREE.Color(),M4=new THREE.Matrix4();
// elke frame: camera boven de antenne, sporen bijwerken
export function updateGnssView(){
  const a=antenna(),h=zoom/Math.tan(gnsCam.fov/2*Math.PI/180),dsz=zoom/60;
  gnsCam.position.set(a.x-0.001,h,-a.y);gnsCtl.target.set(a.x,0,-a.y);gnsCam.up.set(0,1,0);gnsCam.lookAt(a.x,0,-a.y);
  const gs=zoom<=2?0.1:zoom<=10?1:10;grid.scale.set(gs,1,gs);grid.position.set(Math.round(a.x/gs)*gs,-0.01,-Math.round(a.y/gs)*gs);
  const H=st.hist,tp=trueL.geometry.attributes.position.array,ep=estL.geometry.attributes.position.array;let ne=0;
  H.forEach((p,i)=>{tp[i*3]=p.tx;tp[i*3+1]=0;tp[i*3+2]=-p.ty;});
  for(const p of H)if(p.valid&&p.ex!==null){ep[ne*3]=p.ex;ep[ne*3+1]=0.005;ep[ne*3+2]=-p.ey;ne++;}
  trueL.geometry.setDrawRange(0,H.length);trueL.geometry.attributes.position.needsUpdate=true;
  estL.geometry.setDrawRange(0,ne);estL.geometry.attributes.position.needsUpdate=true;estL.visible=G.fusion;
  let n=0;for(const p of H)if(p.gx!==null){M4.makeScale(dsz*0.6,1,dsz*0.6);M4.setPosition(p.gx,0.01,-p.gy);dots.setMatrixAt(n,M4);dots.setColorAt(n,C.set(FIXCOL[p.fix]));n++;}
  dots.count=n;dots.instanceMatrix.needsUpdate=true;if(dots.instanceColor)dots.instanceColor.needsUpdate=true;
  ant.scale.set(dsz,1,dsz);ant.position.set(a.x,0.02,-a.y);
  const m=st.last;ring.visible=!!(m&&m.fix);if(ring.visible){const s=Math.max(m.sigma,dsz*0.3);ring.scale.set(s,1,s);ring.position.set(m.x,0.02,-m.y);}
  const e=st.est;estM.visible=!!(e&&G.fusion);if(estM.visible){estM.scale.set(dsz*1.2,1,dsz*1.2);estM.position.set(e.x,0.03,-e.y);estM.rotation.y=e.h-Math.PI/2;}
}
// skyplot: middelpunt = zenit, rand = horizon; groen zichtbaar, rood geblokkeerd, grijs onder het elevatiemasker.
// Zelfde oriëntatie als het venster: oost (rijrichting, x) boven, noord (y) links.
export function drawSky(sky){
  const r=el=>50*(1-el/90);let h='<circle r="50" class="sk0"/><circle r="'+r(30)+'" class="sk1"/><circle r="'+r(60)+'" class="sk1"/><circle r="'+r(G.mask)+'" class="skm"/>';
  for(const s of sky){const rr=r(s.sat.el),x=-rr*Math.sin(s.sat.az*Math.PI/180),y=-rr*Math.cos(s.sat.az*Math.PI/180);
    h+='<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="4.5" class="sat '+s.state+'"><title>'+s.sat.id+(s.by?' — geblokkeerd door '+s.by:'')+'</title></circle>';}
  $('gnsSky').innerHTML=h+'<text x="-3" y="-52" class="skt">O</text><text x="-59" y="3" class="skt">N</text>';
}
