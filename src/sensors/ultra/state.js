/* sensors/ultra/state.js — toestand van de ultrasone parkeersensoren (UI-sleutels "ultra.<key>") */
export const U={preset:'pdc',set:'both',rmax:2.5,hfov:70,vfov:40,freq:15,mountH:0.5,
  temp:20,tempComp:true,dirt:0,noise:0.01,trilat:true,show3d:true};
export const UBASE=JSON.parse(JSON.stringify(U));
