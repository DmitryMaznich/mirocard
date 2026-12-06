import { expect, it, vi } from 'vitest';
import { createCatMeow } from './meowSound.js';
function fixture() {
 const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn() });
 const voices = [], filters = [];
 const context = { state: 'running', currentTime: 1, destination: {}, close: vi.fn(),
  createGain: () => ({ gain: param(), connect: vi.fn(), disconnect: vi.fn() }),
  createBiquadFilter() { const n = { frequency: param(), Q: param(), connect: vi.fn(), disconnect: vi.fn() }; filters.push(n); return n; },
  createOscillator() { const n = { frequency: param(), connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() }; voices.push(n); return n; } };
 const factory = vi.fn(() => context), visibility = { hidden: false };
 return { sound: createCatMeow({ contextFactory: factory, visibilityTarget: visibility }), factory, context, voices, filters, visibility };
}
it('schedules one finite meow with a pitch glide and changing vowel resonances', () => {
 const { sound, factory, voices, filters } = fixture();
 expect(factory).not.toHaveBeenCalled(); expect(sound.play()).toBe(true);
 expect(voices).toHaveLength(1); expect(voices[0].start).toHaveBeenCalledWith(1.25); expect(voices[0].stop).toHaveBeenCalledWith(2.13);
 expect(voices[0].frequency.linearRampToValueAtTime.mock.calls.map(([hz]) => hz)).toEqual([760, 690, 420, 310]);
 expect(filters).toHaveLength(3); expect(filters.every(f => f.frequency.linearRampToValueAtTime.mock.calls.length === 2)).toBe(true);
 sound.dispose();
});
it('honours mute and visibility, cancels old sound on replay and never plays after disposal', () => {
 const { sound, factory, voices, visibility, context } = fixture();
 sound.setEnabled(false); expect(sound.play()).toBe(false); expect(factory).not.toHaveBeenCalled();
 sound.setEnabled(true); visibility.hidden = true; expect(sound.play()).toBe(false);
 visibility.hidden = false; sound.play(); sound.play(); expect(voices[0].disconnect).toHaveBeenCalled();
 sound.setEnabled(false); expect(voices[1].disconnect).toHaveBeenCalled();
 sound.dispose(); expect(context.close).toHaveBeenCalled(); sound.setEnabled(true); expect(sound.play()).toBe(false);
});
