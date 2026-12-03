/* sensors/imu/view.js — venster "IMU": lopende grafieken (laatste I.win seconden)
   dwarsversnelling, lengteversnelling, gierhoeksnelheid en koersfout. Grijs = werkelijk, gekleurd = gemeten.
   2D-canvas; het venster levert een renderer/camera-object zodat core/layout.js de grootte kan zetten. */
import {$,toast,nl} from '../../core/util.js';
import {I} from './state.js';
import {st} from './model.js';

export const imuStage=document.createElement('section');
imuStage.className='stage sview';imuStage.id='imuStage';imuStage.dataset.pane='imu';imuStage.setAttribute('aria-label','IMU');
imuStage.innerHTML='<canvas id="imuCv"></canvas><div class="pcvhead" id="imuHead"></div><div class="pcvtb" id="imuTb"><button data-iw="5">5 s</button><button data-iw="10" class="on">10 s</button><button data-iw="60">60 s</button><button id="imuFs" title="Volledig scherm (Esc = terug)">⛶</button></div>';
$('viewsBox').appendChild(imuStage);
const cv=$('imuCv'),ctx=cv.getContext('2d');let W=300,H=300,dpr=1;
export const imuR={setSize(w,h){dpr=Math.min(window.devicePixelRatio||1,2);W=w;H=h;cv.width=w*dpr;cv.height=h*dpr;cv.style.width=w+'px';cv.style.height=h+'px';}};
export const imuCam={aspect:1,updateProjectionMatrix(){}};
document.querySelectorAll('#imuTb [data-iw]').forEach(b=>b.addEventListener('click',()=>{I.win=+b.dataset.iw;document.querySelectorAll('#imuTb [data-iw]').forEach(x=>x.classList.toggle('on',x===b));}));
$('imuFs').addEventListener('click',()=>{try{if(document.fullscreenElement)document.exitFullscreen();else imuStage.requestFullscreen().catch(()=>toast('Volledig scherm is hier niet toegelaten'));}catch{toast('Volledig scherm is hier niet toegelaten');}});

const PLOTS=[
  {k:'ay',t:'tay',label:'Dwarsversnelling a_y',u:'m/s²',min:2,col:'#3cc7aa'},
  {k:'ax',t:'tax',label:'Lengteversnelling a_x',u:'m/s²',min:1,col:'#5fb8ff'},
  {k:'w',t:'tw',label:'Gierhoeksnelheid ω_z',u:'°/s',min:3,col:'#ffa630'},
  {k:'hErr',t:null,label:'Koersfout (integraal van de gyro)',u:'°',min:2,col:'#ff5a5a'}];
export function drawImu(){
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#05080a';ctx.fillRect(0,0,W,H);
  const top=56,ph=(H-top-12)/PLOTS.length,hs=st.hist,t1=st.t,t0=t1-I.win,X=t=>40+(t-t0)/I.win*(W-52);
  ctx.font='11px "JetBrains Mono",monospace';
  PLOTS.forEach((p,i)=>{const y0=top+i*ph,y1=y0+ph-14;
    let m=p.min;for(const h of hs){m=Math.max(m,Math.abs(h[p.k]));if(p.t)m=Math.max(m,Math.abs(h[p.t]));}m=Math.ceil(m*1.1);
    const Y=v=>(y0+y1)/2-v/m*(y1-y0)/2;
    ctx.strokeStyle='#1d3a44';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(40,Y(0));ctx.lineTo(W-12,Y(0));ctx.stroke();
    ctx.strokeStyle='#14262d';ctx.strokeRect(40,y0,W-52,y1-y0);
    ctx.fillStyle='#9fb3bd';ctx.fillText(p.label+' ('+p.u+')',44,y0+12);ctx.fillText('+'+m,4,y0+10);ctx.fillText('−'+m,4,y1);
    const last=hs[hs.length-1];if(last)ctx.fillText(nl(last[p.k],2),W-70,y0+12);
    for(const [key,col,lw] of [[p.t,'#56636b',2],[p.k,p.col,1.2]]){if(!key)continue;ctx.strokeStyle=col;ctx.lineWidth=lw;ctx.beginPath();
      hs.forEach((h,j)=>{const x=X(h.t),y=Y(Math.max(-m,Math.min(m,h[key])));j?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();}
  });
}
