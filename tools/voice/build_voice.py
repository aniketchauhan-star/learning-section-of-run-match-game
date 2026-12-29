#!/usr/bin/env python3
"""
build_voice.py - makes the spoken lines of the game, one clip for every key.

  python tools/voice/build_voice.py                  every line, in the stand-in voice
  python tools/voice/build_voice.py --only KEY KEY   only these lines
  python tools/voice/build_voice.py --takes FOLDER   from recordings of your own (see below)

In    locales/locales.json       the words, under "en"
Out   assets/VO/en/<key>.webm    the clips (Opus)
      js/voice_data.js           for every key: its length, when each word starts (the lesson lights things up
                                 on the word) and how loud it is from moment to moment (the jaw of the stone
                                 face moves with it)

It runs on this computer and calls no voice service. (The project's rule: ElevenLabs is never used unless the
exact words of claude/CLAUDE.md have been typed for that very request.)

The stand-in voice is Kokoro-82M, an open model (Apache-2.0). It is pitched down a little and put in a small
stone room, so that it belongs to the stone face. Needs: pip install kokoro soundfile scipy, the spaCy model
en_core_web_sm, and ffmpeg with libopus.

Recordings of your own (a voice actor, for instance): put them in a folder as <key>.wav, .mp3, .m4a, .flac or
.ogg. If a file <key>.json beside one has the times of its words ({"words": [{"text": "Each", "start": 0.1}, ...]}),
they are used; without it they are worked out from the length of the words. Lines that are not in the folder keep
the clip they have. They are put in the same stone room, but not pitched (--pitch -1 does that too).

The lines of the way to the gate are the game's own recordings (GAME, below). They are only made again with
--game FOLDER, the folder with the game's clips (audio/voice of the game).
"""
import argparse
import concurrent.futures
import difflib
import json
import os
import re
import shutil
import subprocess
import tempfile

import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
WORDS = os.path.join(ROOT, 'locales', 'locales.json')
OUT = os.path.join(ROOT, 'assets', 'VO', 'en')
DATA = os.path.join(ROOT, 'js', 'voice_data.js')
FFMPEG = os.environ.get('FFMPEG') or shutil.which('ffmpeg') or 'ffmpeg'
SR = 44100
LOUDNESS = -18.0        # LUFS, as the narrator of the game
RATE = 30               # loudness values in a second (RATE in js/voice.js)
VOICE, SPEED, PITCH = 'am_michael', 1.03, -1.0

# The game's own recordings: clip in its audio/voice, when it stops speaking, when each word starts (if known).
GAME = {
    'meetHero': ('n_meet', 3.40, None), 'crystalDeep': ('n_crystal', 4.03, None), 'useArrows': ('n_arrows', 2.16, None),
    'capEntrance': ('n_entrance', 1.68, None), 'capInner': ('n_inner', 1.60, None), 'capVault': ('n_vault', 1.44, None), 'capSanctum': ('n_sanctum', 1.68, None),
    'teachJump': ('n_jump_across', 2.56, None), 'teachSlide': ('n_slide_under', 2.72, None),
    'gateLocked': ('d_locked', 1.91, [0.02, 0.27, 0.61, 0.94]), 'gateWait': ('n_wait', 2.38, None), 'gateResponding': ('d_responding', 2.60, None),
}
GATE = ['gateLook', 'gateUnlock', 'gateLearn', 'gateReady']      # the learning section's own lines at the gate
SILENT = ['s99Title']                                            # a heading, not a line


def spoken(en):
    """The keys that have a clip: the way to the gate, the lines at the gate, the slides (s...) and the answers (fb...)."""
    return list(GAME) + GATE + [k for k in en if re.match(r'^(s\d\d|fb)[A-Z0-9]', k) and k not in SILENT]


def shown(text):
    """The line without the marks for the time and the line break (| and ~), as words() in js/voice.js has it."""
    return re.sub(r'\s+', ' ', text.replace('|', '').replace('~', ' ')).strip()


