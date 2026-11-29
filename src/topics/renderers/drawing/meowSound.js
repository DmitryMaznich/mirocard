// A single voiced «miau»: a rising pitch and moving vowel resonances.
// Constructed on the completion gesture, independent of pencil rustling.
export function createCatMeow({ contextFactory, visibilityTarget = document } = {}) {
  let context, nodes = [], voice, gain, enabled = true, disposed = false;
  function stop() {
    try { if (gain && context?.state !== 'closed') { gain.gain.cancelScheduledValues(context.currentTime); gain.gain.setValueAtTime(0, context.currentTime); } voice?.stop(); } catch { /* Already ended. */ }
    for (const node of nodes) { try { node.disconnect(); } catch { /* Already disconnected. */ } }
    nodes = []; voice = gain = null;
  }
  function play() {
    stop();
    if (!enabled || disposed || visibilityTarget.hidden) return false;
    try {
      if (!context || context.state === 'closed') {
        const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
        if (!contextFactory && !Ctx) return false;
        context = contextFactory ? contextFactory() : new Ctx();
      }
      if (context.state === 'suspended') context.resume()?.catch(() => {});
      const start = context.currentTime+.25;
      voice = context.createOscillator(); voice.type = 'sawtooth';
      for (const [t, hz] of [[0, 510], [.10, 760], [.32, 690], [.60, 420], [.83, 310]]) {
        if (!t) voice.frequency.setValueAtTime(hz, start); else voice.frequency.linearRampToValueAtTime(hz, start+t);
      }
      gain = context.createGain(); gain.gain.setValueAtTime(0, context.currentTime);
      for (const [t, value] of [[0, 0], [.08, .11], [.28, .16], [.55, .12], [.83, 0]]) gain.gain.linearRampToValueAtTime(value, start+t);
      gain.connect(context.destination); nodes = [voice, gain];
      for (const [from, open, to, weight] of [[720, 1150, 520, .65], [1950, 2550, 1050, .24], [3100, 3400, 2200, .08]]) {
        const filter = context.createBiquadFilter(); filter.type = 'bandpass'; filter.Q.value = 2.5;
        filter.frequency.setValueAtTime(from, start); filter.frequency.linearRampToValueAtTime(open, start+.20); filter.frequency.linearRampToValueAtTime(to, start+.80);
        const mix = context.createGain(); mix.gain.value = weight;
        voice.connect(filter); filter.connect(mix); mix.connect(gain); nodes.push(filter, mix);
      }
      voice.start(start); voice.stop(start+.88); return true;
    } catch { stop(); return false; }
  }
  return { play, stop, setEnabled(value) { enabled = Boolean(value); if (!enabled) stop(); },
    dispose() { stop(); disposed = true; try { context?.close()?.catch(() => {}); } catch { /* Already closed. */ } } };
}
