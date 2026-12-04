/* sensors/cam/presets.js — voorbeelden */
export const PRESETS={
  ring:{rig:'ring',sel:'main'},                                   // 8 camera's rondom (Tesla-stijl); het venster toont er één
  front:{rig:'single',rangeK:1,mount:'screen',mountH:1.3,mountYaw:0,hfov:52},     // frontcamera achter de voorruit (rijstrookassistent, borden, ACC)
  wide:{rig:'single',rangeK:1,mount:'screen',mountH:1.3,mountYaw:0,hfov:100},     // groothoek (kruispunten, fietsers)
  rear:{rig:'single',rangeK:1,mount:'rear',mountH:1.0,mountYaw:0,hfov:120},       // achteruitrijcamera
  side:{rig:'single',rangeK:1,mount:'mirrorR',mountH:1.0,mountYaw:0,hfov:100}     // spiegelcamera (dodehoek, 360°-zicht)
};
export const SENSORKEYS=['mount','mountH','mountYaw','hfov'];
export const CAM_MOUNTS=['screen','roofF','front','rear','mirrorL','mirrorR'];
// klasse uit de objectnaam; aangenomen hoogte (m) waarmee een monocamera de afstand schat
export function classify(name){
  if(/^Paal|Slagboompaal/i.test(name))return null;
  if(/Kind|Voetganger|Persoon/i.test(name))return {c:'persoon',H:1.75};
  if(/Hond/i.test(name))return {c:'dier',H:0.6};
  if(/Motor/i.test(name))return {c:'motor',H:1.5};
  if(/auto|Bestelwagen|Vrachtwagen|Tractor|Graanwagen|Tegenligger/i.test(name))return {c:'voertuig',H:1.5};
  if(/bord/i.test(name))return {c:'verkeersbord',H:null};
  return null;
}
