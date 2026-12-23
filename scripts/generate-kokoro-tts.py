import argparse
import ctypes
import json
import math
import os
import re
from pathlib import Path

if os.name == "nt":
    try:
        import espeakng_loader
        from phonemizer.backend.espeak.wrapper import EspeakWrapper

        def _short_path(p: str) -> str:
            buf = ctypes.create_unicode_buffer(512)
            return buf.value if ctypes.windll.kernel32.GetShortPathNameW(p, buf, 512) else p

        _orig_data_path = espeakng_loader.get_data_path
        _orig_lib_path = espeakng_loader.get_library_path
        espeakng_loader.get_data_path = lambda: _short_path(_orig_data_path())
        espeakng_loader.get_library_path = lambda: _short_path(_orig_lib_path())
        os.environ.setdefault("ESPEAK_DATA_PATH", espeakng_loader.get_data_path())

        _ew_inst = None
        _ew_new = EspeakWrapper.__new__
        _ew_init = EspeakWrapper.__init__

        def _singleton_new(cls, *args, **kwargs):
            global _ew_inst
            if _ew_inst is None:
                _ew_inst = _ew_new(cls)
            return _ew_inst

        def _singleton_init(self, *args, **kwargs):
            if not getattr(self, "_kokoro_inited", False):
                _ew_init(self, *args, **kwargs)
                self._kokoro_inited = True

        EspeakWrapper.__new__ = _singleton_new
        EspeakWrapper.__init__ = _singleton_init
    except Exception:
        pass

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro
from scipy.signal import butter, resample_poly, sosfilt

ROOT = Path(__file__).resolve().parent.parent
MODEL_PATH = ROOT / "models" / "kokoro-v1.0.onnx"
VOICES_PATH = ROOT / "models" / "voices-v1.0.bin"
PUBLIC_DIR = ROOT / "public"
PUBLIC_DIR.mkdir(parents=True, exist_ok=True)

SR = 24000
FPS = 30

# Signature Roblox Shorts voice profile:
# Kokoro am_adam + strong tasteful helium/Alvin pitch shift (+5.2 semitones) & snappy pacing!
DEFAULT_VOICE = "am_adam"
DEFAULT_BASE_SPEED = 1.02
DEFAULT_PITCH_SPEED_FACTOR = 1.35  # +5.20 semitones helium/chipmunk vibe, clearly intelligible & fast

DEFAULT_BEATS = [
    {"id": "hook_1", "scene": "hook", "text": "In this town, the Mayor passed one completely absurd law.", "sfx": "gavel"},
    {"id": "hook_2", "scene": "hook", "text": "You are NEVER allowed to stop smiling, not even for a second.", "sfx": "tick"},
    {"id": "hook_3", "scene": "hook", "text": "If your smile drops, the Smile Police arrest you on the spot.", "sfx": "siren_short"},
    {"id": "world_1", "scene": "world", "text": "Every morning, the whole town wakes up forcing huge fake grins.", "sfx": "chime"},
    {"id": "world_2", "scene": "world", "text": "At the hospital, doctors smile through surgeries, and workers grin carrying steel.", "sfx": "tick"},
    {"id": "world_3", "scene": "world", "text": "Even kids tape painted cardboard smiles over their faces just to survive school.", "sfx": "pop"},
    {"id": "world_4", "scene": "world", "text": "A glowing badge over every head tracks your smile every single second.", "sfx": "scan"},
    {"id": "stakes_1", "scene": "stakes", "text": "Everyone obeyed, except my best friend Leo, who just lost his dog yesterday.", "sfx": "soft_drop"},
    {"id": "stakes_2", "scene": "stakes", "text": "All morning, his cheeks were shaking, and his smile badge kept flickering yellow.", "sfx": "warn_beep"},
    {"id": "stakes_3", "scene": "stakes", "text": "I walked beside him toward City Hall, telling terrible jokes to keep him grinning.", "sfx": "tick"},
    {"id": "climax_1", "scene": "climax", "text": "Then right in front of the Mayor's speech, Leo tripped on the curb.", "sfx": "thud"},
    {"id": "climax_2", "scene": "climax", "text": "His dog's red collar hit the sidewalk, and for ONE second, his smile vanished.", "sfx": "alarm"},
    {"id": "climax_3", "scene": "climax", "text": "Sirens blared! The Smile Police sprinted in, pointing straight at Leo!", "sfx": "siren_full"},
    {"id": "twist_1", "scene": "twist", "text": "The Mayor stormed down the steps, furious, screaming right in Leo's face.", "sfx": "boom"},
    {"id": "twist_2", "scene": "twist", "text": "NO FROWNING IN MY TOWN! WAIT—", "sfx": "alarm_mayor"},
    {"id": "twist_3", "scene": "twist", "text": "He was yelling SO angrily that his OWN face triggered the town scanner!", "sfx": "siren_full"},
    {"id": "finale_1", "scene": "finale", "text": "Red lights flashed over the Mayor's head, and the police arrested HIM instead!", "sfx": "cuffs"},
    {"id": "finale_2", "scene": "finale", "text": "And for the first time in ten years, the whole town finally laughed for real.", "sfx": "finale_swell"},
]


