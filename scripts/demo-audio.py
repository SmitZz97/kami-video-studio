"""Rebuild the original demo score and assemble offline eSpeak NG voice takes."""
import json
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'public' / 'assets'
RATE = 48000
SECONDS = 15

def write(path, data):
    if data.ndim == 1:
        data = data[:, None]
    with wave.open(str(path), 'wb') as out:
        out.setparams((data.shape[1], 2, RATE, 0, 'NONE', 'not compressed'))
        out.writeframes(np.int16(np.clip(data, -1, 1)*32767).tobytes())

def score():
    t = np.arange(SECONDS*RATE)/RATE
    stereo = np.zeros((len(t),2))
    chords = [(130.81,196,261.63,311.13),(103.83,155.56,207.65,261.63),
              (116.54,174.61,233.08,293.66),(98,146.83,196,261.63),
              (130.81,196,261.63,311.13)]
    for j, chord in enumerate(chords):
        x = t - (j*3 - .4)
        u = np.maximum(0,x)
        env = np.clip(x/.85,0,1)**2 * np.clip((4.25-x)/1.25,0,1)**2
        for k, freq in enumerate(chord):
            for channel, detune in enumerate([-.18,.19]):
                phase = 2*np.pi*(freq+detune)*u + .12*np.sin(2*np.pi*.42*u+k)
                stereo[:,channel] += (.048/(1+k*.32))*env*(np.sin(phase)+.17*np.sin(phase*2))
        for k, offset in enumerate([.42,1.45,2.3]):
            s = t - j*3 - offset
            u = np.maximum(s,0)
            env = np.clip(s/.055,0,1)*np.exp(-u*2.6)
            f = chord[(k+1)%4]*2
            note = .05*env*(np.sin(2*np.pi*f*u)+.24*np.sin(2*np.pi*f*2.01*u))
            stereo[:,0] += note*(.9 if k%2 else .58)
            stereo[:,1] += note*(.58 if k%2 else .9)
    stereo *= (1+.29*np.exp(-((t-10.7)/1.15)**2))[:,None]
    stereo *= (np.clip(t/.69,0,1)*np.clip((15-t)/1.05,0,1))[:,None]
    write(ASSETS/'demo-music.wav',stereo)

def voice():
    project = json.loads((ROOT/'projects'/'demo.json').read_text(encoding='utf-8'))
    takes = ['Свежесть за гранью воображения','Луи́ Вюитто́н Имажинасьо́н',
             'Бергамо́т, чёрный чай и амбро́кс','Элегантность без границ',
             'Доступен к заказу в Ка́ми Парфю́м']
    master = np.zeros(SECONDS*RATE)
    with tempfile.TemporaryDirectory() as temp:
        for i,(line,scene) in enumerate(zip(takes,project['scenes'])):
            raw = str(Path(temp)/'take.wav')
            subprocess.run(['espeak-ng','-v','ru+m3','-s','149','-p','36','-w',raw,line],check=True)
            def ff(filter_):
                return np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',raw,'-af',filter_,
                    '-ar',str(RATE),'-ac','1','-f','f32le','-']),dtype='<f4')
            polish = 'highpass=f=75,lowpass=f=5700,equalizer=f=170:t=q:w=1:g=2'
            samples = ff(polish)
            audible = np.flatnonzero(np.abs(samples)>.0015)
            effective = audible[-1]-audible[0]+1
            first,last = scene['cue']
            allotted = (last-first)*RATE//30
            if effective > allotted - RATE*.035:
                speed = effective/(allotted-RATE*.065)
                samples = ff(f'atempo={speed:.7f},'+polish)
                audible = np.flatnonzero(np.abs(samples)>.0015)
            samples = samples[max(0,audible[0]-200):audible[-1]+650][:allotted].copy()
            fade = min(480,len(samples)//2)
            samples[:fade] *= np.linspace(0,1,fade)
            samples[-fade:] *= np.linspace(1,0,fade)
            start = (i*90+first)*RATE//30
            master[start:start+len(samples)] = .68*samples/max(abs(samples))
            print(f'{i+1}: {start/RATE:.3f}–{(start+len(samples))/RATE:.3f} s')
    write(ASSETS/'demo-voice.wav',master)

if __name__=='__main__':
    score()
    voice()
