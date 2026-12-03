/* sensors/lidar/rays.js — rekenkern: een reeks kolommen (azimut × alle lagen) meten
   Zuivere functie: schrijft enkel in `out`. Draait op de main thread én in de workers (worker.js),
   dus GEEN three.js, DOM of puntenbuffer hier.
   Elke kolom heeft een eigen RNG-seed → resultaat onafhankelijk van hoe de kolommen verdeeld worden.

   job: {i0,i1, nL, az0, step, els[], ax,ay,ayaw (werkelijke pose), qx,qy,qyaw (geplotte pose),
         v (snelheid voor de verschuiving tijdens een volledige omwenteling, 0 bij sweep), shiftQ (deskew), seed}
   out: {pos F32[n*3], Z F32, SG F32, LY U8, SRC U8, OID I16, BL U8}   met n = (i1-i0+1)·nL           */
import {D2R,fmod,mulberry32,gauss} from '../../core/util.js';
import {L} from './state.js';
import {selfBlock,measure,sTh,lidarPose} from './model.js';

export function allocOut(n){return {pos:new Float32Array(n*3),Z:new Float32Array(n),SG:new Float32Array(n),LY:new Uint8Array(n),SRC:new Uint8Array(n),OID:new Int16Array(n),BL:new Uint8Array(n)};}
export const outBuffers=o=>[o.pos.buffer,o.Z.buffer,o.SG.buffer,o.LY.buffer,o.SRC.buffer,o.OID.buffer,o.BL.buffer];

export function computeColumns(j,out){
  const P=lidarPose(),pit=j.pitch||0,tp=Math.tan(pit),ez=j.ez||0,nL=j.nL,els=j.els,H=L.mountH,mx=P.x,my=P.y,myw=P.yaw,yawE=L.err.yaw*D2R,pitE=L.err.pitch*D2R,th=sTh();
  const cy=Math.cos(j.ayaw),sy=Math.sin(j.ayaw),cq=Math.cos(j.qyaw),sq=Math.sin(j.qyaw),rot=L.type==='rot';
  const pa=out.pos;
  for(let i=j.i0;i<=j.i1;i++){
    const rng=mulberry32((j.seed^Math.imul(i+1,0x9E3779B1))>>>0);
    // azN: hoek t.o.v. de sensor; azV: dezelfde hoek in het voertuigframe (montageplaats + draaiing)
    const azN=j.az0+(i+0.5)*j.step,azNr=azN*D2R,azR=azNr+yawE+myw,dxR=Math.cos(azR),dyR=Math.sin(azR),cA=Math.cos(azNr),azV=azNr+myw,cV=Math.cos(azV),sV=Math.sin(azV);
    // verplaatsing tijdens de omwenteling (enkel volledige scan in beweging): werkelijk altijd, geplot enkel met deskew
    const sh=j.v&&rot?j.v*fmod(azN+180,360)/360/L.freq:0;
    const vx=j.ax+sh*cy,vyy=j.ay+sh*sy,ox=vx+mx*cy-my*sy,oy=vyy+mx*sy+my*cy,qx=j.qx+(j.shiftQ?sh*cy:0),qy=j.qy+(j.shiftQ?sh*sy:0);
    for(let jj=0;jj<nL;jj++){const k=(i-j.i0)*nL+jj,elR=els[jj]+pitE*cA;let ok=false;out.BL[k]=0;
      if(selfBlock(mx,my,H,dxR,dyR,Math.tan(elR)))out.BL[k]=1;
      // helling: sensorhoogte in de wereld en kanteling van de wagen (selfBlock blijft in het voertuigframe)
      else{const ozW=ez+mx*tp+H,m=measure(rng,ox,oy,ozW,azR+j.ayaw,elR+pit*cV);
        if(m){const R=m.R+(L.noise>0?gauss(rng)*L.noise:0);
          if(R>=0.3){const elN=els[jj]+pit*cV,hz=R*Math.cos(elN),z=ozW+L.err.h+R*Math.sin(elN);
            const hx=mx+L.err.x+hz*cV,hy=my+hz*sV;pa[k*3]=qx+hx*cq-hy*sq;pa[k*3+1]=z;pa[k*3+2]=-(qy+hx*sq+hy*cq);
            out.Z[k]=z-(ez+hx*tp);   // hoogte t.o.v. het vlak van de wagen (op een vlakke weg = boven de grond)
            out.SG[k]=Math.log10(Math.max(m.sig/th,1));out.LY[k]=jj;out.SRC[k]=m.src;out.OID[k]=m.o&&m.o.idx!==undefined?m.o.idx:-1;ok=true;}}}
      if(!ok){pa[k*3]=0;pa[k*3+1]=-1e5;pa[k*3+2]=0;out.OID[k]=-2;}}
  }
}
