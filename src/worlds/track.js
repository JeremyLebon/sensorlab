/* worlds/track.js — racecircuit: gesloten parcours van ±1,3 km (start-finishrechte van 300 m, bochten van R 50 m, een chicane,
   een S-bocht in het binnenveld en een haarspeld van R 25 m), 12 m breed met witte kantlijnen, rood-witte kerbs, vangrails en bandenstapels, tribune, pitstraat.
   Enkel voor manueel en autonoom rijden (cruise rijdt rechtdoor langs x en kan niet mee).
   Het circuit is een middellijn uit rechte stukken en cirkelbogen. frame(x,y) geeft de positie t.o.v. de middellijn:
   {d: zijdelingse afstand (+ = links), h: richting van de baan, k: kromming (1/m), s: afstand langs de baan}.
   Camera en autonome modus gebruiken dit i.p.v. lijnen evenwijdig met x. */
const HW=6,LINE=5.8;   // halve breedte van de baan, kantlijn
// parcours: [lengte] = rechte, [straal, hoek°] = bocht (+ links, − rechts). Sluit op zichzelf (in tests nagekeken).
const SEGS=[[300],[50,90],[100],[50,90],[100],[40,-35],[40,70],[40,-35],[108.23],[50,90],[20],[25,90],[30],[25,-90],[10],[20,-90],[40],[25,180],[30]];
// samples elke meter: x, y, richting, kromming
const P=[];{let x=0,y=0,h=0;
  for(const sg of SEGS){if(sg.length===1){const n=Math.round(sg[0]);for(let i=0;i<n;i++){P.push([x,y,h,0]);x+=Math.cos(h)*sg[0]/n;y+=Math.sin(h)*sg[0]/n;}}
    else{const [R,a]=sg,k=Math.sign(a)/R,L=R*Math.abs(a)*Math.PI/180,n=Math.max(2,Math.round(L));
      for(let i=0;i<n;i++){P.push([x,y,h,k]);const dh=k*L/n,hm=h+dh/2;x+=Math.cos(hm)*2*Math.sin(Math.abs(dh)/2)/Math.abs(k)*1;y+=Math.sin(hm)*2*Math.sin(Math.abs(dh)/2)/Math.abs(k);h+=dh;}}}
  P.end=[x,y,h];}
export const TRACK=P;
// rooster van 10 m met de samples in de buurt (snel opzoeken, ook voor elke grondstraal van de lidar)
const G=new Map(),CELL=10,key=(i,j)=>i*100003+j;
P.forEach((p,n)=>{const i0=Math.floor((p[0]-16)/CELL),i1=Math.floor((p[0]+16)/CELL),j0=Math.floor((p[1]-16)/CELL),j1=Math.floor((p[1]+16)/CELL);
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const q=key(i,j);if(!G.has(q))G.set(q,[]);G.get(q).push(n);}});
function nearest(x,y){const c=G.get(key(Math.floor(x/CELL),Math.floor(y/CELL)));let best=-1,bd=1e9;
  if(c)for(const n of c){const p=P[n],d=(x-p[0])**2+(y-p[1])**2;if(d<bd){bd=d;best=n;}}
  if(best<0)for(let n=0;n<P.length;n+=4){const p=P[n],d=(x-p[0])**2+(y-p[1])**2;if(d<bd){bd=d;best=n;}}
  return best;}
export function frame(x,y){const n=nearest(x,y),p=P[n],c=Math.cos(p[2]),s=Math.sin(p[2]),dx=x-p[0],dy=y-p[1],u=dx*c+dy*s;
  return {d:-dx*s+dy*c,h:p[2]+p[3]*u,k:p[3],s:n+u,n};}
// toegelaten snelheid nu, voor de bochten in de komende afstand (camera ziet de bocht aankomen): in de bocht
// dwarsversnelling ≤ aLat, ervoor op tijd afremmen met aDec. Geeft {v, R} (R = straal van de bepalende bocht).
export function curveSpeed(n,dist,aLat=4,aDec=2){let v=Infinity,R=0;
  for(let i=0;i<dist;i++){const k=Math.abs(P[(n+i)%P.length][3]);if(!k)continue;const vi=Math.sqrt(aLat/k+2*aDec*i);if(vi<v){v=vi;R=1/k;}}return {v,R};}
