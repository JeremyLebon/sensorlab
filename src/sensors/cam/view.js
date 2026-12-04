/* sensors/cam/view.js — venster "Camera": het echte beeld vanuit de camera (dezelfde 3D-scène, zonder de eigen
   wagen en zonder de weergave van andere sensoren) met daarover wat de camera detecteert:
   rijstrooklijnen (groen = goed, oranje = zwak), kaders rond herkende objecten met klasse, zekerheid en geschatte afstand.
   Nacht, tegenlicht en een vuile lens worden op het beeld nagebootst (helderheid, schittering, wazig). */
import * as THREE from 'three';
import {$,toast,nl} from '../../core/util.js';
import {scene,veh} from '../../core/scene.js';
import {K} from './state.js';
import {S} from '../../core/state.js';
import {camPose,EXP} from './model.js';
import {groundH} from '../../core/world.js';
import {sunDir} from '../../core/light.js';

export const camStage=document.createElement('section');
camStage.className='stage sview';camStage.id='camStage';camStage.dataset.pane='cam';camStage.setAttribute('aria-label','Camera');
camStage.innerHTML='<canvas id="camOv"></canvas><div id="camGlare"></div><div class="pcvhead" id="camHead"></div><div class="pcvtb" id="camTb"><button id="camFs" title="Volledig scherm (Esc = terug)">⛶</button></div><div class="pcvleg" id="camLeg"></div>';
$('viewsBox').appendChild(camStage);
const R=new THREE.WebGLRenderer({antialias:true});R.setPixelRatio(Math.min(window.devicePixelRatio,2));camStage.prepend(R.domElement);
export const camCam=new THREE.PerspectiveCamera(40,16/9,0.1,800);
const ov=$('camOv'),ctx=ov.getContext('2d');let W=300,H=200,dpr=1;
// layout.js zet de grootte; ook de overlay-canvas mee aanpassen
export const camR={setSize(w,h){R.setSize(w,h,false);dpr=Math.min(window.devicePixelRatio||1,2);W=w;H=h;ov.width=w*dpr;ov.height=h*dpr;ov.style.width=w+'px';ov.style.height=h+'px';},domElement:R.domElement};
$('camFs').addEventListener('click',()=>{try{if(document.fullscreenElement)document.exitFullscreen();else camStage.requestFullscreen().catch(()=>toast('Volledig scherm is hier niet toegelaten'));}catch{toast('Volledig scherm is hier niet toegelaten');}});

function placeCam(){const p=camPose();camCam.position.set(p.x,p.h,-p.y);camCam.up.set(0,1,0);
  camCam.lookAt(p.x+Math.cos(p.yaw)*10,p.h-0.35+10*Math.tan(p.pitch||0),-(p.y+Math.sin(p.yaw)*10));
  const vf=2*Math.atan(Math.tan(K.hfov/2*Math.PI/180)/Math.max(0.3,camCam.aspect))*180/Math.PI;camCam.fov=Math.min(150,vf);camCam.updateProjectionMatrix();}
const V3=new THREE.Vector3();
function proj(x,y,z){V3.set(x,z,-y).project(camCam);return V3.z>1?null:[(V3.x+1)/2*W,(1-V3.y)/2*H];}

