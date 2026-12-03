/* worlds/tunnel.js — tunnel van 400 m door een berg (x = 120–520), twee rijstroken in dezelfde richting.
   Binnen: wanden (radar: spookdoelen), plafond op 5,8 m (GNSS: geen satellieten), verlichting, een pechhaven,
   een pechauto met een persoon op de rechterrijstrook, trager verkeer. Camera: zwart gat aan de ingang,
   verblinding aan de uitgang (automatische belichting, zie sensors/cam/model.js). */
import {S} from '../core/state.js';
import {fmod} from '../core/util.js';
export const TUN={x0:120,x1:520,yR:-3.3,yL:6.8,h:5.8};
export default {
  label:'Tunnel',
  build({O,box,cyl,wall,car,truck,person}){let o;const T=TUN;
    const W={ground:'tunnel',lanes:[0,3.5],x0:-80,x1:760,roads:[[-2.2,5.7]],start:0,end:700,dust:{dx:10,dy:0,r:4},
       hud:[['Pechauto in de tunnel','pechauto'],['Persoon bij pechauto','persoon']]};
    // verkeer
    o=O('Auto voor ons',0.7,'#f1f4f6',{key:true,v:21});car(o,60,3.5,0);
    o=O('Vrachtwagen',0.45,'#d9dde0',{key:true,v:18});truck(o,150,0);
    o=O('Auto achter ons',0.5,'#b3262b',{key:true,v:23});car(o,-40,3.5,0);
    // tunnel
    o=O('Tunnelwand',0.35,'#c9c4b6',{key:true});wall(o,T.x0,T.yR,T.x1,T.yR,0,T.h,0.4);wall(o,T.x0,T.yL,T.x1,T.yL,0,T.h,0.4);
    o=O('Tunnelplafond',0.35,'#8f9289',{key:true});box(o,(T.x0+T.x1)/2,(T.yR+T.yL)/2,T.x1-T.x0,T.yL-T.yR+0.8,T.h,T.h+0.6);
    o=O('Tunnelverlichting',0.6,'#fff2c4');for(let x=T.x0+5;x<T.x1;x+=10)for(const y of [-2.6,6.1])box(o,x,y,1.2,0.25,T.h-0.15,T.h);
    o=O('Pechhaven (nis)',0.35,'#c9c4b6');wall(o,300,T.yR,300,T.yR-2.5,0,T.h,0.3);wall(o,340,T.yR,340,T.yR-2.5,0,T.h,0.3);
    o=O('Pechauto in de tunnel',0.6,'#c7a12b',{key:true});car(o,390,-0.2,0.04);
    o=O('Persoon bij pechauto',0.35,'#ff7a1a',{key:true});person(o,385,-1.6);
    o=O('Voetganger',0.35,'#e2557a',{key:true});person(o,S.ped.x,S.ped.y);
    // berg: ingang en uitgang, massief boven en naast de tunnel
    o=O('Berg',0.3,'#7d8c6a');box(o,(T.x0+T.x1)/2,(T.yR+T.yL)/2,T.x1-T.x0,T.yL-T.yR+0.8,T.h+0.6,28);
    box(o,(T.x0+T.x1)/2,T.yR-15.2,T.x1-T.x0+20,30,0,28);box(o,(T.x0+T.x1)/2,T.yL+15.2,T.x1-T.x0+20,30,0,28);
    o=O('Vangrail (0,55–0,8 m)',0.6,'#c3c9ce',{key:true});for(const [a,b] of [[-80,T.x0],[T.x1,760]]){wall(o,a,-2.6,b,-2.6,0.55,0.8,0.08);wall(o,a,6.1,b,6.1,0.55,0.8,0.08);}
    o=O('Verkeersbord (retroreflecterend)',3,'#2a8fd6',{key:true});box(o,95,-3.2,0.05,1.2,2.2,3.2);
    return W;
  },
  isMark(x,y){if(Math.abs(y-1.75)<0.07&&fmod(x,12)<3)return true;return Math.abs(y+1.9)<0.08||Math.abs(y-5.4)<0.08;},
  marks(dashes,solids,W){for(let x=W.x0;x<W.x1;x+=12)dashes.push([x+1.5,1.75,3,0.14]);solids.push([-1.9,0.16],[5.4,0.16]);}
};