def trim_silence(samples: np.ndarray, threshold: float = 0.012, pad: int = 720) -> np.ndarray:
    idx = np.where(np.abs(samples) > threshold)[0]
    if len(idx) == 0:
        return samples
    start = max(0, int(idx[0]) - pad)
    end = min(len(samples), int(idx[-1]) + pad)
    return samples[start:end]


def pitch_and_speed_shift(samples: np.ndarray, factor: float) -> np.ndarray:
    up = 100
    down = int(round(100 * factor))
    return resample_poly(samples.astype(np.float64), up, down).astype(np.float32)


def split_caption_chunks(text: str) -> list[str]:
    raw_words = text.replace("—", " ").split()
    chunks: list[str] = []
    short_glue = {
        "in", "the", "a", "an", "to", "of", "on", "at", "for", "my",
        "his", "her", "and", "but", "not", "or", "is", "are", "was", "were",
    }
    i = 0
    while i < len(raw_words):
        w = raw_words[i]
        clean_w = re.sub(r"[^A-Za-z]", "", w)
        if len(clean_w) >= 2 and clean_w.isupper():
            chunks.append(w)
            i += 1
            continue
        if i + 1 < len(raw_words):
            w2 = raw_words[i + 1]
            clean_w2 = re.sub(r"[^A-Za-z]", "", w2)
            if len(clean_w2) >= 2 and clean_w2.isupper():
                chunks.append(w)
                i += 1
                continue
            if (
                w.lower().strip(",.!?") in short_glue
                and i + 2 < len(raw_words)
                and len(w) + len(w2) + len(raw_words[i + 2]) <= 15
                and not (
                    len(re.sub(r"[^A-Za-z]", "", raw_words[i + 2])) >= 2
                    and re.sub(r"[^A-Za-z]", "", raw_words[i + 2]).isupper()
                )
            ):
                chunks.append(f"{w} {w2} {raw_words[i + 2]}")
                i += 3
                continue
            if len(w) + len(w2) <= 14:
                chunks.append(f"{w} {w2}")
                i += 2
                continue
        chunks.append(w)
        i += 1
    return chunks