const at=(n,off)=>{const p=P[((n%P.length)+P.length)%P.length];return [p[0]-Math.sin(p[2])*off,p[1]+Math.cos(p[2])*off,p[2],p[3]];};

export default {
  label:'Racecircuit',
  build({O,box,cyl,wall}){let o;
    const W={ground:'track',track:true,laneWidth:2*LINE,lanes:[0],x0:-120,x1:520,roads:[],start:0,end:1e9,dust:{dx:10,dy:0,r:4},hud:[['Pitmuur','pitmuur']],
      ribbons:[{off:0,w:2*HW,m:'road'},{off:LINE,w:0.15,m:'mark'},{off:-LINE,w:0.15,m:'mark'}]};
    W.ribbonPts=P;
    // kerbs (8 cm, erover rijden) aan de binnen- en buitenkant van de bochten, afwisselend rood en wit
    const kr=O('Kerb rood',0.5,'#d8262b'),kw=O('Kerb wit',0.6,'#f2f2f2');
    P.forEach((p,n)=>{if(!p[3]||n%2)return;const side=Math.sign(p[3]);
      for(const off of [side*(HW+0.5),-side*(HW+0.5)]){const q=at(n,off);box((n/2)%2?kr:kw,q[0],q[1],2,1,0,0.08,q[2]);}});
    // vangrail aan de buitenkant van elke bocht en langs de rechte stukken (op 12 m van de middellijn), bandenstapels in de haarspeld
    o=O('Vangrail',0.5,'#b9c0c6',{key:true});
    for(let n=0;n<P.length;n+=4){const p=P[n],side=p[3]?-Math.sign(p[3]):0;for(const sd of side?[side]:[1,-1]){
      const a=at(n,sd*13),b=at(n+4,sd*13);if(n>=6&&n<=250&&sd<0)continue;   // langs de start-finish: pitmuur
      wall(o,a[0],a[1],b[0],b[1],0.5,0.8,0.1);}}
    o=O('Vangrailpalen',0.4,'#8d959c');for(let n=0;n<P.length;n+=8){const p=P[n],side=p[3]?-Math.sign(p[3]):0;for(const sd of side?[side]:[1,-1]){if(n>=6&&n<=250&&sd<0)continue;const a=at(n,sd*13);cyl(o,a[0],a[1],0.06,0,0.8);}}
    o=O('Bandenstapels',0.06,'#1d1f22',{key:true});const hp=P.findIndex((p,n)=>n>800&&p[3]>0.035);
    for(let n=hp;n<hp+80;n+=3){const a=at(n,-15);cyl(o,a[0],a[1],0.35,0,1.0);}
    // pitmuur, pitgebouw en tribune langs de start-finishrechte
    o=O('Pitmuur',0.5,'#d9dde0',{key:true});wall(o,6,-9,250,-9,0,1.0,0.3);
    o=O('Pitgebouw',0.4,'#7b8794');box(o,128,-24,200,10,0,7);
    o=O('Tribune',0.35,'#3d6fb0');box(o,128,22,180,12,0,9);
    o=O('Hek tribune',0.3,'#b9c0c6',{thin:0.004});wall(o,38,15.5,218,15.5,0,2.5,0.02);
    o=O('Geparkeerde raceauto',0.6,'#d8262b',{key:true});for(const x of [60,90,120])box(o,x,-15,4.5,1.9,0.15,1.1);
    // startportiek boven de start-finishlijn
    o=O('Startportiek',0.6,'#2c3135',{key:true});cyl(o,0,-8,0.25,0,6.5);cyl(o,0,8,0.25,0,6.5);box(o,0,0,0.8,16.5,5.6,6.5);
    o=O('Pionnen',0.8,'#ff7a1a',{key:true});for(const n of [300,305,310]){const a=at(n,LINE-1.2);cyl(o,a[0],a[1],0.15,0,0.45);}
    return W;
  },
  frame,
  isMark(x,y){if(Math.abs(x)<0.35&&Math.abs(y)<HW)return true;const f=frame(x,y),a=Math.abs(f.d);return a>LINE-0.075&&a<LINE+0.075;},
  marks(dashes){dashes.push([0,0,0.6,2*HW]);}   // start-finishlijn; de kantlijnen zijn linten (ribbons)
};
