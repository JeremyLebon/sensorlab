/* worlds/parking.js — parkeerterrein voor korte afstand (ultrasoon, hoekradar):
   paaltje, schuine muur, glazen etalage, wielstop, geparkeerde auto's, muur en paal achter de wagen.
   De wagen rijdt stapvoets vooruit naar de etalage en begint daarna opnieuw. */
import {S} from '../core/state.js';
import {fmod} from '../core/util.js';
export default {
  label:'Parkeerterrein',
  build({O,box,cyl,wall,car,person}){let o;
    const W={ground:'parking',lanes:[0],x0:-30,x1:60,roads:[[-6.5,6.5]],start:0,end:14.8,dust:{dx:6,dy:0,r:3},
       hud:[['Kind (1,1 m)','kind'],['Hond (0,5 m)','hond']]};
    o=O('Kind (1,1 m)',0.35,'#e2557a',{key:true});cyl(o,S.ped.x,S.ped.y,0.16,0,1.1,'person');o.hx=S.ped.x;o.hy=S.ped.y;
    o=O('Hond (0,5 m)',0.3,'#c98a4b',{key:true});box(o,S.dog.x,S.dog.y,0.75,0.28,0,0.5,0.4,'dog');o.hx=S.dog.x;o.hy=S.dog.y;
    o=O('Paaltje (Ø 10 cm, 0,9 m)',0.5,'#e8b21c',{key:true});cyl(o,3.2,-0.9,0.05,0,0.9);
    o=O('Schuine muur (45°)',0.4,'#b8aea2',{key:true});wall(o,7.4,2.4,10.2,-0.4,0,1.4,0.2);
    o=O('Glazen etalage',0.08,'#8fc4ff',{glass:true,key:true});wall(o,16,-2.2,16,2.2,0,2.6,0.04);
    o=O('Winkel (gevel)',0.4,'#9aa3ab');wall(o,16,-6,16,-2.2,0,3.5,0.3);wall(o,16,2.2,16,6,0,3.5,0.3);box(o,19,0,6,12,2.6,3.5);
    o=O('Persoon achter glas',0.35,'#e2557a',{key:true});person(o,17.2,0.4);
    o=O('Wielstop (12 cm)',0.25,'#d9d9d9',{key:true});box(o,15.3,0.2,0.2,1.6,0,0.12);
    o=O('Lage muur (40 cm)',0.4,'#a7a092',{key:true});box(o,11.5,-1.8,0.3,2.0,0,0.4);
    o=O('Geparkeerde auto links',0.6,'#c9ccd1',{key:true});car(o,6.5,3.6,0);
    o=O('Geparkeerde auto rechts',0.6,'#2b5aa8',{key:true});car(o,1.0,-3.6,0);
    o=O('Bestelwagen rechts',0.5,'#e6e9ec',{key:true});box(o,9.6,-3.8,5.4,2.0,0.3,2.5);
    o=O('Haag',0.15,'#4f9a52',{key:true});box(o,-1.5,4.2,6,0.9,0,1.2);
    o=O('Muur achter de wagen',0.5,'#a7b0b8',{key:true});wall(o,-6.4,-3,-6.4,3,0,2.0,0.3);
    o=O('Paal achter (Ø 20 cm)',0.5,'#7d8792',{key:true});cyl(o,-5.6,1.0,0.1,0,1.8);
    o=O('Stoeprand (15 cm)',0.25,'#9aa3ab',{key:true});wall(o,-30,-6.6,60,-6.6,0,0.15,0.25);wall(o,-30,6.6,60,6.6,0,0.15,0.25);
    return W;
  },
  // parkeervakken: witte lijnen dwars op de rijrichting, aan beide kanten van de rijweg
  isMark(x,y){const a=Math.abs(y);return a>2.6&&a<6.0&&fmod(x+1.25,2.6)<0.12;},
  marks(dashes,solids,W){for(let x=W.x0;x<W.x1;x+=2.6)for(const y of [4.3,-4.3])dashes.push([x-1.25+0.06,y,0.12,3.4]);}
};
