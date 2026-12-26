export function pencilAudio(generate) {
  let context,
    source,
    buffer,
    enabled = true;
  function stop() {
    source?.stop();
    source?.disconnect();
    source = null;
  }
  return {
    setEnabled(value) {
      enabled = value;
      if (!enabled) stop();
    },
    play() {
      if (!enabled || !globalThis.AudioContext) return;
      try {
        context ??= new AudioContext();
        context.resume().catch(() => {});
        if (!buffer) {
          const samples = generate();
          buffer = context.createBuffer(1, samples.length, 44100);
          buffer.copyToChannel(samples, 0);
        }
        source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        source.start();
      } catch {
        stop();
      }
    },
    stop,
    dispose() {
      stop();
      context?.close().catch(() => {});
      context = null;
      buffer = null;
    },
  };
}
