# Cuts the owner's recording (2026-12-27, «Буква А. А. Буква Бэ. Б. …») into own/<L>.mp3:
#   python3 own/cut.py <recording.wav> [1|2]   (2 — the second recording, 2026-12-27: Р Ц Ы Й and Х again)
# Times are the speech chunks after each «Буква …» label (ElevenLabs scribe word timestamps +
# ffmpeg silencedetect n=-38dB d=0.35). Not recorded: Й Р Ц Ы. х2 — an unlabeled extra Х.
# Seek on the input (-ss before -i): the fade-out time counts from the clip's own start.
import os, re, subprocess, sys
O = os.path.dirname(os.path.abspath(__file__)); SRC = sys.argv[1]; tmp = O + "/_t.wav"
M1 = {'а':(3.37,3.81),'б':(7.16,7.54),'в':(10.87,11.33),'г':(14.79,15.36),'д':(18.99,19.48),'е':(22.76,23.34),'з':(26.84,27.76),'ё':(30.75,31.36),'и':(34.60,35.16),'к':(38.91,39.17),'л':(42.49,42.92),'м':(45.81,46.27),'н':(50.98,51.53),'о':(55.25,55.78),'т':(59.78,60.03),'с':(64.57,65.29),'п':(71.76,72.00),'у':(75.42,75.93),'х':(78.63,79.14),'х2':(80.30,80.76),'ж':(85.64,86.04),'ф':(92.14,92.66),'ч':(98.37,98.84),'ш':(103.11,103.82),'щ':(106.58,107.36),'э':(112.82,113.35),'ю':(117.21,117.83),'я':(120.63,121.30)}
# Second recording: Х said many times — the last take is х, the one before it х2 (owner: «вырежи последние»).
M2 = {'р':(2.62,3.19),'ц':(6.28,6.70),'ы':(9.44,9.98),'й':(12.39,12.88),'х':(25.54,26.16),'х2':(24.28,24.87)}
M = M2 if sys.argv[2:] == ['2'] else M1
for L, (a, b) in M.items():
    a -= 0.07; b += 0.12; d = b - a
    subprocess.run(['ffmpeg','-loglevel','error','-y','-ss',f'{a:.3f}','-t',f'{d:.3f}','-i',SRC,'-af',f'highpass=f=70,afade=t=in:d=0.01,afade=t=out:st={d-0.04:.3f}:d=0.04',tmp], check=True)
    v = subprocess.run(['ffmpeg','-i',tmp,'-af','volumedetect','-f','null','-'], capture_output=True, text=True).stderr
    mx = float(re.search(r'max_volume: ([-\d.]+)', v).group(1)); mean = float(re.search(r'mean_volume: ([-\d.]+)', v).group(1))
    g = min(-20 - mean, -1.5 - mx)  # same loudness for all, peaks under -1.5 dB
    subprocess.run(['ffmpeg','-loglevel','error','-y','-i',tmp,'-af',f'volume={g:.1f}dB','-ar','44100','-b:a','160k',f'{O}/{L}.mp3'], check=True)
os.remove(tmp)
