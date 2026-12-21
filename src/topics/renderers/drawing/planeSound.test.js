import {describe,it,expect,vi} from 'vitest';
import {createPlaneEngineSound} from './planeSound.js';
function fixture(){
 const param=()=>({value:0,cancelScheduledValues:vi.fn(),setValueAtTime:vi.fn(),linearRampToValueAtTime:vi.fn()});
 const voices=[],nodes=[],gains=[];const base=()=>{const n={connect:vi.fn(),disconnect:vi.fn()};nodes.push(n);return n};
 const context={state:'running',currentTime:3,sampleRate:8000,destination:{},close:vi.fn(),createGain(){const n={...base(),gain:param()};gains.push(n);return n},createBiquadFilter(){return {...base(),frequency:param(),Q:param()}},createBuffer(c,n){return {getChannelData:()=>new Float32Array(n)}},createBufferSource(){const n={...base(),start:vi.fn(),stop:vi.fn()};voices.push(n);return n},createOscillator(){const n={...base(),frequency:param(),start:vi.fn(),stop:vi.fn()};voices.push(n);return n}};
 const factory=vi.fn(()=>context),visibility={hidden:false};const sound=createPlaneEngineSound({contextFactory:factory,visibilityTarget:visibility});return {sound,factory,visibility,context,voices,nodes,gains};
}
describe('quiet airplane engine sound',()=>{
 it('unlocks only on demand and schedules a finite fade before the aircraft returns',()=>{const f=fixture();expect(f.factory).not.toHaveBeenCalled();expect(f.sound.play()).toBe(true);expect(f.voices).toHaveLength(3);for(const v of f.voices){expect(v.start).toHaveBeenCalledWith(3);expect(v.stop).toHaveBeenCalledWith(8.9)}expect(f.gains[0].gain.linearRampToValueAtTime).toHaveBeenLastCalledWith(0,8.8);f.sound.dispose()});
 it('honours mute, hidden state and disposal and disconnects every old voice on replay',()=>{const f=fixture();f.sound.setEnabled(false);expect(f.sound.play()).toBe(false);f.sound.setEnabled(true);f.visibility.hidden=true;expect(f.sound.play()).toBe(false);expect(f.factory).not.toHaveBeenCalled();f.visibility.hidden=false;f.sound.play();f.sound.play();expect(f.voices.slice(0,3).every(v=>v.disconnect.mock.calls.length)).toBe(true);f.sound.setEnabled(false);expect(f.voices.every(v=>v.disconnect.mock.calls.length)).toBe(true);f.sound.dispose();expect(f.context.close).toHaveBeenCalled();f.sound.setEnabled(true);expect(f.sound.play()).toBe(false)});
 it('fails softly when audio is unavailable',()=>{const sound=createPlaneEngineSound({contextFactory:()=>{throw Error('audio unavailable')},visibilityTarget:{hidden:false}});expect(sound.play()).toBe(false);expect(()=>sound.dispose()).not.toThrow()});
});