export function renderCam(res){
  placeCam();
  // eigen wagen en sensorweergave verbergen
  const hide=[veh,...scene.children.filter(o=>o.userData.overlay)],was=hide.map(o=>o.visible);hide.forEach(o=>o.visible=false);
  R.render(scene,camCam);hide.forEach((o,i)=>o.visible=was[i]);
  // helderheid = licht van de omgeving / belichting van de camera (tunnel: zwart gat en verblinding)
  const tl=K.light,base=tl==='nacht'?1.15:tl==='tegenlicht'?1.25:1,br=Math.max(0.12,Math.min(3,base*EXP.b));   // nacht: de scène zelf is donker (core/light.js)
  R.domElement.style.filter='brightness('+br.toFixed(2)+')'+(tl==='nacht'?' contrast(1.2)':tl==='tegenlicht'?' contrast(0.6)':'')+(EXP.b>1.3?' contrast(0.7) saturate(0.6)':'')+(K.dirt>0||S.rain>0?' blur('+(K.dirt*4+S.rain*2.5).toFixed(1)+'px)':'')+(S.rain>0?' contrast('+(1-0.5*S.rain).toFixed(2)+')':'');   // regen: druppels op de ruit, natte weg
  // zon in beeld: schittering op de plaats van de zon, een horizontale streep en een spiegelbeeld van de lens (ghost)
  const g=$('camGlare'),d=sunDir();let sq=null;
  if(S.light!=='nacht'&&!EXP.inside){const q=proj(S.vx+d.x*600,S.vy+d.y*600,d.z*600);if(q&&q[0]>-0.25*W&&q[0]<1.25*W&&q[1]>-0.25*H&&q[1]<1.25*H)sq=q;}
  if(sq){const [x,y]=sq,gx=W-x,gy=H-y,k=S.light==='laag'?1:0.6;
    g.className='';g.style.opacity=String(k);
    g.style.background='radial-gradient(circle at '+x+'px '+y+'px,rgba(255,255,240,.98) 0,rgba(255,245,215,.7) '+(4*k)+'%,rgba(255,230,180,.22) '+(18*k)+'%,transparent '+(42*k)+'%),'+
      'linear-gradient(to bottom,transparent '+(y-3)+'px,rgba(255,235,190,.55) '+y+'px,transparent '+(y+3)+'px),'+
      'radial-gradient(circle at '+gx+'px '+gy+'px,transparent 0,transparent 3%,rgba(180,220,255,.25) 4%,transparent 6%)';}
  else{g.style.background='';g.className=tl;g.style.opacity=tl==='tegenlicht'?'0.85':tl==='nacht'&&!EXP.inside?'0.35':'0';}
  drawOverlay(res);
}
function drawOverlay(res){
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);if(!res)return;const cp=res.cp;
  ctx.lineWidth=3;ctx.font='12px "JetBrains Mono",monospace';
  // rijstrooklijnen: van 3 m tot het bereik van de detectie
  for(const side of ['links','rechts']){const l=res.lines[side];if(!l||!l.ok)continue;
    ctx.strokeStyle=l.level>=2?'rgba(60,199,122,.9)':'rgba(255,166,48,.9)';ctx.beginPath();let first=true;
    for(let d=3;d<=Math.max(4,l.reach);d+=2){const x=cp.x+d*Math.cos(cp.yaw)-l.off*Math.sin(cp.yaw),y=cp.y+d*Math.sin(cp.yaw)+l.off*Math.cos(cp.yaw),q=proj(x,y,groundH(x)+0.02);if(!q)continue;first?ctx.moveTo(q[0],q[1]):ctx.lineTo(q[0],q[1]);first=false;}
    ctx.stroke();}
  if(!K.boxes)return;
  for(const ob of res.objs){const o=ob.o;let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9,any=false;
    for(const p of o.parts){const pts=p.s==='wall'?[[p.x1,p.y1],[p.x2,p.y2]]:p.s==='cyl'?[[p.cx-p.r,p.cy],[p.cx+p.r,p.cy],[p.cx,p.cy-p.r],[p.cx,p.cy+p.r]]:
        [[1,1],[-1,1],[-1,-1],[1,-1]].map(([a,b])=>{const c=Math.cos(p.yaw||0),s=Math.sin(p.yaw||0);return [p.cx+a*p.lx/2*c-b*p.ly/2*s,p.cy+a*p.lx/2*s+b*p.ly/2*c];});
      for(const [px,py] of pts)for(const z of [p.z0,p.z1]){const q=proj(px+o.dx,py+(o.dy||0),z+groundH(px+o.dx));if(!q)continue;any=true;x0=Math.min(x0,q[0]);y0=Math.min(y0,q[1]);x1=Math.max(x1,q[0]);y1=Math.max(y1,q[1]);}}
    if(!any||x1<0||x0>W)continue;
    const col=ob.cls==='persoon'?'#ff5a8a':ob.cls==='voertuig'?'#5fb8ff':ob.cls==='verkeersbord'?'#ffd21f':'#ffa630';
    ctx.strokeStyle=col;ctx.lineWidth=2;ctx.strokeRect(x0,y0,x1-x0,y1-y0);
    const t=ob.cls+' '+Math.round(ob.conf*100)+' %'+(ob.cls!=='verkeersbord'?' · '+nl(ob.est,1)+' m':'');
    const tw=ctx.measureText(t).width+8;ctx.fillStyle=col;ctx.fillRect(x0,Math.max(0,y0-17),tw,17);ctx.fillStyle='#05080a';ctx.fillText(t,x0+4,Math.max(12,y0-4));}
  if(res.ldw){ctx.fillStyle='rgba(255,59,59,.85)';ctx.fillRect(W/2-120,H-44,240,28);ctx.fillStyle='#fff';ctx.font='600 14px "Barlow",sans-serif';ctx.fillText('⚠ rijstrook verlaten ('+(res.ldw===1?'links':'rechts')+')',W/2-104,H-25);}
}
