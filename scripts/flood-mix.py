"""Mix continuous ambience, original score, effects and chapter dialogue at sample offsets."""
import json
from pathlib import Path
import soundfile as sf
import numpy as np
from scipy.signal import butter, sosfilt

episode = json.loads(Path('stories/longform/flood/episode.json').read_text())
sr = 24000
rng = np.random.default_rng(136)
subs = []
offset = 0

def stamp(frame):
    ms = round(frame * 1000 / 30)
    return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}'

def noise(n, limits):
    signal = sosfilt(butter(2, limits, btype='bandpass', fs=sr, output='sos'),rng.standard_normal(n))
    return signal / signal.std()

def mix(slug, frames, index, start):
    x, rate = sf.read('public/audio/'+slug+'.wav')
    assert rate == sr and len(x)*30 == frames*sr
    cues = json.loads(Path('public/audio/'+slug+'-cues.json').read_text())
    for b in cues['beatTimings']:
        subs.append(f"{len(subs)+1}\n{stamp(start+b['startFrame'])} --> {stamp(start+b['endFrame'])}\n{b['text']}\n")
    t = np.arange(len(x))/sr
    clock = t + start/30
    tension = np.interp(clock,[0,100,275,360,455,575,606,639,660],[.32,.12,.45,.6,.17,1,.18,.06,0])
    water = noise(len(x),[130,1500])*.006 + noise(len(x),[2900,7800])*.002
    sea = water*(1+.42*np.sin(clock*2.1)+.27*np.sin(clock*3.4))*(.5+tension)
    score = np.zeros_like(x)
    for k in range(0,frames//30,6):
        j = (start//30+k)//6
        root = ([50,46,53,48] if j<100 else [53,48,46,53])[j%4]
        begin = k*sr
        u=t[:6*sr]
        for step in range(6):
            a = u-step*.78
            note = root + [0,7,12,19,15 if j<100 else 16,7][step]
            w = 2*np.pi*440*2**((note-69)/12)
            env = np.clip(a*42,0,1)*np.exp(-np.maximum(a,0)*1.45)*np.clip((6-u)*2,0,1)
            score[begin:begin+len(u)] += env*(np.sin(w*a)+.18*np.sin(2.004*w*a))*.031
    pulse = clock%.75
    score += np.sin(2*np.pi*(53*pulse-8*np.exp(-pulse*15)))*np.exp(-pulse*14)*tension*.064
    for time in [[.08,51],[18,76],[16,38,45,45.36,45.72],[3,31,43,82],[36.7,39],[10,49,78],[43,54,81],[1,33,55]][index]:
        a = int(time*sr)
        u=t[:sr]
        fx = noise(sr,[200,3800])*0.07 if time!=45 and not (index==2 and time>45 and time<46) else np.sin(u*1100)*.12
        sea[a:a+sr] += fx*np.exp(-u*6)*np.minimum(u*100,1)
    fade = np.clip((660-clock)/2,0,1)*np.clip(clock*8,0,1)
    return np.tanh((x*.92+sea+score)*fade)

with sf.SoundFile('out/flood-mix.wav','w',sr,1,subtype='PCM_16') as out:
    for i,c in enumerate(episode['chapters']):
        out.write(mix(c['slug'],c['frames'],i,offset))
        offset+=c['frames']
Path('out/flood.en.srt').write_text('\n'.join(subs),encoding='utf8')
print(offset,len(subs))