def synth_sfx(kind: str, sr: int = SR) -> np.ndarray:
    def env(n, a=0.02, d=0.3):
        t = np.linspace(0, 1, n, dtype=np.float32)
        return np.minimum(1.0, t / max(a, 1e-4)) * np.exp(-t / max(d, 1e-4))

    if kind in ("gavel", "thud", "boom"):
        dur = 0.28 if kind != "boom" else 0.45
        n = int(sr * dur)
        t = np.arange(n, dtype=np.float32) / sr
        freq = np.linspace(150.0, 42.0, n, dtype=np.float32)
        sig = np.sin(2 * np.pi * np.cumsum(freq) / sr) * np.exp(-t * (11.0 if kind != "boom" else 6.0))
        return (sig * 0.24).astype(np.float32)

    if kind in ("tick", "pop"):
        n = int(sr * 0.08)
        t = np.arange(n, dtype=np.float32) / sr
        f = 780.0 if kind == "tick" else 520.0
        return (np.sin(2 * np.pi * f * t) * np.exp(-t * 48.0) * 0.14).astype(np.float32)

    if kind == "chime":
        n = int(sr * 0.35)
        t = np.arange(n, dtype=np.float32) / sr
        sig = (np.sin(2 * np.pi * 880 * t) + 0.5 * np.sin(2 * np.pi * 1320 * t)) * np.exp(-t * 9.0)
        return (sig * 0.10).astype(np.float32)

    if kind in ("scan", "warn_beep"):
        n = int(sr * 0.42)
        t = np.arange(n, dtype=np.float32) / sr
        b1 = (t < 0.12).astype(np.float32) * np.sin(2 * np.pi * (920 if kind == "warn_beep" else 1200) * t)
        b2 = ((t > 0.20) & (t < 0.32)).astype(np.float32) * np.sin(2 * np.pi * (820 if kind == "warn_beep" else 1480) * t)
        return ((b1 + b2) * 0.13).astype(np.float32)

    if kind in ("alarm", "alarm_mayor"):
        n = int(sr * 0.75)
        t = np.arange(n, dtype=np.float32) / sr
        sq = np.sign(np.sin(2 * np.pi * (680 + 180 * (np.sin(2 * np.pi * 8 * t) > 0)) * t))
        return (sq * np.exp(-t * 2.2) * 0.12).astype(np.float32)

    if kind in ("siren_short", "siren_full"):
        dur = 0.75 if kind == "siren_short" else 1.45
        n = int(sr * dur)
        t = np.arange(n, dtype=np.float32) / sr
        f = 720.0 + 260.0 * np.sin(2 * np.pi * 2.6 * t)
        fade = np.minimum(1.0, t / 0.08) * np.minimum(1.0, (dur - t) / 0.15)
        return (np.sin(2 * np.pi * np.cumsum(f) / sr) * fade * 0.12).astype(np.float32)

    if kind == "cuffs":
        n = int(sr * 0.25)
        t = np.arange(n, dtype=np.float32) / sr
        noise = np.random.default_rng(7).standard_normal(n).astype(np.float32)
        return ((np.sin(2 * np.pi * 2400 * t) * 0.6 + noise * 0.4) * np.exp(-t * 32.0) * 0.16).astype(np.float32)

    if kind == "soft_drop":
        n = int(sr * 0.45)
        f = np.linspace(380.0, 210.0, n, dtype=np.float32)
        return (np.sin(2 * np.pi * np.cumsum(f) / sr) * env(n, 0.05, 0.4) * 0.12).astype(np.float32)

    if kind == "finale_swell":
        n = int(sr * 1.8)
        t = np.arange(n, dtype=np.float32) / sr
        notes = [261.63, 329.63, 392.00, 493.88, 587.33]
        sig = sum(np.sin(2 * np.pi * f * t) for f in notes) / len(notes)
        fade = np.minimum(1.0, t / 0.35) * np.minimum(1.0, (1.8 - t) / 0.6)
        return (sig * fade * 0.18).astype(np.float32)

    if kind == "fluorescent_snap":
        # Crisp electrical switch click + eerie 60Hz/120Hz fluorescent bulb buzz
        n = int(sr * 1.35)
        t = np.arange(n, dtype=np.float32) / sr
        rng = np.random.default_rng(19)
        click = rng.standard_normal(n).astype(np.float32) * np.exp(-t * 95.0) * 0.32
        buzz = (
            np.sin(2 * np.pi * 120.0 * t) * 0.5
            + np.sin(2 * np.pi * 240.0 * t) * 0.3
            + np.sin(2 * np.pi * 360.0 * t) * 0.15
        ) * np.minimum(1.0, t / 0.08) * np.minimum(1.0, (1.35 - t) / 0.35) * 0.14
        return (click + buzz).astype(np.float32)

    if kind == "window_hum":
        # Low uneasy room/electrical hum for suspense holds
        n = int(sr * 2.2)
        t = np.arange(n, dtype=np.float32) / sr
        fade = np.minimum(1.0, t / 0.25) * np.minimum(1.0, (2.2 - t) / 0.45)
        hum = (
            np.sin(2 * np.pi * 92.0 * t) * 0.6
            + np.sin(2 * np.pi * 184.0 * t) * 0.28
            + np.sin(2 * np.pi * 138.0 * t) * 0.18
        ) * fade * 0.13
        return hum.astype(np.float32)

    if kind == "footstep_crunch":
        # Subtle gravel/concrete footsteps
        n = int(sr * 0.55)
        t = np.arange(n, dtype=np.float32) / sr
        rng = np.random.default_rng(31)
        noise = rng.standard_normal(n).astype(np.float32)
        env_step = np.exp(-t * 28.0) + 0.8 * np.exp(-np.maximum(0.0, t - 0.28) * 32.0) * (t >= 0.28)
        return (noise * env_step * 0.14).astype(np.float32)

    if kind == "door_knock":
        # Realistic 3-knock hollow wooden door impact (resonant box modes + crisp wood transient)
        n = int(sr * 0.92)
        t = np.arange(n, dtype=np.float32) / sr
        rng = np.random.default_rng(42)
        noise = rng.standard_normal(n).astype(np.float32)
        out = np.zeros(n, dtype=np.float32)
        for idx, offset in enumerate([0.0, 0.26, 0.52]):
            dt = np.maximum(0.0, t - offset)
            mask = (t >= offset).astype(np.float32)
            body = (
                np.sin(2 * np.pi * (165.0 - idx * 6.0) * dt) * 0.55
                + np.sin(2 * np.pi * 340.0 * dt) * 0.32
                + noise * 0.45 * np.exp(-dt * 120.0)
            )
            out += mask * body * np.exp(-dt * 24.0) * (1.0 if idx < 2 else 1.15)
        bp = butter(2, [90.0 / (sr / 2.0), 1800.0 / (sr / 2.0)], btype="band", output="sos")
        out = sosfilt(bp, out).astype(np.float32)
        peak = float(np.max(np.abs(out))) or 1.0
        return ((out / peak) * 0.42).astype(np.float32)

    if kind == "bolt_lock":
        # Metallic deadbolt slide + hard steel lock clack
        n = int(sr * 0.34)
        t = np.arange(n, dtype=np.float32) / sr
        rng = np.random.default_rng(55)
        noise = rng.standard_normal(n).astype(np.float32)
        slide = noise * np.exp(-t * 36.0) * 0.22
        dt2 = np.maximum(0.0, t - 0.12)
        clack = (t >= 0.12).astype(np.float32) * (
            np.sin(2 * np.pi * 1650.0 * dt2) * 0.45
            + np.sin(2 * np.pi * 2980.0 * dt2) * 0.35
            + noise * 0.5
        ) * np.exp(-dt2 * 52.0)
        out = slide + clack
        peak = float(np.max(np.abs(out))) or 1.0
        return ((out / peak) * 0.34).astype(np.float32)

    if kind == "heartbeat":
        # Realistic double lub-dub suspense heartbeat
        n = int(sr * 0.95)
        t = np.arange(n, dtype=np.float32) / sr
        out = np.zeros(n, dtype=np.float32)
        for offset, freq, amp in [(0.0, 62.0, 1.0), (0.22, 52.0, 0.72)]:
            dt = np.maximum(0.0, t - offset)
            mask = (t >= offset).astype(np.float32)
            out += mask * np.sin(2 * np.pi * (freq * np.exp(-dt * 2.5)) * dt) * np.exp(-dt * 14.0) * amp
        return (out * 0.38).astype(np.float32)

    if kind == "horror_riser":
        # Eerie dissonant string/air tension riser before a twist
        n = int(sr * 1.8)
        t = np.arange(n, dtype=np.float32) / sr
        rng = np.random.default_rng(77)
        noise = rng.standard_normal(n).astype(np.float32)
        bp = butter(2, [450.0 / (sr / 2.0), 2600.0 / (sr / 2.0)], btype="band", output="sos")
        air = sosfilt(bp, noise).astype(np.float32)
        f1 = np.linspace(140.0, 520.0, n, dtype=np.float32)
        f2 = np.linspace(148.0, 558.0, n, dtype=np.float32)
        swell = np.power(t / 1.8, 2.2) * np.minimum(1.0, (1.8 - t) / 0.08)
        sig = (np.sin(2 * np.pi * np.cumsum(f1) / sr) + np.sin(2 * np.pi * np.cumsum(f2) / sr) * 0.8 + air * 0.7) * swell
        peak = float(np.max(np.abs(sig))) or 1.0
        return ((sig / peak) * 0.28).astype(np.float32)

    if kind == "vine_boom":
        # Deep cinematic punch sub-drop (95Hz -> 28Hz) for comedic/shock punchlines
        n = int(sr * 0.85)
        t = np.arange(n, dtype=np.float32) / sr
        freq = 28.0 + 75.0 * np.exp(-t * 9.5)
        sig = np.sin(2 * np.pi * np.cumsum(freq) / sr) * np.exp(-t * 3.8)
        sig = np.tanh(sig * 2.2)
        return (sig * 0.44).astype(np.float32)

    if kind == "record_scratch":
        # Snappy vinyl pitch sweep for sudden comedic freeze
        n = int(sr * 0.32)
        t = np.arange(n, dtype=np.float32) / sr
        f = 1800.0 - 1450.0 * np.sin(np.pi * t / 0.32)
        sig = np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-t * 8.5)
        return (np.tanh(sig * 1.8) * 0.26).astype(np.float32)

    if kind == "night_wind":
        # Soft spooky night breeze bed
        n = int(sr * 2.4)
        t = np.arange(n, dtype=np.float32) / sr
        rng = np.random.default_rng(91)
        noise = rng.standard_normal(n).astype(np.float32)
        bp = butter(2, [220.0 / (sr / 2.0), 820.0 / (sr / 2.0)], btype="band", output="sos")
        wind = sosfilt(bp, noise).astype(np.float32)
        fade = np.minimum(1.0, t / 0.35) * np.minimum(1.0, (2.4 - t) / 0.45)
        return (wind * fade * 0.16).astype(np.float32)

    return np.zeros(1, dtype=np.float32)


