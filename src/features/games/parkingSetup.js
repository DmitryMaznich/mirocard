import {PARKING_LEVELS} from './parkingEngine';

// The adult's choice of the last game (level, partner), kept on this device for each student.
const saveKey=studentId=>`games:parking:${studentId}`;
export function loadParkingSetup(studentId,storage) {
  const setup={level:'first',playMode:'solo',adultName:''};
  try {
    const saved=JSON.parse((storage??globalThis.localStorage).getItem(saveKey(studentId)));
    if(Object.hasOwn(PARKING_LEVELS,saved?.level))setup.level=saved.level;
    if(saved?.playMode==='together')setup.playMode='together';
    if(typeof saved?.adultName==='string')setup.adultName=saved.adultName.slice(0,24);
  } catch { /* storage is off or the record is damaged: start from the first level */ }
  return setup;
}
export function saveParkingSetup(studentId,setup,storage) {
  try{(storage??globalThis.localStorage).setItem(saveKey(studentId),JSON.stringify(setup));}catch{ /* play on without saving */ }
}