# ------------------------------------------------------------------ how a line is said
NUMBER = {'0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine', '10': 'ten'}
LETTER = {'x': '\u02c8\u025bks', 'y': 'w\u02c8I', 'z': 'z\u02c8i', 'a': '\u02c8A', 'b': 'b\u02c8i', 'c': 's\u02c8i'}      # the names of the letters, in Kokoro's sound signs
SOUND = {'monomial': 'm\u02cc\u0251n\u02c8Omi\u0259l', 'rune': '\u0279\u02c8u\u02d0n', 'runes': '\u0279\u02c8u\u02d0nz'}      # words said more clearly than by itself
CARE = {                                                                                     # and words that got lost in a line
    's24Identify': (' and ', ' [and](/\u02c8\u00e6nd/) '),
    's44Match': (' and ', ' [and](/\u02c8\u00e6nd/) '),
    's92Other': (' or ', ' [or](/\u02c8\u0254\u0279/) '),
    's17What': ('no numerical coefficient is written', '[no](/n\u02c8O/) numerical coefficient is [written](/\u0279\u02c8\u026at\u1d4an/)'),
    's93Combine': ('like terms.', 'like terms!'),
    's15Var': ('And ', '[And](/\u02c8\u00e6nd/) '),
}
SIGN = {'+': 'plus', '\u2212': 'minus', '\u00b2': 'squared', '\u00b9': 'to the power one', '\u00d7': 'times', '=': 'equals'}


def said(part):
    """A word of the screen as it is spoken: 5x\u00b2 -> five, x, squared. Letters come back as (letter,)."""
    m = re.match(r'^([^\w{+\u2212]*)(.*?)([.,!?;:\u2026]*)$', part.replace('*', '').replace('\u2019', "'"))
    word, end = m.group(2), m.group(3).replace('\u2026', '...')
    if '{' in word or re.match(r'^(\d+|[+\u2212])$', word):
        out = []
        for t in re.findall(r'\d+|[a-z]|\S', re.sub(r'[{}]', '', word)):
            out += [NUMBER[t]] if t in NUMBER else SIGN[t].split() if t in SIGN else [(t,)]
    else:
        out = [word]
    return out, end


def script(key, line):
    """The words to say, each with the number of the word of the screen it belongs to, and the text for Kokoro."""
    parts = shown(line).split()
    words, text = [], []
    for i, part in enumerate(parts):
        out, end = said(part)
        for k, w in enumerate(out):
            letter = isinstance(w, tuple)
            w = w[0] if letter else w; sound = LETTER[w] if letter else SOUND.get(w.lower())
            words.append((w, i))
            text.append(('[%s](/%s/)' % (w, sound) if sound else w) + (end if k == len(out) - 1 else ''))
    text = ' '.join(text)
    if key in CARE:
        old, new = CARE[key]; assert old in text, text
        text = text.replace(old, new)
    return words, text, len(parts)


def plain(w):
    return re.sub(r'[^a-z0-9]', '', w.lower())


def starts(words, heard, length, n):
    """When each of the n words of the screen starts, from the words as they were heard [(text, start)]."""
    want, got = [plain(w) for w, _ in words], [(plain(t), s) for t, s in heard if plain(t)]
    at = [None] * len(want)
    for a, b, size in difflib.SequenceMatcher(None, want, [g[0] for g in got], autojunk=False).get_matching_blocks():
        for k in range(size):
            at[a + k] = got[b + k][1]
    missed = [want[i] for i, t in enumerate(at) if t is None]
    # what was not found lies between its neighbours, by the length of the words
    size = np.concatenate([[0], np.cumsum([len(w) + 1.5 for w in want])]); size = size / size[-1] * length
    known = [i for i, t in enumerate(at) if t is not None]
    if not known:
        at = list(size[:-1])
    else:
        xs, ys = [size[i] for i in known], [at[i] for i in known]
        if known[0] != 0:
            xs, ys = [0] + xs, [min(0.02, ys[0])] + ys
        if known[-1] != len(want) - 1:
            xs, ys = xs + [length], ys + [length]
        at = [t if t is not None else float(np.interp(size[i], xs, ys)) for i, t in enumerate(at)]
    out = [None] * n
    for (w, i), t in zip(words, at):
        if out[i] is None:
            out[i] = t
    return out, missed


