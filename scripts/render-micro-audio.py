"""Offline narration for the initial 16 micro stories. Requires piper-tts 1.3 and ffmpeg."""
import json
import sys
import subprocess
import tempfile
import wave
from pathlib import Path
from piper import PiperVoice, SynthesisConfig

BASE = "https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/irina/medium/"
MODEL = "ru_RU-irina-medium.onnx"
STORIES = Path("content/reading_short_stories/micro/stories.json")
OUTPUT = Path("public/audio/micro-stories")

# eSpeak stress overrides for ambiguous words. Avoid an empty trailing
# phoneme sequence after a quoted exclamation (audible noise with Irina).
CORRECTIONS = {
    ("micro_hands", 2): "[[rˈukʲɪ stˈɑɭʲɪ mˈokrymʲɪ.]]",
    ("micro_tower", 3): "[[kˈubʲikʲɪ rʌssˈypaɭʲisʲ pʌ pˈoɭu.]]",
    ("micro_pencil", 5): "[[pʲˈetʲʌ darʲisavˈɑɭ dˈom.]]",
    ("micro_watering", 2): "[[v ɭʲˈejkʲi nʲˈebyɭʌ vʌdˈy.]]",
    ("micro_cat", 1): "[[pʲˈetʲʌ uvʲˈidʲiɭ, ʃto u kʌtˈɑ v mʲˈiskʲi nʲˈet vʌdˈy.]]",
    ("micro_cookies", 5): "Бабушка сказала: Спасибо, Петя!",
    ("micro_napkin", 2): "[[pˈɑpa prʌɭʲˈiɭ vˈodu nə stˈoɭ.]]",
    ("micro_bag", 3): "Оля сказала: Мама, давай помогу!",
}

def run(*args):
    return subprocess.run(args, check=True, stdout=subprocess.PIPE).stdout

def render(voice, text, source, out):
    with wave.open(str(source), "wb") as stream:
        # A file is exactly one sentence. Piper 1.3 may also synthesize a
        # spurious empty trailing chunk after a closing quote or IPA block.
        first = next(voice.synthesize(text, syn_config=SynthesisConfig(length_scale=1.13)))
        stream.setframerate(first.sample_rate)
        stream.setnchannels(first.sample_channels)
        stream.setsampwidth(first.sample_width)
        stream.writeframes(first.audio_int16_bytes)
    run("ffmpeg", "-v", "error", "-y", "-i", str(source),
        "-af", "apad=pad_dur=0.18,loudnorm=I=-18:TP=-2:LRA=7",
        "-ar", "24000", "-ac", "1", "-b:a", "96k", str(out))
    samples = run("ffmpeg", "-v", "error", "-xerror", "-i", str(out), "-f", "s16le", "-")
    duration = len(samples) / 48000
    if not 0.65 < duration < 10 or max(samples[1::2]) < 8:
        raise ValueError(f"{out}: invalid audio ({duration}s)")
    print(out, round(duration, 2), text, flush=True)

def main():
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        for file in (MODEL, MODEL + ".json"):
            run("curl", "--fail", "--location", "--retry", "3", "--silent", "--show-error",
                BASE + file, "-o", str(root / file))
        voice = PiperVoice.load(root / MODEL)
        count = 0
        for story in json.loads(STORIES.read_text(encoding="utf-8")):
            directory = OUTPUT / story["id"]
            directory.mkdir(parents=True, exist_ok=True)
            for i, line in enumerate(story["lines"], 1):
                key = (story["id"], i)
                if "--corrections" in sys.argv and key not in CORRECTIONS:
                    continue
                render(voice, CORRECTIONS.get(key, line.replace("-", "")), root / "line.wav", directory / f"{i}.mp3")
                count += 1
        if count != (len(CORRECTIONS) if '--corrections' in sys.argv else 76):
            raise ValueError(count)

if __name__ == "__main__":
    main()