def normalize_to_target_lufs(audio: np.ndarray, target_lufs: float = -14.0) -> np.ndarray:
    """Calibrate audio loudness cleanly toward YouTube Shorts -14 LUFS with gentle -1 dBTP limiter."""
    if len(audio) == 0:
        return audio
    # Measure active RMS above silence gate (-45 dBFS) so pauses don't skew loudness
    abs_a = np.abs(audio)
    active = audio[abs_a > 0.006]
    rms = float(np.sqrt(np.mean(active * active))) if len(active) > 256 else float(np.sqrt(np.mean(audio * audio)))
    if rms < 1e-6:
        return audio
    cur_lufs = 20.0 * math.log10(rms) - 0.691
    gain_db = max(-9.0, min(12.0, target_lufs - cur_lufs))
    gain = 10.0 ** (gain_db / 20.0)
    boosted = (audio * gain).astype(np.float32)
    # Soft peak limiter keeping ceiling safely below -0.9 dBTP (0.90)
    peak = float(np.max(np.abs(boosted)))
    if peak > 0.90:
        boosted = (np.tanh(boosted * 1.05) / np.tanh(1.05) * 0.90).astype(np.float32)
    return boosted


def generate_bgm(total_samples: int, climax_sample: int, finale_sample: int) -> np.ndarray:
    out = np.zeros(total_samples, dtype=np.float32)
    step_samples = int(SR * 0.22)
    pat_quirky = [220.0, 261.63, 329.63, 293.66, 220.0, 246.94, 329.63, 392.00]
    pat_tense = [146.83, 174.61, 220.0, 207.65, 146.83, 174.61, 233.08, 220.0]
    pat_happy = [261.63, 329.63, 392.00, 523.25, 293.66, 349.23, 440.00, 523.25]

    pos, step_i = 0, 0
    while pos < total_samples:
        end = min(total_samples, pos + step_samples)
        lt = np.arange(end - pos, dtype=np.float32) / SR
        if pos >= finale_sample:
            freq = pat_happy[step_i % len(pat_happy)]
        elif pos >= climax_sample:
            freq = pat_tense[step_i % len(pat_tense)]
        else:
            freq = pat_quirky[step_i % len(pat_quirky)]
        note = (np.sin(2 * np.pi * freq * lt) + 0.25 * np.sin(2 * np.pi * freq * 2 * lt)) * np.exp(-lt * 7.5)
        out[pos:end] += note * 0.030
        pos = end
        step_i += 1
    fade_n = min(int(SR * 0.8), total_samples)
    out[-fade_n:] *= np.linspace(1.0, 0.0, fade_n, dtype=np.float32)
    return out