# ------------------------------------------------------------------ sound
def db(g):
    return 10 ** (g / 20.0)


def run_ffmpeg(x, *args):
    """A mono signal through ffmpeg and back."""
    r = subprocess.run([FFMPEG, '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-'] + list(args) + ['-f', 'f32le', '-ar', str(SR), '-ac', '1', '-'],
                       input=np.asarray(x, dtype=np.float32).tobytes(), capture_output=True, check=True)
    return np.frombuffer(r.stdout, dtype=np.float32).astype(float)


def load(path):
    r = subprocess.run([FFMPEG, '-v', 'error', '-i', path, '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, dtype=np.float32).astype(float)


def encode(x, path):
    subprocess.run([FFMPEG, '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', '56k', '-map_metadata', '-1', '-f', 'webm', path],
                   input=np.asarray(x, dtype=np.float32).tobytes(), check=True)


def biquad(x, kind, f, gain=0.0, q=0.707):
    """Peak or shelf (Audio EQ Cookbook)."""
    a, w = 10 ** (gain / 40.0), 2 * np.pi * f / SR
    c, al = np.cos(w), np.sin(w) / (2 * q)
    if kind == 'peak':
        b, d = [1 + al * a, -2 * c, 1 - al * a], [1 + al / a, -2 * c, 1 - al / a]
    else:
        s, r = (1 if kind == 'low' else -1), 2 * np.sqrt(a) * al
        b = [a * ((a + 1) - s * (a - 1) * c + r), s * 2 * a * ((a - 1) - s * (a + 1) * c), a * ((a + 1) - s * (a - 1) * c - r)]
        d = [(a + 1) + s * (a - 1) * c + r, -s * 2 * ((a - 1) + s * (a + 1) * c), (a + 1) + s * (a - 1) * c - r]
    return signal.lfilter(np.array(b) / d[0], np.array(d) / d[0], x)


def cut(x, kind, f, order=2):
    return signal.sosfilt(signal.butter(order, f, kind, fs=SR, output='sos'), x)


def compress(x, thresh, ratio, attack=0.008, release=0.12):
    m = np.abs(x)
    fast, slow = [signal.lfilter([1 - np.exp(-1 / (t * SR))], [1, -np.exp(-1 / (t * SR))], m) for t in (attack, release)]
    over = 20 * np.log10(np.maximum(fast, slow) + 1e-9) - thresh
    return x * db(-np.clip(over, 0, None) * (1 - 1 / ratio))


def loudness(x):
    """Integrated loudness, ITU-R BS.1770 (44.1 kHz), with its gates."""
    y = biquad(x, 'high', 1681.97, 3.99984, 0.70718)
    w = 2 * np.pi * 38.1355 / SR; c, al = np.cos(w), np.sin(w) / (2 * 0.500327)
    y = signal.lfilter(np.array([1, -2, 1]) / (1 + al), [1, -2 * c / (1 + al), (1 - al) / (1 + al)], y)
    n, h = int(0.4 * SR), int(0.1 * SR)
    y = np.pad(y, (0, max(0, n - len(y))))
    p = np.array([np.mean(y[i:i + n] ** 2) for i in range(0, len(y) - n + 1, h)])
    lk = -0.691 + 10 * np.log10(p + 1e-20)
    p = p[lk > -70]
    lk = -0.691 + 10 * np.log10(p + 1e-20)
    p = p[lk > -0.691 + 10 * np.log10(p.mean()) - 10]
    return -0.691 + 10 * np.log10(p.mean())


def limit(x, ceiling=-1.5):
    """Peaks are held down smoothly, looking a little ahead."""
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    need = np.minimum(1, db(ceiling) / np.maximum(np.abs(x), 1e-9)); n = int(0.004 * SR)
    return x * uniform_filter1d(minimum_filter1d(need, 2 * n + 1), n)


def soften(x, over=-7.0, ratio=2.0):
    """The sharp sounds (t, s, ch) are held down where they are nearly as loud as the vowels, so that they do not sting."""
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    high = signal.sosfiltfilt(signal.butter(2, 3800, 'high', fs=SR, output='sos'), x); rest = x - high
    n = int(0.02 * SR); e = np.sqrt(np.mean(rest[:len(rest) // n * n].reshape(-1, n) ** 2, axis=1)); vowels = np.percentile(e[e > e.max() * 0.1], 90)
    k = int(0.004 * SR); loud = np.sqrt(uniform_filter1d(high ** 2, k) + 1e-14)
    gain = np.minimum(1, (maximum_filter1d(loud, 2 * k) / (vowels * db(over))) ** (1 / ratio - 1))
    return rest + high * uniform_filter1d(gain, k)


def speech(x, sr=SR, floor=-42.0):
    """Where the speaking starts and ends, in samples."""
    h = int(sr * 0.005); e = np.sqrt(np.mean(x[:len(x) // h * h].reshape(-1, h) ** 2, axis=1) + 1e-12)
    loud = np.where(20 * np.log10(e / e.max()) > floor)[0]
    return loud[0] * h, (loud[-1] + 1) * h


_room = None


def room(x, tail=0.5):
    """A small room of stone: a few early echoes and a short dark tail, about 13 dB below the voice."""
    global _room
    if _room is None:
        n = int(0.7 * SR); t = np.arange(n) / SR; ir = np.random.default_rng(7).standard_normal(n) * 10 ** (-3 * t / 0.62)
        ir[:int(0.022 * SR)] = 0
        ir *= 0.9 / np.sqrt(np.sum(ir ** 2))
        for ms, g in ((11, 0.34), (17, -0.27), (26, 0.24), (37, -0.19), (51, 0.13)):
            ir[int(ms / 1000 * SR)] += g
        ir = cut(cut(ir, 'low', 3400, 2), 'high', 180, 2)
        _room = ir * db(-13) / np.sqrt(np.sum(ir ** 2))
    pad = np.concatenate([x, np.zeros(int(tail * SR))])
    return pad + signal.fftconvolve(pad, _room)[:len(pad)]


def stone(x, pitch, own):
    """From the voice to the clip: a little deeper and heavier, in a small stone room. Returns the clip and the dry voice."""
    x = cut(x, 'high', 60)
    if pitch:
        # the same an octave lower, hardly to be heard, gives the face its size (as for the gate in the game)
        sub = run_ffmpeg(x, '-af', 'asetrate=%d,aresample=%d,atempo=2.0' % (SR // 2, SR))
        k = min(len(x), len(sub)); x = x[:k] + cut(sub[:k], 'low', 800) * db(-23)
    if not own:
        x = biquad(x, 'low', 170, 2.0); x = biquad(x, 'peak', 400, -1.5, 1.0); x = biquad(x, 'peak', 2600, 2.5, 0.8)
    x = soften(compress(x, -24, 2.0))
    f = int(0.004 * SR); x[:f] *= np.linspace(0, 1, f); f = int(0.03 * SR); x[-f:] *= np.linspace(1, 0, f)
    dry = x * db(LOUDNESS - loudness(x))
    wet = room(dry); f = int(0.3 * SR); wet[-f:] *= np.linspace(1, 0, f) ** 1.5
    return limit(wet * db(LOUDNESS - loudness(wet[:len(dry)]))), dry


def mouth(x, length):
    """How loud it is, thirty times a second, one sign each: 0-9 a-z."""
    x = cut(x, 'high', 120); h = SR / RATE; n = int(np.ceil(length * RATE))
    e = np.array([np.sqrt(np.mean(x[int(i * h):int((i + 1) * h)] ** 2) + 1e-12) if int(i * h) < len(x) else 1e-6 for i in range(n)])
    top = np.percentile(e, 93); v = np.clip((20 * np.log10(e / top) + 26) / 26, 0, 1) ** 1.25
    v = np.convolve(np.pad(v, 1, mode='edge'), [0.22, 0.56, 0.22], 'valid')
    return ''.join('0123456789abcdefghijklmnopqrstuvwxyz'[int(round(35 * a))] for a in v)


# ------------------------------------------------------------------ the voices
class Kokoro:
    def __init__(self, voice, speed, cache):
        self.voice, self.speed, self.cache, self.pipe = voice, speed, cache, None

    def file(self, text):
        import hashlib
        return self.cache and os.path.join(self.cache, hashlib.md5(('%s|%s|%s' % (self.voice, self.speed, text)).encode()).hexdigest())

    def say(self, text):
        """The line spoken: sound at 24 kHz and the words as they were said, with their start."""
        import soundfile as sf
        base = self.file(text)
        if base and os.path.exists(base + '.json'):
            return sf.read(base + '.wav')[0], json.load(open(base + '.json'))
        if not self.pipe:
            import warnings
            import torch
            from kokoro import KModel, KPipeline
            warnings.filterwarnings('ignore')
            os.environ.setdefault('PYTORCH_ENABLE_MPS_FALLBACK', '1')
            model = KModel(repo_id='hexgrad/Kokoro-82M').to('mps' if torch.backends.mps.is_available() else 'cpu').eval()
            self.pipe = KPipeline(lang_code='b' if self.voice[0] == 'b' else 'a', repo_id='hexgrad/Kokoro-82M', model=model)
        import torch
        torch.manual_seed(5)
        sound, heard, t = [], [], 0.0
        for r in self.pipe(text, voice=self.voice, speed=self.speed):
            y = r.audio.numpy().astype(float); sound.append(y)
            heard += [(k.text, t + k.start_ts) for k in r.tokens if k.start_ts is not None]; t += len(y) / 24000
        y = np.concatenate(sound)
        if base:
            os.makedirs(self.cache, exist_ok=True); sf.write(base + '.wav', y, 24000); json.dump(heard, open(base + '.json', 'w'))
        return y, heard


def take(folder, key):
    """A recording of your own, if there is one, and the times of its words, if they are known."""
    for ext in ('.wav', '.mp3', '.m4a', '.flac', '.ogg'):
        p = os.path.join(folder, key + ext)
        if os.path.exists(p):
            heard, j = [], os.path.join(folder, key + '.json')
            if os.path.exists(j):
                heard = [(w['text'], float(w['start'])) for w in json.load(open(j, encoding='utf-8')).get('words', [])]
            return load(p), heard
    return None, None


def clip(key, x, sr, heard, words, n, pitch, own):
    """From a take to the clip of a key, and what js/voice_data.js has to know of it."""
    p = 2 ** (pitch / 12.0)
    a, b = speech(x, sr); a = max(0, a - int(0.03 * sr)); b = min(len(x), b + int(0.07 * sr)); x = x[a:b]
    up = np.lcm(SR, int(round(sr * p))); x = signal.resample_poly(x, up // int(round(sr * p)), up // SR) if int(round(sr * p)) != SR else x
    wet, dry = stone(x, pitch, own)
    length = len(dry) / SR
    at, missed = starts(words, [(t, max(0.0, (s - a / sr) / p)) for t, s in heard], length, n)
    encode(wet, os.path.join(OUT, key + '.webm'))
    note = '   <- not found in the recording: ' + ', '.join(missed) if missed and heard else ''
    if any(q < r for r, q in zip(at, at[1:])):
        note += '   <- the words are not in order'
    return key, {'d': round(length, 2), 'w': [round(t, 2) for t in at], 'm': mouth(dry, length)}, note


def game_clip(key, folder, words, n):
    """The game's own recording, as it is."""
    name, end, at = GAME[key]; x = load(os.path.join(folder, name + '.mp3'))
    encode(x, os.path.join(OUT, key + '.webm'))
    at = at or starts(words, [], end, n)[0]
    return key, {'d': end, 'w': [round(t, 2) for t in at], 'm': mouth(x, end)}, ''


def main():
    ap = argparse.ArgumentParser(description='Makes the spoken lines of the game.')
    ap.add_argument('--only', nargs='+', default=[], metavar='KEY')
    ap.add_argument('--takes', metavar='FOLDER')
    ap.add_argument('--game', metavar='FOLDER')
    ap.add_argument('--voice', default=VOICE)
    ap.add_argument('--speed', type=float, default=SPEED)
    ap.add_argument('--pitch', type=float, default=None, help='semitones; %g for the stand-in voice, 0 for recordings' % PITCH)
    ap.add_argument('--cache', metavar='FOLDER', help='keeps what the stand-in voice has said, for the next time')
    ap.add_argument('--jobs', type=int, default=4, help='clips worked on at the same time')
    o = ap.parse_args()
    pitch = o.pitch if o.pitch is not None else 0.0 if o.takes else PITCH
    en = json.load(open(WORDS, encoding='utf-8'))['en']; keys = spoken(en)
    have = {}
    if os.path.exists(DATA):
        m = re.search(r'VOICE = \{ en: (\{.*\}) \};', open(DATA, encoding='utf-8').read(), re.S)
        have = json.loads(m.group(1)) if m else {}
    os.makedirs(OUT, exist_ok=True)
    kokoro, data, work = Kokoro(o.voice, o.speed, o.cache), {}, []
    for key in keys:
        words, text, n = script(key, en[key]); there = key in have and os.path.exists(os.path.join(OUT, key + '.webm'))
        own, heard = take(o.takes, key) if o.takes else (None, None)
        if own is not None and (not o.only or key in o.only):
            work.append((clip, key, own, SR, heard, words, n, pitch, True))
        elif key in GAME and o.game and not o.takes and (not o.only or key in o.only):
            work.append((game_clip, key, o.game, words, n))
        elif key in GAME or o.takes or (o.only and key not in o.only):
            if there:
                data[key] = have[key]
            else:
                print('  no clip: %s' % key)
        else:
            x, heard = kokoro.say(text)
            work.append((clip, key, x, 24000, heard, words, n, pitch, False))
    with concurrent.futures.ProcessPoolExecutor(max(1, o.jobs)) as pool:
        for job in [pool.submit(*w) for w in work]:
            key, data[key], note = job.result()
            print('  %5.2f s  %s%s' % (data[key]['d'], key, note), flush=True)
    with open(DATA, 'w', encoding='utf-8') as f:
        f.write('/* Made by tools/voice/build_voice.py, do not change it by hand.\n'
                '   For every key with a clip (assets/VO/en/<key>.webm): d its length in seconds, w when each word starts,\n'
                '   m how loud it is, thirty times a second (0-9 a-z), for the jaw of the stone face. */\n'
                'window.RM.VOICE = { en: {\n' + ',\n'.join('%s: %s' % (json.dumps(k), json.dumps(data[k], separators=(',', ':'))) for k in keys if k in data) + '\n} };\n')
    files = {k + '.webm' for k in data}
    left = sorted(f for f in os.listdir(OUT) if f.endswith('.webm') and f not in files)
    print('%d of %d lines have a clip, %d made now, %.1f MB in all' % (len(data), len(keys), len(work), sum(os.path.getsize(os.path.join(OUT, f)) for f in files) / 1e6))
    if left:
        print('not used any more: ' + ', '.join(left))


if __name__ == '__main__':
    main()
