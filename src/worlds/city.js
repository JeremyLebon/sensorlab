/* worlds/city.js — stad: straat met parkeerstrook, voetpaden en hoge gevels (GNSS-canyon), zebrapad met een
   overstekende voetganger, een kind dat tussen geparkeerde auto's de straat op loopt, een fietser, tegenliggers,
   een kruispunt met kruisend verkeer, bomen, bushokje.
   Dwarsprofiel (y): gevel −6,8 · voetpad · stoeprand −4,3 · parkeerstrook (auto's op −3,1) · rijstrook (0) ·
   tegenrichting (3,5) · stoeprand 5,5 · voetpad · gevel 9,0. Kruisende weg op x = 150–158. */
import {S} from '../core/state.js';
import {fmod} from '../core/util.js';
const XC0=150,XC1=158;   // kruispunt
export default {
  label:'Stad',
  build({O,box,cyl,wall,car,person}){let o;
    const W={ground:'city',lanes:[0,3.5],x0:-60,x1:340,roads:[[-4.3,5.5]],rects:[[XC0,XC1,-60,60]],start:0,end:300,dust:{dx:10,dy:0,r:4},
       hud:[['Overstekende voetganger','voetganger'],['Fietser','fietser']]};
    // bewegende weggebruikers
    o=O('Overstekende voetganger',0.35,'#e2557a',{key:true,walk:{d:10.5,v:1.4,pause:3,t0:0}});person(o,71.6,-4.6);
    o=O('Kind tussen geparkeerde auto\'s',0.35,'#ff7ab0',{key:true,walk:{d:4.2,v:1.1,pause:6,t0:2}});cyl(o,112.5,-3.4,0.16,0,1.1,'person');o.hx=112.5;o.hy=-3.4;
    o=O('Fietser',0.35,'#2fb3a0',{key:true,v:5});box(o,40,-0.9,1.7,0.5,0,1.7,0);o.hx=40;o.hy=-0.9;
    for(const [x,c,v] of [[90,'#c9ccd1',-9],[210,'#9c2b2b',-10],[300,'#2b5aa8',-8]]){o=O('Tegenligger',0.6,c,{key:true,v});car(o,x,3.5,Math.PI,c);}
    o=O('Kruisend verkeer',0.6,'#e6c229',{key:true,walk:{d:80,v:9,pause:5,t0:4}});car(o,154,-40,Math.PI/2,'#e6c229');
    // vaste objecten
    o=O('Voetganger',0.35,'#e2557a',{key:true});person(o,S.ped.x,S.ped.y);
    o=O('Hond (0,5 m)',0.3,'#c98a4b',{key:true});box(o,S.dog.x,S.dog.y,0.75,0.28,0,0.5,0.4,'dog');o.hx=S.dog.x;o.hy=S.dog.y;
    const parked=[[20,'#d9dde0'],[26,'#3a3f45'],[44,'#b23a3a'],[50,'#f1f4f6'],[95,'#5c6b7a'],[101,'#c7a12b'],[124,'#2f6db5'],[130,'#e6e9ec'],[176,'#16191c'],[182,'#7a8b5c'],[230,'#b8c3cc'],[236,'#c43d2a']];
    for(const [x,c] of parked){o=O('Geparkeerde auto',0.6,c,{key:true});car(o,x,-3.1,0,c);}
    o=O('Bestelwagen (geparkeerd)',0.5,'#e8eaec',{key:true});box(o,107.5,-3.15,5.4,2.0,0.3,2.6);
    o=O('Stoeprand (15 cm)',0.25,'#9aa3ab',{key:true});
    wall(o,-60,-4.3,XC0,-4.3,0,0.15,0.25);wall(o,XC1,-4.3,340,-4.3,0,0.15,0.25);wall(o,-60,5.5,XC0,5.5,0,0.15,0.25);wall(o,XC1,5.5,340,5.5,0,0.15,0.25);
    o=O('Bomen (stam)',0.3,'#6b4b2e',{key:true});const trees=[];for(let x=-30;x<=320;x+=16)if(x<XC0-4||x>XC1+4){trees.push([x,-5.6],[x+8,7.3]);}
    for(const [x,y] of trees)cyl(o,x,y,0.15,0,3.2);
    o=O('Bomen (kruin)',0.15,'#4f9a52',{glass:false});for(const [x,y] of trees)cyl(o,x,y,1.6,3.2,6.4);
    o=O('Verkeerslichten',0.5,'#2c3135',{key:true});for(const [x,y] of [[XC0-1,-4.8],[XC1+1,6.0],[XC0-1,6.0],[XC1+1,-4.8]])cyl(o,x,y,0.08,0,3.6);
    o=O('Verkeersbord (retroreflecterend)',3,'#2a8fd6',{key:true});box(o,64,-4.9,0.05,0.7,2.0,2.7);box(o,140,-4.9,0.05,0.7,2.0,2.7);
    o=O('Glaswand bushokje',0.08,'#8fc4ff',{glass:true,key:true});wall(o,196,6.6,202,6.6,0,2.4,0.04);
    o=O('Bushokje (dak)',0.4,'#7b8794');box(o,199,7.4,6.4,1.8,2.4,2.55);
    // gevels: rij gebouwen met verschillende hoogtes, onderbroken door het kruispunt en een paar doorgangen
    o=O('Gebouwen',0.4,'#a7b0b8');
    const row=(y0,dir,seed)=>{let x=-60,i=seed;while(x<340){const w=10+((i*37)%9),h=9+((i*53)%13);
      if(!(x+w>XC0-6&&x<XC1+6)&&i%7!==3)box(o,x+w/2,y0+dir*6,w-0.4,12,0,h);x+=w;i++;}};
    row(-6.8,-1,1);row(9.0,1,5);
    return W;
  },
  // onderbroken middenlijn op 1,75 m, doorlopende kantlijnen; zebrapad op x = 70; geen markering op het kruispunt
  isMark(x,y){if(x>XC0&&x<XC1)return false;
    if(Math.abs(y-1.75)<0.07&&fmod(x,6)<3)return true;if(Math.abs(y+1.9)<0.07||Math.abs(y-5.2)<0.07)return true;
    if(x>69&&x<73&&y>-4.2&&y<5.4&&fmod(y+4.2,1)<0.5)return true;return false;},
  marks(dashes,solids,W){for(let x=W.x0;x<W.x1;x+=6)if(x+3<XC0||x>XC1)dashes.push([x+1.5,1.75,3,0.14]);
    for(const y of [-1.9,5.2]){solids.push([y,0.14,W.x0,XC0],[y,0.14,XC1,W.x1]);}
    for(let y=-4.2;y<5.4;y+=1)dashes.push([71,y+0.25,4,0.5]);}
};