def apply_little_dude_dsp(audio: np.ndarray, sr: int = SR) -> np.ndarray:
    """Cartoon 'Little Dude II' character shaping: thin chest, nasal bright formant EQ, crisp rasp."""
    x = audio.astype(np.float32)
    # 1. Cut low-end boominess (< 190 Hz) so voice sounds small & animated
    hp = butter(3, 190.0 / (sr * 0.5), btype="high", output="sos")
    x = sosfilt(hp, x).astype(np.float32)
    # 2. Nasal cartoon presence boost (1.2 kHz - 3.4 kHz)
    bp = butter(2, [1200.0 / (sr * 0.5), 3400.0 / (sr * 0.5)], btype="band", output="sos")
    presence = sosfilt(bp, x).astype(np.float32)
    x = x + presence * 0.65
    # 3. Gentle cartoon warmth/rasp saturation
    x = np.tanh(x * 1.25).astype(np.float32)
    peak = float(np.max(np.abs(x))) or 1.0
    return (x / peak) * 0.88


def compute_speech_envelope(audio: np.ndarray, sr: int, fps: int, total_frames: int) -> list[float]:
    """Compute a smooth 0..1 per-frame RMS speech amplitude envelope for WAV-synced lip-sync."""
    if total_frames <= 0 or len(audio) == 0:
        return []
    spf = sr / float(fps)
    raw_rms = np.zeros(total_frames, dtype=np.float32)
    for f in range(total_frames):
        s0 = int(round(f * spf))
        s1 = min(len(audio), max(s0 + 1, int(round((f + 1) * spf))))
        if s0 < len(audio):
            seg = audio[s0:s1]
            raw_rms[f] = float(np.sqrt(np.mean(seg * seg)))
    # Normalize against 92nd percentile of spoken frames so lip-sync stays expressive across volumes
    spoken = raw_rms[raw_rms > 0.015]
    ref = float(np.percentile(spoken, 92)) if len(spoken) > 4 else (float(np.max(raw_rms)) or 1.0)
    ref = max(ref, 0.04)
    norm = np.clip((raw_rms - 0.012) / ref, 0.0, 1.0)
    # 3-frame gentle temporal smoothing to avoid jittery mouth snapping
    smooth = np.copy(norm)
    for f in range(1, total_frames - 1):
        smooth[f] = 0.25 * norm[f - 1] + 0.5 * norm[f] + 0.25 * norm[f + 1]
    return [round(float(v), 2) for v in smooth]


