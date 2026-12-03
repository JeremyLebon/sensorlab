/* worlds/hill.js — heuvel: vlak, 8 % bergop, afgeronde top, 8 % bergaf, vlak.
   Hoogteprofiel W.profile = [[x, hoogte], …] (lineair tussen de punten, over de hele breedte).
   Net achter de top staat een stilstaande auto op de eigen rijstrook: vanuit het dal is hij niet te zien.
   Leerpunten: het begin van de helling lijkt voor een lidar een obstakel, over de top kijkt geen enkele sensor,
   de IMU meet de helling (zwaartekracht), de camera ziet de horizon kantelen. */
import {S} from '../core/state.js';
import {fmod} from '../core/util.js';
export const PROFILE=[[-80,0],[60,0],[70,0.25],[80,0.8],[150,6.4],[160,7.0],[170,7.25],[180,7.0],[190,6.4],[260,0.8],[270,0.25],[280,0],[520,0]];
export default {
  label:'Heuvel (8 %)',
  build({O,box,cyl,wall,car,person}){let o;
    const W={ground:'hill',profile:PROFILE,lanes:[0,3.5],x0:-80,x1:520,roads:[[-2.0,5.5]],start:0,end:460,dust:{dx:10,dy:0,r:4},
       hud:[['Stilstaande auto achter de top','auto achter de top'],['Voetganger','voetganger']]};
    o=O('Stilstaande auto achter de top',0.7,'#c43d2a',{key:true});car(o,205,0,0);
    o=O('Voetganger',0.35,'#e2557a',{key:true});person(o,S.ped.x,S.ped.y);
    o=O('Hond (0,5 m)',0.3,'#c98a4b',{key:true});box(o,S.dog.x,S.dog.y,0.75,0.28,0,0.5,0.4,'dog');o.hx=S.dog.x;o.hy=S.dog.y;
    // vangrail in stukken van 5 m (volgt de helling), paaltjes, bomen
    o=O('Vangrail (0,55–0,8 m)',0.6,'#c3c9ce',{key:true});for(let x=-80;x<520;x+=5){wall(o,x,-2.6,x+5,-2.6,0.55,0.8,0.08);wall(o,x,6.1,x+5,6.1,0.55,0.8,0.08);}
    o=O('Hectometerpaaltjes (retro)',2.0,'#f2f4f5',{key:true});for(let x=0;x<520;x+=50)box(o,x,-3.0,0.12,0.12,0,1.0);
    o=O('Bomen (stam)',0.3,'#6b4b2e');const tr=[];for(let x=-60;x<500;x+=22)tr.push([x,-8],[x+11,11.5]);for(const [x,y] of tr)cyl(o,x,y,0.18,0,3.5);
    o=O('Bomen (kruin)',0.15,'#4f9a52');for(const [x,y] of tr)cyl(o,x,y,1.8,3.5,7.5);
    o=O('Verkeersbord (retroreflecterend)',3,'#2a8fd6',{key:true});box(o,40,-3.2,0.05,0.8,1.8,2.6);
    return W;
  },
  isMark(x,y){if(Math.abs(y-1.75)<0.07&&fmod(x,12)<3)return true;return Math.abs(y+1.9)<0.08||Math.abs(y-5.4)<0.08;},
  marks(dashes,solids,W){for(let x=W.x0;x<W.x1;x+=12)dashes.push([x+1.5,1.75,3,0.14]);solids.push([-1.9,0.16],[5.4,0.16]);}
};
