import { describe, expect, it } from "vitest";
import { DICTATION_CHANNELS, dictationChannel, normalizeDictationParams, withDictationChannel } from "./dictationCommandChannel";

describe("graphic dictation command channel", () => {
  it("never gives voice and caption together", () => {
    for (const kind of ["directions", "coordinates"]) {
      for (const channel of DICTATION_CHANNELS[kind]) {
        const params = withDictationChannel({ dictationCommand: kind }, channel);
        expect(params.showCommandText && params.playCommandVoice).toBe(false);
        expect(dictationChannel(params)).toBe(channel);
      }
    }
  });

  it("reads the old «everything on» default as caption and arrow, voice off", () => {
    expect(dictationChannel({})).toBe("text_arrow");
    expect(normalizeDictationParams({ showCommandText: true, showArrow: true, playCommandVoice: true }))
      .toMatchObject({ showCommandText: true, showArrow: true, playCommandVoice: false });
  });

  it("maps old combinations to the nearest channel", () => {
    expect(dictationChannel({ showCommandText: false, showArrow: true, playCommandVoice: true })).toBe("voice_arrow");
    expect(dictationChannel({ showCommandText: false, showArrow: false, playCommandVoice: true })).toBe("voice");
    expect(dictationChannel({ showCommandText: true, showArrow: false, playCommandVoice: true })).toBe("text");
    expect(dictationChannel({ showCommandText: false, showArrow: true, playCommandVoice: false })).toBe("text_arrow");
    expect(dictationChannel({ dictationCommand: "coordinates", showCommandText: true, playCommandVoice: true })).toBe("text");
    expect(dictationChannel({ dictationCommand: "coordinates", showCommandText: false, playCommandVoice: true })).toBe("voice");
  });
});