def energy_weighted_chunk_spans(audio: np.ndarray, chunks: list[str]) -> list[tuple[int, int]]:
    """Distribute caption chunks over cumulative vocal energy so captions track real speech & skip internal pauses."""
    n = len(audio)
    if len(chunks) <= 1 or n < 64:
        return [(0, n)]
    weights = [max(2, len(re.sub(r"\s+", "", c))) for c in chunks]
    total_w = float(sum(weights))
    # Build cumulative vocal-energy curve with a tiny floor so silence doesn't stall completely
    abs_env = np.abs(audio)
    win = max(1, SR // 60)
    kernel = np.ones(win, dtype=np.float32) / win
    smooth_env = np.convolve(abs_env, kernel, mode="same")
    energy = np.maximum(smooth_env - 0.015, 0.0) + 0.008
    cum = np.cumsum(energy)
    cum /= float(cum[-1]) if cum[-1] > 0 else 1.0

    spans: list[tuple[int, int]] = []
    acc_w = 0.0
    prev_idx = 0
    for i, w in enumerate(weights):
        acc_w += w
        if i == len(weights) - 1:
            end_idx = n
        else:
            frac = acc_w / total_w
            end_idx = int(np.searchsorted(cum, frac))
            end_idx = max(prev_idx + max(1, SR // 15), min(n - 1, end_idx))
        spans.append((prev_idx, end_idx))
        prev_idx = end_idx
    return spans


def resolve_voice_style(kokoro: Kokoro, voice_name: str):
    """Resolve either a named Kokoro voice or the custom blended 'little_dude' cartoon profile."""
    if voice_name == "little_dude":
        puck = kokoro.get_voice_style("am_puck")
        sky = kokoro.get_voice_style("af_sky")
        fable = kokoro.get_voice_style("bm_fable")
        return (puck * 0.62 + sky * 0.28 + fable * 0.10).astype(np.float32)
    return voice_name


def main():
    parser = argparse.ArgumentParser(description="Generate Roblox Short Kokoro TTS (am_adam helium) + SFX + Cues")
    parser.add_argument("--script", type=str, default=None, help="Path to JSON file containing {beats: [{id, scene, text, sfx?, pitchBoost?}]}")
    parser.add_argument("--out-wav", type=str, default=str(PUBLIC_DIR / "soundtrack.wav"))
    parser.add_argument("--out-json", type=str, default=str(PUBLIC_DIR / "kokoro-cues.json"))
    parser.add_argument("--voice", type=str, default=DEFAULT_VOICE)
    parser.add_argument(
        "--preset",
        type=str,
        choices=["legacy", "natural", "viral_shorts"],
        default=None,
        help="Voice pacing preset: viral_shorts (independent Pitch 1.36x + Speed 1.25x), legacy (1.35 pitch), or natural (1.10 pitch)",
    )
    parser.add_argument("--base-speed", type=float, default=None)
    parser.add_argument("--pitch-factor", type=float, default=None)
    parser.add_argument("--tempo-boost", type=float, default=None, help="Extra tempo multiplier (e.g. 1.2-1.3 like Brixy 1.3x VO compression)")
    parser.add_argument("--no-bgm", action="store_true", help="Skip synthetic BGM so external song can be mixed in Remotion")
    parser.add_argument("--preview-text", type=str, default=None, help="Generate a short single-line preview wav")
    args = parser.parse_args()

    beats = DEFAULT_BEATS
    raw_cfg: dict = {}
    if args.preview_text:
        beats = [{"id": "preview", "scene": "hook", "speaker": "narrator", "text": args.preview_text}]
    elif args.script:
        loaded = json.loads(Path(args.script).read_text(encoding="utf-8"))
        if isinstance(loaded, dict):
            raw_cfg = loaded
            beats = loaded["beats"]
        else:
            beats = loaded

    preset = args.preset or raw_cfg.get("ttsPreset") or "legacy"
    voice_profiles: dict = raw_cfg.get("voiceProfiles", {}) if isinstance(raw_cfg, dict) else {}

    default_speed = 1.25 if preset == "viral_shorts" else (1.00 if preset == "natural" else DEFAULT_BASE_SPEED)
    default_pitch = 1.36 if preset == "viral_shorts" else (1.10 if preset == "natural" else DEFAULT_PITCH_SPEED_FACTOR)

    eff_base_speed = args.base_speed if args.base_speed is not None else float(raw_cfg.get("baseSpeed", default_speed))
    eff_pitch_factor = args.pitch_factor if args.pitch_factor is not None else float(raw_cfg.get("pitchSpeedFactor", default_pitch))
    tempo_boost = float(args.tempo_boost if args.tempo_boost is not None else raw_cfg.get("voTempoMult", 1.0))
    tempo_boost = max(0.75, min(1.45, tempo_boost))

    is_little_dude = args.voice == "little_dude"
    if is_little_dude and args.base_speed is None:
        eff_base_speed = 0.96
    if is_little_dude and args.pitch_factor is None:
        eff_pitch_factor = 1.42

    print(f"Loading Kokoro ONNX ({args.voice}, preset={preset}, base_speed={eff_base_speed}, pitch_factor={eff_pitch_factor})...")
    kokoro = Kokoro(str(MODEL_PATH), str(VOICES_PATH))
    resolved_default_voice = resolve_voice_style(kokoro, args.voice)

    default_pause_sec = 0.055 if preset == "viral_shorts" else (0.08 if preset == "natural" else 0.075)
    lead_in_samples = int(SR * float(raw_cfg.get("leadInSec", 0.08 if preset == "viral_shorts" else 0.16)))
    tail_samples = int(SR * float(raw_cfg.get("tailSec", 0.45 if preset == "viral_shorts" else 0.80)))

    voice_segments = [np.zeros(lead_in_samples, dtype=np.float32)]
    beat_timings = []
    captions = []
    sfx_events = []
    cursor = lead_in_samples

    # Authored starts share the camera timeline. Editorial pauses and tail
    # are already included in this schedule, not extra time after each line.
    targets = [b.get("targetSec") for b in beats]
    duration = raw_cfg.get("targetSeconds")
    timed = bool(duration and targets and all(t is not None for t in targets))
    if timed:
        if not (0 < duration <= 180 and 0 <= targets[0] and
                all(a < b for a, b in zip(targets, targets[1:] + [duration]))):
            raise ValueError("Mốc targetSec phải tăng dần và nằm trong thời lượng kịch bản.")

    for beat in beats:
        speaker = beat.get("speaker", "narrator")
        sp_profile = voice_profiles.get(speaker, {}) if isinstance(voice_profiles, dict) else {}

        pause_before_sec = float(beat.get("pauseBeforeSec", 0.0))
        if pause_before_sec > 0:
            pb_samples = int(round(SR * pause_before_sec))
            voice_segments.append(np.zeros(pb_samples, dtype=np.float32))
            cursor += pb_samples

        extra_pitch = float(beat.get("pitchBoost", 1.04 if (preset == "legacy" and beat.get("id") == "twist_2") else 1.0))
        beat_pitch = float(beat.get("pitchFactor", sp_profile.get("pitchFactor", eff_pitch_factor)))
        beat_speed = float(beat.get("baseSpeed", sp_profile.get("baseSpeed", eff_base_speed))) * tempo_boost
        audio_clip = beat.get("audioClip")
        raw_text = (beat.get("text") or "").strip()
        text = re.sub(r"\s+", " ", re.sub(r"\[[^\]]+\]", " ", raw_text)).strip()

        if audio_clip:
            clip_path = Path(audio_clip)
            if not clip_path.is_absolute():
                clip_path = ROOT / clip_path
            clip_data, clip_sr = sf.read(str(clip_path), dtype="float32")
            if clip_data.ndim > 1:
                clip_data = np.mean(clip_data, axis=1)
            if clip_sr != SR:
                g = math.gcd(SR, clip_sr)
                clip_data = resample_poly(clip_data, SR // g, clip_sr // g).astype(np.float32)
            shifted = trim_silence(clip_data)
            if len(shifted) == 0:
                shifted = clip_data
            peak = float(np.max(np.abs(shifted))) or 1.0
            shifted = (shifted / peak) * 0.86
        elif not text:
            # Silent / reaction / sound-led beat (no spoken words)
            dur_sec = float(beat.get("durationSec", 0.5))
            shifted = np.zeros(max(1, int(round(SR * dur_sec))), dtype=np.float32)
        else:
            beat_voice_name = beat.get("voice", sp_profile.get("voice", args.voice))
            beat_voice = resolved_default_voice if beat_voice_name == args.voice else resolve_voice_style(kokoro, beat_voice_name)
            eff_pitch = beat_pitch * extra_pitch

            # Parse ElevenLabs/Brixy-style inline emotion & pause tags: [calm], [shouting], [whisper], [slowly], [mocking], [pause], [pause:0.5]
            tag_profiles = {
                "calm": (0.93, 0.98, 0.82),
                "quiet": (0.92, 0.97, 0.76),
                "whisper": (0.89, 0.95, 0.66),
                "softly": (0.91, 0.97, 0.78),
                "slowly": (0.85, 0.96, 0.88),
                "sad": (0.86, 0.94, 0.85),
                "shouting": (1.06, 1.07, 1.08),
                "emphasized": (0.97, 1.04, 1.05),
                "louder": (1.02, 1.04, 1.08),
                "mocking": (1.05, 1.06, 0.96),
                "laughs": (1.08, 1.06, 0.95),
                "flatly": (0.96, 0.95, 0.86),
                "cold": (0.93, 0.94, 0.86),
            }
            tokens = re.split(r"(\[[^\]]+\])", raw_text)
            cur_spd_m, cur_pit_m, cur_gain = 1.0, 1.0, 1.0
            sub_audio: list[np.ndarray] = []

            for tok in tokens:
                tok = tok.strip()
                if not tok:
                    continue
                if tok.startswith("[") and tok.endswith("]"):
                    inner = tok[1:-1].strip().lower()
                    for part in [p.strip() for p in inner.split(",") if p.strip()]:
                        if part.startswith("pause"):
                            p_sec = 0.35
                            if ":" in part:
                                try:
                                    p_sec = max(0.08, min(2.0, float(part.split(":", 1)[1].strip())))
                                except ValueError:
                                    p_sec = 0.35
                            sub_audio.append(np.zeros(int(round(SR * p_sec)), dtype=np.float32))
                        elif part in tag_profiles:
                            cur_spd_m, cur_pit_m, cur_gain = tag_profiles[part]
                    continue

                seg_pitch = eff_pitch * cur_pit_m
                seg_speed = beat_speed * cur_spd_m
                kokoro_speed = max(0.55, min(1.85, seg_speed / max(0.5, seg_pitch))) if preset == "viral_shorts" else max(0.55, min(1.85, seg_speed))
                raw, sample_rate = kokoro.create(
                    tok,
                    voice=beat_voice,
                    speed=kokoro_speed,
                    lang="en-us",
                )
                assert sample_rate == SR
                trimmed = trim_silence(raw)
                seg_shifted = pitch_and_speed_shift(trimmed, seg_pitch)
                if beat_voice_name == "little_dude":
                    seg_shifted = apply_little_dude_dsp(seg_shifted, SR)
                elif preset == "viral_shorts":
                    hp = butter(2, 95.0 / (SR / 2.0), btype="high", output="sos")
                    seg_shifted = sosfilt(hp, seg_shifted).astype(np.float32)
                seg_peak = float(np.max(np.abs(seg_shifted))) or 1.0
                seg_shifted = (seg_shifted / seg_peak) * (0.88 * cur_gain)
                if sub_audio and len(sub_audio[-1]) > 0 and float(np.max(np.abs(sub_audio[-1]))) > 1e-4:
                    sub_audio.append(np.zeros(int(round(SR * 0.045)), dtype=np.float32))
                sub_audio.append(seg_shifted)

            if sub_audio:
                shifted = np.concatenate(sub_audio)
            else:
                shifted = np.zeros(int(round(SR * 0.3)), dtype=np.float32)
            peak = float(np.max(np.abs(shifted))) or 1.0
            if peak > 0.94:
                shifted = (shifted / peak) * 0.92

        if timed:
            # Never cut speech if a previous line runs long.
            start = round(beat["targetSec"] * SR)
            if start > cursor:
                voice_segments.append(np.zeros(start - cursor, dtype=np.float32))
                cursor = start
        start_sample = cursor
        end_sample = cursor + len(shifted)
        beat_timings.append({
            "id": beat["id"],
            "scene": beat.get("scene", "main"),
            "speaker": speaker,
            "text": text,
            "startFrame": int(round((start_sample / SR) * FPS)),
            "endFrame": int(round((end_sample / SR) * FPS)),
            "startSec": round(start_sample / SR, 3),
            "endSec": round(end_sample / SR, 3),
        })

        if beat.get("sfx"):
            sfx_offset = int(round(SR * float(beat.get("sfxDelaySec", 0.0))))
            sfx_events.append((max(0, start_sample + sfx_offset), beat["sfx"]))

        if text:
            chunks = split_caption_chunks(text)
            spans = energy_weighted_chunk_spans(shifted, chunks)
            for chunk, (s0, s1) in zip(chunks, spans):
                c_start_f = int(round(((start_sample + s0) / SR) * FPS))
                c_end_f = max(c_start_f + 2, int(round(((start_sample + s1) / SR) * FPS)))
                clean_alpha = re.sub(r"[^A-Za-zÀ-ỹ]", "", chunk)
                captions.append({
                    "text": chunk,
                    "startFrame": c_start_f,
                    "endFrame": c_end_f,
                    "highlight": len(clean_alpha) >= 2 and clean_alpha.isupper(),
                    "speaker": speaker,
                })

        pause_after_sec = float(beat.get("pauseAfterSec", default_pause_sec))
        pa_samples = 0 if timed else max(0, int(round(SR * pause_after_sec)))
        voice_segments.append(shifted)
        if pa_samples > 0:
            voice_segments.append(np.zeros(pa_samples, dtype=np.float32))
        cursor = end_sample + pa_samples

    if timed:
        tail_samples = max(0, round(duration * SR) - cursor)
    voice_segments.append(np.zeros(tail_samples, dtype=np.float32))
    voice_track = np.concatenate(voice_segments)
    total_samples = len(voice_track)
    total_sec = total_samples / SR
    duration_in_frames = int(math.ceil(total_sec * FPS))

    climax_bt = next((b for b in beat_timings if b["scene"] == "climax"), beat_timings[len(beat_timings) // 2])
    finale_bt = next((b for b in beat_timings if b["scene"] == "finale"), beat_timings[-1])
    if args.no_bgm:
        mix = voice_track.copy()
    else:
        bgm = generate_bgm(total_samples, int(climax_bt["startSec"] * SR), int(finale_bt["startSec"] * SR))
        mix = voice_track + bgm
    for s_pos, s_kind in sfx_events:
        sfx = synth_sfx(s_kind, SR)
        end = min(total_samples, s_pos + len(sfx))
        mix[s_pos:end] += sfx[: end - s_pos]

    mix = normalize_to_target_lufs(mix, target_lufs=-14.0)
    out_wav = Path(args.out_wav)
    out_wav.parent.mkdir(parents=True, exist_ok=True)
    sf.write(str(out_wav), mix, SR, subtype="PCM_16")

    speech_envelope = compute_speech_envelope(voice_track, SR, FPS, duration_in_frames)

    cues = {
        "fps": FPS,
        "sampleRate": SR,
        "durationInSeconds": round(total_sec, 3),
        "durationInFrames": duration_in_frames,
        "preset": preset,
        "voice": args.voice,
        "baseSpeed": eff_base_speed,
        "pitchSpeedFactor": eff_pitch_factor,
        "timingMode": "energy_weighted_estimated",
        "timingNote": "Caption cue timings track vocal energy density within each beat (not phoneme forced alignment). speechEnvelope provides 30fps normalized RMS for lip-sync.",
        "speechEnvelope": speech_envelope,
        "beatTimings": beat_timings,
        "captions": captions,
    }
    out_json = Path(args.out_json)
    out_json.parent.mkdir(parents=True, exist_ok=True)
    out_json.write_text(json.dumps(cues, indent=2), encoding="utf-8")

    print(f"Generated {out_wav} ({total_sec:.2f}s = {duration_in_frames} frames @ {FPS}fps)")
    print(f"Captions: {len(captions)} chunks across {len(beat_timings)} beats")


if __name__ == "__main__":
    main()
