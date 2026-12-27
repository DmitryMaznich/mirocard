"""Offline narration for the initial 16 micro stories. Requires piper-tts 1.3 and ffmpeg."""
import json
import subprocess
import tempfile
import wave
from pathlib import Path
from piper import PiperVoice, SynthesisConfig

BASE = "https://huggingface.co/rhasspy/piper-voices/resolve/main/ru/ru_RU/irina/medium/"
MODEL = "ru_RU-irina-medium.onnx"
STORIES = Path("content/reading_short_stories/micro/stories.json")
OUTPUT = Path("public/audio/micro-stories")

def run(*args):
    return subprocess.run(args, check=True, stdout=subprocess.PIPE).stdout

def render(voice, text, source, out):
    with wave.open(str(source), "wb") as stream:
        voice.synthesize_wav(text, stream, syn_config=SynthesisConfig(length_scale=1.13))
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
                render(voice, line.replace("-", ""), root / "line.wav", directory / f"{i}.mp3")
                count += 1
        if count != 76:
            raise ValueError(count)

if __name__ == "__main__":
    main()
