// «Рисуем по клеткам» → «Графический диктант»: how a command reaches the child (owner, 2026-12-09).
// Voice is a goal of its own, never doubled by the caption: a child reads faster than the command
// is spoken, and the voice turns into noise. So the adult picks one channel:
//   text_arrow  — caption and arrow (no voice)
//   voice_arrow — the arrow shows the direction, the number of cells is heard
//   voice       — voice only
//   text        — caption only
// A coordinate dictation has no arrow: caption or voice.
// The deck's renderer still reads three switches (showCommandText, showArrow, playCommandVoice);
// a channel is stored as those three, so the deck ZIP needs no change.

export const DICTATION_CHANNELS = {
  directions: ["text_arrow", "voice_arrow", "voice", "text"],
  coordinates: ["text", "voice"],
};

const FLAGS = {
  text_arrow: { showCommandText: true, showArrow: true, playCommandVoice: false },
  voice_arrow: { showCommandText: false, showArrow: true, playCommandVoice: true },
  voice: { showCommandText: false, showArrow: false, playCommandVoice: true },
  text: { showCommandText: true, showArrow: false, playCommandVoice: false },
};

// Any saved combination, including the old «everything on» default, reads as one channel:
// a caption wins over the voice (the old default becomes «Подпись и стрелка»).
export function dictationChannel(params = {}) {
  const coordinates = params.dictationCommand === "coordinates";
  const text = params.showCommandText ?? true;
  const arrow = params.showArrow ?? true;
  const voice = params.playCommandVoice ?? true;
  if (coordinates) return voice && !text ? "voice" : "text";
  if (voice && !text) return arrow ? "voice_arrow" : "voice";
  if (text && !arrow) return "text";
  return "text_arrow";
}

export function withDictationChannel(params, channel) {
  return { ...params, ...(FLAGS[channel] ?? FLAGS.text_arrow) };
}

export function normalizeDictationParams(params) {
  return withDictationChannel(params, dictationChannel(params));
}
