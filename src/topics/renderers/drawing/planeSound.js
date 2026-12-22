// A finite, quiet engine spool-up. Local Web Audio only, unlocked by the
// completion gesture; cancellation and mute disconnect every voice.
export function createPlaneEngineSound({ helicopter = false, contextFactory, visibilityTarget = document } = {}) {
  let context = null, master = null, nodes = [], voices = [], enabled = true, disposed = false;
  function stop() {
    try {
      if (master && context?.state !== 'closed') {
        master.gain.cancelScheduledValues(context.currentTime);
        master.gain.setValueAtTime(0, context.currentTime);
      }
      for (const voice of voices) { try { voice.stop(); } catch { /* Already ended. */ } }
      for (const node of nodes) { try { node.disconnect(); } catch { /* Already disconnected. */ } }
    } catch { /* Audio availability must not affect the drawing. */ }
    master = null; nodes = []; voices = [];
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
      if (helicopter) {
        const rate = context.sampleRate;
        const buffer = context.createBuffer(1, Math.ceil(rate * 5.9), rate);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) {
          const t = i / rate;
          const phase = 2 * Math.PI * (4*t + 9*(t < 2 ? t*t/4 : t-1));
          const gain = .065 * Math.min(1, t/2, (5.9-t)/1.6);
          samples[i] = gain * (.58 + .42*Math.cos(phase)) *
            (Math.sin(7*phase) + .42*Math.sin(14*phase) + .18*Math.sin(31*phase));
        }
        const source = context.createBufferSource();
        voices.push(source);
        nodes.push(source);
        source.buffer = buffer;
        source.connect(context.destination);
        source.start();
        return true;
      }
      const now = context.currentTime, end = now+5.9;
      master = context.createGain(); nodes.push(master); master.gain.value = 0;
      master.gain.setValueAtTime(0, now);
      master.gain.linearRampToValueAtTime(.035, now+.55);
      master.gain.linearRampToValueAtTime(.095, now+1.8);
      master.gain.linearRampToValueAtTime(.075, now+3.6);
      master.gain.linearRampToValueAtTime(0, now+5.8);
      master.connect(context.destination);
      const filter = context.createBiquadFilter(); nodes.push(filter); filter.type = 'lowpass'; filter.Q.value = .55;
      filter.frequency.setValueAtTime(450, now); filter.frequency.linearRampToValueAtTime(1500, now+1.8); filter.frequency.linearRampToValueAtTime(1800, end); filter.connect(master);
      const buffer = context.createBuffer(1, Math.ceil(context.sampleRate*2), context.sampleRate), data = buffer.getChannelData(0);
      let seed = 92417;
      for (let i=0; i<data.length; i++) { seed = (seed*1664525+1013904223)>>>0; data[i] = (seed/4294967296*2-1)*.7; }
      const noise = context.createBufferSource(); noise.buffer = buffer; noise.loop = true; noise.connect(filter); nodes.push(noise); voices.push(noise);
      noise.start(now); noise.stop(end);
      for (const [frequency, level] of [[82,.2],[164,.09]]) {
        const tone = context.createOscillator(), gain = context.createGain(); tone.type = 'sine'; nodes.push(tone,gain); voices.push(tone);
        tone.frequency.setValueAtTime(frequency, now); tone.frequency.linearRampToValueAtTime(frequency*1.6, now+1.8);
        gain.gain.value = level; tone.connect(gain); gain.connect(master); tone.start(now); tone.stop(end);
      }
      return true;
    } catch { stop(); return false; }
  }
  return { play, stop, setEnabled(value) { enabled = Boolean(value); if (!enabled) stop(); },
    dispose() { stop(); disposed = true; try { context?.close()?.catch(() => {}); } catch { /* Already closed. */ } } };
}
